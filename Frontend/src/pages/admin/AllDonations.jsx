import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MdVolunteerActivism, MdRefresh, MdSearch, MdDownload, MdInventory, MdAccessTime, MdClose } from 'react-icons/md';
import { getDonations } from '../../api/adminApi';
import StatusBadge from '../../components/StatusBadge';
import DataTable, { CopyableId, DateTimeCell } from '../../components/DataTable';
import { formatRecordDateTime, getRecordTimestampMs, sortByNewest } from '../../utils/dateUtils';

const AllDonations = () => {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const fetchDonations = async () => {
    setLoading(true);
    try {
      const data = await getDonations();
      setDonations(sortByNewest(Array.isArray(data) ? data : [], ['donatedAt', 'createdAt', 'date']));
    } catch (error) {
      console.error('Error fetching donations:', error);
      toast.error('Failed to fetch donations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDonations();
  }, []);

  const exportToCSV = () => {
    if (!donations || donations.length === 0) {
      toast.error('No donations available to export.');
      return;
    }
    const headers = ['Donation ID', 'Donor ID', 'Item Name', 'Quantity', 'Status', 'Donated At', 'NGO Request ID'];
    const rows = filteredDonations.map((d) => [
      `"${d.id || d._id || ''}"`,
      `"${d.donorId || ''}"`,
      `"${(d.itemName || '').replace(/"/g, '""')}"`,
      d.quantity || 0,
      `"${d.status || 'PENDING'}"`,
      `"${formatRecordDateTime(d, ['donatedAt', 'createdAt', 'date'])}"`,
      `"${d.ngoRequestId || ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Admin_All_Donations_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Admin donations CSV exported!');
  };

  const filteredDonations = donations.filter((d) => {
    const q = searchTerm.toLowerCase();
    const itemMatch = (d.itemName || '').toLowerCase().includes(q);
    const donorMatch = String(d.donorId || '').toLowerCase().includes(q);
    const ngoMatch = String(d.ngoRequestId || '').toLowerCase().includes(q);
    const idMatch = String(d.id || d._id || '').toLowerCase().includes(q);
    const matchesSearch = itemMatch || donorMatch || ngoMatch || idMatch;

    const statusStr = (d.status || '').toString().toUpperCase();
    if (filterStatus !== 'ALL') return matchesSearch && statusStr === filterStatus;
    return matchesSearch;
  });

  const columns = [
    {
      key: 'id',
      label: 'Donation ID',
      width: '130px',
      render: (d) => <CopyableId value={d.id || d._id} prefix="#" />,
    },
    {
      key: 'itemName',
      label: 'Item & Donor',
      sortable: true,
      sortValue: (d) => d.itemName || '',
      minWidth: '210px',
      render: (d) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div className="dt-icon-box" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
            <MdInventory />
          </div>
          <div className="dt-cell-stack">
            <span className="dt-cell-primary">{d.itemName || 'Relief Item'}</span>
            <span className="dt-cell-secondary">Donor: {d.donorId || 'Anonymous'}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'quantity',
      label: 'Qty',
      sortable: true,
      align: 'right',
      sortValue: (d) => Number(d.quantity) || 0,
      width: '90px',
      render: (d) => (
        <span className="dt-num" style={{ color: '#0284c7' }}>
          {d.quantity ?? 0}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (d) => d.status || '',
      width: '130px',
      render: (d) => <StatusBadge status={d.status} />,
    },
    {
      key: 'donatedAt',
      label: 'Donated At',
      sortable: true,
      defaultDir: 'desc',
      sortValue: (d) => getRecordTimestampMs(d, ['donatedAt', 'createdAt', 'date']),
      width: '150px',
      render: (d) => <DateTimeCell record={d} keys={['donatedAt', 'createdAt', 'date']} />,
    },
    {
      key: 'ngoRequestId',
      label: 'NGO Request',
      width: '140px',
      render: (d) => <CopyableId value={d.ngoRequestId} prefix="#" />,
    },
  ];

  return (
    <div className="page-container animate-fade-in-up">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <MdVolunteerActivism style={{ color: 'var(--accent-emerald)' }} /> All Relief Donations
          </h1>
          <p className="page-subtitle">View and audit all aid contributions pledged by donors.</p>
        </div>
        <div className="my-reports-header-actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn-export-csv" onClick={exportToCSV} disabled={donations.length === 0}>
            <MdDownload /> Export CSV
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchDonations}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      {!loading && donations.length > 0 && (
        <div className="filter-toolbar">
          <div className="search-box-wrapper">
            <MdSearch className="search-icon-inside" />
            <input
              type="text"
              className="search-box-input"
              placeholder="Search by item name, donor ID, donation ID, or NGO request ID..."
              aria-label="Search all donations"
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
            {['ALL', 'PENDING', 'ACCEPTED', 'DISPATCHED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED'].map((status) => (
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
          data={filteredDonations}
          rowKey={(d, idx) => d.id || d._id || idx}
          recordLabel="donations"
          defaultSortKey="donatedAt"
          defaultSortDir="desc"
          emptyState={
            <div className="glass-card empty-state">
              <MdVolunteerActivism className="empty-state-icon" />
              <p className="empty-state-text">
                {donations.length === 0 ? 'No donations found.' : 'No donations matching search filter.'}
              </p>
            </div>
          }
          renderMobileCard={(donation, idx) => (
            <div key={donation.id || donation._id || idx} className="admin-donation-card">
              <div className="admin-card-header">
                <div className="admin-card-title">{donation.itemName || 'N/A'}</div>
                <StatusBadge status={donation.status} />
              </div>
              <div className="admin-card-meta">
                <span>Qty: <strong style={{ color: '#0284c7' }}>{donation.quantity ?? 0}</strong></span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <MdAccessTime size={12} /> {formatRecordDateTime(donation, ['donatedAt', 'createdAt', 'date'])}
                </span>
              </div>
              <div className="admin-card-meta" style={{ marginTop: '2px' }}>
                <span className="admin-card-id">Donor: {donation.donorId || 'N/A'}</span>
                <CopyableId value={donation.ngoRequestId} prefix="Req #" />
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
};

export default AllDonations;
