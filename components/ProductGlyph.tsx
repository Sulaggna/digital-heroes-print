// Line drawings of each product family, drawn like a die-line: ink outline,
// magenta for the printed area. Used on the product hub tiles.

const ink = '#23272E';
const mag = '#E6007E';

export function ProductGlyph({ division, className = '' }: { division: string; className?: string }) {
  const common = { fill: 'none', stroke: ink, strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const art: Record<string, React.ReactNode> = {
    'labels-stickers': (
      <>
        <rect x="18" y="22" width="52" height="40" rx="5" {...common} />
        <rect x="30" y="34" width="52" height="40" rx="5" {...common} fill="#fff" />
        <path d="M70 74 L82 62" {...common} />
        <path d="M70 74 Q74 66 82 62" fill={mag} stroke={ink} strokeWidth="1.2" />
        <rect x="38" y="44" width="30" height="6" rx="1" fill={mag} />
        <path d="M38 58h22" {...common} />
      </>
    ),
    'race-numbers': (
      <>
        <rect x="14" y="24" width="72" height="52" rx="4" {...common} />
        <rect x="14" y="24" width="72" height="11" rx="4" fill={mag} />
        <text x="50" y="66" textAnchor="middle" fontFamily="var(--font-head)" fontWeight="700" fontSize="24" fill={ink}>042</text>
        {[22, 78].map((x) => [30, 70].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" {...common} />))}
      </>
    ),
    'mtb-boards': (
      <>
        <path d="M20 30 Q50 18 80 30 L76 72 Q50 80 24 72 Z" {...common} />
        <path d="M24 34 Q50 24 76 34 L73 68 Q50 75 27 68 Z" fill="#FFED00" stroke="none" />
        <text x="50" y="62" textAnchor="middle" fontFamily="var(--font-head)" fontWeight="700" fontSize="26" fill={ink}>27</text>
        {[34, 50, 66].map((x) => <rect key={x} x={x - 3} y="22" width="6" height="2" rx="1" fill={mag} />)}
      </>
    ),
    stamps: (
      <>
        <rect x="36" y="14" width="28" height="22" rx="4" {...common} />
        <path d="M42 36v10h16V36" {...common} />
        <rect x="24" y="46" width="52" height="16" rx="2" {...common} />
        <rect x="22" y="70" width="56" height="12" rx="1" fill="none" stroke={mag} strokeWidth="1.6" strokeDasharray="3 2" />
        <path d="M30 76h40" stroke={mag} strokeWidth="2" />
      </>
    ),
    trophies: (
      <>
        <path d="M34 16h32l-4 40H38z" {...common} />
        <path d="M44 28h12M42 36h16" stroke={mag} strokeWidth="2" />
        <rect x="30" y="56" width="40" height="8" {...common} />
        <rect x="24" y="64" width="52" height="14" rx="1" {...common} />
        <path d="M36 71h28" stroke={mag} strokeWidth="1.6" />
      </>
    ),
    'laser-cut': (
      <>
        <path d="M14 34h50a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10H14z" {...common} />
        <circle cx="22" cy="50" r="2.5" {...common} />
        <path d="M32 46h28M32 54h18" stroke={mag} strokeWidth="2" />
        <path d="M80 20 L86 14 M83 24 L92 22 M78 28 L84 34" stroke={mag} strokeWidth="1.4" />
        <path d="M74 44 L80 24" stroke={ink} strokeWidth="1" strokeDasharray="2 2" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 100 92" className={className} role="img" aria-hidden="true">
      {art[division] ?? art['labels-stickers']}
    </svg>
  );
}
