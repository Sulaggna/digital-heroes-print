export function Thumb({ svg, label, className = 'h-24 w-32' }: { svg: string | null; label: string; className?: string }) {
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-ctl bg-plate p-2 ${className}`} role="img" aria-label={label}>
      {svg ? <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full [&>svg]:drop-shadow-sm" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="text-xs text-ink-faint">Uploaded file</span>}
    </div>
  );
}
