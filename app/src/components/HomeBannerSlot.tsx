import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  Linking,
  ActivityIndicator,
  ScrollView,
  AppState,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Megaphone, ExternalLink, X, Send } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import api from '../services/api';
import { showInAppNotification } from '../services/notificationService';

interface HomeBannerSlotProps {
  user?: any;
  refreshTrigger?: number;
}

export default function HomeBannerSlot({ user, refreshTrigger = 0 }: HomeBannerSlotProps) {
  const [banners, setBanners] = useState<any[]>([]);
  const [config, setConfig] = useState({
    enabled: true,
    advertise_seconds: 60,
    banners_per_cycle: 8,
    rotation_seconds: 15,
  });
  const [mode, setMode] = useState<'advertise' | 'banners'>('advertise');
  const [bannerIndex, setBannerIndex] = useState(0);
  const [shownInCycle, setShownInCycle] = useState(0);

  // Advertiser Inquiry Modal
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState(user?.mobile || '');
  const [email, setEmail] = useState(user?.email || '');
  const [budget, setBudget] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const trackedImpressions = useRef<Set<string>>(new Set());
  const phaseStartedAtRef = useRef<number>(Date.now());

  const fetchActiveBanners = useCallback(async () => {
    try {
      const res = await api.get('/ads/banners/active');
      if (res.data?.success) {
        if (Array.isArray(res.data.banners)) setBanners(res.data.banners);
        if (res.data.config) setConfig((prev) => ({ ...prev, ...res.data.config }));
      }
    } catch (e) {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchActiveBanners();
    }, [fetchActiveBanners])
  );

  useEffect(() => {
    fetchActiveBanners();
  }, [refreshTrigger, fetchActiveBanners]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        fetchActiveBanners();
      }
    });
    return () => sub.remove();
  }, [fetchActiveBanners]);

  // Poll every 30s if no banners loaded yet so newly published Admin banners appear without restart
  useEffect(() => {
    if (!config.enabled || banners.length > 0) return;
    const poll = setInterval(() => {
      fetchActiveBanners();
    }, 30000);
    return () => clearInterval(poll);
  }, [config.enabled, banners.length, fetchActiveBanners]);

  // Wall-clock cycle between Advertise card and rotating custom banners
  useEffect(() => {
    if (!config.enabled || banners.length === 0) {
      if (mode !== 'advertise') setMode('advertise');
      return;
    }

    if (mode === 'banners') {
      const current = banners[bannerIndex % banners.length];
      if (current?.id && !trackedImpressions.current.has(current.id)) {
        trackedImpressions.current.add(current.id);
        api.post(`/ads/banners/${current.id}/track`, { event: 'impression' }).catch(() => {});
      }
    }

    const tick = setInterval(() => {
      const elapsedSec = (Date.now() - phaseStartedAtRef.current) / 1000;
      if (mode === 'advertise') {
        if (elapsedSec >= config.advertise_seconds) {
          phaseStartedAtRef.current = Date.now();
          setShownInCycle(0);
          setMode('banners');
        }
      } else {
        if (elapsedSec >= config.rotation_seconds) {
          phaseStartedAtRef.current = Date.now();
          const nextCount = shownInCycle + 1;
          if (nextCount >= config.banners_per_cycle) {
            setMode('advertise');
            setShownInCycle(0);
          } else {
            setShownInCycle(nextCount);
            setBannerIndex((prev) => (prev + 1) % banners.length);
          }
        }
      }
    }, 1000);

    return () => clearInterval(tick);
  }, [mode, bannerIndex, shownInCycle, banners, config]);

  const handleBannerPress = (banner: any) => {
    if (!banner) return;
    if (banner.id) {
      api.post(`/ads/banners/${banner.id}/track`, { event: 'click' }).catch(() => {});
    }
    if (banner.target_url) {
      Linking.openURL(banner.target_url).catch(() => {});
    }
  };

  const handleSubmitInquiry = async () => {
    if (!name.trim() || !phone.trim()) {
      showInAppNotification('Required Fields', 'Please enter your name and phone number.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/ads/inquiries', {
        user_id: user?.id || '',
        name: name.trim(),
        business_name: businessName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        budget: budget.trim(),
        message: message.trim(),
      });
      if (res.data?.success) {
        showInAppNotification('Inquiry Submitted! 📢', res.data.message || 'Our team will contact you soon.');
        setShowInquiryModal(false);
        setBusinessName('');
        setBudget('');
        setMessage('');
      }
    } catch (err: any) {
      showInAppNotification('Submission Failed', err.response?.data?.message || 'Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!config.enabled) return null;

  const activeBanner = banners.length > 0 ? banners[bannerIndex % banners.length] : null;

  return (
    <View style={styles.wrap}>
      {mode === 'banners' && activeBanner ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => handleBannerPress(activeBanner)}
          style={styles.bannerCard}
        >
          <Image source={{ uri: activeBanner.image_url }} style={styles.bannerImage} resizeMode="cover" />
          <View style={styles.bannerFooter}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sponsoredTag}>SPONSORED</Text>
              <Text style={styles.bannerTitle} numberOfLines={1}>
                {activeBanner.title}
              </Text>
            </View>
            {activeBanner.target_url ? (
              <View style={styles.visitPill}>
                <Text style={styles.visitText}>Visit</Text>
                <ExternalLink size={12} color="#FFFFFF" />
              </View>
            ) : null}
            <TouchableOpacity
              onPress={() => setShowInquiryModal(true)}
              style={styles.advertiseMiniBtn}
            >
              <Text style={styles.advertiseMiniText}>Advertise</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      ) : (
        <LinearGradient
          colors={['#1E293B', '#334155']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.promoCard}
        >
          <View style={styles.promoRow}>
            <View style={styles.promoIcon}>
              <Megaphone size={22} color="#FDE047" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.promoTitle}>Promote Your Brand on Perkfy</Text>
              <Text style={styles.promoSub}>
                Reach thousands of active daily users with featured banner placements!
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => setShowInquiryModal(true)}
            activeOpacity={0.85}
            style={styles.promoBtn}
          >
            <Text style={styles.promoBtnText}>Advertise With Us</Text>
          </TouchableOpacity>
        </LinearGradient>
      )}

      {/* Advertiser Inquiry Modal */}
      <Modal
        visible={showInquiryModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInquiryModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📢 Advertise on Perkfy</Text>
              <TouchableOpacity onPress={() => setShowInquiryModal(false)}>
                <X size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalSub}>
                Submit your business details and our team will contact you to publish your banner ad.
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Your Full Name *"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
              />
              <TextInput
                style={styles.input}
                placeholder="Business / Brand Name"
                placeholderTextColor="#94A3B8"
                value={businessName}
                onChangeText={setBusinessName}
              />
              <TextInput
                style={styles.input}
                placeholder="Phone / WhatsApp Number *"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
              <TextInput
                style={styles.input}
                placeholder="Email Address"
                placeholderTextColor="#94A3B8"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="Estimated Budget (e.g. ₹2,000)"
                placeholderTextColor="#94A3B8"
                value={budget}
                onChangeText={setBudget}
              />
              <TextInput
                style={[styles.input, { height: 76, textAlignVertical: 'top' }]}
                placeholder="Campaign details or website link..."
                placeholderTextColor="#94A3B8"
                multiline
                value={message}
                onChangeText={setMessage}
              />

              <TouchableOpacity
                onPress={handleSubmitInquiry}
                disabled={submitting}
                style={styles.submitBtn}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={16} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>Submit Ad Request</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 6 },
  promoCard: {
    borderRadius: 20,
    padding: 16,
  },
  promoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  promoIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTitle: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800', marginBottom: 2 },
  promoSub: { color: '#CBD5E1', fontSize: 12, lineHeight: 17 },
  promoBtn: {
    backgroundColor: '#FACC15',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  promoBtnText: { color: '#0F172A', fontWeight: '900', fontSize: 13.5 },
  bannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bannerImage: { width: '100%', height: 130, backgroundColor: '#F1F5F9' },
  bannerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  sponsoredTag: { fontSize: 9.5, fontWeight: '800', color: '#64748B', letterSpacing: 0.6 },
  bannerTitle: { fontSize: 13.5, fontWeight: '800', color: '#1E293B' },
  visitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#5B21B6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  visitText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  advertiseMiniBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 99,
  },
  advertiseMiniText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 17, fontWeight: '900', color: '#1E1B4B' },
  modalSub: { fontSize: 12.5, color: '#64748B', marginBottom: 14, lineHeight: 18 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    marginBottom: 10,
  },
  submitBtn: {
    backgroundColor: '#5B21B6',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  submitBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
