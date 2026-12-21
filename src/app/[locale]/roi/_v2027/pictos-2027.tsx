import type { ReactNode } from "react";

/**
 * Pictos de la maquette « simulateur » (viewBox 24). Deux familles, comme dans le sprite de la maquette :
 * `t-*` (trait 1,75 + pastille d'accent `.ac`) et `i-*` (trait 2). Locaux : aucun sprite global requis.
 */
const T: Record<string, { trace: ReactNode; pastille: [number, number] }> = {
  chart: { trace: <path d="M4 4v16h16M8 15l3.5-4.5 3 3L19 8" />, pastille: [19, 8] },
  clip: {
    trace: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
      </>
    ),
    pastille: [15, 17],
  },
  spark: {
    trace: <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />,
    pastille: [12, 12],
  },
  euro: {
    trace: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7.5 11h6M7.5 13.5h6" />
      </>
    ),
    pastille: [17, 7],
  },
  bolt: { trace: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />, pastille: [17, 6] },
  flag: { trace: <path d="M5 21V4M5 4h12l-2 4 2 4H5" />, pastille: [17, 4] },
  calc: {
    trace: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 7.5h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
      </>
    ),
    pastille: [16, 16],
  },
  cal: {
    trace: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M8.5 3v4M15.5 3v4" />
      </>
    ),
    pastille: [15, 15],
  },
  people: {
    trace: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
        <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
      </>
    ),
    pastille: [9, 8],
  },
  shield: {
    trace: (
      <>
        <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />
        <path d="M9 12l2.2 2.2L15.5 10" />
      </>
    ),
    pastille: [12, 3],
  },
};

const I: Record<string, ReactNode> = {
  cog: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  pen: <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" />,
  audit: (
    <>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  form: <path d="M22 10 12 5 2 10l10 5 10-5Z M6 12v5c3 2 9 2 12 0v-5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

export type NomPicto = keyof typeof T | keyof typeof I;

export function Picto({ nom }: { nom: NomPicto }) {
  const t = T[nom as string];
  if (t) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {t.trace}
        </g>
        <circle className="ac" cx={t.pastille[0]} cy={t.pastille[1]} r="2" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {I[nom as string]}
    </svg>
  );
}
