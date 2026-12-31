import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Calculator,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  Play,
  Lightbulb,
  Trophy,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { showInAppNotification, triggerPushNotification } from '../services/notificationService';
import { showRewardedAd, notifyActivityCooldown, setLastAdCompletedAt } from '../services/adService';
import { useActivityCooldown } from '../hooks/useActivityCooldown';
import ActivityCooldownBanner from '../components/ActivityCooldownBanner';

type Difficulty = 'easy' | 'medium' | 'hard';

interface Question {
  prompt: string;
  answer: number;
  options: number[];
}

function generateQuestion(difficulty: Difficulty): Question {
  let a = 0;
  let b = 0;
  let op = '+';
  let answer = 0;

  if (difficulty === 'easy') {
    op = Math.random() > 0.45 ? '+' : '-';
    a = Math.floor(Math.random() * 18) + 2;
    b = Math.floor(Math.random() * 15) + 1;
    if (op === '-' && b > a) [a, b] = [b, a];
    answer = op === '+' ? a + b : a - b;
  } else if (difficulty === 'medium') {
    const ops = ['+', '-', '×'];
    op = ops[Math.floor(Math.random() * ops.length)];
    if (op === '×') {
      a = Math.floor(Math.random() * 11) + 2;
      b = Math.floor(Math.random() * 9) + 2;
      answer = a * b;
    } else {
      a = Math.floor(Math.random() * 45) + 10;
      b = Math.floor(Math.random() * 35) + 5;
      if (op === '-' && b > a) [a, b] = [b, a];
      answer = op === '+' ? a + b : a - b;
    }
  } else {
    const ops = ['+', '-', '×', '÷'];
    op = ops[Math.floor(Math.random() * ops.length)];
    if (op === '×') {
      a = Math.floor(Math.random() * 15) + 6;
      b = Math.floor(Math.random() * 12) + 4;
      answer = a * b;
    } else if (op === '÷') {
      b = Math.floor(Math.random() * 10) + 2;
      answer = Math.floor(Math.random() * 14) + 2;
      a = b * answer;
    } else {
      a = Math.floor(Math.random() * 90) + 20;
      b = Math.floor(Math.random() * 75) + 15;
      if (op === '-' && b > a) [a, b] = [b, a];
      answer = op === '+' ? a + b : a - b;
    }
  }

  const wrongSet = new Set<number>();
  while (wrongSet.size < 3) {
    const delta = Math.floor(Math.random() * 10) + 1;
    const candidate = Math.random() > 0.5 ? answer + delta : Math.max(0, answer - delta);
    if (candidate !== answer) {
      wrongSet.add(candidate);
    }
  }

  const options = [answer, ...Array.from(wrongSet)].sort(() => Math.random() - 0.5);
  return { prompt: `${a} ${op} ${b} = ?`, answer, options };
}

export default function MathQuizScreen({ navigation }: any) {
  const { wallet, refreshWallet } = useAuth();
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'ios' ? Math.max(insets.top, 12) : insets.top > 24 ? insets.top + 4 : 10;

  const { remainingSec: cooldownSec, isCooldownActive } = useActivityCooldown();

  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [dailyLimit, setDailyLimit] = useState(10);
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [roundsRemaining, setRoundsRemaining] = useState(10);
  const [timerConfigSec, setTimerConfigSec] = useState(15);
  const [pointsPerCorrect, setPointsPerCorrect] = useState(1);
  const [pointsEarnedToday, setPointsEarnedToday] = useState(0);

  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [phase, setPhase] = useState<'idle' | 'playing' | 'claiming' | 'result'>('idle');
  const [roundToken, setRoundToken] = useState('');
  const [timeLeft, setTimeLeft] = useState(15);
  const [question, setQuestion] = useState<Question>(() => generateQuestion('easy'));
  const [correctCount, setCorrectCount] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [hiddenOptions, setHiddenOptions] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [lastClaimedPts, setLastClaimedPts] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const correctRef = useRef(0);
  const attemptsRef = useRef(0);
  const tokenRef = useRef('');

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const res = await api.get('/math-quiz/status');
      if (res.data?.success) {
        setEnabled(res.data.settings?.enabled !== false);
        setDailyLimit(res.data.daily_limit ?? 10);
        setRoundsPlayed(res.data.rounds_played_today ?? 0);
        setRoundsRemaining(res.data.rounds_remaining_today ?? 0);
        setTimerConfigSec(res.data.timer_seconds ?? 15);
        setPointsPerCorrect(res.data.points_per_correct ?? 1);
        setPointsEarnedToday(res.data.points_earned_today ?? 0);
      }
    } catch (e) {
      console.warn('Math Quiz status sync error');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchStatus();
      refreshWallet();
      return () => {
        if (timerRef.current) clearInterval(timerRef.current);
      };
    }, [])
  );

  const finishRoundAndClaim = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setPhase('claiming');

    // Show rewarded ad after round ends
    const adOk = await showRewardedAd();
    if (!adOk) {
      // Still allow retry or inform user if ad failed to load
      showInAppNotification('Ad Required 📺', 'Please watch the short ad to claim your Math Quiz points.', 'error');
      setPhase('idle');
      return;
    }

    try {
      const res = await api.post('/math-quiz/claim', {
        round_token: tokenRef.current,
        difficulty,
        correct_count: correctRef.current,
        attempts_count: attemptsRef.current,
      });
      if (res.data?.success) {
        const earned = res.data.points_earned ?? 0;
        setLastClaimedPts(earned);
        setLastAdCompletedAt();
        await refreshWallet();
        await fetchStatus();
        setPhase('result');
        if (earned > 0) {
          showInAppNotification('Quiz Reward Credited! 🧠', `+${earned} Points added to your wallet!`);
          triggerPushNotification('Math Quiz Complete! 🧠', `You scored ${correctRef.current} correct and earned +${earned} points!`);
        } else {
          showInAppNotification('Round Complete 🧠', 'Try solving more questions next round to earn points!', 'info');
        }
        return;
      }
    } catch (err: any) {
      showInAppNotification('Claim Failed', err.response?.data?.message || 'Could not claim quiz points.', 'error');
    }
    setPhase('idle');
  };

  const handleStartRound = async () => {
    if (!enabled) {
      showInAppNotification('Quiz Paused', 'Math Quiz is currently paused by Admin.', 'info');
      return;
    }
    if (roundsRemaining <= 0) {
      showInAppNotification('Daily Limit Reached 🧠', `You completed all ${dailyLimit} rounds today!`, 'error');
      return;
    }
    if (isCooldownActive) {
      notifyActivityCooldown(cooldownSec);
      return;
    }

    try {
      const res = await api.post('/math-quiz/start');
      if (res.data?.success) {
        const tok = res.data.round_token;
        const sec = res.data.timer_seconds ?? timerConfigSec;
        tokenRef.current = tok;
        setRoundToken(tok);
        correctRef.current = 0;
        attemptsRef.current = 0;
        setCorrectCount(0);
        setAttemptsCount(0);
        setHintUsed(false);
        setHiddenOptions([]);
        setFeedback(null);
        setTimeLeft(sec);
        setQuestion(generateQuestion(difficulty));
        setPhase('playing');

        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setTimeLeft((prev) => {
            if (prev <= 1) {
              finishRoundAndClaim();
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      }
    } catch (err: any) {
      showInAppNotification('Cannot Start Quiz', err.response?.data?.message || 'Unable to start round.', 'error');
      fetchStatus();
    }
  };

  const handleSelectOption = (opt: number) => {
    if (phase !== 'playing') return;
    const nextAttempts = attemptsRef.current + 1;
    attemptsRef.current = nextAttempts;
    setAttemptsCount(nextAttempts);

    if (opt === question.answer) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const nextCorrect = correctRef.current + 1;
      correctRef.current = nextCorrect;
      setCorrectCount(nextCorrect);
      setFeedback('correct');
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFeedback('wrong');
    }

    setTimeout(() => {
      setFeedback(null);
      setHiddenOptions([]);
      setQuestion(generateQuestion(difficulty));
    }, 180);
  };

  const handleUseHint = () => {
    if (hintUsed || phase !== 'playing') return;
    const wrongOpts = question.options.filter((o) => o !== question.answer);
    setHiddenOptions(wrongOpts.slice(0, 2));
    setHintUsed(true);
  };

  const availablePoints = wallet?.available_points ?? 0;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={18} color="#1E1B4B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>🧠 Math Quiz Blitz</Text>
        <View style={styles.balancePill}>
          <Text style={styles.balanceText}>{availablePoints.toLocaleString()} pts</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={['#0F766E', '#0D9488', '#14B8A6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.bannerCard}
        >
          <View style={styles.bannerTop}>
            <View style={styles.bannerIcon}>
              <Calculator size={22} color="#FFFFFF" />
            </View>
            <View style={styles.bannerBadge}>
              <Text style={styles.bannerBadgeText}>
                {roundsRemaining}/{dailyLimit} Rounds Left
              </Text>
            </View>
          </View>
          <Text style={styles.bannerHeading}>{timerConfigSec}s Speed Math Challenge</Text>
          <Text style={styles.bannerSubtext}>
            Solve as many problems as you can in {timerConfigSec} seconds! Each correct answer earns +{pointsPerCorrect} Point.
          </Text>
        </LinearGradient>

        {isCooldownActive && phase === 'idle' && (
          <ActivityCooldownBanner remainingSec={cooldownSec} style={{ marginBottom: 14 }} />
        )}

        {loading ? (
          <View style={styles.card}>
            <ActivityIndicator size="large" color="#0D9488" />
          </View>
        ) : phase === 'idle' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Select Difficulty</Text>
            <View style={styles.diffRow}>
              {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setDifficulty(d)}
                  style={[styles.diffBtn, difficulty === d && styles.diffBtnActive]}
                >
                  <Text style={[styles.diffBtnText, difficulty === d && styles.diffBtnTextActive]}>
                    {d.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{roundsPlayed}/{dailyLimit}</Text>
                <Text style={styles.statLbl}>Rounds Today</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{timerConfigSec}s</Text>
                <Text style={styles.statLbl}>Round Timer</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>+{pointsEarnedToday}</Text>
                <Text style={styles.statLbl}>Earned Today</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleStartRound}
              disabled={roundsRemaining <= 0 || !enabled || isCooldownActive}
              style={[
                styles.startBtn,
                (roundsRemaining <= 0 || !enabled || isCooldownActive) && styles.startBtnDisabled,
              ]}
            >
              <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
              <Text style={styles.startBtnText}>
                {!enabled
                  ? 'Quiz Paused by Admin'
                  : roundsRemaining <= 0
                  ? 'Daily Limit Reached'
                  : isCooldownActive
                  ? `Wait ${cooldownSec}s...`
                  : `Start ${timerConfigSec}s Round`}
              </Text>
            </TouchableOpacity>
          </View>
        ) : phase === 'playing' ? (
          <View style={styles.card}>
            <View style={styles.playHeader}>
              <View style={styles.timerPill}>
                <Clock size={16} color={timeLeft <= 5 ? '#DC2626' : '#0F766E'} />
                <Text style={[styles.timerText, timeLeft <= 5 && { color: '#DC2626' }]}>
                  {timeLeft}s
                </Text>
              </View>
              <Text style={styles.scoreLive}>
                Correct: {correctCount} (+{correctCount * pointsPerCorrect} pts)
              </Text>
              <TouchableOpacity
                onPress={handleUseHint}
                disabled={hintUsed}
                style={[styles.hintBtn, hintUsed && styles.hintBtnUsed]}
              >
                <Lightbulb size={14} color={hintUsed ? '#94A3B8' : '#D97706'} />
                <Text style={[styles.hintBtnText, hintUsed && { color: '#94A3B8' }]}>
                  50/50
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.questionBox,
                feedback === 'correct' && styles.questionCorrect,
                feedback === 'wrong' && styles.questionWrong,
              ]}
            >
              <Text style={styles.questionText}>{question.prompt}</Text>
            </View>

            <View style={styles.optionsGrid}>
              {question.options.map((opt, idx) => {
                const isHidden = hiddenOptions.includes(opt);
                return (
                  <TouchableOpacity
                    key={`${opt}_${idx}`}
                    disabled={isHidden}
                    onPress={() => handleSelectOption(opt)}
                    style={[styles.optionBtn, isHidden && styles.optionBtnHidden]}
                  >
                    <Text style={styles.optionText}>{isHidden ? '—' : opt}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : phase === 'claiming' ? (
          <View style={styles.card}>
            <ActivityIndicator size="large" color="#0D9488" />
            <Text style={[styles.sectionTitle, { textAlign: 'center', marginTop: 14 }]}>
              Time's Up! Claiming +{correctCount * pointsPerCorrect} Points...
            </Text>
            <Text style={{ textAlign: 'center', color: '#64748B', fontSize: 13 }}>
              Completing short sponsor ad to credit your reward.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.resultIconWrap}>
              <Trophy size={32} color="#D97706" />
            </View>
            <Text style={styles.resultTitle}>Round Complete!</Text>
            <Text style={styles.resultSub}>
              You answered {correctCount} out of {attemptsCount} questions correctly.
            </Text>
            <View style={styles.resultPtsBox}>
              <Sparkles size={18} color="#0F766E" />
              <Text style={styles.resultPtsText}>+{lastClaimedPts} Points Credited</Text>
            </View>

            <TouchableOpacity
              onPress={() => setPhase('idle')}
              style={styles.startBtn}
            >
              <Text style={styles.startBtnText}>
                {roundsRemaining > 0 ? 'Play Another Round' : 'Back to Summary'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#1E1B4B' },
  balancePill: {
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  balanceText: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  scroll: { padding: 16, paddingBottom: 40 },
  bannerCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  bannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  bannerBadgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  bannerHeading: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', marginBottom: 4 },
  bannerSubtext: { fontSize: 13, color: '#CCFBF1', lineHeight: 19 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#1E293B', marginBottom: 12 },
  diffRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  diffBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  diffBtnActive: { backgroundColor: '#0F766E' },
  diffBtnText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  diffBtnTextActive: { color: '#FFFFFF' },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statVal: { fontSize: 17, fontWeight: '900', color: '#0F766E' },
  statLbl: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  startBtn: {
    backgroundColor: '#0F766E',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startBtnDisabled: { backgroundColor: '#94A3B8' },
  startBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  playHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  timerText: { fontSize: 14, fontWeight: '900', color: '#0F766E' },
  scoreLive: { fontSize: 13, fontWeight: '800', color: '#334155' },
  hintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  hintBtnUsed: { backgroundColor: '#F1F5F9' },
  hintBtnText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  questionBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  questionCorrect: { borderColor: '#22C55E', backgroundColor: '#F0FDF4' },
  questionWrong: { borderColor: '#EF4444', backgroundColor: '#FEF2F2' },
  questionText: { fontSize: 30, fontWeight: '900', color: '#0F172A' },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  optionBtn: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  optionBtnHidden: { opacity: 0.3, backgroundColor: '#F1F5F9' },
  optionText: { fontSize: 20, fontWeight: '800', color: '#1E293B' },
  resultIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  resultTitle: { fontSize: 20, fontWeight: '900', color: '#1E293B', textAlign: 'center' },
  resultSub: { fontSize: 13.5, color: '#64748B', textAlign: 'center', marginTop: 4, marginBottom: 16 },
  resultPtsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F0FDFA',
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  resultPtsText: { fontSize: 16, fontWeight: '900', color: '#0F766E' },
});
