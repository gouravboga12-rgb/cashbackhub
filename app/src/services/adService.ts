import { Platform, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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

// Registered Standalone Production Unity Ads Credentials for Perkfy
export const UNITY_ADS_CONFIG = {
  GAME_ID: '800454462',
  REWARDED: 'BP_Rewarded_Android',
  INTERSTITIAL: 'BP_Interstitial_Android',
  BANNER: 'BP_Banner_Android',
  TEST_MODE: false, // Production live ads
};

// Set to false to use real production AdMob IDs
export const USE_TEST_ADS = false;

// Ad Provider Strategy:
// 'ADMOB_FIRST': Daily per-format one-way switch (AdMob -> Unity on fail/cap, resets next IST day)
// 'UNITY_FIRST': Requests Unity Ads first (with instant AdMob fallback)
// 'UNITY_ONLY': 100% Unity Ads (if AdMob account is ever suspended or disabled)
// 'ADMOB_ONLY': 100% Google AdMob
export type AdProviderStrategy = 'ADMOB_FIRST' | 'UNITY_FIRST' | 'UNITY_ONLY' | 'ADMOB_ONLY';
export let CURRENT_AD_STRATEGY: AdProviderStrategy = 'ADMOB_FIRST';

export type AdFormatKey = 'rewarded' | 'interstitial';
export type AdAttemptResult = 'completed' | 'skipped' | 'load_failed';

interface DailyAdProviderState {
  date: string;
  rewardedAdmobExhausted: boolean;
  interstitialAdmobExhausted: boolean;
}

const DAILY_AD_STATE_KEY = 'perkfy_daily_ad_provider_state';
let cachedDailyAdState: DailyAdProviderState | null = null;

const ADMOB_REWARDED_LOAD_TIMEOUT_MS = 4500;
const ADMOB_INTERSTITIAL_LOAD_TIMEOUT_MS = 4000;
const UNITY_LOAD_TIMEOUT_MS = 8000;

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

/**
 * Loads per-format daily AdMob exhaustion state, automatically resetting at IST midnight.
 */
export async function loadDailyAdProviderState(
  nowMs: number = Date.now()
): Promise<DailyAdProviderState> {
  const today = getTodayISTDateString(nowMs);

  if (cachedDailyAdState && cachedDailyAdState.date === today) {
    return cachedDailyAdState;
  }

  try {
    const raw = await AsyncStorage.getItem(DAILY_AD_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.date === today) {
        cachedDailyAdState = {
          date: today,
          rewardedAdmobExhausted: Boolean(parsed.rewardedAdmobExhausted),
          interstitialAdmobExhausted: Boolean(parsed.interstitialAdmobExhausted),
        };
        return cachedDailyAdState;
      }
    }
  } catch (err) {
    console.warn('[AdService] Failed reading daily ad state:', err);
  }

  const fresh = createFreshDailyState(today);
  cachedDailyAdState = fresh;
  try {
    await AsyncStorage.setItem(DAILY_AD_STATE_KEY, JSON.stringify(fresh));
  } catch (err) {
    console.warn('[AdService] Failed saving reset daily ad state:', err);
  }
  return fresh;
}

export async function isAdmobExhaustedToday(
  format: AdFormatKey,
  nowMs: number = Date.now()
): Promise<boolean> {
  const state = await loadDailyAdProviderState(nowMs);
  return format === 'rewarded'
    ? state.rewardedAdmobExhausted
    : state.interstitialAdmobExhausted;
}

export async function markAdmobExhaustedToday(
  format: AdFormatKey,
  nowMs: number = Date.now()
): Promise<void> {
  const state = await loadDailyAdProviderState(nowMs);
  if (format === 'rewarded') {
    state.rewardedAdmobExhausted = true;
  } else {
    state.interstitialAdmobExhausted = true;
  }
  cachedDailyAdState = state;
  try {
    await AsyncStorage.setItem(DAILY_AD_STATE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[AdService] Failed persisting daily ad switch:', err);
  }
  console.log(`[AdService] ${format} switched to Unity Ads for the rest of ${state.date}.`);
}

export function resetDailyAdStateCacheForTests(): void {
  cachedDailyAdState = null;
}

export async function syncAdStrategyFromBackend(): Promise<void> {
  try {
    const res = await api.get('/platform-settings');
    const remoteStrategy = res.data?.platform_settings?.ad_strategy;
    if (
      remoteStrategy === 'ADMOB_FIRST' ||
      remoteStrategy === 'UNITY_FIRST' ||
      remoteStrategy === 'UNITY_ONLY' ||
      remoteStrategy === 'ADMOB_ONLY'
    ) {
      CURRENT_AD_STRATEGY = remoteStrategy;
      console.log('[AdService] Remote ad strategy synced from backend:', CURRENT_AD_STRATEGY);
    }
  } catch (err) {
    console.log('[AdService] Using default ad strategy:', CURRENT_AD_STRATEGY);
  }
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

// Global state trackers for collision prevention and session management
let isAnyAdActive = false;
let hasShownSessionLoginAd = false;
let lastAdTimestamp = 0;
const AD_COOLDOWN_MS = 5000; // 5 seconds cooldown after an ad actually displays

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
  if (!unity) return false;

  unityInitPromise = (async () => {
    try {
      await withTimeout(
        unity.initialize(UNITY_ADS_CONFIG.GAME_ID, UNITY_ADS_CONFIG.TEST_MODE),
        UNITY_LOAD_TIMEOUT_MS,
        'Unity initialize'
      );
      isUnityInitialized = true;
      console.log(
        '[UnityAds] Standalone Unity Ads initialized successfully with Game ID:',
        UNITY_ADS_CONFIG.GAME_ID
      );
      return true;
    } catch (err) {
      console.warn('[UnityAds] Initialization warning:', err);
      unityInitPromise = null;
      return false;
    }
  })();

  return unityInitPromise;
}

/**
 * Initialize all ad services in parallel, sync backend strategy, and load today's provider state
 */
export async function initAdService(): Promise<void> {
  await Promise.allSettled([
    loadDailyAdProviderState(),
    syncAdStrategyFromBackend(),
    initAdMobService(),
    initUnityAds(),
  ]);
}

/**
 * Internal: Execute a Unity Rewarded Ad
 */
async function executeUnityRewardedAd(): Promise<AdAttemptResult> {
  const unity = getUnityAdsModule();
  if (!unity) {
    console.log('[UnityAds] Module unavailable for rewarded ad');
    return 'load_failed';
  }

  try {
    const ready = await initUnityAds();
    if (!ready) {
      return 'load_failed';
    }

    console.log('[UnityAds] Loading rewarded ad for placement:', UNITY_ADS_CONFIG.REWARDED);
    await withTimeout(
      unity.load(UNITY_ADS_CONFIG.REWARDED),
      UNITY_LOAD_TIMEOUT_MS,
      'Unity rewarded load'
    );

    console.log('[UnityAds] Rewarded ad loaded. Showing now...');
    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.REWARDED);
    isAnyAdActive = false;
    lastAdTimestamp = Date.now();

    console.log('[UnityAds] Rewarded ad outcome:', result);
    return result?.state === 'completed' ? 'completed' : 'skipped';
  } catch (err) {
    isAnyAdActive = false;
    console.warn('[UnityAds] Rewarded ad load/show failed:', err);
    return 'load_failed';
  }
}

/**
 * Internal: Execute an AdMob Rewarded Ad
 */
function executeAdMobRewardedAd(): Promise<AdAttemptResult> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.RewardedAd || !mod.RewardedAdEventType) {
    console.log('[AdMob] Module unavailable for rewarded ad');
    return Promise.resolve('load_failed');
  }

  const { RewardedAd, RewardedAdEventType, AdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.REWARDED;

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
        lastAdTimestamp = Date.now();
      }
      resolve(outcome);
    };

    try {
      const rewarded = RewardedAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: true,
      });

      unsubscribeLoaded = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
        didLoad = true;
        if (loadTimer) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
        isAnyAdActive = true;
        rewarded.show().catch((err: any) => {
          console.warn('[AdMob] Error showing rewarded ad:', err);
          finish('load_failed');
        });
      });

      unsubscribeEarned = rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        hasEarned = true;
      });

      unsubscribeClosed = rewarded.addAdEventListener(
        RewardedAdEventType.CLOSED || AdEventType?.CLOSED || 'closed',
        () => {
          finish(hasEarned ? 'completed' : 'skipped');
        }
      );

      unsubscribeError = rewarded.addAdEventListener(
        (RewardedAdEventType as any).ERROR || AdEventType?.ERROR || 'error',
        (err: any) => {
          console.warn('[AdMob] Rewarded ad error (cap/limit/no-fill):', err);
          finish(didLoad ? 'skipped' : 'load_failed');
        }
      );

      loadTimer = setTimeout(() => {
        if (!didLoad && !isFinished) {
          console.log('[AdMob] Rewarded ad load timeout or no fill from Google.');
          finish('load_failed');
        }
      }, ADMOB_REWARDED_LOAD_TIMEOUT_MS);

      rewarded.load();
    } catch (e) {
      console.warn('[AdMob] executeAdMobRewardedAd exception:', e);
      finish('load_failed');
    }
  });
}

/**
 * Shared Per-Format Daily One-Way Switcher:
 * - ADMOB_FIRST (default):
 *   Uses AdMob for this format until it returns 'load_failed' (cap/limit/no-fill),
 *   then locks ONLY that format to Unity Ads for the rest of the current IST date.
 *   Automatically resets to AdMob at 00:00 IST next day.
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

  // ADMOB_FIRST: Strict per-format daily one-way switch
  const admobLockedOutToday = await isAdmobExhaustedToday(format, nowMs);
  if (admobLockedOutToday) {
    console.log(`[AdService] AdMob already exhausted today for ${format}. Routing directly to Unity Ads...`);
    return runUnity();
  }

  console.log(`[AdService] Attempting Google AdMob (${format})...`);
  const admobResult = await runAdMob();
  if (admobResult === 'load_failed') {
    console.log(`[AdService] Google AdMob ${format} failed/exhausted. Switching ${format} to Unity Ads for today...`);
    await markAdmobExhaustedToday(format, nowMs);
    return runUnity();
  }

  return admobResult;
}

/**
 * Show a Rewarded Ad (Dual-Engine: Per-format daily AdMob -> Unity switch)
 * Strictly guarantees: No Ad Completed = No Points.
 */
export async function showRewardedAd(options?: {
  onRewarded?: () => void;
  onClosed?: () => void;
  onFailed?: () => void;
}): Promise<boolean> {
  const now = Date.now();
  if (now - lastAdTimestamp < AD_COOLDOWN_MS) {
    const remainingSec = Math.ceil((AD_COOLDOWN_MS - (now - lastAdTimestamp)) / 1000);
    console.log(`[AdService] Rewarded cooldown active (${remainingSec}s remaining).`);
    showInAppNotification(
      'Sponsor Video Notice',
      `Please wait ${remainingSec}s before requesting another sponsor video.`,
      'info'
    );
    options?.onFailed?.();
    options?.onClosed?.();
    return false;
  }

  if (isAnyAdActive) {
    console.log('[AdService] Another ad is currently displaying.');
    options?.onFailed?.();
    options?.onClosed?.();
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
  if (!unity) return 'load_failed';

  try {
    const ready = await initUnityAds();
    if (!ready) return 'load_failed';

    console.log('[UnityAds] Loading interstitial for placement:', UNITY_ADS_CONFIG.INTERSTITIAL);
    await withTimeout(
      unity.load(UNITY_ADS_CONFIG.INTERSTITIAL),
      UNITY_LOAD_TIMEOUT_MS,
      'Unity interstitial load'
    );

    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.INTERSTITIAL);
    isAnyAdActive = false;
    lastAdTimestamp = Date.now();
    return result?.state === 'completed' ? 'completed' : 'skipped';
  } catch (err) {
    isAnyAdActive = false;
    console.warn('[UnityAds] Interstitial failed:', err);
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
        lastAdTimestamp = Date.now();
      }
      resolve(outcome);
    };

    try {
      const interstitial = InterstitialAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: true,
      });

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
 * Uses independent per-format daily AdMob -> Unity switch.
 */
export async function showInterstitialAd(options?: {
  onClosed?: () => void;
}): Promise<boolean> {
  const now = Date.now();
  if (now - lastAdTimestamp < AD_COOLDOWN_MS) {
    console.log('[AdService] Interstitial cooldown active. Skipping to maintain clean ad pacing.');
    options?.onClosed?.();
    return false;
  }

  if (isAnyAdActive) {
    console.log('[AdService] Another ad is currently displaying.');
    options?.onClosed?.();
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
    const ad = AppOpenAd.createForAdRequest(AD_UNIT_IDS.APP_OPEN, {
      requestNonPersonalizedAdsOnly: true,
    });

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
    const appOpenAd = AppOpenAd.createForAdRequest(adUnitId, {
      requestNonPersonalizedAdsOnly: true,
    });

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
