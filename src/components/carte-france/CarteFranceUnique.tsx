/**
 * LA carte de France d'Axion-IA.com (décision du propriétaire, 21/12/2026) : fond sombre, silhouette de la France
 * en trame de points avec contour, repères, légende. C'est le dessin de la section « Axion-IA.com partout en
 * France » des fiches collaborateur ; il n'existe nulle part ailleurs : tout autre fichier de `src` qui voudrait
 * dessiner `FOND_FRANCE_PATH` passe par ce composant (garde : `__tests__/aucune-autre-carte.spec.ts`).
 *
 * - Composant SERVEUR. Format de référence (charte, section « Carte de France ») : un panneau sombre LARGE, la
 *   France à droite, les compteurs, la légende et les liens à gauche dans le panneau ; la feuille est
 *   `carte-reference-css.ts`, les couleurs viennent des jetons de `globals.css`. Dans une fiche, `--s` (solaire)
 *   et `--v` (vif) de la palette de la fiche priment ; ailleurs, défaut = palette « collaboratrice » (or / prune).
 * - Le zoom (îlot client `ZoomCarte`) est chargé en différé par `ChargeurZoom` : le rendu du serveur EST la vue
 *   d'ensemble, rien ne bouge à son arrivée. Sans JavaScript, la carte et ses listes restent entières.
 * - Identifiants SVG uniques (`useId`) : deux cartes sur une même page ne se marchent pas dessus.
 * - Équivalent texte : la liste des repères (liens compris) est toujours dans le DOM (visible via `listes`,
 *   sinon réservée aux lecteurs d'écran) ; le dessin porte un `<title>` ; les compteurs sont une vraie `<dl>`.
 */
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";

import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import type { FormePoint } from "@/lib/equipe";
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { CSS_CARTE_REFERENCE, HREF_FEUILLE_CARTE } from "./carte-reference-css";
import { ChargeurZoom } from "./ChargeurZoom";
import { estUsage, proprietesUsage, type PropsUsage } from "./usages";
import type { PropsCarteGenerique, RepereCarte, LegendeCarte } from "./types";

export type {
  PropsCarteGenerique,
  RepereCarte,
  EncartOutreMer,
  LegendeCarte,
  CompteurCarte,
  ListeCarte,
  ItemListeCarte,
  IciCarte,
} from "./types";

/** Couleurs du dessin (jetons existants ; `--s` / `--v` viennent de la palette de la fiche quand elle existe). */
const SOLAIRE = "var(--s, var(--color-pep-or))";
const VIF = "var(--v, var(--color-pep-prune))";
const FOND_SILHOUETTE = `color-mix(in srgb, ${VIF} 35%, var(--color-mocha))`;
const CREME = "var(--color-carte-creme)";
const ENCRE = "var(--color-ink)";
const IVOIRE_FOND = "var(--color-bg)";

const LARGEURS = {
  petite: "max-w-[22rem]",
  moyenne: "max-w-[35rem]",
  grande: "max-w-[40rem]",
} as const;

/** La feuille de la carte de référence et de son zoom : une fois par page, quel que soit le nombre de cartes. */
export function FeuilleCarteReference() {
  return (
    <style href={HREF_FEUILLE_CARTE} precedence="carte-reference">
      {CSS_CARTE_REFERENCE}
    </style>
  );
}

const nettoyer = (id: string): string => id.replace(/[^a-zA-Z0-9_-]/g, "");

/** Position en pour cent de la carte. */
const pct = (v: number, max: number): number => Math.min(100, Math.max(0, (v / max) * 100));

/**
 * Le seul dessin de la silhouette : contour + trame de points. À poser DANS un `<svg viewBox="0 0 1000 962">`.
 * `idBase` rend l'identifiant du motif unique (utiliser `useId()`).
 */
export function DessinFranceSombre({ idBase }: { idBase: string }) {
  const idMotif = `${nettoyer(idBase)}-pts`;
  return (
    <>
      <defs>
        {/* Tuile décalée d'un demi-pas : les points tombent sur les multiples du pas, et y restent quand le zoom
            divise le pas par deux. Le rayon suit `1 / zoom` (classe `cfu-grain`) : taille constante à l'écran. */}
        <pattern
          id={idMotif}
          x="-7"
          y="-7"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
          data-trame=""
        >
          <circle className="cfu-grain" cx="7" cy="7" r="2.2" fill={SOLAIRE} fillOpacity=".6" />
        </pattern>
      </defs>
      {/* Contour : épaisseur fixe à l'écran (`non-scaling-stroke`, puis `1 / zoom` par la classe `cfu-contour`). */}
      <path
        className="cfu-contour"
        d={FOND_FRANCE_PATH}
        fill={FOND_SILHOUETTE}
        stroke={SOLAIRE}
        strokeWidth="2.25"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        data-contour=""
      />
      <path d={FOND_FRANCE_PATH} fill={`url(#${idMotif})`} data-trame-fond="" />
    </>
  );
}

/** Le dessin seul, dans son `<svg>` décoratif : pour une page qui pose ses propres repères par-dessus (hub /equipe). */
export function FondFranceSombre({
  className,
  taille,
}: {
  className?: string | undefined;
  taille?: "petite" | "moyenne" | "grande" | undefined;
}) {
  const id = useId();
  return (
    <svg
      viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
      className={className ?? `mx-auto h-auto w-full ${LARGEURS[taille ?? "grande"]}`}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <DessinFranceSombre idBase={id} />
    </svg>
  );
}

/** Forme SVG (repère 12 × 12 comme `FormeCategorie`) posée à une position du repère de la carte. */
function FormeSvg({
  forme,
  couleur,
  contour,
  cx,
  cy,
  t,
}: {
  forme: FormePoint;
  couleur: string;
  contour: string;
  cx: number;
  cy: number;
  t: number;
}) {
  return (
    <svg
      x={cx - t / 2}
      y={cy - t / 2}
      width={t}
      height={t}
      viewBox="0 0 12 12"
      overflow="visible"
      stroke={contour}
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {forme === "rond" && <circle cx="6" cy="6" r="5.5" fill={couleur} />}
      {forme === "carre" && <rect x="0.5" y="0.5" width="11" height="11" fill={couleur} />}
      {forme === "triangle" && <polygon points="6,0.5 11.5,11 0.5,11" fill={couleur} />}
      {forme === "losange" && <polygon points="6,0 12,6 6,12 0,6" fill={couleur} />}
      {forme === "hexagone" && (
        <polygon points="3,0.8 9,0.8 12,6 9,11.2 3,11.2 0,6" fill={couleur} />
      )}
    </svg>
  );
}

const T_DEFAUT = 44;

function Repere({ r, decoratif }: { r: RepereCarte; decoratif: boolean }) {
  const etat = r.etat ?? "neutre";
  const t = r.taille ?? T_DEFAUT;
  let marque: ReactNode;
  if (r.forme) {
    marque = (
      <FormeSvg
        forme={r.forme}
        couleur={r.couleur ?? CREME}
        contour={IVOIRE_FOND}
        cx={r.x}
        cy={r.y}
        t={t}
      />
    );
  } else {
    marque = (
      <circle
        cx={r.x}
        cy={r.y}
        r={t / 2}
        fill={r.couleur ?? (etat === "present" ? SOLAIRE : etat === "libre" ? "none" : CREME)}
        stroke={etat === "libre" ? CREME : ENCRE}
        strokeWidth="3"
        strokeDasharray={etat === "libre" ? "6 5" : undefined}
      />
    );
  }
  const corps = (
    <g data-repere={r.id} data-repere-etat={etat}>
      {r.infobulle === false || decoratif ? null : <title>{r.libelle}</title>}
      {marque}
    </g>
  );
  return r.href ? (
    <a href={r.href} aria-label={r.libelle}>
      {corps}
    </a>
  ) : (
    corps
  );
}

/** Épingle « vous êtes ici » (même tracé que le sprite des fiches), pointe sur la position donnée. */
function Epingle({ x, y, t }: { x: number; y: number; t: number }) {
  const k = t / 36;
  return (
    // Deux groupes : celui du dehors se contre-met à l'échelle autour de la pointe (classe `cfu-epingle`).
    <g className="cfu-epingle" aria-hidden="true">
      <g data-ici-epingle="" transform={`translate(${x - 18 * k} ${y - 33 * k}) scale(${k})`}>
        <path
          d="M18 33C9 23 6 18 6 13.5a12 12 0 0 1 24 0C30 18 27 23 18 33Z"
          fill={SOLAIRE}
          stroke={IVOIRE_FOND}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="13.5" r="4.6" fill={ENCRE} />
      </g>
    </g>
  );
}

function MarqueLegende({ l }: { l: LegendeCarte }) {
  const t = 20;
  if (l.forme) {
    return (
      <svg
        width={t}
        height={t}
        viewBox="0 0 12 12"
        overflow="visible"
        aria-hidden="true"
        focusable="false"
        className="shrink-0"
        stroke={IVOIRE_FOND}
        strokeWidth="1.5"
        strokeLinejoin="round"
      >
        {l.forme === "rond" && <circle cx="6" cy="6" r="5.5" fill={l.couleur ?? CREME} />}
        {l.forme === "carre" && (
          <rect x="0.5" y="0.5" width="11" height="11" fill={l.couleur ?? CREME} />
        )}
        {l.forme === "triangle" && (
          <polygon points="6,0.5 11.5,11 0.5,11" fill={l.couleur ?? CREME} />
        )}
        {l.forme === "losange" && <polygon points="6,0 12,6 6,12 0,6" fill={l.couleur ?? CREME} />}
        {l.forme === "hexagone" && (
          <polygon points="3,0.8 9,0.8 12,6 9,11.2 3,11.2 0,6" fill={l.couleur ?? CREME} />
        )}
      </svg>
    );
  }
  if (l.ici) {
    return (
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        aria-hidden="true"
        focusable="false"
        className="shrink-0"
      >
        <path
          d="M18 33C9 23 6 18 6 13.5a12 12 0 0 1 24 0C30 18 27 23 18 33Z"
          fill={SOLAIRE}
          stroke={IVOIRE_FOND}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="13.5" r="4.6" fill={ENCRE} />
      </svg>
    );
  }
  return (
    <svg
      width={t}
      height={t}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      <circle
        cx="10"
        cy="10"
        r="8"
        fill={l.couleur ?? CREME}
        stroke={l.couleur === "none" ? CREME : ENCRE}
        strokeWidth="2"
        strokeDasharray={l.couleur === "none" ? "4 3" : undefined}
      />
    </svg>
  );
}

const CLASSE_PUCE =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-3 py-1.5 text-base font-semibold no-underline";
const PUCE_NEUTRE = `${CLASSE_PUCE} border border-[var(--color-mocha-fg-muted)] text-[var(--color-mocha-fg)]`;
const PUCE_PRESENTE = `${CLASSE_PUCE} bg-[var(--color-terracotta-on-mocha)] text-[var(--color-ink)]`;
const PUCE_LIBRE = `${CLASSE_PUCE} border border-dashed border-[var(--color-mocha-fg-muted)] text-[var(--color-mocha-fg)]`;

export function CarteFranceGenerique({
  titre,
  reperes,
  ici,
  legende,
  compteurs,
  outreMer,
  listes,
  taille = "grande",
  fond = "panneau",
  decoratif = false,
  enPlus,
  attributs,
  couche,
  feuille,
  zoom,
  etiquettes,
  resumeListes,
}: PropsCarteGenerique) {
  const id = useId();
  const avecListes = Boolean(listes && listes.some((l) => l.items.length > 0));
  const avecCompteurs = Boolean(compteurs && compteurs.length > 0);
  const avecOutreMer = Boolean(outreMer && outreMer.length > 0);
  const avecBas = Boolean((legende && legende.length > 0) || avecOutreMer || enPlus);
  // Format de référence (large) dès que la carte porte du texte à côté d'elle ; sinon le dessin seul.
  const large = avecCompteurs || avecBas || avecListes;
  const sty = (x: number, y: number): CSSProperties => ({
    left: `${pct(x, LARGEUR_CARTE).toFixed(1)}%`,
    top: `${pct(y, HAUTEUR_CARTE).toFixed(1)}%`,
  });
  const decalX = ici ? pct(ici.x, LARGEUR_CARTE) : 0;
  const idListes = `listes-${nettoyer(id)}`;
  // Le zoom : toute carte qui n'est pas un simple décor. Les points des personnes sont facultatifs.
  const avecZoom = !decoratif && (large || Boolean(zoom && zoom.length > 0));
  const nbLiens = (listes ?? []).reduce((n, l) => n + l.items.length, 0);
  // « Vous êtes ici » ou le siège : en zoomant, son nom est placé avec les autres (jamais recouvert).
  const noms =
    ici?.etiquette && !(etiquettes ?? []).some((e) => e.genre === "siege")
      ? [
          ...(etiquettes ?? []),
          { id: "ici", nom: ici.etiquette, x: ici.x, y: ici.y, genre: "siege" as const },
        ]
      : (etiquettes ?? []);
  return (
    <figure
      className={`cfu ${large ? "cfu-large" : "cfu-simple"} ${couche ? "cpers" : ""}`.trim()}
      data-carte-france-unique=""
      data-fond={fond}
      data-taille={taille}
      {...attributs}
    >
      <FeuilleCarteReference />
      {feuille ? (
        <style href={feuille.href} precedence="carte-personnes">
          {feuille.css}
        </style>
      ) : null}
      <div className="cfu-pan">
        <div className="cfu-vue">
          {avecCompteurs && compteurs ? (
            <div className="cfu-haut">
              <dl
                className={`cfu-compteurs m-0 grid gap-2.5 ${compteurs.length >= 3 ? "grid-cols-3" : "grid-cols-2"}`}
                aria-label="Axion-IA.com en chiffres"
              >
                {compteurs.map((c) => (
                  <div key={c.libelle} className="flex flex-col-reverse gap-1.5">
                    <dt className="text-base font-bold">{c.libelle}</dt>
                    <dd className="m-0 leading-[.85] font-extrabold tracking-[-0.05em] text-[var(--color-terracotta-on-mocha)] [font-variant-numeric:lining-nums]">
                      {c.valeur}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {/* La ZONE de zoom (tout le panneau au format large) et, dedans, le CALQUE : le tracé et la couche de
              points remplissent la même boîte, au ratio du repère de `projeter()`. Le zoom déplace ce calque. */}
          <div className="cfu-scene" data-zone-carte="">
            <div className="cfu-calque" data-cadre-carte="">
              <svg
                viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
                {...(decoratif
                  ? { "aria-hidden": "true" as const, focusable: "false" as const }
                  : { role: "img", "aria-label": titre })}
                className="cfu-dessin"
                xmlns="http://www.w3.org/2000/svg"
              >
                <DessinFranceSombre idBase={id} />
                {reperes.map((r) => (
                  <Repere key={r.id} r={r} decoratif={decoratif} />
                ))}
                {ici ? <Epingle x={ici.x} y={ici.y} t={68} /> : null}
              </svg>
              {couche ? <div className="couche">{couche}</div> : null}
              {ici?.etiquette ? (
                <span className="cfu-ancre" style={sty(ici.x, ici.y)} aria-hidden="true">
                  <span
                    data-ici-etiquette=""
                    className="cfu-ici"
                    style={{ transform: `translateX(-${decalX.toFixed(1)}%)` }}
                  >
                    {ici.etiquette}
                  </span>
                </span>
              ) : null}
            </div>
            {avecZoom ? (
              <ChargeurZoom
                points={zoom ?? []}
                etiquettes={noms}
                ancreListes={avecListes ? idListes : undefined}
              />
            ) : null}
          </div>
          {avecBas ? (
            <div className="cfu-bas">
              {legende && legende.length > 0 ? (
                <ul className="cfu-legende" aria-label="Légende de la carte">
                  {legende.map((l) => (
                    <li key={l.libelle}>
                      <MarqueLegende l={l} />
                      {l.libelle}
                    </li>
                  ))}
                </ul>
              ) : null}
              {enPlus}
              {outreMer && outreMer.length > 0 ? (
                <ul className={`cfu-om ${couche ? "cpers-om" : ""}`.trim()} aria-label="Outre-mer">
                  {outreMer.map((d) => {
                    const dessin = (
                      <>
                        <svg viewBox="0 0 100 80" aria-hidden="true" focusable="false">
                          <path
                            d={d.silhouette}
                            fill={d.present ? SOLAIRE : FOND_SILHOUETTE}
                            stroke={SOLAIRE}
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="cfu-om-nom">{d.nom}</span>
                      </>
                    );
                    return (
                      <li
                        key={d.code}
                        className="list-none"
                        style={
                          d.centres
                            ? ({ "--pc3": d.centres.c3, "--pc5": d.centres.c5 } as CSSProperties)
                            : undefined
                        }
                      >
                        {d.href ? (
                          <a
                            href={d.href}
                            className="flex min-h-11 flex-col items-center justify-start gap-1 text-[var(--color-mocha-fg)] no-underline"
                          >
                            {dessin}
                          </a>
                        ) : (
                          <div className="flex min-h-11 flex-col items-center justify-start gap-1 text-[var(--color-mocha-fg)]">
                            {dessin}
                          </div>
                        )}
                        {d.points}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        {avecListes && listes ? (
          // Les listes (régions, personnes) : l'équivalent en vrais liens de la carte. Repliées pour que le
          // panneau garde son format ; tous les liens restent dans la page, ouverte ou non.
          <details className="cfu-listes" id={idListes} data-listes-carte="">
            <summary>{resumeListes ?? `Voir la liste (${nbLiens})`}</summary>
            <div className="cfu-listes-in">
              {listes.map((l) =>
                l.items.length > 0 ? (
                  <div key={l.libelle}>
                    <p className="cfu-titre-liste" aria-hidden="true">
                      {l.libelle}
                    </p>
                    <ul
                      className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0"
                      aria-label={l.libelle}
                    >
                      {l.items.map((p) => {
                        const classe =
                          p.etat === "present"
                            ? PUCE_PRESENTE
                            : p.etat === "libre"
                              ? PUCE_LIBRE
                              : PUCE_NEUTRE;
                        const contenu = (
                          <>
                            {p.etat === "present" || p.etat === "libre" ? (
                              <span aria-hidden="true">{p.etat === "present" ? "●" : "○"}</span>
                            ) : null}
                            {p.texte}
                            {p.precision ? <span className="sr-only">{p.precision}</span> : null}
                          </>
                        );
                        return (
                          <li
                            key={p.id}
                            id={p.ancre}
                            data-region={p.id}
                            data-etat={
                              p.etat === "present"
                                ? "present"
                                : p.etat === "libre"
                                  ? "libre"
                                  : "lien"
                            }
                            className={p.href ? "list-none" : classe}
                          >
                            {p.href ? (
                              <a href={p.href} className={classe}>
                                {contenu}
                              </a>
                            ) : (
                              contenu
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null,
              )}
            </div>
          </details>
        ) : null}
      </div>
      {!decoratif && !avecListes && reperes.length > 0 ? (
        <ul className="sr-only" aria-label="Repères de la carte">
          {reperes.map((r) => (
            <li key={r.id}>{r.href ? <a href={r.href}>{r.libelle}</a> : r.libelle}</li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}

export type PropsCarteFranceUnique = PropsCarteGenerique | PropsUsage;

/**
 * Point d'entrée unique. Deux façons de l'appeler : les propriétés génériques (repères, « vous êtes ici », légende,
 * compteurs, outre-mer), ou `usage="regions" | "collaborateurs"` pour les cartes des pages vitrines (les données
 * viennent alors de `./usages`). `usage="collaborateurs"` sans aucune fiche placée rend la carte des régions :
 * une page ne montre jamais un bloc vide à la place de la carte.
 */
export function CarteFranceUnique(props: PropsCarteFranceUnique) {
  const id = nettoyer(useId());
  if (estUsage(props)) return <CarteFranceGenerique {...proprietesUsage(props, id)} />;
  return <CarteFranceGenerique {...props} />;
}
