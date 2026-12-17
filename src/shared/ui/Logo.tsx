const DOTS = [
  [18, 66],
  [32, 50],
  [46, 60],
  [60, 40],
];

/** "Jejak sinyal": the trail of answers ending on the signal. The small dots are dropped at header size and below. */
export function LogoMark({ size = 34, onDark = false }: { size?: number; onDark?: boolean }) {
  const small = size <= 34;
  const line = onDark ? "#FFFFFF" : "#EFEBFF";
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" className="shrink-0">
      <rect width="96" height="96" rx="28" fill={onDark ? "var(--accent)" : "var(--foreground)"} />
      <polyline
        points="18,66 32,50 46,60 60,40 76,26"
        fill="none"
        stroke={line}
        strokeWidth={small ? 6.5 : 5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {small ? null : DOTS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.5" fill={line} />)}
      <circle cx="76" cy="26" r={small ? 9 : 8} fill="var(--lime)" />
    </svg>
  );
}
