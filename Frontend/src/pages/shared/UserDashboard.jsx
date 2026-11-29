import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  MdWarning,
  MdMap,
  MdAddCircle,
  MdDescription,
  MdArrowForward,
  MdVolunteerActivism,
  MdInventory,
} from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { getHeatmap as getVictimHeatmap, getMyReports } from '../../api/victimApi';
import { getHeatmap as getDonorHeatmap, getMyDonations } from '../../api/donorApi';
import HeatmapView from '../../components/HeatmapView';
import StatsCard from '../../components/StatsCard';
import StatusBadge from '../../components/StatusBadge';
import { formatRecordDateTime, sortByNewest } from '../../utils/dateUtils';
import { useLanguage } from '../../context/LanguageContext';

const getSeverityColor = (score) => {
  const num = Number(score) || 0;
  if (num < 3) return '#059669';
  if (num < 6) return '#d97706';
  if (num < 8) return '#ea580c';
  return '#e11d48';
};

const UserDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLanguage();

  const effectiveRole = (user?.role || 'VICTIM').toUpperCase();
  const heatmapPath = effectiveRole === 'DONOR' ? '/donor/heatmap' : '/victim/heatmap';

  const [loading, setLoading] = useState(true);
  const [heatmapData, setHeatmapData] = useState([]);
  const [myReports, setMyReports] = useState([]);
  const [myDonations, setMyDonations] = useState([]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const fetchHeatmap =
          effectiveRole === 'DONOR'
            ? () => getDonorHeatmap().catch(() => getVictimHeatmap().catch(() => []))
            : () => getVictimHeatmap().catch(() => getDonorHeatmap().catch(() => []));

        const [heatmapRes, reportsRes, donationsRes] = await Promise.all([
          fetchHeatmap(),
          getMyReports().catch(() => []),
          getMyDonations().catch(() => []),
        ]);

        setHeatmapData(Array.isArray(heatmapRes) ? heatmapRes : heatmapRes?.data || []);
        setMyReports(Array.isArray(reportsRes) ? reportsRes : reportsRes?.data || []);
        const rawDonations = Array.isArray(donationsRes) ? donationsRes : donationsRes?.data || [];
        setMyDonations(sortByNewest(rawDonations, ['donatedAt', 'createdAt', 'date']));
      } catch (error) {
        console.error('Error fetching user dashboard data:', error);
        toast.error('Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [effectiveRole]);

  const totalReports = myReports.length;
  const highestSeverity =
    totalReports > 0
      ? Math.max(...myReports.map((r) => Number(r.severityScore) || 0)).toFixed(1)
      : '0.0';
  const totalDonations = myDonations.length;
  const activeZones = heatmapData.length;

  const recentReports = sortByNewest(myReports, ['createdAt', 'timestamp', 'date']).slice(0, 4);
  const recentDonations = myDonations.slice(0, 5);

  if (loading) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="skeleton skeleton-title" style={{ width: '260px', height: '2rem' }} />
          <div className="skeleton skeleton-text" style={{ width: '400px', maxWidth: '100%' }} />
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
      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}
      >
        <div>
          <h1 className="page-title">User Relief Dashboard</h1>
          <p className="page-subtitle">
            Report flood emergencies, monitor hazard zones, browse NGO requests, and track your donations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
          <Link to="/donor/browse-requests" className="btn btn-secondary">
            <MdVolunteerActivism style={{ fontSize: '1.15rem', color: '#0284c7' }} /> Browse Requests
          </Link>
          <Link to="/victim/create-report" className="btn btn-primary">
            <MdAddCircle style={{ fontSize: '1.2rem' }} /> {t('reportFlood') || 'Report Flood'}
          </Link>
        </div>
      </div>

      {/* Unified Stats Row */}
      <div className="grid-4 stagger" style={{ marginBottom: '2rem' }}>
        <StatsCard
          icon={MdDescription}
          label={t('totalReports') || 'My Reports'}
          value={totalReports}
          color="#0284c7"
          to="/victim/my-reports"
        />
        <StatsCard
          icon={MdWarning}
          label={t('highestSeverity') || 'Highest Severity'}
          value={highestSeverity}
          color="#e11d48"
          to="/victim/my-reports"
        />
        <StatsCard
          icon={MdVolunteerActivism}
          label="My Donations"
          value={totalDonations}
          color="#16a34a"
          to="/donor/my-donations"
        />
        <StatsCard
          icon={MdMap}
          label={t('activeZones') || 'Active Flood Zones'}
          value={activeZones}
          color="#d97706"
          to={heatmapPath}
        />
      </div>

      {/* Live Flood Risk Heatmap */}
      <div className="glass-card" style={{ marginBottom: '2rem' }}>
        <div
          className="heatmap-section-header"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MdMap style={{ fontSize: '1.5rem', color: 'var(--accent-blue)' }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Live Flood Risk Heatmap</h2>
          </div>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Showing {activeZones} monitored zone{activeZones === 1 ? '' : 's'}
          </span>
        </div>
        <HeatmapView
          data={heatmapData}
          role={effectiveRole}
          onDonateInZone={(zone) => navigate('/donor/browse-requests', { state: { filterZone: zone } })}
        />
      </div>

      {/* Recent Reports & Recent Donations */}
      <div className="grid-2" style={{ alignItems: 'stretch' }}>
        {/* Recent Incident Reports */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            className="recent-reports-header"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MdDescription style={{ fontSize: '1.35rem', color: 'var(--accent-blue)' }} />
              <h2 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Recent Incident Reports</h2>
            </div>
            <Link
              to="/victim/my-reports"
              style={{ fontSize: '0.825rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              View All ({totalReports}) <MdArrowForward size={15} />
            </Link>
          </div>

          {recentReports.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem 1rem', margin: 'auto 0' }}>
              <MdDescription className="empty-state-icon" />
              <div className="empty-state-text">No reports created yet</div>
              <p style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.875rem' }}>
                Spot flooding or need emergency assistance? Submit a live photo report.
              </p>
              <Link to="/victim/create-report" className="btn btn-primary btn-sm">
                <MdAddCircle /> Create Your First Report
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentReports.map((report, idx) => {
                const severity = Number(report.severityScore) || 0;
                const severityColor = getSeverityColor(severity);
                const reportId = report.id || report._id;

                return (
                  <Link
                    key={reportId || idx}
                    to={reportId ? `/victim/report-analysis?id=${reportId}` : '/victim/my-reports'}
                    state={{ report }}
                    className="interactive-card-link"
                    style={{
                      padding: '0.9rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      backgroundColor: '#f8fafc',
                      border: '1px solid var(--border-subtle)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '2px' }}>
                        {report.title || 'Untitled Report'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatRecordDateTime(report, ['createdAt', 'timestamp', 'date'])}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span
                        style={{
                          fontFamily: "'JetBrains Mono', monospace",
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: `${severityColor}15`,
                          color: severityColor,
                          border: `1px solid ${severityColor}40`,
                        }}
                      >
                        {severity.toFixed(1)}/10
                      </span>
                      <StatusBadge status={report.status} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Donations */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            className="section-header-row"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MdVolunteerActivism style={{ fontSize: '1.35rem', color: '#16a34a' }} />
              <h2 style={{ fontSize: '1.125rem', fontWeight: 700 }}>Recent Donations</h2>
            </div>
            <Link
              to="/donor/my-donations"
              style={{ fontSize: '0.825rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              View All ({totalDonations}) <MdArrowForward size={15} />
            </Link>
          </div>

          {recentDonations.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem 1rem', margin: 'auto 0' }}>
              <MdVolunteerActivism className="empty-state-icon" />
              <div className="empty-state-text">No donations made yet</div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
                Browse open NGO requests to pledge relief supplies where needed.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate('/donor/browse-requests')}
              >
                Browse Requests
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentDonations.map((donation, index) => (
                <div
                  key={donation.id || donation.donationId || donation._id || index}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    backgroundColor: '#f8fafc',
                    border: '1px solid var(--border-subtle)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: '1 1 180px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        background: 'rgba(2, 132, 199, 0.12)',
                        color: '#0284c7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.15rem',
                        flexShrink: 0,
                      }}
                    >
                      <MdInventory />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                        {donation.itemName || donation.item || 'Relief Item'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        Qty: <strong style={{ color: '#0284c7' }}>{donation.quantity}</strong> &bull;{' '}
                        {formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={donation.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floating Action Button for Instant Reporting */}
      <Link to="/victim/create-report" className="fab-button" title="Report Flood Incident">
        <MdAddCircle style={{ fontSize: '1.3rem' }} />
        <span>Report Flood</span>
      </Link>
    </div>
  );
};

export default UserDashboard;
