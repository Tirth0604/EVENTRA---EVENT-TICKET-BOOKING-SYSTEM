export function FullPageLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-muted">
        <span className="size-3 animate-ping rounded-full bg-brand" aria-hidden />
        Loading
      </div>
    </div>
  );
}
