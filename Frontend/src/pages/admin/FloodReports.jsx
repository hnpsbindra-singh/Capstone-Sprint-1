import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MdWarning, MdRefresh, MdLocationOn, MdSearch, MdDownload, MdDeleteOutline, MdClose } from 'react-icons/md';
import { getReports, softDeleteReport } from '../../api/adminApi';
import { useLanguage } from '../../context/LanguageContext';
import ConfirmModal from '../../components/ConfirmModal';
import DataTable, { CopyableId, DateTimeCell } from '../../components/DataTable';
import { getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';

const FloodReports = () => {
  const { t } = useLanguage();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [reportToDelete, setReportToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const data = await getReports();
      setReports(sortByNewest(Array.isArray(data) ? data : [], ['createdAt', 'timestamp', 'date']));
    } catch (error) {
      console.error('Error fetching flood reports:', error);
      toast.error('Failed to fetch flood reports');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (report) => {
    setReportToDelete(report);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!reportToDelete) return;
    setDeleting(true);
    try {
      await softDeleteReport(reportToDelete.id || reportToDelete._id);
      toast.success(`Flood report #${reportToDelete.id || ''} soft-deleted successfully.`);
      setReports((prev) => prev.filter((r) => (r.id || r._id) !== (reportToDelete.id || reportToDelete._id)));
      setDeleteModalOpen(false);
      setReportToDelete(null);
    } catch (error) {
      console.error('Error soft-deleting flood report:', error);
      const errMsg = error.response?.data?.error || error.response?.data?.message || 'Failed to soft delete flood report';
      toast.error(errMsg);
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    fetchReports();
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
    if (typeof location.y === 'number' && typeof location.x === 'number') {
      return `${location.y.toFixed(4)}, ${location.x.toFixed(4)}`;
    }
    return 'N/A';
  };

  const renderSeverityBadge = (score) => {
    const num = typeof score === 'number' ? score : Number(score || 0);
    let color = '#059669';
    let bg = '#ecfdf5';
    let border = '#a7f3d0';
    let pulseClass = '';

    if (num >= 8) {
      color = '#dc2626';
      bg = '#fef2f2';
      border = '#fecaca';
      pulseClass = 'badge-pulse-critical';
    } else if (num >= 6) {
      color = '#ea580c';
      bg = '#fff7ed';
      border = '#fed7aa';
      pulseClass = 'badge-pulse-high';
    } else if (num >= 3) {
      color = '#b45309';
      bg = '#fffbeb';
      border = '#fde68a';
    }

    return (
      <span
        className={pulseClass}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '3px 10px',
          borderRadius: '9999px',
          fontSize: '0.75rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          backgroundColor: bg,
          color,
          border: `1px solid ${border}`,
          whiteSpace: 'nowrap',
        }}
      >
        Severity {num.toFixed(1)}
      </span>
    );
  };

  const filteredReports = reports.filter((r) => {
    const q = searchTerm.toLowerCase();
    const titleMatch = (r.title || '').toLowerCase().includes(q);
    const descMatch = (r.description || '').toLowerCase().includes(q);
    const victimMatch = String(r.victimId || '').toLowerCase().includes(q);
    const matchesSearch = titleMatch || descMatch || victimMatch;

    const score = Number(r.severityScore) || 0;
    if (filterSeverity === 'CRITICAL') return matchesSearch && score >= 8;
    if (filterSeverity === 'HIGH') return matchesSearch && score >= 6 && score < 8;
    if (filterSeverity === 'MODERATE') return matchesSearch && score >= 3 && score < 6;
    if (filterSeverity === 'LOW') return matchesSearch && score < 3;
    return matchesSearch;
  });

  const exportToCSV = () => {
    if (!reports || reports.length === 0) {
      toast.error('No reports to export.');
      return;
    }
    const headers = ['Report ID', 'Title', 'Description', 'Victim ID', 'Severity Score', 'Location'];
    const rows = filteredReports.map((r) => [
      `"${r.id || r._id || ''}"`,
      `"${(r.title || '').replace(/"/g, '""')}"`,
      `"${(r.description || '').replace(/"/g, '""')}"`,
      `"${r.victimId || ''}"`,
      r.severityScore || 0,
      `"${formatLocation(r.location)}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Admin_Flood_Reports_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Admin report CSV exported!');
  };

  const columns = [
    {
      key: 'id',
      label: 'Report ID',
      width: '125px',
      render: (r) => <CopyableId value={r.id || r._id} prefix="#" />,
    },
    {
      key: 'title',
      label: 'Incident & Victim',
      sortable: true,
      sortValue: (r) => r.title || '',
      minWidth: '200px',
      render: (r) => (
        <div className="dt-cell-stack">
          <span className="dt-cell-primary">{r.title || 'Untitled'}</span>
          <span className="dt-cell-secondary">Victim: {r.victimId || 'N/A'}</span>
        </div>
      ),
    },
    {
      key: 'description',
      label: 'Description',
      minWidth: '220px',
      render: (r) => (
        <div className="dt-desc-clamp" title={r.description || 'No description'}>
          {r.description || 'No description'}
        </div>
      ),
    },
    {
      key: 'severityScore',
      label: 'Severity',
      sortable: true,
      sortValue: (r) => Number(r.severityScore) || 0,
      width: '130px',
      render: (r) => renderSeverityBadge(r.severityScore),
    },
    {
      key: 'location',
      label: 'Coordinates',
      width: '165px',
      render: (r) => (
        <span className="dt-location-pill">
          <MdLocationOn style={{ color: '#0284c7' }} />
          {formatLocation(r.location)}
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
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      width: '105px',
      render: (r) => (
        <div className="dt-action-group">
          <button
            type="button"
            className="dt-action-btn dt-action-danger"
            title="Soft delete this report"
            onClick={() => handleDeleteClick(r)}
          >
            <MdDeleteOutline size={15} /> Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="page-container animate-fade-in-up">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">{t('allReportsTitle')}</h1>
          <p className="page-subtitle">View and monitor all victim-submitted flood reports across active response zones.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn-export-csv" onClick={exportToCSV} disabled={reports.length === 0}>
            <MdDownload /> Export CSV
          </button>
          <button className="btn btn-secondary" onClick={fetchReports} disabled={loading}>
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {!loading && reports.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search reports by title, description, or victim ID..."
              aria-label="Search flood reports"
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
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>Severity:</span>
            {['ALL', 'CRITICAL', 'HIGH', 'MODERATE', 'LOW'].map((sev) => (
              <button
                key={sev}
                className={`filter-pill-btn ${filterSeverity === sev ? 'active' : ''}`}
                onClick={() => setFilterSeverity(sev)}
              >
                {sev}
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
          data={filteredReports}
          rowKey={(r, idx) => r.id || r._id || idx}
          recordLabel="reports"
          defaultSortKey="createdAt"
          defaultSortDir="desc"
          emptyState={
            <div className="glass-card empty-state">
              <MdWarning className="empty-state-icon" />
              <p className="empty-state-text">
                {reports.length === 0 ? 'No flood reports found.' : 'No reports matching your search filter.'}
              </p>
            </div>
          }
          renderMobileCard={(report, idx) => (
            <div key={report.id || report._id || idx} className="admin-flood-card">
              <div className="admin-card-header">
                <div className="admin-card-title">{report.title || 'Untitled Report'}</div>
                {renderSeverityBadge(report.severityScore)}
              </div>
              {report.description && (
                <p className="admin-card-desc">
                  {report.description.length > 100 ? report.description.slice(0, 100) + '…' : report.description}
                </p>
              )}
              <div className="admin-card-meta">
                <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <MdLocationOn style={{ color: '#0284c7', fontSize: '0.875rem' }} />
                  {formatLocation(report.location)}
                </span>
                {report.victimId && <span className="admin-card-id">Victim: {report.victimId}</span>}
              </div>
              <div className="admin-card-footer">
                <CopyableId value={report.id || report._id} prefix="#" />
                <button
                  type="button"
                  className="dt-action-btn dt-action-danger"
                  onClick={() => handleDeleteClick(report)}
                >
                  <MdDeleteOutline size={15} /> Delete
                </button>
              </div>
            </div>
          )}
        />
      )}

      <ConfirmModal
        isOpen={deleteModalOpen}
        title="Soft Delete Flood Report"
        message={`Are you sure you want to soft-delete report "${reportToDelete?.title || reportToDelete?.id}"? This will deactivate the report and automatically recalculate regional hazard risk levels.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Report'}
        cancelLabel="Cancel"
        danger={true}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) {
            setDeleteModalOpen(false);
            setReportToDelete(null);
          }
        }}
      />
    </div>
  );
};

export default FloodReports;
