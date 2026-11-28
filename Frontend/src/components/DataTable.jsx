import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  MdArrowDownward,
  MdArrowUpward,
  MdCheck,
  MdChevronLeft,
  MdChevronRight,
  MdContentCopy,
  MdUnfoldMore,
  MdViewAgenda,
  MdViewHeadline,
} from 'react-icons/md';
import { splitRecordDateTime } from '../utils/dateUtils';

/**
 * Compact copyable monospace identifier chip (e.g. for 24-char ObjectIds).
 */
export const CopyableId = ({ value, prefix = '', sliceLen = 8, fallback = '—' }) => {
  const [copied, setCopied] = useState(false);

  if (!value) {
    return <span className="dt-muted">{fallback}</span>;
  }

  const str = String(value);
  const short =
    str.length > sliceLen + 4
      ? `${str.slice(0, Math.ceil(sliceLen / 2))}…${str.slice(-Math.floor(sliceLen / 2))}`
      : str;

  const handleCopy = (e) => {
    e.stopPropagation();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(str)
        .then(() => {
          setCopied(true);
          toast.success('Copied ID to clipboard');
          setTimeout(() => setCopied(false), 1800);
        })
        .catch(() => {
          toast.error('Unable to copy automatically');
        });
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`${str} (click to copy)`}
      className={`dt-id-chip ${copied ? 'is-copied' : ''}`}
    >
      <span>{prefix}{short}</span>
      {copied ? <MdCheck size={12} /> : <MdContentCopy size={11} className="dt-id-copy-icon" />}
    </button>
  );
};

/**
 * Two-line tabular date + time cell with full timestamp tooltip.
 */
export const DateTimeCell = ({ record, keys }) => {
  const { date, time, full } = splitRecordDateTime(record, keys);
  if (date === 'N/A') {
    return <span className="dt-muted">—</span>;
  }

  return (
    <div className="dt-datetime" title={full}>
      <span className="dt-datetime-date">{date}</span>
      {time && <span className="dt-datetime-time">{time}</span>}
    </div>
  );
};

const getPageRange = (current, total) => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push('…-left');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (current < total - 2) pages.push('…-right');
  pages.push(total);
  return pages;
};

/**
 * Enterprise-grade responsive DataTable with sticky headers, sorting,
 * density toggle, pagination, and mobile card fallback.
 */
const DataTable = ({
  columns = [],
  data = [],
  rowKey,
  recordLabel = 'records',
  defaultSortKey = null,
  defaultSortDir = 'desc',
  defaultPageSize = 10,
  pageSizeOptions = [8, 10, 20, 50],
  renderMobileCard,
  headerExtra = null,
  emptyState = null,
}) => {
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState(defaultSortDir);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [density, setDensity] = useState('comfortable');
  const shellRef = useRef(null);

  const handleSort = (col) => {
    if (!col.sortable) return;
    if (sortKey === col.key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(col.key);
      setSortDir(col.defaultDir || 'asc');
    }
    setPage(1);
  };

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const activeCol = columns.find((c) => c.key === sortKey);
    if (!activeCol) return data;

    return [...data].sort((a, b) => {
      const avRaw = activeCol.sortValue ? activeCol.sortValue(a) : a?.[sortKey];
      const bvRaw = activeCol.sortValue ? activeCol.sortValue(b) : b?.[sortKey];

      const av = typeof avRaw === 'number' ? avRaw : (avRaw ?? '').toString().toLowerCase();
      const bv = typeof bvRaw === 'number' ? bvRaw : (bvRaw ?? '').toString().toLowerCase();

      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, columns, sortKey, sortDir]);

  const totalCount = sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const goToPage = (nextPage) => {
    setPage(nextPage);
    if (shellRef.current) {
      const rect = shellRef.current.getBoundingClientRect();
      if (rect.top < 72) {
        window.scrollTo({
          top: Math.max(0, window.scrollY + rect.top - 80),
          behavior: 'smooth',
        });
      }
    }
  };

  const pagedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safePage, pageSize]);

  if (totalCount === 0 && emptyState) {
    return emptyState;
  }

  const startRow = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRow = Math.min(safePage * pageSize, totalCount);
  const pageNumbers = getPageRange(safePage, totalPages);

  return (
    <div ref={shellRef} className={`dt-shell ${density === 'compact' ? 'dt-density-compact' : 'dt-density-comfortable'}`}>
      {/* Top metadata & density strip */}
      <div className="dt-header-bar">
        <div className="dt-header-left">
          <span className="dt-count-pill">{totalCount}</span>
          <span className="dt-range-text">
            Showing <strong>{startRow}–{endRow}</strong> of <strong>{totalCount}</strong> {recordLabel}
          </span>
          {headerExtra}
        </div>

        <div className="dt-header-right desktop-only-flex">
          <div className="dt-density-toggle" role="group" aria-label="Row density">
            <button
              type="button"
              className={`dt-density-btn ${density === 'comfortable' ? 'active' : ''}`}
              onClick={() => setDensity('comfortable')}
              title="Comfortable row density"
            >
              <MdViewAgenda size={14} />
              <span>Comfortable</span>
            </button>
            <button
              type="button"
              className={`dt-density-btn ${density === 'compact' ? 'active' : ''}`}
              onClick={() => setDensity('compact')}
              title="Compact row density"
            >
              <MdViewHeadline size={14} />
              <span>Compact</span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop table */}
      <div className={renderMobileCard ? 'desktop-only-table' : ''}>
        <div className="dt-scroll">
          <table className="dt-table">
            <thead>
              <tr>
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  const alignClass =
                    col.align === 'right'
                      ? 'dt-align-right'
                      : col.align === 'center'
                      ? 'dt-align-center'
                      : 'dt-align-left';

                  return (
                    <th
                      key={col.key}
                      className={`${alignClass} ${col.sortable ? 'dt-th-sortable' : ''} ${
                        isSorted ? `dt-is-sorted sort-${sortDir}` : ''
                      } ${col.headerClassName || ''}`}
                      style={{
                        width: col.width,
                        minWidth: col.minWidth,
                      }}
                      tabIndex={col.sortable ? 0 : undefined}
                      aria-sort={
                        col.sortable
                          ? isSorted
                            ? sortDir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                          : undefined
                      }
                      onClick={col.sortable ? () => handleSort(col) : undefined}
                      onKeyDown={
                        col.sortable
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSort(col);
                              }
                            }
                          : undefined
                      }
                    >
                      <span className="dt-th-inner">
                        <span>{col.label}</span>
                        {col.sortable && (
                          <span className="dt-sort-icon" aria-hidden="true">
                            {!isSorted ? (
                              <MdUnfoldMore size={14} />
                            ) : sortDir === 'asc' ? (
                              <MdArrowUpward size={14} />
                            ) : (
                              <MdArrowDownward size={14} />
                            )}
                          </span>
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {pagedData.map((row, idx) => {
                const key = rowKey ? rowKey(row, idx) : row.id || row._id || idx;
                return (
                  <tr key={key}>
                    {columns.map((col) => {
                      const alignClass =
                        col.align === 'right'
                          ? 'dt-align-right'
                          : col.align === 'center'
                          ? 'dt-align-center'
                          : 'dt-align-left';
                      return (
                        <td
                          key={col.key}
                          className={`${alignClass} ${col.cellClassName || ''}`}
                        >
                          {col.render(row, idx)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards */}
      {renderMobileCard && (
        <div className="mobile-only-cards dt-mobile-list">
          {pagedData.map((row, idx) => renderMobileCard(row, idx))}
        </div>
      )}

      {/* Footer pagination bar */}
      <div className="dt-footer-bar">
        <div className="dt-footer-left">
          <label className="dt-pagesize-label">
            <span>Rows:</span>
            <select
              className="dt-pagesize-select"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <span className="dt-footer-info">
            Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
          </span>
        </div>

        {totalPages > 1 && (
          <div className="dt-pagination" role="navigation" aria-label="Table pagination">
            <button
              type="button"
              className="dt-page-btn"
              disabled={safePage <= 1}
              onClick={() => goToPage(Math.max(1, safePage - 1))}
              aria-label="Previous page"
            >
              <MdChevronLeft size={16} />
            </button>
            {pageNumbers.map((item) =>
              typeof item === 'string' ? (
                <span key={item} className="dt-page-ellipsis">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className={`dt-page-btn ${item === safePage ? 'active' : ''}`}
                  onClick={() => goToPage(item)}
                  aria-current={item === safePage ? 'page' : undefined}
                >
                  {item}
                </button>
              )
            )}
            <button
              type="button"
              className="dt-page-btn"
              disabled={safePage >= totalPages}
              onClick={() => goToPage(Math.min(totalPages, safePage + 1))}
              aria-label="Next page"
            >
              <MdChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default DataTable;
