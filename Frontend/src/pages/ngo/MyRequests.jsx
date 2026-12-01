import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getMyRequests, increaseRequestRequirement } from '../../api/ngoApi';
import StatusBadge from '../../components/StatusBadge';
import { formatRecordDateTime, sortByNewest } from '../../utils/dateUtils';
import { resolveRequestUrgency } from '../../utils/urgencyUtils';
import toast from 'react-hot-toast';
import { MdInventory, MdAddCircle, MdRefresh, MdLocationOn, MdEmail, MdAccessTime, MdSearch, MdClose, MdTrendingUp, MdInfo, MdDownload } from 'react-icons/md';

const MyRequests = () => {
  const navigate = useNavigate();
  const { getUserId } = useAuth();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [lastFetched, setLastFetched] = useState(null);

  // Increase requirement modal state
  const [editingRequest, setEditingRequest] = useState(null);
  const [additionalQty, setAdditionalQty] = useState('50');
  const [updatingReq, setUpdatingReq] = useState(false);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const data = await getMyRequests();
      setRequests(sortByNewest(Array.isArray(data) ? data : [], ['createdAt', 'updatedAt', 'date']));
      setLastFetched(new Date());
    } catch (error) {
      console.error('Error loading my requests:', error);
      toast.error('Failed to load your resource requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [getUserId]);

  useEffect(() => {
    if (!editingRequest) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !updatingReq) setEditingRequest(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [editingRequest, updatingReq]);

  const openIncreaseModal = (req) => {
    setEditingRequest(req);
    setAdditionalQty('50');
  };

  const handleIncreaseSubmit = async (e) => {
    e.preventDefault();
    if (!editingRequest) return;
    const parsedAdd = Number(additionalQty);
    if (!Number.isInteger(parsedAdd) || parsedAdd <= 0) {
      toast.error('Please enter a positive whole number of additional units.');
      return;
    }

    const reqId = editingRequest.id || editingRequest._id;
    try {
      setUpdatingReq(true);
      const updated = await increaseRequestRequirement(reqId, { additionalQuantity: parsedAdd });
      setRequests((prev) =>
        prev.map((item) => ((item.id || item._id) === reqId ? { ...item, ...updated } : item))
      );
      toast.success(
        `Requirement increased to ${updated.quantityNeeded} units — request is now OPEN for donors.`
      );
      setEditingRequest(null);
    } catch (err) {
      console.error('Error increasing requirement:', err);
      toast.error(err.response?.data?.message || err.response?.data?.error || 'Failed to update requirement');
    } finally {
      setUpdatingReq(false);
    }
  };

  const formatRelative = (date) => {
    if (!date) return '';
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    return diffH < 24 ? `${diffH}h ago` : `${Math.floor(diffH / 24)}d ago`;
  };

  const filteredRequests = requests.filter((req) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (req.title || '').toLowerCase().includes(q) ||
      (req.description || '').toLowerCase().includes(q) ||
      (req.resourceNeeded || '').toLowerCase().includes(q) ||
      (req.deliveryAddress || '').toLowerCase().includes(q);
    const needed = req.quantityNeeded || 1;
    const received = req.quantityReceived || 0;
    const isFulfilled = received >= needed || (req.status || '').toUpperCase() === 'COMPLETED';
    if (filterStatus === 'OPEN') return matchesSearch && !isFulfilled;
    if (filterStatus === 'COMPLETED') return matchesSearch && isFulfilled;
    return matchesSearch;
  });

  const exportToCSV = () => {
    if (!filteredRequests.length) {
      toast.error('No resource requests available to export.');
      return;
    }
    const headers = ['Request ID', 'Title', 'Resource Needed', 'Urgency', 'Needed Qty', 'Received Qty', 'Committed Qty', 'Pending Review Qty', 'Status', 'Drop-off Address', 'Created At'];
    const rows = filteredRequests.map((r) => {
      const urg = resolveRequestUrgency(r).label;
      return [
        `"${r.id || r._id || ''}"`,
        `"${(r.title || '').replace(/"/g, '""')}"`,
        `"${(r.resourceNeeded || '').replace(/"/g, '""')}"`,
        `"${urg}"`,
        Number(r.quantityNeeded) || 0,
        Number(r.quantityReceived) || 0,
        Number(r.quantityCommitted) || 0,
        Number(r.quantityPledged) || 0,
        `"${r.status || 'OPEN'}"`,
        `"${(r.deliveryAddress || '').replace(/"/g, '""')}"`,
        `"${formatRecordDateTime(r, ['createdAt', 'updatedAt', 'date'])}"`,
      ];
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const a = document.createElement('a');
    a.setAttribute('href', encodeURI(csv));
    a.setAttribute('download', `NGO_My_Requests_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Requests CSV exported successfully!');
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="skeleton skeleton-title" style={{ width: '240px', height: '2rem' }} />
          <div className="skeleton skeleton-text" style={{ width: '360px', maxWidth: '100%' }} />
        </div>
        <div className="grid-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="glass-card skeleton-card skeleton" style={{ height: '220px' }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="page-container animate-fade-in-up">
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">My Resource Requests</h1>
          <p className="page-subtitle">Track the status and progress of relief supplies requested by your organization</p>
          {lastFetched && (
            <div className="last-updated-badge" style={{ marginTop: '0.375rem' }}>
              <MdAccessTime size={12} /> Updated {formatRelative(lastFetched)}
            </div>
          )}
        </div>
        <div className="ngo-manage-header-actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-export-csv"
            onClick={exportToCSV}
            disabled={filteredRequests.length === 0}
          >
            <MdDownload /> Export CSV
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchRequests}
            title="Refresh list"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
          >
            <MdRefresh style={{ fontSize: '1.2rem' }} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/ngo/create-request')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <MdAddCircle style={{ fontSize: '1.25rem' }} />
            New Request
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      {requests.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search requests by title, resource, or drop-off address..."
              aria-label="Search resource requests"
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
            {['ALL', 'OPEN', 'COMPLETED'].map((status) => (
              <button
                key={status}
                type="button"
                className={`filter-pill-btn ${filterStatus === status ? 'active' : ''}`}
                onClick={() => setFilterStatus(status)}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content / List */}
      {filteredRequests.length === 0 ? (
        <div className="glass-card empty-state">
          <div className="empty-state-icon">
            <MdInventory />
          </div>
          <h3 className="empty-state-text">
            {requests.length === 0 ? 'No Resource Requests Found' : 'No matching requests found'}
          </h3>
          <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem', fontSize: '0.9375rem' }}>
            {requests.length === 0
              ? 'You have not submitted any relief resource requests yet.'
              : 'Try clearing your search query or status filter.'}
          </p>
          {requests.length === 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/ngo/create-request')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <MdAddCircle style={{ fontSize: '1.25rem' }} />
              Create Request
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => { setSearchTerm(''); setFilterStatus('ALL'); }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid-2 stagger">
          {filteredRequests.map((req) => {
            const needed = req.quantityNeeded || 1;
            const received = req.quantityReceived || 0;
            const percentage = Math.min(100, Math.round((received / needed) * 100));
            const isFulfilled = received >= needed || (req.status || '').toUpperCase() === 'COMPLETED';
            const urgency = resolveRequestUrgency(req);

            return (
              <div key={req.id || req._id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  {/* Top Bar: Title, Urgency & Status */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3, wordBreak: 'break-word', overflowWrap: 'anywhere', flex: '1 1 180px' }}>
                      {req.title}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: urgency.color, background: urgency.bg, border: `1px solid ${urgency.border}`, padding: '2px 8px', borderRadius: '9999px' }}>
                        {urgency.label}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                  </div>

                  {/* Description */}
                  {req.description && (
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.5, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      {req.description}
                    </p>
                  )}

                  {/* Details Badge / Info */}
                  <div className="ngo-req-card-stats" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem', fontSize: '0.875rem' }}>
                    <div style={{ background: 'rgba(255, 255, 255, 0.04)', padding: '0.375rem 0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Resource: </span>
                      <strong style={{ color: 'var(--accent-blue)' }}>{req.resourceNeeded}</strong>
                    </div>
                  </div>

                  {/* Drop-off & Contact Details */}
                  {req.deliveryAddress && (
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '0.8rem', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-subtle)', marginBottom: '0.75rem' }}>
                      <MdLocationOn style={{ color: 'var(--accent-ocean)', fontSize: '1rem', flexShrink: 0, marginTop: '1px' }} />
                      <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}><strong>Drop-off Address:</strong> {req.deliveryAddress}</span>
                    </div>
                  )}

                  {req.contactEmail && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                      <MdEmail style={{ color: 'var(--accent-ocean)' }} />
                      <span>{req.contactEmail}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                    <MdAccessTime style={{ color: 'var(--accent-ocean)' }} />
                    <span>Requested: {formatRecordDateTime(req, ['createdAt', 'updatedAt', 'date'])}</span>
                  </div>
                </div>

                {/* Progress Bar & Quantity Text */}
                <div style={{ marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.875rem', flexWrap: 'wrap', gap: '0.25rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Physical Delivery Progress</span>
                    <span style={{ fontWeight: 700, color: percentage === 100 ? 'var(--color-delivered)' : 'var(--text-primary)' }}>
                      {received}/{needed} delivered ({percentage}%)
                    </span>
                  </div>
                  {(req.quantityCommitted > 0 || req.quantityPledged > 0) && (
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                      {req.quantityCommitted > 0 && (
                        <span>In transit / accepted: <strong style={{ color: '#0284c7' }}>{req.quantityCommitted}</strong></span>
                      )}
                      {req.quantityPledged > 0 && (
                        <span>Pending review: <strong style={{ color: '#d97706' }}>{req.quantityPledged}</strong></span>
                      )}
                    </div>
                  )}
                  <div className="progress-bar-container">
                    <div
                      className="progress-bar-fill"
                      style={{
                        width: `${percentage}%`,
                        background: percentage === 100 
                          ? 'linear-gradient(90deg, #10b981, #14b8a6)' 
                          : 'linear-gradient(90deg, #3b82f6, #06b6d4)'
                      }}
                    />
                  </div>

                  <div className="ngo-req-card-footer" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openIncreaseModal(req)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
                    >
                      <MdTrendingUp style={{ color: '#0284c7' }} />
                      {isFulfilled ? 'Reopen & Increase Qty' : 'Increase Requirement'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Increase Requirement Modal ── */}
      {editingRequest && (() => {
        const currentNeeded = Number(editingRequest.quantityNeeded) || 0;
        const currentReceived = Number(editingRequest.quantityReceived) || 0;
        const parsedAdd = Number.isInteger(Number(additionalQty)) && Number(additionalQty) > 0 ? Number(additionalQty) : 0;
        const projectedTotal = currentNeeded + parsedAdd;
        const projectedRemaining = Math.max(0, projectedTotal - currentReceived);
        const isCurrentlyFulfilled = currentReceived >= currentNeeded || (editingRequest.status || '').toUpperCase() === 'COMPLETED';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="increase-req-title"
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
            onClick={() => !updatingReq && setEditingRequest(null)}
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
                maxWidth: '480px',
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: '0 24px 64px rgba(15,23,42,0.22)',
                position: 'relative',
                animation: 'fadeInScale 0.2s ease',
              }}
            >
              <button
                type="button"
                onClick={() => !updatingReq && setEditingRequest(null)}
                aria-label="Close increase requirement modal"
                className="modal-close-btn"
              >
                <MdClose />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: 'rgba(2, 132, 199, 0.1)',
                    color: '#0284c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.35rem',
                    flexShrink: 0,
                  }}
                >
                  <MdTrendingUp />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h2 id="increase-req-title" style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                    {isCurrentlyFulfilled ? 'Reopen & Increase Requirement' : 'Increase Supply Requirement'}
                  </h2>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 600, wordBreak: 'break-word' }}>
                    {editingRequest.title} &middot; {editingRequest.resourceNeeded}
                  </p>
                </div>
              </div>

              {isCurrentlyFulfilled && (
                <div
                  style={{
                    background: '#f0f9ff',
                    border: '1px solid #bae6fd',
                    borderRadius: '10px',
                    padding: '0.75rem 0.875rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.5rem',
                    fontSize: '0.8rem',
                    color: '#0369a1',
                    lineHeight: 1.45,
                  }}
                >
                  <MdInfo style={{ fontSize: '1.1rem', flexShrink: 0, marginTop: '1px' }} />
                  <span>
                    This request is currently marked <strong>COMPLETED</strong>. Increasing the requirement will automatically reopen it to donors.
                  </span>
                </div>
              )}

              <form onSubmit={handleIncreaseSubmit}>
                <div className="form-group">
                  <label className="form-label" htmlFor="additional-qty-input">
                    Additional Units Needed
                  </label>
                  <input
                    id="additional-qty-input"
                    type="number"
                    min="1"
                    step="1"
                    className="form-input"
                    value={additionalQty}
                    onChange={(e) => setAdditionalQty(e.target.value)}
                    placeholder="Enter extra units required"
                    autoFocus
                    required
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.625rem' }}>
                    {[10, 25, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`filter-pill-btn ${Number(additionalQty) === preset ? 'active' : ''}`}
                        onClick={() => setAdditionalQty(String(preset))}
                      >
                        +{preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live summary strip */}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '10px',
                    padding: '0.875rem 1rem',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                    fontSize: '0.825rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Received so far</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{currentReceived} units</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Current requirement</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{currentNeeded} units</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.4rem', borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>New total requirement</span>
                    <strong style={{ color: '#0284c7' }}>{projectedTotal} units</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Open for new donations</span>
                    <strong style={{ color: '#16a34a' }}>{projectedRemaining} units remaining</strong>
                  </div>
                </div>

                <div className="modal-actions" style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={updatingReq}
                    onClick={() => setEditingRequest(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={updatingReq || parsedAdd <= 0}
                  >
                    {updatingReq ? 'Updating...' : isCurrentlyFulfilled ? 'Reopen & Increase' : 'Update Requirement'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default MyRequests;
