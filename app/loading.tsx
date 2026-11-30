export default function Loading() {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black">
      <div className="flex flex-col items-center gap-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-zinc-700 border-t-lime-400" />

        <p className="text-sm uppercase tracking-[0.4em] text-white">
          Loading...
        </p>
      </div>
    </div>
  );
}