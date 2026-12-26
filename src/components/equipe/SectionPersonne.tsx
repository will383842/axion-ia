import { Fragment, type ReactNode } from "react";
import { avecMarque, avecSoulignement } from "./marque";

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
  surligne,
  children,
}: {
  id: string;
  titre: ReactNode;
  fond: FondPersonne;
  grille?: string;
  classe?: string;
  /** Mot du titre souligné au feutre (maquettes). */
  surligne?: string;
  /** Contenu ajouté sous le titre dans la même colonne (chapeau). */
  enTete?: ReactNode;
  children: ReactNode;
}) {
  const titreEl = (
    <h2 id={`${id}-titre`}>
      {typeof titre === "string"
        ? surligne
          ? avecSoulignement(titre, surligne)
          : avecMarque(titre)
        : titre}
    </h2>
  );
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      data-fond={DATA[fond]}
      className={["s", fond, fond === "vif" ? "v2" : null, "arc", classe].filter(Boolean).join(" ")}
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

/**
 * Dernière phrase d'un paragraphe, séparée du début ; `null` sous deux phrases (rien à surligner).
 * La concaténation `début + fin` redonne exactement le texte.
 */
export function separerDernierePhrase(p: string): { debut: string; fin: string } | null {
  const m = /^(.*[.!?…»]["»]?\s+)([^.!?…]{12,}[.!?…]["»]?)$/s.exec(p);
  return m && m[1] && m[2] ? { debut: m[1], fin: m[2] } : null;
}

/**
 * Paragraphes séparés par une ligne vide ; le premier peut être l'ouverture (`.ouv`). Avec
 * `surligner`, la dernière phrase du premier et du dernier paragraphe est surlignée au feutre
 * (`<mark>`, maquette v4) : le texte reste celui de la personne, seul son habillage change.
 */
export function ParagraphesPersonne({
  texte,
  ouverture = false,
  surligner = false,
  replierApres,
  libelleBascule,
}: {
  texte: string;
  ouverture?: boolean;
  surligner?: boolean;
  /** Mobile seulement : les paragraphes à partir de ce rang sont repliés (classe `sup`) ; tout reste dans le HTML. */
  replierApres?: number;
  /** Avec `replierApres` : bouton de repli placé AVANT le premier paragraphe replié (ordre de lecture et de tabulation). */
  libelleBascule?: string;
}) {
  const ps = texte
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  return (
    <>
      {ps.map((p, i) => {
        const coupe =
          surligner && (i === 0 || i === ps.length - 1) && ps.length >= 2
            ? separerDernierePhrase(p)
            : null;
        const bascule =
          libelleBascule !== undefined && replierApres !== undefined && i === replierApres;
        return (
          <Fragment key={i}>
            {bascule ? <BasculeMobile libelle={libelleBascule} /> : null}
            <p
              data-origine="personne"
              className={
                [
                  ouverture && i === 0 ? "ouv" : "",
                  replierApres !== undefined && i >= replierApres ? "sup" : "",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            >
              {coupe ? (
                <>
                  {coupe.debut}
                  <mark>{coupe.fin}</mark>
                </>
              ) : (
                p
              )}
            </p>
          </Fragment>
        );
      })}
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

/**
 * Bouton de repli de la version téléphone (< 600 px) : un `details` natif sans contenu, donc sans JavaScript.
 * Sur ordinateur il est masqué (CSS) et tout le contenu reste affiché. Sur téléphone, les éléments `sup` de la
 * section (classe `rpl`) sont masqués jusqu'à son ouverture (`:has`). Le texte replié reste dans le HTML.
 */
export function BasculeMobile({
  libelle,
  libelleOuvert = "Réduire",
}: {
  libelle: string;
  libelleOuvert?: string;
}) {
  return (
    <details className="bsc">
      <summary>
        <span className="bo">{libelle}</span>
        <span className="bf">{libelleOuvert}</span>
      </summary>
    </details>
  );
}

export function Fleche({ taille = 20 }: { taille?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={taille} height={taille} aria-hidden="true" focusable="false">
      <use href="#i-fl" />
    </svg>
  );
}
