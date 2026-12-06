/** Registration-mark wordmark: the target is a printer's register mark. */
export function Wordmark({ light = false }: { light?: boolean }) {
  const ink = light ? '#FFFFFF' : '#23272E';
  return (
    <span className="flex items-center gap-2">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle cx="13" cy="13" r="7.5" fill="none" stroke={ink} strokeWidth="1.6" />
        <circle cx="13" cy="13" r="3" fill="#E6007E" />
        <path d="M13 0v26M0 13h26" stroke={ink} strokeWidth="1.2" />
      </svg>
      <span className="font-head text-[17px] font-bold leading-none tracking-tight" style={{ color: ink }}>
        Digital Heroes<span className="hidden font-medium text-magenta min-[380px]:inline"> print</span>
      </span>
    </span>
  );
}
