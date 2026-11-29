import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import HeatmapView from '../../components/HeatmapView';
import { useAuth } from '../../context/AuthContext';
import * as victimApi from '../../api/victimApi';
import * as donorApi from '../../api/donorApi';
import * as ngoApi from '../../api/ngoApi';
import * as adminApi from '../../api/adminApi';

const apiMap = {
  VICTIM: victimApi.getHeatmap,
  DONOR: donorApi.getHeatmap,
  NGO: ngoApi.getHeatmap,
  ADMIN: adminApi.getHeatmap,
};

export default function HeatmapPage({ role }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const effectiveRole = (user?.role || role || 'VICTIM').toUpperCase();

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const fn = apiMap[effectiveRole] || apiMap[role];
        if (fn) {
          const result = await fn();
          setData(result || []);
        }
      } catch (err) {
        console.error('Failed to fetch heatmap data:', err);
        if (effectiveRole === 'DONOR' || effectiveRole === 'VICTIM') {
          try {
            const fallback = await donorApi.getHeatmap();
            setData(fallback || []);
          } catch {
            setData([]);
          }
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [effectiveRole, role]);

  const handleNgoRequestFromZone = (zone) => {
    navigate('/ngo/create-request', { state: { fromHeatmap: zone } });
  };

  const handleDonorDonateInZone = (zone) => {
    navigate('/donor/browse-requests', { state: { filterZone: zone } });
  };

  const canDonateFromHeatmap = role === 'DONOR' || role === 'VICTIM' || effectiveRole === 'DONOR' || effectiveRole === 'VICTIM';

  if (loading) {
    return (
      <div className="page-container">
        <div className="page-header">
          <div className="skeleton skeleton-title" style={{ width: '260px', height: '2rem' }} />
          <div className="skeleton skeleton-text" style={{ width: '420px', maxWidth: '100%' }} />
        </div>
        <div className="glass-card skeleton" style={{ height: '560px', borderRadius: '14px' }} />
      </div>
    );
  }

  return (
    <div className="page-container animate-fade-in-up">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h1 className="page-title">Disaster Hazard Heatmap</h1>
          <p className="page-subtitle">
            Real-time geospatial visualization of flood severity, monitored sectors, and rescue priority zones.
          </p>
        </div>
      </div>
      <HeatmapView
        data={data}
        role={effectiveRole}
        onRequestFromZone={effectiveRole === 'NGO' ? handleNgoRequestFromZone : null}
        onDonateInZone={canDonateFromHeatmap ? handleDonorDonateInZone : null}
      />
    </div>
  );
}
