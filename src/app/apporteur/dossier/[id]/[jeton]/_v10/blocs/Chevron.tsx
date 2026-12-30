/** Le signe d'un repli natif : il se retourne quand le `<details className="group">` est ouvert. Décoratif. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      data-chevron=""
      viewBox="0 0 24 24"
      className={`size-6 shrink-0 group-open:rotate-180 ${className}`.trim()}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
