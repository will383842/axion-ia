/**
 * Pictogrammes au trait des pages carrières v2027 (grille 24 × 24, trait 2 px, bouts ronds : charte § 11).
 * Décor : `aria-hidden`, couleur héritée (`currentColor`), aucune image, aucun JavaScript.
 */
const TRACES = {
  code: ["M8 7l-5 5 5 5", "M16 7l5 5-5 5", "M13.5 5l-3 14"],
  etincelle: [
    "M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z",
    "M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z",
  ],
  barres: ["M4 20V5M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  stylo: ["m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z", "m14 7 3 3"],
  boussole: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "m15.5 8.5-2 5-5 2 2-5z"],
  loupe: ["M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z", "m16 16 4.5 4.5"],
  cible: [
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
    "M13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0Z",
  ],
  porteVoix: ["M4 10v4h3l8 4V6L7 10zM18.5 9.5a4 4 0 0 1 0 5"],
  calendrier: [
    "M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5Z",
    "M3.5 10h17M8 3v4M16 3v4",
  ],
  bulle: ["M4 5h16v11H10l-5 4v-4H4z"],
  equipe: [
    "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
  lieu: [
    "M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z",
    "M14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  ],
  contrat: ["M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6"],
  euro: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M15 8.6a4 4 0 1 0 0 6.8M7.5 11h5M7.5 13.5h5"],
  horloge: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 7v5.5l3.5 2"],
  main: [
    "M8 13V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7s-5-2-6.5-5L3 13.5c-.6-1.3 1-2.4 2-1.5z",
  ],
  diplome: [
    "M2.5 9 12 4.5 21.5 9 12 13.5z",
    "M6.5 11.5V16c1.5 1.5 3.4 2.2 5.5 2.2s4-.7 5.5-2.2v-4.5M21.5 9v5",
  ],
  coche: ["m5 12.5 4.5 4.5L19 7.5"],
  cadenas: ["M7 11V8a5 5 0 0 1 10 0v3", "M5.5 11h13v9h-13z"],
  lien: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1",
    "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  carnet: ["M6 3h12v18H6z", "M9 8h6M9 12h6M9 16h3"],
  fleche: ["M5 12h14M13 6l6 6-6 6"],
  courrier: [
    "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Z",
    "m4 7 8 6 8-6",
  ],
  camera: ["M3.5 7h11v10h-11z", "m14.5 10.5 6-3v9l-6-3"],
  reglages: [
    "M4 7h9M17 7h3M4 17h3M11 17h9",
    "M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  ],
  copie: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
} as const;

export type NomPicto = keyof typeof TRACES;

export function Picto({ nom, classe = "car-pic" }: { nom: NomPicto; classe?: string }) {
  return (
    <svg
      className={classe}
      viewBox="0 0 24 24"
      width="24"
      height="24"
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

/** Pictogramme et teinte d'aplat d'une catégorie de métier (touches du § 5.2 de la charte, jamais une famille de personne). */
const METIERS: Record<string, { picto: NomPicto; teinte: string }> = {
  developpement: { picto: "code", teinte: "peche" },
  ia: { picto: "etincelle", teinte: "safran" },
  data: { picto: "barres", teinte: "lime" },
  design: { picto: "stylo", teinte: "framboise" },
  produit: { picto: "boussole", teinte: "jaune" },
  conseil: { picto: "loupe", teinte: "mandarine" },
  commercial: { picto: "cible", teinte: "safran" },
  marketing: { picto: "porteVoix", teinte: "framboise" },
  operations: { picto: "calendrier", teinte: "ocre" },
  support: { picto: "bulle", teinte: "lime" },
  autre: { picto: "equipe", teinte: "peche" },
};

export function metier(categorie: string): { picto: NomPicto; teinte: string } {
  return METIERS[categorie] ?? { picto: "equipe", teinte: "peche" };
}

/** Vignette d'un métier : aplat de la charte, disque décalé, pictogramme sur tuile inclinée. Remplace toute photo de banque d'images. */
export function VignetteMetier({ categorie, classe = "" }: { categorie: string; classe?: string }) {
  const m = metier(categorie);
  return (
    <span className={`car-vig car-vig--${m.teinte} ${classe}`.trim()} aria-hidden="true">
      <span className="car-vig-t">
        <Picto nom={m.picto} classe="car-vig-p" />
      </span>
    </span>
  );
}
