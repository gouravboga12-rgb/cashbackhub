const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { supabase } = require('./supabase');
let pg = null;
try {
  pg = require('./postgres');
} catch (e) {
  console.warn('PostgreSQL client module not initialized:', e.message);
}

const dataFilePath = path.join(__dirname, 'data.json');
const tmpDataFilePath = path.join('/tmp', 'perkfy_data.json');

// ─── IST Timestamp Helper (UTC+5:30) ────────────────────────────────────────
function getISTTimestamp(offsetMs = 0) {
  const now = new Date(Date.now() + offsetMs);
  // Format as ISO string with IST offset (+05:30)
  const IST_OFFSET = 5.5 * 60 * 60 * 1000; // +5:30 in ms
  const istDate = new Date(now.getTime() + IST_OFFSET);
  const iso = istDate.toISOString().replace('Z', '+05:30');
  return iso;
}

// IST date string (YYYY-MM-DD) for today in IST
function getISTDateString(offsetMs = 0) {
  return getISTTimestamp(offsetMs).split('T')[0];
}

// Live in-memory cache synchronized with pure PostgreSQL tables (no JSONB state blob)
let memoryDbCache = null;
let hasHydratedFromPostgres = false;

async function syncFromPostgres(force = false) {
  if (hasHydratedFromPostgres && memoryDbCache && !force) return memoryDbCache;
  if (!pg || !pg.query) return null;
  try {
    const [
      usersRes,
      walletsRes,
      vouchersRes,
      withdrawalsRes,
      spinCfgRes,
      adsRes,
      settingsRes,
      kvRes,
      socialRes,
      pushTokensRes,
      txsRes,
      activitiesRes,
      notifsRes,
      auditRes,
      attendanceRes,
      spinsRes,
      adCompRes,
      diceRes,
      mbRes
    ] = await Promise.all([
      pg.query('SELECT * FROM users ORDER BY created_at DESC'),
      pg.query('SELECT * FROM wallets'),
      pg.query('SELECT * FROM vouchers'),
      pg.query('SELECT * FROM withdrawals ORDER BY created_at DESC'),
      pg.query('SELECT * FROM spin_configurations'),
      pg.query('SELECT * FROM advertisements'),
      pg.query("SELECT * FROM platform_settings WHERE id = 'global_settings' LIMIT 1"),
      pg.query('SELECT key, value FROM app_settings_kv').catch(() => ({ rows: [] })),
      pg.query('SELECT * FROM social_connects ORDER BY created_at DESC').catch(() => ({ rows: [] })),
      pg.query('SELECT user_id, token, platform, updated_at FROM user_push_tokens').catch(() => ({ rows: [] })),
      pg.query('SELECT * FROM wallet_transactions ORDER BY created_at DESC LIMIT 100'),
      pg.query('SELECT * FROM activities ORDER BY created_at DESC LIMIT 200').catch(() => ({ rows: [] })),
      pg.query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100').catch(() => ({ rows: [] })),
      pg.query('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 100').catch(() => ({ rows: [] })),
      pg.query("SELECT * FROM attendance WHERE created_at >= NOW() - INTERVAL '7 days' ORDER BY created_at DESC").catch(() => ({ rows: [] })),
      pg.query("SELECT * FROM spin_history WHERE created_at >= NOW() - INTERVAL '2 days' ORDER BY created_at DESC").catch(() => ({ rows: [] })),
      pg.query("SELECT * FROM ad_completions WHERE created_at >= NOW() - INTERVAL '2 days' ORDER BY created_at DESC").catch(() => ({ rows: [] })),
      pg.query("SELECT * FROM dice_rolls WHERE created_at >= NOW() - INTERVAL '2 days' ORDER BY created_at DESC").catch(() => ({ rows: [] })),
      pg.query("SELECT * FROM mystery_box_claims WHERE created_at >= NOW() - INTERVAL '7 days' ORDER BY created_at DESC").catch(() => ({ rows: [] }))
    ]);

    const currentLocal = memoryDbCache ? { ...memoryDbCache } : ensureDice({ ...initialData });
    const baseData = { ...currentLocal };

    if (usersRes.rows && usersRes.rows.length > 0) {
      baseData.users = usersRes.rows;
      // Guarantee unique referral_code for all users in memory & PostgreSQL
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      function genCode(existing) {
        for (let i = 0; i < 50; i++) {
          let s = '';
          for (let j = 0; j < 5; j++) s += chars.charAt(Math.floor(Math.random() * chars.length));
          const c = 'PKF-' + s;
          if (!existing.includes(c)) return c;
        }
        return 'PKF-' + Date.now().toString(36).toUpperCase().slice(-5);
      }
      const existingCodes = baseData.users.map(u => u.referral_code).filter(Boolean);
      for (const u of baseData.users) {
        if (!u.referral_code) {
          const code = genCode(existingCodes);
          u.referral_code = code;
          existingCodes.push(code);
          pg.query('UPDATE users SET referral_code = $1 WHERE id = $2', [code, u.id]).catch(() => {});
        }
      }
    }
    if (walletsRes.rows && walletsRes.rows.length > 0) baseData.wallets = walletsRes.rows;
    if (vouchersRes.rows && vouchersRes.rows.length > 0) {
      baseData.vouchers = vouchersRes.rows.map(v => ({
        ...v,
        image_url: v.image_url || (typeof v.logo === 'string' && (v.logo.startsWith('http') || v.logo.startsWith('data:') || v.logo.startsWith('/')) ? v.logo : ''),
        minimum_points: v.minimum_points || 100,
        denominations: Array.isArray(v.denominations) ? v.denominations : [100, 200, 500, 1000, 2500, 5000]
      }));
    }
    if (withdrawalsRes.rows) baseData.withdrawals = withdrawalsRes.rows;
    if (spinCfgRes.rows && spinCfgRes.rows.length > 0) baseData.spin_configurations = spinCfgRes.rows;
    if (adsRes.rows && adsRes.rows.length > 0) baseData.advertisements = adsRes.rows;
    if (socialRes.rows) baseData.social_connects = socialRes.rows;
    if (txsRes.rows) baseData.wallet_transactions = txsRes.rows;
    if (activitiesRes.rows) baseData.activities = activitiesRes.rows;
    if (notifsRes.rows) baseData.notifications = notifsRes.rows;
    if (auditRes.rows) baseData.audit_logs = auditRes.rows;
    if (attendanceRes.rows) baseData.attendance = attendanceRes.rows;
    if (spinsRes.rows) baseData.spin_history = spinsRes.rows;
    if (adCompRes.rows) baseData.ad_completions = adCompRes.rows;
    if (diceRes.rows) baseData.dice_rolls = diceRes.rows;
    if (mbRes.rows) baseData.mystery_box_claims = mbRes.rows;

    if (pushTokensRes.rows && pushTokensRes.rows.length > 0) {
      const tokenMap = {};
      for (const row of pushTokensRes.rows) {
        if (row.user_id && row.token) {
          tokenMap[row.user_id] = row;
        }
      }
      baseData.user_push_tokens = tokenMap;
    }

    if (settingsRes.rows && settingsRes.rows.length > 0) {
      baseData.platform_settings = { ...(baseData.platform_settings || {}), ...settingsRes.rows[0] };
    }

    if (kvRes.rows && kvRes.rows.length > 0) {
      for (const row of kvRes.rows) {
        if (row.key === 'platform_settings_extra' && row.value && typeof row.value === 'object') {
          baseData.platform_settings = { ...(baseData.platform_settings || {}), ...row.value };
        } else if (row.key === 'dice_settings' && row.value && typeof row.value === 'object' && Object.keys(row.value).length > 0) {
          baseData.dice_settings = row.value;
        } else if (row.key === 'mystery_box_settings' && row.value && typeof row.value === 'object' && Object.keys(row.value).length > 0) {
          baseData.mystery_box_settings = row.value;
        }
      }
    }

    memoryDbCache = ensureDice(baseData);
    hasHydratedFromPostgres = true;
    return memoryDbCache;
  } catch (err) {
    console.warn('syncFromPostgres warning:', err.message);
    return null;
  }
}

async function pgUpsertAppConfig(key, value) {
  if (!pg || !pg.query || !key) return;
  try {
    await pg.query(
      'INSERT INTO app_settings_kv (key, value, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()',
      [key, JSON.stringify(value || {})]
    );
  } catch (e) {
    console.warn('pgUpsertAppConfig warning:', e.message);
  }
}

async function syncToPostgres(data) {
  if (!pg || !pg.query || !data) return;
  try {
    if (data.platform_settings) {
      const ps = data.platform_settings;
      await pg.query(`
        INSERT INTO platform_settings (
          id, points_to_rupee_ratio, attendance_reward_points, ad_reward_points,
          daily_ad_limit, daily_spin_limit, cost_per_spin, signup_bonus_points,
          referral_reward_points, min_withdrawal_points, currency, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
        ON CONFLICT (id) DO UPDATE SET
          points_to_rupee_ratio = EXCLUDED.points_to_rupee_ratio,
          attendance_reward_points = EXCLUDED.attendance_reward_points,
          ad_reward_points = EXCLUDED.ad_reward_points,
          daily_ad_limit = EXCLUDED.daily_ad_limit,
          daily_spin_limit = EXCLUDED.daily_spin_limit,
          cost_per_spin = EXCLUDED.cost_per_spin,
          signup_bonus_points = EXCLUDED.signup_bonus_points,
          referral_reward_points = EXCLUDED.referral_reward_points,
          min_withdrawal_points = EXCLUDED.min_withdrawal_points,
          currency = EXCLUDED.currency,
          updated_at = NOW();
      `, [
        'global_settings',
        ps.points_to_rupee_ratio !== undefined ? ps.points_to_rupee_ratio : 10,
        ps.attendance_reward_points !== undefined ? ps.attendance_reward_points : 10,
        ps.ad_reward_points !== undefined ? ps.ad_reward_points : 10,
        ps.daily_ad_limit !== undefined ? ps.daily_ad_limit : 10,
        ps.daily_spin_limit !== undefined ? ps.daily_spin_limit : 10,
        ps.cost_per_spin !== undefined ? ps.cost_per_spin : 10,
        ps.signup_bonus_points !== undefined ? ps.signup_bonus_points : 100,
        ps.referral_reward_points !== undefined ? ps.referral_reward_points : 100,
        ps.min_withdrawal_points !== undefined ? ps.min_withdrawal_points : ((ps.min_withdrawal_rupees || 100) * (ps.points_to_rupee_ratio || 10)),
        ps.currency || 'INR'
      ]);

      const psExtra = {
        min_withdrawal_rupees: ps.min_withdrawal_rupees !== undefined ? ps.min_withdrawal_rupees : 100,
        ad_strategy: ps.ad_strategy || 'ADMOB_ONLY',
        activity_cooldown_seconds: ps.activity_cooldown_seconds !== undefined ? ps.activity_cooldown_seconds : 15,
        unity_game_id: ps.unity_game_id || '800454462',
        unity_rewarded_id: ps.unity_rewarded_id || 'Rewarded_Android',
        unity_interstitial_id: ps.unity_interstitial_id || 'Interstitial_Android',
        unity_banner_id: ps.unity_banner_id || 'Banner_Android',
        guide_video_url: ps.guide_video_url || '',
        guide_video_title: ps.guide_video_title || 'How to Use Perkfy & Earn Rewards Daily',
        guide_video_description: ps.guide_video_description || 'Watch this video to learn how to use the app correctly, play games, and earn real rewards!',
        guidelines_text: ps.guidelines_text || '',
        strict_policy_warning: ps.strict_policy_warning || '🚨 Strict Fair Play Policy: 1 Device = 1 Account Only. Using multiple accounts or phone numbers on the same device will lead to permanent account suspension and cancellation of all reward withdrawals.',
        custom_guidelines: Array.isArray(ps.custom_guidelines) ? ps.custom_guidelines : [],
        admin_alert_emails: Array.isArray(ps.admin_alert_emails) ? ps.admin_alert_emails : ['chvs2026@gmail.com'],
        maintenance_mode: Boolean(ps.maintenance_mode),
        maintenance_message: ps.maintenance_message || '',
        attendance_streak_target_days: ps.attendance_streak_target_days !== undefined ? ps.attendance_streak_target_days : 7,
        attendance_streak_bonus_points: ps.attendance_streak_bonus_points !== undefined ? ps.attendance_streak_bonus_points : 100,
        popup_alert: ps.popup_alert || { enabled: false, id: '', title: '', message: '', type: 'info' },
        spin_extra_ad_chances_limit: ps.spin_extra_ad_chances_limit !== undefined ? ps.spin_extra_ad_chances_limit : 5,
        dice_extra_ad_chances_limit: ps.dice_extra_ad_chances_limit !== undefined ? ps.dice_extra_ad_chances_limit : 5,
        math_quiz_settings: ps.math_quiz_settings || { enabled: true, daily_limit: 10, timer_seconds: 15, points_per_correct: 1, max_points_per_round: 20 },
        banner_rotation_settings: ps.banner_rotation_settings || { enabled: true, advertise_seconds: 60, banners_per_cycle: 8, rotation_seconds: 15 }
      };
      await pgUpsertAppConfig('platform_settings_extra', psExtra);
    }

    if (data.dice_settings) {
      await pgUpsertAppConfig('dice_settings', data.dice_settings);
    }
    if (data.mystery_box_settings) {
      await pgUpsertAppConfig('mystery_box_settings', data.mystery_box_settings);
    }
  } catch (e) {
    console.error('PostgreSQL sync error:', e.message);
  }
}

async function syncFromSupabase() {
  const pgRes = await syncFromPostgres();
  if (pgRes) return pgRes;
  const currentLocal = readDb();
  if (!supabase) {
    return currentLocal;
  }

  try {
    // 1. Fetch relational users, wallets, transactions, platform_settings in parallel
    const [usersRes, walletsRes, txsRes, settingsRes, stateRes] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: false }),
      supabase.from('wallets').select('*'),
      supabase.from('wallet_transactions').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('platform_settings').select('*').eq('id', 'global_settings').maybeSingle(),
      supabase.from('perkfy_app_state').select('data').eq('id', 'main_state').maybeSingle()
    ]);

    // ONLY merge if Supabase state contains real data
    const baseData = (stateRes.data && stateRes.data.data && typeof stateRes.data.data === 'object' && Object.keys(stateRes.data.data).length > 0)
      ? { ...currentLocal, ...stateRes.data.data }
      : { ...currentLocal };

    if (usersRes.data && Array.isArray(usersRes.data) && usersRes.data.length > 0) {
      baseData.users = usersRes.data;
    }
    if (walletsRes.data && Array.isArray(walletsRes.data) && walletsRes.data.length > 0) {
      baseData.wallets = walletsRes.data;
    }
    if (txsRes.data && Array.isArray(txsRes.data) && txsRes.data.length > 0) {
      baseData.wallet_transactions = txsRes.data;
    }
    if (settingsRes.data && typeof settingsRes.data === 'object' && Object.keys(settingsRes.data).length > 0) {
      baseData.platform_settings = {
        ...(baseData.platform_settings || {}),
        ...settingsRes.data
      };
    }

    if (baseData.vouchers && Array.isArray(baseData.vouchers)) {
      baseData.vouchers.forEach(v => {
        if (!v.minimum_points) v.minimum_points = 100;
        if (!v.denominations || !Array.isArray(v.denominations)) v.denominations = [100, 200, 500, 1000, 2500, 5000];
      });
    }

    memoryDbCache = baseData;
    try {
      fs.writeFileSync(tmpDataFilePath, JSON.stringify(baseData, null, 2), 'utf8');
    } catch (e) {}
    try {
      fs.writeFileSync(dataFilePath, JSON.stringify(baseData, null, 2), 'utf8');
    } catch (e) {}
    return memoryDbCache;
  } catch (err) {
    // Retain live local data on cloud exception or connection failure
  }
  return currentLocal;
}

async function syncToSupabase(data) {
  if (!supabase || !data) return;
  memoryDbCache = data;
  try {
    const promises = [
      supabase.from('perkfy_app_state').upsert({ id: 'main_state', data, updated_at: getISTTimestamp() })
    ];

    // Sync Relational Users Table
    if (data.users && Array.isArray(data.users) && data.users.length > 0) {
      const activeIds = data.users.map(u => u.id);
      const usersPayload = data.users.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email.toLowerCase(),
        mobile: u.mobile || '',
        password_hash: u.password_hash || u.password || 'hashed',
        role: u.role || 'user',
        avatar: u.avatar || '',
        status: u.status || 'active',
        auth_provider: u.auth_provider || (u.id.startsWith('usr_g_') ? 'google' : 'email'),
        created_at: u.created_at || getISTTimestamp()
      }));
      promises.push(supabase.from('users').upsert(usersPayload, { onConflict: 'id' }));

      // Clean up any deleted users from relational PostgreSQL tables
      try {
        if (pg && pg.query) {
          const currentDbUsersRes = await pg.query('SELECT id FROM users');
          if (currentDbUsersRes && Array.isArray(currentDbUsersRes.rows)) {
            const removedIds = currentDbUsersRes.rows.map(u => u.id).filter(id => !activeIds.includes(id));
            for (const remId of removedIds) {
              await pg.query('DELETE FROM users WHERE id = $1', [remId]).catch(() => {});
            }
          }
        }
      } catch (e) {}
    }

    // Sync Relational Wallets Table
    if (data.wallets && Array.isArray(data.wallets) && data.wallets.length > 0) {
      const validUserIds = new Set((data.users || []).map(u => u.id));
      const walletsPayload = data.wallets
        .filter(w => validUserIds.has(w.user_id))
        .map(w => ({
          id: w.id,
          user_id: w.user_id,
          available_points: w.available_points || 0,
          total_earned: w.total_earned || 0,
          total_redeemed: w.total_redeemed || 0,
          updated_at: w.updated_at || getISTTimestamp()
        }));
      if (walletsPayload.length > 0) {
        promises.push(supabase.from('wallets').upsert(walletsPayload, { onConflict: 'id' }));
      }
    }

    // Sync Relational Platform Settings Table
    if (data.platform_settings) {
      const ps = data.platform_settings;
      const settingsPayload = {
        id: 'global_settings',
        daily_spin_limit: ps.daily_spin_limit || 10,
        cost_per_spin: ps.cost_per_spin !== undefined ? ps.cost_per_spin : 10,
        daily_ad_limit: ps.daily_ad_limit || 10,
        ad_reward_points: ps.ad_reward_points || 10,
        attendance_reward_points: ps.attendance_reward_points || 10,
        points_to_rupee_ratio: ps.points_to_rupee_ratio || 10,
        signup_bonus_points: ps.signup_bonus_points !== undefined ? ps.signup_bonus_points : 100,
        min_withdrawal_rupees: ps.min_withdrawal_rupees !== undefined ? ps.min_withdrawal_rupees : 100,
        min_withdrawal_points: ps.min_withdrawal_points || ((ps.min_withdrawal_rupees || 100) * (ps.points_to_rupee_ratio || 10)),
        currency: ps.currency || 'INR',
        updated_at: getISTTimestamp()
      };

      promises.push((async () => {
        try {
          const { error } = await supabase.from('platform_settings').upsert(settingsPayload, { onConflict: 'id' });
          if (error && (error.code === 'PGRST204' || error.message?.includes('signup_bonus_points') || error.message?.includes('min_withdrawal_rupees'))) {
            // PostgreSQL column not yet created in relation; upsert remaining settings safely
            const safePayload = { ...settingsPayload };
            delete safePayload.signup_bonus_points;
            delete safePayload.min_withdrawal_rupees;
            await supabase.from('platform_settings').upsert(safePayload, { onConflict: 'id' });
          }
        } catch (e) {
          console.warn('Supabase platform_settings upsert warning:', e.message);
        }
      })());
    }

    await Promise.all(promises);
  } catch (err) {
    console.error('Supabase cloud sync exception:', err.message || err);
  }
}



const adminSalt = bcrypt.genSaltSync(10);
const adminPasswordHash = bcrypt.hashSync('Welcome!@02026', adminSalt);
const userPasswordHash = bcrypt.hashSync('Demo123!', adminSalt);

// Initial seed dataset
const initialData = {
  platform_settings: {
    points_to_rupee_ratio: 10, // 10 Points = ₹1.00
    attendance_reward_points: 100, // 100 Points / day
    ad_reward_points: 10,
    daily_ad_limit: 10,
    daily_spin_limit: 10,
    cost_per_spin: 10,
    signup_bonus_points: 100,
    min_withdrawal_rupees: 100,
    min_withdrawal_points: 1000,
    currency: 'INR'
  },
  users: [
    {
      id: 'usr_g_gouravboga',
      name: 'Gourav Boga',
      email: 'bogagourav69@gmail.com',
      mobile: '+919876543210',
      password_hash: userPasswordHash,
      role: 'user',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
      status: 'active',
      auth_provider: 'google',
      created_at: new Date(Date.now() - 30 * 86400000).toISOString()
    },
    {
      id: 'usr_admin_001',
      name: 'Super Admin',
      email: 'chvs2026@gmail.com',
      mobile: '+919876500001',
      password_hash: adminPasswordHash,
      role: 'admin',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=150&q=80',
      status: 'active',
      created_at: new Date(Date.now() - 30 * 86400000).toISOString()
    },
    {
      id: 'usr_admin_001',
      name: 'Super Admin',
      email: 'admin@cashbackhub.com',
      mobile: '+919812345678',
      password_hash: userPasswordHash,
      role: 'user',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
      status: 'active',
      created_at: new Date(Date.now() - 10 * 86400000).toISOString()
    },
    {
      id: 'usr_admin_001',
      name: 'Super Admin',
      email: 'admin@cashbackhub.com',
      mobile: '+919823456789',
      password_hash: userPasswordHash,
      role: 'user',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      status: 'active',
      created_at: new Date(Date.now() - 8 * 86400000).toISOString()
    },
    {
      id: 'usr_admin_001',
      name: 'Super Admin',
      email: 'admin@cashbackhub.com',
      mobile: '+919834567890',
      password_hash: userPasswordHash,
      role: 'user',
      avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=150&q=80',
      status: 'active',
      created_at: new Date(Date.now() - 5 * 86400000).toISOString()
    }
  ],
  wallets: [
    {
      id: 'wal_gourav_boga',
      user_id: 'usr_g_gouravboga',
      user_email: 'bogagourav69@gmail.com',
      available_points: 1190,
      total_earned: 1210,
      total_redeemed: 0,
      updated_at: new Date().toISOString()
    },
    {
      id: 'wal_admin_001',
      user_id: 'usr_admin_001',
      available_points: 4120,
      total_earned: 5620,
      total_redeemed: 1500,
      updated_at: new Date().toISOString()
    },
    {
      id: 'wal_admin_001',
      user_id: 'usr_admin_001',
      available_points: 1850,
      total_earned: 1850,
      total_redeemed: 0,
      updated_at: new Date().toISOString()
    },
    {
      id: 'wal_admin_001',
      user_id: 'usr_admin_001',
      available_points: 920,
      total_earned: 2920,
      total_redeemed: 2000,
      updated_at: new Date().toISOString()
    }
  ],
  wallet_transactions: [
    {
      id: 'tx_1001',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      type: 'Attendance Reward',
      points: 10,
      balance_before: 2440,
      balance_after: 2450,
      reference_id: 'ATT-2026-09-05',
      description: 'Daily check-in attendance reward',
      status: 'Completed',
      created_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: 'tx_1002',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      type: 'Advertisement Reward',
      points: 10,
      balance_before: 2430,
      balance_after: 2440,
      reference_id: 'AD-VIEW-101',
      description: 'Completed video ad #1',
      status: 'Completed',
      created_at: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 'tx_1003',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      type: 'Spin Reward',
      points: 100,
      balance_before: 2330,
      balance_after: 2430,
      reference_id: 'SPIN-WHEEL-889',
      description: 'Won 100 points on Spin & Win',
      status: 'Completed',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'tx_1004',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      type: 'Withdrawal Debit',
      points: -800,
      balance_before: 3130,
      balance_after: 2330,
      reference_id: 'WD-REQ-7741',
      description: 'Redeemed Flipkart ₹80 Gift Voucher',
      status: 'Completed',
      created_at: new Date(Date.now() - 172800000).toISOString()
    },
    {
      id: 'tx_1005',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      type: 'Spin Reward',
      points: 500,
      balance_before: 3620,
      balance_after: 4120,
      reference_id: 'SPIN-WHEEL-902',
      description: 'Won 500 points on Spin & Win',
      status: 'Completed',
      created_at: new Date(Date.now() - 1800000).toISOString()
    },
    {
      id: 'tx_1006',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      type: 'Attendance Reward',
      points: 10,
      balance_before: 1840,
      balance_after: 1850,
      reference_id: 'ATT-2026-09-05',
      description: 'Daily check-in attendance reward',
      status: 'Completed',
      created_at: new Date(Date.now() - 5400000).toISOString()
    }
  ],
  attendance: [
    {
      id: 'att_101',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      user_email: 'user@perkfy.com',
      check_in_date: new Date().toISOString().split('T')[0],
      reward_points: 10,
      streak_days: 7,
      ad_watched_reward: true,
      created_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: 'att_102',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      user_email: 'admin@cashbackhub.com',
      check_in_date: new Date().toISOString().split('T')[0],
      reward_points: 10,
      streak_days: 12,
      ad_watched_reward: true,
      created_at: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 'att_103',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      user_email: 'admin@cashbackhub.com',
      check_in_date: new Date().toISOString().split('T')[0],
      reward_points: 10,
      streak_days: 3,
      ad_watched_reward: true,
      created_at: new Date(Date.now() - 5400000).toISOString()
    }
  ],
  advertisements: [
    { id: 'ad_1', title: 'Tech Gadgets 2026 Showcase', duration: 15, reward_points: 10, thumbnail: '📱' },
    { id: 'ad_2', title: 'Super Saver FMCG Deals', duration: 20, reward_points: 10, thumbnail: '🛒' },
    { id: 'ad_3', title: 'Eco Friendly Home Cleaning', duration: 15, reward_points: 10, thumbnail: '🧹' },
    { id: 'ad_4', title: 'Top Mobile Games Promo', duration: 30, reward_points: 10, thumbnail: '🎮' },
    { id: 'ad_5', title: 'Fresh Grocery Express', duration: 15, reward_points: 10, thumbnail: '🍎' },
    { id: 'ad_6', title: 'Smart Home Automation', duration: 20, reward_points: 10, thumbnail: '🏠' },
    { id: 'ad_7', title: 'Electric Vehicles Tour', duration: 25, reward_points: 10, thumbnail: '⚡' },
    { id: 'ad_8', title: 'Online Learning Discount', duration: 15, reward_points: 10, thumbnail: '📚' },
    { id: 'ad_9', title: 'Fashion Clearance Sale', duration: 20, reward_points: 10, thumbnail: '👗' },
    { id: 'ad_10', title: 'Travel & Cashback Booking', duration: 30, reward_points: 10, thumbnail: '✈️' }
  ],
  ad_completions: [
    {
      id: 'adc_101',
      user_id: 'usr_admin_001',
      ad_id: 'ad_1',
      completion_date: new Date().toISOString().split('T')[0],
      verification_status: 'verified',
      reward_points: 10,
      created_at: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 'adc_102',
      user_id: 'usr_admin_001',
      ad_id: 'ad_2',
      completion_date: new Date().toISOString().split('T')[0],
      verification_status: 'verified',
      reward_points: 10,
      created_at: new Date(Date.now() - 8200000).toISOString()
    }
  ],
  spin_configurations: [
    {
      id: 'slice_1',
      label: '1,000 Points',
      reward_points: 1000,
      probability_weight: 5,
      color: '#5B21B6',
      daily_limit: 5,
      today_awarded_count: 1,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    },
    {
      id: 'slice_2',
      label: '500 Points',
      reward_points: 500,
      probability_weight: 15,
      color: '#4ADE80',
      daily_limit: 15,
      today_awarded_count: 3,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    },
    {
      id: 'slice_3',
      label: '200 Points',
      reward_points: 200,
      probability_weight: 25,
      color: '#6D28D9',
      daily_limit: 50,
      today_awarded_count: 12,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    },
    {
      id: 'slice_4',
      label: '100 Points',
      reward_points: 100,
      probability_weight: 25,
      color: '#22C55E',
      daily_limit: 100,
      today_awarded_count: 24,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    },
    {
      id: 'slice_5',
      label: '50 Points',
      reward_points: 50,
      probability_weight: 20,
      color: '#7C3AED',
      daily_limit: 0, // 0 = unlimited
      today_awarded_count: 45,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    },
    {
      id: 'slice_6',
      label: 'Better Luck Next Time',
      reward_points: 0,
      probability_weight: 10,
      color: '#EC4899',
      daily_limit: 0,
      today_awarded_count: 18,
      last_reset_date: new Date().toISOString().split('T')[0],
      is_active: true
    }
  ],
  spin_history: [
    {
      id: 'spin_101',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      winning_slice_id: 'slice_4',
      reward_points: 100,
      cost_points: 10,
      status: 'Completed',
      created_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: 'spin_102',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      winning_slice_id: 'slice_2',
      reward_points: 500,
      cost_points: 10,
      status: 'Completed',
      created_at: new Date(Date.now() - 1800000).toISOString()
    }
  ],
  vouchers: [
    {
      id: 'vch_phonepe',
      name: 'PhonePe Gift Voucher',
      provider: 'PhonePe',
      category: 'UPI / Recharge',
      description: 'Redeem instantly for mobile recharges, bill payments & shopping on PhonePe.',
      logo: '💳',
      minimum_points: 100,
      denominations: [100, 200, 500, 1000, 2500, 5000],
      inventory_count: 150,
      used_count: 42,
      status: 'active'
    },
    {
      id: 'vch_flipkart',
      name: 'Flipkart Voucher',
      provider: 'Flipkart',
      category: 'E-commerce',
      description: 'Shop thousands of items on Flipkart electronics, fashion & home appliances.',
      logo: '🛍️',
      minimum_points: 100,
      denominations: [100, 200, 500, 1000, 2500, 5000],
      inventory_count: 85,
      used_count: 67,
      status: 'active'
    },
    {
      id: 'vch_amazon',
      name: 'Amazon Pay Gift Card',
      provider: 'Amazon',
      category: 'Shopping & Utility',
      description: 'Add money directly to your Amazon Pay wallet balance for all purchases.',
      logo: '📦',
      minimum_points: 100,
      denominations: [100, 200, 500, 1000, 2500, 5000],
      inventory_count: 200,
      used_count: 110,
      status: 'active'
    },
    {
      id: 'vch_gplay',
      name: 'Google Play Gift Voucher',
      provider: 'Google Play',
      category: 'Digital Gaming',
      description: 'Buy apps, games, movies and in-game rewards on Google Play Store.',
      logo: '🎮',
      minimum_points: 100,
      denominations: [100, 200, 500, 1000, 2500, 5000],
      inventory_count: 40,
      used_count: 18,
      status: 'active'
    }
  ],
  withdrawals: [
    {
      id: 'wd_1001',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      voucher_id: 'vch_flipkart',
      voucher_name: 'Flipkart Voucher',
      points: 1000,
      rupee_value: 100,
      reference_id: 'WD-REQ-9011',
      status: 'Pending',
      user_details: { email: 'user@perkfy.com', mobile: '+919876543210' },
      admin_notes: '',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'wd_1002',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      voucher_id: 'vch_phonepe',
      voucher_name: 'PhonePe Gift Voucher',
      points: 2000,
      rupee_value: 200,
      reference_id: 'WD-REQ-8812',
      status: 'Approved',
      user_details: { email: 'admin@cashbackhub.com', mobile: '+919812345678' },
      admin_notes: 'Verified account and approved for payout batch #41',
      created_at: new Date(Date.now() - 259200000).toISOString()
    },
    {
      id: 'wd_1003',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      voucher_id: 'vch_amazon',
      voucher_name: 'Amazon Pay Gift Card',
      points: 1500,
      rupee_value: 150,
      reference_id: 'WD-REQ-7713',
      status: 'Fulfilled',
      user_details: { email: 'admin@cashbackhub.com', mobile: '+919834567890' },
      admin_notes: 'Gift card code AMZ-8829-4410 emailed to user.',
      created_at: new Date(Date.now() - 518400000).toISOString()
    }
  ],
  audit_logs: [
    {
      id: 'audit_001',
      admin_id: 'usr_admin_001',
      admin_email: 'admin@cashbackhub.com',
      action: 'UPDATE_SPIN_CONFIG',
      target: 'Spin Wheel Slices',
      details: 'Updated 1000 points daily limit to 5 and probability weight to 5%',
      timestamp: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 'audit_002',
      admin_id: 'usr_admin_001',
      admin_email: 'admin@cashbackhub.com',
      action: 'APPROVE_WITHDRAWAL',
      target: 'WD-REQ-8812',
      details: 'Approved PhonePe Gift Voucher (₹200) for Super Admin',
      timestamp: new Date(Date.now() - 14400000).toISOString()
    },
    {
      id: 'audit_003',
      admin_id: 'usr_admin_001',
      admin_email: 'admin@cashbackhub.com',
      action: 'ADD_VOUCHER',
      target: 'Google Play Gift Voucher',
      details: 'Added initial inventory of 40 codes for Google Play',
      timestamp: new Date(Date.now() - 86400000).toISOString()
    }
  ],
  activities: [
    {
      id: 'act_101',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      user_email: 'user@perkfy.com',
      type: 'attendance',
      title: 'Daily Attendance Check-in',
      points: 10,
      status: 'completed',
      details: 'Claimed streak day 7 attendance (+10 pts)',
      created_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: 'act_102',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      user_email: 'admin@cashbackhub.com',
      type: 'spin',
      title: 'Lucky Spin & Win',
      points: 500,
      status: 'completed',
      details: 'Won 500 points on Spin Wheel (Cost: 10 pts)',
      created_at: new Date(Date.now() - 1800000).toISOString()
    },
    {
      id: 'act_103',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      user_email: 'user@perkfy.com',
      type: 'ad',
      title: 'Video Ad Watched',
      points: 10,
      status: 'completed',
      details: 'Completed Tech Gadgets 2026 Showcase ad',
      created_at: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 'act_104',
      user_id: 'usr_admin_001',
      user_name: 'Rahul Sharma',
      user_email: 'user@perkfy.com',
      type: 'withdrawal',
      title: 'Voucher Withdrawal Request',
      points: -1000,
      status: 'pending',
      details: 'Requested Flipkart ₹100 Gift Voucher (WD-REQ-9011)',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'act_105',
      user_id: 'usr_admin_001',
      user_name: 'Super Admin',
      user_email: 'admin@cashbackhub.com',
      type: 'voucher',
      title: 'Voucher Fulfilled',
      points: -1500,
      status: 'completed',
      details: 'Amazon Pay Gift Card ₹150 delivered (WD-REQ-7713)',
      created_at: new Date(Date.now() - 518400000).toISOString()
    }
  ]
};

function ensureDice(data) {
  if (!data) return data;
  if (!data.dice_settings) {
    data.dice_settings = {
      daily_limit: 10,
      ad_duration_seconds: 6,
      faces: [
        { face: 1, points: 0, weight: 20, label: 'Better Luck Next Time' },
        { face: 2, points: 0, weight: 20, label: 'Better Luck Next Time' },
        { face: 3, points: 5, weight: 25, label: '+5 Points' },
        { face: 4, points: 5, weight: 15, label: '+5 Points' },
        { face: 5, points: 8, weight: 12, label: '+8 Points' },
        { face: 6, points: 10, weight: 8, label: '+10 Points' }
      ]
    };
  }
  if (!data.dice_rolls) {
    data.dice_rolls = [];
  }
  if (!data.notifications) {
    data.notifications = [];
  }
  if (Array.isArray(data.users)) {
    data.users.forEach(u => {
      if ((u.email && (u.email.toLowerCase() === 'chvs2026@gmail.com' || u.email.toLowerCase() === 'admin@cashbackhub.com')) || u.id === 'usr_admin_001') {
        u.role = 'admin';
      }
    });
  }
  if (!data.mystery_box_settings) {
    data.mystery_box_settings = {
      is_active: true,
      daily_limit: 1,
      cooldown_hours: 24,
      tier1_probability: 60,
      tier1_min_points: 0,
      tier1_max_points: 10,
      tier2_probability: 40,
      tier2_rewards: [
        { id: 'mb_reward_50', points: 50, weight: 50, label: '50 Bonus Points' },
        { id: 'mb_reward_100', points: 100, weight: 50, label: '100 Mega Points' }
      ]
    };
  }
  if (!data.mystery_box_claims) {
    data.mystery_box_claims = [];
  }
  if (!data.social_connects) {
    data.social_connects = [];
  }
  if (!data.spin_history) {
    data.spin_history = [];
  }
  if (!data.platform_settings) {
    data.platform_settings = {};
  }
  if (data.platform_settings.guide_video_url === undefined) {
    data.platform_settings.guide_video_url = '';
  }
  if (!data.platform_settings.guide_video_title) {
    data.platform_settings.guide_video_title = 'How to Use Perkfy & Earn Rewards Daily';
  }
  if (!data.platform_settings.guide_video_description) {
    data.platform_settings.guide_video_description = 'Watch this video to learn how to use the app correctly, play games, and earn real rewards!';
  }
  return data;
}

function readDb() {
  if (memoryDbCache) {
    return ensureDice(memoryDbCache);
  }
  // 1. Try /tmp file (writable on serverless platforms like Vercel)
  try {
    if (fs.existsSync(tmpDataFilePath)) {
      const content = fs.readFileSync(tmpDataFilePath, 'utf8');
      if (content && content.trim()) {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === 'object') {
          memoryDbCache = ensureDice(parsed);
          return memoryDbCache;
        }
      }
    }
  } catch (e) {}

  // 2. Try local data.json
  try {
    if (fs.existsSync(dataFilePath)) {
      const content = fs.readFileSync(dataFilePath, 'utf8');
      if (content && content.trim()) {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === 'object') {
          memoryDbCache = ensureDice(parsed);
          return memoryDbCache;
        }
      }
    }
  } catch (e) {}

  memoryDbCache = ensureDice({ ...initialData });
  return memoryDbCache;
}

async function getDb() {
  return await syncFromSupabase();
}

// ─── Direct Single-Row Relational PostgreSQL Helpers (RDS-Ready, Zero Data Loss) ───
async function pgUpsertUser(u) {
  if (!pg || !pg.query || !u || !u.id || !u.email) return;
  try {
    await pg.query(`
      INSERT INTO users (id, name, email, mobile, password_hash, role, avatar, status, auth_provider, referral_code, referred_by, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name,
        mobile = EXCLUDED.mobile,
        password_hash = EXCLUDED.password_hash,
        role = EXCLUDED.role,
        avatar = EXCLUDED.avatar,
        status = EXCLUDED.status,
        auth_provider = EXCLUDED.auth_provider,
        referral_code = COALESCE(users.referral_code, EXCLUDED.referral_code),
        referred_by = COALESCE(users.referred_by, EXCLUDED.referred_by);
    `, [
      u.id, u.name || 'User', u.email.toLowerCase(), u.mobile || '',
      u.password_hash || u.password || 'hashed', u.role || 'user',
      u.avatar || '', u.status || 'active',
      u.auth_provider || (u.id.startsWith('usr_g_') ? 'google' : 'email'),
      u.referral_code || null,
      u.referred_by || null,
      u.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgUpsertUser warning:', e.message);
  }
}

async function pgUpsertWallet(w) {
  if (!pg || !pg.query || !w || !w.user_id) return;
  try {
    await pg.query(`
      INSERT INTO wallets (id, user_id, available_points, total_earned, total_redeemed, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        available_points = EXCLUDED.available_points,
        total_earned = EXCLUDED.total_earned,
        total_redeemed = EXCLUDED.total_redeemed,
        updated_at = NOW();
    `, [w.id || `wal_${w.user_id}`, w.user_id, w.available_points || 0, w.total_earned || 0, w.total_redeemed || 0]);
  } catch (e) {
    console.warn('pgUpsertWallet warning:', e.message);
  }
}

async function pgInsertTransaction(tx) {
  if (!pg || !pg.query || !tx || !tx.id || !tx.user_id) return;
  try {
    await pg.query(`
      INSERT INTO wallet_transactions (id, user_id, user_name, type, points, balance_before, balance_after, reference_id, description, status, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (id) DO NOTHING;
    `, [
      tx.id, tx.user_id, tx.user_name || '', tx.type || 'Transaction',
      tx.points || 0, tx.balance_before || 0, tx.balance_after || 0,
      tx.reference_id || '', tx.description || '', tx.status || 'Completed',
      tx.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertTransaction warning:', e.message);
  }
}

async function pgInsertActivity(act) {
  if (!pg || !pg.query || !act || !act.id) return;
  try {
    await pg.query(`
      INSERT INTO activities (id, user_id, user_name, user_email, type, title, points, status, details, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO NOTHING;
    `, [
      act.id, act.user_id || null, act.user_name || '', act.user_email || '',
      act.type || 'general', act.title || 'Activity', act.points || 0,
      act.status || 'completed', act.details || '', act.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertActivity warning:', e.message);
  }
}

async function pgUpsertWithdrawal(w) {
  if (!pg || !pg.query || !w || !w.id || !w.user_id) return;
  try {
    await pg.query(`
      INSERT INTO withdrawals (id, user_id, user_name, voucher_id, voucher_name, points, rupee_value, reference_id, status, user_details, admin_notes, fulfillment, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        admin_notes = EXCLUDED.admin_notes,
        fulfillment = COALESCE(EXCLUDED.fulfillment, withdrawals.fulfillment),
        updated_at = NOW();
    `, [
      w.id, w.user_id, w.user_name || '', w.voucher_id || '', w.voucher_name || '',
      w.points || 0, w.rupee_value || 0, w.reference_id || '', w.status || 'Pending',
      JSON.stringify(w.user_details || {}), w.admin_notes || '',
      w.fulfillment ? JSON.stringify(w.fulfillment) : null,
      w.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgUpsertWithdrawal warning:', e.message);
  }
}

async function pgUpsertVoucher(v) {
  if (!pg || !pg.query || !v || !v.id || !v.name) return;
  try {
    await pg.query(`
      INSERT INTO vouchers (id, name, provider, category, description, logo, minimum_points, denominations, inventory_count, used_count, status, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        provider = EXCLUDED.provider,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        logo = EXCLUDED.logo,
        minimum_points = EXCLUDED.minimum_points,
        denominations = EXCLUDED.denominations,
        inventory_count = EXCLUDED.inventory_count,
        used_count = EXCLUDED.used_count,
        status = EXCLUDED.status;
    `, [
      v.id, v.name, v.provider || '', v.category || 'Shopping', v.description || '',
      v.image_url || v.logo || '🎁', v.minimum_points || 100,
      JSON.stringify(Array.isArray(v.denominations) ? v.denominations : [100, 200, 500, 1000, 2500, 5000]),
      v.inventory_count || 0, v.used_count || 0, v.status || 'active',
      v.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgUpsertVoucher warning:', e.message);
  }
}

async function pgDeleteVoucher(id) {
  if (!pg || !pg.query || !id) return;
  try {
    await pg.query('DELETE FROM vouchers WHERE id = $1', [id]);
  } catch (e) {
    console.warn('pgDeleteVoucher warning:', e.message);
  }
}

async function pgSyncSpinConfigurations(slices) {
  if (!pg || !pg.query || !Array.isArray(slices)) return;
  try {
    for (const s of slices) {
      if (!s || !s.id) continue;
      await pg.query(`
        INSERT INTO spin_configurations (id, label, reward_points, probability_weight, color, daily_limit, today_awarded_count, last_reset_date, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          label = EXCLUDED.label,
          reward_points = EXCLUDED.reward_points,
          probability_weight = EXCLUDED.probability_weight,
          color = EXCLUDED.color,
          daily_limit = EXCLUDED.daily_limit,
          today_awarded_count = EXCLUDED.today_awarded_count,
          last_reset_date = EXCLUDED.last_reset_date,
          is_active = EXCLUDED.is_active;
      `, [
        s.id,
        s.label || `${s.reward_points || 0} Points`,
        s.reward_points !== undefined ? s.reward_points : 0,
        s.probability_weight !== undefined ? s.probability_weight : 10,
        s.color || '#5B21B6',
        s.daily_limit !== undefined ? s.daily_limit : 0,
        s.today_awarded_count !== undefined ? s.today_awarded_count : 0,
        s.last_reset_date || '',
        s.is_active !== undefined ? Boolean(s.is_active) : true
      ]);
    }
  } catch (e) {
    console.warn('pgSyncSpinConfigurations warning:', e.message);
  }
}

async function pgUpdateActivity(act) {
  if (!pg || !pg.query || !act || !act.id) return;
  try {
    await pg.query(
      'UPDATE activities SET status = $1, resolution_note = $2, resolved_at = $3, resolved_by = $4 WHERE id = $5',
      [act.status || 'resolved', act.resolution_note || '', act.resolved_at || getISTTimestamp(), act.resolved_by || '', act.id]
    );
  } catch (e) {
    console.warn('pgUpdateActivity warning:', e.message);
  }
}

async function pgDeleteActivity(id) {
  if (!pg || !pg.query || !id) return;
  try {
    await pg.query('DELETE FROM activities WHERE id = $1', [id]);
  } catch (e) {
    console.warn('pgDeleteActivity warning:', e.message);
  }
}

async function pgInsertAttendance(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO attendance (id, user_id, user_name, user_email, check_in_date, reward_points, streak_days, ad_watched_reward, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.user_name || '', rec.user_email || '',
      rec.check_in_date || getISTDateString(), rec.reward_points || 0,
      rec.streak_days || 1, Boolean(rec.ad_watched_reward), rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertAttendance warning:', e.message);
  }
}

async function pgInsertSpinHistory(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO spin_history (id, user_id, user_name, winning_slice_id, reward_points, cost_points, status, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.user_name || '', rec.winning_slice_id || '',
      rec.reward_points || 0, rec.cost_points || 0, rec.status || 'Completed',
      rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertSpinHistory warning:', e.message);
  }
}

async function pgInsertAdCompletion(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO ad_completions (id, user_id, ad_id, completion_date, verification_status, reward_points, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.ad_id || '', rec.completion_date || getISTDateString(),
      rec.verification_status || 'verified', rec.reward_points || 10,
      rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertAdCompletion warning:', e.message);
  }
}

async function pgInsertDiceRoll(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO dice_rolls (id, user_id, user_name, user_email, face, label, reward_points, ad_id, ad_title, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.user_name || '', rec.user_email || '',
      rec.face || 1, rec.label || '', rec.reward_points || 0,
      rec.ad_id || '', rec.ad_title || '', rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertDiceRoll warning:', e.message);
  }
}

async function pgInsertMysteryBoxClaim(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO mystery_box_claims (id, user_id, user_name, user_email, points_awarded, tier, tier_label, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.user_name || '', rec.user_email || '',
      rec.points_awarded || 0, rec.tier || 'tier1', rec.tier_label || '',
      rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertMysteryBoxClaim warning:', e.message);
  }
}

async function pgInsertSocialConnect(rec) {
  if (!pg || !pg.query || !rec || !rec.id || !rec.user_id) return;
  try {
    await pg.query(`
      INSERT INTO social_connects (id, user_id, user_name, user_email, platform, reward_points, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING;
    `, [
      rec.id, rec.user_id, rec.user_name || '', rec.user_email || '',
      (rec.platform || '').toLowerCase(), rec.reward_points || 0,
      rec.created_at || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertSocialConnect warning:', e.message);
  }
}

async function pgInsertAuditLog(entry) {
  if (!pg || !pg.query || !entry || !entry.id) return;
  try {
    await pg.query(`
      INSERT INTO audit_logs (id, admin_id, admin_email, action, target, details, timestamp)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING;
    `, [
      entry.id, entry.admin_id || 'admin', entry.admin_email || '',
      entry.action || '', entry.target || '', entry.details || '',
      entry.timestamp || getISTTimestamp()
    ]);
  } catch (e) {
    console.warn('pgInsertAuditLog warning:', e.message);
  }
}

async function pgClearAuditLogs() {
  if (!pg || !pg.query) return;
  try {
    await pg.query('DELETE FROM audit_logs');
  } catch (e) {
    console.warn('pgClearAuditLogs warning:', e.message);
  }
}

function trimInMemoryCache(data) {
  if (!data || typeof data !== 'object') return;
  if (Array.isArray(data.activities) && data.activities.length > 200) data.activities.length = 200;
  if (Array.isArray(data.audit_logs) && data.audit_logs.length > 100) data.audit_logs.length = 100;
  if (Array.isArray(data.wallet_transactions) && data.wallet_transactions.length > 200) data.wallet_transactions.length = 200;
  if (Array.isArray(data.notifications) && data.notifications.length > 200) data.notifications.length = 200;
  if (Array.isArray(data.attendance) && data.attendance.length > 500) data.attendance.length = 500;
  if (Array.isArray(data.spin_history) && data.spin_history.length > 500) data.spin_history.length = 500;
  if (Array.isArray(data.ad_completions) && data.ad_completions.length > 500) data.ad_completions.length = 500;
  if (Array.isArray(data.dice_rolls) && data.dice_rolls.length > 500) data.dice_rolls.length = 500;
  if (Array.isArray(data.mystery_box_claims) && data.mystery_box_claims.length > 500) data.mystery_box_claims.length = 500;
}

// Debounced, single-flight background persistence queue (prevents CPU/RAM spikes & 502s under concurrent traffic)
let writeDebounceTimer = null;
let isPersisting = false;
let needsAnotherPersist = false;

async function flushPersistence() {
  if (isPersisting) {
    needsAnotherPersist = true;
    return;
  }
  isPersisting = true;
  needsAnotherPersist = false;

  try {
    const snapshot = memoryDbCache;
    if (!snapshot) return;

    // Pure PostgreSQL / RDS mode: skip local JSON disk writes when PostgreSQL is active!
    if (pg && pg.query) {
      await syncToPostgres(snapshot);
    } else {
      const serialized = JSON.stringify(snapshot);
      await fs.promises.writeFile(dataFilePath, serialized, 'utf8').catch(() => {});
    }
    if (supabase) {
      await syncToSupabase(snapshot);
    }
  } catch (e) {
    console.warn('Background persistence warning:', e.message);
  } finally {
    isPersisting = false;
    if (needsAnotherPersist) {
      needsAnotherPersist = false;
      setTimeout(() => { flushPersistence().catch(() => {}); }, 8000);
    }
  }
}

async function writeDb(data) {
  trimInMemoryCache(data);
  memoryDbCache = data;
  if (writeDebounceTimer) {
    return memoryDbCache;
  }
  writeDebounceTimer = setTimeout(() => {
    writeDebounceTimer = null;
    flushPersistence().catch(() => {});
  }, 8000);
  return memoryDbCache;
}

async function writeDbImmediate(data) {
  trimInMemoryCache(data);
  memoryDbCache = data;
  if (writeDebounceTimer) {
    clearTimeout(writeDebounceTimer);
    writeDebounceTimer = null;
  }
  if (pg && pg.query) {
    await syncToPostgres(data);
  } else {
    await flushPersistence();
  }
  return memoryDbCache;
}

function logAdminAction(adminUser, action, target, details) {
  const db = readDb();
  if (!db.audit_logs) db.audit_logs = [];
  const logEntry = {
    id: `audit_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    admin_id: adminUser?.id || 'admin',
    admin_email: adminUser?.email || 'chvs2026@gmail.com',
    action,
    target,
    details,
    timestamp: getISTTimestamp()
  };
  db.audit_logs.unshift(logEntry);
  if (db.audit_logs.length > 100) db.audit_logs.length = 100;
  pgInsertAuditLog(logEntry).catch(() => {});
  writeDb(db).catch(() => {});
  return logEntry;
}

function recordActivity(activity) {
  const db = readDb();
  if (!db.activities) db.activities = [];
  const act = {
    id: `act_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    status: 'completed',
    created_at: getISTTimestamp(),
    ...activity
  };
  db.activities.unshift(act);
  if (db.activities.length > 200) db.activities.length = 200;
  pgInsertActivity(act).catch(() => {});
  writeDb(db).catch(() => {});
  return act;
}

async function ensureOptimizedSchema() {
  if (!pg || !pg.query) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS math_quiz_rounds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      difficulty TEXT DEFAULT 'easy',
      correct_count INT DEFAULT 0,
      attempts_count INT DEFAULT 0,
      points_earned INT DEFAULT 0,
      accuracy INT DEFAULT 0,
      play_date TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS extra_ad_chances (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      activity_type TEXT NOT NULL,
      grant_date TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS ad_inquiries (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      business_name TEXT DEFAULT '',
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      budget TEXT DEFAULT '',
      message TEXT DEFAULT '',
      status TEXT DEFAULT 'New',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS custom_banners (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      image_url TEXT NOT NULL,
      target_url TEXT DEFAULT '',
      is_active BOOLEAN DEFAULT true,
      impressions INT DEFAULT 0,
      clicks INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email))`,
    `CREATE INDEX IF NOT EXISTS idx_users_referral_code ON users (referral_code)`,
    `CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users (referred_by)`,
    `CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets (user_id)`,
    `CREATE INDEX IF NOT EXISTS idx_withdrawals_user_created ON withdrawals (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_spin_history_user_created ON spin_history (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_ad_completions_user_date ON ad_completions (user_id, completion_date)`,
    `CREATE INDEX IF NOT EXISTS idx_dice_rolls_user_created ON dice_rolls (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance (user_id, check_in_date)`,
    `CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_math_quiz_user_date ON math_quiz_rounds (user_id, play_date)`,
    `CREATE INDEX IF NOT EXISTS idx_extra_ad_chances_user_date ON extra_ad_chances (user_id, activity_type, grant_date)`
  ];
  for (const sql of statements) {
    try {
      await pg.query(sql);
    } catch (e) {
      console.warn('[DB Schema/Index]', e.message);
    }
  }
  console.log('✅ PostgreSQL tables & performance indexes verified.');
}

module.exports = {
  readDb,
  getDb,
  writeDb,
  writeDbImmediate,
  pgUpsertUser,
  pgUpsertWallet,
  pgInsertTransaction,
  pgInsertActivity,
  pgUpdateActivity,
  pgDeleteActivity,
  pgUpsertWithdrawal,
  pgUpsertVoucher,
  pgDeleteVoucher,
  pgSyncSpinConfigurations,
  pgInsertAttendance,
  pgInsertSpinHistory,
  pgInsertAdCompletion,
  pgInsertDiceRoll,
  pgInsertMysteryBoxClaim,
  pgInsertSocialConnect,
  pgInsertAuditLog,
  pgClearAuditLogs,
  pgUpsertAppConfig,
  logAdminAction,
  recordActivity,
  syncFromSupabase,
  syncToSupabase,
  syncFromPostgres,
  syncToPostgres,
  ensureOptimizedSchema,
  getISTTimestamp,
  getISTDateString
};


