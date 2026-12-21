// Rendu COMMUN de la carte de France « style apporteurs d'affaires » (Server Component, zéro JavaScript client).
// Source du style : la section « Qui est dans votre région ? » de la page apporteurs (CarteRegions) : terre
// `--color-pep-creme-abricot`, contour `--color-border` 1.5, repères ronds (anneau = rien à signaler, plein
// terracotta = une personne présente), pastilles à droite (dessous sur mobile). Aucun cadre, aucun dégradé, aucune
// trame, aucune étiquette posée sur la carte. Sans option, la sortie est celle de CarteRegions, à l'identique.
import type { ReactNode } from "react";

import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

export interface Repere {
  slug: string;
  x: number;
  y: number;
  present: boolean;
  /** Texte de l'infobulle (<title>). */
  libelle: string;
}

export interface Pastille {
  slug: string;
  nom: string;
  /** `present` : pleine terracotta ● ; `libre` : bordure pointillée ○ ; `neutre` : simple lien, aucune affirmation. */
  etat: "present" | "libre" | "neutre";
  /** Absent = pastille non cliquable (page apporteurs). */
  href?: string;
  /** Texte réservé aux lecteurs d'écran (ex. « : déjà présent »). */
  precision?: string;
}

export interface PersonnePastille {
  slug: string;
  texte: string;
  href: string;
}

export interface TerritoireCarte {
  code: string;
  nom: string;
  silhouette: string;
  href: string;
  present: boolean;
}

interface Props {
  ariaLabel: string;
  reperes: ReadonlyArray<Repere>;
  pastilles: ReadonlyArray<Pastille>;
  personnes: ReadonlyArray<PersonnePastille>;
  /** Légende « ● Déjà présent · ○ Place libre », seulement quand l'usage a du sens. */
  legende?: boolean;
  /** Texte quand `personnes` est vide (omis si `undefined`). */
  texteVide?: string;
  territoires?: ReadonlyArray<TerritoireCarte>;
  /** Grande carte centrée dans sa section (pages v2027) ; sans cela, taille de la page apporteurs. */
  grande?: boolean;
  /** Classe de taille de texte ; défaut = échelle de la page apporteurs (`--fs-small`). */
  tailleTexte?: string;
  libelleListe?: string;
  attributs?: Record<string, string>;
}

const T_DEFAUT = "text-[length:var(--fs-small)]";

function Pastilles({
  items,
  t,
  grande,
  label,
}: {
  items: ReadonlyArray<Pastille>;
  t: string;
  grande: boolean;
  label: string;
}) {
  const haut = grande ? "min-h-11 py-2" : "py-1";
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={label}>
      {items.map((p) => {
        const classe =
          p.etat === "present"
            ? `bg-terracotta text-paper inline-flex items-center gap-2 rounded-full px-3 ${haut} ${t} font-semibold`
            : p.etat === "libre"
              ? `border-border text-fg bg-paper inline-flex items-center gap-2 rounded-full border border-dashed px-3 ${haut} ${t} font-semibold`
              : `border-border text-fg bg-paper inline-flex items-center gap-2 rounded-full border px-3 ${haut} ${t} font-semibold`;
        const contenu: ReactNode = (
          <>
            {p.etat === "neutre" ? null : (
              <span aria-hidden="true">{p.etat === "present" ? "●" : "○"}</span>
            )}
            {p.nom}
            {p.precision ? <span className="sr-only">{p.precision}</span> : null}
          </>
        );
        return (
          <li
            key={p.slug}
            data-region={p.slug}
            data-etat={p.etat === "neutre" ? "lien" : p.etat === "present" ? "present" : "libre"}
            className={p.href ? "list-none" : classe}
          >
            {p.href ? (
              <a href={p.href} className={`${classe} no-underline`}>
                {contenu}
              </a>
            ) : (
              contenu
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Enveloppe la carte et les encarts d'outre-mer ; sans encarts, aucun élément en plus (rendu apporteurs inchangé). */
function Colonne({ active, children }: { active: boolean; children: ReactNode }) {
  return active ? <div>{children}</div> : <>{children}</>;
}

export function CarteStyleApporteurs({
  ariaLabel,
  reperes,
  pastilles,
  personnes,
  legende = false,
  texteVide,
  territoires,
  grande = false,
  tailleTexte,
  libelleListe = "Régions",
  attributs,
}: Props) {
  const t = tailleTexte ?? (grande ? "text-base" : T_DEFAUT);
  const rPlein = grande ? 24 : 17;
  const rLibre = grande ? 18 : 13;
  const grille = grande ? "" : "grid items-center gap-6 md:grid-cols-[minmax(0,22rem)_1fr]";
  const largeur = grande ? "max-w-[40rem]" : "max-w-[22rem]";
  const corps = (
    <div
      className={grande ? "grid items-center gap-8 @4xl:grid-cols-[minmax(0,40rem)_1fr]" : grille}
      data-carte-regions
      {...attributs}
    >
      <Colonne active={Boolean(territoires && territoires.length > 0)}>
        <svg
          viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
          role="img"
          aria-label={ariaLabel}
          className={`mx-auto h-auto w-full ${largeur}`}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d={FOND_FRANCE_PATH}
            fill="var(--color-pep-creme-abricot)"
            stroke="var(--color-border)"
            strokeWidth="1.5"
          />
          {reperes.map((r) => (
            <circle
              key={r.slug}
              cx={r.x}
              cy={r.y}
              r={r.present ? rPlein : rLibre}
              fill={r.present ? "var(--color-terracotta)" : "var(--color-bg)"}
              stroke="var(--color-mocha)"
              strokeWidth="3"
            >
              <title>{r.libelle}</title>
            </circle>
          ))}
        </svg>
        {territoires && territoires.length > 0 ? (
          <ul
            className={`m-0 mx-auto mt-4 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-5 ${largeur}`}
            aria-label="Outre-mer"
          >
            {territoires.map((d) => (
              <li key={d.code} className="list-none">
                <a
                  href={d.href}
                  className={`text-fg flex min-h-11 flex-col items-center justify-start gap-1 no-underline ${t} font-semibold`}
                >
                  <svg viewBox="0 0 100 80" aria-hidden="true" focusable="false" className="w-full">
                    <path
                      d={d.silhouette}
                      fill={
                        d.present ? "var(--color-terracotta)" : "var(--color-pep-creme-abricot)"
                      }
                      stroke="var(--color-border)"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span className="text-center leading-tight break-words">{d.nom}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </Colonne>
      <div>
        <Pastilles items={pastilles} t={t} grande={grande} label={libelleListe} />
        {legende ? (
          <p className={`text-fg-muted mt-3 ${t}`}>
            <span aria-hidden="true">●</span> Déjà présent · <span aria-hidden="true">○</span> Place
            libre
          </p>
        ) : null}
        {personnes.length > 0 ? (
          <ul
            className="mt-4 flex list-none flex-wrap gap-2 p-0"
            aria-label="Collaborateurs présents"
          >
            {personnes.map((p) => (
              <li
                key={p.slug}
                className={`bg-paper border-border text-fg rounded-full border px-3 ${grande ? "min-h-11 py-2" : "py-1"} ${t} font-semibold`}
              >
                <a
                  href={p.href}
                  className={`no-underline ${grande ? "-my-2 flex min-h-11 items-center" : ""}`}
                >
                  {p.texte}
                </a>
              </li>
            ))}
          </ul>
        ) : texteVide ? (
          <p className={`text-fg-muted mt-4 ${t}`}>{texteVide}</p>
        ) : null}
      </div>
    </div>
  );
  return grande ? <div className="@container mx-auto w-full max-w-6xl">{corps}</div> : corps;
}
