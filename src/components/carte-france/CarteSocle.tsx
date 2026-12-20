// LA carte de France du site et de la console : UN composant, UNE interface de CALQUES (Server Component, zéro
// JavaScript client). Géographie : `@/lib/carte-france/*` (référentiel + tracé IGN Admin Express, Licence Ouverte
// Etalab). Style : celui de la page apporteurs d'affaires : terre `--color-pep-creme-abricot`, contour
// `--color-border` 1.5, repères ronds (anneau = rien à signaler, plein terracotta = une personne présente), pastilles
// à droite (dessous sur mobile). Aucun cadre, aucun dégradé, aucune trame, aucune étiquette posée sur la carte.
//
// Calques (tous facultatifs ; sans aucun calque, la sortie est le contour de la France seul) :
//   - `zones`      : une couleur ou un état par région ou par département (`niveau`), avec lien et infobulle ;
//   - `reperes`    : ronds posés sur une zone (par code) ou à des coordonnées de la carte ;
//   - `outreMer`   : encarts des cinq départements et régions d'outre-mer, avec lien ;
//   - `pastilles`  : la liste des zones en liens (équivalent texte de la carte, lisible au clavier et au lecteur d'écran) ;
//   - `personnes`  : pastilles de personnes ; `legende` : « ● Déjà présent · ○ Place libre » ou une légende libre.
// Accessibilité : la carte est une image étiquetée (`ariaLabel`), la liste `pastilles` en porte le contenu ;
// pastilles et liens ≥ 44 px (`grande`), texte ≥ 16 px. Lisible à 390 px : le tracé occupe la largeur, la liste passe dessous.
import type { ReactNode } from "react";

import {
  departementRef,
  regionRef,
  type DepartementRef,
  type RegionRef,
} from "@/lib/carte-france/referentiel";
import { CONTOUR_FRANCE_PATH } from "@/lib/carte-france/trace-contour";
import { TRACE_DEPARTEMENTS } from "@/lib/carte-france/trace-departements";
import { TRACE_OUTRE_MER } from "@/lib/carte-france/trace-outre-mer";
import { TRACE_REGIONS } from "@/lib/carte-france/trace-regions";
import { HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from "@/lib/equipe/geo";

export type NiveauCarte = "region" | "departement";
/** `present` : terracotta ; `libre` : fond clair ; `neutre` : terre abricot ; `accent` : terre plus soutenue ; `attenue` : fond de page. */
export type EtatZone = "neutre" | "present" | "libre" | "accent" | "attenue";

const REMPLISSAGE: Readonly<Record<EtatZone, string>> = {
  neutre: "var(--color-pep-creme-abricot)",
  present: "var(--color-terracotta)",
  libre: "var(--color-bg)",
  accent: "var(--color-pep-abricot)",
  attenue: "var(--color-paper)",
};

/** Une zone coloriée : région (slug) ou département (code), selon `niveau`. */
export interface ZoneCalque {
  code: string;
  etat?: EtatZone;
  /** Couleur libre (valeur CSS, de préférence un jeton `var(--color-…)`) ; prime sur `etat`. */
  couleur?: string;
  /** Infobulle (<title>). */
  titre?: string;
  href?: string;
}

/** Un repère : posé sur une zone (`zone` = slug de région ou code de département) ou à des coordonnées (`x`, `y`). */
export interface Repere {
  slug: string;
  zone?: string;
  x?: number;
  y?: number;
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

/** Un encart d'outre-mer : le code du département (971, 972, 973, 974, 976) ; nom et silhouette viennent du socle. */
export interface EncartOutreMer {
  code: string;
  href: string;
  present: boolean;
}

export interface LigneLegende {
  /** Motif court (« ● », « ○ ») ; décoratif. */
  motif: string;
  texte: string;
}

interface Props {
  ariaLabel: string;
  /** Niveau du calque `zones` ; défaut : région. */
  niveau?: NiveauCarte;
  zones?: ReadonlyArray<ZoneCalque>;
  reperes?: ReadonlyArray<Repere>;
  pastilles?: ReadonlyArray<Pastille>;
  personnes?: ReadonlyArray<PersonnePastille>;
  /** `true` : légende « ● Déjà présent · ○ Place libre » ; sinon une légende libre. */
  legende?: boolean | ReadonlyArray<LigneLegende>;
  /** Texte quand `personnes` est vide (omis si `undefined`). */
  texteVide?: string;
  outreMer?: ReadonlyArray<EncartOutreMer>;
  /** Grande carte centrée dans sa section (pages v2027) ; sans cela, taille de la page apporteurs. */
  grande?: boolean;
  /** Classe de taille de texte ; défaut = échelle de la page apporteurs (`--fs-small`). */
  tailleTexte?: string;
  libelleListe?: string;
  attributs?: Record<string, string>;
}

const T_DEFAUT = "text-[length:var(--fs-small)]";

function position(r: Repere): { x: number; y: number } | null {
  if (r.x !== undefined && r.y !== undefined) return { x: r.x, y: r.y };
  if (!r.zone) return null;
  const reg: RegionRef | null = regionRef(r.zone);
  const dep: DepartementRef | null = reg ? null : departementRef(r.zone);
  const c = reg ? [reg.chefLieu.lat, reg.chefLieu.lon] : dep ? dep.chefLieu : null;
  const p = c ? projeter(c[0], c[1]) : null;
  return p ? { x: p.x, y: p.y } : null;
}

function Zones({ niveau, zones }: { niveau: NiveauCarte; zones: ReadonlyArray<ZoneCalque> }) {
  const trace = niveau === "region" ? TRACE_REGIONS : TRACE_DEPARTEMENTS;
  const epaisseur = niveau === "region" ? "1" : "0.6";
  return (
    <g data-calque="zones" data-niveau={niveau}>
      {zones.map((z) => {
        // Région : le tracé est indexé par code INSEE, la zone se désigne par son slug.
        const cle = niveau === "region" ? (regionRef(z.code)?.code ?? z.code) : z.code;
        const d = trace[cle];
        if (!d) return null;
        const chemin = (
          <path
            d={d}
            fill={z.couleur ?? REMPLISSAGE[z.etat ?? "neutre"]}
            stroke="var(--color-border)"
            strokeWidth={epaisseur}
            strokeLinejoin="round"
            data-zone={z.code}
          >
            {z.titre ? <title>{z.titre}</title> : null}
          </path>
        );
        return z.href ? (
          <a key={z.code} href={z.href}>
            {chemin}
          </a>
        ) : (
          <g key={z.code}>{chemin}</g>
        );
      })}
    </g>
  );
}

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

export function CarteSocle({
  ariaLabel,
  niveau = "region",
  zones,
  reperes = [],
  pastilles = [],
  personnes = [],
  legende = false,
  texteVide,
  outreMer,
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
      <Colonne active={Boolean(outreMer && outreMer.length > 0)}>
        <svg
          viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
          role="img"
          aria-label={ariaLabel}
          className={`mx-auto h-auto w-full ${largeur}`}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d={CONTOUR_FRANCE_PATH}
            fill="var(--color-pep-creme-abricot)"
            stroke="var(--color-border)"
            strokeWidth="1.5"
          />
          {zones && zones.length > 0 ? <Zones niveau={niveau} zones={zones} /> : null}
          {reperes.map((r) => {
            const p = position(r);
            return p ? (
              <circle
                key={r.slug}
                cx={p.x}
                cy={p.y}
                r={r.present ? rPlein : rLibre}
                fill={r.present ? "var(--color-terracotta)" : "var(--color-bg)"}
                stroke="var(--color-mocha)"
                strokeWidth="3"
              >
                <title>{r.libelle}</title>
              </circle>
            ) : null;
          })}
        </svg>
        {outreMer && outreMer.length > 0 ? (
          <ul
            className={`m-0 mx-auto mt-4 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-5 ${largeur}`}
            aria-label="Outre-mer"
          >
            {outreMer.map((d) => {
              const silhouette = TRACE_OUTRE_MER[d.code];
              const nom = departementRef(d.code)?.nom;
              return silhouette && nom ? (
                <li key={d.code} className="list-none">
                  <a
                    href={d.href}
                    className={`text-fg flex min-h-11 flex-col items-center justify-start gap-1 no-underline ${t} font-semibold`}
                  >
                    <svg
                      viewBox="0 0 100 80"
                      aria-hidden="true"
                      focusable="false"
                      className="w-full"
                    >
                      <path
                        d={silhouette}
                        fill={
                          d.present ? "var(--color-terracotta)" : "var(--color-pep-creme-abricot)"
                        }
                        stroke="var(--color-border)"
                        strokeWidth="1.5"
                      />
                    </svg>
                    <span className="text-center leading-tight break-words">{nom}</span>
                  </a>
                </li>
              ) : null;
            })}
          </ul>
        ) : null}
      </Colonne>
      <div>
        <Pastilles items={pastilles} t={t} grande={grande} label={libelleListe} />
        {legende ? (
          <p className={`text-fg-muted mt-3 ${t}`}>
            {legende === true ? (
              <>
                <span aria-hidden="true">●</span> Déjà présent · <span aria-hidden="true">○</span>{" "}
                Place libre
              </>
            ) : (
              legende.map((l, i) => (
                <span key={l.texte}>
                  {i > 0 ? " · " : ""}
                  <span aria-hidden="true">{l.motif}</span> {l.texte}
                </span>
              ))
            )}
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
