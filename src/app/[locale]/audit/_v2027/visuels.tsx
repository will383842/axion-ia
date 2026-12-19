/**
 * Visuels d'Audit IA v2027 : SVG rendus côté serveur, couleurs par classes CSS (`audit.css`, jetons de globals.css),
 * aucune couleur écrite ici. Les schémas portent un titre (`role="img"` + `aria-label`) ; les pictogrammes sont décoratifs.
 */
import type { ReactNode } from "react";

export type NomPic = "carte" | "classement" | "plan" | "echange" | "devis" | "audit" | "service";

const TRAITS: Record<NomPic, ReactNode> = {
  carte: (
    <>
      <circle cx="8" cy="9" r="3" />
      <circle cx="24" cy="8" r="3" />
      <circle cx="16" cy="23" r="3" />
      <path d="M10.5 10.5 14 20.5M21.5 10 17.5 20.5M11 9h10" />
    </>
  ),
  classement: (
    <>
      <path d="M5 8h22M5 16h16M5 24h10" />
    </>
  ),
  plan: (
    <>
      <rect x="6" y="5" width="20" height="22" rx="3" />
      <path d="m10.5 12 2 2 3.5-4M10.5 20h11" />
    </>
  ),
  echange: (
    <>
      <path d="M5 8a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H14l-6 5v-5a3 3 0 0 1-3-3Z" />
      <path d="M11 12h10M11 16h6" />
    </>
  ),
  devis: (
    <>
      <path d="M8 4h11l6 6v18H8Z" />
      <path d="M19 4v6h6M12 16h9M12 21h9" />
    </>
  ),
  audit: (
    <>
      <circle cx="14" cy="14" r="8" />
      <path d="m20 20 7 7" />
    </>
  ),
  service: (
    <>
      <rect x="5" y="7" width="22" height="18" rx="3" />
      <path d="M5 13h22M12 7v-2M20 7v-2" />
    </>
  ),
};

/** Pictogramme décoratif (traits en `currentColor`). */
export function Pic({ nom }: { nom: NomPic }) {
  return (
    <svg
      className="au-ic"
      viewBox="0 0 32 32"
      width="32"
      height="32"
      aria-hidden="true"
      focusable="false"
    >
      {TRAITS[nom]}
    </svg>
  );
}

export function Fleche() {
  return (
    <svg
      className="au-fl"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Schéma : des tâches classées du plus au moins rentable ; les trois premières sont les priorités. */
export function SchemaClassement({ legende }: { legende: string }) {
  const barres = [100, 86, 74, 58, 46, 34, 24];
  return (
    <svg
      className="au-sv au-sv--classement"
      viewBox="0 0 400 260"
      role="img"
      aria-label={legende}
      width="400"
      height="260"
    >
      {barres.map((w, i) => (
        <rect
          key={w}
          className={i < 3 ? "au-sv-p" : "au-sv-s"}
          x="10"
          y={10 + i * 35}
          width={w * 3.6}
          height="26"
          rx="13"
        />
      ))}
    </svg>
  );
}

/** Schéma : trois marches, du plus simple au plus complet. */
export function SchemaMarches({ legende }: { legende: string }) {
  return (
    <svg
      className="au-sv au-sv--marches"
      viewBox="0 0 400 220"
      role="img"
      aria-label={legende}
      width="400"
      height="220"
    >
      <rect className="au-sv-m1" x="10" y="140" width="116" height="70" rx="14" />
      <rect className="au-sv-m2" x="142" y="90" width="116" height="120" rx="14" />
      <rect className="au-sv-m3" x="274" y="30" width="116" height="180" rx="14" />
    </svg>
  );
}

/** Schéma : un seul prix affiché, trois prestations dont le prix dépend de la situation (« sur devis »). */
export function EchellePrix({
  legende,
  prix,
  nomFixe,
  lignes,
}: {
  legende: string;
  prix: string;
  nomFixe: string;
  lignes: ReadonlyArray<{ nom: string; largeur: number }>;
}) {
  return (
    <div className="au-echelle" role="img" aria-label={legende}>
      <div className="au-ech-fixe">
        <span className="au-ech-prix">{prix}</span>
        <span className="au-ech-n">{nomFixe}</span>
      </div>
      {lignes.map((l) => (
        <div key={l.nom} className="au-ech-l" style={{ ["--w" as string]: `${l.largeur}%` }}>
          <span className="au-ech-n">{l.nom}</span>
          <span className="au-ech-trait">
            <i className="au-ech-q" aria-hidden="true">
              ?
            </i>
          </span>
        </div>
      ))}
    </div>
  );
}
