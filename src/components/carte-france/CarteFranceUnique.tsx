/**
 * LA carte de France d'Axion-IA.com (décision du propriétaire, 21/12/2026) : fond sombre, silhouette de la France
 * en trame de points avec contour, repères, légende. C'est le dessin de la section « Axion-IA.com partout en
 * France » des fiches collaborateur ; il n'existe nulle part ailleurs : tout autre fichier de `src` qui voudrait
 * dessiner `FOND_FRANCE_PATH` passe par ce composant (garde : `__tests__/aucune-autre-carte.spec.ts`).
 *
 * - Composant SERVEUR, aucun JavaScript client, aucune feuille : les styles sont portés ici (attributs SVG et
 *   classes utilitaires), les couleurs viennent des jetons de `globals.css`. Dans une fiche, `--s` (solaire) et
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
        <pattern id={idMotif} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="7" cy="7" r="2.2" fill={SOLAIRE} fillOpacity=".6" />
        </pattern>
      </defs>
      <path
        d={FOND_FRANCE_PATH}
        fill={FOND_SILHOUETTE}
        stroke={SOLAIRE}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d={FOND_FRANCE_PATH} fill={`url(#${idMotif})`} />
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
    <g
      data-ici-epingle=""
      transform={`translate(${x - 18 * k} ${y - 33 * k}) scale(${k})`}
      aria-hidden="true"
    >
      <path
        d="M18 33C9 23 6 18 6 13.5a12 12 0 0 1 24 0C30 18 27 23 18 33Z"
        fill={SOLAIRE}
        stroke={IVOIRE_FOND}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="13.5" r="4.6" fill={ENCRE} />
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
}: PropsCarteGenerique) {
  const id = useId();
  const avecListes = Boolean(listes && listes.some((l) => l.items.length > 0));
  const avecColonne = Boolean(
    (compteurs && compteurs.length > 0) || (legende && legende.length > 0) || avecListes || enPlus,
  );
  const sty = (x: number, y: number): CSSProperties => ({
    left: `${pct(x, LARGEUR_CARTE).toFixed(1)}%`,
    top: `${pct(y, HAUTEUR_CARTE).toFixed(1)}%`,
  });
  const decalX = ici ? pct(ici.x, LARGEUR_CARTE) : 0;
  const panneau =
    fond === "panneau"
      ? "rounded-3xl bg-[var(--color-mocha)] p-6 text-[var(--color-mocha-fg)] sm:p-10"
      : "";
  return (
    <figure
      className={`@container m-0 mx-auto w-full max-w-6xl ${panneau} ${couche ? "cpers" : ""}`}
      data-carte-france-unique=""
      {...attributs}
    >
      {feuille ? (
        <style href={feuille.href} precedence="carte-personnes">
          {feuille.css}
        </style>
      ) : null}
      <div
        className={
          avecColonne
            ? "grid items-center gap-8 @4xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @4xl:gap-12"
            : ""
        }
      >
        <div>
          {/* UN seul cadre : le tracé et la couche de points (en pour cent) remplissent la MÊME boîte, au ratio du
              repère de `projeter()`. Une règle de page qui plafonne la largeur du <svg> ne peut plus le décaler. */}
          <div
            className={`relative mx-auto w-full ${LARGEURS[taille]}`}
            style={{ aspectRatio: `${LARGEUR_CARTE} / ${HAUTEUR_CARTE}` }}
            data-cadre-carte=""
          >
            <svg
              viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
              {...(decoratif
                ? { "aria-hidden": "true" as const, focusable: "false" as const }
                : { role: "img", "aria-label": titre })}
              className="absolute inset-0 block h-full w-full"
              style={{ maxWidth: "none" }}
              xmlns="http://www.w3.org/2000/svg"
            >
              <DessinFranceSombre idBase={id} />
              {reperes.map((r) => (
                <Repere key={r.id} r={r} decoratif={decoratif} />
              ))}
              {ici ? <Epingle x={ici.x} y={ici.y} t={68} /> : null}
            </svg>
            {couche ? <div className="couche">{couche}</div> : null}
            {zoom && zoom.length > 0 ? (
              <ChargeurZoom
                points={zoom}
                ancreListes={avecColonne ? `listes-${id}` : undefined}
              />
            ) : null}
            {ici?.etiquette ? (
              <span
                aria-hidden="true"
                data-ici-etiquette=""
                className="pointer-events-none absolute z-10 max-w-full rounded-full bg-[var(--s,var(--color-pep-or))] px-2.5 py-[3px] text-[0.9375rem] leading-tight font-extrabold whitespace-nowrap text-[var(--color-fg)]"
                style={{
                  ...sty(ici.x, ici.y),
                  marginTop: "-80px",
                  transform: `translate(-${decalX.toFixed(1)}%, -100%)`,
                }}
              >
                {ici.etiquette}
              </span>
            ) : null}
          </div>
          {outreMer && outreMer.length > 0 ? (
            <ul
              className={`${couche ? "cpers-om" : ""} m-0 mx-auto mt-4 grid w-full list-none grid-cols-3 gap-2 p-0 sm:grid-cols-5 ${LARGEURS[taille]}`}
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
                    <span className="text-center text-base leading-tight font-semibold break-words">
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
                        ? ({ "--pc3": d.centres.c3, "--pc5": d.centres.c5 } as CSSProperties)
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
          ) : null}
        </div>
        {avecColonne ? (
          <div id={`listes-${id}`}>
            {compteurs && compteurs.length > 0 ? (
              <dl
                className={`m-0 grid gap-2.5 ${compteurs.length >= 3 ? "grid-cols-3" : "grid-cols-2"}`}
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
            ) : null}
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
            {enPlus}
          </div>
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
 * compteurs, outre-mer, tailles), ou `usage="regions" | "collaborateurs"` pour les deux cartes des pages vitrines
 * (les données viennent alors de `./usages`).
 */
export function CarteFranceUnique(props: PropsCarteFranceUnique) {
  const id = nettoyer(useId());
  if (estUsage(props)) return <CarteFranceGenerique {...proprietesUsage(props, id)} />;
  return <CarteFranceGenerique {...props} />;
}
