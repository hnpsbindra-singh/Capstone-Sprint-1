import React, { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { getRequests, donate, getHeatmap } from '../../api/donorApi';
import toast from 'react-hot-toast';
import {
  MdVolunteerActivism, MdInventory, MdClose, MdSearch, MdRefresh,
  MdAccessTime, MdLocalShipping, MdCheckCircle, MdFireTruck, MdOpenInNew,
  MdLocationOn, MdEmail, MdPhone, MdCelebration, MdDoneAll, MdInfo, MdWarning, MdMap, MdVpnKey
} from 'react-icons/md';
import { useLanguage } from '../../context/LanguageContext';
import { formatDateTime, formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';

const PAGE_SIZE = 9;

// Calculate distance in kilometers using the Haversine formula
const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (typeof lat1 !== 'number' || typeof lon1 !== 'number' || typeof lat2 !== 'number' || typeof lon2 !== 'number') {
    return null;
  }
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const BrowseRequests = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { getUserId } = useContext(AuthContext);
  const { t } = useLanguage();

  const filterZone = location.state?.filterZone || null;
  const [activeZoneFilter, setActiveZoneFilter] = useState(filterZone);
  const [floodZones, setFloodZones]             = useState([]);

  const [requests, setRequests]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [page, setPage]             = useState(1);
  const [lastFetched, setLastFetched] = useState(null);

  // Modal state
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [itemName, setItemName]     = useState('');
  const [quantity, setQuantity]     = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedDonation, setConfirmedDonation] = useState(null); // Receipt Modal state
  const confirmBtnRef               = useRef(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [reqData, heatmapData] = await Promise.all([
        getRequests().catch(() => []),
        getHeatmap().catch(() => [])
      ]);
      const rawRequests = Array.isArray(reqData) ? reqData : reqData?.data || [];
      setRequests(sortByNewest(rawRequests, ['createdAt', 'updatedAt', 'date']));
      
      const validZones = Array.isArray(heatmapData)
        ? heatmapData.filter(z => Number(z.averageSeverity || z.severityScore || 0) > 2)
        : [];
      setFloodZones(validZones);
      setLastFetched(new Date());
      setPage(1);
    } catch (error) {
      console.error('Error fetching donor browse data:', error);
      toast.error('Failed to load relief requests and flood zones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Focus trap + ESC + scroll lock on modal
  useEffect(() => {
    if (!selectedRequest && !confirmedDonation) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    confirmBtnRef.current?.focus();
    const handler = (e) => { if (e.key === 'Escape') handleCloseModal(); };
    window.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handler);
    };
  }, [selectedRequest, confirmedDonation]);

  const handleOpenModal = (req) => {
    setSelectedRequest(req);
    setItemName(req.resourceNeeded || req.title || '');
    const remaining = Math.max(1, (req.quantityNeeded || 0) - (req.quantityReceived || 0));
    setQuantity(String(remaining));
  };

  const handleCloseModal = () => {
    setSelectedRequest(null);
    setConfirmedDonation(null);
    setItemName('');
    setQuantity('');
    setSubmitting(false);
  };

  const handleSubmitDonation = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;
    if (!itemName.trim()) { toast.error('Item name is required'); return; }
    const parsedQty = Number(quantity);
    if (isNaN(parsedQty) || parsedQty <= 0) { toast.error('Please enter a valid positive quantity'); return; }

    const remaining = (selectedRequest.quantityNeeded || 0) - (selectedRequest.quantityReceived || 0);
    if (selectedRequest.quantityNeeded && parsedQty > remaining) {
      toast.error(`Donation quantity cannot exceed remaining required amount (${remaining} units)`);
      return;
    }

    try {
      setSubmitting(true);
      const ngoRequestId = selectedRequest.id || selectedRequest._id || selectedRequest.ngoRequestId;
      const res = await donate(ngoRequestId, { itemName: itemName.trim(), quantity: parsedQty });
      
      // Store confirmed donation details for the on-screen receipt modal
      const donationRecord = {
        ...res,
        id: res?.id || res?._id || res?.donationId || '',
        itemName: itemName.trim(),
        quantity: parsedQty,
        status: res?.status || 'PENDING',
        donatedAt: res?.donatedAt || res?.createdAt || Date.now(),
        ngoTitle: selectedRequest.title || res?.ngoTitle || 'NGO Relief Operation',
        ngoDeliveryAddress: selectedRequest.deliveryAddress || res?.ngoDeliveryAddress || 'Designated Regional Relief Hub',
        ngoContactEmail: selectedRequest.contactEmail || res?.ngoContactEmail || selectedRequest.ngoId || 'support@resqflow.org',
        ngoContactPhone: selectedRequest.contactPhone || res?.ngoContactPhone || '',
      };

      setConfirmedDonation({
        ...donationRecord,
        deliveryAddress: donationRecord.ngoDeliveryAddress,
        contactEmail: donationRecord.ngoContactEmail,
        contactPhone: donationRecord.ngoContactPhone,
        donationRecord,
      });

      toast.success('Donation submitted! Delivery instructions displayed below.');
      setSelectedRequest(null);
      setItemName('');
      setQuantity('');
      fetchData();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to submit donation');
    } finally {
      setSubmitting(false);
    }
  };

  const formatRelative = (date) => {
    if (!date) return '';
    const diff = Math.floor((Date.now() - date.getTime()) / 60000);
    if (diff < 1) return 'just now';
    if (diff < 60) return `${diff}m ago`;
    const h = Math.floor(diff / 60);
    return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
  };

  // Urgency helper based on % remaining
  const getUrgency = (pct) => {
    if (pct >= 80) return { label: 'CRITICAL', color: '#e11d48', bg: 'rgba(225,29,72,0.1)', border: 'rgba(225,29,72,0.25)' };
    if (pct >= 50) return { label: 'HIGH',     color: '#ea580c', bg: 'rgba(234,88,12,0.1)', border: 'rgba(234,88,12,0.25)' };
    if (pct >= 20) return { label: 'MODERATE', color: '#d97706', bg: 'rgba(217,119,6,0.1)', border: 'rgba(217,119,6,0.25)' };
    return           { label: 'LOW',      color: '#059669', bg: 'rgba(5,150,105,0.1)', border: 'rgba(5,150,105,0.25)' };
  };

  // Progress bar color
  const getProgressColor = (pct) => {
    if (pct >= 80) return 'linear-gradient(90deg, #e11d48, #be123c)';
    if (pct >= 50) return 'linear-gradient(90deg, #f97316, #ea580c)';
    if (pct >= 20) return 'linear-gradient(90deg, #f59e0b, #d97706)';
    return 'linear-gradient(90deg, #34d399, #059669)';
  };

  // Filter & sort (with zone proximity calculation)
  const filtered = requests
    .map(req => {
      let reqLat = null;
      let reqLon = null;
      if (req.location?.coordinates && req.location.coordinates.length >= 2) {
        reqLon = req.location.coordinates[0];
        reqLat = req.location.coordinates[1];
      } else if (typeof req.latitude === 'number' && typeof req.longitude === 'number') {
        reqLat = req.latitude;
        reqLon = req.longitude;
      }

      let distanceKm = null;
      if (activeZoneFilter && reqLat !== null && reqLon !== null) {
        distanceKm = calculateDistanceKm(activeZoneFilter.latitude, activeZoneFilter.longitude, reqLat, reqLon);
      }

      return {
        ...req,
        resolvedLat: reqLat,
        resolvedLon: reqLon,
        distanceKm
      };
    })
    .filter(req => {
      const q = searchTerm.toLowerCase();
      const match = (req.title || '').toLowerCase().includes(q)
        || (req.description || '').toLowerCase().includes(q)
        || (req.resourceNeeded || '').toLowerCase().includes(q)
        || (req.deliveryAddress || '').toLowerCase().includes(q);

      const needed   = req.quantityNeeded   || 0;
      const received = req.quantityReceived || 0;
      const fulfilled = needed > 0 && received >= needed;

      if (filterStatus === 'OPEN' && fulfilled) return false;
      if (filterStatus === 'FULFILLED' && !fulfilled) return false;

      // If activeZoneFilter is enabled, show requests within 50km or requests specifically around that coordinate
      if (activeZoneFilter && req.distanceKm !== null && req.distanceKm > 50) {
        return false;
      }

      return match;
    })
    .sort((a, b) => {
      if (activeZoneFilter && a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      return getRecordTimestampMs(b, ['createdAt', 'updatedAt', 'date']) - getRecordTimestampMs(a, ['createdAt', 'updatedAt', 'date']);
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="page-container animate-fade-in-up">
      {/* ── Header ── */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">{t('browseRequests') || 'Browse NGO Requests'}</h1>
          <p className="page-subtitle">Discover active relief material requirements from NGOs on the ground and donate directly.</p>
          {lastFetched && (
            <div className="last-updated-badge" style={{ marginTop: '0.375rem' }}>
              <MdAccessTime size={12} /> Updated {formatRelative(lastFetched)}
            </div>
          )}
        </div>
        <div className="tooltip-wrap" data-tip="Refresh data">
          <button className="btn btn-secondary" onClick={fetchData} disabled={loading}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {/* ── 🌊 Active Flood Disaster Locations Navigator ── */}
      <div style={{ background: '#ffffff', border: '1.5px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '1.25rem 1.5rem', marginBottom: '1.75rem', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <span style={{ fontSize: '1.3rem' }}>🌊</span> Active Flood Locations ({floodZones.length})
            </h2>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Select a reported flood sector below to see all NGO relief requests deployed for that area.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {activeZoneFilter && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { setActiveZoneFilter(null); setPage(1); }}
                style={{ fontSize: '0.78rem', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <MdClose /> Show All Locations
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/donor/heatmap')}
              style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <MdMap style={{ color: 'var(--accent-ocean)' }} /> Interactive Radar Map
            </button>
          </div>
        </div>

        {floodZones.length === 0 ? (
          <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '8px', color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
            No verified flood emergency zones detected at this moment. Showing all general relief requests.
          </div>
        ) : (
          <div className="zone-filter-strip" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: '0.75rem' }}>
            {floodZones.map((z, idx) => {
              const isSelected = activeZoneFilter &&
                Math.abs(activeZoneFilter.latitude - z.latitude) < 0.001 &&
                Math.abs(activeZoneFilter.longitude - z.longitude) < 0.001;
              const sev = Number(z.averageSeverity || z.severityScore || 0);
              const isCrit = sev >= 8;
              const isHigh = sev >= 6 && sev < 8;
              const badgeBg = isCrit ? 'rgba(239, 68, 68, 0.12)' : isHigh ? 'rgba(249, 115, 22, 0.12)' : 'rgba(245, 158, 11, 0.12)';
              const badgeColor = isCrit ? '#ef4444' : isHigh ? '#f97316' : '#d97706';

              // Count requests in this area
              const nearbyReqCount = requests.filter(req => {
                let rLat = null;
                let rLon = null;
                if (req.location?.coordinates && req.location.coordinates.length >= 2) {
                  rLon = req.location.coordinates[0];
                  rLat = req.location.coordinates[1];
                } else if (typeof req.latitude === 'number' && typeof req.longitude === 'number') {
                  rLat = req.latitude;
                  rLon = req.longitude;
                }
                if (rLat == null || rLon == null) return false;
                const d = calculateDistanceKm(z.latitude, z.longitude, rLat, rLon);
                return d !== null && d <= 50;
              }).length;

              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    setActiveZoneFilter(isSelected ? null : z);
                    setPage(1);
                  }}
                  aria-pressed={isSelected}
                  className={`zone-selector-card ${isSelected ? 'is-selected' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '12px', background: badgeBg, color: badgeColor, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <MdWarning size={12} /> {z.riskLevel || 'HAZARD'}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Severity: <strong style={{ color: badgeColor }}>{sev.toFixed(1)}/10</strong>
                    </span>
                  </div>

                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <MdLocationOn style={{ color: isSelected ? '#0284c7' : '#64748b' }} />
                    <span>Sector ({z.latitude.toFixed(3)}, {z.longitude.toFixed(3)})</span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-muted)', width: '100%' }}>
                    <span>{nearbyReqCount} NGO request{nearbyReqCount === 1 ? '' : 's'} here</span>
                    <span style={{ color: '#0284c7', fontWeight: 700 }}>
                      {isSelected ? '✓ Filtered' : 'Click to View →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Active Flood Zone Radar Filter Banner ── */}
      {activeZoneFilter && (
        <div style={{ background: 'rgba(2, 132, 199, 0.08)', border: '1.5px solid rgba(2, 132, 199, 0.3)', borderRadius: '12px', padding: '1rem 1.25rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(2, 132, 199, 0.15)', color: 'var(--accent-ocean)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
              <MdMap />
            </div>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>Viewing NGO Requests for Flood Sector ({activeZoneFilter.latitude.toFixed(3)}, {activeZoneFilter.longitude.toFixed(3)})</span>
                <span style={{ fontSize: '0.72rem', background: '#ef4444', color: '#ffffff', padding: '2px 8px', borderRadius: '12px', fontWeight: 800 }}>
                  {activeZoneFilter.riskLevel || 'HAZARD'}
                </span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, marginTop: '2px' }}>
                Only displaying relief requests active for this disaster location. Click any request card below to donate.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => { setActiveZoneFilter(null); setPage(1); }}
            style={{ fontSize: '0.8rem', color: '#b91c1c' }}
          >
            <MdClose /> Clear Location Filter
          </button>
        </div>
      )}

      {/* ── Stats row ── */}
      {!loading && requests.length > 0 && (
        <div style={{ display: 'flex', gap: '0.875rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
          {[
            { label: 'Total Requests', value: requests.length, icon: <MdInventory />, color: '#0284c7' },
            { label: 'Open',           value: requests.filter(r => (r.quantityReceived || 0) < (r.quantityNeeded || 1)).length, icon: <MdFireTruck />, color: '#ea580c' },
            { label: 'Fulfilled',      value: requests.filter(r => (r.quantityReceived || 0) >= (r.quantityNeeded || 1)).length, icon: <MdCheckCircle />, color: '#059669' },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.5rem 1rem' }}>
              <span style={{ color: s.color, fontSize: '1.1rem' }}>{s.icon}</span>
              <div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{s.label}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Filter Toolbar ── */}
      {!loading && requests.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search by item, title, or description…"
              aria-label="Search NGO requests"
              value={searchTerm}
              onChange={e => { setSearchTerm(e.target.value); setPage(1); }}
            />
            {searchTerm && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => { setSearchTerm(''); setPage(1); }}
                aria-label="Clear search"
              >
                <MdClose size={14} />
              </button>
            )}
          </div>
          <div className="filter-pills-container">
            <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)' }}>Status:</span>
            {['ALL', 'OPEN', 'FULFILLED'].map(s => (
              <button key={s} className={`filter-pill-btn ${filterStatus === s ? 'active' : ''}`} onClick={() => { setFilterStatus(s); setPage(1); }}>{s}</button>
            ))}
          </div>
        </div>
      )}

      {/* ── Content ── */}
      {loading ? (
        <div className="grid-3">
          {[1,2,3,4,5,6].map(n => <div key={n} className="glass-card skeleton-card skeleton" />)}
        </div>
      ) : paged.length === 0 ? (
        <div className="glass-card empty-state">
          <MdLocalShipping className="empty-state-icon" />
          <div className="empty-state-text">{requests.length === 0 ? 'No Active NGO Requests' : 'No matching requests'}</div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', maxWidth: '380px', margin: '0 auto' }}>
            {requests.length === 0 ? 'There are currently no active relief material requests. Check back soon!' : 'Try adjusting your search or filter.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid-3">
            {paged.map((req, index) => {
              const needed    = req.quantityNeeded   || 0;
              const received  = req.quantityReceived || 0;
              const remaining = Math.max(0, needed - received);
              const pct       = needed > 0 ? Math.min(100, Math.round((received / needed) * 100)) : 0;
              const fulfilled = remaining === 0;
              const urgency   = getUrgency(100 - pct); // urgency based on how much is still needed

              return (
                <div
                  key={req.id || req._id || req.ngoRequestId || index}
                  style={{
                    background: '#ffffff',
                    border: `1.5px solid ${fulfilled ? 'rgba(5,150,105,0.3)' : 'var(--border-subtle)'}`,
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.375rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem',
                    boxShadow: '0 2px 12px rgba(15,23,42,0.06)',
                    transition: 'all 0.2s ease',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(2,132,199,0.12)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 2px 12px rgba(15,23,42,0.06)'; }}
                >
                  {/* Top colored accent strip */}
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', background: fulfilled ? 'linear-gradient(90deg,#34d399,#059669)' : getProgressColor(pct) }} />

                  {/* Title row + urgency badge */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', paddingTop: '0.25rem' }}>
                    <h3 style={{ fontSize: '1.0rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.35, flex: 1 }}>
                      {req.title || 'NGO Relief Request'}
                    </h3>
                    {fulfilled ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'rgba(5,150,105,0.1)', color: '#059669', border: '1px solid rgba(5,150,105,0.3)', padding: '2px 8px', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 800, whiteSpace: 'nowrap' }}>
                        <MdCheckCircle size={11} /> FULFILLED
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: urgency.bg, color: urgency.color, border: `1px solid ${urgency.border}`, padding: '2px 8px', borderRadius: '20px', fontSize: '0.7rem', fontWeight: 800, whiteSpace: 'nowrap' }}>
                        {urgency.label}
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p style={{ fontSize: '0.8375rem', color: 'var(--text-secondary)', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {req.description || 'No description provided.'}
                  </p>

                  {/* Resource needed & Delivery details */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(2,132,199,0.08)', border: '1px solid rgba(2,132,199,0.2)', padding: '4px 10px', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--accent-ocean)', fontWeight: 700, alignSelf: 'flex-start' }}>
                        <MdInventory size={14} />
                        {req.resourceNeeded || 'Relief Supplies'}
                      </div>
                      {req.distanceKm !== null && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '3px 8px', borderRadius: '12px' }}>
                          📍 {req.distanceKm.toFixed(1)} km away
                        </span>
                      )}
                    </div>

                    {req.deliveryAddress && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', fontSize: '0.78rem', color: '#475569', background: '#f8fafc', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                        <MdLocationOn style={{ color: '#0284c7', fontSize: '1rem', flexShrink: 0, marginTop: '1px' }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          <strong>Drop-off:</strong> {req.deliveryAddress}
                        </span>
                      </div>
                    )}

                    {(req.contactEmail || req.ngoId) && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        <MdEmail style={{ color: 'var(--accent-ocean)' }} />
                        <span>{req.contactEmail || req.ngoId}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <MdAccessTime style={{ color: 'var(--accent-ocean)' }} />
                      <span>Requested: {formatRecordDateTime(req, ['createdAt', 'updatedAt', 'date'])}</span>
                    </div>
                  </div>

                  {/* Progress section */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.79rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                      <span>Fulfilled: <strong style={{ color: 'var(--text-primary)' }}>{pct}%</strong></span>
                      <span style={{ color: 'var(--text-muted)' }}>{received} / {needed} units</span>
                    </div>
                    <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: getProgressColor(pct), borderRadius: '99px', transition: 'width 0.5s ease' }} />
                    </div>
                    <div style={{ fontSize: '0.75rem', marginTop: '0.4rem', fontWeight: 600, color: fulfilled ? '#059669' : remaining > 0 ? '#ea580c' : 'var(--text-muted)' }}>
                      {fulfilled ? '✅ Goal fully reached!' : `${remaining} units still needed`}
                    </div>
                  </div>

                  {/* Donate button */}
                  <div className="browse-card-footer" style={{ marginTop: 'auto', display: 'flex' }}>
                    <button
                      className={fulfilled ? 'btn btn-secondary btn-block' : 'btn btn-primary btn-block'}
                      onClick={() => !fulfilled && handleOpenModal(req)}
                      disabled={fulfilled}
                    >
                      {fulfilled
                        ? <><MdCheckCircle /> Goal Reached</>
                        : <><MdVolunteerActivism /> Donate Now</>
                      }
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pagination-bar" role="navigation" aria-label="Requests pagination">
              <button type="button" className="page-btn" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))} aria-label="Previous page">‹</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button type="button" key={p} className={`page-btn ${p === page ? 'active' : ''}`} onClick={() => setPage(p)} aria-current={p === page ? 'page' : undefined}>{p}</button>
              ))}
              <button type="button" className="page-btn" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} aria-label="Next page">›</button>
            </div>
          )}
        </>
      )}

      {/* ── Donation Input Modal ── */}
      {selectedRequest && (
        <div
          role="dialog" aria-modal="true" aria-labelledby="donate-modal-title"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(6px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={handleCloseModal}
        >
          <div
            className="donate-modal-inner"
            onClick={e => e.stopPropagation()}
            style={{ background: '#ffffff', borderRadius: 'var(--radius-xl)', padding: '2rem', width: '100%', maxWidth: '480px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(15,23,42,0.25)', position: 'relative', animation: 'fadeInScale 0.2s ease' }}
          >
            {/* Close btn */}
            <button type="button" onClick={handleCloseModal} aria-label="Close modal" className="modal-close-btn">
              <MdClose />
            </button>

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(2,132,199,0.1)', color: 'var(--accent-ocean)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', flexShrink: 0 }}>
                <MdVolunteerActivism />
              </div>
              <div>
                <h2 id="donate-modal-title" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  Donate to NGO Initiative
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {selectedRequest.title || 'Relief Request'}
                </p>
              </div>
            </div>

            {/* Drop-off Address Callout in Modal */}
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '0.875rem 1rem', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '3px' }}>
                <MdLocationOn style={{ color: '#15803d' }} /> Drop-off / Delivery Address:
              </div>
              <div style={{ fontSize: '0.85rem', color: '#14532d', fontWeight: 600, lineHeight: 1.4 }}>
                {selectedRequest.deliveryAddress || 'Designated Regional Relief Hub'}
              </div>
              {(selectedRequest.contactEmail || selectedRequest.ngoId) && (
                <div style={{ fontSize: '0.75rem', color: '#166534', marginTop: '6px' }}>
                  <strong>NGO Email:</strong> {selectedRequest.contactEmail || selectedRequest.ngoId}
                </div>
              )}
              <div style={{ fontSize: '0.75rem', color: '#166534', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MdAccessTime /> <strong>Requested:</strong> {formatRecordDateTime(selectedRequest, ['createdAt', 'updatedAt', 'date'])}
              </div>
            </div>

            <form onSubmit={handleSubmitDonation}>
              <div className="form-group">
                <label className="form-label" htmlFor="donate-item">Item Name</label>
                <input
                  id="donate-item"
                  type="text"
                  className="form-input"
                  value={itemName}
                  onChange={e => setItemName(e.target.value)}
                  placeholder="e.g. Bottled Water, Rice, Blankets"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="donate-qty">
                  Quantity{' '}
                  {selectedRequest.quantityNeeded && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                      (max remaining: {Math.max(0, (selectedRequest.quantityNeeded || 0) - (selectedRequest.quantityReceived || 0))})
                    </span>
                  )}
                </label>
                <input
                  id="donate-qty"
                  type="number"
                  min="1"
                  max={selectedRequest.quantityNeeded ? Math.max(1, selectedRequest.quantityNeeded - (selectedRequest.quantityReceived || 0)) : undefined}
                  className="form-input"
                  value={quantity}
                  onChange={e => setQuantity(e.target.value)}
                  placeholder="Enter quantity"
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={handleCloseModal} disabled={submitting}>
                  Cancel
                </button>
                <button ref={confirmBtnRef} type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={submitting}>
                  {submitting
                    ? <><div className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }} /> Submitting…</>
                    : <><MdVolunteerActivism /> Confirm Donation</>
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Donation Confirmation & Delivery Details Receipt Modal ── */}
      {confirmedDonation && (
        <div
          role="dialog" aria-modal="true"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', backdropFilter: 'blur(8px)', zIndex: 2100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
          onClick={() => setConfirmedDonation(null)}
        >
          <div
            className="donate-modal-inner"
            onClick={e => e.stopPropagation()}
            style={{ background: '#ffffff', borderRadius: 'var(--radius-xl)', padding: '2rem', width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(15,23,42,0.3)', position: 'relative', animation: 'fadeInScale 0.2s ease' }}
          >
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(16,185,129,0.12)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', margin: '0 auto 0.75rem auto' }}>
                <MdCelebration />
              </div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                Donation Registered! 🎉
              </h2>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0 }}>
                Thank you for contributing <strong>{confirmedDonation.quantity} units of {confirmedDonation.itemName}</strong>.
              </p>
            </div>

            {/* Delivery Instructions Box */}
            <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1.125rem', marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.825rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.5rem' }}>
                <MdLocationOn style={{ fontSize: '1.15rem', color: '#16a34a' }} /> Drop-off / Shipping Address
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: 700, lineHeight: 1.45, background: '#ffffff', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', marginBottom: '0.875rem' }}>
                {confirmedDonation.deliveryAddress}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>Target Initiative:</span> <strong style={{ color: 'var(--text-primary)' }}>{confirmedDonation.ngoTitle}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Donated At:</span> <strong style={{ color: 'var(--text-primary)' }}>{formatDateTime(confirmedDonation.donatedAt)}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>NGO Email:</span> <a href={`mailto:${confirmedDonation.contactEmail}`} style={{ color: '#0284c7', fontWeight: 600 }}>{confirmedDonation.contactEmail}</a></div>
                {confirmedDonation.contactPhone && (
                  <div><span style={{ color: 'var(--text-muted)' }}>NGO Phone:</span> <strong style={{ color: 'var(--text-primary)' }}>{confirmedDonation.contactPhone}</strong></div>
                )}
              </div>
            </div>

            {confirmedDonation.verificationCode && (
              <div style={{ background: '#f8fafc', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.875rem 1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  <MdVpnKey style={{ color: '#0284c7' }} /> Delivery Handoff PIN
                </div>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 800, fontSize: '1.1rem', letterSpacing: '3px', color: 'var(--text-primary)', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '4px 10px' }}>
                  {confirmedDonation.verificationCode}
                </span>
              </div>
            )}

            {/* Email notification notice */}
            <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1.5rem' }}>
              <MdEmail style={{ color: '#0284c7', fontSize: '1.15rem', flexShrink: 0 }} />
              <span style={{ fontSize: '0.8rem', color: '#0369a1', lineHeight: 1.4 }}>
                A confirmation email containing these delivery instructions has been sent to your inbox.
              </span>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                onClick={() => setConfirmedDonation(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1.5, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                onClick={() => {
                  const targetId = confirmedDonation.id;
                  const statePayload = confirmedDonation.donationRecord;
                  setConfirmedDonation(null);
                  if (targetId) {
                    navigate(`/donor/donation-details?id=${targetId}`, { state: { donation: statePayload } });
                  } else {
                    navigate('/donor/my-donations');
                  }
                }}
              >
                <MdDoneAll /> {confirmedDonation.id ? 'View Donation Details' : 'View My Donations'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BrowseRequests;
