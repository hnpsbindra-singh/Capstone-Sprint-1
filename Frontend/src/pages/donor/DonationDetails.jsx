import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  MdArrowBack,
  MdInventory,
  MdLocalShipping,
  MdLocationOn,
  MdVpnKey,
  MdContentCopy,
  MdCheck,
  MdEmail,
  MdPhone,
  MdAccessTime,
  MdPrint,
  MdRefresh,
  MdOpenInNew,
  MdVerifiedUser,
  MdInfo,
  MdVolunteerActivism,
  MdCheckCircle,
  MdSchedule,
  MdCancel,
  MdLockOutline,
  MdHistory,
  MdClose,
  MdSend,
} from 'react-icons/md';
import { getMyDonations, cancelDonation, resendDonationEmail } from '../../api/donorApi';
import StatusBadge from '../../components/StatusBadge';
import DispatchModal from '../../components/DispatchModal';
import { formatDateTime, formatRecordDateTime } from '../../utils/dateUtils';

const STATUS_META = {
  PENDING: {
    stepIndex: 0,
    accent: '#d97706',
    softBg: '#fffbeb',
    headline: 'Awaiting NGO Confirmation',
    summary: 'Your pledge is queued for NGO review. Once accepted, your 6-digit handoff PIN and dispatch options will unlock.',
  },
  ACCEPTED: {
    stepIndex: 1,
    accent: '#0284c7',
    softBg: '#f0f9ff',
    headline: 'Accepted by NGO — Ready to Dispatch',
    summary: 'Your 6-digit handoff PIN is active. Dispatch via courier or self drop-off within 48 hours to hold your quota.',
  },
  DISPATCHED: {
    stepIndex: 2,
    accent: '#7c3aed',
    softBg: '#f5f3ff',
    headline: 'Shipment In Transit to Relief Hub',
    summary: 'Shipment tracking is visible to the NGO team. Share the 6-digit handoff PIN upon arrival so they can verify physical receipt.',
  },
  DELIVERED: {
    stepIndex: 3,
    accent: '#16a34a',
    softBg: '#f0fdf4',
    headline: 'Delivered & Physically Verified',
    summary: 'Physical receipt has been verified using your 6-digit handoff PIN. Thank you for supporting disaster relief operations.',
  },
  REJECTED: {
    stepIndex: -1,
    accent: '#dc2626',
    softBg: '#fef2f2',
    headline: 'Declined / Rejected by NGO',
    summary: 'The NGO rejected this donation prior to delivery verification and released the quota back to open needs.',
  },
  CANCELLED: {
    stepIndex: -1,
    accent: '#52525b',
    softBg: '#f4f4f5',
    headline: 'Cancelled by Donor',
    summary: 'This pledge was cancelled before shipment and its units were released back to open NGO requests.',
  },
  EXPIRED: {
    stepIndex: -1,
    accent: '#b45309',
    softBg: '#fffbeb',
    headline: 'Dispatch Window Expired',
    summary: 'The 48-hour dispatch window elapsed without shipment confirmation, so reserved quota was automatically released.',
  },
};

const DELIVERY_METHOD_LABELS = {
  COURIER: 'Courier / Postal Service',
  SELF_DROPOFF: 'Self Drop-off (Personal Vehicle)',
  VOLUNTEER_FLEET: 'Volunteer Fleet / Logistics Group',
};

const CANCEL_PRESETS = [
  'Unable to arrange supplies in time',
  'Entered incorrect item or quantity',
  'Donating via an alternate relief camp',
];

const getDonationId = (d) => d?.id || d?._id || d?.donationId || '';

const getCarrierTrackingUrl = (carrier = '', trackingNumber = '') => {
  const num = encodeURIComponent(String(trackingNumber || '').trim());
  if (!num || num.toUpperCase() === 'N/A') return null;
  const c = String(carrier || '').toLowerCase();
  if (c.includes('bluedart') || c.includes('blue dart')) return `https://www.bluedart.com/tracking?trackFor=0&trackNo=${num}`;
  if (c.includes('delhivery')) return `https://www.delhivery.com/track-v2/package/${num}`;
  if (c.includes('dtdc')) return `https://www.dtdc.in/tracking/shipment-tracking.asp?strCnno=${num}`;
  if (c.includes('india post') || c.includes('indiapost')) return `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx`;
  if (c.includes('fedex')) return `https://www.fedex.com/fedextrack/?trknbr=${num}`;
  if (c.includes('dhl')) return `https://www.dhl.com/in-en/home/tracking.html?tracking-id=${num}`;
  return `https://www.google.com/search?q=${encodeURIComponent(`${carrier} tracking ${trackingNumber}`.trim())}`;
};

const DonationDetails = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const queryId = searchParams.get('id');

  const [donation, setDonation] = useState(() => location.state?.donation || null);
  const [loading, setLoading] = useState(!location.state?.donation);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);

  const loadDonation = useCallback(async ({ silent = false } = {}) => {
    const targetId = queryId || getDonationId(location.state?.donation);
    if (!targetId) {
      try {
        const cached = sessionStorage.getItem('last_donation_details');
        if (cached) setDonation(JSON.parse(cached));
      } catch {
        // Ignore storage errors
      }
      setLoading(false);
      return;
    }

    try {
      if (silent) setRefreshing(true);
      else if (!donation) setLoading(true);

      const res = await getMyDonations();
      const list = Array.isArray(res) ? res : res?.data || [];
      const match = list.find((d) => String(getDonationId(d)) === String(targetId));

      if (match) {
        setDonation(match);
        try {
          sessionStorage.setItem('last_donation_details', JSON.stringify(match));
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      console.error('Failed to fetch donation details:', err);
      if (silent) toast.error('Could not refresh donation status');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [queryId, location.state]);

  useEffect(() => {
    if (location.state?.donation) {
      setDonation(location.state.donation);
      try {
        sessionStorage.setItem('last_donation_details', JSON.stringify(location.state.donation));
      } catch {
        // Ignore storage quota errors
      }
    }
    loadDonation({ silent: Boolean(location.state?.donation) });
  }, [queryId, location.state, loadDonation]);

  const handleCopy = (value, key, label) => {
    if (!value) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(String(value))
        .then(() => {
          setCopiedKey(key);
          toast.success(`${label} copied`);
          setTimeout(() => setCopiedKey(null), 2200);
        })
        .catch(() => toast.error(`Unable to copy ${label.toLowerCase()}`));
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    const donationId = getDonationId(donation);
    if (!donationId) return;

    try {
      setCancelling(true);
      const updated = await cancelDonation(donationId, cancelReason.trim());
      setDonation(updated);
      try {
        sessionStorage.setItem('last_donation_details', JSON.stringify(updated));
      } catch {}
      toast.success('Donation pledge cancelled and quota released.');
      setCancelModalOpen(false);
      setCancelReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Unable to cancel donation');
    } finally {
      setCancelling(false);
    }
  };

  const handleResendEmail = async () => {
    const donationId = getDonationId(donation);
    if (!donationId) return;
    try {
      setResendingEmail(true);
      const res = await resendDonationEmail(donationId);
      toast.success(res?.message || 'Confirmation email sent!');
      await loadDonation({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to resend email');
    } finally {
      setResendingEmail(false);
    }
  };

  if (loading && !donation) {
    return (
      <div className="page-container" style={{ maxWidth: '1040px', margin: '0 auto' }}>
        <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <div className="spinner" style={{ margin: '0 auto 1rem auto' }} />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Loading donation details...</p>
        </div>
      </div>
    );
  }

  if (!donation) {
    return (
      <div className="page-container animate-fade-in-up" style={{ maxWidth: '720px', margin: '0 auto', paddingTop: '3rem' }}>
        <div className="glass-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
          <MdInfo style={{ fontSize: '3rem', color: '#0284c7', marginBottom: '0.75rem' }} />
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, marginBottom: '0.5rem' }}>Donation Not Found</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
            Select any contribution from your donations history to view drop-off instructions, tracking details, and your verification PIN.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/donor/my-donations" className="btn btn-primary">
              <MdArrowBack /> Back to My Donations
            </Link>
            <Link to="/donor/browse-requests" className="btn btn-secondary">
              <MdVolunteerActivism /> Browse Requests
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const statusKey = (donation.status || 'PENDING').toString().toUpperCase().trim();
  const meta = STATUS_META[statusKey] || STATUS_META.PENDING;
  const itemName = donation.itemName || donation.item || 'Relief Item';
  const donationId = getDonationId(donation);
  const shortRef = donationId ? `#${String(donationId).slice(-8).toUpperCase()}` : null;
  const isTerminalNegative = ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(statusKey);
  const isPinUnlocked = ['ACCEPTED', 'DISPATCHED', 'DELIVERED'].includes(statusKey) && Boolean(donation.verificationCode);
  const canDispatchOrEdit = statusKey === 'ACCEPTED' || statusKey === 'DISPATCHED';
  const canCancel = statusKey === 'PENDING' || statusKey === 'ACCEPTED';
  const hasShipmentInfo =
    statusKey === 'DISPATCHED' ||
    statusKey === 'DELIVERED' ||
    Boolean(donation.trackingNumber) ||
    Boolean(donation.carrier);

  const deliveryAddress =
    donation.ngoDeliveryAddress || 'Designated Regional Relief Hub (check NGO contact details)';
  const mapsUrl = donation.ngoDeliveryAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(donation.ngoDeliveryAddress)}`
    : null;
  const carrierTrackUrl = getCarrierTrackingUrl(donation.carrier, donation.trackingNumber);

  const steps = [
    {
      title: 'Pledged',
      caption: formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date']),
    },
    {
      title: 'Accepted',
      caption: donation.acceptedAt
        ? formatDateTime(donation.acceptedAt)
        : meta.stepIndex >= 1
          ? 'Approved by NGO'
          : 'Pending review',
    },
    {
      title: 'Dispatched',
      caption: donation.dispatchedAt
        ? formatDateTime(donation.dispatchedAt)
        : meta.stepIndex >= 2
          ? 'In transit'
          : statusKey === 'ACCEPTED' && donation.dispatchDeadlineAt
            ? `Due by ${formatDateTime(donation.dispatchDeadlineAt)}`
            : 'Awaiting shipment',
    },
    {
      title: 'Delivered',
      caption: donation.deliveredAt
        ? formatDateTime(donation.deliveredAt)
        : meta.stepIndex >= 3
          ? 'Verified'
          : 'Pending handoff',
    },
  ];

  const pinDigits = isPinUnlocked ? String(donation.verificationCode).split('') : [];
  const justRegistered = Boolean(location.state?.justRegistered);
  const sortedHistory = Array.isArray(donation.statusHistory)
    ? [...donation.statusHistory].sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0))
    : [];

  return (
    <div className="page-container animate-fade-in-up" style={{ maxWidth: '1040px', margin: '0 auto' }}>
      {/* Top Action Bar */}
      <div
        className="report-action-bar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate('/donor/my-donations')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
        >
          <MdArrowBack /> Back to My Donations
        </button>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadDonation({ silent: true })}
            disabled={refreshing}
          >
            <MdRefresh /> {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleResendEmail}
            disabled={resendingEmail}
            title="Resend delivery summary email"
          >
            <MdSend /> {resendingEmail ? 'Sending...' : 'Resend Email'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => window.print()}
          >
            <MdPrint /> Print Receipt
          </button>
          {canCancel && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCancelModalOpen(true)}
              style={{ color: '#dc2626', borderColor: '#fecaca' }}
            >
              <MdCancel /> Cancel Pledge
            </button>
          )}
          {canDispatchOrEdit && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setDispatchOpen(true)}
              style={{ background: '#7c3aed', borderColor: '#7c3aed' }}
            >
              <MdLocalShipping /> {statusKey === 'DISPATCHED' ? 'Update Tracking' : 'Dispatch Shipment'}
            </button>
          )}
        </div>
      </div>

      {/* Newly Registered Confirmation Banner */}
      {justRegistered && (
        <div
          className="glass-card"
          style={{
            marginBottom: '1.25rem',
            padding: '1.125rem 1.5rem',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.06) 0%, rgba(2, 132, 199, 0.05) 100%)',
            borderColor: 'rgba(22, 163, 74, 0.28)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: '#16a34a',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              flexShrink: 0,
            }}
          >
            <MdCheckCircle />
          </div>
          <div style={{ flex: 1, minWidth: '220px' }}>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
              Donation Registered — Thank you for contributing {donation.quantity} {Number(donation.quantity) === 1 ? 'unit' : 'units'} of {itemName}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Your pledge is queued for NGO acceptance. Once accepted, your 6-digit handoff PIN and dispatch tracking options will unlock automatically.
            </div>
          </div>
        </div>
      )}

      {/* Hero Summary Card */}
      <div
        className="glass-card"
        style={{
          position: 'relative',
          overflow: 'hidden',
          marginBottom: '1.5rem',
          padding: '1.75rem',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '4px',
            background: meta.accent,
          }}
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '1.25rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: meta.softBg,
                border: `1px solid ${meta.accent}30`,
                color: meta.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.55rem',
                flexShrink: 0,
              }}
            >
              <MdInventory />
            </div>

            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                {shortRef && (
                  <span
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      background: '#f4f4f5',
                      border: '1px solid var(--border-subtle)',
                      padding: '2px 8px',
                      borderRadius: '6px',
                    }}
                  >
                    REF {shortRef}
                  </span>
                )}
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: '#0369a1',
                    background: '#e0f2fe',
                    padding: '2px 9px',
                    borderRadius: '9999px',
                  }}
                >
                  {donation.quantity} {Number(donation.quantity) === 1 ? 'unit' : 'units'} pledged
                </span>
                {statusKey === 'DELIVERED' && donation.deliveredQuantity != null && (
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#15803d',
                      background: '#dcfce7',
                      padding: '2px 9px',
                      borderRadius: '9999px',
                    }}
                  >
                    {donation.deliveredQuantity} verified received
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.25 }}>
                {itemName}
              </h1>

              {donation.ngoTitle && (
                <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '0.25rem', fontWeight: 500 }}>
                  For initiative: <strong style={{ color: 'var(--text-primary)' }}>{donation.ngoTitle}</strong>
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.35rem' }}>
            <StatusBadge status={donation.status} />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}
            </span>
          </div>
        </div>

        {/* Status Callout Bar */}
        <div
          style={{
            background: isTerminalNegative ? meta.softBg : '#f8fafc',
            border: `1px solid ${isTerminalNegative ? `${meta.accent}40` : 'var(--border-subtle)'}`,
            borderRadius: '10px',
            padding: '0.875rem 1rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.75rem',
          }}
        >
          {isTerminalNegative ? (
            <MdCancel style={{ fontSize: '1.25rem', color: meta.accent, flexShrink: 0, marginTop: '2px' }} />
          ) : (
            <MdCheckCircle style={{ fontSize: '1.25rem', color: meta.accent, flexShrink: 0, marginTop: '2px' }} />
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>{meta.headline}</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{meta.summary}</div>
            {donation.statusReason && (
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: meta.accent, marginTop: '0.4rem' }}>
                Reason: {donation.statusReason}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fulfillment Timeline & Audit Event Log */}
      <div className="glass-card" style={{ marginBottom: '1.5rem', padding: '1.5rem 1.75rem' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Fulfillment Timeline
        </div>

        <div className="donation-stepper">
          {steps.map((step, idx) => {
            const isCompleted =
              !isTerminalNegative && (idx < meta.stepIndex || (statusKey === 'DELIVERED' && idx === 3));
            const isCurrent = !isTerminalNegative && idx === meta.stepIndex && statusKey !== 'DELIVERED';
            const isActiveOrDone = isCompleted || isCurrent;

            return (
              <div
                key={step.title}
                className={`donation-step ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}
              >
                <div className="donation-step-marker-row">
                  <div
                    className="donation-step-dot"
                    style={{
                      background: isCompleted ? '#16a34a' : isCurrent ? meta.accent : '#ffffff',
                      borderColor: isCompleted ? '#16a34a' : isActiveOrDone ? meta.accent : '#d4d4d8',
                      color: isActiveOrDone ? '#ffffff' : '#71717a',
                      boxShadow: isCurrent ? `0 0 0 4px ${meta.accent}22` : 'none',
                    }}
                  >
                    {isCompleted ? <MdCheck size={15} /> : idx + 1}
                  </div>
                  {idx < steps.length - 1 && (
                    <div
                      className="donation-step-line"
                      style={{
                        background: !isTerminalNegative && idx < meta.stepIndex ? '#16a34a' : '#e4e4e7',
                      }}
                    />
                  )}
                </div>
                <div className="donation-step-text">
                  <div
                    style={{
                      fontSize: '0.875rem',
                      fontWeight: 700,
                      color: isActiveOrDone ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {step.title}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {step.caption}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Chronological Event Audit Log */}
        {sortedHistory.length > 0 && (
          <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.75rem' }}>
              <MdHistory size={15} /> Audit Trail ({sortedHistory.length} event{sortedHistory.length === 1 ? '' : 's'})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {sortedHistory.map((ev, idx) => (
                <div
                  key={`${ev.status}-${ev.timestamp}-${idx}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                    background: '#f8fafc',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '0.625rem 0.875rem',
                    fontSize: '0.8rem',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: '200px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <StatusBadge status={ev.status} />
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {ev.actorRole && ev.actorRole !== 'SYSTEM' ? `${ev.actorRole}: ${ev.actor}` : ev.actor || 'System'}
                      </span>
                    </div>
                    {ev.note && <span style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>{ev.note}</span>}
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {formatDateTime(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid-2" style={{ marginBottom: '1.5rem', alignItems: 'start' }}>
        {/* Left Column: Verification PIN & Shipment Dispatch */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Verification PIN Card */}
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MdVpnKey style={{ color: '#0284c7', fontSize: '1.15rem' }} />
                <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>Delivery Handoff PIN</h2>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: isPinUnlocked ? '#0369a1' : '#71717a',
                  background: isPinUnlocked ? '#f0f9ff' : '#f4f4f5',
                  padding: '3px 9px',
                  borderRadius: '9999px',
                }}
              >
                <MdVerifiedUser size={12} /> {isPinUnlocked ? 'Security Code Active' : 'Locked Until Accepted'}
              </span>
            </div>

            {isPinUnlocked ? (
              <>
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '12px',
                    padding: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {pinDigits.map((digit, i) => (
                      <span
                        key={i}
                        style={{
                          width: '36px',
                          height: '44px',
                          borderRadius: '8px',
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          boxShadow: 'var(--shadow-sm)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: '1.25rem',
                          fontWeight: 800,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {digit}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCopy(donation.verificationCode, 'pin', 'Handoff PIN')}
                  >
                    {copiedKey === 'pin' ? <MdCheck style={{ color: '#16a34a' }} /> : <MdContentCopy />}
                    {copiedKey === 'pin' ? 'Copied' : 'Copy PIN'}
                  </button>
                </div>

                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '0.875rem', lineHeight: 1.55 }}>
                  Provide this 6-digit PIN to the receiving NGO team or courier on arrival. Physical receipt cannot be finalized without it.
                </p>
              </>
            ) : (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '0.875rem 1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.625rem',
                  color: 'var(--text-secondary)',
                  fontSize: '0.83rem',
                  lineHeight: 1.45,
                }}
              >
                <MdLockOutline style={{ fontSize: '1.2rem', color: '#71717a', flexShrink: 0 }} />
                <span>
                  {isTerminalNegative
                    ? 'Handoff verification is disabled because this pledge is closed.'
                    : 'Your 6-digit delivery handoff PIN is generated and unlocked automatically once the NGO accepts your pledge.'}
                </span>
              </div>
            )}
          </div>

          {/* Shipment & Delivery Receipt Card */}
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MdLocalShipping style={{ color: '#7c3aed', fontSize: '1.15rem' }} />
                <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>Shipment & Receipt</h2>
              </div>
              {canDispatchOrEdit && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDispatchOpen(true)}
                  style={{ background: '#7c3aed', color: '#ffffff', border: 'none' }}
                >
                  <MdLocalShipping /> {statusKey === 'DISPATCHED' ? 'Edit Tracking' : 'Dispatch Now'}
                </button>
              )}
            </div>

            {hasShipmentInfo || statusKey === 'DELIVERED' ? (
              <div className="donation-kv-list">
                {hasShipmentInfo && (
                  <div className="donation-kv-row">
                    <span className="donation-kv-label">Delivery Method</span>
                    <span className="donation-kv-value">
                      {DELIVERY_METHOD_LABELS[donation.deliveryMethod] || donation.deliveryMethod || 'Courier / Postal Service'}
                    </span>
                  </div>
                )}

                {donation.carrier && (
                  <div className="donation-kv-row">
                    <span className="donation-kv-label">Carrier / Reference</span>
                    <span className="donation-kv-value">{donation.carrier}</span>
                  </div>
                )}

                {donation.trackingNumber && (
                  <div className="donation-kv-row">
                    <span className="donation-kv-label">Tracking Number</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <code
                        style={{
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          background: '#f4f4f5',
                          padding: '2px 8px',
                          borderRadius: '6px',
                        }}
                      >
                        {donation.trackingNumber}
                      </code>
                      <button
                        type="button"
                        className="pin-copy-btn"
                        onClick={() => handleCopy(donation.trackingNumber, 'tracking', 'Tracking number')}
                        title="Copy tracking number"
                        aria-label="Copy tracking number"
                        style={{ color: copiedKey === 'tracking' ? '#16a34a' : 'var(--text-muted)' }}
                      >
                        {copiedKey === 'tracking' ? <MdCheck size={14} /> : <MdContentCopy size={13} />}
                      </button>
                      {carrierTrackUrl && (
                        <a
                          href={carrierTrackUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                        >
                          Track <MdOpenInNew size={12} />
                        </a>
                      )}
                    </span>
                  </div>
                )}

                {donation.estimatedArrival && (
                  <div className="donation-kv-row">
                    <span className="donation-kv-label">Estimated Arrival</span>
                    <span className="donation-kv-value">{formatDateTime(donation.estimatedArrival)}</span>
                  </div>
                )}

                {donation.dispatchedAt && (
                  <div className="donation-kv-row">
                    <span className="donation-kv-label">Dispatched At</span>
                    <span className="donation-kv-value">{formatDateTime(donation.dispatchedAt)}</span>
                  </div>
                )}

                {statusKey === 'DELIVERED' && (
                  <>
                    <div className="donation-kv-row">
                      <span className="donation-kv-label">Verified Received Qty</span>
                      <span className="donation-kv-value" style={{ color: '#15803d' }}>
                        {donation.deliveredQuantity ?? donation.quantity} of {donation.quantity} units
                      </span>
                    </div>
                    {donation.deliveryCondition && (
                      <div className="donation-kv-row">
                        <span className="donation-kv-label">Receipt Condition</span>
                        <StatusBadge status={donation.deliveryCondition} />
                      </div>
                    )}
                    {donation.receiverName && (
                      <div className="donation-kv-row">
                        <span className="donation-kv-label">Received By</span>
                        <span className="donation-kv-value">{donation.receiverName}</span>
                      </div>
                    )}
                    {donation.deliveryNotes && (
                      <div className="donation-kv-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                        <span className="donation-kv-label">Receiving Note</span>
                        <span className="donation-kv-value">{donation.deliveryNotes}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : statusKey === 'ACCEPTED' ? (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '1rem',
                }}
              >
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                  No shipment details submitted yet
                </div>
                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '0.875rem', lineHeight: 1.5 }}>
                  Attach your courier tracking or drop-off details
                  {donation.dispatchDeadlineAt ? ` before ${formatDateTime(donation.dispatchDeadlineAt)}` : ''} so the NGO can keep your pledge reserved.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setDispatchOpen(true)}
                  style={{ background: '#7c3aed', borderColor: '#7c3aed' }}
                >
                  <MdLocalShipping /> Add Courier / Drop-off Details
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                <MdSchedule size={18} />
                <span>
                  {isTerminalNegative
                    ? 'No active shipment for this closed pledge.'
                    : 'Tracking and dispatch options unlock after the NGO accepts your pledge.'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Drop-off Address & NGO Contact */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Drop-off Address Card */}
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <MdLocationOn style={{ color: '#16a34a', fontSize: '1.2rem' }} />
              <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>Drop-off & Shipping Hub</h2>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid var(--border-subtle)',
                borderRadius: '12px',
                padding: '1rem 1.125rem',
                marginBottom: '1rem',
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                Destination Address
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                {deliveryAddress}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
              {donation.ngoDeliveryAddress && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCopy(donation.ngoDeliveryAddress, 'address', 'Delivery address')}
                >
                  {copiedKey === 'address' ? <MdCheck style={{ color: '#16a34a' }} /> : <MdContentCopy />}
                  {copiedKey === 'address' ? 'Copied' : 'Copy Address'}
                </button>
              )}

              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  <MdOpenInNew /> Open in Maps
                </a>
              )}
            </div>
          </div>

          {/* NGO Contact & Record Details Card */}
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <MdAccessTime style={{ color: '#0284c7', fontSize: '1.15rem' }} />
              <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>NGO Contact & Summary</h2>
            </div>

            <div className="donation-kv-list">
              {donation.ngoTitle && (
                <div className="donation-kv-row">
                  <span className="donation-kv-label">Relief Initiative</span>
                  <span className="donation-kv-value">{donation.ngoTitle}</span>
                </div>
              )}

              {donation.ngoContactEmail && (
                <div className="donation-kv-row">
                  <span className="donation-kv-label">NGO Email</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <a
                      href={`mailto:${donation.ngoContactEmail}`}
                      style={{ color: '#0284c7', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <MdEmail size={14} /> {donation.ngoContactEmail}
                    </a>
                    <button
                      type="button"
                      className="pin-copy-btn"
                      onClick={() => handleCopy(donation.ngoContactEmail, 'email', 'NGO email')}
                      title="Copy NGO email"
                      aria-label="Copy NGO email"
                      style={{ color: copiedKey === 'email' ? '#16a34a' : 'var(--text-muted)' }}
                    >
                      {copiedKey === 'email' ? <MdCheck size={14} /> : <MdContentCopy size={13} />}
                    </button>
                  </span>
                </div>
              )}

              {donation.ngoContactPhone && (
                <div className="donation-kv-row">
                  <span className="donation-kv-label">NGO Phone</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <a
                      href={`tel:${donation.ngoContactPhone}`}
                      style={{ color: 'var(--text-primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <MdPhone size={14} style={{ color: '#0284c7' }} /> {donation.ngoContactPhone}
                    </a>
                    <button
                      type="button"
                      className="pin-copy-btn"
                      onClick={() => handleCopy(donation.ngoContactPhone, 'phone', 'NGO phone')}
                      title="Copy NGO phone"
                      aria-label="Copy NGO phone"
                      style={{ color: copiedKey === 'phone' ? '#16a34a' : 'var(--text-muted)' }}
                    >
                      {copiedKey === 'phone' ? <MdCheck size={14} /> : <MdContentCopy size={13} />}
                    </button>
                  </span>
                </div>
              )}

              <div className="donation-kv-row">
                <span className="donation-kv-label">Pledged On</span>
                <span className="donation-kv-value">{formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}</span>
              </div>

              {donation.acceptedAt && (
                <div className="donation-kv-row">
                  <span className="donation-kv-label">Accepted On</span>
                  <span className="donation-kv-value">{formatDateTime(donation.acceptedAt)}</span>
                </div>
              )}

              {donation.deliveredAt && (
                <div className="donation-kv-row">
                  <span className="donation-kv-label">Delivered On</span>
                  <span className="donation-kv-value" style={{ color: '#15803d' }}>{formatDateTime(donation.deliveredAt)}</span>
                </div>
              )}

              <div className="donation-kv-row" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                <span className="donation-kv-label">Current Status</span>
                <StatusBadge status={donation.status} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div
        className="report-bottom-nav"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          paddingTop: '0.5rem',
        }}
      >
        <Link to="/donor/my-donations" className="btn btn-secondary btn-sm">
          <MdArrowBack /> All My Donations
        </Link>
        <Link to="/donor/browse-requests" className="btn btn-primary btn-sm">
          <MdVolunteerActivism /> Browse More NGO Requests
        </Link>
      </div>

      <DispatchModal
        donation={dispatchOpen ? donation : null}
        onClose={() => setDispatchOpen(false)}
        onSuccess={() => loadDonation({ silent: true })}
      />

      {/* Cancel Pledge Modal */}
      {cancelModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-pledge-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.55)',
            backdropFilter: 'blur(6px)',
            zIndex: 2100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => !cancelling && setCancelModalOpen(false)}
        >
          <div
            className="delivery-modal-inner"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: 'var(--radius-xl)',
              border: '1px solid var(--border-subtle)',
              padding: '1.75rem',
              width: '100%',
              maxWidth: '460px',
              boxShadow: '0 24px 64px rgba(15,23,42,0.22)',
              position: 'relative',
            }}
          >
            <button
              type="button"
              onClick={() => !cancelling && setCancelModalOpen(false)}
              aria-label="Close cancel modal"
              className="modal-close-btn"
            >
              <MdClose />
            </button>

            <h2 id="cancel-pledge-title" style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
              Cancel Donation Pledge
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.5 }}>
              Cancelling releases all <strong>{donation.quantity} units of {itemName}</strong> back to the NGO&apos;s open request so other donors can fulfill it.
            </p>

            <form onSubmit={handleCancelSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="cancel-reason-input">
                  Reason for cancellation (optional)
                </label>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  {CANCEL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`filter-pill-btn ${cancelReason === preset ? 'active' : ''}`}
                      onClick={() => setCancelReason(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  id="cancel-reason-input"
                  className="form-textarea"
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Share a brief reason for the NGO..."
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={cancelling}
                  onClick={() => setCancelModalOpen(false)}
                >
                  Keep Pledge
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={cancelling}
                  style={{ background: '#dc2626', borderColor: '#dc2626' }}
                >
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DonationDetails;
