import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  MdArrowBack,
  MdRefresh,
  MdEmail,
  MdPhone,
  MdVerifiedUser,
  MdBlock,
  MdCheckCircle,
  MdCancel,
  MdAccessTime,
  MdInventory,
  MdLocalShipping,
  MdSearch,
  MdClose,
  MdDownload,
  MdVolunteerActivism,
  MdHomeWork,
  MdPeople,
  MdShield,
  MdHourglassEmpty,
  MdVerified,
  MdThumbUp,
  MdThumbDown,
  MdWarning,
  MdCalendarToday,
  MdAssignment,
} from 'react-icons/md';
import StatusBadge from './StatusBadge';
import DataTable, { CopyableId, DateTimeCell } from './DataTable';
import { formatDateTime, formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../utils/dateUtils';
import { resolveRequestUrgency } from '../utils/urgencyUtils';

const ROLE_THEMES = {
  VICTIM: { label: 'USER / VICTIM', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)', border: 'rgba(220, 38, 38, 0.3)', icon: MdPeople },
  DONOR: { label: 'DONOR', color: '#0284c7', bg: 'rgba(2, 132, 199, 0.12)', border: 'rgba(2, 132, 199, 0.3)', icon: MdVolunteerActivism },
  NGO: { label: 'NGO PARTNER', color: '#16a34a', bg: 'rgba(22, 163, 74, 0.12)', border: 'rgba(22, 163, 74, 0.3)', icon: MdHomeWork },
  ADMIN: { label: 'ADMINISTRATOR', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)', border: 'rgba(124, 58, 237, 0.3)', icon: MdShield },
};

const ACCEPTED_STATUSES = new Set(['ACCEPTED', 'DISPATCHED', 'DELIVERED']);

const renderDonationOutcome = (d) => {
  const statusStr = (d.status || '').toUpperCase();
  if (statusStr === 'REJECTED' || statusStr === 'CANCELLED' || statusStr === 'EXPIRED') {
    return (
      <div
        style={{
          fontSize: '0.75rem',
          color: statusStr === 'REJECTED' ? '#b91c1c' : '#64748b',
          lineHeight: 1.4,
          maxWidth: '240px',
          overflowWrap: 'anywhere',
        }}
      >
        {d.statusReason || (statusStr === 'REJECTED' ? 'Rejected by NGO' : statusStr === 'CANCELLED' ? 'Cancelled by donor' : 'Dispatch window expired')}
      </div>
    );
  }
  if (d.carrier || d.trackingNumber) {
    return (
      <div
        style={{
          fontSize: '0.75rem',
          color: '#5b21b6',
          background: '#f5f3ff',
          border: '1px solid #ddd6fe',
          padding: '3px 8px',
          borderRadius: '6px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          maxWidth: '100%',
          overflowWrap: 'anywhere',
        }}
      >
        <MdLocalShipping size={13} style={{ color: '#7c3aed', flexShrink: 0 }} />
        <span>
          <strong>{d.carrier || 'Courier'}</strong>
          {d.trackingNumber ? ` (#${d.trackingNumber})` : ''}
        </span>
      </div>
    );
  }
  if (statusStr === 'DELIVERED') {
    return (
      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669' }}>
        Verified Received{d.deliveryCondition ? ` · ${d.deliveryCondition}` : ''}
      </span>
    );
  }
  if (statusStr === 'ACCEPTED') {
    return <span style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: 600 }}>Awaiting donor dispatch</span>;
  }
  return <span className="dt-muted">Awaiting NGO review</span>;
};

const UserProfileSheet = ({
  mode = 'ngo', // 'ngo' | 'admin'
  data = null,
  loading = false,
  error = '',
  onRefresh,
  onBack,
  backLabel = 'Back',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const profile = data?.profile || null;
  const summary = data?.summary || {
    totalDonations: 0,
    acceptedCount: 0,
    rejectedCount: 0,
    deliveredCount: 0,
    inProgressCount: 0,
    pendingCount: 0,
    cancelledCount: 0,
    expiredCount: 0,
    totalUnitsPledged: 0,
    totalUnitsDelivered: 0,
    acceptanceRate: null,
  };

  const donations = useMemo(
    () => sortByNewest(Array.isArray(data?.donations) ? data.donations : [], ['donatedAt', 'createdAt', 'date']),
    [data?.donations]
  );

  const ngoRequests = useMemo(
    () => sortByNewest(Array.isArray(data?.ngoRequests) ? data.ngoRequests : [], ['createdAt', 'date']),
    [data?.ngoRequests]
  );
  const ngoRequestSummary = data?.ngoRequestSummary || {
    totalRequests: ngoRequests.length,
    openRequests: 0,
    completedRequests: 0,
    totalUnitsNeeded: 0,
    totalUnitsReceived: 0,
  };

  const reports = useMemo(
    () => sortByNewest(Array.isArray(data?.reports) ? data.reports : [], ['createdAt', 'timestamp', 'date']),
    [data?.reports]
  );
  const reportSummary = data?.reportSummary || {
    totalReports: reports.length,
    criticalReports: 0,
  };

  const filteredDonations = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return donations.filter((d) => {
      const itemMatch = (d.itemName || '').toLowerCase().includes(q);
      const reqMatch = (d.ngoTitle || '').toLowerCase().includes(q) || String(d.ngoRequestId || '').toLowerCase().includes(q);
      const carrierMatch = (d.carrier || '').toLowerCase().includes(q) || (d.trackingNumber || '').toLowerCase().includes(q);
      const reasonMatch = (d.statusReason || '').toLowerCase().includes(q);
      const matchesSearch = !q || itemMatch || reqMatch || carrierMatch || reasonMatch;

      const st = (d.status || '').toUpperCase();
      if (statusFilter === 'ALL') return matchesSearch;
      if (statusFilter === 'ACCEPTED_GROUP') return matchesSearch && ACCEPTED_STATUSES.has(st);
      return matchesSearch && st === statusFilter;
    });
  }, [donations, searchTerm, statusFilter]);

  const exportDonationsCSV = () => {
    if (!filteredDonations.length) {
      toast.error('No donations to export.');
      return;
    }
    const headers = ['Donation ID', 'Item Name', 'Quantity', 'Delivered Qty', 'Status', 'NGO Request', 'Carrier', 'Tracking #', 'Donated At', 'Reason / Note'];
    const rows = filteredDonations.map((d) => [
      `"${d.id || d._id || ''}"`,
      `"${(d.itemName || '').replace(/"/g, '""')}"`,
      d.quantity || 0,
      d.deliveredQuantity ?? '',
      `"${d.status || ''}"`,
      `"${(d.ngoTitle || d.ngoRequestId || '').replace(/"/g, '""')}"`,
      `"${(d.carrier || '').replace(/"/g, '""')}"`,
      `"${(d.trackingNumber || '').replace(/"/g, '""')}"`,
      `"${formatRecordDateTime(d, ['donatedAt', 'createdAt', 'date'])}"`,
      `"${(d.statusReason || '').replace(/"/g, '""')}"`,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.setAttribute('href', encodeURI(csv));
    a.setAttribute('download', `${(profile?.email || 'account').replace(/[^a-z0-9@._-]/gi, '_')}_Donations_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Donation history CSV exported!');
  };

  const roleKey = (profile?.role || 'DONOR').toUpperCase();
  const roleTheme = ROLE_THEMES[roleKey] || ROLE_THEMES.DONOR;
  const RoleIcon = roleTheme.icon;
  const initials = (profile?.name || profile?.email || 'U').trim().charAt(0).toUpperCase();

  const showDonationSection =
    mode === 'ngo' ||
    (mode === 'admin' && (roleKey === 'DONOR' || roleKey === 'VICTIM' || donations.length > 0));
  const showNgoSection =
    mode === 'donor' ||
    (mode === 'admin' && (roleKey === 'NGO' || ngoRequests.length > 0));

  const fulfillmentRate =
    ngoRequestSummary.totalUnitsNeeded > 0
      ? Math.min(100, Math.round((ngoRequestSummary.totalUnitsReceived / ngoRequestSummary.totalUnitsNeeded) * 100))
      : null;

  return (
    <div className="page-container animate-fade-in-up">
      {/* Top Header */}
      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.875rem', minWidth: 0, flex: '1 1 280px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm compact-btn page-header-back-btn"
            onClick={onBack}
            style={{ padding: '0.5rem 0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0, marginTop: '2px' }}
          >
            <MdArrowBack size={16} />
            <span>{backLabel}</span>
          </button>
          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
            <h1 className="page-title" style={{ marginBottom: '0.2rem' }}>
              {mode === 'ngo' ? 'Donor Profile Sheet' : mode === 'donor' ? 'NGO Partner Profile Sheet' : 'Account Profile Sheet'}
            </h1>
            <p className="page-subtitle" style={{ margin: 0 }}>
              {mode === 'ngo'
                ? 'Verified donor contact channels, acceptance track record, and past donation history.'
                : mode === 'donor'
                  ? 'Verified NGO credentials, official contact channels, and relief fulfillment track record.'
                  : 'Complete account details, contact channels, trust metrics, and platform activity history.'}
            </p>
          </div>
        </div>

        <div className="page-header-actions" style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          {showDonationSection && filteredDonations.length > 0 && (
            <button type="button" className="btn-export-csv" onClick={exportDonationsCSV}>
              <MdDownload /> Export CSV
            </button>
          )}
          {onRefresh && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh} disabled={loading}>
              <MdRefresh /> Refresh
            </button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="glass-card skeleton-card skeleton" style={{ height: '160px' }} />
          <div className="grid-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="glass-card skeleton-card skeleton" style={{ height: '110px' }} />
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="glass-card empty-state">
          <div className="empty-state-icon" style={{ color: '#dc2626' }}>
            <MdWarning />
          </div>
          <h3 className="empty-state-text">Unable to Load Profile Sheet</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '480px', margin: '0 auto 1.25rem' }}>
            {error}
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={onBack}>
              <MdArrowBack /> {backLabel}
            </button>
            {onRefresh && (
              <button type="button" className="btn btn-primary" onClick={onRefresh}>
                <MdRefresh /> Try Again
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loaded Content */}
      {!loading && !error && profile && (
        <>
          {/* Identity & Contact Sheet */}
          <div className="glass-card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0, flex: '1 1 260px' }}>
                <div
                  style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '14px',
                    backgroundColor: profile.isBlocked ? '#fee2e2' : roleTheme.bg,
                    color: profile.isBlocked ? '#dc2626' : roleTheme.color,
                    border: `1.5px solid ${profile.isBlocked ? '#fecaca' : roleTheme.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {initials}
                </div>
                <div style={{ minWidth: 0 }}>
                  <h2
                    style={{
                      fontSize: '1.25rem',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                      margin: 0,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {profile.name || profile.email}
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 10px',
                        borderRadius: '9999px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        backgroundColor: roleTheme.bg,
                        color: roleTheme.color,
                        border: `1px solid ${roleTheme.border}`,
                      }}
                    >
                      <RoleIcon size={13} /> {roleTheme.label}
                    </span>

                    {profile.isVerified ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 10px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#ecfdf5',
                          color: '#059669',
                          border: '1px solid #a7f3d0',
                        }}
                      >
                        <MdVerifiedUser size={13} /> Verified Account
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 10px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#fffbeb',
                          color: '#b45309',
                          border: '1px solid #fde68a',
                        }}
                      >
                        <MdHourglassEmpty size={13} /> Pending OTP
                      </span>
                    )}

                    {roleKey === 'NGO' && (
                      profile.isApproved === false ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                          }}
                        >
                          <MdHourglassEmpty size={13} /> Pending Approval
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor: '#ecfdf5',
                            color: '#059669',
                            border: '1px solid #a7f3d0',
                          }}
                        >
                          <MdVerified size={13} /> Approved NGO
                        </span>
                      )
                    )}

                    {profile.isBlocked ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 10px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                        }}
                      >
                        <MdBlock size={13} /> Blocked
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 10px',
                          borderRadius: '9999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#ecfdf5',
                          color: '#059669',
                          border: '1px solid #a7f3d0',
                        }}
                      >
                        <MdCheckCircle size={13} /> Active
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {showDonationSection && summary.acceptanceRate !== null && (
                <div
                  style={{
                    padding: '0.625rem 1rem',
                    borderRadius: '10px',
                    background: summary.acceptanceRate >= 70 ? '#ecfdf5' : summary.acceptanceRate >= 40 ? '#fffbeb' : '#fef2f2',
                    border: `1px solid ${summary.acceptanceRate >= 70 ? '#a7f3d0' : summary.acceptanceRate >= 40 ? '#fde68a' : '#fecaca'}`,
                    textAlign: 'left',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569' }}>
                    Acceptance Rate
                  </div>
                  <div
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      color: summary.acceptanceRate >= 70 ? '#059669' : summary.acceptanceRate >= 40 ? '#d97706' : '#dc2626',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {summary.acceptanceRate}%
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                    {summary.acceptedCount} accepted vs {summary.rejectedCount} rejected
                  </div>
                </div>
              )}

              {mode === 'donor' && fulfillmentRate !== null && (
                <div
                  style={{
                    padding: '0.625rem 1rem',
                    borderRadius: '10px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    textAlign: 'left',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: '0.6875rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#475569' }}>
                    Delivery Fulfillment
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#16a34a', fontVariantNumeric: 'tabular-nums' }}>
                    {fulfillmentRate}%
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                    {ngoRequestSummary.totalUnitsReceived} / {ngoRequestSummary.totalUnitsNeeded} units received
                  </div>
                </div>
              )}
            </div>

            {/* Contact & Account Metadata Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
                gap: '0.875rem',
                paddingTop: '1rem',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.75rem 0.9rem', minWidth: 0 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <MdEmail size={13} style={{ color: '#0284c7' }} /> Email Address
                </div>
                <a
                  href={`mailto:${profile.email}`}
                  style={{
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    color: '#0f172a',
                    textDecoration: 'none',
                    fontFamily: "'JetBrains Mono', monospace",
                    overflowWrap: 'anywhere',
                    display: 'inline-block',
                    minHeight: 'unset',
                  }}
                >
                  {profile.email}
                </a>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.75rem 0.9rem', minWidth: 0 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <MdPhone size={13} style={{ color: '#059669' }} /> Mobile Number
                </div>
                {profile.mobileNumber ? (
                  <a
                    href={`tel:${profile.mobileNumber}`}
                    style={{
                      fontSize: '0.9rem',
                      fontWeight: 800,
                      color: '#0369a1',
                      textDecoration: 'none',
                      overflowWrap: 'anywhere',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      minHeight: 'unset',
                    }}
                  >
                    {profile.mobileNumber}
                  </a>
                ) : (
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    Not provided
                  </span>
                )}
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.75rem 0.9rem', minWidth: 0 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <MdCalendarToday size={12} style={{ color: '#7c3aed' }} /> Member Since
                </div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>
                  {profile.memberSince ? formatDateTime(profile.memberSince) : 'Not recorded'}
                </div>
              </div>

              {mode === 'admin' && profile.id && (
                <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.75rem 0.9rem', minWidth: 0 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '4px' }}>
                    Account ID
                  </div>
                  <CopyableId value={profile.id} prefix="#" />
                </div>
              )}
            </div>
          </div>

          {/* Donations Track Record KPIs + Table */}
          {showDonationSection && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
                  gap: '0.875rem',
                  marginBottom: '1.5rem',
                }}
              >
                <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7', flexShrink: 0 }}>
                    <MdVolunteerActivism size={24} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Total Donations</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                      {summary.totalDonations}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {summary.totalUnitsPledged} total units pledged
                    </div>
                  </div>
                </div>

                <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(5, 150, 105, 0.12)', color: '#059669', flexShrink: 0 }}>
                    <MdThumbUp size={24} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Accepted</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                      {summary.acceptedCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {summary.deliveredCount} delivered · {summary.inProgressCount} active
                    </div>
                  </div>
                </div>

                <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(220, 38, 38, 0.12)', color: '#dc2626', flexShrink: 0 }}>
                    <MdThumbDown size={24} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Rejected</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#dc2626', fontVariantNumeric: 'tabular-nums' }}>
                      {summary.rejectedCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Declined by NGOs
                    </div>
                  </div>
                </div>

                <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                  <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(217, 119, 6, 0.12)', color: '#d97706', flexShrink: 0 }}>
                    <MdAccessTime size={24} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Pending / Closed</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#b45309', fontVariantNumeric: 'tabular-nums' }}>
                      {summary.pendingCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {summary.cancelledCount} cancelled · {summary.expiredCount} expired
                    </div>
                  </div>
                </div>
              </div>

              {/* Section Header + Filters */}
              <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <MdInventory style={{ color: '#0284c7' }} /> Past History of Donations
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {summary.totalUnitsDelivered} units verified delivered across {summary.deliveredCount} completions
                </span>
              </div>

              {donations.length > 0 && (
                <div className="filter-toolbar" style={{ marginBottom: '1.25rem' }}>
                  <div className="search-box-wrapper">
                    <MdSearch className="search-icon-inside" />
                    <input
                      type="text"
                      className="search-box-input"
                      placeholder="Search past donations by item, request, tracking, or reason..."
                      aria-label="Search past donations"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        className="search-clear-btn"
                        onClick={() => setSearchTerm('')}
                        aria-label="Clear search"
                      >
                        <MdClose size={14} />
                      </button>
                    )}
                  </div>
                  <div className="filter-pills-container">
                    {[
                      { key: 'ALL', label: `All (${donations.length})` },
                      { key: 'ACCEPTED_GROUP', label: `Accepted (${summary.acceptedCount})` },
                      { key: 'REJECTED', label: `Rejected (${summary.rejectedCount})` },
                      { key: 'DELIVERED', label: `Delivered (${summary.deliveredCount})` },
                      { key: 'PENDING', label: `Pending (${summary.pendingCount})` },
                      { key: 'CANCELLED', label: `Cancelled (${summary.cancelledCount})` },
                      { key: 'EXPIRED', label: `Expired (${summary.expiredCount})` },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        className={`filter-pill-btn ${statusFilter === tab.key ? 'active' : ''}`}
                        onClick={() => setStatusFilter(tab.key)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <DataTable
                columns={[
                  {
                    key: 'itemName',
                    label: 'Item & Relief Request',
                    sortable: true,
                    sortValue: (d) => d.itemName || '',
                    minWidth: '220px',
                    render: (d) => (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <div className="dt-icon-box" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
                          <MdInventory />
                        </div>
                        <div className="dt-cell-stack">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span className="dt-cell-primary">{d.itemName || 'Relief Item'}</span>
                            {d.isCurrentNgo && (
                              <span
                                style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 800,
                                  color: '#0369a1',
                                  background: '#e0f2fe',
                                  border: '1px solid #bae6fd',
                                  padding: '1px 6px',
                                  borderRadius: '9999px',
                                }}
                              >
                                Your NGO
                              </span>
                            )}
                          </div>
                          <span className="dt-cell-secondary" style={{ overflowWrap: 'anywhere' }}>
                            {d.ngoTitle || `Request #${String(d.ngoRequestId || '').slice(-6)}`}
                          </span>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'quantity',
                    label: 'Qty',
                    sortable: true,
                    align: 'right',
                    sortValue: (d) => Number(d.quantity) || 0,
                    width: '95px',
                    render: (d) => (
                      <div style={{ textAlign: 'right' }}>
                        <span className="dt-num" style={{ color: '#0284c7' }}>{d.quantity ?? 0}</span>
                        {d.status === 'DELIVERED' && d.deliveredQuantity != null && d.deliveredQuantity !== d.quantity && (
                          <div style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 700 }}>
                            Recv: {d.deliveredQuantity}
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    sortable: true,
                    sortValue: (d) => d.status || '',
                    width: '130px',
                    render: (d) => <StatusBadge status={d.status} />,
                  },
                  {
                    key: 'outcome',
                    label: 'Tracking / Outcome',
                    minWidth: '200px',
                    render: (d) => renderDonationOutcome(d),
                  },
                  {
                    key: 'donatedAt',
                    label: 'Donated At',
                    sortable: true,
                    defaultDir: 'desc',
                    sortValue: (d) => getRecordTimestampMs(d, ['donatedAt', 'createdAt', 'date']),
                    width: '150px',
                    render: (d) => <DateTimeCell record={d} keys={['donatedAt', 'createdAt', 'date']} />,
                  },
                ]}
                data={filteredDonations}
                rowKey={(d, idx) => d.id || d._id || idx}
                recordLabel="donations"
                defaultSortKey="donatedAt"
                defaultSortDir="desc"
                emptyState={
                  <div className="glass-card empty-state">
                    <MdVolunteerActivism className="empty-state-icon" />
                    <p className="empty-state-text">
                      {donations.length === 0
                        ? 'No donation history found for this account yet.'
                        : 'No donations matching your search or status filter.'}
                    </p>
                  </div>
                }
                renderMobileCard={(d, idx) => (
                  <div key={d.id || d._id || idx} className="admin-donation-card">
                    <div className="admin-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1, flexWrap: 'wrap' }}>
                        <MdInventory style={{ color: '#0284c7', fontSize: '1.1rem', flexShrink: 0 }} />
                        <div className="admin-card-title">{d.itemName || 'Relief Item'}</div>
                        {d.isCurrentNgo && (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 800,
                              color: '#0369a1',
                              background: '#e0f2fe',
                              border: '1px solid #bae6fd',
                              padding: '1px 6px',
                              borderRadius: '9999px',
                            }}
                          >
                            Your NGO
                          </span>
                        )}
                      </div>
                      <StatusBadge status={d.status} />
                    </div>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
                      {d.ngoTitle || `Request #${String(d.ngoRequestId || '').slice(-6)}`}
                    </div>

                    <div className="admin-card-meta">
                      <span>
                        Qty: <strong style={{ color: '#0284c7' }}>{d.quantity ?? 0}</strong>
                        {d.status === 'DELIVERED' && d.deliveredQuantity != null && d.deliveredQuantity !== d.quantity
                          ? ` (Recv: ${d.deliveredQuantity})`
                          : ''}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MdAccessTime size={12} style={{ color: '#0284c7' }} />
                        {formatRecordDateTime(d, ['donatedAt', 'createdAt', 'date'])}
                      </span>
                    </div>

                    <div style={{ marginTop: '4px' }}>{renderDonationOutcome(d)}</div>
                  </div>
                )}
              />
            </>
          )}

          {/* NGO Requests Section (Donor Partner View & Admin Account Sheet) */}
          {showNgoSection && (
            <div style={{ marginTop: mode === 'donor' ? '0' : '2rem' }}>
              {mode === 'donor' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
                    gap: '0.875rem',
                    marginBottom: '1.5rem',
                  }}
                >
                  <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                    <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a', flexShrink: 0 }}>
                      <MdAssignment size={24} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Total Requests</div>
                      <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                        {ngoRequestSummary.totalRequests}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {ngoRequestSummary.openRequests} active · {ngoRequestSummary.completedRequests} completed
                      </div>
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                    <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7', flexShrink: 0 }}>
                      <MdCheckCircle size={24} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Supplies Received</div>
                      <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#059669', fontVariantNumeric: 'tabular-nums' }}>
                        {ngoRequestSummary.totalUnitsReceived}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        of {ngoRequestSummary.totalUnitsNeeded} units requested
                      </div>
                    </div>
                  </div>

                  <div className="glass-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                    <div style={{ padding: '10px', borderRadius: '11px', background: 'rgba(217, 119, 6, 0.12)', color: '#d97706', flexShrink: 0 }}>
                      <MdHomeWork size={24} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Open Appeals</div>
                      <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#d97706', fontVariantNumeric: 'tabular-nums' }}>
                        {ngoRequestSummary.openRequests}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Currently accepting aid
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <MdAssignment style={{ color: '#16a34a' }} /> NGO Relief Requests ({ngoRequestSummary.totalRequests})
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {ngoRequestSummary.openRequests} open · {ngoRequestSummary.completedRequests} completed · {ngoRequestSummary.totalUnitsReceived}/{ngoRequestSummary.totalUnitsNeeded} units received
                </span>
              </div>

              <DataTable
                columns={[
                  {
                    key: 'title',
                    label: 'Request & Resource',
                    sortable: true,
                    sortValue: (r) => r.title || '',
                    minWidth: '210px',
                    render: (r) => {
                      const urg = resolveRequestUrgency(r);
                      return (
                        <div className="dt-cell-stack">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span className="dt-cell-primary">{r.title || 'Untitled Request'}</span>
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                color: urg.color,
                                background: urg.bg,
                                border: `1px solid ${urg.border}`,
                                padding: '1px 6px',
                                borderRadius: '9999px',
                              }}
                            >
                              {urg.label}
                            </span>
                          </div>
                          <span className="dt-cell-secondary">{r.resourceNeeded || 'Relief Supplies'}</span>
                        </div>
                      );
                    },
                  },
                  {
                    key: 'progress',
                    label: 'Fulfillment',
                    width: '150px',
                    render: (r) => (
                      <span className="dt-num">
                        {Number(r.quantityReceived) || 0} / {Number(r.quantityNeeded) || 0}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    width: '120px',
                    render: (r) => <StatusBadge status={r.status || 'OPEN'} />,
                  },
                  {
                    key: 'createdAt',
                    label: 'Created',
                    sortable: true,
                    defaultDir: 'desc',
                    sortValue: (r) => getRecordTimestampMs(r, ['createdAt', 'date']),
                    width: '145px',
                    render: (r) => <DateTimeCell record={r} keys={['createdAt', 'date']} />,
                  },
                ]}
                data={ngoRequests}
                rowKey={(r, idx) => r._id || r.id || idx}
                recordLabel="NGO requests"
                defaultSortKey="createdAt"
                defaultSortDir="desc"
                emptyState={
                  <div className="glass-card empty-state">
                    <MdHomeWork className="empty-state-icon" />
                    <p className="empty-state-text">This NGO has not created any relief requests yet.</p>
                  </div>
                }
                renderMobileCard={(r, idx) => {
                  const urg = resolveRequestUrgency(r);
                  return (
                    <div key={r._id || r.id || idx} className="admin-donation-card">
                      <div className="admin-card-header">
                        <div className="admin-card-title">{r.title || 'Untitled Request'}</div>
                        <StatusBadge status={r.status || 'OPEN'} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{r.resourceNeeded}</span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, color: urg.color, background: urg.bg, border: `1px solid ${urg.border}`, padding: '1px 7px', borderRadius: '9999px' }}>
                          {urg.label}
                        </span>
                      </div>
                      <div className="admin-card-meta">
                        <span>Received: <strong>{Number(r.quantityReceived) || 0} / {Number(r.quantityNeeded) || 0}</strong></span>
                        <span>{formatRecordDateTime(r, ['createdAt', 'date'])}</span>
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          )}

          {/* Admin-Only Victim / User Flood Reports Section */}
          {mode === 'admin' && reports.length > 0 && (
            <div style={{ marginTop: '2rem' }}>
              <div style={{ marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <MdWarning style={{ color: '#dc2626' }} /> Submitted Flood Reports ({reportSummary.totalReports})
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {reportSummary.criticalReports} critical severity reports
                </span>
              </div>

              <DataTable
                columns={[
                  {
                    key: 'title',
                    label: 'Incident Report',
                    minWidth: '210px',
                    render: (r) => (
                      <div className="dt-cell-stack">
                        <span className="dt-cell-primary">{r.title || 'Untitled Report'}</span>
                        <span className="dt-cell-secondary">{r.description || 'No description'}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'severityScore',
                    label: 'Severity',
                    width: '115px',
                    render: (r) => (
                      <span className="dt-num" style={{ color: Number(r.severityScore) >= 8 ? '#dc2626' : '#d97706' }}>
                        {Number(r.severityScore || 0).toFixed(1)} / 10
                      </span>
                    ),
                  },
                  {
                    key: 'createdAt',
                    label: 'Submitted',
                    sortable: true,
                    defaultDir: 'desc',
                    sortValue: (r) => getRecordTimestampMs(r, ['createdAt', 'timestamp', 'date']),
                    width: '145px',
                    render: (r) => <DateTimeCell record={r} keys={['createdAt', 'timestamp', 'date']} />,
                  },
                ]}
                data={reports}
                rowKey={(r, idx) => r.id || r._id || idx}
                recordLabel="reports"
                defaultSortKey="createdAt"
                defaultSortDir="desc"
                renderMobileCard={(r, idx) => (
                  <div key={r.id || r._id || idx} className="admin-donation-card">
                    <div className="admin-card-header">
                      <div className="admin-card-title">{r.title || 'Untitled Report'}</div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: Number(r.severityScore) >= 8 ? '#dc2626' : '#d97706' }}>
                        Severity {Number(r.severityScore || 0).toFixed(1)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{r.description || 'No description'}</div>
                  </div>
                )}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default UserProfileSheet;
