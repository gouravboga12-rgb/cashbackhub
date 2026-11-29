import React, { useState, useEffect } from 'react';
import {
  Users,
  Gift,
  Search,
  RefreshCw,
  Clock,
  CheckCircle2,
  UserPlus
} from 'lucide-react';
import { adminApi } from '../../api';
import { formatISTDateTime } from '../../utils/dateUtils';

export default function AdminReferralRedemptions() {
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    total_referred_users: 0,
    users_with_redemptions: 0,
    total_pending_redemptions: 0,
    total_redeemed_rupees: 0
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'redeemed', 'pending', 'none'

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get('/admin/referrals/redemptions');
      if (res.data?.success) {
        setRecords(res.data.records || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      console.warn('Failed to load referred members redemptions:', err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = records.filter(r => {
    if (statusFilter === 'redeemed' && r.withdrawal_count === 0) return false;
    if (statusFilter === 'pending' && r.pending_count === 0) return false;
    if (statusFilter === 'none' && r.withdrawal_count > 0) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (r.name && r.name.toLowerCase().includes(q)) ||
      (r.email && r.email.toLowerCase().includes(q)) ||
      (r.mobile && r.mobile.toLowerCase().includes(q)) ||
      (r.referrer_name && r.referrer_name.toLowerCase().includes(q)) ||
      (r.referrer_email && r.referrer_email.toLowerCase().includes(q)) ||
      (r.referrer_code && r.referrer_code.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
            Referred Members &amp; Redemptions
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: '#64748B' }}>
            Complete details of every referred user, who invited them, their wallet earnings, and redemption status.
          </p>
        </div>
        <button
          onClick={fetchData}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            padding: '9px 16px',
            borderRadius: '10px',
            fontWeight: 700,
            fontSize: '0.82rem',
            color: '#0F172A',
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={15} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserPlus size={22} color="#4F46E5" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Total Referred Members</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>{summary.total_referred_users.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle2 size={22} color="#059669" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Members With Redemptions</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#059669' }}>{summary.users_with_redemptions.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#FFFBEB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Clock size={22} color="#D97706" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Pending Redemptions</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#D97706' }}>{summary.total_pending_redemptions.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#F5F3FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Gift size={22} color="#7C3AED" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Total Redeemed Value</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#7C3AED' }}>₹{summary.total_redeemed_rupees.toLocaleString()}</div>
          </div>
        </div>
      </div>

      {/* Filter & Table Card */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '22px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '250px', maxWidth: '440px' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '11px' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search referred user, email, phone, or referrer name/code..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '9px 12px 9px 36px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                background: '#F8FAFC',
                fontSize: '0.84rem',
                color: '#0F172A',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { key: 'all', label: `All Referred (${records.length})` },
              { key: 'redeemed', label: `Has Redemptions (${summary.users_with_redemptions})` },
              { key: 'pending', label: `Pending (${summary.total_pending_redemptions})` },
              { key: 'none', label: 'No Redemptions' }
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key)}
                style={{
                  padding: '8px 13px',
                  borderRadius: '9px',
                  border: 'none',
                  background: statusFilter === tab.key ? '#7C3AED' : '#F1F5F9',
                  color: statusFilter === tab.key ? '#FFFFFF' : '#475569',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B' }}>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Referred Member</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Phone</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Referred By (Sponsor)</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Wallet Balance</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Redemptions</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Joined Date (IST)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>Loading referred members from PostgreSQL...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#94A3B8' }}>No referred members match this filter.</td></tr>
              ) : (
                filtered.map(r => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#0F172A' }}>{r.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{r.email}</div>
                    </td>
                    <td style={{ padding: '12px 14px', color: '#475569', fontWeight: 600 }}>
                      {r.mobile || '—'}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#4338CA' }}>{r.referrer_name}</div>
                      <div style={{ fontSize: '0.73rem', color: '#64748B' }}>
                        {r.referrer_email} • <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#6D28D9' }}>{r.referrer_code}</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#059669' }}>{r.available_points.toLocaleString()} pts (₹{r.rupee_value})</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Earned: {r.total_earned.toLocaleString()} pts</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      {r.withdrawal_count > 0 ? (
                        <div>
                          <span style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: '10px',
                            fontSize: '0.73rem',
                            fontWeight: 800,
                            background: r.pending_count > 0 ? '#FFFBEB' : '#ECFDF5',
                            color: r.pending_count > 0 ? '#D97706' : '#059669'
                          }}>
                            {r.withdrawal_count} Req • ₹{r.total_withdrawn_rupees} ({r.latest_withdrawal_status})
                          </span>
                          {r.latest_voucher_name && (
                            <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '3px' }}>{r.latest_voucher_name}</div>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: '#94A3B8', fontWeight: 600 }}>No Redemptions</span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', color: '#64748B', fontSize: '0.76rem' }}>
                      {formatISTDateTime(r.created_at, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
