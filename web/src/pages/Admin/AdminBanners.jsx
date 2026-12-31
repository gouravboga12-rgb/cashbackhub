import React, { useState, useEffect } from 'react';
import { Image as ImageIcon, Plus, Trash2, Save, CheckCircle, AlertTriangle, Megaphone, ExternalLink, RefreshCw } from 'lucide-react';
import { adminApi } from '../../api';
import { formatISTDateTime } from '../../utils/dateUtils';

export default function AdminBanners() {
  const [banners, setBanners] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [config, setConfig] = useState({
    enabled: true,
    advertise_seconds: 60,
    banners_per_cycle: 8,
    rotation_seconds: 15
  });
  const [title, setTitle] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ text: '', kind: 'success' });

  const showToast = (text, kind = 'success') => {
    setToast({ text, kind });
    setTimeout(() => setToast({ text: '', kind: 'success' }), 4500);
  };

  const fetchAll = async () => {
    try {
      const [bRes, iRes] = await Promise.all([
        adminApi.get('/admin/banners'),
        adminApi.get('/admin/inquiries')
      ]);
      if (bRes.data?.success) {
        setBanners(bRes.data.banners || []);
        if (bRes.data.config) setConfig(bRes.data.config);
      }
      if (iRes.data?.success) {
        setInquiries(iRes.data.inquiries || []);
      }
    } catch (err) {
      showToast('Failed to load banners & inquiries', 'error');
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await adminApi.put('/admin/banners-config', config);
      if (res.data?.success) {
        setConfig(res.data.config);
        showToast('Banner rotation settings updated!');
      }
    } catch (err) {
      showToast('Failed to save rotation settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBanner = async (e) => {
    e.preventDefault();
    if (!title.trim() || (!imageFile && !imageUrl.trim())) {
      showToast('Provide a banner title and either an image file or image URL.', 'error');
      return;
    }
    try {
      setSaving(true);
      const form = new FormData();
      form.append('title', title.trim());
      form.append('target_url', targetUrl.trim());
      if (imageFile) form.append('image', imageFile);
      else form.append('image_url', imageUrl.trim());

      const res = await adminApi.post('/admin/banners', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success) {
        showToast('Custom banner published!');
        setTitle('');
        setTargetUrl('');
        setImageUrl('');
        setImageFile(null);
        fetchAll();
      }
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to upload banner', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleBanner = async (b) => {
    try {
      await adminApi.put(`/admin/banners/${b.id}`, { is_active: !b.is_active });
      fetchAll();
    } catch {}
  };

  const deleteBanner = async (id) => {
    if (!window.confirm('Delete this custom banner?')) return;
    try {
      await adminApi.delete(`/admin/banners/${id}`);
      fetchAll();
    } catch {}
  };

  const updateInquiryStatus = async (id, status) => {
    try {
      await adminApi.put(`/admin/inquiries/${id}`, { status });
      fetchAll();
    } catch {}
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

      {/* Rotation Config */}
      <form onSubmit={handleSaveConfig} style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Megaphone size={20} color="#7C3AED" />
            <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#0F172A' }}>Home Banner Slot &amp; Rotation Timing</h2>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '14px', cursor: 'pointer' }}>
            <input type="checkbox" checked={Boolean(config.enabled)} onChange={(e) => setConfig({ ...config, enabled: e.target.checked })} />
            <span>Slot Enabled</span>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Advertise-With-Us Form Duration (Sec)</label>
            <input type="number" min={10} max={300} value={config.advertise_seconds} onChange={(e) => setConfig({ ...config, advertise_seconds: e.target.value })} style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: 700, boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Banners Shown Per Cycle</label>
            <input type="number" min={1} max={20} value={config.banners_per_cycle} onChange={(e) => setConfig({ ...config, banners_per_cycle: e.target.value })} style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: 700, boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>Seconds Per Banner</label>
            <input type="number" min={5} max={120} value={config.rotation_seconds} onChange={(e) => setConfig({ ...config, rotation_seconds: e.target.value })} style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontWeight: 700, boxSizing: 'border-box' }} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" disabled={saving} style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#5B21B6', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Save size={15} /> Save Rotation Config
          </button>
        </div>
      </form>

      {/* Add Custom Banner */}
      <form onSubmit={handleCreateBanner} style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ImageIcon size={20} color="#4F46E5" />
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>Add Custom / External Banner</h3>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <input type="text" placeholder="Banner Title (e.g., Brand Promo)" value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
          <input type="url" placeholder="Target Click URL (https://...)" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
          <input type="url" placeholder="Or Paste Image URL (optional if uploading)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1' }} />
          <input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] || null)} style={{ padding: '8px' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" disabled={saving} style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: '#16A34A', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={16} /> Publish Banner
          </button>
        </div>
      </form>

      {/* Active Custom Banners List */}
      <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 800 }}>Custom Banners ({banners.length})</h3>
        {banners.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>No custom banners added yet.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            {banners.map((b) => (
              <div key={b.id} style={{ border: '1px solid #E2E8F0', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <img src={b.image_url} alt={b.title} style={{ width: '100%', height: '90px', objectFit: 'cover', borderRadius: '8px', background: '#F1F5F9' }} />
                <div style={{ fontWeight: 800, fontSize: '14px' }}>{b.title}</div>
                <div style={{ fontSize: '11px', color: '#64748B' }}>Views: {b.impressions || 0} • Clicks: {b.clicks || 0}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                  <button type="button" onClick={() => toggleBanner(b)} style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', background: b.is_active ? '#DCFCE7' : '#F1F5F9', color: b.is_active ? '#166534' : '#475569', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}>
                    {b.is_active ? 'Active' : 'Paused'}
                  </button>
                  <button type="button" onClick={() => deleteBanner(b.id)} style={{ padding: '5px 8px', borderRadius: '6px', border: 'none', background: '#FEE2E2', color: '#991B1B', cursor: 'pointer' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Advertiser Inquiries Table */}
      <div style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Advertiser Inquiries ({inquiries.length})</h3>
          <button type="button" onClick={fetchAll} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        {inquiries.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '13px' }}>No advertiser inquiries submitted yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>Name &amp; Brand</th>
                  <th style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>Contact</th>
                  <th style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>Budget / Message</th>
                  <th style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>Status</th>
                  <th style={{ padding: '10px', borderBottom: '1px solid #E2E8F0' }}>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.map((inq) => (
                  <tr key={inq.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px' }}>
                      <div style={{ fontWeight: 700 }}>{inq.name}</div>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{inq.business_name || '-'}</div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <div>{inq.phone}</div>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{inq.email || '-'}</div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <div style={{ fontWeight: 700, color: '#4F46E5' }}>{inq.budget || '-'}</div>
                      <div style={{ fontSize: '12px', color: '#334155' }}>{inq.message || '-'}</div>
                    </td>
                    <td style={{ padding: '10px' }}>
                      <select value={inq.status || 'New'} onChange={(e) => updateInquiryStatus(inq.id, e.target.value)} style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #CBD5E1', fontWeight: 700, fontSize: '12px' }}>
                        <option value="New">New</option>
                        <option value="Contacted">Contacted</option>
                        <option value="Approved">Approved</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </td>
                    <td style={{ padding: '10px', color: '#64748B' }}>{formatISTDateTime(inq.created_at)}</td>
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
