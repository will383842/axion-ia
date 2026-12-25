/**
 * Pictogrammes du hub Implantations v2027 (maquette 37) : tracé au trait, couleur héritée (`currentColor`), un point
 * d'accent via `--ac`. Décoratifs (`aria-hidden`). Serveur seulement.
 */
export function FlecheIm({ taille = 20 }: { taille?: number }) {
  return (
    <svg
      className="imh-fl"
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const TRACES = {
  recherche: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5.5 5.5" />
      <path d="M8 11l1.6 1.6L13 9" />
    </>
  ),
  equipe: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19c.4-3.4 2.8-5.4 6-5.4s5.6 2 6 5.4" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16.5 14c2.6 0 4.2 1.5 4.5 4" />
    </>
  ),
  drapeau: (
    <>
      <path d="M6 21V4" />
      <path d="M6 5h11l-2.2 3.5L17 12H6" />
    </>
  ),
} as const;

export function PicMoment({ nom }: { nom: keyof typeof TRACES }) {
  return (
    <svg
      className="imh-pic"
      width="38"
      height="38"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TRACES[nom]}
    </svg>
  );
}
