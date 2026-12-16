// Pictos SVG en ligne (aucune image, aucune dépendance) pour « Ma page web ». Décoratifs : le texte voisin les dit.

const TRAIT = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const DESSINS: Record<string, React.ReactNode> = {
  page: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
    </>
  ),
  photo: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="2" />
      <circle cx="12" cy="13" r="3.5" />
      <path d="M8.5 6l1.2-2h4.6l1.2 2" />
    </>
  ),
  reseaux: (
    <>
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
    </>
  ),
  relire: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  retirer: (
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 010 12h-3" />
    </>
  ),
  gratuit: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15 9.2A3.6 3.6 0 0012 8c-1.8 0-3 1.2-3 4s1.2 4 3 4a3.6 3.6 0 003-1.2M7.5 11h5M7.5 13h5" />
    </>
  ),
  facultatif: <path d="M5 5l7 7-7 7M13 5l7 7-7 7" />,
  valider: (
    <>
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  non: <path d="M6 6l12 12M18 6L6 18" />,
};

export function Picto({ nom, className }: { nom: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...TRAIT}
    >
      {DESSINS[nom]}
    </svg>
  );
}
