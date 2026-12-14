import { Platform, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { showInAppNotification } from './notificationService';
import api from './api';

// Google Official Test IDs (guaranteed to load during development & testing)
const GOOGLE_TEST_IDS = {
  REWARDED: 'ca-app-pub-3940256099942544/5224354917',
  INTERSTITIAL: 'ca-app-pub-3940256099942544/1033173712',
  APP_OPEN: 'ca-app-pub-3940256099942544/9257395921',
  BANNER: 'ca-app-pub-3940256099942544/6300978111',
};

// Registered Production AdMob IDs for Perkfy (Individual Account)
const PRODUCTION_IDS = {
  APP_ID: 'ca-app-pub-6123762634210917~5555744195',
  REWARDED: 'ca-app-pub-6123762634210917/2650379253',
  INTERSTITIAL: 'ca-app-pub-6123762634210917/9813544241',
  APP_OPEN: 'ca-app-pub-6123762634210917/6550840670',
  BANNER: 'ca-app-pub-6123762634210917/4200009503',
};

// Registered Unity LevelPlay Mediation Credentials (ironSource + Unity Ads + InMobi)
export const UNITY_ADS_CONFIG = {
  GAME_ID: '2a8e067e5',
  REWARDED: '5hhce4zso0v1r538',
  INTERSTITIAL: 'uqabrwufny2gu235',
  BANNER: 'Banner_Android',
  TEST_MODE: false,
};

// Set to false to use real production AdMob IDs
export const USE_TEST_ADS = false;
export const AD_REQUEST_OPTIONS = {
  requestNonPersonalizedAdsOnly: false,
};

// Ad Provider Strategy:
// 'ADMOB_ONLY': 100% Google AdMob (no Unity fallback or 3-min lockout)
// 'ADMOB_FIRST': Per-user, per-attempt AdMob -> Unity Ads fallback (with 3-min temporary AdMob cooldown on failure)
// 'UNITY_FIRST': Requests Unity Ads first (with instant AdMob fallback)
// 'UNITY_ONLY': 100% Unity Ads
export type AdProviderStrategy = 'ADMOB_FIRST' | 'UNITY_FIRST' | 'UNITY_ONLY' | 'ADMOB_ONLY';
export let CURRENT_AD_STRATEGY: AdProviderStrategy = 'ADMOB_ONLY';

export type AdFormatKey = 'rewarded' | 'interstitial';
export type AdAttemptResult = 'completed' | 'skipped' | 'load_failed';

interface DailyAdProviderState {
  date: string;
  rewardedAdmobExhausted: boolean;
  interstitialAdmobExhausted: boolean;
}

const DAILY_AD_STATE_KEY = 'perkfy_daily_ad_provider_state';
let cachedDailyAdState: DailyAdProviderState | null = null;

// Mobile-friendly timeouts + short 3-minute per-format AdMob retry cooldown (per device only)
const ADMOB_REWARDED_LOAD_TIMEOUT_MS = 9000;
const ADMOB_INTERSTITIAL_LOAD_TIMEOUT_MS = 7000;
const UNITY_INIT_TIMEOUT_MS = 15000;
const UNITY_LOAD_TIMEOUT_MS = 15000;
const ADMOB_TEMP_COOLDOWN_MS = 3 * 60 * 1000;
const DEFAULT_ACTIVITY_COOLDOWN_SECONDS = 15;

const admobLastFailedAt: Record<AdFormatKey, number> = {
  rewarded: 0,
  interstitial: 0,
};

/**
 * Returns the current date string in Asia/Kolkata (IST) as YYYY-MM-DD.
 */
export function getTodayISTDateString(nowMs: number = Date.now()): string {
  const istMs = nowMs + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().split('T')[0];
}

function createFreshDailyState(date: string): DailyAdProviderState {
  return {
    date,
    rewardedAdmobExhausted: false,
    interstitialAdmobExhausted: false,
  };
}

export async function loadDailyAdProviderState(
  nowMs: number = Date.now()
): Promise<DailyAdProviderState> {
  const today = getTodayISTDateString(nowMs);
  if (cachedDailyAdState && cachedDailyAdState.date === today) {
    return cachedDailyAdState;
  }
  const fresh = createFreshDailyState(today);
  cachedDailyAdState = fresh;
  try {
    await AsyncStorage.setItem(DAILY_AD_STATE_KEY, JSON.stringify(fresh));
  } catch {}
  return fresh;
}

export async function isAdmobExhaustedToday(
  format: AdFormatKey,
  nowMs: number = Date.now()
): Promise<boolean> {
  const lastFail = admobLastFailedAt[format];
  return lastFail > 0 && (nowMs - lastFail) < ADMOB_TEMP_COOLDOWN_MS;
}

export async function markAdmobExhaustedToday(
  format: AdFormatKey,
  nowMs: number = Date.now()
): Promise<void> {
  admobLastFailedAt[format] = nowMs;
  console.log(`[AdService] AdMob ${format} temporarily paused for 3 mins on this device; routing to Unity Ads.`);
}

export function clearAdmobCooldown(format: AdFormatKey): void {
  admobLastFailedAt[format] = 0;
}

let lastStrategySyncAt = 0;
let strategySyncPromise: Promise<void> | null = null;
const RESUME_SYNC_MIN_GAP_MS = 15000;

export function resetDailyAdStateCacheForTests(): void {
  cachedDailyAdState = null;
  admobLastFailedAt.rewarded = 0;
  admobLastFailedAt.interstitial = 0;
  lastStrategySyncAt = 0;
  strategySyncPromise = null;
  preloadedRewardedAd = null;
  inFlightRewardedPreload = null;
  isUnityRewardedPreloaded = false;
  lastUnityInitError = null;
  lastAdTimestamp = 0;
  AD_COOLDOWN_MS = DEFAULT_ACTIVITY_COOLDOWN_SECONDS * 1000;
  notifyCooldownListeners();
}

export async function syncAdStrategyFromBackend(): Promise<void> {
  if (strategySyncPromise) return strategySyncPromise;

  strategySyncPromise = (async () => {
    try {
      const res = await withTimeout(api.get('/platform-settings'), 5000, 'Backend settings sync');
      const ps = res.data?.platform_settings;
      const remoteStrategy = ps?.ad_strategy;
      if (
        remoteStrategy === 'ADMOB_FIRST' ||
        remoteStrategy === 'UNITY_FIRST' ||
        remoteStrategy === 'UNITY_ONLY' ||
        remoteStrategy === 'ADMOB_ONLY'
      ) {
        CURRENT_AD_STRATEGY = remoteStrategy;
        console.log('[AdService] Remote ad strategy synced from backend:', CURRENT_AD_STRATEGY);
      }

      if (ps?.levelplay_app_key && String(ps.levelplay_app_key).trim()) {
        const nextGameId = String(ps.levelplay_app_key).trim();
        if (nextGameId !== UNITY_ADS_CONFIG.GAME_ID) {
          UNITY_ADS_CONFIG.GAME_ID = nextGameId;
          isUnityInitialized = false;
          unityInitPromise = null;
          lastUnityInitError = null;
          isUnityRewardedPreloaded = false;
        }
      }
      if (ps?.levelplay_rewarded_id && String(ps.levelplay_rewarded_id).trim()) {
        UNITY_ADS_CONFIG.REWARDED = String(ps.levelplay_rewarded_id).trim();
      }
      if (ps?.levelplay_interstitial_id && String(ps.levelplay_interstitial_id).trim()) {
        UNITY_ADS_CONFIG.INTERSTITIAL = String(ps.levelplay_interstitial_id).trim();
      }
      if (ps?.activity_cooldown_seconds !== undefined) {
        const parsedSec = Number(ps.activity_cooldown_seconds);
        if (Number.isFinite(parsedSec) && parsedSec >= 0 && parsedSec <= 300) {
          AD_COOLDOWN_MS = Math.round(parsedSec) * 1000;
          notifyCooldownListeners();
        }
      }
      lastStrategySyncAt = Date.now();
    } catch (err) {
      console.log('[AdService] Using default ad strategy:', CURRENT_AD_STRATEGY);
    } finally {
      strategySyncPromise = null;
    }
  })();

  return strategySyncPromise;
}

/**
 * Event-driven sync called only when the app returns to the foreground (no background polling).
 */
export function syncAdStrategyOnResume(): void {
  if (Date.now() - lastStrategySyncAt < RESUME_SYNC_MIN_GAP_MS) return;
  syncAdStrategyFromBackend()
    .then(() => {
      if (CURRENT_AD_STRATEGY !== 'ADMOB_ONLY' && !isUnityInitialized) {
        initUnityAds().catch(() => {});
      }
      if (CURRENT_AD_STRATEGY !== 'UNITY_ONLY' && isAdMobInitialized && !preloadedRewardedAd?.loaded) {
        preloadRewardedAd().catch(() => {});
      }
    })
    .catch(() => {});
}

export const AD_UNIT_IDS = {
  REWARDED: USE_TEST_ADS ? GOOGLE_TEST_IDS.REWARDED : PRODUCTION_IDS.REWARDED,
  INTERSTITIAL: USE_TEST_ADS ? GOOGLE_TEST_IDS.INTERSTITIAL : PRODUCTION_IDS.INTERSTITIAL,
  APP_OPEN: USE_TEST_ADS ? GOOGLE_TEST_IDS.APP_OPEN : PRODUCTION_IDS.APP_OPEN,
  BANNER: USE_TEST_ADS ? GOOGLE_TEST_IDS.BANNER : PRODUCTION_IDS.BANNER,
};

let mobileAdsModule: any = null;
let unityAdsModule: any = null;
let isAdMobInitialized = false;
let isUnityInitialized = false;
let unityInitPromise: Promise<boolean> | null = null;
let lastUnityInitError: any = null;
let preloadedRewardedAd: any = null;
let inFlightRewardedPreload: Promise<any | null> | null = null;
let isUnityRewardedPreloaded = false;
let unityRewardedPreloadPromise: Promise<boolean> | null = null;

// Global state trackers for collision prevention, session management, and cross-activity pacing
let isAnyAdActive = false;
let hasShownSessionLoginAd = false;
let lastAdTimestamp = 0;
let AD_COOLDOWN_MS = DEFAULT_ACTIVITY_COOLDOWN_SECONDS * 1000;
const cooldownListeners = new Set<() => void>();

function notifyCooldownListeners(): void {
  cooldownListeners.forEach((listener) => {
    try {
      listener();
    } catch {}
  });
}

export function setLastAdCompletedAt(nowMs: number = Date.now()): void {
  lastAdTimestamp = nowMs;
  notifyCooldownListeners();
}

export function getActivityCooldownMs(): number {
  return AD_COOLDOWN_MS;
}

export function getActivityCooldownEndsAt(): number {
  return lastAdTimestamp > 0 && AD_COOLDOWN_MS > 0 ? lastAdTimestamp + AD_COOLDOWN_MS : 0;
}

export function getRemainingActivityCooldownSec(nowMs: number = Date.now()): number {
  if (lastAdTimestamp <= 0 || AD_COOLDOWN_MS <= 0) return 0;
  const remainingMs = lastAdTimestamp + AD_COOLDOWN_MS - nowMs;
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function getActivityCooldownNoticeMessage(remainingSec: number): string {
  return `Cooldown time is running (${remainingSec}s left). Please wait before doing another activity.`;
}

export function notifyActivityCooldown(remainingSec: number = getRemainingActivityCooldownSec()): number {
  if (remainingSec <= 0) return 0;
  showInAppNotification(
    'Activity Cooldown Running ⏳',
    getActivityCooldownNoticeMessage(remainingSec),
    'info'
  );
  return remainingSec;
}

export function subscribeActivityCooldown(listener: () => void): () => void {
  cooldownListeners.add(listener);
  return () => {
    cooldownListeners.delete(listener);
  };
}

export function isAnyAdShowing(): boolean {
  return isAnyAdActive;
}

export function hasShownSessionAd(): boolean {
  return hasShownSessionLoginAd;
}

export function resetSessionLoginAdFlag(): void {
  hasShownSessionLoginAd = false;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

// Safely lazy-load AdMob native module
function getMobileAdsModule() {
  if (mobileAdsModule) return mobileAdsModule;
  try {
    const mod = require('react-native-google-mobile-ads');
    mobileAdsModule = mod;
    return mod;
  } catch (e) {
    console.log('[AdMob] Native module not loaded (running in Expo Go or web fallback)');
    return null;
  }
}

// Safely lazy-load Unity Ads native module (PerkfyUnityAds Java bridge)
function getUnityAdsModule() {
  if (unityAdsModule) return unityAdsModule;
  if (Platform.OS !== 'android') return null;
  try {
    const mod = NativeModules.PerkfyUnityAds;
    if (mod) {
      unityAdsModule = mod;
      return mod;
    }
    return null;
  } catch (e) {
    console.log('[UnityAds] Native module not loaded:', e);
    return null;
  }
}

/**
 * Report an ad failure only when a user-initiated ad tap fails (no background polling).
 */
function reportAdClientError(provider: 'admob' | 'unity', format: AdFormatKey, err: any): void {
  try {
    const code = String(err?.code || err?.name || 'unknown').slice(0, 80);
    const msg = String(err?.message || err || 'unknown error').slice(0, 200);
    api.post('/ads/client-error', {
      provider,
      format,
      strategy: CURRENT_AD_STRATEGY,
      error_code: code,
      error_message: msg,
      brand: Device.brand || 'unknown',
      model: Device.modelName || 'unknown',
      os_version: Device.osVersion || String(Platform.Version),
      app_version: '1.2.8',
    }).catch(() => {});
  } catch {}
}

/**
 * Single-flight one-shot AdMob Rewarded preload (no retry loops or background polling).
 */
export function preloadRewardedAd(): Promise<any | null> {
  if (CURRENT_AD_STRATEGY === 'UNITY_ONLY') return Promise.resolve(null);
  if (preloadedRewardedAd && preloadedRewardedAd.loaded) {
    return Promise.resolve(preloadedRewardedAd);
  }
  if (inFlightRewardedPreload) {
    return inFlightRewardedPreload;
  }

  const mod = getMobileAdsModule();
  if (!mod || !mod.RewardedAd || !mod.RewardedAdEventType) {
    return Promise.resolve(null);
  }

  const { RewardedAd, RewardedAdEventType, AdEventType } = mod;

  inFlightRewardedPreload = new Promise<any | null>((resolve) => {
    let settled = false;
    let unsubLoaded: (() => void) | null = null;
    let unsubError: (() => void) | null = null;

    const finishPreload = (adInstance: any | null) => {
      if (settled) return;
      settled = true;
      inFlightRewardedPreload = null;
      try { unsubLoaded?.(); } catch {}
      try { unsubError?.(); } catch {}
      resolve(adInstance);
    };

    try {
      const ad = RewardedAd.createForAdRequest(AD_UNIT_IDS.REWARDED, AD_REQUEST_OPTIONS);

      unsubLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        preloadedRewardedAd = ad;
        admobLastFailedAt.rewarded = 0;
        console.log('[AdMob] Preloaded next rewarded ad');
        finishPreload(ad);
      });

      unsubError = ad.addAdEventListener(
        AdEventType?.ERROR || 'error',
        (err: any) => {
          if (preloadedRewardedAd === ad) preloadedRewardedAd = null;
          console.warn('[AdMob] Rewarded preload error:', err?.code || err?.message || err);
          finishPreload(null);
        }
      );

      ad.load();
    } catch (e) {
      finishPreload(null);
    }
  });

  return inFlightRewardedPreload;
}

/**
 * Initialize Google Mobile Ads SDK
 */
export async function initAdMobService(): Promise<void> {
  if (isAdMobInitialized) return;
  const mod = getMobileAdsModule();
  if (!mod) return;

  try {
    const mobileAds = mod.default || mod;
    await mobileAds().initialize();
    isAdMobInitialized = true;
    console.log('[AdMob] Google Mobile Ads initialized successfully (Test Mode:', USE_TEST_ADS, ')');
    if (CURRENT_AD_STRATEGY !== 'UNITY_ONLY') {
      preloadRewardedAd().catch(() => {});
    }
  } catch (err) {
    console.warn('[AdMob] Initialization warning:', err);
  }
}

/**
 * Initialize Standalone Unity Ads SDK (deduplicated single-flight init)
 */
export async function initUnityAds(): Promise<boolean> {
  if (isUnityInitialized) return true;
  if (unityInitPromise) return unityInitPromise;

  const unity = getUnityAdsModule();
  if (!unity) {
    lastUnityInitError = 'UNITY_MODULE_NULL';
    return false;
  }

  lastUnityInitError = null;
  unityInitPromise = (async () => {
    try {
      await withTimeout(
        unity.initialize(UNITY_ADS_CONFIG.GAME_ID, UNITY_ADS_CONFIG.TEST_MODE),
        UNITY_INIT_TIMEOUT_MS,
        'Unity initialize'
      );
      isUnityInitialized = true;
      lastUnityInitError = null;
      console.log(
        '[UnityAds] Standalone Unity Ads initialized successfully with Game ID:',
        UNITY_ADS_CONFIG.GAME_ID,
        'Placements:',
        UNITY_ADS_CONFIG.REWARDED,
        UNITY_ADS_CONFIG.INTERSTITIAL
      );
      return true;
    } catch (err) {
      lastUnityInitError = err;
      console.warn('[UnityAds] Initialization warning:', err);
      unityInitPromise = null;
      return false;
    }
  })();

  return unityInitPromise;
}

/**
 * One-shot preload for Unity Rewarded placement when Unity strategy is enabled.
 */
function preloadUnityRewardedAd(): Promise<boolean> {
  if (isUnityRewardedPreloaded) return Promise.resolve(true);
  if (unityRewardedPreloadPromise) return unityRewardedPreloadPromise;

  const unity = getUnityAdsModule();
  if (!unity) return Promise.resolve(false);

  unityRewardedPreloadPromise = (async () => {
    try {
      const ready = await initUnityAds();
      if (!ready) return false;
      await withTimeout(
        unity.load(UNITY_ADS_CONFIG.REWARDED),
        UNITY_LOAD_TIMEOUT_MS,
        'Unity rewarded preload'
      );
      isUnityRewardedPreloaded = true;
      return true;
    } catch {
      isUnityRewardedPreloaded = false;
      return false;
    } finally {
      unityRewardedPreloadPromise = null;
    }
  })();

  return unityRewardedPreloadPromise;
}

/**
 * Sync remote ad config first, then initialize active ad engine(s).
 */
export async function initAdService(): Promise<void> {
  await syncAdStrategyFromBackend();
  const tasks: Promise<any>[] = [loadDailyAdProviderState()];
  if (CURRENT_AD_STRATEGY !== 'UNITY_ONLY') {
    tasks.push(initAdMobService());
  }
  if (CURRENT_AD_STRATEGY !== 'ADMOB_ONLY') {
    tasks.push(
      initUnityAds().then((ready) => {
        if (ready && (CURRENT_AD_STRATEGY === 'UNITY_ONLY' || CURRENT_AD_STRATEGY === 'UNITY_FIRST')) {
          return preloadUnityRewardedAd();
        }
        return false;
      })
    );
  }
  await Promise.allSettled(tasks);
}

/**
 * Internal: Execute a Unity Rewarded Ad
 */
async function executeUnityRewardedAd(): Promise<AdAttemptResult> {
  const unity = getUnityAdsModule();
  if (!unity) {
    console.log('[UnityAds] Module unavailable for rewarded ad');
    reportAdClientError('unity', 'rewarded', 'UNITY_MODULE_NULL');
    return 'load_failed';
  }

  try {
    const ready = await initUnityAds();
    if (!ready) {
      reportAdClientError('unity', 'rewarded', lastUnityInitError || 'UNITY_INIT_FAILED');
      return 'load_failed';
    }

    if (!isUnityRewardedPreloaded) {
      console.log('[UnityAds] Loading rewarded ad for placement:', UNITY_ADS_CONFIG.REWARDED);
      await withTimeout(
        unity.load(UNITY_ADS_CONFIG.REWARDED),
        UNITY_LOAD_TIMEOUT_MS,
        'Unity rewarded load'
      );
    }
    isUnityRewardedPreloaded = false;

    console.log('[UnityAds] Rewarded ad loaded. Showing now...');
    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.REWARDED);
    isAnyAdActive = false;
    setLastAdCompletedAt();

    console.log('[UnityAds] Rewarded ad outcome:', result);
    if (CURRENT_AD_STRATEGY === 'UNITY_ONLY' || CURRENT_AD_STRATEGY === 'UNITY_FIRST') {
      preloadUnityRewardedAd().catch(() => {});
    }
    return (result?.completed === true || String(result?.state || '').toLowerCase() === 'completed') ? 'completed' : 'skipped';
  } catch (err) {
    isAnyAdActive = false;
    isUnityRewardedPreloaded = false;
    console.warn('[UnityAds] Rewarded ad load/show failed:', err);
    reportAdClientError('unity', 'rewarded', err);
    return 'load_failed';
  }
}

/**
 * Internal: Execute an AdMob Rewarded Ad (consumes ready or in-flight preloaded ad first)
 */
async function executeAdMobRewardedAd(): Promise<AdAttemptResult> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.RewardedAd || !mod.RewardedAdEventType) {
    console.log('[AdMob] Module unavailable for rewarded ad');
    return 'load_failed';
  }

  const { RewardedAd, RewardedAdEventType, AdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.REWARDED;

  // If a one-shot preload is ready or currently in-flight, reuse that single request
  let preloadedCandidate = preloadedRewardedAd && preloadedRewardedAd.loaded ? preloadedRewardedAd : null;
  if (!preloadedCandidate && inFlightRewardedPreload) {
    try {
      preloadedCandidate = await withTimeout(
        inFlightRewardedPreload,
        ADMOB_REWARDED_LOAD_TIMEOUT_MS,
        'AdMob in-flight preload'
      );
    } catch {
      preloadedCandidate = null;
    }
  }

  return new Promise<AdAttemptResult>((resolve) => {
    let didLoad = false;
    let hasEarned = false;
    let isFinished = false;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;

    let unsubscribeLoaded: (() => void) | null = null;
    let unsubscribeEarned: (() => void) | null = null;
    let unsubscribeClosed: (() => void) | null = null;
    let unsubscribeError: (() => void) | null = null;

    const cleanupListeners = () => {
      try { unsubscribeLoaded?.(); } catch {}
      try { unsubscribeEarned?.(); } catch {}
      try { unsubscribeClosed?.(); } catch {}
      try { unsubscribeError?.(); } catch {}
      unsubscribeLoaded = null;
      unsubscribeEarned = null;
      unsubscribeClosed = null;
      unsubscribeError = null;
    };

    const finish = (outcome: AdAttemptResult) => {
      if (isFinished) return;
      isFinished = true;
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      cleanupListeners();
      isAnyAdActive = false;
      if (didLoad) {
        setLastAdCompletedAt();
        clearAdmobCooldown('rewarded');
      }
      if (outcome !== 'load_failed') {
        preloadRewardedAd().catch(() => {});
      }
      resolve(outcome);
    };

    try {
      const usePreloaded = Boolean(preloadedCandidate && preloadedCandidate.loaded);
      const rewarded = usePreloaded
        ? preloadedCandidate
        : RewardedAd.createForAdRequest(adUnitId, AD_REQUEST_OPTIONS);
      if (usePreloaded) {
        if (preloadedRewardedAd === preloadedCandidate) preloadedRewardedAd = null;
        didLoad = true;
      }

      unsubscribeEarned = rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        hasEarned = true;
      });

      unsubscribeClosed = rewarded.addAdEventListener(
        AdEventType?.CLOSED || 'closed',
        () => {
          finish(hasEarned ? 'completed' : 'skipped');
        }
      );

      unsubscribeError = rewarded.addAdEventListener(
        AdEventType?.ERROR || 'error',
        (err: any) => {
          console.warn('[AdMob] Rewarded ad error (cap/limit/no-fill):', err);
          if (!didLoad) reportAdClientError('admob', 'rewarded', err);
          finish(didLoad ? 'skipped' : 'load_failed');
        }
      );

      if (usePreloaded) {
        isAnyAdActive = true;
        rewarded.show().catch((err: any) => {
          console.warn('[AdMob] Error showing preloaded rewarded ad:', err);
          didLoad = false;
          reportAdClientError('admob', 'rewarded', err);
          finish('load_failed');
        });
        return;
      }

      unsubscribeLoaded = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
        didLoad = true;
        if (loadTimer) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
        isAnyAdActive = true;
        rewarded.show().catch((err: any) => {
          console.warn('[AdMob] Error showing rewarded ad:', err);
          reportAdClientError('admob', 'rewarded', err);
          finish('load_failed');
        });
      });

      loadTimer = setTimeout(() => {
        if (!didLoad && !isFinished) {
          console.log('[AdMob] Rewarded ad load timeout or no fill from Google.');
          reportAdClientError('admob', 'rewarded', new Error('ADMOB_LOAD_TIMEOUT'));
          finish('load_failed');
        }
      }, ADMOB_REWARDED_LOAD_TIMEOUT_MS);

      rewarded.load();
    } catch (e) {
      console.warn('[AdMob] executeAdMobRewardedAd exception:', e);
      reportAdClientError('admob', 'rewarded', e);
      finish('load_failed');
    }
  });
}

/**
 * Per-User, Per-Attempt Provider Switcher:
 * - ADMOB_FIRST (default):
 *   Tries AdMob first. If AdMob fails on that tap, marks a short 3-minute cooldown
 *   on THIS device ONLY and immediately serves Unity Ads on the same tap.
 *   During the 3-minute cooldown, tries Unity Ads first; if Unity fails, retries AdMob.
 *   Never locks AdMob out for 24 hours and never affects other users.
 */
export async function runWithDailyProviderSwitch(
  format: AdFormatKey,
  runAdMob: () => Promise<AdAttemptResult>,
  runUnity: () => Promise<AdAttemptResult>,
  strategy: AdProviderStrategy = CURRENT_AD_STRATEGY,
  nowMs: number = Date.now()
): Promise<AdAttemptResult> {
  if (strategy === 'UNITY_ONLY') {
    console.log(`[AdService] Running 100% Unity Ads mode (${format})...`);
    return runUnity();
  }

  if (strategy === 'ADMOB_ONLY') {
    console.log(`[AdService] Running 100% Google AdMob mode (${format})...`);
    return runAdMob();
  }

  if (strategy === 'UNITY_FIRST') {
    console.log(`[AdService] Attempting Unity Ads first (${format})...`);
    const unityResult = await runUnity();
    if (unityResult === 'load_failed') {
      console.log(`[AdService] Unity failed (${format}). Falling back to Google AdMob...`);
      return runAdMob();
    }
    return unityResult;
  }

  // ADMOB_FIRST: Short 3-min per-device cooldown instead of all-day lockout
  const inTempCooldown = await isAdmobExhaustedToday(format, nowMs);
  if (inTempCooldown) {
    console.log(`[AdService] AdMob in 3m cooldown for ${format}. Trying Unity Ads first...`);
    const unityResult = await runUnity();
    if (unityResult !== 'load_failed') {
      return unityResult;
    }
    console.log(`[AdService] Unity failed during cooldown (${format}). Retrying AdMob...`);
    return runAdMob();
  }

  console.log(`[AdService] Attempting Google AdMob (${format})...`);
  const admobResult = await runAdMob();
  if (admobResult === 'load_failed') {
    console.log(`[AdService] Google AdMob ${format} failed/no-fill. Switching ${format} to Unity Ads immediately...`);
    await markAdmobExhaustedToday(format, nowMs);
    return runUnity();
  }

  return admobResult;
}

function guardBeforeAdShow(options?: {
  onCooldown?: (remainingSec: number) => void;
  onFailed?: () => void;
  onClosed?: () => void;
}): boolean {
  const remainingSec = getRemainingActivityCooldownSec();
  if (remainingSec > 0) {
    console.log(`[AdService] Global activity cooldown active (${remainingSec}s remaining).`);
    notifyActivityCooldown(remainingSec);
    options?.onCooldown?.(remainingSec);
    options?.onFailed?.();
    options?.onClosed?.();
    return true;
  }

  if (isAnyAdActive) {
    console.log('[AdService] Another ad is currently displaying.');
    options?.onFailed?.();
    options?.onClosed?.();
    return true;
  }

  return false;
}

/**
 * Show a Rewarded Ad (Dual-Engine: Per-user, per-attempt AdMob <-> Unity switch)
 * Strictly guarantees: No Ad Completed = No Points.
 */
export async function showRewardedAd(options?: {
  onRewarded?: () => void;
  onClosed?: () => void;
  onFailed?: () => void;
  onCooldown?: (remainingSec: number) => void;
}): Promise<boolean> {
  if (guardBeforeAdShow(options)) {
    return false;
  }

  const outcome = await runWithDailyProviderSwitch(
    'rewarded',
    executeAdMobRewardedAd,
    executeUnityRewardedAd
  );

  const rewarded = outcome === 'completed';

  if (rewarded) {
    console.log('[AdService] User successfully watched ad. Granting reward!');
    options?.onRewarded?.();
    options?.onClosed?.();
    return true;
  } else {
    console.log('[AdService] No ad was completed from active provider. Reward strictly withheld.');
    showInAppNotification(
      'Ad Notice',
      "Ad didn't come. Error. Please try again some time later.",
      'info'
    );
    options?.onFailed?.();
    options?.onClosed?.();
    return false;
  }
}

/**
 * Internal: Execute a Unity Interstitial Ad
 */
async function executeUnityInterstitialAd(): Promise<AdAttemptResult> {
  const unity = getUnityAdsModule();
  if (!unity) {
    reportAdClientError('unity', 'interstitial', 'UNITY_MODULE_NULL');
    return 'load_failed';
  }

  try {
    const ready = await initUnityAds();
    if (!ready) {
      reportAdClientError('unity', 'interstitial', lastUnityInitError || 'UNITY_INIT_FAILED');
      return 'load_failed';
    }

    console.log('[UnityAds] Loading interstitial for placement:', UNITY_ADS_CONFIG.INTERSTITIAL);
    await withTimeout(
      unity.load(UNITY_ADS_CONFIG.INTERSTITIAL),
      UNITY_LOAD_TIMEOUT_MS,
      'Unity interstitial load'
    );

    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.INTERSTITIAL);
    isAnyAdActive = false;
    setLastAdCompletedAt();
    return (result?.completed === true || String(result?.state || '').toLowerCase() === 'completed') ? 'completed' : 'skipped';
  } catch (err) {
    isAnyAdActive = false;
    console.warn('[UnityAds] Interstitial failed:', err);
    reportAdClientError('unity', 'interstitial', err);
    return 'load_failed';
  }
}

/**
 * Internal: Execute an AdMob Interstitial Ad
 */
function executeAdMobInterstitialAd(): Promise<AdAttemptResult> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.InterstitialAd || !mod.AdEventType) {
    return Promise.resolve('load_failed');
  }

  const { InterstitialAd, AdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.INTERSTITIAL;

  return new Promise<AdAttemptResult>((resolve) => {
    let didLoad = false;
    let didShow = false;
    let isFinished = false;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;

    let unsubscribeLoaded: (() => void) | null = null;
    let unsubscribeClosed: (() => void) | null = null;
    let unsubscribeError: (() => void) | null = null;

    const cleanupListeners = () => {
      try { unsubscribeLoaded?.(); } catch {}
      try { unsubscribeClosed?.(); } catch {}
      try { unsubscribeError?.(); } catch {}
      unsubscribeLoaded = null;
      unsubscribeClosed = null;
      unsubscribeError = null;
    };

    const finish = (outcome: AdAttemptResult) => {
      if (isFinished) return;
      isFinished = true;
      if (loadTimer) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      cleanupListeners();
      isAnyAdActive = false;
      if (didLoad) {
        setLastAdCompletedAt();
        clearAdmobCooldown('interstitial');
      }
      resolve(outcome);
    };

    try {
      const interstitial = InterstitialAd.createForAdRequest(adUnitId, AD_REQUEST_OPTIONS);

      unsubscribeLoaded = interstitial.addAdEventListener(AdEventType.LOADED, () => {
        didLoad = true;
        if (loadTimer) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
        isAnyAdActive = true;
        didShow = true;
        interstitial.show().catch((err: any) => {
          console.warn('[AdMob] Error showing interstitial ad:', err);
          finish('load_failed');
        });
      });

      unsubscribeClosed = interstitial.addAdEventListener(AdEventType.CLOSED, () => {
        finish(didShow ? 'completed' : 'skipped');
      });

      unsubscribeError = interstitial.addAdEventListener(AdEventType.ERROR, (err: any) => {
        console.warn('[AdMob] Interstitial ad load error:', err);
        finish(didLoad ? 'skipped' : 'load_failed');
      });

      loadTimer = setTimeout(() => {
        if (!didLoad && !isFinished) {
          finish('load_failed');
        }
      }, ADMOB_INTERSTITIAL_LOAD_TIMEOUT_MS);

      interstitial.load();
    } catch (e) {
      finish('load_failed');
    }
  });
}

/**
 * Show an Interstitial Ad (for Daily Attendance)
 */
export async function showInterstitialAd(options?: {
  onClosed?: () => void;
  onCooldown?: (remainingSec: number) => void;
}): Promise<boolean> {
  if (guardBeforeAdShow(options)) {
    return false;
  }

  const outcome = await runWithDailyProviderSwitch(
    'interstitial',
    executeAdMobInterstitialAd,
    executeUnityInterstitialAd
  );

  const success = outcome === 'completed' || outcome === 'skipped';
  options?.onClosed?.();
  return success;
}

let appOpenAdInstance: any = null;
let isAppOpenAdLoading = false;

export function preloadAppOpenAd() {
  const mod = getMobileAdsModule();
  if (!mod || !mod.AppOpenAd || !mod.AdEventType) return;
  if (isAppOpenAdLoading || (appOpenAdInstance && appOpenAdInstance.loaded)) return;

  isAppOpenAdLoading = true;
  const { AppOpenAd, AdEventType } = mod;

  try {
    const ad = AppOpenAd.createForAdRequest(AD_UNIT_IDS.APP_OPEN, AD_REQUEST_OPTIONS);

    ad.addAdEventListener(AdEventType.LOADED, () => {
      isAppOpenAdLoading = false;
      appOpenAdInstance = ad;
      console.log('[AdMob] App open ad preloaded');
    });

    ad.addAdEventListener(AdEventType.ERROR, (err: any) => {
      isAppOpenAdLoading = false;
      appOpenAdInstance = null;
      console.warn('[AdMob] App open ad preload error:', err);
    });

    ad.addAdEventListener(AdEventType.CLOSED, () => {
      isAnyAdActive = false;
      appOpenAdInstance = null;
      preloadAppOpenAd();
    });

    ad.load();
  } catch (err) {
    isAppOpenAdLoading = false;
  }
}

/**
 * Show App Open Ad safely
 */
export async function showAppOpenAd(): Promise<void> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.AppOpenAd || !mod.AdEventType) return;
  if (isAnyAdActive) return;

  if (appOpenAdInstance && appOpenAdInstance.loaded) {
    try {
      isAnyAdActive = true;
      await appOpenAdInstance.show();
      appOpenAdInstance = null;
      return;
    } catch (e) {
      console.warn('[AdMob] Failed to show preloaded app open ad:', e);
      isAnyAdActive = false;
      appOpenAdInstance = null;
    }
  }

  const { AppOpenAd, AdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.APP_OPEN;

  try {
    const appOpenAd = AppOpenAd.createForAdRequest(adUnitId, AD_REQUEST_OPTIONS);

    let hasShown = false;
    const unsubLoaded = appOpenAd.addAdEventListener(AdEventType.LOADED, () => {
      if (!hasShown && !isAnyAdActive) {
        hasShown = true;
        isAnyAdActive = true;
        appOpenAd.show().catch((e: any) => {
          console.log('[AdMob] App open ad show error', e);
          isAnyAdActive = false;
        });
      }
    });

    const unsubClosed = appOpenAd.addAdEventListener(AdEventType.CLOSED, () => {
      isAnyAdActive = false;
      unsubLoaded();
      unsubClosed();
      preloadAppOpenAd();
    });

    const unsubError = appOpenAd.addAdEventListener(AdEventType.ERROR, () => {
      isAnyAdActive = false;
      unsubLoaded();
      unsubClosed();
      unsubError();
    });

    appOpenAd.load();
  } catch (e) {
    isAnyAdActive = false;
    console.log('[AdMob] showAppOpenAd error', e);
  }
}

/**
 * Show Post-Login App Open Ad
 */
export async function showPostLoginAd(): Promise<void> {
  console.log('[AdMob] Post-login App Open ad bypassed during ad recovery phase.');
  return;
}
