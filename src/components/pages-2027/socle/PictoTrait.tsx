/**
 * Pictogrammes au trait (24 × 24, `currentColor`) des pages de confiance : charte éditoriale et corrections.
 * Tracés repris des maquettes `33-methodo-transparence`. Décor : `aria-hidden`, aucun fichier d'image, aucun JavaScript.
 * La couleur vient de la feuille CSS de la page (jamais d'un hex ici).
 */
const TRACES = {
  recherche: ["M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z", "m16 16 4.5 4.5"],
  stylo: ["m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z", "m14 7 3 3"],
  etincelle: [
    "M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z",
    "M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z",
  ],
  oeil: [
    "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z",
    "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  ],
  coche: ["m5 12.5 4.5 4.5L19 7.5"],
  bouclier: ["M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z", "m9 12 2.2 2.2L15.5 10"],
  drapeau: ["M5 21V4M5 4h11l-2 4 2 4H5"],
  boussole: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "m15.5 8.5-2 5-5 2 2-5z"],
  courbe: ["M4 20V5M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  equipe: [
    "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
  livre: [
    "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z",
    "M4 20.5A2.5 2.5 0 0 0 6.5 23H20",
  ],
  calendrier: [
    "M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5Z",
    "M3.5 10h17M8 3v4M16 3v4",
  ],
  porteVoix: ["M4 10v4h3l8 4V6L7 10zM18.5 9.5a4 4 0 0 1 0 5"],
  cible: [
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
    "M13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0Z",
  ],
  courrier: [
    "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Z",
    "m4 7 8 6 8-6",
  ],
  horloge: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 7v5.5l3.5 2"],
  boucle: [
    "M4 12a8 8 0 0 1 13.5-5.8L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.5 5.8L4 15.5M4 20v-4.5h4.5",
  ],
  fleche: ["M5 12h14M13 6l6 6-6 6"],
} as const;

export type NomPictoTrait = keyof typeof TRACES;

export function PictoTrait({ nom, classe = "cc-pic" }: { nom: NomPictoTrait; classe?: string }) {
  return (
    <svg
      className={classe}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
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
