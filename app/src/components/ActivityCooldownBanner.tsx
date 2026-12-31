import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Clock } from 'lucide-react-native';

interface ActivityCooldownBannerProps {
  remainingSec: number;
  style?: any;
}

export default function ActivityCooldownBanner({ remainingSec, style }: ActivityCooldownBannerProps) {
  if (remainingSec <= 0) return null;

  return (
    <View style={[styles.banner, style]}>
      <View style={styles.iconWrap}>
        <Clock size={16} color="#B45309" />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>
          Please Wait • {remainingSec}s Remaining
        </Text>
        <Text style={styles.subtitle}>
          To play another activity, you need to wait {remainingSec}s (Spin, Dice, Math Quiz, Video Perks, Box or Check-In).
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#92400E',
  },
  subtitle: {
    fontSize: 11,
    color: '#B45309',
    marginTop: 2,
    lineHeight: 15,
  },
});
