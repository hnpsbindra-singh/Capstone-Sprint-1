import React, { useState, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, CircleMarker, Popup, ZoomControl, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import {
  MdLayers,
  MdFilterList,
  MdWarning,
  MdDirections,
  MdLocationOn,
  MdRadar,
  MdClose,
  MdAddCircle,
  MdVolunteerActivism,
  MdDarkMode,
  MdSatellite,
  MdMap,
  MdCenterFocusStrong,
  MdFullscreen,
  MdFullscreenExit,
  MdContentCopy,
  MdCheck,
  MdExpandMore,
  MdExpandLess,
  MdWhatshot,
  MdAdjust,
  MdBlurOn,
} from 'react-icons/md';
import { formatDateTime } from '../utils/dateUtils';

// Base map layer providers
const cartoKey = import.meta.env?.VITE_CARTO_API_KEY || '';
const MAP_STYLES = {
  streets: {
    id: 'streets',
    name: 'Streets',
    Icon: MdMap,
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    subdomains: 'abc',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satellite: {
    id: 'satellite',
    name: 'Satellite',
    Icon: MdSatellite,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    subdomains: 'abc',
    attribution: '&copy; Esri World Imagery',
  },
  dark: {
    id: 'dark',
    name: 'Dark',
    Icon: MdDarkMode,
    url: cartoKey
      ? `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${cartoKey}`
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    subdomains: cartoKey ? 'abcd' : 'abc',
    attribution: cartoKey ? '&copy; CartoDB &copy; OpenStreetMap' : '&copy; Esri World Dark Canvas',
  },
};

const VIEW_MODES = [
  { id: 'hybrid', label: 'Hybrid', Icon: MdBlurOn },
  { id: 'thermal', label: 'Thermal', Icon: MdWhatshot },
  { id: 'markers', label: 'Markers', Icon: MdAdjust },
];

const getRiskColor = (riskLevel, severityScore = 0) => {
  const level = (riskLevel || '').toUpperCase().trim();
  const score = Number(severityScore) || 0;

  if (level.includes('CRITICAL') || level.includes('CATASTROPHIC') || level.includes('EMERGENCY') || score >= 8) {
    return {
      main: '#ef4444',
      glow: 'rgba(239, 68, 68, 0.45)',
      badgeBg: 'rgba(239, 68, 68, 0.14)',
      badgeBorder: 'rgba(239, 68, 68, 0.35)',
      label: 'Critical Hazard',
    };
  }
  if (level.includes('HIGH') || level.includes('SEVERE') || score >= 6) {
    return {
      main: '#f97316',
      glow: 'rgba(249, 115, 22, 0.45)',
      badgeBg: 'rgba(249, 115, 22, 0.14)',
      badgeBorder: 'rgba(249, 115, 22, 0.35)',
      label: 'High Risk',
    };
  }
  if (level.includes('MODERATE') || level.includes('MEDIUM') || score >= 3) {
    return {
      main: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.45)',
      badgeBg: 'rgba(245, 158, 11, 0.14)',
      badgeBorder: 'rgba(245, 158, 11, 0.35)',
      label: 'Moderate Risk',
    };
  }
  return {
    main: '#10b981',
    glow: 'rgba(16, 185, 129, 0.45)',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeBorder: 'rgba(16, 185, 129, 0.35)',
    label: 'Minor Inundation',
  };
};

// Build 256-entry RGBA lookup table for thermal gradient rendering
const buildHeatGradientLut = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(16, 185, 129, 0)');
  grad.addColorStop(0.25, '#10b981');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(0.75, '#f97316');
  grad.addColorStop(0.92, '#ef4444');
  grad.addColorStop(1.0, '#fca5a5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1, 256);
  return ctx.getImageData(0, 0, 1, 256).data;
};

/**
 * Custom zero-dependency Leaflet Canvas Thermal Heatmap Layer.
 * Draws smooth radial intensity clouds colorized via an RGBA gradient LUT.
 */
const ThermalHeatLayer = ({ points, enabled }) => {
  const map = useMap();
  const lutRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;

    if (!lutRef.current) {
      lutRef.current = buildHeatGradientLut();
    }

    const pane = map.getPanes().overlayPane;
    const canvas = L.DomUtil.create('canvas', 'leaflet-thermal-layer');
    canvas.style.position = 'absolute';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '250';
    pane.appendChild(canvas);

    const alphaCanvas = document.createElement('canvas');
    let rafId = null;

    const draw = () => {
      rafId = null;
      const size = map.getSize();
      if (!size || size.x <= 0 || size.y <= 0) return;

      const topLeft = map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(canvas, topLeft);

      if (canvas.width !== size.x || canvas.height !== size.y) {
        canvas.width = size.x;
        canvas.height = size.y;
        alphaCanvas.width = size.x;
        alphaCanvas.height = size.y;
      }

      const ctx = canvas.getContext('2d');
      const alphaCtx = alphaCanvas.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, size.x, size.y);
      alphaCtx.clearRect(0, 0, size.x, size.y);

      if (!points || points.length === 0) return;

      const zoom = map.getZoom();
      const zoomScale = Math.max(0.65, Math.min(2.1, 0.55 + (zoom - 4) * 0.14));

      for (let i = 0; i < points.length; i += 1) {
        const pt = points[i];
        const score = Number(pt.averageSeverity || pt.severityScore || 0);
        const count = typeof pt.reportCount === 'number' ? pt.reportCount : 1;
        const projected = map.latLngToContainerPoint([pt.latitude, pt.longitude]);

        const baseRadius = Math.max(28, Math.min(72, 22 + score * 2.8 + Math.min(count, 6) * 3));
        const r = baseRadius * zoomScale;

        if (
          projected.x + r < 0 ||
          projected.y + r < 0 ||
          projected.x - r > size.x ||
          projected.y - r > size.y
        ) {
          continue;
        }

        const intensity = Math.min(1, Math.max(0.28, (score / 10) * 0.82 + Math.min(count, 5) * 0.04));
        const grad = alphaCtx.createRadialGradient(projected.x, projected.y, 0, projected.x, projected.y, r);
        grad.addColorStop(0, `rgba(0, 0, 0, ${intensity})`);
        grad.addColorStop(0.45, `rgba(0, 0, 0, ${(intensity * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        alphaCtx.fillStyle = grad;
        alphaCtx.beginPath();
        alphaCtx.arc(projected.x, projected.y, r, 0, Math.PI * 2);
        alphaCtx.fill();
      }

      const img = alphaCtx.getImageData(0, 0, size.x, size.y);
      const data = img.data;
      const lut = lutRef.current;

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha > 4) {
          const lutIdx = alpha * 4;
          data[i] = lut[lutIdx];
          data[i + 1] = lut[lutIdx + 1];
          data[i + 2] = lut[lutIdx + 2];
          data[i + 3] = Math.min(205, Math.round(alpha * 0.85));
        }
      }

      ctx.putImageData(img, 0, 0);
    };

    const scheduleDraw = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    map.on('move zoom viewreset resize', scheduleDraw);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      map.off('move zoom viewreset resize', scheduleDraw);
      if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    };
  }, [map, points, enabled]);

  return null;
};

// Auto-fit map view bounds based on active reports or explicit fit trigger
const MapAutoFitter = ({ points, activeLocation, fitTrigger }) => {
  const map = useMap();

  useEffect(() => {
    if (activeLocation && typeof activeLocation.latitude === 'number' && typeof activeLocation.longitude === 'number') {
      map.flyTo([activeLocation.latitude, activeLocation.longitude], 12, { duration: 1.0 });
      return;
    }

    if (points && points.length > 0) {
      const validPoints = points.filter((p) => p && typeof p.latitude === 'number' && typeof p.longitude === 'number');
      if (validPoints.length > 0) {
        const bounds = validPoints.map((p) => [p.latitude, p.longitude]);
        map.fitBounds(bounds, { padding: [64, 64], maxZoom: 11 });
      }
    }
  }, [points, activeLocation, fitTrigger, map]);

  return null;
};

const HeatmapView = ({ data = [], role = null, onRequestFromZone = null, onDonateInZone = null }) => {
  const [activeStyle, setActiveStyle] = useState('streets');
  const [viewMode, setViewMode] = useState('hybrid'); // 'hybrid' | 'thermal' | 'markers'
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [activeZone, setActiveZone] = useState(null);
  const [showQuickList, setShowQuickList] = useState(false);
  const [legendCollapsed, setLegendCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [copiedCoordKey, setCopiedCoordKey] = useState(null);

  const containerRef = useRef(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  // Only consider points with severity score > 2 as flood hazards
  const validData = useMemo(
    () =>
      Array.isArray(data)
        ? data.filter(
            (p) =>
              p &&
              typeof p.latitude === 'number' &&
              typeof p.longitude === 'number' &&
              Number(p.averageSeverity || p.severityScore || 0) > 2
          )
        : [],
    [data]
  );

  // Filter & sort descending by severity then report count
  const filteredData = useMemo(
    () =>
      validData
        .filter((point) => {
          const score = Number(point.averageSeverity || point.severityScore || 0);
          if (severityFilter === 'CRITICAL') return score >= 8;
          if (severityFilter === 'HIGH') return score >= 6 && score < 8;
          if (severityFilter === 'MODERATE') return score >= 3 && score < 6;
          if (severityFilter === 'LOW') return score < 3;
          return true;
        })
        .sort((a, b) => {
          const scoreDiff =
            Number(b.averageSeverity || b.severityScore || 0) -
            Number(a.averageSeverity || a.severityScore || 0);
          if (scoreDiff !== 0) return scoreDiff;
          return (Number(b.reportCount) || 1) - (Number(a.reportCount) || 1);
        }),
    [validData, severityFilter]
  );

  // Calculate HUD Metrics
  const totalZones = validData.length;
  const criticalZones = validData.filter((p) => Number(p.averageSeverity || p.severityScore || 0) >= 8).length;
  const highZones = validData.filter((p) => {
    const s = Number(p.averageSeverity || p.severityScore || 0);
    return s >= 6 && s < 8;
  }).length;

  const avgSeverity =
    totalZones > 0
      ? (validData.reduce((acc, p) => acc + Number(p.averageSeverity || p.severityScore || 0), 0) / totalZones).toFixed(1)
      : '0.0';

  const currentLayer = MAP_STYLES[activeStyle] || MAP_STYLES.streets;
  const isDarkSurface = activeStyle === 'dark' || activeStyle === 'satellite';

  const handleFitAll = () => {
    setActiveZone(null);
    setFitTrigger((n) => n + 1);
  };

  const handleCopyCoords = (e, lat, lng, key) => {
    e.stopPropagation();
    const coordStr = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    navigator.clipboard.writeText(coordStr);
    setCopiedCoordKey(key);
    toast.success(`Copied coordinates: ${coordStr}`);
    setTimeout(() => setCopiedCoordKey(null), 1800);
  };

  return (
    <div
      ref={containerRef}
      className={`heatmap-command-container ${isFullscreen ? 'is-fullscreen' : ''}`}
    >
      {/* ── Streamlined Top Tactical HUD Header ── */}
      <div className="heatmap-hud-header">
        <div className="heatmap-hud-left">
          <div className="heatmap-live-radar">
            <span className="radar-ping" />
            <MdRadar className="radar-icon" />
            <span className="radar-text">Live Radar</span>
          </div>

          <div className="heatmap-metrics-row">
            <div className="hud-metric-pill">
              <span className="hud-metric-label">Sectors</span>
              <strong className="hud-metric-value">{totalZones}</strong>
            </div>
            <div className="hud-metric-pill hud-pill-critical">
              <span className="hud-metric-dot dot-critical" />
              <span className="hud-metric-label">Critical</span>
              <strong>{criticalZones}</strong>
            </div>
            <div className="hud-metric-pill hud-pill-high">
              <span className="hud-metric-dot dot-high" />
              <span className="hud-metric-label">High</span>
              <strong>{highZones}</strong>
            </div>
            <div className="hud-metric-pill">
              <span className="hud-metric-label">Avg</span>
              <strong
                style={{
                  color:
                    Number(avgSeverity) >= 7
                      ? '#ef4444'
                      : Number(avgSeverity) >= 5
                      ? '#f97316'
                      : '#0284c7',
                }}
              >
                {avgSeverity}/10
              </strong>
            </div>
          </div>
        </div>

        {/* Right Controls: View Mode + Fit All + Fullscreen + Drawer */}
        <div className="heatmap-hud-actions">
          <div className="hud-map-switcher-group" role="group" aria-label="Visualization mode">
            {VIEW_MODES.map((mode) => {
              const ModeIcon = mode.Icon;
              const isActive = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  className={`hud-map-btn ${isActive ? 'active-map-btn' : ''}`}
                  onClick={() => setViewMode(mode.id)}
                  title={`Show ${mode.label} layer`}
                  aria-pressed={isActive}
                >
                  <span className="map-btn-icon">
                    <ModeIcon size={14} />
                  </span>
                  <span className="map-btn-text">{mode.label}</span>
                </button>
              );
            })}
          </div>

          <div className="heatmap-hud-btn-pair">
            <button
              type="button"
              className="hud-action-btn compact-btn"
              onClick={handleFitAll}
              disabled={filteredData.length === 0}
              title="Reset view to fit all active sectors"
              aria-label="Fit all sectors"
            >
              <MdCenterFocusStrong size={15} />
              <span className="hud-btn-hide-sm">Fit All</span>
            </button>

            <button
              type="button"
              className="hud-action-btn compact-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Expand fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand fullscreen'}
            >
              {isFullscreen ? <MdFullscreenExit size={16} /> : <MdFullscreen size={16} />}
            </button>

            <button
              type="button"
              className={`hud-action-btn ${showQuickList ? 'active-hud-btn' : ''}`}
              onClick={() => setShowQuickList(!showQuickList)}
              title="Toggle Monitored Zones List"
              aria-expanded={showQuickList}
            >
              <MdFilterList />
              <span>Sectors ({filteredData.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Interactive Map Viewport with Floating Controls ── */}
      <div className={`heatmap-viewport-wrapper ${isDarkSurface ? 'heatmap-theme-dark' : ''}`}>
        {/* Floating Top-Left Severity Filter Chips */}
        <div className="heatmap-float-pill heatmap-float-filters" role="group" aria-label="Filter by severity">
          {[
            { id: 'ALL', label: `All (${validData.length})`, dot: null },
            { id: 'CRITICAL', label: `Critical (${criticalZones})`, dot: '#ef4444' },
            { id: 'HIGH', label: `High (${highZones})`, dot: '#f97316' },
            { id: 'MODERATE', label: 'Moderate', dot: '#f59e0b' },
            { id: 'LOW', label: 'Minor', dot: '#10b981' },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`heatmap-filter-chip ${severityFilter === chip.id ? 'active-chip' : ''}`}
              onClick={() => setSeverityFilter(chip.id)}
              aria-pressed={severityFilter === chip.id}
            >
              {chip.dot && (
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: chip.dot,
                    flexShrink: 0,
                  }}
                />
              )}
              <span>{chip.label}</span>
            </button>
          ))}
        </div>

        {/* Floating Top-Right Base Map Style Switcher */}
        {!showQuickList && (
          <div className="heatmap-float-pill heatmap-float-styles" role="group" aria-label="Base map layer">
            <span className="heatmap-float-label">
              <MdLayers size={13} />
            </span>
            {Object.keys(MAP_STYLES).map((key) => {
              const style = MAP_STYLES[key];
              const isActive = activeStyle === key;
              const StyleIcon = style.Icon;
              return (
                <button
                  key={key}
                  type="button"
                  className={`hud-map-btn ${isActive ? 'active-map-btn' : ''}`}
                  onClick={() => setActiveStyle(key)}
                  title={`Switch map view to ${style.name}`}
                  aria-pressed={isActive}
                >
                  <span className="map-btn-icon">
                    <StyleIcon size={13} />
                  </span>
                  <span className="map-btn-text">{style.name}</span>
                </button>
              );
            })}
          </div>
        )}

        <MapContainer
          center={[20.5937, 78.9629]}
          zoom={5}
          zoomControl={false}
          style={{ width: '100%', height: '100%', minHeight: '540px' }}
          scrollWheelZoom={true}
        >
          <ZoomControl position="bottomleft" />

          <TileLayer
            key={activeStyle}
            attribution={currentLayer.attribution}
            url={currentLayer.url}
            subdomains={currentLayer.subdomains}
            maxZoom={19}
          />

          <MapAutoFitter points={filteredData} activeLocation={activeZone} fitTrigger={fitTrigger} />

          {/* Continuous Canvas Thermal Heatmap Layer */}
          <ThermalHeatLayer
            points={filteredData}
            enabled={viewMode === 'thermal' || viewMode === 'hybrid'}
          />

          {/* Interactive Sector Markers (visible in hybrid/markers, invisible click-targets in thermal) */}
          {filteredData.map((point, index) => {
            const score = Number(point.averageSeverity || point.severityScore || 0);
            const count = typeof point.reportCount === 'number' ? point.reportCount : 1;
            const riskInfo = getRiskColor(point.riskLevel, score);
            const radius = Math.max(11, Math.min(count * 3.5 + score * 1.4, 30));
            const isThermalOnly = viewMode === 'thermal';
            const isCritical = score >= 8;
            const isFocused =
              activeZone &&
              Math.abs(activeZone.latitude - point.latitude) < 0.0001 &&
              Math.abs(activeZone.longitude - point.longitude) < 0.0001;
            const updatedValue = point.lastUpdated || point.updatedAt || point.latestReportAt || null;
            const coordKey = `popup-${index}-${point.latitude}-${point.longitude}`;
            const isCopied = copiedCoordKey === coordKey;

            return (
              <React.Fragment key={`${index}-${point.latitude}-${point.longitude}`}>
                {/* Focus Selection Ring */}
                {isFocused && (
                  <CircleMarker
                    center={[point.latitude, point.longitude]}
                    radius={radius + 14}
                    pathOptions={{
                      color: isDarkSurface ? '#38bdf8' : '#0284c7',
                      fillColor: 'transparent',
                      fillOpacity: 0,
                      weight: 2.5,
                      dashArray: '5, 5',
                    }}
                  />
                )}

                {/* Outer Halo + Animated Critical Pulse */}
                {!isThermalOnly && (
                  <CircleMarker
                    center={[point.latitude, point.longitude]}
                    radius={radius + 8}
                    pathOptions={{
                      color: riskInfo.main,
                      fillColor: riskInfo.glow,
                      fillOpacity: viewMode === 'hybrid' ? 0.22 : 0.35,
                      weight: isCritical ? 1.75 : 1,
                      dashArray: isCritical ? '4, 4' : undefined,
                      className: isCritical ? 'heatmap-critical-pulse' : undefined,
                    }}
                  />
                )}

                {/* Core Incident Marker (invisible hit-target in thermal-only mode) */}
                <CircleMarker
                  center={[point.latitude, point.longitude]}
                  radius={isThermalOnly ? Math.max(20, radius + 6) : radius}
                  pathOptions={
                    isThermalOnly
                      ? {
                          color: 'transparent',
                          fillColor: riskInfo.main,
                          fillOpacity: 0,
                          opacity: 0,
                          weight: 0,
                        }
                      : {
                          color: '#ffffff',
                          fillColor: riskInfo.main,
                          fillOpacity: 0.88,
                          weight: 2.5,
                        }
                  }
                >
                  <Popup className={`custom-tactical-popup ${isDarkSurface ? 'custom-tactical-popup-dark' : ''}`}>
                    <div className="tactical-popup-card">
                      <div className="popup-header" style={{ borderBottomColor: riskInfo.main }}>
                        <div
                          className="popup-risk-badge"
                          style={{
                            backgroundColor: riskInfo.badgeBg,
                            color: riskInfo.main,
                            border: `1px solid ${riskInfo.badgeBorder}`,
                          }}
                        >
                          <MdWarning /> {riskInfo.label.toUpperCase()}
                        </div>
                        <span className="popup-score-pill" style={{ backgroundColor: riskInfo.main }}>
                          {score.toFixed(1)} / 10
                        </span>
                      </div>

                      {/* Mini severity bar */}
                      <div className="popup-meter-track">
                        <div
                          className="popup-meter-fill"
                          style={{ width: `${Math.min(100, score * 10)}%`, backgroundColor: riskInfo.main }}
                        />
                      </div>

                      <div className="popup-body">
                        <div className="popup-stat-row">
                          <span className="popup-stat-label">Total Reports:</span>
                          <strong className="popup-stat-val">
                            {count} incident{count > 1 ? 's' : ''}
                          </strong>
                        </div>

                        <div className="popup-stat-row">
                          <span className="popup-stat-label">Coordinates:</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <span className="popup-coord-text">
                              {point.latitude.toFixed(4)}, {point.longitude.toFixed(4)}
                            </span>
                            <button
                              type="button"
                              className={`heatmap-copy-btn compact-btn ${isCopied ? 'is-copied' : ''}`}
                              onClick={(e) => handleCopyCoords(e, point.latitude, point.longitude, coordKey)}
                              title="Copy coordinates"
                              aria-label="Copy coordinates"
                            >
                              {isCopied ? <MdCheck size={12} /> : <MdContentCopy size={11} />}
                            </button>
                          </span>
                        </div>

                        {updatedValue && (
                          <div className="popup-stat-row">
                            <span className="popup-stat-label">Updated:</span>
                            <span className="popup-stat-val" style={{ fontSize: '0.7rem' }}>
                              {formatDateTime(updatedValue)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="popup-footer" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {role === 'NGO' && onRequestFromZone && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px',
                              width: '100%',
                              padding: '6px 10px',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                            onClick={() => onRequestFromZone(point)}
                          >
                            <MdAddCircle style={{ fontSize: '1.1rem' }} /> Request Resources for this Zone
                          </button>
                        )}

                        {(role === 'DONOR' || role === 'VICTIM') && onDonateInZone && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '5px',
                              width: '100%',
                              padding: '6px 10px',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                            onClick={() => onDonateInZone(point)}
                          >
                            <MdVolunteerActivism style={{ fontSize: '1.1rem' }} /> Find NGOs & Donate Here
                          </button>
                        )}

                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="popup-directions-btn"
                        >
                          <MdDirections /> Navigate via GPS
                        </a>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              </React.Fragment>
            );
          })}
        </MapContainer>

        {/* ── Empty Map State Overlay ── */}
        {filteredData.length === 0 && (
          <div className="heatmap-empty-overlay">
            <MdRadar size={28} style={{ color: isDarkSurface ? '#94a3b8' : '#64748b', marginBottom: '0.4rem' }} />
            <div className="heatmap-empty-title">
              {validData.length === 0 ? 'No Active Flood Hazards' : `No ${severityFilter.toLowerCase()} zones active`}
            </div>
            <p className="heatmap-empty-desc">
              {validData.length === 0
                ? 'All monitored regions are currently clear of high-severity inundation.'
                : 'Adjust the severity filter chips above to view other active sectors.'}
            </p>
            {severityFilter !== 'ALL' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: '0.75rem' }}
                onClick={() => setSeverityFilter('ALL')}
              >
                Show All Sectors ({validData.length})
              </button>
            )}
          </div>
        )}

        {/* ── Slide-out Zone Drawer (Sorted Highest Severity First) ── */}
        {showQuickList && (
          <div className="heatmap-zone-drawer animate-fade-in">
            <div className="drawer-header">
              <div>
                <h4>Active Disaster Sectors</h4>
                <span className="drawer-subtitle">Sorted by highest severity</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickList(false)}
                className="drawer-close-btn compact-btn"
                title="Close Drawer"
                aria-label="Close sector list"
              >
                <MdClose />
              </button>
            </div>
            <div className="drawer-list">
              {filteredData.length === 0 ? (
                <div className="drawer-empty">No sectors match filter</div>
              ) : (
                filteredData.map((pt, i) => {
                  const sc = Number(pt.averageSeverity || pt.severityScore || 0);
                  const rk = getRiskColor(pt.riskLevel, sc);
                  const isFocused = activeZone && activeZone.latitude === pt.latitude && activeZone.longitude === pt.longitude;
                  const cardKey = `drawer-${i}-${pt.latitude}-${pt.longitude}`;
                  const isCopied = copiedCoordKey === cardKey;

                  const focusSector = () => {
                    setActiveZone(pt);
                    if (typeof window !== 'undefined' && window.innerWidth <= 640) {
                      setShowQuickList(false);
                    }
                  };

                  return (
                    <div
                      key={cardKey}
                      role="button"
                      tabIndex={0}
                      className={`drawer-zone-card ${isFocused ? 'is-active' : ''}`}
                      onClick={focusSector}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          focusSector();
                        }
                      }}
                    >
                      <div className="drawer-card-top">
                        <span className="drawer-badge" style={{ color: rk.main, backgroundColor: rk.badgeBg }}>
                          {rk.label}
                        </span>
                        <strong className="drawer-score-num" style={{ color: rk.main }}>
                          {sc.toFixed(1)} / 10
                        </strong>
                      </div>

                      <div className="drawer-severity-bar">
                        <div
                          className="drawer-severity-fill"
                          style={{ width: `${Math.min(100, sc * 10)}%`, backgroundColor: rk.main }}
                        />
                      </div>

                      <div className="drawer-card-geo">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <MdLocationOn style={{ color: rk.main, flexShrink: 0 }} />
                          <span>
                            {pt.latitude.toFixed(4)}, {pt.longitude.toFixed(4)}
                          </span>
                        </span>
                        <button
                          type="button"
                          className={`heatmap-copy-btn compact-btn ${isCopied ? 'is-copied' : ''}`}
                          onClick={(e) => handleCopyCoords(e, pt.latitude, pt.longitude, cardKey)}
                          title="Copy sector coordinates"
                          aria-label="Copy sector coordinates"
                        >
                          {isCopied ? <MdCheck size={12} /> : <MdContentCopy size={11} />}
                        </button>
                      </div>

                      <div className="drawer-card-sub" style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'stretch' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>
                            {pt.reportCount || 1} report{(pt.reportCount || 1) > 1 ? 's' : ''}
                          </span>
                          <span className="drawer-focus-hint">Focus sector &rarr;</span>
                        </div>
                        {role === 'NGO' && onRequestFromZone && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.75rem', marginTop: '2px' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRequestFromZone(pt);
                            }}
                          >
                            <MdAddCircle /> Request Resources Here
                          </button>
                        )}
                        {(role === 'DONOR' || role === 'VICTIM') && onDonateInZone && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.75rem', marginTop: '2px', background: '#0284c7' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDonateInZone(pt);
                            }}
                          >
                            <MdVolunteerActivism /> Find NGOs & Donate
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ── Collapsible Floating Tactical Legend ── */}
        <div className={`heatmap-tactical-legend ${legendCollapsed ? 'is-collapsed' : ''}`}>
          <button
            type="button"
            className="legend-head legend-toggle-btn compact-btn"
            onClick={() => setLegendCollapsed((c) => !c)}
            aria-expanded={!legendCollapsed}
            title={legendCollapsed ? 'Expand radar legend' : 'Collapse radar legend'}
          >
            <span>RADAR INTENSITY</span>
            {legendCollapsed ? <MdExpandLess size={16} /> : <MdExpandMore size={16} />}
          </button>

          {!legendCollapsed && (
            <div className="legend-items">
              <div className="legend-row">
                <span className="legend-indicator" style={{ backgroundColor: '#ef4444', boxShadow: '0 0 10px #ef4444' }} />
                <span>Critical (8.0 - 10.0)</span>
              </div>
              <div className="legend-row">
                <span className="legend-indicator" style={{ backgroundColor: '#f97316', boxShadow: '0 0 8px #f97316' }} />
                <span>High (6.0 - 7.9)</span>
              </div>
              <div className="legend-row">
                <span className="legend-indicator" style={{ backgroundColor: '#f59e0b', boxShadow: '0 0 6px #f59e0b' }} />
                <span>Moderate (3.0 - 5.9)</span>
              </div>
              <div className="legend-row">
                <span className="legend-indicator" style={{ backgroundColor: '#10b981' }} />
                <span>Minor (2.1 - 2.9)</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HeatmapView;
