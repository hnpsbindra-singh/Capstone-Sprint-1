import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getMyRequests } from '../../api/ngoApi';
import StatusBadge from '../../components/StatusBadge';
import { formatRecordDateTime, sortByNewest } from '../../utils/dateUtils';
import toast from 'react-hot-toast';
import { MdInventory, MdAddCircle, MdRefresh, MdLocationOn, MdEmail, MdAccessTime, MdSearch, MdClose } from 'react-icons/md';

const MyRequests = () => {
  const navigate = useNavigate();
  const { getUserId } = useAuth();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [lastFetched, setLastFetched] = useState(null);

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
        <div className="ngo-manage-header-actions" style={{ display: 'flex', gap: '0.75rem' }}>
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

            return (
              <div key={req.id || req._id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  {/* Top Bar: Title & Status */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      {req.title}
                    </h3>
                    <StatusBadge status={req.status} />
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Fulfillment Progress</span>
                    <span style={{ fontWeight: 700, color: percentage === 100 ? 'var(--color-delivered)' : 'var(--text-primary)' }}>
                      {received}/{needed} received ({percentage}%)
                    </span>
                  </div>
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
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyRequests;
