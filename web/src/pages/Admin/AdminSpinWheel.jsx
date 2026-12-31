import React, { useState, useEffect } from 'react';
import {
  Disc,
  Plus,
  Save,
  Trash2,
  CheckCircle,
  Play,
  Info,
  Tv,
  Settings2,
  Zap,
  Sliders,
  Gift,
  CalendarCheck2,
  Coins,
  Users
} from 'lucide-react';
import { adminApi } from '../../api';

export default function AdminSpinWheel() {
  const [slices, setSlices] = useState([]);
  const [dailySpinLimit, setDailySpinLimit] = useState(10);
  const [dailyAdLimit, setDailyAdLimit] = useState(10);
  const [costPerSpin, setCostPerSpin] = useState(10);
  const [adRewardPoints, setAdRewardPoints] = useState(10);
  const [signupBonusPoints, setSignupBonusPoints] = useState(100);
  const [attendanceRewardPoints, setAttendanceRewardPoints] = useState(10);
  const [referralRewardPoints, setReferralRewardPoints] = useState(100);
  const [pointsToRupeeRatio, setPointsToRupeeRatio] = useState(10);
  const [minWithdrawalRupees, setMinWithdrawalRupees] = useState(100);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);
  const [savingBonus, setSavingBonus] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [savingRatio, setSavingRatio] = useState(false);
  const [savingReferral, setSavingReferral] = useState(false);
  const [savingWithdrawalLimit, setSavingWithdrawalLimit] = useState(false);
  const [adStrategy, setAdStrategy] = useState('ADMOB_ONLY');
  const [activityCooldownSeconds, setActivityCooldownSeconds] = useState(15);
  const [spinExtraAdLimit, setSpinExtraAdLimit] = useState(5);
  const [diceExtraAdLimit, setDiceExtraAdLimit] = useState(5);
  const [savingAdStrategy, setSavingAdStrategy] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [simResults, setSimResults] = useState(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    fetchSpinConfig();
  }, []);

  const fetchSpinConfig = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get('/admin/spin-wheel');
      if (res.data?.success) {
        setSlices(res.data.slices || []);
        if (res.data.daily_spin_limit_per_user !== undefined) {
          setDailySpinLimit(res.data.daily_spin_limit_per_user);
        }
        if (res.data.daily_ad_limit !== undefined) {
          setDailyAdLimit(res.data.daily_ad_limit);
        }
        if (res.data.cost_per_spin !== undefined) {
          setCostPerSpin(res.data.cost_per_spin);
        }
        if (res.data.ad_reward_points !== undefined) {
          setAdRewardPoints(res.data.ad_reward_points);
        }
        if (res.data.signup_bonus_points !== undefined) {
          setSignupBonusPoints(res.data.signup_bonus_points);
        }
        if (res.data.referral_reward_points !== undefined) {
          setReferralRewardPoints(res.data.referral_reward_points);
        } else if (res.data.platform_settings?.referral_reward_points !== undefined) {
          setReferralRewardPoints(res.data.platform_settings.referral_reward_points);
        }
        if (res.data.attendance_reward_points !== undefined) {
          setAttendanceRewardPoints(res.data.attendance_reward_points);
        } else if (res.data.platform_settings?.attendance_reward_points !== undefined) {
          setAttendanceRewardPoints(res.data.platform_settings.attendance_reward_points);
        }
        if (res.data.points_to_rupee_ratio !== undefined) {
          setPointsToRupeeRatio(res.data.points_to_rupee_ratio);
        } else if (res.data.platform_settings?.points_to_rupee_ratio !== undefined) {
          setPointsToRupeeRatio(res.data.platform_settings.points_to_rupee_ratio);
        }
        if (res.data.min_withdrawal_rupees !== undefined) {
          setMinWithdrawalRupees(res.data.min_withdrawal_rupees);
        } else if (res.data.platform_settings?.min_withdrawal_rupees !== undefined) {
          setMinWithdrawalRupees(res.data.platform_settings.min_withdrawal_rupees);
        }
        if (res.data.ad_strategy !== undefined) {
          setAdStrategy(res.data.ad_strategy);
        } else if (res.data.platform_settings?.ad_strategy !== undefined) {
          setAdStrategy(res.data.ad_strategy || res.data.platform_settings.ad_strategy);
        }
        if (res.data.activity_cooldown_seconds !== undefined) {
          setActivityCooldownSeconds(res.data.activity_cooldown_seconds);
        } else if (res.data.platform_settings?.activity_cooldown_seconds !== undefined) {
          setActivityCooldownSeconds(res.data.platform_settings.activity_cooldown_seconds);
        }
        if (res.data.platform_settings?.spin_extra_ad_chances_limit !== undefined) {
          setSpinExtraAdLimit(res.data.platform_settings.spin_extra_ad_chances_limit);
        }
        if (res.data.platform_settings?.dice_extra_ad_chances_limit !== undefined) {
          setDiceExtraAdLimit(res.data.platform_settings.dice_extra_ad_chances_limit);
        }
      }
    } catch (err) {
      console.warn('Spin wheel config API offline, loading default slices.');
      setSlices([
        { id: 'slice_1', label: '1,000 Points', reward_points: 1000, probability_weight: 5, color: '#5B21B6', daily_limit: 5, today_awarded_count: 1, remaining_limit: 4, is_active: true },
        { id: 'slice_2', label: '500 Points', reward_points: 500, probability_weight: 15, color: '#4ADE80', daily_limit: 15, today_awarded_count: 3, remaining_limit: 12, is_active: true },
        { id: 'slice_3', label: '200 Points', reward_points: 200, probability_weight: 25, color: '#6D28D9', daily_limit: 50, today_awarded_count: 12, remaining_limit: 38, is_active: true },
        { id: 'slice_4', label: '100 Points', reward_points: 100, probability_weight: 25, color: '#22C55E', daily_limit: 100, today_awarded_count: 24, remaining_limit: 76, is_active: true },
        { id: 'slice_5', label: '50 Points', reward_points: 50, probability_weight: 20, color: '#7C3AED', daily_limit: 0, today_awarded_count: 45, remaining_limit: 'Unlimited', is_active: true },
        { id: 'slice_6', label: 'Better Luck Next Time', reward_points: 0, probability_weight: 10, color: '#EC4899', daily_limit: 0, today_awarded_count: 18, remaining_limit: 'Unlimited', is_active: true }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleSliceChange = (index, field, value) => {
    const updated = [...slices];
    updated[index] = { ...updated[index], [field]: value };
    setSlices(updated);
  };

  const handleAddSlice = () => {
    const newId = `slice_${Date.now()}`;
    setSlices([
      ...slices,
      {
        id: newId,
        label: 'New Reward',
        reward_points: 150,
        probability_weight: 10,
        color: '#2563EB',
        daily_limit: 0,
        today_awarded_count: 0,
        remaining_limit: 'Unlimited',
        is_active: true
      }
    ]);
  };

  const handleDeleteSlice = (index) => {
    if (slices.length <= 2) {
      alert('The spin wheel must have at least 2 reward outcomes.');
      return;
    }
    const updated = slices.filter((_, i) => i !== index);
    setSlices(updated);
  };

  const syncPlatformSettingsLocal = (settings) => {
    try {
      localStorage.setItem('cashback_platform_settings', JSON.stringify(settings));
      window.dispatchEvent(new Event('platform_settings_updated'));
    } catch (e) {}
  };

  const handleSaveAttendanceReward = async () => {
    try {
      setSavingAttendance(true);
      const points = Math.max(1, parseInt(attendanceRewardPoints, 10) || 10);
      const ratio = Math.max(1, parseInt(pointsToRupeeRatio, 10) || 10);
      const payload = {
        attendance_reward_points: points,
        points_to_rupee_ratio: ratio,
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100,
        slices
      };

      syncPlatformSettingsLocal(payload);

      let responseData = null;
      try {
        const res = await adminApi.put('/admin/spin-wheel', payload);
        if (res.data?.success) responseData = res.data;
      } catch (e1) {
        const res2 = await adminApi.put('/admin/settings', payload);
        if (res2.data?.success) responseData = res2.data;
      }

      if (responseData) {
        if (responseData.attendance_reward_points !== undefined) setAttendanceRewardPoints(responseData.attendance_reward_points);
        if (responseData.points_to_rupee_ratio !== undefined) setPointsToRupeeRatio(responseData.points_to_rupee_ratio);
        syncPlatformSettingsLocal(responseData.platform_settings || payload);
        showToast(`Daily attendance reward saved: +${points} pts/day (≈ ₹${(points / ratio).toFixed(2)})!`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating attendance reward points.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSavePointsRatio = async () => {
    try {
      setSavingRatio(true);
      const ratio = Math.max(1, parseInt(pointsToRupeeRatio, 10) || 10);
      const attPts = Math.max(1, parseInt(attendanceRewardPoints, 10) || 10);
      const payload = {
        points_to_rupee_ratio: ratio,
        attendance_reward_points: attPts,
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100,
        slices
      };

      syncPlatformSettingsLocal(payload);

      let responseData = null;
      try {
        const res = await adminApi.put('/admin/spin-wheel', payload);
        if (res.data?.success) responseData = res.data;
      } catch (e1) {
        const res2 = await adminApi.put('/admin/settings', payload);
        if (res2.data?.success) responseData = res2.data;
      }

      if (responseData) {
        if (responseData.points_to_rupee_ratio !== undefined) setPointsToRupeeRatio(responseData.points_to_rupee_ratio);
        if (responseData.attendance_reward_points !== undefined) setAttendanceRewardPoints(responseData.attendance_reward_points);
        syncPlatformSettingsLocal(responseData.platform_settings || payload);
        showToast(`Global conversion rate saved: ${ratio} Points = ₹1.00!`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating points to rupee ratio.');
    } finally {
      setSavingRatio(false);
    }
  };

  const handleSaveSignupBonus = async () => {
    try {
      setSavingBonus(true);
      const points = parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100;
      const ratio = Math.max(1, parseInt(pointsToRupeeRatio, 10) || 10);
      const payload = {
        signup_bonus_points: points,
        attendance_reward_points: parseInt(attendanceRewardPoints, 10) || 10,
        referral_reward_points: parseInt(referralRewardPoints, 10) >= 0 ? parseInt(referralRewardPoints, 10) : 100,
        points_to_rupee_ratio: ratio,
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100,
        slices
      };

      syncPlatformSettingsLocal(payload);

      let responseData = null;
      try {
        const res = await adminApi.put('/admin/spin-wheel', payload);
        if (res.data?.success) responseData = res.data;
      } catch (e1) {
        const res2 = await adminApi.put('/admin/settings', payload);
        if (res2.data?.success) responseData = res2.data;
      }

      if (responseData) {
        if (responseData.signup_bonus_points !== undefined) setSignupBonusPoints(responseData.signup_bonus_points);
        syncPlatformSettingsLocal(responseData.platform_settings || payload);
        showToast(`Sign-up welcome bonus saved: ${points} pts (≈ ₹${(points / ratio).toFixed(2)})!`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating sign-up bonus points.');
    } finally {
      setSavingBonus(false);
    }
  };

  const handleSaveDailyLimits = async () => {
    try {
      setSavingLimits(true);
      const payload = {
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        attendance_reward_points: parseInt(attendanceRewardPoints, 10) || 10,
        points_to_rupee_ratio: parseInt(pointsToRupeeRatio, 10) || 10,
        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
        referral_reward_points: parseInt(referralRewardPoints, 10) >= 0 ? parseInt(referralRewardPoints, 10) : 100,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100,
        slices
      };

      syncPlatformSettingsLocal(payload);

      let responseData = null;
      try {
        const res = await adminApi.put('/admin/spin-wheel', payload);
        if (res.data?.success) {
          responseData = res.data;
        }
      } catch (err1) {
        // Fallback to settings endpoint
        const res2 = await adminApi.put('/admin/settings', payload);
        if (res2.data?.success) {
          responseData = res2.data;
        }
      }

      if (responseData) {
        if (responseData.daily_spin_limit_per_user !== undefined) setDailySpinLimit(responseData.daily_spin_limit_per_user);
        if (responseData.daily_ad_limit !== undefined) setDailyAdLimit(responseData.daily_ad_limit);
        if (responseData.cost_per_spin !== undefined) setCostPerSpin(responseData.cost_per_spin);
        if (responseData.ad_reward_points !== undefined) setAdRewardPoints(responseData.ad_reward_points);
        if (responseData.attendance_reward_points !== undefined) setAttendanceRewardPoints(responseData.attendance_reward_points);
        if (responseData.points_to_rupee_ratio !== undefined) setPointsToRupeeRatio(responseData.points_to_rupee_ratio);
        if (responseData.signup_bonus_points !== undefined) setSignupBonusPoints(responseData.signup_bonus_points);
        if (responseData.min_withdrawal_rupees !== undefined) setMinWithdrawalRupees(responseData.min_withdrawal_rupees);
        if (responseData.slices) setSlices(responseData.slices);
        syncPlatformSettingsLocal(responseData.platform_settings || payload);
        showToast('Platform settings (Daily Limits, Attendance & Points Ratio) updated successfully!');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating daily limits. Please check backend connection.');
    } finally {
      setSavingLimits(false);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      const payload = {
        slices,
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        attendance_reward_points: parseInt(attendanceRewardPoints, 10) || 10,
        points_to_rupee_ratio: parseInt(pointsToRupeeRatio, 10) || 10,
        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
        referral_reward_points: parseInt(referralRewardPoints, 10) >= 0 ? parseInt(referralRewardPoints, 10) : 100,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100
      };

      syncPlatformSettingsLocal(payload);

      const res = await adminApi.put('/admin/spin-wheel', payload);
      if (res.data?.success) {
        if (res.data.daily_spin_limit_per_user !== undefined) setDailySpinLimit(res.data.daily_spin_limit_per_user);
        if (res.data.daily_ad_limit !== undefined) setDailyAdLimit(res.data.daily_ad_limit);
        if (res.data.cost_per_spin !== undefined) setCostPerSpin(res.data.cost_per_spin);
        if (res.data.ad_reward_points !== undefined) setAdRewardPoints(res.data.ad_reward_points);
        if (res.data.attendance_reward_points !== undefined) setAttendanceRewardPoints(res.data.attendance_reward_points);
        if (res.data.points_to_rupee_ratio !== undefined) setPointsToRupeeRatio(res.data.points_to_rupee_ratio);
        if (res.data.signup_bonus_points !== undefined) setSignupBonusPoints(res.data.signup_bonus_points);
        if (res.data.referral_reward_points !== undefined) setReferralRewardPoints(res.data.referral_reward_points);
        if (res.data.min_withdrawal_rupees !== undefined) setMinWithdrawalRupees(res.data.min_withdrawal_rupees);
        if (res.data.slices) setSlices(res.data.slices);
        syncPlatformSettingsLocal(res.data.platform_settings || payload);
        showToast('Spin Wheel configuration & daily limits saved successfully!');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error saving configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReferralReward = async () => {
    try {
      setSavingReferral(true);
      const points = parseInt(referralRewardPoints, 10) >= 0 ? parseInt(referralRewardPoints, 10) : 100;
      const ratio = Math.max(1, parseInt(pointsToRupeeRatio, 10) || 10);
      const payload = {
        referral_reward_points: points,
        attendance_reward_points: parseInt(attendanceRewardPoints, 10) || 10,
        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
        points_to_rupee_ratio: ratio,
        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
        min_withdrawal_rupees: parseInt(minWithdrawalRupees, 10) || 100,
        slices
      };
      syncPlatformSettingsLocal(payload);
      let responseData = null;
      try {
        const res = await adminApi.put('/admin/spin-wheel', payload);
        if (res.data?.success) responseData = res.data;
      } catch (e1) {
        const res2 = await adminApi.put('/admin/settings', payload);
        if (res2.data?.success) responseData = res2.data;
      }
      if (responseData) {
        if (responseData.referral_reward_points !== undefined) setReferralRewardPoints(responseData.referral_reward_points);
        syncPlatformSettingsLocal(responseData.platform_settings || payload);
        showToast(`Referral reward saved: +${points} pts per referral (≈ ₹${(points / ratio).toFixed(2)})!`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating referral reward points.');
    } finally {
      setSavingReferral(false);
    }
  };

  const handleSaveAdStrategy = async () => {
    try {
      setSavingAdStrategy(true);
      const parsedCooldown = Math.max(0, Math.min(300, parseInt(activityCooldownSeconds, 10) || 0));
      const parsedSpinExtra = Math.max(0, Math.min(50, parseInt(spinExtraAdLimit, 10) || 0));
      const parsedDiceExtra = Math.max(0, Math.min(50, parseInt(diceExtraAdLimit, 10) || 0));
      const payload = {
        ad_strategy: adStrategy,
        activity_cooldown_seconds: parsedCooldown,
        spin_extra_ad_chances_limit: parsedSpinExtra,
        dice_extra_ad_chances_limit: parsedDiceExtra
      };
      let responseData = null;
      try {
        const res = await adminApi.put('/admin/settings', payload);
        if (res.data?.success) responseData = res.data;
      } catch (e1) {
        const res2 = await adminApi.put('/admin/spin-wheel', payload);
        if (res2.data?.success) responseData = res2.data;
      }
      if (responseData) {
        const savedMode = responseData.platform_settings?.ad_strategy || responseData.ad_strategy || adStrategy;
        const savedCooldown = responseData.platform_settings?.activity_cooldown_seconds ?? responseData.activity_cooldown_seconds ?? parsedCooldown;
        setAdStrategy(savedMode);
        setActivityCooldownSeconds(savedCooldown);
        if (responseData.platform_settings) {
          syncPlatformSettingsLocal(responseData.platform_settings);
        }
        const labels = {
          ADMOB_FIRST: 'AdMob Primary (Unity Backup)',
          ADMOB_ONLY: 'AdMob Only',
          UNITY_FIRST: 'Unity Primary (AdMob Backup)',
          UNITY_ONLY: 'Unity Ads Only'
        };
        showToast(`Live Ad Network: ${labels[savedMode] || savedMode} (${savedCooldown}s activity cooldown)`);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating live ad network strategy.');
    } finally {
      setSavingAdStrategy(false);
    }
  };

  const totalActiveWeight = slices
    .filter(s => s.is_active)
    .reduce((sum, s) => sum + (parseInt(s.probability_weight, 10) || 0), 0);

  // Live Probability Simulator
  const runSimulation = (trials = 1000) => {
    setSimulating(true);
    setTimeout(() => {
      const counts = {};
      slices.forEach(s => { counts[s.label] = 0; });

      const eligible = slices.filter(s => s.is_active);
      const weightSum = eligible.reduce((acc, s) => acc + (parseInt(s.probability_weight, 10) || 0), 0);

      for (let t = 0; t < trials; t++) {
        let rand = Math.random() * weightSum;
        for (let i = 0; i < eligible.length; i++) {
          const s = eligible[i];
          const w = parseInt(s.probability_weight, 10) || 0;
          if (rand < w) {
            counts[s.label] = (counts[s.label] || 0) + 1;
            break;
          }
          rand -= w;
        }
      }

      setSimResults({ trials, counts });
      setSimulating(false);
    }, 300);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: '#059669',
          color: '#FFFFFF',
          padding: '12px 20px',
          borderRadius: '10px',
          fontWeight: 700,
          boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <CheckCircle size={18} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div
        className="admin-banner-flex"
        style={{
          background: 'linear-gradient(135deg, #5B21B6 0%, #7C3AED 100%)',
          borderRadius: '16px',
          padding: '24px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 8px 24px rgba(91, 33, 182, 0.2)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <Disc size={26} color="#FFFFFF" />
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
              Spin & Win Probability & Daily Budget Engine
            </h2>
          </div>
          <p style={{ margin: 0, color: 'rgba(255, 255, 255, 0.9)', fontSize: '0.86rem' }}>
            Configure outcome rewards, weighted probability distribution, and strict daily caps (e.g. max 5 wins of 1,000 pts/day).
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={handleAddSlice}
            style={{
              background: 'rgba(255, 255, 255, 0.2)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              color: '#FFFFFF',
              padding: '10px 16px',
              borderRadius: '10px',
              cursor: 'pointer',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <Plus size={16} /> Add Slice
          </button>

          <button
            onClick={handleSaveConfig}
            disabled={saving}
            style={{
              background: '#FFFFFF',
              border: 'none',
              color: '#5B21B6',
              padding: '10px 20px',
              borderRadius: '10px',
              cursor: saving ? 'not-allowed' : 'pointer',
              fontSize: '0.88rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.15)'
            }}
          >
            <Save size={16} />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      {/* Platform Daily Limits Configuration Card */}
      <div
        className="admin-card-container"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: '#F3E8FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sliders size={22} color="#7C3AED" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#0F172A' }}>
                Daily Limits & User Engagement Quotas
              </h3>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                Configure custom daily allowances for lucky spins, attendance, and point reward economics.
              </p>
            </div>
          </div>

          <button
            onClick={handleSaveDailyLimits}
            disabled={savingLimits}
            style={{
              background: 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)',
              border: 'none',
              color: '#FFFFFF',
              padding: '9px 18px',
              borderRadius: '10px',
              cursor: savingLimits ? 'not-allowed' : 'pointer',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)'
            }}
          >
            <Save size={15} />
            <span>{savingLimits ? 'Saving All Limits...' : 'Save All Limits & Bonus'}</span>
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          {/* Custom Spins Limit */}
          <div style={{ background: '#F8FAFC', padding: '16px', borderRadius: '12px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Disc size={18} color="#7C3AED" />
              <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#1E293B' }}>
                Daily Spin Wheel Limit
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="1"
                max="100"
                value={dailySpinLimit}
                onChange={(e) => setDailySpinLimit(e.target.value)}
                style={{
                  flex: 1,
                  background: '#FFFFFF',
                  border: '1.5px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B' }}>spins / day</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', lineHeight: 1.3 }}>
              Maximum spins allowed per user per day before midnight reset.
            </p>
          </div>

          {/* Cost Per Spin */}
          <div style={{ background: '#F8FAFC', padding: '16px', borderRadius: '12px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Settings2 size={18} color="#2563EB" />
              <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#1E293B' }}>
                Cost Per Spin
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="0"
                max="1000"
                value={costPerSpin}
                onChange={(e) => setCostPerSpin(e.target.value)}
                style={{
                  flex: 1,
                  background: '#FFFFFF',
                  border: '1.5px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B' }}>points / spin</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', lineHeight: 1.3 }}>
              Wallet points deducted to play the lucky wheel (0 for free).
            </p>
          </div>

          {/* Daily Attendance Reward Points */}
          <div style={{ background: '#F8FAFC', padding: '16px', borderRadius: '12px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CalendarCheck2 size={18} color="#059669" />
                <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#1E293B' }}>
                  Daily Attendance
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 7px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
                  ≈ ₹{((parseInt(attendanceRewardPoints, 10) || 0) / (parseInt(pointsToRupeeRatio, 10) || 10)).toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={handleSaveAttendanceReward}
                  disabled={savingAttendance}
                  title="Save Daily Attendance Reward"
                  style={{
                    background: savingAttendance ? '#94A3B8' : '#059669',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: savingAttendance ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Save size={12} />
                  {savingAttendance ? '...' : 'Save'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="1"
                max="1000"
                value={attendanceRewardPoints}
                onChange={(e) => setAttendanceRewardPoints(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: '#FFFFFF',
                  border: '1.5px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>pts / day</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', lineHeight: 1.3 }}>
              Points credited to user wallet for each daily attendance check-in.
            </p>
          </div>

          {/* Sign-Up Welcome Bonus for New Accounts */}
          <div style={{ background: '#F8FAFC', padding: '16px', borderRadius: '12px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Gift size={18} color="#9333EA" />
                <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#1E293B' }}>
                  Sign-Up Bonus
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 7px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
                  ≈ ₹{((parseInt(signupBonusPoints, 10) || 0) / (parseInt(pointsToRupeeRatio, 10) || 10)).toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={handleSaveSignupBonus}
                  disabled={savingBonus}
                  title="Save Sign-Up Bonus"
                  style={{
                    background: savingBonus ? '#94A3B8' : '#9333EA',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: savingBonus ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(147, 51, 234, 0.2)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Save size={12} />
                  {savingBonus ? '...' : 'Save'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="0"
                max="10000"
                value={signupBonusPoints}
                onChange={(e) => setSignupBonusPoints(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: '#FFFFFF',
                  border: '1.5px solid #CBD5E1',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>pts / user</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', lineHeight: 1.3 }}>
              Free welcome points credited to new user wallets upon registration (Email & Google).
            </p>
          </div>

          {/* Referral Reward Points (Per Successful Referral) */}
          <div style={{ background: '#FFF7ED', padding: '16px', borderRadius: '12px', border: '1.5px solid #FED7AA', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={18} color="#EA580C" />
                <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#1E293B' }}>
                  Referral Reward (Per Refer)
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#EA580C', background: '#FEF3C7', padding: '2px 7px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
                  ≈ ₹{((parseInt(referralRewardPoints, 10) || 0) / (parseInt(pointsToRupeeRatio, 10) || 10)).toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={handleSaveReferralReward}
                  disabled={savingReferral}
                  title="Save Referral Reward"
                  style={{
                    background: savingReferral ? '#94A3B8' : '#EA580C',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: savingReferral ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(234, 88, 12, 0.2)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Save size={12} />
                  {savingReferral ? '...' : 'Save'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="0"
                max="10000"
                value={referralRewardPoints}
                onChange={(e) => setReferralRewardPoints(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: '#FFFFFF',
                  border: '1.5px solid #FED7AA',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>pts / referral</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748B', lineHeight: 1.3 }}>
              Points credited to the referrer's wallet when a friend registers using their unique PKF-XXXXX code.
            </p>
          </div>

          {/* Global Points Per Rupee Conversion Ratio */}
          <div style={{ background: '#FAF5FF', padding: '16px', borderRadius: '12px', border: '1.5px solid #C4B5FD', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Coins size={18} color="#7C3AED" />
                <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#5B21B6' }}>
                  Points Per Rupee (₹1 Rate)
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#6D28D9', background: '#EDE9FE', padding: '2px 7px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
                  1 Pt = ₹{(1 / (parseInt(pointsToRupeeRatio, 10) || 10)).toFixed(3)}
                </span>
                <button
                  type="button"
                  onClick={handleSavePointsRatio}
                  disabled={savingRatio}
                  title="Save Global Conversion Rate"
                  style={{
                    background: savingRatio ? '#94A3B8' : 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: savingRatio ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(124, 58, 237, 0.25)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Save size={12} />
                  {savingRatio ? '...' : 'Save'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="1"
                max="10000"
                value={pointsToRupeeRatio}
                onChange={(e) => setPointsToRupeeRatio(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: '#FFFFFF',
                  border: '1.5px solid #8B5CF6',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  color: '#5B21B6',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#5B21B6', whiteSpace: 'nowrap' }}>pts = ₹1.00</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#6D28D9', lineHeight: 1.3 }}>
              Global rate: Updates point-to-rupee valuation across the entire website & withdrawals.
            </p>
          </div>

          {/* Minimum Withdrawal Limit (Rupees) */}
          <div style={{ background: '#FFF7ED', padding: '16px', borderRadius: '12px', border: '1.5px solid #FED7AA', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Gift size={18} color="#D97706" />
                <label style={{ fontSize: '0.86rem', fontWeight: 800, color: '#92400E' }}>
                  Min Withdrawal Limit
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#D97706', background: '#FEF3C7', padding: '2px 7px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
                  = {(parseInt(minWithdrawalRupees, 10) || 100) * (parseInt(pointsToRupeeRatio, 10) || 10)} Pts
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setSavingWithdrawalLimit(true);
                      const rupees = Math.max(1, parseInt(minWithdrawalRupees, 10) || 100);
                      const ratio = Math.max(1, parseInt(pointsToRupeeRatio, 10) || 10);
                      const payload = {
                        min_withdrawal_rupees: rupees,
                        points_to_rupee_ratio: ratio,
                        attendance_reward_points: parseInt(attendanceRewardPoints, 10) || 10,
                        daily_spin_limit: parseInt(dailySpinLimit, 10) || 10,
                        daily_ad_limit: parseInt(dailyAdLimit, 10) || 10,
                        cost_per_spin: isNaN(parseInt(costPerSpin, 10)) ? 10 : Math.max(0, parseInt(costPerSpin, 10)),
                        ad_reward_points: parseInt(adRewardPoints, 10) || 10,
                        signup_bonus_points: parseInt(signupBonusPoints, 10) >= 0 ? parseInt(signupBonusPoints, 10) : 100,
                        referral_reward_points: parseInt(referralRewardPoints, 10) >= 0 ? parseInt(referralRewardPoints, 10) : 100,
                        slices
                      };
                      syncPlatformSettingsLocal(payload);
                      let responseData = null;
                      try {
                        const res = await adminApi.put('/admin/spin-wheel', payload);
                        if (res.data?.success) responseData = res.data;
                      } catch (e1) {
                        const res2 = await adminApi.put('/admin/settings', payload);
                        if (res2.data?.success) responseData = res2.data;
                      }
                      if (responseData) {
                        if (responseData.min_withdrawal_rupees !== undefined) setMinWithdrawalRupees(responseData.min_withdrawal_rupees);
                        if (responseData.points_to_rupee_ratio !== undefined) setPointsToRupeeRatio(responseData.points_to_rupee_ratio);
                        syncPlatformSettingsLocal(responseData.platform_settings || payload);
                        showToast(`Minimum withdrawal limit saved: ₹${rupees} (${rupees * ratio} Points)!`);
                      }
                    } catch (err) {
                      alert(err.response?.data?.message || 'Error updating minimum withdrawal limit.');
                    } finally {
                      setSavingWithdrawalLimit(false);
                    }
                  }}
                  disabled={savingWithdrawalLimit}
                  title="Save Minimum Withdrawal Limit"
                  style={{
                    background: savingWithdrawalLimit ? '#94A3B8' : '#D97706',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: savingWithdrawalLimit ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 4px rgba(217, 119, 6, 0.2)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Save size={12} />
                  {savingWithdrawalLimit ? '...' : 'Save'}
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '1rem', fontWeight: 800, color: '#92400E' }}>₹</span>
              <input
                type="number"
                min="1"
                max="100000"
                value={minWithdrawalRupees}
                onChange={(e) => setMinWithdrawalRupees(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: '#FFFFFF',
                  border: '1.5px solid #FED7AA',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>rupees min</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.74rem', color: '#92400E', lineHeight: 1.3 }}>
              Users must withdraw at least ₹{parseInt(minWithdrawalRupees, 10) || 100} ({((parseInt(minWithdrawalRupees, 10) || 100) * (parseInt(pointsToRupeeRatio, 10) || 10)).toLocaleString()} Pts). Auto-synced with conversion ratio.
            </p>
          </div>
        </div>
      </div>

      {/* Live Mobile Ad Network Control */}
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: '14px',
        padding: '20px 22px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: '#EEF2FF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Tv size={18} color="#4F46E5" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700, color: '#0F172A' }}>
                Ad Network Control (Mobile AdMob ↔ Unity Toggle)
              </h2>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748B' }}>
                Switch live ad priority on user phones without an app update (applies to v1.2.3+ on next app open).
              </p>
            </div>
          </div>

          <button
            onClick={handleSaveAdStrategy}
            disabled={savingAdStrategy}
            style={{
              background: '#4F46E5',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: savingAdStrategy ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)'
            }}
          >
            <Save size={14} />
            {savingAdStrategy ? 'Saving...' : 'Save Ad Network'}
          </button>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px'
        }}>
          {[
            {
              value: 'ADMOB_ONLY',
              title: 'AdMob Only (Recommended)',
              desc: 'Uses Google AdMob strictly with zero Unity Ads backup or 3-min lockout.'
            },
            {
              value: 'ADMOB_FIRST',
              title: 'AdMob Primary (Unity Backup)',
              desc: 'Tries AdMob first and falls back to Unity if AdMob fails.'
            },
            {
              value: 'UNITY_FIRST',
              title: 'Unity Primary (AdMob Backup)',
              desc: 'Plays Unity Ads first; uses AdMob only if Unity fails to load.'
            },
            {
              value: 'UNITY_ONLY',
              title: 'Unity Ads Only',
              desc: 'Switches all updated phones to Unity Ads immediately (use if AdMob hits a limit).'
            }
          ].map((opt) => {
            const active = adStrategy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAdStrategy(opt.value)}
                style={{
                  textAlign: 'left',
                  padding: '13px 14px',
                  borderRadius: '10px',
                  border: active ? '2px solid #4F46E5' : '1.5px solid #E2E8F0',
                  background: active ? '#EEF2FF' : '#F8FAFC',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 700, color: active ? '#312E81' : '#0F172A' }}>
                    {opt.title}
                  </span>
                  <span style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    border: active ? '4px solid #4F46E5' : '2px solid #94A3B8',
                    background: '#FFFFFF',
                    flexShrink: 0
                  }} />
                </div>
                <span style={{ fontSize: '0.74rem', color: active ? '#4338CA' : '#64748B', lineHeight: 1.35 }}>
                  {opt.desc}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{
          marginTop: '14px',
          paddingTop: '14px',
          borderTop: '1px solid #F1F5F9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              Cross-Activity Ad Cooldown (Seconds)
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
              Minimum wait time after any activity before another Spin, Dice, Video Perk, Mystery Box, or Check-In starts (v1.2.5+, default 15s).
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="number"
              min={0}
              max={300}
              value={activityCooldownSeconds}
              onChange={(e) => setActivityCooldownSeconds(e.target.value)}
              style={{
                width: '88px',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1.5px solid #CBD5E1',
                fontSize: '0.9rem',
                fontWeight: 700,
                color: '#0F172A',
                textAlign: 'center'
              }}
            />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748B' }}>sec</span>
          </div>
        </div>

        {/* Extra Ad Chances Limits */}
        <div style={{
          marginTop: '12px',
          padding: '12px 14px',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          background: '#F8FAFC',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          flexWrap: 'wrap'
        }}>
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              Extra Chances via Rewarded Video (Daily Cap)
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
              Max extra Spin & Dice chances users can unlock per day by watching video ads (0 disables).
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
              Spin:
              <input
                type="number"
                min={0}
                max={50}
                value={spinExtraAdLimit}
                onChange={(e) => setSpinExtraAdLimit(e.target.value)}
                style={{ width: '64px', marginLeft: '6px', padding: '6px', borderRadius: '8px', border: '1.5px solid #CBD5E1', textAlign: 'center', fontWeight: 700 }}
              />
            </label>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
              Dice:
              <input
                type="number"
                min={0}
                max={50}
                value={diceExtraAdLimit}
                onChange={(e) => setDiceExtraAdLimit(e.target.value)}
                style={{ width: '64px', marginLeft: '6px', padding: '6px', borderRadius: '8px', border: '1.5px solid #CBD5E1', textAlign: 'center', fontWeight: 700 }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Rules Notice */}
      <div style={{
        background: '#EFF6FF',
        border: '1px solid #BFDBFE',
        borderRadius: '12px',
        padding: '14px 18px',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        fontSize: '0.84rem',
        color: '#1E40AF'
      }}>
        <Info size={20} color="#2563EB" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ color: '#1E3A8A' }}>Autonomous Budget Lockout Protocol:</strong> When a slice reaches its daily limit (e.g. 5/5 for 1,000 Points), the engine automatically removes it from active probability selection and redistributes odds fairly until 00:00 midnight daily reset.
        </div>
      </div>

      {/* Slices Manager Table */}
      <div
        className="admin-card-container"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}
      >
        <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 16px 0', color: '#0F172A' }}>
          Configured Wheel Outcomes ({slices.length} Slices)
        </h3>

        <div className="admin-table-container" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B' }}>
                <th style={{ padding: '12px', fontWeight: 700 }}>Color</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Reward Label</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Points Value</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Weight / Probability</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Daily Limit</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Today's Won</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Remaining Budget</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Active</th>
                <th style={{ padding: '12px', fontWeight: 700 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {slices.map((slice, idx) => {
                const weight = parseInt(slice.probability_weight, 10) || 0;
                const probability = totalActiveWeight > 0 && slice.is_active ? ((weight / totalActiveWeight) * 100).toFixed(1) : 0;
                const isCapped = slice.daily_limit > 0 && slice.today_awarded_count >= slice.daily_limit;

                return (
                  <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9', opacity: slice.is_active ? 1 : 0.5 }}>
                    {/* Color picker */}
                    <td style={{ padding: '12px' }}>
                      <input
                        type="color"
                        value={slice.color || '#5B21B6'}
                        onChange={(e) => handleSliceChange(idx, 'color', e.target.value)}
                        style={{ width: '32px', height: '32px', border: '1px solid #E2E8F0', borderRadius: '6px', cursor: 'pointer', background: 'transparent' }}
                      />
                    </td>

                    {/* Label */}
                    <td style={{ padding: '12px' }}>
                      <input
                        type="text"
                        value={slice.label}
                        onChange={(e) => handleSliceChange(idx, 'label', e.target.value)}
                        style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '8px 12px', color: '#0F172A', fontSize: '0.84rem', width: '160px', fontWeight: 600, outline: 'none' }}
                      />
                    </td>

                    {/* Reward Points */}
                    <td style={{ padding: '12px' }}>
                      <input
                        type="number"
                        min="0"
                        value={slice.reward_points}
                        onChange={(e) => handleSliceChange(idx, 'reward_points', parseInt(e.target.value, 10) || 0)}
                        style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '8px 12px', color: '#0F172A', fontSize: '0.84rem', width: '90px', fontWeight: 700, outline: 'none' }}
                      />
                    </td>

                    {/* Probability Weight */}
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={slice.probability_weight}
                          onChange={(e) => handleSliceChange(idx, 'probability_weight', parseInt(e.target.value, 10) || 1)}
                          style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '8px 12px', color: '#0F172A', fontSize: '0.84rem', width: '70px', fontWeight: 700, outline: 'none' }}
                        />
                        <span style={{ fontSize: '0.78rem', color: '#7C3AED', fontWeight: 800, minWidth: '45px' }}>
                          {probability}%
                        </span>
                      </div>
                    </td>

                    {/* Daily Limit */}
                    <td style={{ padding: '12px' }}>
                      <input
                        type="number"
                        min="0"
                        placeholder="0 = Unlimited"
                        value={slice.daily_limit}
                        onChange={(e) => handleSliceChange(idx, 'daily_limit', parseInt(e.target.value, 10) || 0)}
                        style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '8px', padding: '8px 12px', color: '#0F172A', fontSize: '0.84rem', width: '85px', outline: 'none' }}
                      />
                    </td>

                    {/* Today Awarded */}
                    <td style={{ padding: '12px', fontWeight: 700, color: '#334155' }}>
                      {slice.today_awarded_count || 0} wins
                    </td>

                    {/* Remaining Budget Status */}
                    <td style={{ padding: '12px' }}>
                      {isCapped ? (
                        <span style={{ padding: '3px 8px', borderRadius: '10px', background: '#FEF2F2', color: '#DC2626', fontSize: '0.72rem', fontWeight: 800 }}>
                          Limit Reached (Locked)
                        </span>
                      ) : (
                        <span style={{ padding: '3px 8px', borderRadius: '10px', background: '#ECFDF5', color: '#059669', fontSize: '0.72rem', fontWeight: 800 }}>
                          {slice.daily_limit > 0 ? `${slice.daily_limit - (slice.today_awarded_count || 0)} left` : 'Unlimited'}
                        </span>
                      )}
                    </td>

                    {/* Active Checkbox */}
                    <td style={{ padding: '12px' }}>
                      <input
                        type="checkbox"
                        checked={slice.is_active !== false}
                        onChange={(e) => handleSliceChange(idx, 'is_active', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: '#7C3AED', cursor: 'pointer' }}
                      />
                    </td>

                    {/* Delete */}
                    <td style={{ padding: '12px' }}>
                      <button
                        onClick={() => handleDeleteSlice(idx)}
                        style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', cursor: 'pointer', padding: '6px', borderRadius: '6px' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Simulator Card */}
      <div
        className="admin-card-container"
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '16px',
          padding: '24px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: '#0F172A' }}>
              🎲 Monte-Carlo Probability Distribution Simulator
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: '#64748B' }}>
              Simulate 1,000 spins using the configured weights to audit fairness and expected payouts.
            </p>
          </div>

          <button
            onClick={() => runSimulation(1000)}
            disabled={simulating}
            style={{
              background: '#F5F3FF',
              border: '1px solid #DDD6FE',
              color: '#6D28D9',
              padding: '8px 16px',
              borderRadius: '10px',
              cursor: simulating ? 'not-allowed' : 'pointer',
              fontSize: '0.84rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Play size={14} />
            <span>{simulating ? 'Simulating 1,000 spins...' : 'Run 1,000 Spin Test'}</span>
          </button>
        </div>

        {simResults && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '16px' }}>
            {Object.entries(simResults.counts).map(([label, count], idx) => {
              const pct = ((count / simResults.trials) * 100).toFixed(1);
              return (
                <div key={idx} style={{ background: '#F8FAFC', padding: '12px 14px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 600 }}>{label}</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0F172A', margin: '4px 0' }}>
                    {count} <span style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 700 }}>({pct}%)</span>
                  </div>
                  <div style={{ width: '100%', height: '5px', background: '#E2E8F0', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: '#7C3AED' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
