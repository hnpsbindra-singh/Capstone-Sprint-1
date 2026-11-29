import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getMyDonations } from '../../api/donorApi';
import StatusBadge from '../../components/StatusBadge';
import DispatchModal from '../../components/DispatchModal';
import DataTable, { DateTimeCell } from '../../components/DataTable';
import { formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';
import toast from 'react-hot-toast';
import {
  MdVolunteerActivism, MdInventory, MdSearch, MdDownload, MdRefresh,
  MdAccessTime, MdLocationOn, MdClose, MdLocalShipping,
  MdVpnKey, MdContentCopy, MdCheck
} from 'react-icons/md';

const MyDonations = () => {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [lastFetched, setLastFetched] = useState(null);

  const [dispatchModalDonation, setDispatchModalDonation] = useState(null);
  const [copiedPinId, setCopiedPinId] = useState(null);

  const fetchDonations = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMyDonations();
      setDonations(sortByNewest(Array.isArray(data) ? data : data?.data || [], ['donatedAt', 'createdAt', 'date']));
      setLastFetched(new Date());
    } catch (error) {
      console.error('Error fetching my donations:', error);
      toast.error('Failed to load your donations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchDonations(); }, [fetchDonations]);

  const formatRelative = (date) => {
    if (!date) return '';
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h ago`;
    return `${Math.floor(diffH / 24)}d ago`;
  };

  const copyPin = (pin, donationId) => {
    if (!pin) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(String(pin))
        .then(() => {
          setCopiedPinId(donationId);
          toast.success(`Handoff PIN ${pin} copied to clipboard!`);
          setTimeout(() => setCopiedPinId(null), 2500);
        })
        .catch(() => {
          toast.error('Unable to copy PIN automatically');
        });
    }
  };

  const exportToCSV = () => {
    if (!donations.length) { toast.error('No donations to export.'); return; }
    const headers = ['Item Name', 'Quantity', 'Status', 'Verification PIN', 'Delivery Method', 'Carrier', 'Tracking Number', 'Donated At', 'Drop-off Address', 'NGO Email'];
    const rows = filtered.map(d => [
      `"${(d.itemName || d.item || '').replace(/"/g, '""')}"`,
      d.quantity || 0,
      `"${d.status || 'PENDING'}"`,
      `"${d.verificationCode || ''}"`,
      `"${d.deliveryMethod || ''}"`,
      `"${(d.carrier || '').replace(/"/g, '""')}"`,
      `"${(d.trackingNumber || '').replace(/"/g, '""')}"`,
      `"${formatRecordDateTime(d, ['donatedAt', 'createdAt', 'date'])}"`,
      `"${(d.ngoDeliveryAddress || '').replace(/"/g, '""')}"`,
      `"${d.ngoContactEmail || ''}"`
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const a = Object.assign(document.createElement('a'), { href: encodeURI(csv), download: `My_Donations_${new Date().toISOString().slice(0,10)}.csv` });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast.success('Donations CSV exported successfully!');
  };

  const filtered = donations.filter(d => {
    const itemMatch = (d.itemName || d.item || '').toLowerCase().includes(searchTerm.toLowerCase());
    const statusStr = (d.status || '').toString().toUpperCase();
    if (filterStatus !== 'ALL') return itemMatch && statusStr === filterStatus;
    return itemMatch;
  });

  return (
    <div className="page-container animate-fade-in-up">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">My Donations</h1>
          <p className="page-subtitle">View history, status, dispatch shipments, and track drop-off instructions for your relief supplies.</p>
          {lastFetched && (
            <div className="last-updated-badge" style={{ marginTop: '0.375rem' }}>
              <MdAccessTime size={12} />
              Updated {formatRelative(lastFetched)}
            </div>
          )}
        </div>
        <div className="my-reports-header-actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div className="tooltip-wrap" data-tip="Export visible donations as CSV">
            <button className="btn-export-csv" onClick={exportToCSV} disabled={donations.length === 0}>
              <MdDownload /> Export CSV
            </button>
          </div>
          <div className="tooltip-wrap" data-tip="Reload donations from server">
            <button className="btn btn-secondary" onClick={fetchDonations} disabled={loading}>
              <MdRefresh /> Refresh
            </button>
          </div>
        </div>
      </div>

      {!loading && donations.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search donations by item name..."
              aria-label="Search donations"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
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
              <button key={status} className={`filter-pill-btn ${filterStatus === status ? 'active' : ''}`} onClick={() => setFilterStatus(status)}>{status}</button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid-3">
          {[1,2,3].map(n => <div key={n} className="glass-card skeleton-card skeleton" />)}
        </div>
      ) : (
        <DataTable
          columns={[
            {
              key: 'itemName',
              label: 'Item & Shipment',
              sortable: true,
              sortValue: (d) => d.itemName || d.item || '',
              minWidth: '210px',
              render: (donation) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                  <div className="dt-icon-box" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
                    <MdInventory />
                  </div>
                  <div className="dt-cell-stack">
                    <span className="dt-cell-primary">{donation.itemName || donation.item || 'Relief Item'}</span>
                    {donation.carrier && donation.trackingNumber ? (
                      <span className="dt-cell-secondary" style={{ color: '#7c3aed', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <MdLocalShipping size={12} /> {donation.carrier}: #{donation.trackingNumber}
                      </span>
                    ) : donation.ngoTitle ? (
                      <span className="dt-cell-secondary">{donation.ngoTitle}</span>
                    ) : null}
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
              key: 'verificationCode',
              label: 'Delivery PIN',
              width: '140px',
              render: (donation, index) => {
                const donationId = donation.id || donation.donationId || donation._id || index;
                const statusStr = (donation.status || '').toString().toUpperCase();
                const isCopied = copiedPinId === donationId;
                const showPin = ['ACCEPTED', 'DISPATCHED', 'DELIVERED'].includes(statusStr) && Boolean(donation.verificationCode);
                return showPin ? (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '3px 8px', borderRadius: '6px' }}>
                    <MdVpnKey size={13} style={{ color: '#0284c7' }} />
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: '0.8rem', letterSpacing: '1px', color: '#0f172a' }}>
                      {donation.verificationCode}
                    </span>
                    <button
                      type="button"
                      className="pin-copy-btn"
                      onClick={() => copyPin(donation.verificationCode, donationId)}
                      title="Copy 6-digit PIN"
                      aria-label="Copy 6-digit PIN"
                      style={{ color: isCopied ? '#16a34a' : '#64748b' }}
                    >
                      {isCopied ? <MdCheck size={13} /> : <MdContentCopy size={12} />}
                    </button>
                  </div>
                ) : (
                  <span className="dt-muted" style={{ fontSize: '0.75rem' }}>
                    {statusStr === 'PENDING' ? 'On Accept' : '—'}
                  </span>
                );
              },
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
              key: 'actions',
              label: 'Actions',
              align: 'right',
              width: '215px',
              render: (donation) => {
                const statusStr = (donation.status || '').toString().toUpperCase();
                const donationId = donation.id || donation._id || donation.donationId || '';
                return (
                  <div className="dt-action-group">
                    {(statusStr === 'ACCEPTED' || statusStr === 'DISPATCHED') && (
                      <button
                        type="button"
                        className="dt-action-btn dt-action-violet"
                        onClick={() => setDispatchModalDonation(donation)}
                      >
                        <MdLocalShipping size={13} /> {statusStr === 'DISPATCHED' ? 'Tracking' : 'Dispatch'}
                      </button>
                    )}
                    <Link
                      to={`/donor/donation-details?id=${donationId}`}
                      state={{ donation }}
                      className="dt-action-btn"
                    >
                      <MdLocationOn size={14} style={{ color: '#0284c7' }} /> Details
                    </Link>
                  </div>
                );
              },
            },
          ]}
          data={filtered}
          rowKey={(d, idx) => d.id || d.donationId || d._id || idx}
          recordLabel="donations"
          defaultSortKey="donatedAt"
          defaultSortDir="desc"
          defaultPageSize={8}
          emptyState={
            <div className="glass-card empty-state">
              <MdVolunteerActivism className="empty-state-icon" />
              <div className="empty-state-text">{donations.length === 0 ? 'No Donations Found' : 'No matching donations found'}</div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                {donations.length === 0 ? "You haven't made any donations yet. Browse NGO requests to contribute relief supplies!" : 'Try clearing your search query or filter pills.'}
              </p>
            </div>
          }
          renderMobileCard={(donation, index) => {
            const donationId = donation.id || donation.donationId || donation._id || index;
            const statusStr = (donation.status || '').toString().toUpperCase();
            const isCopied = copiedPinId === donationId;

            return (
              <div key={donationId} className="admin-donation-card">
                <div className="admin-card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0, flex: 1 }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(2, 132, 199, 0.12)', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', flexShrink: 0 }}>
                      <MdInventory />
                    </div>
                    <div className="admin-card-title">{donation.itemName || donation.item || 'Relief Item'}</div>
                  </div>
                  <StatusBadge status={donation.status} />
                </div>

                <div className="admin-card-meta">
                  <span>Qty: <strong style={{ color: '#0284c7' }}>{donation.quantity}</strong></span>
                  <span>{formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}</span>
                </div>

                {donation.carrier && donation.trackingNumber && (
                  <div style={{ fontSize: '0.75rem', color: '#7c3aed', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MdLocalShipping size={12} /> {donation.carrier}: #{donation.trackingNumber}
                  </div>
                )}

                {['ACCEPTED', 'DISPATCHED', 'DELIVERED'].includes(statusStr) && donation.verificationCode && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(2, 132, 199, 0.08)', padding: '4px 8px', borderRadius: '6px', alignSelf: 'flex-start' }}>
                    <MdVpnKey size={14} style={{ color: '#0284c7' }} />
                    <span className="pin-display" style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.875rem', letterSpacing: '1px', color: 'var(--text-primary)' }}>
                      PIN: {donation.verificationCode}
                    </span>
                    <button
                      type="button"
                      className="pin-copy-btn"
                      onClick={() => copyPin(donation.verificationCode, donationId)}
                      title="Copy 6-digit PIN"
                      aria-label="Copy 6-digit PIN"
                      style={{ color: isCopied ? '#16a34a' : 'var(--text-muted)' }}
                    >
                      {isCopied ? <MdCheck size={14} /> : <MdContentCopy size={13} />}
                    </button>
                  </div>
                )}

                <div className="admin-card-footer my-donation-card-footer">
                  {(statusStr === 'ACCEPTED' || statusStr === 'DISPATCHED') && (
                    <button
                      type="button"
                      className="dt-action-btn dt-action-violet"
                      style={{ width: '100%', justifyContent: 'center', padding: '8px 12px' }}
                      onClick={() => setDispatchModalDonation(donation)}
                    >
                      <MdLocalShipping /> {statusStr === 'DISPATCHED' ? 'Update Tracking' : 'Dispatch / Track'}
                    </button>
                  )}

                  <Link
                    to={`/donor/donation-details?id=${donationId}`}
                    state={{ donation }}
                    className="dt-action-btn"
                    style={{ width: '100%', justifyContent: 'center', padding: '8px 12px' }}
                  >
                    <MdLocationOn style={{ color: '#0284c7' }} /> Details & Drop-off
                  </Link>
                </div>
              </div>
            );
          }}
        />
      )}

      <DispatchModal
        donation={dispatchModalDonation}
        onClose={() => setDispatchModalDonation(null)}
        onSuccess={fetchDonations}
      />
    </div>
  );
};

export default MyDonations;
