import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Share,
} from 'react-native';
import { X, Users, Copy, Check, Share2, Sparkles, CheckCircle2, Clock } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import api from '../services/api';
import { showInAppNotification } from '../services/notificationService';

interface ReferralDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  fallbackCode?: string;
}

export default function ReferralDetailsModal({
  visible,
  onClose,
  fallbackCode = 'PERKFY100',
}: ReferralDetailsModalProps) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (visible) {
      fetchSummary();
    }
  }, [visible]);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await api.get('/referrals/summary');
      if (res.data?.success) {
        setSummary(res.data);
      }
    } catch (e) {
      console.warn('Could not load referral summary');
    } finally {
      setLoading(false);
    }
  };

  const code = summary?.referral_code || fallbackCode;
  const rewardPerRef = summary?.reward_per_referral ?? 100;
  const totalReferred = summary?.total_referred_count ?? 0;
  const unlockedCount = summary?.unlocked_count ?? 0;
  const pendingCount = summary?.pending_count ?? 0;
  const totalPtsEarned = summary?.total_referral_points_earned ?? 0;
  const referredUsers: any[] = Array.isArray(summary?.referred_users) ? summary.referred_users : [];

  const handleCopy = async () => {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showInAppNotification('Copied!', `Referral code ${code} copied!`);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `🎁 Join Perkfy using my invite code ${code} and get ${rewardPerRef} Free Welcome Points! Download the app on Google Play: https://play.google.com/store/apps/details?id=com.perkfy.app&pcampaignid=web_share`,
      });
    } catch (e) {}
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Users size={19} color="#059669" />
              <Text style={styles.title}>Referral Details & Friends</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
            <View style={styles.highlightBox}>
              <Sparkles size={20} color="#059669" />
              <Text style={styles.highlightText}>
                Earn +{rewardPerRef} Points per friend when they join & verify!
              </Text>
            </View>

            <View style={styles.codeBox}>
              <Text style={styles.codeValue}>{code}</Text>
              <TouchableOpacity onPress={handleCopy} style={styles.copyBtn}>
                {copied ? <Check size={15} color="#16A34A" /> : <Copy size={15} color="#5B21B6" />}
                <Text style={[styles.copyText, copied && { color: '#16A34A' }]}>
                  {copied ? 'Copied' : 'Copy'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={handleShare} style={styles.shareBtn} activeOpacity={0.85}>
              <Share2 size={17} color="#FFFFFF" />
              <Text style={styles.shareBtnText}>Share Invite Link</Text>
            </TouchableOpacity>

            {/* Summary Stats */}
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{totalReferred}</Text>
                <Text style={styles.statLbl}>Referred</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: '#16A34A' }]}>{unlockedCount}</Text>
                <Text style={styles.statLbl}>Unlocked</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: '#D97706' }]}>{pendingCount}</Text>
                <Text style={styles.statLbl}>Pending</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: '#5B21B6' }]}>+{totalPtsEarned}</Text>
                <Text style={styles.statLbl}>Pts Earned</Text>
              </View>
            </View>

            <Text style={styles.listHeading}>Referred Members ({referredUsers.length})</Text>

            {loading ? (
              <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 20 }} />
            ) : referredUsers.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No friends referred yet. Share your code above to start earning!
                </Text>
              </View>
            ) : (
              <View style={styles.listWrap}>
                {referredUsers.map((u, i) => (
                  <View key={u.id || i} style={styles.userRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {(u.name || 'U').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {u.name || 'Perkfy User'}
                      </Text>
                      <Text style={styles.userDate}>
                        Joined {u.created_at ? new Date(u.created_at).toLocaleDateString() : 'Recently'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        u.status === 'active' ? styles.statusActive : styles.statusOther,
                      ]}
                    >
                      {u.status === 'active' ? (
                        <CheckCircle2 size={12} color="#16A34A" />
                      ) : (
                        <Clock size={12} color="#D97706" />
                      )}
                      <Text
                        style={[
                          styles.statusText,
                          { color: u.status === 'active' ? '#16A34A' : '#D97706' },
                        ]}
                      >
                        {u.status === 'active' ? 'Active' : u.status || 'Pending'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800', color: '#1E1B4B' },
  closeBtn: { padding: 4 },
  highlightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    padding: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  highlightText: { fontSize: 12.5, fontWeight: '700', color: '#065F46', flex: 1 },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  codeValue: { fontSize: 16, fontWeight: '900', color: '#1E1B4B', letterSpacing: 1 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copyText: { fontSize: 12.5, fontWeight: '800', color: '#5B21B6' },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  shareBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  statsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statVal: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
  statLbl: { fontSize: 10.5, fontWeight: '600', color: '#64748B', marginTop: 2 },
  listHeading: { fontSize: 13.5, fontWeight: '800', color: '#334155', marginBottom: 8 },
  emptyBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  emptyText: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  listWrap: { gap: 8 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '900', color: '#16A34A' },
  userName: { fontSize: 13.5, fontWeight: '700', color: '#1E293B' },
  userDate: { fontSize: 11, color: '#94A3B8' },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusActive: { backgroundColor: '#DCFCE7' },
  statusOther: { backgroundColor: '#FEF3C7' },
  statusText: { fontSize: 11, fontWeight: '700' },
});
