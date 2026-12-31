import React, { useState, useEffect } from 'react';
import { Calculator, Save, RefreshCw, CheckCircle, AlertTriangle, Clock, Award, Shield } from 'lucide-react';
import { adminApi } from '../../api';
import { formatISTDateTime } from '../../utils/dateUtils';

export default function AdminMathQuiz() {
  const [settings, setSettings] = useState({
    enabled: true,
    daily_limit: 10,
    timer_seconds: 15,
    points_per_correct: 1,
    max_points_per_round: 20
  });
  const [stats, setStats] = useState({ rounds_today: 0, correct_today: 0, points_today: 0 });
  const [recentRounds, setRecentRounds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ text: '', kind: 'success' });

  const showToast = (text, kind = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast({ text: '', kind: 'success' }), 4500);
  };

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get('/admin/math-quiz');
      if (res.data?.success) {
        if (res.data.settings) setSettings(res.data.settings);
        if (res.data.stats) setStats(res.data.stats);
        setRecentRounds(res.data.recent_rounds || []);
      }
    } catch (err) {
      showToast('Failed to load Math Quiz settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await adminApi.put('/admin/math-quiz', settings);
      if (res.data?.success) {
        setSettings(res.data.settings);
        showToast('Math Quiz settings updated successfully!');
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save Math Quiz settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {toast.text && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '12px',
          background: toast.kind === 'error' ? '#FEF2F2' : '#ECFDF5',
          border: `1px solid ${toast.kind === 'error' ? '#FCA5A5' : '#6EE7B7'}`,
          color: toast.kind === 'error' ? '#991B1B' : '#065F46',
          fontWeight: 700,
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          {toast.kind === 'error' ? <AlertTriangle size={18} /> : <CheckCircle size={18} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Today's Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '18px 20px', border: '1px solid #E2E8F0' }}>
          <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 700 }}>Rounds Played Today</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#0F172A', marginTop: '4px' }}>{stats.rounds_today || 0}</div>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '18px 20px', border: '1px solid #E2E8F0' }}>
          <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 700 }}>Correct Answers Today</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#16A34A', marginTop: '4px' }}>{stats.correct_today || 0}</div>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '18px 20px', border: '1px solid #E2E8F0' }}>
          <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 700 }}>Points Awarded Today</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#7C3AED', marginTop: '4px' }}>{stats.points_today || 0} pts</div>
        </div>
      </div>

      {/* Settings Form */}
      <form onSubmit={handleSave} style={{ background: '#FFFFFF', borderRadius: '16px', padding: '24px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Calculator size={22} color="#7C3AED" />
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Math Quiz Engine Configuration</h2>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                Each correct answer awards 1 point (editable). When the round timer ends, an ad plays before crediting points.
              </p>
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '14px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(settings.enabled)}
              onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
            />
            <span>Activity Enabled</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              <Clock size={14} /> Round Timer (Seconds)
            </label>
            <input
              type="number"
              min={5}
              max={120}
              value={settings.timer_seconds}
              onChange={(e) => setSettings({ ...settings, timer_seconds: e.target.value })}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box' }}
            />
            <span style={{ fontSize: '11px', color: '#64748B' }}>Default: 15s (change to 20s, 30s anytime)</span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Daily Rounds Limit (Per User)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={settings.daily_limit}
              onChange={(e) => setSettings({ ...settings, daily_limit: e.target.value })}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box' }}
            />
            <span style={{ fontSize: '11px', color: '#64748B' }}>Default: 10 rounds/day</span>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              <Award size={14} /> Points Per Correct Answer
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={settings.points_per_correct}
              onChange={(e) => setSettings({ ...settings, points_per_correct: e.target.value })}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box' }}
            />
            <span style={{ fontSize: '11px', color: '#64748B' }}>Default: 1 pt/correct (wrong = 0)</span>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              <Shield size={14} /> Max Points Cap Per Round
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={settings.max_points_per_round}
              onChange={(e) => setSettings({ ...settings, max_points_per_round: e.target.value })}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box' }}
            />
            <span style={{ fontSize: '11px', color: '#64748B' }}>Server-side safety cap per round</span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: '12px 24px',
              borderRadius: '12px',
              border: 'none',
              background: saving ? '#94A3B8' : 'linear-gradient(135deg, #7C3AED, #5B21B6)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '14px',
              cursor: saving ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Save size={16} />
            {saving ? 'Saving...' : 'Save Math Quiz Settings'}
          </button>
        </div>
      </form>

      {/* Recent Rounds Table */}
      <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>Recent Math Quiz Rounds</h3>
          <button type="button" onClick={fetchConfig} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        {loading ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>Loading...</p>
        ) : recentRounds.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>No Math Quiz rounds played yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>User</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Difficulty</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Correct / Attempts</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Points</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Time (IST)</th>
                </tr>
              </thead>
              <tbody>
                {recentRounds.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 700, color: '#0F172A' }}>{r.user_name || 'User'}</div>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{r.user_email}</div>
                    </td>
                    <td style={{ padding: '10px 12px', textTransform: 'capitalize', fontWeight: 700 }}>{r.difficulty}</td>
                    <td style={{ padding: '10px 12px' }}>{r.correct_count} / {r.attempts_count} ({r.accuracy}%)</td>
                    <td style={{ padding: '10px 12px', fontWeight: 800, color: '#16A34A' }}>+{r.points_earned} pts</td>
                    <td style={{ padding: '10px 12px', color: '#64748B' }}>{formatISTDateTime(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
