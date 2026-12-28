import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

/**
 * Semantic responsive table using container queries & sticky headers.
 */
export default function ResponsiveTable({
  caption,
  hideCaption = false,
  columns,
  rows,
  emptyMessage = 'No records found.',
  paginated = true,
  defaultPageSize = 10
}) {
  const captionId = useId();
  const pageSizeSelectId = useId();
  const tableWrapperRef = useRef(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [sortState, setSortState] = useState({ key: null, dir: null });
  const [scrollState, setScrollState] = useState({ up: false, down: false });

  const toggleSort = (col) => {
    if (!col.sortValue && !col.sortable) return;
    setSortState((prev) => {
      if (prev.key !== col.key) return { key: col.key, dir: 'asc' };
      if (prev.dir === 'asc') return { key: col.key, dir: 'desc' };
      return { key: null, dir: null };
    });
    setPage(1);
  };

  const activeSortCol = sortState.key ? columns.find((c) => c.key === sortState.key) : null;
  const sortedRows =
    activeSortCol && sortState.dir
      ? [...rows].sort((a, b) => {
          const valA = activeSortCol.sortValue ? activeSortCol.sortValue(a) : a[activeSortCol.key];
          const valB = activeSortCol.sortValue ? activeSortCol.sortValue(b) : b[activeSortCol.key];
          let cmp = 0;
          if (typeof valA === 'number' && typeof valB === 'number') {
            cmp = valA - valB;
          } else {
            cmp = String(valA ?? '').localeCompare(String(valB ?? ''), undefined, {
              numeric: true,
              sensitivity: 'base'
            });
          }
          return sortState.dir === 'asc' ? cmp : -cmp;
        })
      : rows;

  const totalRows = sortedRows.length;
  const totalPages = paginated ? Math.max(1, Math.ceil(totalRows / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const visibleRows = paginated
    ? sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize)
    : sortedRows;

  const hasColumnFilters = columns.some((c) => Boolean(c.headerFilter));

  const syncScrollState = useCallback(() => {
    const el = tableWrapperRef.current;
    if (!el) return;
    const up = el.scrollTop > 2;
    const down = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setScrollState((prev) => (prev.up === up && prev.down === down ? prev : { up, down }));
  }, []);

  useEffect(() => {
    const el = tableWrapperRef.current;
    if (!el) return undefined;
    syncScrollState();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncScrollState) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncScrollState);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncScrollState);
    };
  }, [syncScrollState, visibleRows.length, pageSize, safePage]);

  const scrollTableBy = (delta) => {
    tableWrapperRef.current?.scrollBy({ top: delta, behavior: 'smooth' });
  };

  const startIndex = totalRows === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalRows);

  const labelStyle = {};
  columns.forEach((col, index) => {
    if (index > 0) {
      labelStyle[`--label-${index + 1}`] = `"${col.label}"`;
    }
  });

  return (
    <>
      <div
        ref={tableWrapperRef}
        onScroll={syncScrollState}
        tabIndex={0}
        role="region"
        aria-labelledby={caption ? captionId : undefined}
        className="table-wrapper"
      >
        <table className="data-table" style={labelStyle}>
          {caption && (
            <caption id={captionId} className={hideCaption ? 'visually-hidden' : undefined}>
              {caption}
            </caption>
          )}
          <thead>
            <tr>
              {columns.map((col) => {
                const ColIcon = col.icon;
                const isSortable = Boolean(col.sortValue || col.sortable);
                const sortDir = sortState.key === col.key ? sortState.dir : null;
                const SortIcon =
                  sortDir === 'asc' ? ArrowUp : sortDir === 'desc' ? ArrowDown : ArrowUpDown;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      sortDir === 'asc'
                        ? 'ascending'
                        : sortDir === 'desc'
                          ? 'descending'
                          : undefined
                    }
                  >
                    {isSortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className="th-inner"
                        style={{
                          background: 'transparent',
                          border: 0,
                          padding: 0,
                          color: sortDir ? 'var(--accent)' : 'inherit',
                          font: 'inherit',
                          textTransform: 'inherit',
                          letterSpacing: 'inherit',
                          cursor: 'pointer'
                        }}
                      >
                        {ColIcon && <ColIcon size={13} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />}
                        <span>{col.label}</span>
                        <SortIcon size={13} aria-hidden="true" style={{ opacity: sortDir ? 1 : 0.45 }} />
                      </button>
                    ) : (
                      <span className="th-inner">
                        {ColIcon && <ColIcon size={13} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />}
                        <span>{col.label}</span>
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
            {hasColumnFilters && (
              <tr>
                {columns.map((col) => (
                  <th
                    key={`${col.key}-filter`}
                    scope="col"
                    style={{
                      padding: '0.35rem 0.55rem',
                      background: '#f8fafc',
                      fontWeight: 400,
                      textTransform: 'none',
                      letterSpacing: 'normal'
                    }}
                  >
                    {col.headerFilter || null}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr key={row.id || row.doctor_id || row.patient_id || idx}>
                  {columns.map((col, colIndex) => {
                    const content = col.render ? col.render(row) : row[col.key] ?? '—';
                    if (colIndex === 0) {
                      return (
                        <th key={col.key} scope="row">
                          {content}
                        </th>
                      );
                    }
                    return <td key={col.key}>{content}</td>;
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {paginated && (
        <div
          className="pagination-bar pagination-bar--compact"
          style={{ justifyContent: scrollState.up || scrollState.down ? 'space-between' : 'flex-end' }}
        >
          {(scrollState.up || scrollState.down) && (
            <div className="pagination-nav-arrows" aria-label="Scroll list">
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => scrollTableBy(-240)}
                disabled={!scrollState.up}
                aria-label="Scroll up"
                title="Scroll up"
              >
                <ChevronUp size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => scrollTableBy(240)}
                disabled={!scrollState.down}
                aria-label="Scroll down"
                title="Scroll down"
              >
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="pagination-right-group">
            <label htmlFor={pageSizeSelectId} className="pagination-size-label">
              <span>Rows per page:</span>
              <select
                id={pageSizeSelectId}
                className="pagination-select"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 20, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>

            <span className="pagination-range">
              {startIndex}–{endIndex} of {totalRows}
            </span>

            <div className="pagination-nav-arrows">
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                aria-label="Next page"
              >
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
