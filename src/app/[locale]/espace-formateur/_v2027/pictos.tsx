/**
 * Pictogrammes au trait de l'espace formateur v2027 (grille 24 × 24, trait 2 px, bouts ronds, `currentColor` : charte § 11).
 * Rendus par le SERVEUR, sans `lucide-react` (sa base est un module client, copié dans le chunk de chaque page de
 * l'espace : cf. `icones-navigation.tsx`). Décor : `aria-hidden`. La couleur vient de la feuille de la page.
 */
const TRACES = {
  fleche: ["M5 12h14", "m13 6 6 6-6 6"],
  coche: ["m5 12.5 4.5 4.5L19 7.5"],
  calendrier: [
    "M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5Z",
    "M3.5 10h17M8 3v4M16 3v4",
  ],
  plume: ["m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z", "m14 7 3 3", "M13 20h7"],
  horloge: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 7v5.5l3.5 2"],
  lieu: [
    "M12 21s7-6.1 7-11.5a7 7 0 1 0-14 0C5 14.9 12 21 12 21Z",
    "M14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  ],
  ecran: [
    "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
    "M9 21h6M12 17v4",
  ],
  telephone: [
    "M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z",
  ],
  groupe: [
    "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
  personne: [
    "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    "M5 20c.6-3.6 3.3-5.5 7-5.5s6.4 1.9 7 5.5",
  ],
  telecharger: ["M12 4v11", "m7 10.5 5 5 5-5", "M5 20h14"],
  classeur: [
    "M3.5 7.5A2.5 2.5 0 0 1 6 5h4l2 2.5h6A2.5 2.5 0 0 1 20.5 10v7A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17z",
  ],
  euro: ["M17.5 6.5a6.5 6.5 0 1 0 0 11", "M4.5 10.5h9M4.5 13.5h8"],
  cle: ["M14 10a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z", "m13 12.5 7.5 7.5M17 16.5l2-2"],
  courrier: [
    "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Z",
    "m4 7 8 6 8-6",
  ],
  livre: [
    "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z",
    "M4 20.5A2.5 2.5 0 0 0 6.5 23H20",
  ],
  carnet: [
    "M7 3.5h10A2.5 2.5 0 0 1 19.5 6v12a2.5 2.5 0 0 1-2.5 2.5H7z",
    "M7 3.5v17M4.5 7.5h3M4.5 12h3M4.5 16.5h3M11 8.5h5M11 12h5",
  ],
  etapes: ["M6.5 6.5h.01M6.5 12h.01M6.5 17.5h.01", "M10.5 6.5h8M10.5 12h8M10.5 17.5h8"],
  boussole: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "m15.5 8.5-2 5-5 2 2-5z"],
  badge: ["M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z"],
} as const;

export type NomPicto = keyof typeof TRACES;

export function Picto({ nom, classe = "fv-pic" }: { nom: NomPicto; classe?: string }) {
  return (
    <svg
      className={classe}
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
