import { useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const totalRows = rows.length;
  const totalPages = paginated ? Math.max(1, Math.ceil(totalRows / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const visibleRows = paginated
    ? rows.slice((safePage - 1) * pageSize, safePage * pageSize)
    : rows;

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
                return (
                  <th key={col.key} scope="col">
                    <span className="th-inner">
                      {ColIcon && <ColIcon size={13} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />}
                      <span>{col.label}</span>
                    </span>
                  </th>
                );
              })}
            </tr>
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
        <div className="pagination-bar pagination-bar--compact">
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
