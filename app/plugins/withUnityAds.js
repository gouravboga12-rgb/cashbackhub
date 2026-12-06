const { withAppBuildGradle, withMainApplication, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const UNITY_ADS_SDK_VERSION = '4.12.5';

const UNITY_ADS_MODULE_JAVA = `package com.perkfy.app;

import android.app.Activity;
import android.app.Application;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.UnityAdsShowOptions;

import java.util.concurrent.atomic.AtomicBoolean;

public class PerkfyUnityAdsModule extends ReactContextBaseJavaModule {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public PerkfyUnityAdsModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @NonNull
    @Override
    public String getName() {
        return "PerkfyUnityAds";
    }

    @ReactMethod
    public void initialize(final String gameId, final boolean testMode, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        if (gameId == null || gameId.trim().isEmpty()) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("UNITY_INVALID_GAME_ID", "Game ID is empty");
            }
            return;
        }

        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (UnityAds.isInitialized()) {
                        if (settled.compareAndSet(false, true)) {
                            promise.resolve(true);
                        }
                        return;
                    }

                    // UnityServices.initialize requires an Application or Activity context (rejects ReactApplicationContext wrapper)
                    Context appCtx = getReactApplicationContext().getApplicationContext();
                    Activity currentActivity = getCurrentActivity();
                    Context initContext = (appCtx instanceof Application)
                        ? appCtx
                        : (currentActivity != null ? currentActivity : getReactApplicationContext());

                    UnityAds.initialize(initContext, gameId.trim(), testMode, new IUnityAdsInitializationListener() {
                        @Override
                        public void onInitializationComplete() {
                            if (settled.compareAndSet(false, true)) {
                                promise.resolve(true);
                            }
                        }

                        @Override
                        public void onInitializationFailed(UnityAds.UnityAdsInitializationError error, String message) {
                            if (settled.compareAndSet(false, true)) {
                                String errCode = error != null ? error.name() : "UNKNOWN";
                                promise.reject("UNITY_INIT_ERROR", errCode + ": " + message);
                            }
                        }
                    });
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("UNITY_INIT_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void load(final String placementId, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        if (placementId == null || placementId.trim().isEmpty()) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("UNITY_INVALID_PLACEMENT", "Placement ID is empty");
            }
            return;
        }

        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    UnityAds.load(placementId.trim(), new IUnityAdsLoadListener() {
                        @Override
                        public void onUnityAdsAdLoaded(String adUnitId) {
                            if (settled.compareAndSet(false, true)) {
                                promise.resolve(true);
                            }
                        }

                        @Override
                        public void onUnityAdsFailedToLoad(String adUnitId, UnityAds.UnityAdsLoadError error, String message) {
                            if (settled.compareAndSet(false, true)) {
                                String errCode = error != null ? error.name() : "UNKNOWN";
                                promise.reject("UNITY_LOAD_ERROR", errCode + ": " + message);
                            }
                        }
                    });
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("UNITY_LOAD_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
    }

    @ReactMethod
    public void show(final String placementId, final Promise promise) {
        final AtomicBoolean settled = new AtomicBoolean(false);
        if (placementId == null || placementId.trim().isEmpty()) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("UNITY_INVALID_PLACEMENT", "Placement ID is empty");
            }
            return;
        }

        final Activity activity = getCurrentActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            if (settled.compareAndSet(false, true)) {
                promise.reject("UNITY_NO_ACTIVITY", "Current activity is unavailable");
            }
            return;
        }

        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    UnityAds.show(activity, placementId.trim(), new UnityAdsShowOptions(), new IUnityAdsShowListener() {
                        @Override
                        public void onUnityAdsShowFailure(String adUnitId, UnityAds.UnityAdsShowError error, String message) {
                            if (settled.compareAndSet(false, true)) {
                                String errCode = error != null ? error.name() : "UNKNOWN";
                                promise.reject("UNITY_SHOW_ERROR", errCode + ": " + message);
                            }
                        }

                        @Override
                        public void onUnityAdsShowStart(String adUnitId) {}

                        @Override
                        public void onUnityAdsShowClick(String adUnitId) {}

                        @Override
                        public void onUnityAdsShowComplete(String adUnitId, UnityAds.UnityAdsShowCompletionState state) {
                            if (settled.compareAndSet(false, true)) {
                                WritableMap result = Arguments.createMap();
                                if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) {
                                    result.putString("state", "completed");
                                } else {
                                    result.putString("state", "skipped");
                                }
                                promise.resolve(result);
                            }
                        }
                    });
                } catch (Exception e) {
                    if (settled.compareAndSet(false, true)) {
                        promise.reject("UNITY_SHOW_EXCEPTION", e.getMessage());
                    }
                }
            }
        });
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

/**
 * Registers PerkfyUnityAdsPackage inside MainApplication across all Expo / RN Kotlin & Java templates.
 */
function injectUnityPackageIntoMainApplication(contents) {
  if (!contents || typeof contents !== 'string') {
    throw new Error('[withUnityAds] Invalid MainApplication contents');
  }
  if (contents.includes('PerkfyUnityAdsPackage')) {
    return contents;
  }

  let updated = contents;
  if (/PackageList\(this\)\.packages\.apply\s*\{/.test(updated)) {
    updated = updated.replace(
      /PackageList\(this\)\.packages\.apply\s*\{/,
      `PackageList(this).packages.apply {\n              add(PerkfyUnityAdsPackage())`
    );
  } else if (/val\s+packages\s*=\s*PackageList\(this\)\.packages/.test(updated)) {
    updated = updated.replace(
      /val\s+packages\s*=\s*PackageList\(this\)\.packages/,
      `val packages = PackageList(this).packages\n              packages.add(PerkfyUnityAdsPackage())`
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
  // 1. Add Unity Ads SDK dependency to android/app/build.gradle
  config = withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('com.unity3d.ads:unity-ads')) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    implementation 'com.unity3d.ads:unity-ads:${UNITY_ADS_SDK_VERSION}'`
      );
    }
    return mod;
  });

  // 2. Write Java Native Module & Package into android/app/src/main/java/com/perkfy/app/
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

  // 3. Register PerkfyUnityAdsPackage in MainApplication (supports Kotlin & Java)
  config = withMainApplication(config, (mod) => {
    mod.modResults.contents = injectUnityPackageIntoMainApplication(mod.modResults.contents);
    return mod;
  });

  return config;
}

withUnityAds.injectUnityPackageIntoMainApplication = injectUnityPackageIntoMainApplication;
module.exports = withUnityAds;
