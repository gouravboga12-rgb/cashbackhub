/**
 * Anti-fraud helpers for signup identity tracking, Gmail canonicalization,
 * trusted provider enforcement, and self-delete repeat-bonus prevention.
 */

const TRUSTED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'yahoo.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'rediffmail.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'zohomail.in',
  'ymail.com',
  'aol.com'
]);

const DELETE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * Canonicalizes an email address (strips dots and +aliases on Gmail/Googlemail).
 * @param {string} email
 * @returns {string}
 */
function canonicalizeEmail(email) {
  const cleaned = String(email || '').toLowerCase().trim();
  const atIndex = cleaned.indexOf('@');
  if (atIndex === -1) return cleaned;

  let localPart = cleaned.slice(0, atIndex);
  let domainPart = cleaned.slice(atIndex + 1);

  if (domainPart === 'gmail.com' || domainPart === 'googlemail.com') {
    const plusIndex = localPart.indexOf('+');
    if (plusIndex !== -1) {
      localPart = localPart.slice(0, plusIndex);
    }
    localPart = localPart.replace(/\./g, '');
    domainPart = 'gmail.com';
  }

  return `${localPart}@${domainPart}`;
}

/**
 * Validates signup email format and enforces trusted email providers (blocks temp mail).
 * @param {string} email
 * @returns {{ ok: boolean, message?: string, cleanEmail?: string, canonicalEmail?: string, domain?: string }}
 */
function validateSignupEmail(email) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!cleanEmail || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]{2,}$/.test(cleanEmail)) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }

  const domain = cleanEmail.split('@')[1];
  if (!TRUSTED_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      message: 'Please use a valid email from a trusted provider (Gmail, Yahoo, Outlook, Rediffmail, iCloud, Proton, or Zoho). Disposable or temporary emails are not allowed.'
    };
  }

  return {
    ok: true,
    cleanEmail,
    canonicalEmail: canonicalizeEmail(cleanEmail),
    domain
  };
}

/**
 * Checks whether canonical email or mobile was ever registered or recently deleted.
 * @param {object} pg
 * @param {string} canonicalEmail
 * @param {string} cleanMobile
 * @param {string|null} excludeUserId
 */
async function checkIdentityLedger(pg, canonicalEmail, cleanMobile = '', excludeUserId = null) {
  const result = {
    hasPriorAccount: false,
    welcomeAlreadyClaimed: false,
    referralAlreadyClaimed: false,
    deletedCount: 0,
    lastDeletedAt: null,
    inDeleteCooldown: false
  };

  if (!pg || !pg.query) return result;
  if (!canonicalEmail && !cleanMobile) return result;

  try {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (canonicalEmail) {
      conditions.push(`canonical_email = $${idx++}`);
      params.push(canonicalEmail);
    }
    if (cleanMobile) {
      conditions.push(`mobile = $${idx++}`);
      params.push(cleanMobile);
    }

    let sql = `SELECT id, canonical_email, mobile, first_user_id, welcome_credited, referral_credited, deleted_count, last_deleted_at
               FROM signup_identity_ledger
               WHERE (${conditions.join(' OR ')})`;
    if (excludeUserId) {
      sql += ` AND COALESCE(first_user_id, '') != $${idx++}`;
      params.push(excludeUserId);
    }

    const { rows } = await pg.query(sql, params);
    if (!rows || rows.length === 0) return result;

    result.hasPriorAccount = true;
    let latestDeletedMs = 0;

    for (const row of rows) {
      if (row.welcome_credited) result.welcomeAlreadyClaimed = true;
      if (row.referral_credited) result.referralAlreadyClaimed = true;
      if ((row.deleted_count || 0) > result.deletedCount) {
        result.deletedCount = row.deleted_count;
      }
      if (row.last_deleted_at) {
        const ms = new Date(row.last_deleted_at).getTime();
        if (ms > latestDeletedMs) {
          latestDeletedMs = ms;
          result.lastDeletedAt = row.last_deleted_at;
        }
      }
    }

    if (latestDeletedMs > 0 && (Date.now() - latestDeletedMs) < DELETE_COOLDOWN_MS) {
      result.inDeleteCooldown = true;
    }
  } catch (err) {
    console.warn('[AntiFraud] checkIdentityLedger note:', err.message);
  }

  return result;
}

/**
 * Records or updates a signup identity entry in signup_identity_ledger.
 */
async function recordSignupIdentity(pg, {
  canonicalEmail,
  rawEmail,
  mobile = null,
  userId,
  referredBy = null,
  welcomeCredited = true,
  referralCredited = false
}) {
  if (!pg || !pg.query || !userId) return;
  const cleanMob = mobile && String(mobile).trim() ? String(mobile).trim() : null;

  try {
    const { rows } = await pg.query(
      'SELECT id FROM signup_identity_ledger WHERE first_user_id = $1 LIMIT 1',
      [userId]
    );
    if (rows && rows.length > 0) {
      await pg.query(
        `UPDATE signup_identity_ledger
         SET mobile = COALESCE($2, mobile),
             referred_by = COALESCE($3, referred_by),
             referral_credited = referral_credited OR $4,
             updated_at = NOW()
         WHERE id = $1`,
        [rows[0].id, cleanMob, referredBy || null, Boolean(referralCredited)]
      );
      return;
    }

    await pg.query(
      `INSERT INTO signup_identity_ledger
       (canonical_email, raw_email, mobile, first_user_id, referred_by, welcome_credited, referral_credited, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
      [
        canonicalEmail || null,
        rawEmail || null,
        cleanMob,
        userId,
        referredBy || null,
        Boolean(welcomeCredited),
        Boolean(referralCredited)
      ]
    );
  } catch (err) {
    console.warn('[AntiFraud] recordSignupIdentity note:', err.message);
  }
}

/**
 * Marks a deleted user's identity in signup_identity_ledger so future signups
 * cannot re-claim welcome/referral rewards and trigger 24h cooldown.
 */
async function markIdentityDeleted(pg, {
  canonicalEmail,
  rawEmail,
  mobile = '',
  userId = null
}) {
  if (!pg || !pg.query) return;
  const cleanMob = mobile && String(mobile).trim() ? String(mobile).trim() : null;

  try {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (userId) {
      conditions.push(`first_user_id = $${idx++}`);
      params.push(userId);
    }
    if (canonicalEmail) {
      conditions.push(`canonical_email = $${idx++}`);
      params.push(canonicalEmail);
    }
    if (cleanMob) {
      conditions.push(`mobile = $${idx++}`);
      params.push(cleanMob);
    }

    if (conditions.length === 0) return;

    const updRes = await pg.query(
      `UPDATE signup_identity_ledger
       SET deleted_count = COALESCE(deleted_count, 0) + 1,
           last_deleted_at = NOW(),
           welcome_credited = true,
           referral_credited = true,
           mobile = COALESCE(mobile, $${idx++}),
           updated_at = NOW()
       WHERE ${conditions.join(' OR ')}
       RETURNING id`,
      [...params, cleanMob]
    );

    if (!updRes.rows || updRes.rows.length === 0) {
      await pg.query(
        `INSERT INTO signup_identity_ledger
         (canonical_email, raw_email, mobile, first_user_id, welcome_credited, referral_credited, deleted_count, last_deleted_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, true, true, 1, NOW(), NOW(), NOW())`,
        [canonicalEmail || null, rawEmail || null, cleanMob, userId || null]
      );
    }
  } catch (err) {
    console.warn('[AntiFraud] markIdentityDeleted note:', err.message);
  }
}

module.exports = {
  TRUSTED_EMAIL_DOMAINS,
  canonicalizeEmail,
  validateSignupEmail,
  checkIdentityLedger,
  recordSignupIdentity,
  markIdentityDeleted
};
