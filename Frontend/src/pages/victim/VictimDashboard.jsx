import React, { useState, useEffect, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MdWarning, MdMap, MdAddCircle, MdDescription, MdArrowForward, MdVolunteerActivism } from 'react-icons/md';
import { AuthContext } from '../../context/AuthContext';
import { getHeatmap, getMyReports } from '../../api/victimApi';
import { getHeatmap as getDonorHeatmap } from '../../api/donorApi';
import HeatmapView from '../../components/HeatmapView';
import StatsCard from '../../components/StatsCard';
import StatusBadge from '../../components/StatusBadge';
import { sortByNewest } from '../../utils/dateUtils';

import { useLanguage } from '../../context/LanguageContext';

const VictimDashboard = () => {
  const navigate = useNavigate();
  const { getUsername } = useContext(AuthContext);
  const { t } = useLanguage();
  const username = getUsername() || 'Victim';

  const [loading, setLoading] = useState(true);
  const [heatmapData, setHeatmapData] = useState([]);
  const [myReports, setMyReports] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [heatmapRes, reportsRes] = await Promise.all([
        getHeatmap().catch(() => getDonorHeatmap().catch(() => [])),
        getMyReports().catch(() => [])
      ]);
      setHeatmapData(Array.isArray(heatmapRes) ? heatmapRes : []);
      setMyReports(Array.isArray(reportsRes) ? reportsRes : []);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Calculations
  const totalReports = myReports.length;

  const avgSeverity = totalReports > 0
    ? (myReports.reduce((acc, r) => acc + (Number(r.severityScore) || 0), 0) / totalReports).toFixed(1)
    : '0.0';

  const highestSeverity = totalReports > 0
    ? Math.max(...myReports.map(r => Number(r.severityScore) || 0)).toFixed(1)
    : '0.0';

  const activeZones = heatmapData.length;

  const recentReports = sortByNewest(myReports, ['createdAt', 'timestamp', 'date']).slice(0, 6);

  const getSeverityColor = (score) => {
    const num = Number(score) || 0;
    if (num < 3) return '#059669';
    if (num < 6) return '#d97706';
    if (num < 8) return '#ea580c';
    return '#e11d48';
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="skeleton skeleton-title" style={{ width: '240px', height: '2rem' }} />
          <div className="skeleton skeleton-text" style={{ width: '360px', maxWidth: '100%' }} />
        </div>
        <div className="grid-4" style={{ marginBottom: '2rem' }}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="glass-card skeleton-card skeleton" style={{ height: '122px' }} />
          ))}
        </div>
        <div className="glass-card skeleton" style={{ height: '380px', borderRadius: '14px' }} />
      </div>
    );
  }

  return (
    <div className="page-container animate-fade-in-up">
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">{t('victimTitle')}</h1>
          <p className="page-subtitle">{t('victimSubtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <Link to="/donor/browse-requests" className="btn btn-secondary">
            <MdVolunteerActivism style={{ fontSize: '1.15rem', color: '#0284c7' }} /> Browse Requests
          </Link>
          <Link to="/victim/create-report" className="btn btn-primary">
            <MdAddCircle style={{ fontSize: '1.2rem' }} /> {t('reportFlood')}
          </Link>
        </div>
      </div>

      {/* Stats Cards Row */}
      <div className="grid-4 stagger" style={{ marginBottom: '2rem' }}>
        <StatsCard
          icon={MdDescription}
          label={t('totalReports')}
          value={totalReports}
          color="#0284c7"
          to="/victim/my-reports"
        />
        <StatsCard
          icon={MdWarning}
          label={t('avgSeverity')}
          value={avgSeverity}
          color="#d97706"
          to="/victim/my-reports"
        />
        <StatsCard
          icon={MdWarning}
          label={t('highestSeverity')}
          value={highestSeverity}
          color="#e11d48"
          to="/victim/my-reports"
        />
        <StatsCard
          icon={MdMap}
          label={t('activeZones')}
          value={activeZones}
          color="#059669"
          to="/victim/heatmap"
        />
      </div>

      {/* Recent Reports Section */}
      <div className="glass-card" style={{ marginBottom: '2rem' }}>
        <div className="recent-reports-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdDescription style={{ fontSize: '1.5rem', color: 'var(--accent-blue)' }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Recent Incident Reports</h2>
          </div>
          <Link to="/victim/my-reports" style={{ fontSize: '0.875rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            View All Reports ({totalReports}) <MdArrowForward size={15} />
          </Link>
        </div>

        {recentReports.length === 0 ? (
          <div className="empty-state" style={{ padding: '2.5rem 1rem' }}>
            <MdDescription className="empty-state-icon" />
            <div className="empty-state-text">No reports created yet</div>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.9rem' }}>
              Have you experienced flood impact or need emergency assistance?
            </p>
            <Link to="/victim/create-report" className="btn btn-primary btn-sm">
              <MdAddCircle /> Create Your First Report
            </Link>
          </div>
        ) : (
          <div className="grid-3 stagger">
            {recentReports.map((report, idx) => {
              const severity = Number(report.severityScore) || 0;
              const severityColor = getSeverityColor(severity);
              const desc = report.description || '';
              const truncatedDesc = desc.length > 90 ? `${desc.substring(0, 90)}...` : desc;
              const reportId = report.id || report._id;

              return (
                <Link
                  key={reportId || idx}
                  to={reportId ? `/victim/report-analysis?id=${reportId}` : '/victim/my-reports'}
                  state={{ report }}
                  className="glass-card interactive-card-link"
                  style={{
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    border: '1px solid var(--border-light)'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                        {report.title || 'Untitled Report'}
                      </h3>
                      <StatusBadge status={report.status} />
                    </div>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.5, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      {truncatedDesc || 'No description provided.'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.75rem', fontFamily: 'JetBrains Mono, monospace', color: 'var(--text-muted)' }}>SEVERITY:</span>
                      <span
                        style={{
                          fontFamily: 'JetBrains Mono, monospace',
                          fontSize: '0.8125rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          backgroundColor: `${severityColor}15`,
                          color: severityColor,
                          border: `1px solid ${severityColor}40`
                        }}
                      >
                        {severity.toFixed(1)} / 10
                      </span>
                    </div>

                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      {report.createdAt ? new Date(report.createdAt).toLocaleDateString() : 'Analysis'} <MdArrowForward size={13} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Heatmap Section (last) */}
      <div className="glass-card">
        <div className="heatmap-section-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdMap style={{ fontSize: '1.5rem', color: 'var(--accent-blue)' }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Live Flood Risk Heatmap</h2>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Showing {activeZones} monitored zones
          </span>
        </div>
        <HeatmapView
          data={heatmapData}
          role="VICTIM"
          onDonateInZone={(zone) => navigate('/donor/browse-requests', { state: { filterZone: zone } })}
        />
      </div>

      {/* Floating Action Button (FAB) for Instant Reporting */}
      <Link to="/victim/create-report" className="fab-button" title="Report Flood Incident">
        <MdAddCircle style={{ fontSize: '1.3rem' }} />
        <span>Report Flood</span>
      </Link>
    </div>
  );
};

export default VictimDashboard;
