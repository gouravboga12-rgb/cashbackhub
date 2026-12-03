import React, { useEffect } from 'react';
import { AppState, StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import * as Notifications from 'expo-notifications';

import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { setupNotificationChannels, playNotificationAudio, showInAppNotification } from './src/services/notificationService';
import { initAdService, syncAdStrategyOnResume } from './src/services/adService';
import { COLORS } from './src/theme';

export const navigationRef = createNavigationContainerRef<any>();

export default function App() {
  useEffect(() => {
    // Initialize notification channels with custom sound alert chime
    setupNotificationChannels();

    // Initialize Ad Engines & sync strategy on startup and foreground resume (no polling)
    initAdService().catch(() => {});

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncAdStrategyOnResume();
      }
    });

    // Foreground notification listener: show in-app banner toast + chime
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const content = notification.request.content;
      const title = content.title || 'Perkfy Alert';
      const body = content.body || 'You have a new update!';
      showInAppNotification(title, body);
    });

    // Background / Closed App Push Notification Tap Listener (Deep Linking to Activity Tab)
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (navigationRef.isReady()) {
        if (data?.screen === 'Activity' || data?.type === 'voucher' || data?.type === 'withdrawal') {
          navigationRef.navigate('MainTabs', { screen: 'Activity' });
        } else if (data?.screen === 'Spin') {
          navigationRef.navigate('MainTabs', { screen: 'Spin' });
        } else if (data?.screen) {
          navigationRef.navigate(data.screen as never);
        }
      }
    });

    return () => {
      appStateSub.remove();
      subscription.remove();
      responseSub.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
      <AuthProvider>
        <NavigationContainer ref={navigationRef}>
          <AppNavigator />
        </NavigationContainer>
      </AuthProvider>
      <Toast />
    </SafeAreaProvider>
  );
}
