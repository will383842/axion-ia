import type { ReactNode } from "react";

/** Fonds de section de la fiche (gabarit v4) : une classe de `fiche-v4-css.ts` par fond. */
export type FondPersonne = "fond" | "tendre" | "nuit" | "noir" | "sol" | "pq" | "vif";

const DATA: Record<FondPersonne, "clair" | "fonce"> = {
  fond: "clair",
  tendre: "clair",
  nuit: "fonce",
  noir: "fonce",
  sol: "clair",
  pq: "clair",
  vif: "fonce",
};

/**
 * Section de la personne : aplat de couleur, bord en arche, H2 (id `${id}-titre`).
 * `grille` pose la grille de la section sur le conteneur (`.qg`, `.zg`, `.pg`…).
 */
export function SectionPersonne({
  id,
  titre,
  fond,
  grille,
  classe,
  enTete,
  children,
}: {
  id: string;
  titre: ReactNode;
  fond: FondPersonne;
  grille?: string;
  classe?: string;
  /** Contenu ajouté sous le titre dans la même colonne (chapeau). */
  enTete?: ReactNode;
  children: ReactNode;
}) {
  const titreEl = <h2 id={`${id}-titre`}>{titre}</h2>;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      data-fond={DATA[fond]}
      className={`s ${fond}${fond === "vif" ? "v2" : ""} arc${classe ? ` ${classe}` : ""}`}
    >
      {grille ? (
        <div className={`w ${grille}`}>{children}</div>
      ) : (
        <div className="w">
          {titreEl}
          {enTete}
          {children}
        </div>
      )}
    </section>
  );
}

/** Paragraphes séparés par une ligne vide ; le premier peut être l'ouverture (`.ouv`). */
export function ParagraphesPersonne({
  texte,
  ouverture = false,
}: {
  texte: string;
  ouverture?: boolean;
}) {
  return (
    <>
      {texte
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p !== "")
        .map((p, i) => (
          <p key={i} data-origine="personne" className={ouverture && i === 0 ? "ouv" : undefined}>
            {p}
          </p>
        ))}
    </>
  );
}

/** Pictogramme du sprite de la fiche (`SPRITE_FICHE_SVG`, posé une fois par la page). */
export function Ill({
  id,
  taille = 112,
  classe = "ill",
}: {
  id: string;
  taille?: number;
  classe?: string;
}) {
  return (
    <svg
      className={classe}
      viewBox="0 0 120 120"
      width={taille}
      height={taille}
      aria-hidden="true"
      focusable="false"
    >
      <use href={`#${id}`} />
    </svg>
  );
}

export function Fleche({ taille = 20 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={taille} height={taille} aria-hidden="true" focusable="false">
      <use href="#i-fl" />
    </svg>
  );
}
