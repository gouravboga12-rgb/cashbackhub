import React, { useState, useEffect } from 'react';
import {
  Bell,
  Send,
  Users,
  Smartphone,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Info,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { adminApi } from '../../api';
import { formatISTDateTime } from '../../utils/dateUtils';

const QUICK_TEMPLATES = [
  {
    label: 'App Update',
    type: 'info',
    title: 'New Perkfy Update Available 🚀',
    message: 'Please update Perkfy from Google Play Store to enjoy the latest fixes, smoother ad rewards, and new features!'
  },
  {
    label: 'Ads Live / Resumed',
    type: 'success',
    title: 'Video Ads & Rewards Are Live! 🎉',
    message: 'Video ads are working smoothly again. Open Spin, Dice, Mystery Box, or Daily Check-In to earn your Perkfy points!'
  },
  {
    label: 'Maintenance Notice',
    type: 'warning',
    title: 'Scheduled Maintenance Notice 🛠️',
    message: 'Our app is undergoing brief technical maintenance. Please wait a few hours and avoid repeating failed actions — your points are safe!'
  }
];

export default function AdminNotifications() {
  const [stats, setStats] = useState({ active_users: 0, push_enabled_users: 0 });
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [target, setTarget] = useState('all'); // 'all' | 'specific'
  const [recipientsInput, setRecipientsInput] = useState('');
  const [type, setType] = useState('info'); // 'info' | 'success' | 'warning' | 'alert'
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sendInApp, setSendInApp] = useState(true);
  const [sendPush, setSendPush] = useState(true);
  const [sendPopup, setSendPopup] = useState(false);
  const [activePopup, setActivePopup] = useState({ enabled: false, title: '', message: '' });

  const [toast, setToast] = useState({ text: '', kind: 'success' });

  const showToast = (text, kind = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast({ text: '', kind: 'success' }), 5000);
  };

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get('/admin/notifications');
      if (res.data?.success) {
        setStats(res.data.stats || { active_users: 0, push_enabled_users: 0 });
        setHistory(res.data.history || []);
        if (res.data.popup_alert) setActivePopup(res.data.popup_alert);
      }
    } catch (err) {
      showToast('Failed to load notification history', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      showToast('Please enter both a title and a message.', 'error');
      return;
    }
    if (!sendInApp && !sendPush && !sendPopup) {
      showToast('Select at least one channel (In-App, Push, or Pop-up).', 'error');
      return;
    }
    if (target === 'specific' && !recipientsInput.trim()) {
      showToast('Please enter at least one email or user ID.', 'error');
      return;
    }
    if (target === 'all') {
      const ok = window.confirm(
        `Send "${title.trim()}" to ALL ${stats.active_users.toLocaleString()} active users?`
      );
      if (!ok) return;
    }

    try {
      setSending(true);
      const res = await adminApi.post('/admin/notifications/send', {
        title: title.trim(),
        message: message.trim(),
        type,
        target,
        recipients_input: recipientsInput,
        send_in_app: sendInApp,
        send_push: sendPush,
        send_popup: sendPopup
      });
      if (res.data?.success) {
        showToast(res.data.message || 'Notification sent!', 'success');
        setTitle('');
        setMessage('');
        if (target === 'specific') setRecipientsInput('');
        fetchHistory();
      } else {
        showToast(res.data?.message || 'Failed to send notification', 'error');
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to send notification', 'error');
    } finally {
      setSending(false);
    }
  };

  const applyTemplate = (tpl) => {
    setType(tpl.type);
    setTitle(tpl.title);
    setMessage(tpl.message);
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
          fontWeight: 600,
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          {toast.kind === 'error' ? <AlertTriangle size={18} /> : <CheckCircle size={18} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Audience Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '18px 20px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#EEF2FF', color: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>Active Users (In-App)</div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>{(stats.active_users || 0).toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '18px 20px', border: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#F0FDF4', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Smartphone size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>Push-Enabled Users</div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: '#0F172A' }}>{(stats.push_enabled_users || 0).toLocaleString()}</div>
          </div>
        </div>
      </div>

      {/* Compose Notification Card */}
      <form onSubmit={handleSend} style={{ background: '#FFFFFF', borderRadius: '16px', padding: '24px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Bell size={20} color="#7C3AED" />
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>Send Notification (In-App &amp; Push Pop-up)</h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => applyTemplate(tpl)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #DDD6FE',
                  background: '#F5F3FF',
                  color: '#5B21B6',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Sparkles size={13} />
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Audience & Delivery Channels */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Target Audience</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setTarget('all')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: target === 'all' ? '2px solid #7C3AED' : '1px solid #CBD5E1',
                  background: target === 'all' ? '#F5F3FF' : '#FFFFFF',
                  color: target === 'all' ? '#5B21B6' : '#334155',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                All Active Users
              </button>
              <button
                type="button"
                onClick={() => setTarget('specific')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: target === 'specific' ? '2px solid #7C3AED' : '1px solid #CBD5E1',
                  background: target === 'specific' ? '#F5F3FF' : '#FFFFFF',
                  color: target === 'specific' ? '#5B21B6' : '#334155',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Specific Users
              </button>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Notification Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', fontWeight: 600, color: '#0F172A' }}
            >
              <option value="info">Info (Announcement / Update)</option>
              <option value="success">Success (Good News / Rewards)</option>
              <option value="warning">Warning (Maintenance / Policy)</option>
              <option value="alert">Alert (Urgent Notice)</option>
            </select>
          </div>
        </div>

        {target === 'specific' && (
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
              User Emails or User IDs (comma or newline separated)
            </label>
            <textarea
              rows={2}
              value={recipientsInput}
              onChange={(e) => setRecipientsInput(e.target.value)}
              placeholder="user1@gmail.com, user2@gmail.com"
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
            />
          </div>
        )}

        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#1E293B', cursor: 'pointer' }}>
            <input type="checkbox" checked={sendInApp} onChange={(e) => setSendInApp(e.target.checked)} />
            <span>Send In-App Notification (Bell Icon)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#1E293B', cursor: 'pointer' }}>
            <input type="checkbox" checked={sendPush} onChange={(e) => setSendPush(e.target.checked)} />
            <span>Send Mobile Push Pop-up (Expo Push)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: '#7C3AED', cursor: 'pointer' }}>
            <input type="checkbox" checked={sendPopup} onChange={(e) => setSendPopup(e.target.checked)} />
            <span>Show as Home Pop-up Modal on App Open</span>
          </label>
        </div>

        {activePopup?.enabled && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '12px 14px', borderRadius: '10px', background: '#FEF3C7', border: '1px solid #F59E0B' }}>
            <div style={{ fontSize: '13px', color: '#92400E' }}>
              <strong>Active App Pop-up:</strong> {activePopup.title}
            </div>
            <button
              type="button"
              onClick={async () => {
                await adminApi.post('/admin/notifications/clear-popup');
                setActivePopup({ enabled: false, title: '', message: '' });
                showToast('Active Home Pop-up disabled.');
              }}
              style={{ padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#D97706', color: '#FFFFFF', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
            >
              Disable Active Pop-up
            </button>
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., New App Update Available!"
            maxLength={120}
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', fontWeight: 600, boxSizing: 'border-box' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Message</label>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write the full message users will see in their notification bell and phone lock screen..."
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '14px', boxSizing: 'border-box' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={sending}
            style={{
              padding: '12px 24px',
              borderRadius: '12px',
              border: 'none',
              background: sending ? '#94A3B8' : 'linear-gradient(135deg, #7C3AED, #5B21B6)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '14px',
              cursor: sending ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <Send size={16} />
            {sending ? 'Sending...' : target === 'all' ? 'Broadcast to All Users' : 'Send to Selected Users'}
          </button>
        </div>
      </form>

      {/* Sent History Table */}
      <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Info size={18} color="#4F46E5" />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>Recent Sent Notifications</h3>
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {loading ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>Loading history...</p>
        ) : history.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>No notifications sent yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Title</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Message</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Type</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Recipients</th>
                  <th style={{ padding: '10px 12px', borderBottom: '1px solid #E2E8F0' }}>Sent At (IST)</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F172A' }}>{item.title}</td>
                    <td style={{ padding: '10px 12px', color: '#334155', maxWidth: '380px' }}>{item.message}</td>
                    <td style={{ padding: '10px 12px', textTransform: 'uppercase', fontSize: '11px', fontWeight: 700 }}>{item.type}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#4F46E5' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <UserCheck size={14} /> {(item.recipient_count || 0).toLocaleString()}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', color: '#64748B', whiteSpace: 'nowrap' }}>{formatISTDateTime(item.sent_at)}</td>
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
