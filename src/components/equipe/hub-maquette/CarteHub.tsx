/**
 * Carte de France du hub, fidèle à la maquette validée (gabarit/final/maquette-hub.html, décision de Will du
 * 08/12/2026) : fond sombre, points en forme de rôle, filtres en pilules, encart « Lire la carte », liste par région.
 *
 * Les filtres sont des boutons radio + `:has()` : ZÉRO JavaScript. Les données viennent de `preparerCarte`
 * (positions, regroupements, ancres) ; la maquette figeait à la main ce qui est calculé ici.
 * La petite fiche (interrupteur `equipe.mini_fiche_carte`) n'est rendue qu'allumée ; éteinte, les points restent
 * des liens avec leur nom de ville.
 */
import { CATEGORIES, HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import type { FichePublique, VilleConnue } from "@/lib/equipe";
import { FondFranceSombre } from "@/components/carte-france/CarteFranceUnique";
import { RAYON_COURONNE, preparerCarte, type Amas, type DonneesCarte } from "../carte-donnees";
import {
  COLLECTIVITES_OUTRE_MER,
  TERRITOIRES_DROM,
  cheminCollectivite,
  cheminRegionDrom,
} from "../outre-mer-donnees";
import { libelleRole, libelleRoleAccorde } from "../libelle-role";
import { Fleche, Marque, ROLE_DE, ROLES_ORDRE, Visage, type RoleCle } from "./roles";
import { couleurRoleOuvert } from "@/lib/equipe/role-ouvert";
import { SIEGE, libelleSiege, positionSiege, siegeDansZone } from "@/lib/equipe/siege";
import type { Categorie, FormePoint } from "@/lib/equipe";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { filtrerFichesCarte, type FiltreCarte } from "@/lib/equipe/carte-filtre";
import { buildCarteItemListJsonLd } from "@/lib/seo/equipe-hub-jsonld";
import { MENTION_NOUVEL_ARRIVANT } from "@/lib/equipe/nouvel-arrivant";
import { HUB_TYPE_APPEL_BOUTON, HUB_TYPE_PERSONNE_PRES } from "@/content/equipe/hub-type";

const LIBELLE_ROLE_PLURIEL: Readonly<Record<RoleCle, string>> = {
  spec: CATEGORIES["specialiste-ia"].libellePluriel,
  dev: CATEGORIES["developpeur"].libellePluriel,
  rel: CATEGORIES["apporteur"].libellePluriel,
  part: CATEGORIES["partenaire"].libellePluriel,
  dir: CATEGORIES["direction"].libellePluriel,
};

/** Rôle ouvert : le symbole du sprite qui a la même forme (la forme porte l'information, la couleur la redouble). */
const ROLE_DE_FORME: Readonly<Record<FormePoint, RoleCle>> = {
  rond: "dir",
  carre: "spec",
  triangle: "dev",
  losange: "rel",
  hexagone: "part",
};

/** Rôle du sprite + couleur propre d'une fiche : un rôle ouvert prend la couleur de son type. */
function styleRole(f: FichePublique): { role: RoleCle; couleur?: string } {
  if (f.roleOuvert) {
    return { role: ROLE_DE_FORME[f.roleOuvert.forme], couleur: couleurRoleOuvert(f.roleOuvert) };
  }
  return { role: ROLE_DE[f.categorie] };
}

interface RoleOuvertLegende {
  slug: string;
  libellePluriel: string;
  forme: FormePoint;
  couleur: string;
  nombre: number;
}

/** Légende des rôles ouverts présents sur la carte, dans l'ordre d'apparition. */
function rolesOuvertsDe(fiches: ReadonlyArray<FichePublique>): RoleOuvertLegende[] {
  const m = new Map<string, RoleOuvertLegende>();
  for (const f of fiches) {
    const r = f.roleOuvert;
    if (!r) continue;
    const dej = m.get(r.slug);
    if (dej) dej.nombre += 1;
    else
      m.set(r.slug, {
        slug: r.slug,
        libellePluriel: r.libellePluriel,
        forme: r.forme,
        couleur: couleurRoleOuvert(r),
        nombre: 1,
      });
  }
  return [...m.values()];
}

/** Le siège : un point distinct (anneau + forme de la direction), lien vers la page de Williams. */
function PointSiege({ href }: { href: string }) {
  const pos = positionSiege();
  if (!pos) return null;
  return (
    <div
      className="pt siege up d"
      data-role="all"
      data-siege=""
      style={{ left: pct(pos.x, LARGEUR_CARTE), top: pct(pos.y, HAUTEUR_CARTE) }}
    >
      <a className="siege-dot c-dir" href={href} aria-label={libelleSiege()}>
        <span className="siege-halo" aria-hidden="true" />
        <Marque role="dir" />
      </a>
      <span className="vl siege-vl" aria-hidden="true">
        {SIEGE.libelle}
      </span>
    </div>
  );
}

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;

function Fiche({
  f,
  lieu,
  rang,
  href,
}: {
  f: FichePublique;
  lieu: string;
  rang: number;
  href: string;
}) {
  const { role, couleur } = styleRole(f);
  const feminin = f.accord === "f";
  const reseau = f.categorie === "apporteur";
  return (
    <div className={`fiche ${feminin ? "f" : "m"}`} id={`mf-${f.slug}`}>
      <div className="fi-h">
        <span className="ph">
          <Visage fiche={f} rang={rang} carre alignement="xMidYMid" />
        </span>
        <div>
          <span className="fi-n">{f.nom}</span>
          {reseau || !lieu ? null : <span className="fi-v">{lieu}</span>}
        </div>
      </div>
      <span
        className={`rl c-${role}`}
        style={couleur ? { color: couleur } : undefined}
        data-role-ouvert={f.roleOuvert ? f.roleOuvert.slug : undefined}
      >
        <Marque role={role} />
        <span>{f.roleOuvert ? f.roleOuvert.libelle : libelleRole(f)}</span>
      </span>
      {f.nouvelArrivant ? (
        <p className="nv-txt">
          <span className="nv-m" aria-hidden="true" />
          {MENTION_NOUVEL_ARRIVANT}
        </p>
      ) : null}
      {f.ligneCarte ? <p className="ligne">{f.ligneCarte}</p> : null}
      <a className="voir" href={href}>
        Voir la page de {f.nom} <span aria-hidden="true">→</span>
      </a>
    </div>
  );
}

function Point({
  f,
  amas,
  x,
  y,
  rang,
  multi,
  href,
  miniFiches,
  dansEncart,
  coteEncart = "d",
}: {
  coteEncart?: "g" | "d";
  f: FichePublique;
  amas: Amas;
  x: number;
  y: number;
  rang: number;
  multi: boolean;
  href: (slug: string) => string;
  miniFiches: boolean;
  dansEncart: boolean;
}) {
  const { role, couleur } = styleRole(f);
  const lieu = amas.lieux[f.slug] ?? amas.libelle;
  const nom = `${f.nom}, ${f.roleOuvert ? f.roleOuvert.libelle : libelleRoleAccorde(f)}, ${lieu}${
    f.nouvelArrivant ? `. ${MENTION_NOUVEL_ARRIVANT}` : ""
  }`;
  const px = (x / LARGEUR_CARTE) * 100;
  const py = (y / HAUTEUR_CARTE) * 100;
  const cote = px > 50 ? "g" : "d";
  const sens = py > 55 ? "up" : "dn";
  const etiquette = px > 75 ? "vl-l" : py > 75 ? "vl-t" : "";
  const classe = ["pt", dansEncart ? `omr up ${coteEncart}` : `${sens} ${cote}`, multi ? "ly" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={classe}
      data-role={f.roleOuvert ? "ouvert" : role}
      style={
        dansEncart
          ? undefined
          : { left: pct(x, LARGEUR_CARTE), top: pct(y, HAUTEUR_CARTE), ["--i" as string]: rang }
      }
    >
      <a
        className={`dot souris c-${role}`}
        style={couleur ? { color: couleur } : undefined}
        href={href(f.slug)}
        aria-label={nom}
        aria-describedby={miniFiches ? `mf-${f.slug}` : undefined}
      >
        <Marque role={role} />
        {f.nouvelArrivant ? <span className="nv-pt" aria-hidden="true" /> : null}
      </a>
      {miniFiches ? (
        <>
          <input type="radio" name="hm-point" id={`mf-r-${f.slug}`} className="tact-r" />
          <label
            htmlFor={`mf-r-${f.slug}`}
            className={`dot tact c-${role}`}
            style={couleur ? { color: couleur } : undefined}
          >
            <span className="sr-only">{nom}</span>
            <Marque role={role} />
            {f.nouvelArrivant ? <span className="nv-pt" aria-hidden="true" /> : null}
          </label>
        </>
      ) : null}
      {multi || dansEncart ? null : (
        <span className={`vl ${etiquette}`.trim()} aria-hidden="true">
          {lieu}
        </span>
      )}
      {miniFiches ? <Fiche f={f} lieu={lieu} rang={rang} href={href(f.slug)} /> : null}
    </div>
  );
}

export type TailleCarte = "grande" | "moyenne" | "vignette";

const LARGEUR_MAX: Readonly<Record<TailleCarte, string | undefined>> = {
  grande: undefined,
  moyenne: "34rem",
  vignette: "20rem",
};

/**
 * LA carte de France paramétrable (G7). Les fiches viennent de `lireCarteCollaborateurs` (source unique).
 * - `filtre` : une région ou un département (les fiches hors zone ne sont ni tracées ni listées) ;
 * - `taille` : `grande` (filtres de rôle + légende), `moyenne` (carte + légende), `vignette` (carte seule) ;
 * - `miniFiches` : petite fiche au survol (interrupteur `equipe.mini_fiche_carte`) ;
 * - `avecListe` : liste par région visible ; à `false` la liste texte reste rendue, masquée à l'œil
 *   (`sr-only`) : la carte a TOUJOURS son équivalent en vrais liens ;
 * - un `ItemList` JSON-LD est émis sur les MÊMES fiches que la carte, son `@id` pointant vers `urlPage` (la page
 *   courante). Une page qui porte déjà son propre `ItemList` (hub, hub par type) passe `jsonLd={false}` : jamais
 *   deux `ItemList` sur une même page ;
 * - `idListe` préfixe les identifiants et le nom des boutons radio : deux cartes sur une page ne se mélangent pas.
 */
export function CarteHub({
  fiches: toutes,
  filtre,
  taille = "grande",
  avecListe = true,
  jsonLd = true,
  idListe = "carte",
  urlPage,
  ...reste
}: {
  fiches: ReadonlyArray<FichePublique>;
  villes?: ReadonlyArray<VilleConnue>;
  hrefFiche?: (slug: string) => string;
  /** Interrupteur `equipe.mini_fiche_carte`, lu par la page. */
  miniFiches?: boolean;
  /** Filtre coché au chargement (hub par type : le rôle du type). */
  filtreInitial?: RoleCle | "tous";
  appelHref?: string;
  filtre?: FiltreCarte;
  /** Encarts d'outre-mer : par défaut sur la France entière et sur une zone d'outre-mer, jamais sur une zone métropolitaine. */
  outreMer?: boolean;
  taille?: TailleCarte;
  avecListe?: boolean;
  jsonLd?: boolean;
  idListe?: string;
  /** URL absolue de la page courante : `@id` de l'`ItemList`. Défaut : le hub (`/fr/equipe`). */
  urlPage?: string;
}) {
  const fiches = filtre ? filtrerFichesCarte(toutes, filtre) : toutes;
  const hrefFiche = reste.hrefFiche ?? ((slug: string) => `/fr/equipe/${slug}`);
  const villes = reste.villes ?? [];
  // Calculée UNE fois par rendu, puis passée à la carte et à la liste.
  const d = preparerCarte(fiches, villes, { avecDirigeant: false });
  if (d.total === 0) return null;
  const placees = d.amas.flatMap((a) => a.personnes);
  const afficherOutreMer = reste.outreMer ?? zoneAvecOutreMer(filtre);
  return (
    <div style={LARGEUR_MAX[taille] ? { maxWidth: LARGEUR_MAX[taille] } : undefined}>
      {jsonLd ? (
        <JsonLdGraph
          schemas={[
            buildCarteItemListJsonLd(placees, { idListe, ...(urlPage ? { url: urlPage } : {}) }),
          ]}
        />
      ) : null}
      <CarteTracee
        donnees={d}
        idListe={idListe}
        hrefFiche={hrefFiche}
        miniFiches={reste.miniFiches ?? false}
        filtreInitial={reste.filtreInitial ?? "tous"}
        appelHref={reste.appelHref ?? "/fr/appel"}
        taille={taille}
        afficherOutreMer={afficherOutreMer}
        avecSiege={siegeDansZone(filtre)}
        rolesOuverts={rolesOuvertsDe(placees)}
      />
      <ListeParRegion fiches={fiches} donnees={d} hrefFiche={hrefFiche} visible={avecListe} />
    </div>
  );
}

/** Vrai sans filtre, ou si le filtre vise une région ou un département d'outre-mer. */
export function zoneAvecOutreMer(filtre?: FiltreCarte): boolean {
  if (!filtre || (!filtre.region && !filtre.departement)) return true;
  if (filtre.region) return TERRITOIRES_DROM.some((t) => t.region === filtre.region);
  return TERRITOIRES_DROM.some((t) => t.code === (filtre.departement ?? "").trim());
}

function CarteTracee({
  donnees: d,
  idListe,
  hrefFiche,
  miniFiches,
  filtreInitial,
  appelHref,
  taille,
  afficherOutreMer,
  avecSiege,
  rolesOuverts,
}: {
  avecSiege: boolean;
  rolesOuverts: ReadonlyArray<RoleOuvertLegende>;
  donnees: DonneesCarte;
  afficherOutreMer: boolean;
  idListe: string;
  hrefFiche: (slug: string) => string;
  miniFiches: boolean;
  filtreInitial: RoleCle | "tous";
  appelHref: string;
  taille: TailleCarte;
}) {
  const nomRadio = `${idListe}-role`;
  const idLegende = `${idListe}-leg`;
  const nbOuverts = new Map<Categorie, number>();
  for (const f of d.amas.flatMap((a) => a.personnes))
    if (f.roleOuvert) nbOuverts.set(f.categorie, (nbOuverts.get(f.categorie) ?? 0) + 1);
  // Un rôle ouvert est compté dans SA légende, jamais dans celle de la catégorie du code qui le porte en repli.
  const compteRole = (r: RoleCle) =>
    d.parCategorie
      .filter((c) => ROLE_DE[c.categorie] === r)
      .reduce((s, c) => s + c.nombre - (nbOuverts.get(c.categorie) ?? 0), 0);
  const rolesPresents = ROLES_ORDRE.filter((r) => compteRole(r) > 0);
  const metropole = d.amas.filter((a) => a.outreMer === null);
  const outreMer = d.amas.filter((a) => a.outreMer !== null);
  const initial =
    filtreInitial !== "tous" && rolesPresents.includes(filtreInitial) ? filtreInitial : "tous";
  const rangDe = new Map(d.amas.flatMap((a) => a.personnes).map((f, i) => [f.slug, i] as const));
  const nbNouveaux = d.amas.flatMap((a) => a.personnes).filter((f) => f.nouvelArrivant).length;

  return (
    <>
      {taille === "grande" ? (
        <fieldset className="flt">
          <legend>Filtrer la carte par rôle</legend>
          <div className="flt-in">
            <input
              type="radio"
              name={nomRadio}
              id={`${idListe}-f-tous`}
              data-f="tous"
              defaultChecked={initial === "tous"}
            />
            <label htmlFor={`${idListe}-f-tous`}>Tous</label>
            {rolesPresents.map((r) => (
              <span key={r} style={{ display: "contents" }}>
                <input
                  type="radio"
                  name={nomRadio}
                  id={`${idListe}-f-${r}`}
                  data-f={r}
                  defaultChecked={initial === r}
                />
                <label className={`r-${r}`} htmlFor={`${idListe}-f-${r}`}>
                  <Marque role={r} />
                  {LIBELLE_ROLE_PLURIEL[r]}
                </label>
              </span>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="cg">
        <div className="cw">
          <div className="cmap">
            <div className="carte">
              <FondFranceSombre className="fr" />
              {avecSiege ? <PointSiege href={hrefFiche(SIEGE.responsable.slug)} /> : null}
              {metropole.map((a) => {
                const multi = a.personnes.length > 1;
                const cx = pct(a.centre.x, LARGEUR_CARTE);
                const cy = pct(a.centre.y, HAUTEUR_CARTE);
                if (a.decalages === null) {
                  // Au-delà de la couronne : un seul point « +N » vers la liste.
                  return (
                    <div
                      key={a.ancre}
                      className="pt g"
                      data-role="all"
                      style={{ left: cx, top: cy }}
                    >
                      <a
                        className="dot souris"
                        href={`#${a.ancre}`}
                        aria-label={`${a.personnes.length} collaborateurs à ${a.libelle} : voir la liste`}
                      >
                        <span className="plus" aria-hidden="true">{`+${a.personnes.length}`}</span>
                      </a>
                    </div>
                  );
                }
                return (
                  <span key={a.ancre} style={{ display: "contents" }}>
                    {multi ? (
                      <>
                        <span
                          className="couronne"
                          aria-hidden="true"
                          style={{
                            left: cx,
                            top: cy,
                            width: pct(2 * (RAYON_COURONNE + 18), LARGEUR_CARTE),
                          }}
                        >
                          <b>{a.personnes.length}</b>
                        </span>
                        <span className="lyl" aria-hidden="true" style={{ left: cx, top: cy }}>
                          <span className="vl">{a.libelle}</span>
                        </span>
                        <a
                          className="bulle2"
                          href={`#${a.ancre}`}
                          aria-label={`${a.libelle}, ${a.personnes.length} collaborateurs : voir la liste de ${a.libelle}`}
                          style={{ left: cx, top: cy }}
                        >
                          {a.personnes.length}
                        </a>
                      </>
                    ) : null}
                    {a.personnes.map((f, i) => {
                      const dec = a.decalages?.[i] ?? { x: 0, y: 0 };
                      const p = (
                        <Point
                          key={f.slug}
                          f={f}
                          amas={a}
                          x={a.centre.x + dec.x}
                          y={a.centre.y + dec.y}
                          rang={rangDe.get(f.slug) ?? 0}
                          multi={multi}
                          href={hrefFiche}
                          miniFiches={miniFiches}
                          dansEncart={false}
                        />
                      );
                      return p;
                    })}
                  </span>
                );
              })}
            </div>
            {afficherOutreMer ? (
              <EncartsOutreMer
                outreMer={outreMer}
                rangDe={rangDe}
                hrefFiche={hrefFiche}
                miniFiches={miniFiches}
                idListe={idListe}
                avecCollectivites={taille !== "vignette"}
              />
            ) : null}
          </div>
        </div>

        {taille === "vignette" ? null : (
          <aside className="leg" aria-labelledby={idLegende}>
            <h3 id={idLegende}>Lire la carte</h3>
            <ul aria-label="Légende de la carte">
              {rolesPresents.map((r) => (
                <li key={r} className={`r-${r}`}>
                  <Marque role={r} />
                  <span className="lb">{LIBELLE_ROLE_PLURIEL[r]}</span>
                  <span className="nb2">{compteRole(r)}</span>
                </li>
              ))}
              {rolesOuverts.map((r) => (
                <li key={r.slug} className="r-ouvert" style={{ ["--rc" as string]: r.couleur }}>
                  <Marque role={ROLE_DE_FORME[r.forme]} />
                  <span className="lb">{r.libellePluriel}</span>
                  <span className="nb2">{r.nombre}</span>
                </li>
              ))}
              {avecSiege ? (
                <li className="r-siege">
                  <span className="siege-m" aria-hidden="true" />
                  <span className="lb">
                    {SIEGE.libelle} · {SIEGE.ville}
                  </span>
                </li>
              ) : null}
              {nbNouveaux > 0 ? (
                <li className="nv-leg">
                  <span className="nv-m" aria-hidden="true" />
                  <span className="lb">{MENTION_NOUVEL_ARRIVANT}</span>
                  <span className="nb2">{nbNouveaux}</span>
                </li>
              ) : null}
            </ul>
            <p className="regle">
              Sur une carte de personne, le fond dit collaboratrice ou collaborateur&nbsp;; la forme
              et sa couleur disent le rôle.
            </p>
            <div className="pas">
              <p>{HUB_TYPE_PERSONNE_PRES}</p>
              <a className="btn" href={appelHref}>
                {HUB_TYPE_APPEL_BOUTON} <Fleche />
              </a>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}

/**
 * Encarts d'outre-mer (G10) : les cinq départements d'outre-mer sont TOUJOURS montrés, alignés sous la carte,
 * avec leur silhouette, un lien vers la page de leur région et leurs points s'il y en a. Les collectivités sans
 * contour (Saint-Pierre-et-Miquelon, Saint-Martin, Polynésie…) suivent en liste. Rendu serveur, aucun script.
 */
function EncartsOutreMer({
  outreMer,
  rangDe,
  hrefFiche,
  miniFiches,
  idListe,
  avecCollectivites,
}: {
  outreMer: ReadonlyArray<Amas>;
  rangDe: ReadonlyMap<string, number>;
  hrefFiche: (slug: string) => string;
  miniFiches: boolean;
  idListe: string;
  avecCollectivites: boolean;
}) {
  const idTitre = `${idListe}-om`;
  return (
    <section className="om" aria-labelledby={idTitre}>
      <h3 id={idTitre} className="om-t">
        Outre-mer
      </h3>
      <ul className="om-g">
        {TERRITOIRES_DROM.map((t, i) => {
          const amas = outreMer.find((a) => a.outreMer === t.code);
          const personnes = amas?.personnes ?? [];
          const droite = i >= TERRITOIRES_DROM.length / 2;
          return (
            <li
              key={t.code}
              className={personnes.length > 0 ? "reu avec" : "reu"}
              data-code={t.code}
            >
              <svg viewBox="0 0 100 80" aria-hidden="true" focusable="false">
                <path d={t.silhouette} />
              </svg>
              <a className="nom" href={cheminRegionDrom(t)}>
                {t.nom}
                <span className="sr-only">
                  {personnes.length > 0
                    ? ` : ${personnes.length} collaborateur${personnes.length > 1 ? "s" : ""}, voir la page de la région`
                    : " : voir la page de la région"}
                </span>
              </a>
              <span className="om-n" aria-hidden="true">
                {personnes.length > 0 ? personnes.length : "·"}
              </span>
              {amas ? (
                <div className="om-pts">
                  {personnes.map((f) => (
                    <Point
                      key={f.slug}
                      f={f}
                      amas={amas}
                      x={0}
                      y={0}
                      rang={rangDe.get(f.slug) ?? 0}
                      multi={false}
                      href={hrefFiche}
                      miniFiches={miniFiches}
                      dansEncart
                      coteEncart={droite ? "g" : "d"}
                    />
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {avecCollectivites ||
      COLLECTIVITES_OUTRE_MER.some((c) => outreMer.some((a) => a.outreMer === c.code)) ? (
        <p className={avecCollectivites ? "om-col" : "om-col om-col-pts"}>
          {avecCollectivites ? <span className="om-col-t">Autres territoires&nbsp;:</span> : null}
          {avecCollectivites ? " " : null}
          {COLLECTIVITES_OUTRE_MER.map((c, i) => {
            const amas = outreMer.find((a) => a.outreMer === c.code);
            if (!avecCollectivites && !amas) return null;
            return (
              <span key={c.code} className="om-c" data-code={c.code}>
                {avecCollectivites ? (
                  <>
                    {i > 0 ? ", " : ""}
                    <a
                      href={cheminCollectivite()}
                      aria-label={`${c.nom} : voir les implantations`}
                      title={`${c.nom} : voir les implantations`}
                    >
                      {c.nom}
                    </a>
                  </>
                ) : null}
                {amas
                  ? amas.personnes.map((f) => (
                      <Point
                        key={f.slug}
                        f={f}
                        amas={amas}
                        x={0}
                        y={0}
                        rang={rangDe.get(f.slug) ?? 0}
                        multi={false}
                        href={hrefFiche}
                        miniFiches={miniFiches}
                        dansEncart
                        coteEncart="d"
                      />
                    ))
                  : null}
              </span>
            );
          })}
        </p>
      ) : null}
    </section>
  );
}

/** « La même carte, en liste par région » : l'équivalent texte de la carte (ancres de ville et de région conservées). */
export function ListeParRegion({
  fiches,
  villes = [],
  hrefFiche = (slug) => `/fr/equipe/${slug}`,
  visible = true,
  donnees,
}: {
  fiches: ReadonlyArray<FichePublique>;
  villes?: ReadonlyArray<VilleConnue>;
  /** Résultat de `preparerCarte` déjà calculé par l'appelant (évite de refaire le calcul). */
  donnees?: DonneesCarte;
  hrefFiche?: (slug: string) => string;
  /** `false` : la liste reste dans le HTML (vrais liens) mais n'est pas montrée à l'œil. */
  visible?: boolean;
}) {
  const d = donnees ?? preparerCarte(fiches, villes, { avecDirigeant: false });
  if (d.total === 0) return null;
  return (
    // Masquée à l'œil, la liste réapparaît dès qu'un de ses liens prend le focus clavier (WCAG 2.4.7).
    <div className={visible ? "liste" : "liste sr-only focus-within:not-sr-only"}>
      <div className="w">
        <h3>La même carte, en liste par région</h3>
        <p>Chaque nom mène à la page de la personne.</p>
        <div className="rg" id="equipe-liste">
          {d.regions.map((r) => {
            const personnes = r.villes.flatMap((v) => [...v.personnes]);
            const roles = ROLES_ORDRE.filter((ro) =>
              personnes.some((p) => ROLE_DE[p.categorie] === ro),
            );
            return (
              <div key={r.cle} id={r.ancre} className="rc" data-roles={roles.join(" ")}>
                <h4>{r.libelle}</h4>
                <p className="rs">
                  <span className="sh" aria-hidden="true">
                    {roles.map((ro) => (
                      <Marque key={ro} role={ro} className={`c-${ro}`} />
                    ))}
                  </span>
                  <span>
                    {personnes.length} personne{personnes.length > 1 ? "s" : ""}
                  </span>
                </p>
                <ul>
                  {r.villes.map((v) => (
                    <li key={v.ancre} id={v.ancre}>
                      <span className="vd">
                        <span className="v">{v.libelle}</span> <span aria-hidden="true">—</span>
                      </span>{" "}
                      <span className="n">
                        {v.personnes.map((f, i) => (
                          <span key={f.slug}>
                            {i > 0 ? ", " : ""}
                            <a href={hrefFiche(f.slug)}>{f.nom}</a>
                            {f.nouvelArrivant ? (
                              <span className="nv-l">
                                <span className="nv-m" aria-hidden="true" />
                                {MENTION_NOUVEL_ARRIVANT}
                              </span>
                            ) : null}
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
