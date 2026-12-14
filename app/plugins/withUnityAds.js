const { withAppBuildGradle, withProjectBuildGradle, withMainApplication, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const LEVELPLAY_SDK_VERSION = '8.5.0';
const UNITY_ADS_ADAPTER_VERSION = '4.3.47';
const UNITY_ADS_SDK_VERSION = '4.12.5';
const INMOBI_ADAPTER_VERSION = '4.3.28';
const INMOBI_SDK_VERSION = '10.7.8';

const UNITY_ADS_MODULE_JAVA = `package com.perkfy.app;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

import com.ironsource.mediationsdk.IronSource;

import com.unity3d.mediation.LevelPlay;
import com.unity3d.mediation.LevelPlayAdError;
import com.unity3d.mediation.LevelPlayAdInfo;
import com.unity3d.mediation.LevelPlayConfiguration;
import com.unity3d.mediation.LevelPlayInitError;
import com.unity3d.mediation.LevelPlayInitListener;
import com.unity3d.mediation.LevelPlayInitRequest;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAd;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAdListener;
import com.unity3d.mediation.rewarded.LevelPlayReward;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAd;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAdListener;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

public class PerkfyUnityAdsModule extends ReactContextBaseJavaModule implements LifecycleEventListener {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private volatile boolean isInitialized = false;
    private final Map<String, LevelPlayRewardedAd> rewardedAds = new HashMap<>();
    private final Map<String, LevelPlayInterstitialAd> interstitialAds = new HashMap<>();

    public PerkfyUnityAdsModule(ReactApplicationContext reactContext) {
        super(reactContext);
        reactContext.addLifecycleEventListener(this);
    }

    @Override
    public void onHostResume() {
        Activity activity = getCurrentActivity();
        if (activity != null) {
            IronSource.onResume(activity);
        }
    }

    @Override
    public void onHostPause() {
        Activity activity = getCurrentActivity();
        if (activity != null) {
            IronSource.onPause(activity);
        }
    }

    @Override
    public void onHostDestroy() {}

    @NonNull
    @Override
    public String getName() {
        return "PerkfyUnityAds";
    }

    @ReactMethod
    public void initialize(final String appKey, final boolean testMode, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        if (appKey == null || appKey.trim().isEmpty()) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("LEVELPLAY_INVALID_APP_KEY", "LevelPlay App Key is empty");
            }
            return;
        }

        runInitializeWithActivity(appKey.trim(), promise, settled, 0);
    }

    private void runInitializeWithActivity(final String appKey, final Promise promise, final AtomicBoolean settled, final int attempt) {
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (isInitialized) {
                        if (settled.compareAndSet(false, true)) {
                            promise.resolve(true);
                        }
                        return;
                    }

                    Activity activity = getCurrentActivity();
                    if (activity == null && attempt < 30) {
                        mainHandler.postDelayed(new Runnable() {
                            @Override
                            public void run() {
                                runInitializeWithActivity(appKey, promise, settled, attempt + 1);
                            }
                        }, 100);
                        return;
                    }

                    Context initContext = activity != null
                            ? activity
                            : getReactApplicationContext().getApplicationContext();
                    if (activity != null) {
                        IronSource.onResume(activity);
                    }

                    LevelPlayInitRequest initRequest = new LevelPlayInitRequest.Builder(appKey).build();
                    LevelPlay.init(initContext, initRequest, new LevelPlayInitListener() {
                        @Override
                        public void onInitSuccess(@NonNull LevelPlayConfiguration configuration) {
                            isInitialized = true;
                            if (settled.compareAndSet(false, true)) {
                                promise.resolve(true);
                            }
                        }

                        @Override
                        public void onInitFailed(@NonNull LevelPlayInitError error) {
                            if (settled.compareAndSet(false, true)) {
                                promise.reject(
                                    "LEVELPLAY_INIT_FAILED",
                                    error.getErrorCode() + ": " + error.getErrorMessage()
                                );
                            }
                        }
                    });
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("LEVELPLAY_INIT_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void loadRewarded(final String adUnitId, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    LevelPlayRewardedAd rewardedAd = new LevelPlayRewardedAd(adUnitId);
                    rewardedAd.setListener(new LevelPlayRewardedAdListener() {
                        @Override
                        public void onAdLoaded(@NonNull LevelPlayAdInfo adInfo) {
                            rewardedAds.put(adUnitId, rewardedAd);
                            if (settled.compareAndSet(false, true)) {
                                promise.resolve(true);
                            }
                        }

                        @Override
                        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {
                            if (settled.compareAndSet(false, true)) {
                                promise.reject(
                                    "LEVELPLAY_LOAD_ERROR",
                                    error.getErrorCode() + ": " + error.getErrorMessage()
                                );
                            }
                        }

                        @Override
                        public void onAdDisplayed(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdRewarded(@NonNull LevelPlayReward reward, @NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdClosed(@NonNull LevelPlayAdInfo adInfo) {}
                    });
                    rewardedAd.loadAd();
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("LEVELPLAY_LOAD_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void showRewarded(final String adUnitId, final Promise promise) {
        final Activity activity = getCurrentActivity();
        if (activity == null) {
            promise.reject("LEVELPLAY_NO_ACTIVITY", "Current activity is null");
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        final AtomicBoolean rewarded = new AtomicBoolean(false);

        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    LevelPlayRewardedAd rewardedAd = rewardedAds.get(adUnitId);
                    if (rewardedAd == null || !rewardedAd.isAdReady()) {
                        if (settled.compareAndSet(false, true)) {
                            promise.reject("LEVELPLAY_NOT_READY", "Rewarded ad is not ready");
                        }
                        return;
                    }

                    rewardedAd.setListener(new LevelPlayRewardedAdListener() {
                        @Override
                        public void onAdLoaded(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {}

                        @Override
                        public void onAdDisplayed(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo adInfo) {
                            if (settled.compareAndSet(false, true)) {
                                promise.reject(
                                    "LEVELPLAY_SHOW_ERROR",
                                    error.getErrorCode() + ": " + error.getErrorMessage()
                                );
                            }
                        }

                        @Override
                        public void onAdRewarded(@NonNull LevelPlayReward reward, @NonNull LevelPlayAdInfo adInfo) {
                            rewarded.set(true);
                        }

                        @Override
                        public void onAdClosed(@NonNull LevelPlayAdInfo adInfo) {
                            if (settled.compareAndSet(false, true)) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("completed", rewarded.get());
                                result.putString("state", rewarded.get() ? "COMPLETED" : "SKIPPED");
                                promise.resolve(result);
                            }
                        }
                    });

                    IronSource.onResume(activity);
                    rewardedAd.showAd(activity);
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("LEVELPLAY_SHOW_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void loadInterstitial(final String adUnitId, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    LevelPlayInterstitialAd interstitialAd = new LevelPlayInterstitialAd(adUnitId);
                    interstitialAd.setListener(new LevelPlayInterstitialAdListener() {
                        @Override
                        public void onAdLoaded(@NonNull LevelPlayAdInfo adInfo) {
                            interstitialAds.put(adUnitId, interstitialAd);
                            if (settled.compareAndSet(false, true)) {
                                promise.resolve(true);
                            }
                        }

                        @Override
                        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {
                            if (settled.compareAndSet(false, true)) {
                                promise.reject(
                                    "LEVELPLAY_LOAD_ERROR",
                                    error.getErrorCode() + ": " + error.getErrorMessage()
                                );
                            }
                        }

                        @Override
                        public void onAdDisplayed(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdClosed(@NonNull LevelPlayAdInfo adInfo) {}
                    });
                    interstitialAd.loadAd();
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("LEVELPLAY_LOAD_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void showInterstitial(final String adUnitId, final Promise promise) {
        final Activity activity = getCurrentActivity();
        if (activity == null) {
            promise.reject("LEVELPLAY_NO_ACTIVITY", "Current activity is null");
            return;
        }

        final AtomicBoolean settled = new AtomicBoolean(false);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    LevelPlayInterstitialAd interstitialAd = interstitialAds.get(adUnitId);
                    if (interstitialAd == null || !interstitialAd.isAdReady()) {
                        if (settled.compareAndSet(false, true)) {
                            promise.reject("LEVELPLAY_NOT_READY", "Interstitial ad is not ready");
                        }
                        return;
                    }

                    interstitialAd.setListener(new LevelPlayInterstitialAdListener() {
                        @Override
                        public void onAdLoaded(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {}

                        @Override
                        public void onAdDisplayed(@NonNull LevelPlayAdInfo adInfo) {}

                        @Override
                        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo adInfo) {
                            if (settled.compareAndSet(false, true)) {
                                promise.reject(
                                    "LEVELPLAY_SHOW_ERROR",
                                    error.getErrorCode() + ": " + error.getErrorMessage()
                                );
                            }
                        }

                        @Override
                        public void onAdClosed(@NonNull LevelPlayAdInfo adInfo) {
                            if (settled.compareAndSet(false, true)) {
                                WritableMap result = Arguments.createMap();
                                result.putBoolean("completed", true);
                                result.putString("state", "COMPLETED");
                                promise.resolve(result);
                            }
                        }
                    });

                    IronSource.onResume(activity);
                    interstitialAd.showAd(activity);
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("LEVELPLAY_SHOW_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void load(final String adUnitId, final Promise promise) {
        if ("uqabrwufny2gu235".equals(adUnitId) || (adUnitId != null && adUnitId.toLowerCase().contains("interstitial"))) {
            loadInterstitial(adUnitId, promise);
        } else {
            loadRewarded(adUnitId, promise);
        }
    }

    @ReactMethod
    public void show(final String adUnitId, final Promise promise) {
        if (interstitialAds.containsKey(adUnitId) || "uqabrwufny2gu235".equals(adUnitId) || (adUnitId != null && adUnitId.toLowerCase().contains("interstitial"))) {
            showInterstitial(adUnitId, promise);
        } else {
            showRewarded(adUnitId, promise);
        }
    }
}
`;

const UNITY_ADS_PACKAGE_JAVA = `package com.perkfy.app;

import androidx.annotation.NonNull;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class PerkfyUnityAdsPackage implements ReactPackage {
    @NonNull
    @Override
    public List<NativeModule> createNativeModules(@NonNull ReactApplicationContext reactContext) {
        List<NativeModule> modules = new ArrayList<>();
        modules.add(new PerkfyUnityAdsModule(reactContext));
        return modules;
    }

    @NonNull
    @Override
    public List<ViewManager> createViewManagers(@NonNull ReactApplicationContext reactContext) {
        return Collections.emptyList();
    }
}
`;

function injectUnityPackageIntoMainApplication(contents) {
  let updated = contents;
  if (updated.includes('PerkfyUnityAdsPackage')) {
    return updated;
  }

  if (/return\s+PackageList\(this\)\.packages\.apply\s*\{/.test(updated)) {
    updated = updated.replace(
      /return\s+PackageList\(this\)\.packages\.apply\s*\{/,
      `return PackageList(this).packages.apply {\n              add(PerkfyUnityAdsPackage())`
    );
  } else if (/return\s+PackageList\(this\)\.packages/.test(updated)) {
    updated = updated.replace(
      /return\s+PackageList\(this\)\.packages/,
      `return PackageList(this).packages.apply {\n              add(PerkfyUnityAdsPackage())\n            }`
    );
  } else if (/List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);/.test(updated)) {
    updated = updated.replace(
      /List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);/,
      `List<ReactPackage> packages = new PackageList(this).getPackages();\n      packages.add(new PerkfyUnityAdsPackage());`
    );
  }

  if (!updated.includes('PerkfyUnityAdsPackage')) {
    throw new Error('[withUnityAds] Failed to register PerkfyUnityAdsPackage in MainApplication! Contents did not match expected PackageList pattern.');
  }

  return updated;
}

function withUnityAds(config) {
  // 1. Add ironSource / LevelPlay Maven repository to android/build.gradle
  config = withProjectBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('https://android-sdk.is.com/')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /allprojects\s*\{\s*repositories\s*\{/,
        `allprojects {\n    repositories {\n        maven { url 'https://android-sdk.is.com/' }`
      );
    }
    return mod;
  });

  // 2. Add LevelPlay + ironSource + Unity Ads + InMobi dependencies to android/app/build.gradle
  config = withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('com.unity3d.mediation:mediation-sdk')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {
    implementation 'com.ironsource.sdk:mediationsdk:${LEVELPLAY_SDK_VERSION}'
    implementation 'com.ironsource.adapters:unityadsadapter:${UNITY_ADS_ADAPTER_VERSION}'
    implementation 'com.unity3d.ads:unity-ads:${UNITY_ADS_SDK_VERSION}'
    implementation 'com.ironsource.adapters:inmobiadapter:${INMOBI_ADAPTER_VERSION}'
    implementation 'com.inmobi.monetization:inmobi-ads-kotlin:${INMOBI_SDK_VERSION}'`
      );
    }
    return mod;
  });

  // 3. Write Java Native Module & Package into android/app/src/main/java/com/perkfy/app/
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const packagePath = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'perkfy',
        'app'
      );
      if (!fs.existsSync(packagePath)) {
        fs.mkdirSync(packagePath, { recursive: true });
      }
      fs.writeFileSync(path.join(packagePath, 'PerkfyUnityAdsModule.java'), UNITY_ADS_MODULE_JAVA, 'utf8');
      fs.writeFileSync(path.join(packagePath, 'PerkfyUnityAdsPackage.java'), UNITY_ADS_PACKAGE_JAVA, 'utf8');
      return mod;
    },
  ]);

  // 4. Register PerkfyUnityAdsPackage in MainApplication
  config = withMainApplication(config, (mod) => {
    mod.modResults.contents = injectUnityPackageIntoMainApplication(mod.modResults.contents);
    return mod;
  });

  return config;
}

withUnityAds.injectUnityPackageIntoMainApplication = injectUnityPackageIntoMainApplication;
module.exports = withUnityAds;
