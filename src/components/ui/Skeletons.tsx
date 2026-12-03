export function KpiSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
          <div className="h-3.5 w-24 bg-slate-200 rounded mb-3" />
          <div className="h-7 w-36 bg-slate-200 rounded mb-2" />
          <div className="h-3 w-28 bg-slate-100 rounded" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse">
      <div className="h-11 bg-slate-50 border-b border-slate-200 px-4 flex items-center gap-4">
        <div className="h-3 w-24 bg-slate-200 rounded" />
        <div className="h-3 w-40 bg-slate-200 rounded" />
        <div className="h-3 w-20 bg-slate-200 rounded ml-auto" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-12 border-b border-slate-100 px-4 flex items-center gap-4">
          <div className="h-3.5 w-24 bg-slate-100 rounded" />
          <div className="h-3.5 w-48 bg-slate-200 rounded" />
          <div className="h-3.5 w-24 bg-slate-200 rounded ml-auto" />
        </div>
      ))}
    </div>
  );
}
