// Scan-frame mark with one lime pixel: the watermark Detecter found.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 12V4h8M20 4h8v8M28 20v8h-8M12 28H4v-8"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="square"
      />
      <rect x="11" y="11" width="10" height="10" fill="var(--accent-bg)" />
    </svg>
  )
}
