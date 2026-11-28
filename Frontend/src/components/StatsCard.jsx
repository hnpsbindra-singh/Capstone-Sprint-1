import React from 'react';
import { Link } from 'react-router-dom';
import { MdNorthEast } from 'react-icons/md';

const StatsCard = ({ icon: Icon, label, value, color = '#09090b', subtext, to = null }) => {
  const renderIcon = () => {
    if (!Icon) return null;
    if (React.isValidElement(Icon)) return Icon;
    return <Icon />;
  };

  const formattedValue = value !== undefined && value !== null ? value : 0;

  const cardBody = (
    <div className="telemetry-card">
      <div className="telemetry-top">
        <span className="telemetry-label">{label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {to && (
            <span className="telemetry-link-arrow" aria-hidden="true">
              <MdNorthEast size={14} />
            </span>
          )}
          <div className="telemetry-icon-box" style={{ borderColor: `${color}30`, color: color }}>
            {renderIcon()}
          </div>
        </div>
      </div>

      <div className="telemetry-value-row">
        <span className="telemetry-value">{formattedValue}</span>
        {subtext && <span className="telemetry-subtext">{subtext}</span>}
      </div>

      <div className="telemetry-baseline">
        <div className="telemetry-rule" style={{ backgroundColor: color }} />
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="kpi-card-link" title={`Go to ${label}`}>
        {cardBody}
      </Link>
    );
  }

  return cardBody;
};

export default StatsCard;
