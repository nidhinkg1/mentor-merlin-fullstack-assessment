import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { PromoCodeItem, PromoDiscountType } from '../../types/index.js';
import { api, ApiError } from '../../services/api.js';
import { EmptyState, ErrorMessage, LoadingSpinner } from '../common/Feedback.js';

export const PromoCampaignsSection: React.FC = () => {
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create form state
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<PromoDiscountType>('percentage');
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [minNights, setMinNights] = useState<number>(1);
  const [minSubtotal, setMinSubtotal] = useState<number>(0);
  const [maxRedemptions, setMaxRedemptions] = useState<string>('');
  const [validUntil, setValidUntil] = useState<string>('');
  const [isPublicFeatured, setIsPublicFeatured] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchPromos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; data: PromoCodeItem[] }>('/promos');
      setPromos(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load promo campaigns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPromos();
  }, [fetchPromos]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.post<{ success: boolean; message: string }>('/promos', {
        code: code.trim().toUpperCase(),
        description: description.trim(),
        discountType,
        discountValue,
        minNights,
        minSubtotal,
        maxRedemptions: maxRedemptions.trim() ? Number(maxRedemptions) : null,
        validUntil: validUntil.trim() || null,
        isPublicFeatured,
      });
      showToast(res.message);
      setCode('');
      setDescription('');
      setMaxRedemptions('');
      setValidUntil('');
      await fetchPromos();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create promo campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (promo: PromoCodeItem) => {
    try {
      const res = await api.patch<{ success: boolean; message: string }>(`/promos/${promo._id}`, {
        isActive: !promo.isActive,
      });
      showToast(res.message);
      await fetchPromos();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update campaign status');
    }
  };

  const handleToggleFeatured = async (promo: PromoCodeItem) => {
    try {
      const res = await api.patch<{ success: boolean; message: string }>(`/promos/${promo._id}`, {
        isPublicFeatured: !promo.isPublicFeatured,
      });
      showToast(res.message);
      await fetchPromos();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to toggle visibility');
    }
  };

  const handleDeletePromo = async (promo: PromoCodeItem) => {
    try {
      const res = await api.delete<{ success: boolean; message: string }>(`/promos/${promo._id}`);
      showToast(res.message);
      await fetchPromos();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete campaign');
    }
  };

  const activeCount = promos.filter((p) => p.isActive).length;
  const totalRedemptions = promos.reduce((acc, p) => acc + p.usedCount, 0);
  const vipPrivateCount = promos.filter((p) => p.isActive && !p.isPublicFeatured).length;

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#292D2B', margin: 0, letterSpacing: '-0.02em' }}>
          Promo Codes & VIP Discount Campaigns
        </h2>
        <p style={{ color: '#737873', fontSize: '0.875rem', margin: '4px 0 0' }}>
          Launch public seasonal promotions or private VIP invite codes with server-enforced limits.
        </p>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          marginBottom: '20px',
        }}
      >
        {[
          { label: 'Total Campaigns', value: promos.length, accent: '#292D2B' },
          { label: 'Active Campaigns', value: activeCount, accent: '#294C3A' },
          { label: 'Total Redemptions', value: totalRedemptions, accent: '#B18A52' },
          { label: 'Private VIP Codes', value: vipPrivateCount, accent: '#1d4ed8' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #E7E6E0',
              borderRadius: '8px',
              padding: '14px 16px',
            }}
          >
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#737873', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {kpi.label}
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: kpi.accent, marginTop: '4px' }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
            padding: '11px 16px',
            borderRadius: '6px',
            marginBottom: '16px',
            fontWeight: 600,
            fontSize: '0.875rem',
          }}
        >
          ✓ {feedback}
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={fetchPromos} />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: '20px' }}>
        {/* Left: Existing Campaigns */}
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
            Managed Campaigns & Redemptions
          </h3>

          {loading ? (
            <LoadingSpinner message="Loading promotional campaigns..." />
          ) : promos.length === 0 ? (
            <EmptyState
              title="No campaigns created yet"
              description="Create your first seasonal offer or private VIP code using the form."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {promos.map((p) => (
                <motion.div
                  key={p._id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{
                    border: '1px solid #E7E6E0',
                    borderRadius: '8px',
                    padding: '14px',
                    opacity: p.isActive ? 1 : 0.65,
                    backgroundColor: p.isActive ? '#FFFFFF' : '#F8F7F3',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '0.95rem',
                            color: '#294C3A',
                            backgroundColor: '#f0f4f1',
                            padding: '3px 9px',
                            borderRadius: '5px',
                            border: '1px solid #d0ded5',
                          }}
                        >
                          {p.code}
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            backgroundColor: '#faf5ed',
                            color: '#B18A52',
                            border: '1px solid #ebdcc5',
                          }}
                        >
                          {p.discountType === 'percentage' ? `${p.discountValue}% OFF` : `$${p.discountValue} OFF`}
                        </span>
                        <span
                          style={{
                            fontSize: '0.6875rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: p.isPublicFeatured ? '#ecfdf5' : '#eff6ff',
                            color: p.isPublicFeatured ? '#166534' : '#1d4ed8',
                          }}
                        >
                          {p.isPublicFeatured ? 'Public Seasonal' : 'Private VIP'}
                        </span>
                      </div>

                      {p.description && (
                        <div style={{ fontSize: '0.8125rem', color: '#4B5563', marginTop: '6px' }}>
                          {p.description}
                        </div>
                      )}

                      <div style={{ fontSize: '0.75rem', color: '#737873', marginTop: '6px' }}>
                        Used: <strong style={{ color: '#292D2B' }}>{p.usedCount}</strong>
                        {p.maxRedemptions ? ` / ${p.maxRedemptions}` : ' (Unlimited)'}
                        {' · '}Min {p.minNights} night(s)
                        {p.minSubtotal > 0 ? ` · Min $${p.minSubtotal}` : ''}
                        {p.validUntil ? ` · Ends ${new Date(p.validUntil).toLocaleDateString()}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(p)}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '5px',
                          border: '1px solid #E7E6E0',
                          backgroundColor: '#FFFFFF',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: '#292D2B',
                          cursor: 'pointer',
                        }}
                      >
                        {p.isPublicFeatured ? 'Make VIP Private' : 'Feature Publicly'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(p)}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '5px',
                          border: '1px solid #E7E6E0',
                          backgroundColor: p.isActive ? '#fefce8' : '#ecfdf5',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: p.isActive ? '#854d0e' : '#166534',
                          cursor: 'pointer',
                        }}
                      >
                        {p.isActive ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePromo(p)}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '5px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#991b1b',
                          cursor: 'pointer',
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Create Promo Form */}
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E7E6E0', padding: '20px', alignSelf: 'start' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '1.0625rem', fontWeight: 800, color: '#292D2B' }}>
            Create Promo or VIP Code
          </h3>
          <form onSubmit={handleCreatePromo} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '4px' }}>
                PROMO CODE *
              </label>
              <input
                type="text"
                required
                maxLength={24}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. WINTER20 or VIPGOLD"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', fontFamily: 'monospace', fontWeight: 700, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#737873', marginBottom: '4px' }}>
                OFFER DESCRIPTION
              </label>
              <input
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Winter Gala 20% VIP Discount"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                DISCOUNT TYPE
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as PromoDiscountType)}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', fontSize: '0.875rem' }}
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Dollar ($)</option>
                </select>
              </label>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                VALUE ({discountType === 'percentage' ? '1-80%' : '$ USD'})
                <input
                  type="number"
                  required
                  min={1}
                  max={discountType === 'percentage' ? 80 : 5000}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                />
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                MIN NIGHTS
                <input
                  type="number"
                  min={1}
                  value={minNights}
                  onChange={(e) => setMinNights(Math.max(1, Number(e.target.value) || 1))}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                />
              </label>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                MIN SUBTOTAL ($)
                <input
                  type="number"
                  min={0}
                  value={minSubtotal}
                  onChange={(e) => setMinSubtotal(Math.max(0, Number(e.target.value) || 0))}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                />
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                MAX REDEMPTIONS (Optional)
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={maxRedemptions}
                  onChange={(e) => setMaxRedemptions(e.target.value)}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                />
              </label>
              <label style={{ fontSize: '0.72rem', fontWeight: 700, color: '#737873' }}>
                VALID UNTIL (Optional)
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  style={{ width: '100%', marginTop: '4px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #E7E6E0', boxSizing: 'border-box' }}
                />
              </label>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', color: '#292D2B', cursor: 'pointer', marginTop: '2px' }}>
              <input
                type="checkbox"
                checked={isPublicFeatured}
                onChange={(e) => setIsPublicFeatured(e.target.checked)}
              />
              <span>Feature publicly on Room Discovery offers banner (uncheck for Private VIP)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              style={{
                marginTop: '4px',
                padding: '10px 16px',
                backgroundColor: submitting ? '#737873' : '#294C3A',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? 'Creating Campaign...' : '+ Launch Promo Campaign'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
