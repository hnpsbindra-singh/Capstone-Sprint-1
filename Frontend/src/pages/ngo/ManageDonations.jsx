import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getAvailableDonations, acceptDonation, rejectDonation, deliverDonation } from '../../api/ngoApi';
import StatusBadge from '../../components/StatusBadge';
import DataTable, { DateTimeCell } from '../../components/DataTable';
import { formatDateTime, formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';
import toast from 'react-hot-toast';
import { 
  MdLocalShipping, 
  MdCheckCircle, 
  MdRefresh, 
  MdInventory,
  MdSearch,
  MdDownload,
  MdVpnKey,
  MdClose,
  MdAccessTime,
  MdCancel,
  MdWarning,
  MdPhone
} from 'react-icons/md';

const REJECT_PRESETS = [
  'Items did not match request specification',
  'Supplies arrived damaged or unusable',
  'Duplicate pledge / capacity already met',
  'Donor unresponsive or unverified dispatch',
];

const ManageDonations = () => {
  const { getUserId } = useAuth();

  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [lastFetched, setLastFetched] = useState(null);

  // Delivery Verification Modal State
  const [verifyModalDonation, setVerifyModalDonation] = useState(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [deliveredQuantity, setDeliveredQuantity] = useState('');
  const [deliveryCondition, setDeliveryCondition] = useState('INTACT');
  const [receiverName, setReceiverName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Reject Modal State
  const [rejectModalDonation, setRejectModalDonation] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  const fetchDonations = async () => {
    setLoading(true);
    try {
      const data = await getAvailableDonations();
      setDonations(sortByNewest(Array.isArray(data) ? data : [], ['donatedAt', 'createdAt', 'date']));
      setLastFetched(new Date());
    } catch (error) {
      console.error('Error fetching available donations:', error);
      toast.error('Failed to load donations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDonations();
  }, []);

  // Escape key & scroll lock for modals
  useEffect(() => {
    if (!verifyModalDonation && !rejectModalDonation) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!isVerifying) setVerifyModalDonation(null);
        if (!isRejecting) setRejectModalDonation(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [verifyModalDonation, rejectModalDonation, isVerifying, isRejecting]);

  const formatRelative = (date) => {
    if (!date) return '';
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    return diffH < 24 ? `${diffH}h ago` : `${Math.floor(diffH / 24)}d ago`;
  };

  const handleAccept = async (donationId) => {
    setActionLoading((prev) => ({ ...prev, [donationId]: 'accept' }));
    try {
      await acceptDonation(donationId);
      toast.success('Donation accepted successfully!');
      await fetchDonations();
    } catch (error) {
      console.error('Error accepting donation:', error);
      toast.error(error.response?.data?.message || 'Failed to accept donation');
    } finally {
      setActionLoading((prev) => ({ ...prev, [donationId]: null }));
    }
  };

  const openVerifyModal = (donation) => {
    setVerifyModalDonation(donation);
    setVerificationCode('');
    setDeliveredQuantity(String(donation.quantity || 1));
    setDeliveryCondition('INTACT');
    setReceiverName('');
    setDeliveryNotes('');
  };

  const openRejectModal = (donation) => {
    setRejectModalDonation(donation);
    setRejectReason('');
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectModalDonation) return;
    const cleanReason = rejectReason.trim();
    if (cleanReason.length < 3) {
      toast.error('Please enter a brief rejection reason (at least 3 characters).');
      return;
    }

    const donationId = rejectModalDonation.id || rejectModalDonation._id;
    setIsRejecting(true);
    try {
      await rejectDonation(donationId, cleanReason);
      toast.success('Donation rejected and quota released back to your request.');
      setRejectModalDonation(null);
      await fetchDonations();
    } catch (error) {
      console.error('Error rejecting donation:', error);
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Failed to reject donation');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!verifyModalDonation) return;

    const donationId = verifyModalDonation.id || verifyModalDonation._id;
    const cleanCode = verificationCode.trim();
    const pledgedQty = Number(verifyModalDonation.quantity) || 1;
    const parsedDelivered = Number(deliveredQuantity);

    if (!cleanCode) {
      toast.error('Please enter the 6-digit verification PIN provided by the donor.');
      return;
    }

    if (!Number.isInteger(parsedDelivered) || parsedDelivered < 1 || parsedDelivered > pledgedQty) {
      toast.error(`Delivered quantity must be a whole number between 1 and ${pledgedQty}.`);
      return;
    }

    setIsVerifying(true);
    try {
      await deliverDonation(donationId, {
        verificationCode: cleanCode,
        deliveredQuantity: parsedDelivered,
        deliveryCondition,
        receiverName: receiverName.trim(),
        deliveryNotes: deliveryNotes.trim(),
      });
      toast.success('Donation verified and officially marked as DELIVERED!');
      setVerifyModalDonation(null);
      await fetchDonations();
    } catch (error) {
      console.error('Error verifying delivery:', error);
      toast.error(error.response?.data?.message || error.response?.data?.error || 'Invalid verification PIN. Please re-check with donor/courier.');
      await fetchDonations();
    } finally {
      setIsVerifying(false);
    }
  };

  // CSV Export function
  const exportToCSV = () => {
    if (!donations || donations.length === 0) {
      toast.error('No donations available to export.');
      return;
    }
    const headers = ['Donation ID', 'Item Name', 'Quantity', 'Donor ID', 'Status', 'Donated At', 'Delivered At', 'Carrier', 'Tracking Number'];
    const rows = filteredDonations.map(d => [
      `"${d.id || d._id || ''}"`,
      `"${(d.itemName || '').replace(/"/g, '""')}"`,
      d.quantity || 0,
      `"${d.donorId || 'Anonymous'}"`,
      `"${d.status || 'PENDING'}"`,
      `"${formatRecordDateTime(d, ['donatedAt', 'createdAt', 'date'])}"`,
      `"${d.deliveredAt ? formatDateTime(d.deliveredAt) : ''}"`,
      `"${(d.carrier || '').replace(/"/g, '""')}"`,
      `"${(d.trackingNumber || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `NGO_Managed_Donations_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Donations CSV exported successfully!');
  };

  // Filter donations
  const filteredDonations = donations.filter(d => {
    const itemMatch = (d.itemName || '').toLowerCase().includes(searchTerm.toLowerCase());
    const donorMatch = String(d.donorId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const trackingMatch = String(d.trackingNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSearch = itemMatch || donorMatch || trackingMatch;

    const statusStr = (d.status || '').toString().toUpperCase();
    if (filterStatus !== 'ALL') return matchesSearch && statusStr === filterStatus;
    return matchesSearch;
  });

  return (
    <div className="page-container animate-fade-in-up">
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">Manage Donations</h1>
          <p className="page-subtitle">Review, accept, track shipments, and verify incoming relief supplies for your NGO</p>
          {lastFetched && (
            <div className="last-updated-badge" style={{ marginTop: '0.375rem' }}>
              <MdAccessTime size={12} /> Updated {formatRelative(lastFetched)}
            </div>
          )}
        </div>
        <div className="ngo-manage-header-actions" style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn-export-csv" onClick={exportToCSV} disabled={donations.length === 0}>
            <MdDownload /> Export CSV
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchDonations}
            disabled={loading}
            title="Refresh list"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
          >
            <MdRefresh style={{ fontSize: '1.2rem' }} />
            Refresh List
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      {!loading && donations.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search donations by item name, donor ID, or tracking number..."
              aria-label="Search incoming donations"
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
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)' }}>Status:</span>
            {['ALL', 'PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED'].map(status => (
              <button
                key={status}
                className={`filter-pill-btn ${filterStatus === status ? 'active' : ''}`}
                onClick={() => setFilterStatus(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="grid-3">
          {[1, 2, 3].map(n => (
            <div key={n} className="glass-card skeleton-card skeleton" />
          ))}
        </div>
      ) : (
        <DataTable
          columns={[
            {
              key: 'itemName',
              label: 'Item & Tracking',
              sortable: true,
              sortValue: (d) => d.itemName || '',
              minWidth: '210px',
              render: (d) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                  <div className="dt-icon-box" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
                    <MdInventory />
                  </div>
                  <div className="dt-cell-stack">
                    <span className="dt-cell-primary">{d.itemName || 'N/A'}</span>
                    <span className="dt-cell-secondary">Donor: {d.donorId || 'Anonymous'}</span>
                    {d.donorContactPhone ? (
                      <a
                        href={`tel:${d.donorContactPhone}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          color: '#0369a1',
                          textDecoration: 'none',
                          marginTop: '2px',
                          minHeight: 'unset',
                          overflowWrap: 'anywhere',
                        }}
                        title="Call donor"
                      >
                        <MdPhone size={12} style={{ flexShrink: 0 }} />
                        <span>{d.donorContactPhone}</span>
                      </a>
                    ) : (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        Phone: Not provided
                      </span>
                    )}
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
              width: '85px',
              render: (d) => <span className="dt-num" style={{ color: '#0284c7' }}>{d.quantity}</span>,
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
              key: 'donatedAt',
              label: 'Donated At',
              sortable: true,
              defaultDir: 'desc',
              sortValue: (d) => getRecordTimestampMs(d, ['donatedAt', 'createdAt', 'date']),
              width: '145px',
              render: (d) => <DateTimeCell record={d} keys={['donatedAt', 'createdAt', 'date']} />,
            },
            {
              key: 'shipment',
              label: 'Shipment / Tracking',
              minWidth: '175px',
              render: (d) =>
                d.carrier || d.trackingNumber ? (
                  <div style={{ fontSize: '0.76rem', color: '#5b21b6', background: '#f5f3ff', border: '1px solid #ddd6fe', padding: '3px 8px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <MdLocalShipping size={13} style={{ color: '#7c3aed' }} />
                    <span>
                      <strong>{d.carrier || 'Courier'}</strong>
                      {d.trackingNumber ? ` (#${d.trackingNumber})` : ''}
                    </span>
                  </div>
                ) : (
                  <span className="dt-muted">Pending Dispatch</span>
                ),
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              width: '260px',
              render: (donation) => {
                const donationId = donation.id || donation._id;
                const isAccepting = actionLoading[donationId] === 'accept';
                const statusStr = (donation.status || '').toString().toUpperCase();
                const canRejectBeforeOtp = ['PENDING', 'ACCEPTED', 'DISPATCHED'].includes(statusStr);
                return (
                  <div className="dt-action-group">
                    {statusStr === 'PENDING' && (
                      <button
                        type="button"
                        className="dt-action-btn dt-action-primary"
                        onClick={() => handleAccept(donationId)}
                        disabled={Boolean(actionLoading[donationId])}
                      >
                        {isAccepting ? (
                          <div className="spinner" style={{ width: '12px', height: '12px', borderWidth: '2px' }} />
                        ) : (
                          <MdCheckCircle size={14} />
                        )}
                        Accept
                      </button>
                    )}

                    {(statusStr === 'ACCEPTED' || statusStr === 'DISPATCHED') && (
                      <button
                        type="button"
                        className="dt-action-btn dt-action-success"
                        onClick={() => openVerifyModal(donation)}
                      >
                        <MdCheckCircle size={14} /> Verify & Receive
                      </button>
                    )}

                    {canRejectBeforeOtp && (
                      <button
                        type="button"
                        className="dt-action-btn dt-action-danger"
                        onClick={() => openRejectModal(donation)}
                        disabled={Boolean(actionLoading[donationId])}
                        title="Reject anytime before OTP verification"
                      >
                        <MdCancel size={14} /> Reject
                      </button>
                    )}

                    {statusStr === 'DELIVERED' && (
                      <span style={{ color: '#059669', fontSize: '0.78rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MdCheckCircle size={15} /> Verified ({donation.deliveredQuantity ?? donation.quantity}/{donation.quantity})
                      </span>
                    )}

                    {['REJECTED', 'CANCELLED', 'EXPIRED'].includes(statusStr) && donation.statusReason && (
                      <span className="dt-muted" style={{ fontSize: '0.74rem', maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={donation.statusReason}>
                        {donation.statusReason}
                      </span>
                    )}
                  </div>
                );
              },
            },
          ]}
          data={filteredDonations}
          rowKey={(d, idx) => d.id || d._id || idx}
          recordLabel="donations"
          defaultSortKey="donatedAt"
          defaultSortDir="desc"
          emptyState={
            <div className="glass-card empty-state">
              <div className="empty-state-icon">
                <MdLocalShipping />
              </div>
              <h3 className="empty-state-text">
                {donations.length === 0 ? 'No Donations Available' : 'No donations matching search filter'}
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9375rem' }}>
                {donations.length === 0
                  ? 'There are currently no active or pending donations assigned to your requests.'
                  : 'Try clearing your search query or filter pills.'}
              </p>
            </div>
          }
          renderMobileCard={(donation) => {
            const donationId = donation.id || donation._id;
            const isAccepting = actionLoading[donationId] === 'accept';
            const statusStr = (donation.status || '').toString().toUpperCase();

            return (
              <div key={donationId} className="admin-donation-card">
                <div className="admin-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
                    <MdInventory style={{ color: '#0284c7', fontSize: '1.1rem', flexShrink: 0 }} />
                    <div className="admin-card-title">{donation.itemName || 'N/A'}</div>
                  </div>
                  <StatusBadge status={donation.status} />
                </div>

                <div className="admin-card-meta">
                  <span>Qty: <strong style={{ color: '#0284c7' }}>{donation.quantity}</strong></span>
                  <span className="admin-card-id">Donor: {donation.donorId || 'Anonymous'}</span>
                </div>
                {donation.donorContactPhone ? (
                  <a
                    href={`tel:${donation.donorContactPhone}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#0369a1',
                      background: 'rgba(2, 132, 199, 0.08)',
                      border: '1px solid rgba(2, 132, 199, 0.2)',
                      padding: '4px 9px',
                      borderRadius: '6px',
                      alignSelf: 'flex-start',
                      textDecoration: 'none',
                      minHeight: 'unset',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    <MdPhone size={13} style={{ flexShrink: 0 }} />
                    <span>{donation.donorContactPhone}</span>
                  </a>
                ) : (
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MdPhone size={13} style={{ opacity: 0.6 }} />
                    <span>Donor Phone: Not provided</span>
                  </div>
                )}
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <MdAccessTime size={13} style={{ color: '#0284c7' }} />
                  <span>{formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}</span>
                </div>

                {donation.carrier || donation.trackingNumber ? (
                  <div style={{ fontSize: '0.78rem', color: '#5b21b6', background: 'rgba(124, 58, 237, 0.08)', padding: '4px 8px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px', alignSelf: 'flex-start' }}>
                    <MdLocalShipping size={13} style={{ color: '#7c3aed' }} />
                    <span><strong>{donation.carrier || 'Courier'}</strong> {donation.trackingNumber ? `(#${donation.trackingNumber})` : ''}</span>
                  </div>
                ) : (
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Pending Dispatch</span>
                )}

                <div className="admin-card-footer">
                  {statusStr === 'PENDING' && (
                    <button
                      type="button"
                      className="dt-action-btn dt-action-primary"
                      onClick={() => handleAccept(donationId)}
                      disabled={Boolean(actionLoading[donationId])}
                      style={{ width: '100%', justifyContent: 'center', padding: '8px 12px' }}
                    >
                      {isAccepting ? <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }} /> : <MdCheckCircle size={15} />}
                      Accept Donation
                    </button>
                  )}

                  {(statusStr === 'ACCEPTED' || statusStr === 'DISPATCHED') && (
                    <button
                      type="button"
                      className="dt-action-btn dt-action-success"
                      onClick={() => openVerifyModal(donation)}
                      style={{ width: '100%', justifyContent: 'center', padding: '8px 12px' }}
                    >
                      <MdCheckCircle size={15} /> Verify & Receive
                    </button>
                  )}

                  {['PENDING', 'ACCEPTED', 'DISPATCHED'].includes(statusStr) && (
                    <button
                      type="button"
                      className="dt-action-btn dt-action-danger"
                      onClick={() => openRejectModal(donation)}
                      disabled={Boolean(actionLoading[donationId])}
                      style={{ width: '100%', justifyContent: 'center', padding: '8px 12px' }}
                    >
                      <MdCancel size={15} /> Reject Donation
                    </button>
                  )}

                  {statusStr === 'DELIVERED' && (
                    <span style={{ color: '#059669', fontSize: '0.8125rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem', width: '100%', justifyContent: 'center', padding: '4px 0' }}>
                      <MdCheckCircle /> Delivered ({donation.deliveredQuantity ?? donation.quantity}/{donation.quantity})
                    </span>
                  )}
                </div>
              </div>
            );
          }}
        />
      )}

      {/* ── Delivery Verification Modal ── */}
      {verifyModalDonation && (
        <div
          role="dialog" aria-modal="true"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(6px)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => !isVerifying && setVerifyModalDonation(null)}
        >
          <div
            className="delivery-modal-inner"
            onClick={e => e.stopPropagation()}
            style={{ background: '#ffffff', borderRadius: 'var(--radius-xl)', padding: '2rem', width: '100%', maxWidth: '460px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(15,23,42,0.25)', position: 'relative', animation: 'fadeInScale 0.2s ease' }}
          >
            <button
              type="button"
              onClick={() => !isVerifying && setVerifyModalDonation(null)}
              aria-label="Close delivery verification modal"
              className="modal-close-btn"
            >
              <MdClose />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(5, 150, 105, 0.1)', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', flexShrink: 0 }}>
                <MdCheckCircle />
              </div>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  Verify Delivery Receipt
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Item: {verifyModalDonation.quantity}x {verifyModalDonation.itemName}
                </p>
              </div>
            </div>

            {/* Shipment details summary */}
            <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.875rem', marginBottom: '1.25rem', fontSize: '0.8125rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Donor:</span>
                <strong>{verifyModalDonation.donorId || 'Anonymous'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Donor Mobile:</span>
                {verifyModalDonation.donorContactPhone ? (
                  <a
                    href={`tel:${verifyModalDonation.donorContactPhone}`}
                    style={{ fontWeight: 700, color: '#0369a1', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: 'unset' }}
                  >
                    <MdPhone size={13} /> {verifyModalDonation.donorContactPhone}
                  </a>
                ) : (
                  <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Not provided</span>
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Donated At:</span>
                <strong>{formatRecordDateTime(verifyModalDonation, ['donatedAt', 'createdAt', 'date'])}</strong>
              </div>
              {verifyModalDonation.dispatchedAt && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Dispatched At:</span>
                  <strong>{formatDateTime(verifyModalDonation.dispatchedAt)}</strong>
                </div>
              )}
              {verifyModalDonation.carrier && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Carrier / Method:</span>
                  <strong>{verifyModalDonation.carrier} ({verifyModalDonation.deliveryMethod || 'COURIER'})</strong>
                </div>
              )}
              {verifyModalDonation.trackingNumber && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Tracking Number:</span>
                  <strong style={{ fontFamily: 'monospace' }}>{verifyModalDonation.trackingNumber}</strong>
                </div>
              )}
            </div>

            <form onSubmit={handleVerifySubmit}>
              {verifyModalDonation.pinLockedUntil && verifyModalDonation.pinLockedUntil > Date.now() && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.75rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MdWarning size={16} /> PIN verification is locked until {formatDateTime(verifyModalDonation.pinLockedUntil)} after 5 failed tries.
                </div>
              )}

              {Number(verifyModalDonation.pinAttempts) > 0 && !(verifyModalDonation.pinLockedUntil > Date.now()) && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '0.625rem 0.75rem', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 600, marginBottom: '1rem' }}>
                  {5 - Number(verifyModalDonation.pinAttempts)} PIN attempt(s) remaining before temporary lockout.
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="verify-pin-input">
                  Enter 6-Digit Delivery Handoff PIN <span style={{ color: 'var(--color-critical)' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <MdVpnKey style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '1.2rem' }} />
                  <input
                    id="verify-pin-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    placeholder="e.g. 549201"
                    aria-label="6-digit delivery handoff PIN"
                    value={verificationCode}
                    onChange={e => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                    style={{
                      width: '100%',
                      padding: '0.75rem 1rem 0.75rem 2.75rem',
                      borderRadius: '10px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '1.25rem',
                      fontFamily: "'JetBrains Mono', monospace",
                      fontWeight: 800,
                      letterSpacing: '4px',
                      textAlign: 'center',
                      background: '#f8fafc',
                      color: 'var(--text-primary)'
                    }}
                    required
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="verify-delivered-qty">
                    Received Qty (Max {verifyModalDonation.quantity})
                  </label>
                  <input
                    id="verify-delivered-qty"
                    type="number"
                    min="1"
                    max={verifyModalDonation.quantity}
                    step="1"
                    className="form-input"
                    value={deliveredQuantity}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDeliveredQuantity(val);
                      const num = Number(val);
                      if (num > 0 && num < Number(verifyModalDonation.quantity)) {
                        setDeliveryCondition('PARTIAL');
                      } else if (num === Number(verifyModalDonation.quantity) && deliveryCondition === 'PARTIAL') {
                        setDeliveryCondition('INTACT');
                      }
                    }}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="verify-condition">
                    Condition
                  </label>
                  <select
                    id="verify-condition"
                    className="form-select"
                    value={deliveryCondition}
                    onChange={(e) => setDeliveryCondition(e.target.value)}
                  >
                    <option value="INTACT">Intact (Full Condition)</option>
                    <option value="PARTIAL">Partial Delivery</option>
                    <option value="DAMAGED">Partially Damaged</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="verify-receiver">
                  Received By (Staff / Volunteer Name)
                </label>
                <input
                  id="verify-receiver"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Rajesh Verma (Sector 4 Camp Lead)"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="form-label" htmlFor="verify-notes">
                  Handoff / Condition Notes (Optional)
                </label>
                <input
                  id="verify-notes"
                  type="text"
                  className="form-input"
                  placeholder="Any count discrepancies or inspection notes..."
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isVerifying}
                  onClick={() => setVerifyModalDonation(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success"
                  disabled={isVerifying || (verifyModalDonation.pinLockedUntil && verifyModalDonation.pinLockedUntil > Date.now())}
                  style={{ background: '#059669', borderColor: '#059669', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  {isVerifying ? 'Verifying...' : 'Verify & Mark Delivered'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Reject Donation Modal (Available anytime before OTP verification) ── */}
      {rejectModalDonation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-donation-title"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(6px)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => !isRejecting && setRejectModalDonation(null)}
        >
          <div
            className="delivery-modal-inner"
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#ffffff', borderRadius: 'var(--radius-xl)', border: '1px solid var(--border-subtle)', padding: '1.75rem', width: '100%', maxWidth: '470px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(15,23,42,0.25)', position: 'relative' }}
          >
            <button
              type="button"
              onClick={() => !isRejecting && setRejectModalDonation(null)}
              aria-label="Close reject donation modal"
              className="modal-close-btn"
            >
              <MdClose />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.35rem', flexShrink: 0 }}>
                <MdCancel />
              </div>
              <div>
                <h2 id="reject-donation-title" style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  Reject Donation
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {rejectModalDonation.quantity}x {rejectModalDonation.itemName} &middot; Status: {rejectModalDonation.status}
                </p>
              </div>
            </div>

            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '0.75rem 0.875rem', fontSize: '0.8rem', color: '#991b1b', lineHeight: 1.45, marginBottom: '1rem' }}>
              Because OTP verification has not been completed yet, rejecting this donation will mark it <strong>REJECTED</strong>, notify the donor, and release all {rejectModalDonation.quantity} units back to your open request.
            </div>

            <form onSubmit={handleRejectSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="reject-reason-input">
                  Rejection Reason <span style={{ color: 'var(--color-critical)' }}>*</span>
                </label>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  {REJECT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`filter-pill-btn ${rejectReason === preset ? 'active' : ''}`}
                      onClick={() => setRejectReason(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  id="reject-reason-input"
                  className="form-textarea"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Explain why this donation cannot be accepted/verified..."
                  autoFocus
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isRejecting}
                  onClick={() => setRejectModalDonation(null)}
                >
                  Keep Donation
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isRejecting || rejectReason.trim().length < 3}
                  style={{ background: '#dc2626', borderColor: '#dc2626' }}
                >
                  {isRejecting ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageDonations;
