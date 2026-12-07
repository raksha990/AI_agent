import type { Book } from '../types/library.ts';

interface CategoryChartProps {
  books: Book[];
}

export function CategoryChart({ books }: CategoryChartProps) {
  const categoryStats = new Map<string, { total: number; available: number }>();

  for (const b of books) {
    const entry = categoryStats.get(b.category) ?? { total: 0, available: 0 };
    entry.total += 1;
    if (b.availability === 'Available' && b.quantity > 0) {
      entry.available += 1;
    }
    categoryStats.set(b.category, entry);
  }

  const rows = Array.from(categoryStats.entries())
    .map(([category, stats]) => ({ category, ...stats }))
    .sort((a, b) => b.total - a.total);

  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Catalog Distribution by Category</h3>
          <p className="mt-0.5 text-sm text-slate-500">
            Total titles compared against currently available copies
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-700" aria-hidden="true" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" aria-hidden="true" />
            Out of Stock
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {rows.map((row) => {
          const totalPct = (row.total / maxTotal) * 100;
          const availPct = row.total > 0 ? (row.available / row.total) * 100 : 0;
          return (
            <div key={row.category} className="grid grid-cols-12 items-center gap-3 text-sm">
              <div className="col-span-5 truncate text-slate-700" title={row.category}>
                {row.category}
              </div>
              <div className="col-span-5">
                <div
                  className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100"
                  role="img"
                  aria-label={`${row.category}: ${row.available} of ${row.total} available`}
                >
                  <div
                    className="h-full overflow-hidden rounded-sm bg-slate-200"
                    style={{ width: `${totalPct}%` }}
                  >
                    <div
                      className="h-full bg-blue-700"
                      style={{ width: `${availPct}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="col-span-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                {row.available}/{row.total}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
