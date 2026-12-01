import React from 'react';
import { MdBarChart, MdPieChart } from 'react-icons/md';

const NgoAnalytics = ({ requests = [], donations = [] }) => {
  const pendingCount = donations.filter((d) => (d.status || '').toUpperCase() === 'PENDING').length;
  const acceptedCount = donations.filter((d) => (d.status || '').toUpperCase() === 'ACCEPTED').length;
  const dispatchedCount = donations.filter((d) => (d.status || '').toUpperCase() === 'DISPATCHED').length;
  const deliveredCount = donations.filter((d) => (d.status || '').toUpperCase() === 'DELIVERED').length;
  const rejectedCount = donations.filter((d) => (d.status || '').toUpperCase() === 'REJECTED').length;
  const closedOtherCount = donations.filter((d) => ['CANCELLED', 'EXPIRED'].includes((d.status || '').toUpperCase())).length;

  const maxBucket = Math.max(1, pendingCount, acceptedCount, dispatchedCount, deliveredCount);

  const pipelineStages = [
    { label: 'Pending', count: pendingCount, color: '#d97706' },
    { label: 'Accepted', count: acceptedCount, color: '#0284c7' },
    { label: 'Dispatched', count: dispatchedCount, color: '#7c3aed' },
    { label: 'Delivered', count: deliveredCount, color: '#16a34a' },
  ];

  const totalUnitsNeeded = requests.reduce((sum, r) => sum + (Number(r.quantityNeeded) || 0), 0);
  const totalUnitsReceived = requests.reduce((sum, r) => sum + (Number(r.quantityReceived) || 0), 0);
  const totalUnitsCommitted = requests.reduce((sum, r) => sum + (Number(r.quantityCommitted) || 0), 0);
  const totalUnitsOpen = Math.max(0, totalUnitsNeeded - totalUnitsReceived - totalUnitsCommitted);

  const safeDenom = totalUnitsNeeded > 0 ? totalUnitsNeeded : 1;
  const deliveredPct = totalUnitsNeeded > 0 ? Math.min(100, Math.round((totalUnitsReceived / safeDenom) * 100)) : 0;
  const committedPct = totalUnitsNeeded > 0 ? Math.min(100, Math.round((totalUnitsCommitted / safeDenom) * 100)) : 0;
  const openPct = totalUnitsNeeded > 0 ? Math.min(100, Math.round((totalUnitsOpen / safeDenom) * 100)) : 0;

  const criticalReqCount = requests.filter((r) => (r.urgency || '').toUpperCase() === 'CRITICAL' && (r.status || '').toUpperCase() !== 'COMPLETED').length;
  const highReqCount = requests.filter((r) => (r.urgency || '').toUpperCase() === 'HIGH' && (r.status || '').toUpperCase() !== 'COMPLETED').length;
  const standardReqCount = requests.filter((r) => (r.urgency || '').toUpperCase() === 'STANDARD' && (r.status || '').toUpperCase() !== 'COMPLETED').length;

  const unitRows = [
    { label: 'Verified Delivered', count: totalUnitsReceived, pct: deliveredPct, color: '#16a34a' },
    { label: 'Accepted / In Transit', count: totalUnitsCommitted, pct: committedPct, color: '#0284c7' },
    { label: 'Still Open for Donors', count: totalUnitsOpen, pct: openPct, color: '#ea580c' },
  ];

  return (
    <div className="grid-2" style={{ marginBottom: '2rem' }}>
      {/* Card 1: Donation Logistics Funnel */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdBarChart style={{ fontSize: '1.4rem', color: '#0284c7', flexShrink: 0 }} />
            <h3 style={{ fontSize: '1.02rem', fontWeight: 800, margin: 0 }}>Inbound Supply Pipeline</h3>
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            Total Pledges: {donations.length}
          </span>
        </div>

        <div
          className="analytics-bars-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            alignItems: 'flex-end',
            gap: '0.5rem',
            height: '158px',
            paddingTop: '0.75rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {pipelineStages.map((stage) => {
            const barHeight = donations.length === 0 || stage.count === 0
              ? 8
              : Math.max(18, Math.round((stage.count / maxBucket) * 108));
            return (
              <div key={stage.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: stage.color, fontVariantNumeric: 'tabular-nums' }}>
                  {stage.count}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '52px',
                    height: `${barHeight}px`,
                    backgroundColor: stage.color,
                    opacity: stage.count === 0 ? 0.2 : 1,
                    borderRadius: '7px 7px 0 0',
                    transition: 'height 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    paddingBottom: '0.4rem',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {stage.label}
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap', marginTop: '0.85rem', fontSize: '0.75rem' }}>
          <span style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '3px 9px', borderRadius: '9999px', fontWeight: 700 }}>
            Rejected: {rejectedCount}
          </span>
          <span style={{ background: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', padding: '3px 9px', borderRadius: '9999px', fontWeight: 700 }}>
            Cancelled / Expired: {closedOtherCount}
          </span>
        </div>
      </div>

      {/* Card 2: Request Quota & Priority Breakdown */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MdPieChart style={{ fontSize: '1.35rem', color: '#16a34a', flexShrink: 0 }} />
              <h3 style={{ fontSize: '1.02rem', fontWeight: 800, margin: 0 }}>Quota Fulfillment Breakdown</h3>
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              Target: {totalUnitsNeeded} units
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {unitRows.map((row) => (
              <div key={row.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-primary)' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: row.color, flexShrink: 0 }} />
                    <span>{row.label}</span>
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', color: row.color, fontWeight: 700 }}>
                    {row.count} units ({row.pct}%)
                  </span>
                </div>
                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${row.pct}%`, background: row.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.73rem' }}>
          <span style={{ fontWeight: 700, color: 'var(--text-muted)' }}>Open Priorities:</span>
          <span style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '2px 8px', borderRadius: '9999px', fontWeight: 800 }}>
            CRITICAL: {criticalReqCount}
          </span>
          <span style={{ background: '#fff7ed', color: '#ea580c', border: '1px solid #fed7aa', padding: '2px 8px', borderRadius: '9999px', fontWeight: 800 }}>
            HIGH: {highReqCount}
          </span>
          <span style={{ background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: '9999px', fontWeight: 800 }}>
            STANDARD: {standardReqCount}
          </span>
        </div>
      </div>
    </div>
  );
};

export default NgoAnalytics;
