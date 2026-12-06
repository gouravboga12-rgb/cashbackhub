import { useEffect, useState } from 'react';
import {
  getActivityCooldownMs,
  getRemainingActivityCooldownSec,
  subscribeActivityCooldown,
} from '../services/adService';

export function useActivityCooldown() {
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    getRemainingActivityCooldownSec()
  );

  useEffect(() => {
    const syncRemaining = () => {
      setRemainingSec(getRemainingActivityCooldownSec());
    };

    syncRemaining();
    const unsubscribe = subscribeActivityCooldown(syncRemaining);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (remainingSec <= 0) return;

    // Tick only while an active cooldown is counting down; automatically stops at 0
    const timer = setInterval(() => {
      const next = getRemainingActivityCooldownSec();
      setRemainingSec(next);
      if (next <= 0) {
        clearInterval(timer);
      }
    }, 500);

    return () => clearInterval(timer);
  }, [remainingSec > 0]);

  return {
    remainingSec,
    isCooldownActive: remainingSec > 0,
    totalCooldownSec: Math.round(getActivityCooldownMs() / 1000),
  };
}
