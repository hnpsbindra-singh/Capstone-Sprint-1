import { useLocation, Link } from 'react-router-dom';
import { MdHome, MdChevronRight } from 'react-icons/md';

const LABEL_MAP = {
  victim:           'Dashboard',
  donor:            'Dashboard',
  ngo:              'Dashboard',
  admin:            'Dashboard',
  'create-report':  'Create Report',
  'my-reports':     'My Reports',
  'browse-requests':'Browse Requests',
  'ngo-profile':    'NGO Profile',
  'my-donations':   'My Donations',
  'donation-details':'Donation Details',
  'create-request': 'Create Request',
  'my-requests':    'My Requests',
  'manage-donations':'Manage Donations',
  'donor-profile':  'Donor Profile',
  'flood-reports':  'Flood Reports',
  'manage-victims': 'Manage Account',
  'account-profile':'Account Profile',
  'report-analysis':'Incident Analysis',
  'ngo-requests':   'NGO Requests',
  donations:        'All Donations',
  heatmap:          'Heatmap',
};

const ROLE_LABEL = {
  user:   'User Portal',
  victim: 'User Portal',
  donor:  'User Portal',
  ngo:    'NGO Portal',
  admin:  'Admin Portal',
};

const VALID_SUBROUTES = new Set([
  'create-report',
  'my-reports',
  'report-analysis',
  'browse-requests',
  'ngo-profile',
  'my-donations',
  'donation-details',
  'create-request',
  'my-requests',
  'manage-donations',
  'donor-profile',
  'flood-reports',
  'manage-victims',
  'account-profile',
  'ngo-requests',
  'donations',
  'heatmap',
]);

const Breadcrumb = () => {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  // Only show on known valid pages deeper than the root dashboard
  if (segments.length <= 1 || !ROLE_LABEL[segments[0]] || !VALID_SUBROUTES.has(segments[1])) {
    return null;
  }

  const crumbs = segments.map((seg, idx) => {
    const path  = '/' + segments.slice(0, idx + 1).join('/');
    const isLast = idx === segments.length - 1;
    const label = idx === 0
      ? (ROLE_LABEL[seg] || LABEL_MAP[seg] || seg)
      : (LABEL_MAP[seg] || seg.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
    return { path, label, isLast };
  });

  return (
    <div className="breadcrumb-bar-wrap">
      <nav className="breadcrumb-nav" aria-label="Breadcrumb">
        {/* Home icon always links to role root */}
        <Link to={`/${segments[0]}`} className="breadcrumb-item breadcrumb-home" title="Dashboard Home" aria-label="Dashboard Home">
          <MdHome size={14} />
        </Link>

        {crumbs.map((crumb) => (
          <span key={crumb.path} className="breadcrumb-entry">
            <MdChevronRight className="breadcrumb-sep" aria-hidden="true" />
            {crumb.isLast ? (
              <span className="breadcrumb-item breadcrumb-current" aria-current="page">{crumb.label}</span>
            ) : (
              <Link to={crumb.path} className="breadcrumb-item breadcrumb-link">{crumb.label}</Link>
            )}
          </span>
        ))}
      </nav>
    </div>
  );
};

export default Breadcrumb;



