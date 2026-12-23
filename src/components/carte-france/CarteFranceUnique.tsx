/**
 * LA carte de France d'Axion-IA.com (décision du propriétaire, 21/12/2026) : fond sombre, silhouette de la France
 * en trame de points avec contour, repères, légende. C'est le dessin de la section « Axion-IA.com partout en
 * France » des fiches collaborateur ; il n'existe nulle part ailleurs : tout autre fichier de `src` qui voudrait
 * dessiner `FOND_FRANCE_PATH` passe par ce composant (garde : `__tests__/aucune-autre-carte.spec.ts`).
 *
 * - Format de référence : UN panneau sombre large (16/9 à partir de 900 px, 4/3 en tablette, 1/1 en mobile), la
 *   France à droite, compteurs, légende et liens DANS le panneau à gauche ; la zone de zoom est tout le panneau.
 *   Format, gestes et tailles : charte, section « Carte de France de référence ».
 * - Composant SERVEUR ; le zoom est un îlot chargé en différé (`ChargeurZoom`). La feuille est `scene-css.ts`, les
 *   couleurs viennent des jetons de `globals.css`. Dans une fiche, `--s` (solaire) et
 *   `--v` (vif) de la palette de la fiche priment ; ailleurs, défaut = palette « collaboratrice » (or / prune).
 * - Identifiants SVG uniques (`useId`) : deux cartes sur une même page ne se marchent pas dessus.
 * - Équivalent texte : la liste des repères (liens compris) est toujours dans le DOM (visible via `listes`,
 *   sinon réservée aux lecteurs d'écran) ; le dessin porte un `<title>` ; les compteurs sont une vraie `<dl>`.
 */
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";

import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import type { FormePoint } from "@/lib/equipe";
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { ChargeurZoom } from "./ChargeurZoom";
import { CSS_SCENE } from "./scene-css";
import type { PointZoom } from "./zoom-logique";
import { estUsage, proprietesUsage, type PropsUsage } from "./usages";
import type { IciCarte, PropsCarteGenerique, RepereCarte, LegendeCarte } from "./types";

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

const nettoyer = (id: string): string => id.replace(/[^a-zA-Z0-9_-]/g, "");

/** Position en pour cent de la carte. */
const pct = (v: number, max: number): number => Math.min(100, Math.max(0, (v / max) * 100));

/** Pas de la trame de points (unités du tracé) à la vue d'ensemble ; divisé par le palier quand on zoome. */
const PAS_TRAME = 14;
const PALIERS_TRAME = [1, 2, 4, 8] as const;

/**
 * Le seul dessin de la silhouette : contour + trame de points. À poser DANS un `<svg viewBox="0 0 1000 962">`.
 * `idBase` rend les identifiants uniques (utiliser `useId()`).
 *
 * Net à tous les zooms : le contour garde 2 px à l'écran, les grains de la trame gardent leur taille
 * (`.cfu-grain`), et la trame est redessinée par palier : une trame par palier, de pas divisé par 2, 4, 8, calée
 * pour que les grains du palier précédent restent à leur place. Hors de la carte de référence (aucune feuille,
 * aucun zoom), seule la trame ×1 se voit.
 *
 * Épaisseur du contour : UN seul mécanisme par contexte, jamais les deux.
 *  - `zoomable` (la scène de la carte de référence) : la feuille seule (`.cfu-calque .cfu-contour`), qui divise
 *    l'épaisseur par l'échelle du dessin et par le zoom. Aucun `vector-effect` : selon le moteur, il compte ou non
 *    la transformation CSS du calque, et le cumul donnait 2/k px.
 *  - sinon (dessin fixe, jamais transformé) : `vector-effect="non-scaling-stroke"` seul, sans règle de feuille.
 */
export function DessinFranceSombre({
  idBase,
  zoomable = false,
}: {
  idBase: string;
  zoomable?: boolean | undefined;
}) {
  const base = nettoyer(idBase);
  const idDecoupe = `${base}-fr`;
  return (
    <>
      <defs>
        <clipPath id={idDecoupe}>
          <path d={FOND_FRANCE_PATH} />
        </clipPath>
        {PALIERS_TRAME.map((n) => {
          const pas = PAS_TRAME / n;
          const depart = PAS_TRAME / 2 - pas / 2;
          return (
            <pattern
              key={n}
              id={`${base}-pts-${n}`}
              x={depart}
              y={depart}
              width={pas}
              height={pas}
              patternUnits="userSpaceOnUse"
            >
              {/* Grain centré sur l'origine de son groupe : sa contre-échelle (`.cfu-grain`) part de son centre. */}
              <g transform={`translate(${pas / 2} ${pas / 2})`}>
                <circle className="cfu-grain" r={2.2} fill={SOLAIRE} fillOpacity=".6" />
              </g>
            </pattern>
          );
        })}
      </defs>
      <path
        d={FOND_FRANCE_PATH}
        data-contour=""
        fill={FOND_SILHOUETTE}
        stroke={SOLAIRE}
        strokeWidth="2"
        strokeLinejoin="round"
        {...(zoomable
          ? { className: "cfu-contour" }
          : { vectorEffect: "non-scaling-stroke" as const })}
      />
      {PALIERS_TRAME.map((n) => (
        <rect
          key={n}
          data-trame={n}
          width={LARGEUR_CARTE}
          height={HAUTEUR_CARTE}
          fill={`url(#${base}-pts-${n})`}
          clipPath={`url(#${idDecoupe})`}
          opacity={n === 1 ? undefined : 0}
        />
      ))}
    </>
  );
}

/** Le dessin seul, dans son `<svg>` décoratif : pour une page qui pose ses propres repères par-dessus. */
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
    <g
      className="cfu-rep"
      style={{ transformOrigin: `${r.x}px ${r.y}px` }}
      data-repere={r.id}
      data-repere-etat={etat}
    >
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
    <g className="cfu-rep" style={{ transformOrigin: `${x}px ${y}px` }} aria-hidden="true">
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
  "inline-flex min-h-12 items-center gap-2 rounded-full px-3 py-2 text-base font-semibold no-underline";
const PUCE_NEUTRE = `${CLASSE_PUCE} border border-[var(--color-mocha-fg-muted)] text-[var(--color-mocha-fg)]`;
const PUCE_PRESENTE = `${CLASSE_PUCE} bg-[var(--color-terracotta-on-mocha)] text-[var(--color-ink)]`;
const PUCE_LIBRE = `${CLASSE_PUCE} border border-dashed border-[var(--color-mocha-fg-muted)] text-[var(--color-mocha-fg)]`;

/** Nom court posé près d'un repère (HTML, taille constante à l'écran) ; montré par paliers par l'îlot de zoom. */
function NomRepere({ r }: { r: RepereCarte }) {
  if (!r.nom) return null;
  const gauche = r.x > LARGEUR_CARTE * 0.72;
  return (
    <span
      className="cfu-fixe"
      aria-hidden="true"
      style={{
        left: `${pct(r.x, LARGEUR_CARTE).toFixed(2)}%`,
        top: `${pct(r.y, HAUTEUR_CARTE).toFixed(2)}%`,
      }}
    >
      <span
        className={gauche ? "cfu-nom g" : "cfu-nom"}
        data-nom=""
        data-nom-de={r.id}
        data-poids={r.poids ?? 0}
        {...(r.nomToujours ? { "data-vu": "", "data-toujours": "" } : {})}
      >
        {r.nom}
      </span>
    </span>
  );
}

export interface PropsScene {
  /** Titre du dessin (lecteurs d'écran) ; ignoré si `decoratif`. */
  titre?: string;
  decoratif?: boolean;
  reperes?: ReadonlyArray<RepereCarte>;
  ici?: IciCarte | null | undefined;
  /** Points HTML posés sur le dessin (en pour cent du calque). */
  couche?: ReactNode;
  /** Personnes à regrouper quand on zoome ; `false` : carte figée, sans zoom. */
  zoom?: ReadonlyArray<PointZoom> | false;
  /** Classe de la scène (son format : le panneau le fixe ; le hub passe `cfu-hub`). */
  classe?: string;
  /** Ancre de la section des listes de la page : repli d'une pastille de plusieurs villes. */
  ancreListes?: string | undefined;
  /** Page qui porte les listes par ville ; absente : la page courante. */
  pageListes?: string | undefined;
  /** La scène est la zone des gestes : jamais le pied ni les listes (un double-clic sur leur texte le sélectionne). */
  zone?: boolean;
}

/**
 * LA scène de la carte de référence : la zone de zoom (`.cfu-scene`) et, dedans, le calque unique (`.cfu-calque`)
 * qui porte le dessin, les repères et les points. Le zoom ne transforme QUE le calque. Le panneau large
 * (`CarteFranceGenerique`) et la carte du hub posent cette même scène : même dessin, mêmes gestes partout.
 */
export function SceneCarte({
  titre,
  decoratif = false,
  reperes = [],
  ici,
  couche,
  zoom = [],
  ancreListes,
  pageListes,
  classe,
  zone = false,
}: PropsScene) {
  const id = useId();
  const decalX = ici ? pct(ici.x, LARGEUR_CARTE) : 0;
  return (
    <div
      className={classe ? `cfu-scene ${classe}` : "cfu-scene"}
      data-cadre-carte=""
      {...(zone ? { "data-zone-zoom": "" } : {})}
    >
      <style href="carte-scene-v3" precedence="carte-scene">
        {CSS_SCENE}
      </style>
      <div className="cfu-calque" data-calque="">
        <svg
          viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
          {...(decoratif
            ? { "aria-hidden": "true" as const, focusable: "false" as const }
            : { role: "img", "aria-label": titre })}
          xmlns="http://www.w3.org/2000/svg"
        >
          <DessinFranceSombre idBase={id} zoomable />
          {reperes.map((r) => (
            <Repere key={r.id} r={r} decoratif={decoratif} />
          ))}
          {ici ? <Epingle x={ici.x} y={ici.y} t={68} /> : null}
        </svg>
        <div className="couche">
          {reperes.map((r) => (
            <NomRepere key={r.id} r={r} />
          ))}
          {couche}
        </div>
        <div className="cfu-past" data-pastilles="" />
        {ici?.etiquette ? (
          <span
            className="cfu-fixe"
            aria-hidden="true"
            style={{
              left: `${pct(ici.x, LARGEUR_CARTE).toFixed(1)}%`,
              top: `${pct(ici.y, HAUTEUR_CARTE).toFixed(1)}%`,
            }}
          >
            <span
              data-ici-etiquette=""
              className="pointer-events-none absolute top-0 left-0 z-10 rounded-full bg-[var(--s,var(--color-pep-or))] px-2.5 py-[3px] text-[0.9375rem] leading-tight font-extrabold whitespace-nowrap text-[var(--color-fg)]"
              style={{ marginTop: "-56px", transform: `translate(-${decalX.toFixed(1)}%, -100%)` }}
            >
              {ici.etiquette}
            </span>
          </span>
        ) : null}
      </div>
      {zoom === false ? null : (
        <ChargeurZoom points={zoom} ancreListes={ancreListes} pageListes={pageListes} />
      )}
    </div>
  );
}

export function CarteFranceGenerique({
  titre,
  reperes,
  ici,
  legende,
  compteurs,
  outreMer,
  listes,
  sansListes = false,
  pageListes,
  fond = "panneau",
  decoratif = false,
  enPlus,
  attributs,
  couche,
  feuille,
  zoom,
}: PropsCarteGenerique) {
  const ancreListes = `listes-${nettoyer(useId())}`;
  const avecListes = Boolean(!sansListes && listes && listes.some((l) => l.items.length > 0));
  const avecTete = Boolean(compteurs && compteurs.length > 0);
  const avecInfos = Boolean((legende && legende.length > 0) || enPlus);
  const avecOutreMer = Boolean(outreMer && outreMer.length > 0);
  const avecPied = avecListes;
  return (
    <figure
      className={couche ? "cfu cpers" : "cfu"}
      data-fond={fond}
      data-carte-france-unique=""
      {...(avecPied ? { "data-pied": "" } : {})}
      {...attributs}
    >
      {feuille ? (
        <style href={feuille.href} precedence="carte-personnes">
          {feuille.css}
        </style>
      ) : null}
      <div
        className="cfu-grille"
        {...(avecTete || avecInfos || avecOutreMer ? {} : { "data-sans-colonne": "" })}
      >
        {avecTete && compteurs ? (
          <div className="cfu-tete">
            <dl
              className={`m-0 grid gap-x-4 gap-y-2.5 ${compteurs.length >= 3 ? "grid-cols-[repeat(3,minmax(max-content,1fr))]" : "grid-cols-[repeat(2,minmax(max-content,1fr))]"}`}
              aria-label="Axion-IA.com en chiffres"
            >
              {compteurs.map((c) => (
                <div key={c.libelle} className="flex flex-col-reverse gap-1.5">
                  <dt className="text-base font-bold">{c.libelle}</dt>
                  <dd className="m-0 text-[clamp(3.25rem,2rem+5vw,5.5rem)] leading-[.85] font-extrabold tracking-[-0.05em] text-[var(--color-terracotta-on-mocha)] [font-variant-numeric:lining-nums]">
                    {c.valeur}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
        <SceneCarte
          titre={titre}
          decoratif={decoratif}
          reperes={reperes}
          ici={ici}
          couche={couche}
          zoom={decoratif ? false : (zoom ?? [])}
          ancreListes={avecPied ? ancreListes : undefined}
          pageListes={pageListes}
          zone={!decoratif}
        />
        {avecInfos ? (
          <div className="cfu-infos">
            {legende && legende.length > 0 ? (
              <ul
                className="my-[22px] grid list-none gap-2.5 p-0 text-lg font-bold"
                aria-label="Légende de la carte"
              >
                {legende.map((l) => (
                  <li key={l.libelle} className="flex items-center gap-3">
                    <MarqueLegende l={l} />
                    {l.libelle}
                  </li>
                ))}
              </ul>
            ) : null}
            {enPlus}
          </div>
        ) : null}
        {outreMer && outreMer.length > 0 ? (
          <div className="cfu-om">
            <ul
              className={`${couche ? "cpers-om" : ""} m-0 grid w-full list-none gap-2 p-0`}
              aria-label="Outre-mer"
            >
              {outreMer.map((d) => {
                const dessin = (
                  <>
                    <svg
                      viewBox="0 0 100 80"
                      aria-hidden="true"
                      focusable="false"
                      className="w-full"
                    >
                      <path
                        d={d.silhouette}
                        fill={d.present ? SOLAIRE : FOND_SILHOUETTE}
                        stroke={SOLAIRE}
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="cfu-om-nom text-center text-base leading-tight font-semibold break-words hyphens-auto">
                      {d.nom}
                    </span>
                  </>
                );
                return (
                  <li
                    key={d.code}
                    className="list-none"
                    style={
                      d.centres
                        ? ({
                            "--pc2": d.centres.c2,
                            "--pc3": d.centres.c3,
                            "--pc5": d.centres.c5,
                          } as CSSProperties)
                        : undefined
                    }
                  >
                    {d.href ? (
                      <a
                        href={d.href}
                        className="flex min-h-12 flex-col items-center justify-start gap-1 text-[var(--color-mocha-fg)] no-underline"
                      >
                        {dessin}
                      </a>
                    ) : (
                      <div className="flex min-h-12 flex-col items-center justify-start gap-1 text-[var(--color-mocha-fg)]">
                        {dessin}
                      </div>
                    )}
                    {d.points}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
      {avecPied ? (
        <div className="cfu-pied" id={ancreListes}>
          {listes?.map((l) =>
            l.items.length > 0 ? (
              <ul
                key={l.libelle}
                className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0"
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
                        p.etat === "present" ? "present" : p.etat === "libre" ? "libre" : "lien"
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
            ) : null,
          )}
        </div>
      ) : null}
      {!decoratif && !sansListes && !avecListes && reperes.length > 0 ? (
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
 * compteurs, outre-mer, tailles), ou `usage="regions" | "reference" | "presence" | "collaborateurs"` pour les cartes
 * des pages (les données viennent alors de `./usages`) ; `sansOutreMer` y retire le panneau outre-mer.
 */
export function CarteFranceUnique(props: PropsCarteFranceUnique) {
  const id = nettoyer(useId());
  if (estUsage(props)) return <CarteFranceGenerique {...proprietesUsage(props, id)} />;
  return <CarteFranceGenerique {...props} />;
}
