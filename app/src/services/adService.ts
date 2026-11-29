import { Platform, NativeModules } from 'react-native';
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
  TEST_MODE: false, // Set to true if testing in development before live traffic
};

// Set to false to use real production AdMob IDs
export const USE_TEST_ADS = false;

// Ad Provider Strategy:
// 'ADMOB_FIRST': Requests Google AdMob first (with instant Unity Ads fallback if AdMob fails or has no fill)
// 'UNITY_FIRST': Requests Unity Ads first (with instant AdMob fallback)
// 'UNITY_ONLY': 100% Unity Ads (if AdMob account is ever suspended or disabled)
// 'ADMOB_ONLY': 100% Google AdMob
export type AdProviderStrategy = 'ADMOB_FIRST' | 'UNITY_FIRST' | 'UNITY_ONLY' | 'ADMOB_ONLY';
export let CURRENT_AD_STRATEGY: AdProviderStrategy = 'ADMOB_FIRST';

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

// Global state trackers for collision prevention and session management
let isAnyAdActive = false;
let hasShownSessionLoginAd = false;
let lastAdTimestamp = 0;
const AD_COOLDOWN_MS = 5000; // 5 seconds light cooldown to prevent double-tap crashes

export function isAnyAdShowing(): boolean {
  return isAnyAdActive;
}

export function hasShownSessionAd(): boolean {
  return hasShownSessionLoginAd;
}

export function resetSessionLoginAdFlag(): void {
  hasShownSessionLoginAd = false;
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
 * Initialize Standalone Unity Ads SDK
 */
export async function initUnityAds(): Promise<void> {
  if (isUnityInitialized) return;
  const unity = getUnityAdsModule();
  if (!unity) return;

  try {
    await unity.initialize(UNITY_ADS_CONFIG.GAME_ID, UNITY_ADS_CONFIG.TEST_MODE);
    isUnityInitialized = true;
    console.log('[UnityAds] Standalone Unity Ads initialized successfully with Game ID:', UNITY_ADS_CONFIG.GAME_ID);
  } catch (err) {
    console.warn('[UnityAds] Initialization warning:', err);
  }
}

/**
 * Initialize all ad services in parallel & sync backend ad strategy
 */
export async function initAdService(): Promise<void> {
  await Promise.allSettled([
    syncAdStrategyFromBackend(),
    initAdMobService(),
    initUnityAds(),
  ]);
}

/**
 * Internal: Execute a Unity Rewarded Ad
 */
async function executeUnityRewardedAd(): Promise<boolean> {
  const unity = getUnityAdsModule();
  if (!unity) {
    console.log('[UnityAds] Module unavailable for rewarded ad');
    return false;
  }

  try {
    if (!isUnityInitialized) {
      await initUnityAds();
    }

    console.log('[UnityAds] Loading rewarded ad for placement:', UNITY_ADS_CONFIG.REWARDED);
    await unity.load(UNITY_ADS_CONFIG.REWARDED);

    console.log('[UnityAds] Rewarded ad loaded. Showing now...');
    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.REWARDED);
    isAnyAdActive = false;
    lastAdTimestamp = Date.now();

    console.log('[UnityAds] Rewarded ad outcome:', result);
    return result?.state === 'completed';
  } catch (err) {
    isAnyAdActive = false;
    console.warn('[UnityAds] Rewarded ad failed or skipped:', err);
    return false;
  }
}

/**
 * Internal: Execute an AdMob Rewarded Ad
 */
function executeAdMobRewardedAd(): Promise<boolean> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.RewardedAd || !mod.RewardedAdEventType) {
    console.log('[AdMob] Module unavailable for rewarded ad');
    return Promise.resolve(false);
  }

  const { RewardedAd, RewardedAdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.REWARDED;

  return new Promise<boolean>((resolve) => {
    try {
      const rewarded = RewardedAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: true,
      });

      let hasEarned = false;
      let isFinished = false;

      const finish = (earned: boolean) => {
        isAnyAdActive = false;
        lastAdTimestamp = Date.now();
        if (isFinished) return;
        isFinished = true;
        resolve(earned);
      };

      const unsubscribeLoaded = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
        isAnyAdActive = true;
        rewarded.show().catch((err: any) => {
          console.warn('[AdMob] Error showing rewarded ad:', err);
          finish(false);
        });
      });

      const unsubscribeEarned = rewarded.addAdEventListener(
        RewardedAdEventType.EARNED_REWARD,
        () => {
          hasEarned = true;
        }
      );

      const unsubscribeClosed = rewarded.addAdEventListener(
        RewardedAdEventType.CLOSED || 'closed',
        () => {
          unsubscribeLoaded();
          unsubscribeEarned();
          unsubscribeClosed();
          finish(hasEarned);
        }
      );

      const unsubscribeError = rewarded.addAdEventListener(
        (RewardedAdEventType as any).ERROR || 'error',
        (err: any) => {
          console.warn('[AdMob] Rewarded ad load error (e.g. ad limit or no fill):', err);
          unsubscribeLoaded();
          unsubscribeEarned();
          unsubscribeClosed();
          finish(false);
        }
      );

      // 4-second timeout: if AdMob doesn't fill promptly, fail quickly so fallback kicks in
      setTimeout(() => {
        if (!isFinished) {
          console.log('[AdMob] Ad load timeout or no fill from Google.');
          finish(false);
        }
      }, 4000);

      rewarded.load();
    } catch (e) {
      isAnyAdActive = false;
      console.warn('[AdMob] executeAdMobRewardedAd exception:', e);
      resolve(false);
    }
  });
}

/**
 * Show a Rewarded Ad (Dual-Engine: AdMob & Direct Unity Ads)
 * Uses CURRENT_AD_STRATEGY with automatic seamless fallback.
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

  let rewarded = false;

  if (CURRENT_AD_STRATEGY === 'UNITY_FIRST') {
    console.log('[AdService] Attempting Unity Ads (Primary Engine)...');
    rewarded = await executeUnityRewardedAd();

    if (!rewarded) {
      console.log('[AdService] Unity Ads not filled or failed. Falling back to Google AdMob...');
      rewarded = await executeAdMobRewardedAd();
    }
  } else if (CURRENT_AD_STRATEGY === 'ADMOB_FIRST') {
    console.log('[AdService] Attempting Google AdMob (Primary Engine)...');
    rewarded = await executeAdMobRewardedAd();

    if (!rewarded) {
      console.log('[AdService] Google AdMob not filled (limit active). Falling back to Unity Ads directly...');
      rewarded = await executeUnityRewardedAd();
    }
  } else if (CURRENT_AD_STRATEGY === 'UNITY_ONLY') {
    console.log('[AdService] Running 100% Unity Ads mode...');
    rewarded = await executeUnityRewardedAd();
  } else if (CURRENT_AD_STRATEGY === 'ADMOB_ONLY') {
    console.log('[AdService] Running 100% Google AdMob mode...');
    rewarded = await executeAdMobRewardedAd();
  }

  if (rewarded) {
    console.log('[AdService] User successfully watched ad. Granting reward!');
    options?.onRewarded?.();
    options?.onClosed?.();
    return true;
  } else {
    console.log('[AdService] No ad was completed from any provider. Reward strictly withheld.');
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
async function executeUnityInterstitialAd(): Promise<boolean> {
  const unity = getUnityAdsModule();
  if (!unity) return false;

  try {
    if (!isUnityInitialized) {
      await initUnityAds();
    }

    console.log('[UnityAds] Loading interstitial for placement:', UNITY_ADS_CONFIG.INTERSTITIAL);
    await unity.load(UNITY_ADS_CONFIG.INTERSTITIAL);

    isAnyAdActive = true;
    const result = await unity.show(UNITY_ADS_CONFIG.INTERSTITIAL);
    isAnyAdActive = false;
    lastAdTimestamp = Date.now();
    return result?.state === 'completed' || result?.state === 'skipped';
  } catch (err) {
    isAnyAdActive = false;
    console.warn('[UnityAds] Interstitial failed:', err);
    return false;
  }
}

/**
 * Internal: Execute an AdMob Interstitial Ad
 */
function executeAdMobInterstitialAd(): Promise<boolean> {
  const mod = getMobileAdsModule();
  if (!mod || !mod.InterstitialAd || !mod.AdEventType) {
    return Promise.resolve(false);
  }

  const { InterstitialAd, AdEventType } = mod;
  const adUnitId = AD_UNIT_IDS.INTERSTITIAL;

  return new Promise<boolean>((resolve) => {
    try {
      const interstitial = InterstitialAd.createForAdRequest(adUnitId, {
        requestNonPersonalizedAdsOnly: true,
      });

      let isFinished = false;
      let didShow = false;

      const finish = (success: boolean) => {
        isAnyAdActive = false;
        lastAdTimestamp = Date.now();
        if (isFinished) return;
        isFinished = true;
        resolve(success);
      };

      const unsubscribeLoaded = interstitial.addAdEventListener(AdEventType.LOADED, () => {
        isAnyAdActive = true;
        didShow = true;
        interstitial.show().catch((err: any) => {
          console.warn('[AdMob] Error showing interstitial ad:', err);
          finish(false);
        });
      });

      const unsubscribeClosed = interstitial.addAdEventListener(
        AdEventType.CLOSED,
        () => {
          unsubscribeLoaded();
          unsubscribeClosed();
          finish(didShow);
        }
      );

      const unsubscribeError = interstitial.addAdEventListener(
        AdEventType.ERROR,
        (err: any) => {
          console.warn('[AdMob] Interstitial ad load error:', err);
          unsubscribeLoaded();
          unsubscribeError();
          finish(false);
        }
      );

      setTimeout(() => {
        if (!isFinished) {
          finish(false);
        }
      }, 3500);

      interstitial.load();
    } catch (e) {
      isAnyAdActive = false;
      resolve(false);
    }
  });
}

/**
 * Show an Interstitial Ad (for Daily Attendance / Login Claim)
 * Falls back seamlessly between Unity Ads and AdMob.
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

  let success = false;

  if (CURRENT_AD_STRATEGY === 'UNITY_FIRST' || CURRENT_AD_STRATEGY === 'UNITY_ONLY') {
    success = await executeUnityInterstitialAd();
    if (!success && CURRENT_AD_STRATEGY !== 'UNITY_ONLY') {
      success = await executeAdMobInterstitialAd();
    }
  } else {
    success = await executeAdMobInterstitialAd();
    if (!success && CURRENT_AD_STRATEGY !== 'ADMOB_ONLY') {
      success = await executeUnityInterstitialAd();
    }
  }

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
