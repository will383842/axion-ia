/** Pictogrammes des gestes et des scènes : traits en `currentColor`, décoratifs. */
export const PICTOS = ["carnet", "poignee", "dossier", "chiffres", "equipe", "atelier"] as const;
export type NomPicto = (typeof PICTOS)[number];

const TRACES: Readonly<Record<NomPicto, string>> = {
  carnet: "M7 4h18a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H7zM7 4v24M12 11h10M12 17h10M3 9h4M3 17h4",
  poignee: "M3 12l6-5 7 4 7-4 6 5-6 10-4-3-4 4-4-4-3 2zM12 15l4-4 5 6",
  dossier: "M4 8h9l3 3h12v15H4zM10 18h12M10 22h8",
  chiffres: "M5 27V17M12 27V11M19 27V20M26 27V5M3 27h26",
  equipe:
    "M11 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 27c0-6 4-9 8-9s8 3 8 9M21 18c5 0 8 3 8 8",
  atelier: "M3 28V14l8 5v-5l8 5v-5l8 5V5h3v23zM8 24h4M16 24h4",
};

export function Picto({ nom, classe = "aa-picto" }: { nom: NomPicto; classe?: string }) {
  return (
    <svg className={classe} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path
        d={TRACES[nom]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
