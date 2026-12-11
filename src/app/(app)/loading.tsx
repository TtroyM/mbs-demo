/**
 * Shown while a page loads its data (it can take a moment on a weak jobsite
 * signal). Gray shapes where the banner, figures and cards will land, so the
 * screen never sits blank and nothing jumps around when the page arrives.
 */
export default function Loading() {
  const block = "rounded-md bg-slate-200/80";
  return (
    <div role="status" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading… / Cargando…</span>

      {/* Banner */}
      <div className="mb-6 h-36 rounded-xl bg-brand-green-dark/15 sm:h-44" />

      {/* Figures */}
      <div className="mb-8 grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`space-y-3 border-slate-200 p-4 sm:p-5 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b lg:border-b-0" : ""} lg:border-r lg:last:border-r-0`}
          >
            <div className={`h-3.5 w-24 ${block}`} />
            <div className={`h-8 w-16 ${block}`} />
          </div>
        ))}
      </div>

      {/* Cards */}
      <div className={`mb-4 h-6 w-40 ${block}`} />
      <div className="grid gap-3 xl:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className={`h-6 w-2/3 ${block}`} />
            <div className={`h-4 w-1/2 ${block}`} />
            <div className={`h-3 w-full rounded-full ${block}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
