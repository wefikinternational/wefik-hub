import Select from '@/components/ui/Select';

export default function Pagination({
  page,
  totalPages,
  setPage,
  limit,
  setLimit,
  limitOptions = [10, 20, 50, 100],
  totalItems,
}: {
  page: number;
  totalPages: number;
  setPage: (p: number | ((prev: number) => number)) => void;
  limit?: number;
  setLimit?: (limit: number) => void;
  limitOptions?: number[];
  totalItems?: number;
}) {
  if (totalPages <= 1 && !setLimit) return null;

  const currentLimit = limit || 10;
  const startItem = totalItems ? Math.min((page - 1) * currentLimit + 1, totalItems) : (page - 1) * currentLimit + 1;
  const endItem = totalItems ? Math.min(page * currentLimit, totalItems) : page * currentLimit;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-5 py-3.5 bg-white border-t border-gray-100 mt-2">
      {/* Left side: Rows per page & Details */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 font-medium">
        {setLimit && (
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <div className="w-20">
              <Select
                value={String(currentLimit)}
                onChange={(val) => {
                  if (val) {
                    setLimit(Number(val));
                    setPage(1);
                  }
                }}
                options={limitOptions.map((opt) => ({
                  value: String(opt),
                  label: String(opt),
                }))}
                required
                direction="up"
                usePortal={false}
                triggerClassName="!h-8 !px-2.5 text-xs font-semibold"
              />
            </div>
          </div>
        )}

        {totalItems !== undefined && totalItems > 0 && (
          <span className="text-gray-500">
            Showing <span className="font-semibold text-gray-800">{startItem}</span> to{' '}
            <span className="font-semibold text-gray-800">{endItem}</span> of{' '}
            <span className="font-semibold text-gray-800">{totalItems}</span> results
          </span>
        )}
      </div>

      {/* Right side: Page Navigation */}
      {totalPages >= 1 && (
        <div className="flex items-center gap-1.5">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg"
            title="Previous Page"
          >
            «
          </button>

          {(() => {
            const pages = [];
            if (totalPages <= 6) {
              for (let i = 1; i <= totalPages; i++) pages.push(i);
            } else {
              if (page <= 3) {
                pages.push(1, 2, 3, 4, 5, '...', totalPages);
              } else if (page >= totalPages - 2) {
                pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
              } else {
                pages.push(1, '...', page - 1, page, page + 1, '...', totalPages);
              }
            }

            return pages.map((p, idx) => (
              <button
                key={idx}
                disabled={p === '...'}
                onClick={() => typeof p === 'number' && setPage(p)}
                className={`w-8 h-8 flex items-center justify-center rounded-md text-sm font-medium transition-colors ${
                  p === page
                    ? 'bg-brand-500 text-white border-none shadow-sm font-bold'
                    : p === '...'
                    ? 'text-gray-400 cursor-default'
                    : 'text-gray-600 border border-gray-300 hover:bg-gray-50'
                }`}
              >
                {p}
              </button>
            ));
          })()}

          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg"
            title="Next Page"
          >
            »
          </button>
        </div>
      )}
    </div>
  );
}
