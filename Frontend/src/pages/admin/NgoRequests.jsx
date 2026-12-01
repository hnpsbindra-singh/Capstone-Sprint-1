import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MdBusinessCenter, MdRefresh, MdLocationOn, MdSearch, MdAccessTime, MdClose, MdDownload } from 'react-icons/md';
import { getNgoRequests } from '../../api/adminApi';
import StatusBadge from '../../components/StatusBadge';
import DataTable, { CopyableId, DateTimeCell } from '../../components/DataTable';
import { formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';
import { resolveRequestUrgency } from '../../utils/urgencyUtils';

const NgoRequests = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const fetchNgoRequests = async () => {
    setLoading(true);
    try {
      const data = await getNgoRequests();
      setRequests(sortByNewest(Array.isArray(data) ? data : [], ['createdAt', 'updatedAt', 'date']));
    } catch (error) {
      console.error('Error fetching NGO requests:', error);
      toast.error('Failed to fetch NGO requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNgoRequests();
  }, []);

  const formatLocation = (location) => {
    if (!location) return 'N/A';
    if (Array.isArray(location.coordinates) && location.coordinates.length >= 2) {
      const lng = location.coordinates[0];
      const lat = location.coordinates[1];
      return `${lat?.toFixed(4)}, ${lng?.toFixed(4)}`;
    }
    if (typeof location.latitude === 'number' && typeof location.longitude === 'number') {
      return `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`;
    }
    return 'N/A';
  };

  const filteredRequests = requests.filter((r) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      (r.title || '').toLowerCase().includes(q) ||
      (r.resourceNeeded || '').toLowerCase().includes(q) ||
      String(r.ngoId || '').toLowerCase().includes(q) ||
      String(r.id || r._id || '').toLowerCase().includes(q);
    const statusStr = (r.status || '').toString().toUpperCase();
    if (filterStatus !== 'ALL') return matchesSearch && statusStr === filterStatus;
    return matchesSearch;
  });

  const exportToCSV = () => {
    if (!filteredRequests.length) {
      toast.error('No NGO requests available to export.');
      return;
    }
    const headers = ['Request ID', 'Title', 'NGO', 'Resource Needed', 'Urgency', 'Received Qty', 'Needed Qty', 'Status', 'Created At', 'Location'];
    const rows = filteredRequests.map((r) => [
      `"${r.id || r._id || ''}"`,
      `"${(r.title || '').replace(/"/g, '""')}"`,
      `"${r.contactEmail || r.ngoId || ''}"`,
      `"${(r.resourceNeeded || '').replace(/"/g, '""')}"`,
      `"${resolveRequestUrgency(r).label}"`,
      Number(r.quantityReceived) || 0,
      Number(r.quantityNeeded) || 0,
      `"${r.status || 'OPEN'}"`,
      `"${formatRecordDateTime(r, ['createdAt', 'updatedAt', 'date'])}"`,
      `"${formatLocation(r.location)}"`,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const a = document.createElement('a');
    a.setAttribute('href', encodeURI(csv));
    a.setAttribute('download', `Admin_NGO_Requests_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('NGO requests CSV exported!');
  };

  const columns = [
    {
      key: 'id',
      label: 'Request ID',
      width: '125px',
      render: (r) => <CopyableId value={r.id || r._id} prefix="#" />,
    },
    {
      key: 'title',
      label: 'Title & NGO',
      sortable: true,
      sortValue: (r) => r.title || '',
      minWidth: '210px',
      render: (r) => {
        const urg = resolveRequestUrgency(r);
        return (
          <div className="dt-cell-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span className="dt-cell-primary">{r.title || 'Untitled Request'}</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 800, color: urg.color, background: urg.bg, border: `1px solid ${urg.border}`, padding: '1px 6px', borderRadius: '9999px' }}>
                {urg.label}
              </span>
            </div>
            <span className="dt-cell-secondary">
              {r.contactEmail || r.ngoId || 'NGO Relief'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'resourceNeeded',
      label: 'Resource',
      sortable: true,
      sortValue: (r) => r.resourceNeeded || '',
      render: (r) => (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '3px 9px',
            borderRadius: '6px',
            background: '#f0f9ff',
            border: '1px solid #bae6fd',
            color: '#0369a1',
            fontSize: '0.76rem',
            fontWeight: 600,
          }}
        >
          {r.resourceNeeded || 'N/A'}
        </span>
      ),
    },
    {
      key: 'progress',
      label: 'Fulfillment',
      sortable: true,
      sortValue: (r) => {
        const needed = Number(r.quantityNeeded) || 1;
        const received = Number(r.quantityReceived) || 0;
        return Math.round((received / needed) * 100);
      },
      width: '165px',
      render: (r) => {
        const needed = Number(r.quantityNeeded) || 0;
        const received = Number(r.quantityReceived) || 0;
        const pct = needed > 0 ? Math.min(Math.round((received / needed) * 100), 100) : 0;
        return (
          <div className="dt-progress-wrap">
            <div className="dt-progress-labels">
              <span>{received} / {needed}</span>
              <span>{pct}%</span>
            </div>
            <div className="dt-progress-track">
              <div
                className={`dt-progress-fill ${pct >= 100 ? 'is-complete' : ''}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status || '',
      width: '120px',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'createdAt',
      label: 'Created At',
      sortable: true,
      defaultDir: 'desc',
      sortValue: (r) => getRecordTimestampMs(r, ['createdAt', 'updatedAt', 'date']),
      width: '150px',
      render: (r) => <DateTimeCell record={r} keys={['createdAt', 'updatedAt', 'date']} />,
    },
    {
      key: 'location',
      label: 'Location',
      width: '160px',
      render: (r) => (
        <span className="dt-location-pill">
          <MdLocationOn style={{ color: '#0284c7' }} />
          {formatLocation(r.location)}
        </span>
      ),
    },
  ];

  return (
    <div className="page-container animate-fade-in-up">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <MdBusinessCenter style={{ color: 'var(--accent-blue)' }} /> NGO Resource Requests
          </h1>
          <p className="page-subtitle">Track and manage emergency supply and assistance requests submitted by NGOs.</p>
        </div>
        <div className="my-reports-header-actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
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
            onClick={fetchNgoRequests}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {!loading && requests.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search requests by title, resource, NGO, or ID..."
              aria-label="Search NGO requests"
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
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>Status:</span>
            {['ALL', 'OPEN', 'COMPLETED'].map((status) => (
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

      {loading ? (
        <div className="grid-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-card skeleton-card skeleton" />
          ))}
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filteredRequests}
          rowKey={(r, idx) => r.id || r._id || idx}
          recordLabel="requests"
          defaultSortKey="createdAt"
          defaultSortDir="desc"
          emptyState={
            <div className="glass-card empty-state">
              <MdBusinessCenter className="empty-state-icon" />
              <p className="empty-state-text">
                {requests.length === 0 ? 'No NGO requests found.' : 'No NGO requests match your filters.'}
              </p>
            </div>
          }
          renderMobileCard={(request, idx) => {
            const needed = Number(request.quantityNeeded) || 0;
            const received = Number(request.quantityReceived) || 0;
            const percentage = needed > 0 ? Math.min(Math.round((received / needed) * 100), 100) : 0;
            const requestId = request.id || request._id;
            const urg = resolveRequestUrgency(request);

            return (
              <div key={requestId || idx} className="admin-ngo-req-card">
                <div className="admin-card-header">
                  <div className="admin-card-title">{request.title || 'Untitled Request'}</div>
                  <StatusBadge status={request.status} />
                </div>

                <div className="admin-card-meta">
                  <span style={{ fontSize: '0.68rem', fontWeight: 800, color: urg.color, background: urg.bg, border: `1px solid ${urg.border}`, padding: '1px 7px', borderRadius: '9999px' }}>
                    {urg.label}
                  </span>
                  <span style={{ color: '#0369a1', fontWeight: 600 }}>
                    {request.resourceNeeded || 'Supplies'}
                  </span>
                  <span>
                    <MdLocationOn style={{ color: '#0284c7' }} />
                    {formatLocation(request.location)}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <MdAccessTime style={{ color: '#0284c7' }} />
                    {formatRecordDateTime(request, ['createdAt', 'updatedAt', 'date'])}
                  </span>
                  <CopyableId value={requestId} prefix="#" />
                </div>

                <div style={{ marginTop: '0.35rem' }}>
                  <div className="ngo-req-progress-row">
                    <span>Progress: {received} / {needed} units</span>
                    <strong style={{ color: percentage >= 100 ? '#10b981' : 'var(--text-primary)' }}>{percentage}%</strong>
                  </div>
                  <div className="dt-progress-track">
                    <div
                      className={`dt-progress-fill ${percentage >= 100 ? 'is-complete' : ''}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          }}
        />
      )}
    </div>
  );
};

export default NgoRequests;
