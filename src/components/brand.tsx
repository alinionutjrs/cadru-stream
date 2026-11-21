export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className="brand-mark-svg">
      {/* clapă */}
      <path d="M6 13.5 L34 8.2 L34.8 12.4 L6.8 17.6 Z" fill="currentColor" />
      <path d="M10.6 8.9 L13.4 14.2" stroke="#04120B" strokeWidth="2.1" />
      <path d="M17.4 7.7 L20.2 13" stroke="#04120B" strokeWidth="2.1" />
      <path d="M24.2 6.4 L27 11.7" stroke="#04120B" strokeWidth="2.1" />
      <path d="M31 5.2 L33.8 10.5" stroke="#04120B" strokeWidth="2.1" />
      {/* corp */}
      <path d="M6 18.5 C6 17.4 6.9 16.5 8 16.6 L32.5 12.9 C33.6 12.7 34.5 13.6 34.5 14.7 L34.5 30 C34.5 32.8 32.3 35 29.5 35 L11 35 C8.2 35 6 32.8 6 30 Z" fill="currentColor" />
      {/* ochi */}
      <circle cx="20.5" cy="25" r="5.6" fill="#04120B" />
      <circle cx="22" cy="23.6" r="1.7" fill="#FFFFFF" />
    </svg>
  );
}

export function Brand({ footer = false }: { footer?: boolean }) {
  return (
    <span className={`brand ${footer ? "footer-brand" : ""}`}>
      <BrandMark size={footer ? 40 : 32} />
      <span className="brand-word">CADRU</span>
    </span>
  );
}
