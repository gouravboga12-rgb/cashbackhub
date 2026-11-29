import React, { useState, useEffect } from 'react';
import {
  Users,
  UserCheck,
  Search,
  RefreshCw,
  Award,
  Coins,
  X,
  Phone,
  Mail,
  Calendar
} from 'lucide-react';
import { adminApi } from '../../api';
import { formatISTDateTime } from '../../utils/dateUtils';

export default function AdminReferrals() {
  const [referrers, setReferrers] = useState([]);
  const [summary, setSummary] = useState({
    total_users: 0,
    active_referrers: 0,
    total_referrals: 0,
    total_referral_points: 0
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithReferrals, setOnlyWithReferrals] = useState(false);

  // Pop-up modal state for viewing referred members of a particular user
  const [modalState, setModalState] = useState({
    open: false,
    loading: false,
    referrer: null,
    members: []
  });

  useEffect(() => {
    fetchReferrals();
  }, []);

  const fetchReferrals = async () => {
    try {
      setLoading(true);
      const res = await adminApi.get('/admin/referrals');
      if (res.data?.success) {
        setReferrers(res.data.referrers || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      console.warn('Failed to fetch referrals:', err);
    } finally {
      setLoading(false);
    }
  };

  const openReferredMembersModal = async (user) => {
    setModalState({
      open: true,
      loading: true,
      referrer: user,
      members: []
    });
    try {
      const res = await adminApi.get(`/admin/referrals/${user.id}/members`);
      if (res.data?.success) {
        setModalState({
          open: true,
          loading: false,
          referrer: res.data.referrer || user,
          members: res.data.members || []
        });
      } else {
        setModalState(prev => ({ ...prev, loading: false }));
      }
    } catch (err) {
      console.warn('Failed to load referred members:', err);
      setModalState(prev => ({ ...prev, loading: false }));
    }
  };

  const filtered = referrers.filter(u => {
    if (onlyWithReferrals && u.referral_count <= 0) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.mobile && u.mobile.toLowerCase().includes(q)) ||
      (u.referral_code && u.referral_code.toLowerCase().includes(q))
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
            User Referrals Overview
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: '#64748B' }}>
            Track every user&apos;s referral count and click the person icon to inspect all members they referred.
          </p>
        </div>
        <button
          onClick={fetchReferrals}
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
          <span>Refresh List</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#EEF2FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={22} color="#4F46E5" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Total Users</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>{summary.total_users.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserCheck size={22} color="#059669" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Active Referrers</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#059669' }}>{summary.active_referrers.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#F5F3FF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Award size={22} color="#7C3AED" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Total Referrals Done</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#7C3AED' }}>{summary.total_referrals.toLocaleString()}</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '14px', padding: '18px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#FFFBEB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Coins size={22} color="#D97706" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Referral Points Awarded</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#D97706' }}>{summary.total_referral_points.toLocaleString()} pts</div>
          </div>
        </div>
      </div>

      {/* Filter & Table Card */}
      <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '22px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '250px', maxWidth: '420px' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '11px' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user name, email, phone, or referral code..."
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

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => setOnlyWithReferrals(false)}
              style={{
                padding: '8px 14px',
                borderRadius: '9px',
                border: 'none',
                background: !onlyWithReferrals ? '#7C3AED' : '#F1F5F9',
                color: !onlyWithReferrals ? '#FFFFFF' : '#475569',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              All Users ({referrers.length})
            </button>
            <button
              onClick={() => setOnlyWithReferrals(true)}
              style={{
                padding: '8px 14px',
                borderRadius: '9px',
                border: 'none',
                background: onlyWithReferrals ? '#7C3AED' : '#F1F5F9',
                color: onlyWithReferrals ? '#FFFFFF' : '#475569',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              Active Referrers ({summary.active_referrers})
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B' }}>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>User Profile</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Phone</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Referral Code</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Wallet Balance</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Referrals Count</th>
                <th style={{ padding: '12px 14px', fontWeight: 700 }}>Referral Bonus</th>
                <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right' }}>Referred Users</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>Loading referrals from PostgreSQL...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#94A3B8' }}>No matching users found.</td></tr>
              ) : (
                filtered.map(user => (
                  <tr key={user.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#0F172A' }}>{user.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{user.email}</div>
                    </td>
                    <td style={{ padding: '12px 14px', color: '#475569', fontWeight: 600 }}>
                      {user.mobile || '—'}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ background: '#F5F3FF', color: '#6D28D9', padding: '4px 10px', borderRadius: '8px', fontFamily: 'monospace', fontWeight: 800, fontSize: '0.78rem' }}>
                        {user.referral_code}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#059669' }}>{user.available_points.toLocaleString()} pts</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>₹{user.rupee_value}</div>
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        background: user.referral_count > 0 ? '#ECFDF5' : '#F1F5F9',
                        color: user.referral_count > 0 ? '#059669' : '#64748B'
                      }}>
                        <Users size={13} />
                        {user.referral_count}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 700, color: '#D97706' }}>
                      +{user.referral_points_earned.toLocaleString()} pts
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <button
                        onClick={() => openReferredMembersModal(user)}
                        title={`View all ${user.referral_count} users referred by ${user.name}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: user.referral_count > 0 ? '#EEF2FF' : '#F8FAFC',
                          border: user.referral_count > 0 ? '1px solid #C7D2FE' : '1px solid #E2E8F0',
                          color: user.referral_count > 0 ? '#4338CA' : '#64748B',
                          padding: '7px 12px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          cursor: 'pointer'
                        }}
                      >
                        <UserCheck size={15} />
                        <span>View ({user.referral_count})</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pop-up Modal: Referred Members of Selected User */}
      {modalState.open && (
        <div
          onClick={() => setModalState({ open: false, loading: false, referrer: null, members: [] })}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 1300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '18px',
              width: '100%',
              maxWidth: '760px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 50px rgba(0,0,0,0.25)'
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F8FAFC' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0F172A' }}>
                  Referred Users — {modalState.referrer?.name}
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '3px' }}>
                  {modalState.referrer?.email} • Code: <strong style={{ color: '#6D28D9' }}>{modalState.referrer?.referral_code}</strong> • Total Referred: <strong style={{ color: '#059669' }}>{modalState.members.length}</strong>
                </div>
              </div>
              <button
                onClick={() => setModalState({ open: false, loading: false, referrer: null, members: [] })}
                style={{ background: '#E2E8F0', border: 'none', borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#334155' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1 }}>
              {modalState.loading ? (
                <div style={{ padding: '36px', textAlign: 'center', color: '#64748B' }}>Loading referred users...</div>
              ) : modalState.members.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', color: '#94A3B8' }}>
                  This user has not referred anyone yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {modalState.members.map((m, i) => (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        background: '#F8FAFC'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '0.9rem' }}>
                          {i + 1}. {m.name}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '4px', fontSize: '0.76rem', color: '#64748B' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Mail size={12} /> {m.email}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Phone size={12} /> {m.mobile || 'N/A'}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Calendar size={12} /> {formatISTDateTime(m.created_at, true)}</span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, color: '#059669', fontSize: '0.86rem' }}>
                          {m.available_points.toLocaleString()} pts (₹{m.rupee_value})
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                          Earned: {m.total_earned} pts • Redeemed: {m.total_redeemed} pts
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
