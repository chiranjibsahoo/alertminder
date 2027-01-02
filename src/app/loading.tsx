export default function Loading() {
  return (
    <div
      className="space-y-4 animate-pulse"
      role="status"
      aria-label="Loading page"
    >
      <div className="h-24 rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-36 rounded-2xl bg-slate-200/70" />
        <div className="h-36 rounded-2xl bg-slate-200/70" />
      </div>
      <div className="h-48 rounded-2xl bg-slate-200/70" />
    </div>
  );
}
