/**
 * Anti-fraud helpers for signup identity tracking, email/mobile validation,
 * OTP rate limiting, and activity-gated referral unlocking.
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
const DUMMY_MOBILES = new Set([
  '0123456789',
  '1234567890',
  '9876543210',
  '6789012345',
  '9876501234'
]);

const otpEmailHistory = new Map();
const otpIpHistory = new Map();

/**
 * Canonicalizes an email address (strips +aliases universally, and strips dots on Gmail/Googlemail).
 * @param {string} email
 * @returns {string}
 */
function canonicalizeEmail(email) {
  const cleaned = String(email || '').toLowerCase().trim();
  const atIndex = cleaned.indexOf('@');
  if (atIndex === -1) return cleaned;

  let localPart = cleaned.slice(0, atIndex);
  let domainPart = cleaned.slice(atIndex + 1);

  const plusIndex = localPart.indexOf('+');
  if (plusIndex !== -1) {
    localPart = localPart.slice(0, plusIndex);
  }

  if (domainPart === 'gmail.com' || domainPart === 'googlemail.com') {
    localPart = localPart.replace(/\./g, '');
    domainPart = 'gmail.com';
  }

  return `${localPart}@${domainPart}`;
}

/**
 * Validates signup email format, blocks +aliases / malformed dots, and enforces trusted email providers.
 * @param {string} email
 * @returns {{ ok: boolean, message?: string, cleanEmail?: string, canonicalEmail?: string, domain?: string }}
 */
function validateSignupEmail(email) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!cleanEmail || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]{2,}$/.test(cleanEmail)) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }

  const [localPart, domain] = cleanEmail.split('@');
  if (!localPart || localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return { ok: false, message: 'Please enter a valid email address without leading, trailing, or consecutive dots.' };
  }

  if (localPart.includes('+')) {
    return {
      ok: false,
      message: "Email '+' aliases are not allowed for registration. Please use your primary email address."
    };
  }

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
 * Normalizes and strictly validates a real 10-digit Indian mobile number (6-9 start, non-dummy).
 * @param {string} rawMobile
 * @returns {{ ok: boolean, cleanMobile?: string, message?: string }}
 */
function validateIndianMobile(rawMobile) {
  let digits = String(rawMobile || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      ok: false,
      message: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
    };
  }

  if (/^(\d)\1{9}$/.test(digits) || DUMMY_MOBILES.has(digits)) {
    return {
      ok: false,
      message: 'Please enter your real active mobile number.'
    };
  }

  return { ok: true, cleanMobile: digits };
}

/**
 * Enforces per-email (60s cooldown + 5/hour) and per-IP (8/15m) OTP rate limits.
 * @param {string} emailKey
 * @param {string} clientIp
 * @returns {{ ok: boolean, message?: string }}
 */
function checkOtpRateLimit(emailKey, clientIp = '') {
  const now = Date.now();
  const cleanKey = canonicalizeEmail(emailKey);
  const ip = String(clientIp || '').trim();

  if (otpEmailHistory.size > 2500) otpEmailHistory.clear();
  if (otpIpHistory.size > 2500) otpIpHistory.clear();

  if (cleanKey) {
    const recentEmailTs = (otpEmailHistory.get(cleanKey) || []).filter(t => now - t < 60 * 60 * 1000);
    if (recentEmailTs.length > 0) {
      const lastTs = recentEmailTs[recentEmailTs.length - 1];
      const waitSec = Math.ceil((60 * 1000 - (now - lastTs)) / 1000);
      if (waitSec > 0) {
        return { ok: false, message: `Please wait ${waitSec} seconds before requesting another verification OTP.` };
      }
    }
    if (recentEmailTs.length >= 5) {
      return { ok: false, message: 'Too many OTP requests for this email. Please try again after 1 hour.' };
    }
    recentEmailTs.push(now);
    otpEmailHistory.set(cleanKey, recentEmailTs);
  }

  if (ip) {
    const recentIpTs = (otpIpHistory.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
    if (recentIpTs.length >= 8) {
      return { ok: false, message: 'Too many OTP requests from this network. Please wait 15 minutes and try again.' };
    }
    recentIpTs.push(now);
    otpIpHistory.set(ip, recentIpTs);
  }

  return { ok: true };
}

/**
 * Checks whether canonical email or mobile was ever registered or recently deleted.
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

const REQUIRED_REFERRAL_ACTIVITIES = 5;

/**
 * Atomically unlocks and credits the referrer's pending bonus ONLY when the
 * referred user completes at least 5 real verified activities (check-in/spin/dice/ad/mystery-box).
 */
async function unlockPendingReferralReward(pg, db, actorUser, deps) {
  if (!pg || !pg.query || !actorUser?.id) return false;
  const {
    pgUpsertWallet,
    pgInsertTransaction,
    recordActivity,
    createNotification,
    getUserPushToken,
    sendExpoPushNotification,
    getISTTimestamp
  } = deps;

  try {
    // Fast check: skip counting activity tables if no pending referral exists for this user
    const pendingRes = await pg.query(
      `SELECT referred_by
       FROM signup_identity_ledger
       WHERE first_user_id = $1
         AND COALESCE(referred_by, '') != ''
         AND COALESCE(referral_credited, false) = false
       LIMIT 1`,
      [actorUser.id]
    );
    if (!pendingRes.rows || pendingRes.rows.length === 0) return false;

    const countRes = await pg.query(
      `SELECT
        (SELECT COUNT(*)::int FROM attendance WHERE user_id = $1) +
        (SELECT COUNT(*)::int FROM spin_history WHERE user_id = $1) +
        (SELECT COUNT(*)::int FROM ad_completions WHERE user_id = $1) +
        (SELECT COUNT(*)::int FROM dice_rolls WHERE user_id = $1) +
        (SELECT COUNT(*)::int FROM mystery_box_claims WHERE user_id = $1) AS total_activities`,
      [actorUser.id]
    );
    const totalActivities = Number(countRes.rows?.[0]?.total_activities || 0);
    if (totalActivities < REQUIRED_REFERRAL_ACTIVITIES) return false;

    const claimRes = await pg.query(
      `UPDATE signup_identity_ledger
       SET referral_credited = true, updated_at = NOW()
       WHERE first_user_id = $1
         AND COALESCE(referred_by, '') != ''
         AND COALESCE(referral_credited, false) = false
       RETURNING referred_by`,
      [actorUser.id]
    );
    if (!claimRes.rows || claimRes.rows.length === 0) return false;

    const referrerId = claimRes.rows[0].referred_by;
    if (!referrerId || referrerId === actorUser.id) return false;

    // Double-check transaction idempotency
    const refKey = `REF-${actorUser.id}`;
    const existingTx = await pg.query(
      'SELECT id FROM wallet_transactions WHERE reference_id = $1 LIMIT 1',
      [refKey]
    );
    if (existingTx.rows && existingTx.rows.length > 0) return false;

    const referralReward = (db.platform_settings?.referral_reward_points !== undefined)
      ? Math.max(0, parseInt(db.platform_settings.referral_reward_points, 10) || 0)
      : 100;
    if (referralReward <= 0) return false;

    let referrer = (db.users || []).find(u => u.id === referrerId || u.referral_code === referrerId);
    if (!referrer) {
      const rRes = await pg.query('SELECT * FROM users WHERE id = $1 OR referral_code = $1 LIMIT 1', [referrerId]);
      referrer = rRes.rows?.[0] || null;
    }
    if (!referrer) return false;

    let referrerWallet = (db.wallets || []).find(w => w.user_id === referrer.id);
    if (!referrerWallet) {
      const wRes = await pg.query('SELECT * FROM wallets WHERE user_id = $1 LIMIT 1', [referrer.id]);
      referrerWallet = wRes.rows?.[0] || null;
    }

    const nowTs = getISTTimestamp();
    let prevBal = 0;
    if (!referrerWallet) {
      referrerWallet = {
        id: `wal_${Date.now()}_ref`,
        user_id: referrer.id,
        available_points: referralReward,
        total_earned: referralReward,
        total_redeemed: 0,
        updated_at: nowTs
      };
      if (!db.wallets) db.wallets = [];
      db.wallets.push(referrerWallet);
    } else {
      prevBal = Number(referrerWallet.available_points || 0);
      referrerWallet.available_points = prevBal + referralReward;
      referrerWallet.total_earned = Number(referrerWallet.total_earned || 0) + referralReward;
      referrerWallet.updated_at = nowTs;
    }

    const referralTx = {
      id: `tx_${Date.now()}_ref_${actorUser.id.slice(-4)}`,
      user_id: referrer.id,
      user_name: referrer.name || 'User',
      type: 'Referral Reward',
      points: referralReward,
      balance_before: prevBal,
      balance_after: referrerWallet.available_points,
      reference_id: refKey,
      description: `Referral Reward: ${actorUser.name || 'Friend'} completed ${REQUIRED_REFERRAL_ACTIVITIES} activities (+${referralReward} pts)`,
      status: 'Completed',
      created_at: nowTs
    };
    if (!db.wallet_transactions) db.wallet_transactions = [];
    db.wallet_transactions.unshift(referralTx);

    await pgUpsertWallet(referrerWallet);
    await pgInsertTransaction(referralTx);

    try {
      recordActivity({
        user_id: referrer.id,
        user_name: referrer.name || 'User',
        user_email: referrer.email || '',
        type: 'referral',
        title: 'Referral Reward Unlocked',
        points: referralReward,
        details: `${actorUser.name || 'Friend'} joined with your code and completed ${REQUIRED_REFERRAL_ACTIVITIES} activities. +${referralReward} pts credited.`
      });
    } catch (e) {}

    createNotification(
      referrer.id,
      '🎉 Referral Bonus Unlocked!',
      `${actorUser.name || 'Your friend'} verified their account by completing ${REQUIRED_REFERRAL_ACTIVITIES} activities! +${referralReward} Points credited to your wallet.`,
      'referral'
    ).catch(() => {});

    try {
      const token = await getUserPushToken(referrer.id, referrer.email);
      if (token) {
        sendExpoPushNotification(
          token,
          '🎉 Referral Bonus Unlocked!',
          `${actorUser.name || 'Your friend'} completed ${REQUIRED_REFERRAL_ACTIVITIES} activities! +${referralReward} Points credited.`,
          { screen: 'Wallet', type: 'referral' }
        ).catch(() => {});
      }
    } catch (e) {}

    return true;
  } catch (err) {
    console.warn('[AntiFraud] unlockPendingReferralReward note:', err.message);
    return false;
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
  REQUIRED_REFERRAL_ACTIVITIES,
  canonicalizeEmail,
  validateSignupEmail,
  validateIndianMobile,
  checkOtpRateLimit,
  checkIdentityLedger,
  recordSignupIdentity,
  unlockPendingReferralReward,
  markIdentityDeleted
};
