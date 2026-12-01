import React from 'react';
import { MdBarChart, MdPieChart } from 'react-icons/md';

const AnalyticsDashboard = ({ reports = [], donations = [] }) => {
  // Severity Distribution Breakdown
  const total = reports.length || 1;
  const criticalCount = reports.filter(r => (Number(r.severityScore) || 0) >= 8).length;
  const highCount = reports.filter(r => {
    const s = Number(r.severityScore) || 0;
    return s >= 6 && s < 8;
  }).length;
  const moderateCount = reports.filter(r => {
    const s = Number(r.severityScore) || 0;
    return s >= 3 && s < 6;
  }).length;
  const lowCount = reports.filter(r => (Number(r.severityScore) || 0) < 3).length;

  const criticalPct = reports.length ? Math.round((criticalCount / total) * 100) : 0;
  const highPct = reports.length ? Math.round((highCount / total) * 100) : 0;
  const moderatePct = reports.length ? Math.round((moderateCount / total) * 100) : 0;
  const lowPct = reports.length ? Math.round((lowCount / total) * 100) : 0;

  // Full 4-stage Supply Fulfillment Status
  const pendingDonations = donations.filter(d => (d.status || '').toUpperCase() === 'PENDING').length;
  const acceptedDonations = donations.filter(d => (d.status || '').toUpperCase() === 'ACCEPTED').length;
  const dispatchedDonations = donations.filter(d => (d.status || '').toUpperCase() === 'DISPATCHED').length;
  const deliveredDonations = donations.filter(d => {
    const s = (d.status || '').toUpperCase();
    return s === 'DELIVERED' || s === 'COMPLETED';
  }).length;

  const maxDonationBucket = Math.max(1, pendingDonations, acceptedDonations, dispatchedDonations, deliveredDonations);

  const severityRows = [
    { label: 'Critical / Catastrophic', range: '8.0–10', count: criticalCount, pct: criticalPct, color: '#dc2626' },
    { label: 'High Hazard', range: '6.0–7.9', count: highCount, pct: highPct, color: '#ea580c' },
    { label: 'Moderate Waterlogging', range: '3.0–5.9', count: moderateCount, pct: moderatePct, color: '#d97706' },
    { label: 'Minor / Safe', range: '< 3.0', count: lowCount, pct: lowPct, color: '#16a34a' },
  ];

  const logisticsStages = [
    { label: 'Pending', count: pendingDonations, color: '#d97706' },
    { label: 'Accepted', count: acceptedDonations, color: '#0284c7' },
    { label: 'Dispatched', count: dispatchedDonations, color: '#7c3aed' },
    { label: 'Delivered', count: deliveredDonations, color: '#16a34a' },
  ];

  return (
    <div className="grid-2" style={{ marginBottom: '2rem' }}>
      {/* Chart 1: Disaster Severity Breakdown */}
      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdPieChart style={{ fontSize: '1.4rem', color: 'var(--accent-blue)' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>Incident Severity Analytics</h3>
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            Total Incidents: {reports.length}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {severityRows.map((row) => (
            <div key={row.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.35rem', gap: '0.5rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-primary)' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: row.color, flexShrink: 0 }} />
                  <span>{row.label}</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: "'JetBrains Mono', monospace" }}>({row.range})</span>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', color: row.color, fontWeight: 700 }}>
                  {row.count} ({row.pct}%)
                </span>
              </div>
              <div className="progress-bar-container">
                <div className="progress-bar-fill" style={{ width: `${row.pct}%`, background: row.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Chart 2: Relief Logistics Pipeline */}
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdBarChart style={{ fontSize: '1.4rem', color: '#0d9488' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>Relief Logistics Fulfillment</h3>
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            Total Lots: {donations.length}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', alignItems: 'flex-end', gap: '0.5rem', height: '168px', paddingTop: '1rem', borderBottom: '1px solid var(--border-subtle)' }}>
          {logisticsStages.map((stage) => {
            const barHeight = donations.length === 0
              ? 8
              : stage.count === 0
                ? 8
                : Math.max(18, Math.round((stage.count / maxDonationBucket) * 118));
            return (
              <div key={stage.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 800, color: stage.color, fontVariantNumeric: 'tabular-nums' }}>
                  {stage.count}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: '58px',
                    height: `${barHeight}px`,
                    backgroundColor: stage.color,
                    opacity: stage.count === 0 ? 0.2 : 1,
                    borderRadius: '7px 7px 0 0',
                    transition: 'height 0.45s cubic-bezier(0.16, 1, 0.3, 1)'
                  }}
                />
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', paddingBottom: '0.45rem', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {stage.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
