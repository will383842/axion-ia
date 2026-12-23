/**
 * Noyau de la carte de personnes, PARTAGÉ : points, petites fiches, couronnes de groupes, siège.
 * Le hub (`CarteHub`) et les cartes des pages vitrines (`CarteFranceUnique`, usage « collaborateurs ») rendent ces
 * mêmes composants avec les MÊMES données (`preparerCarte`) : une personne est au même point partout.
 *
 * Composants serveur, aucun JavaScript. Les marques et silhouettes sont dessinées EN LIGNE (aucun sprite requis sur
 * la page) ; les identifiants portent le préfixe `idCarte` : deux cartes sur une page ne se mélangent pas.
 * Ce fichier n'importe PAS `CarteFranceUnique` (qui l'importe) : pas de cycle.
 */
import { CATEGORIES, HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import type { FichePublique, FormePoint } from "@/lib/equipe";
import { couleurRoleOuvert } from "@/lib/equipe/role-ouvert";
import { SIEGE, libelleSiege, positionSiege } from "@/lib/equipe/siege";
import { MENTION_NOUVEL_ARRIVANT } from "@/lib/equipe/nouvel-arrivant";
import {
  RAYON_MARQUE_PX,
  RAYON_PLUS_PX,
  RAYON_SIEGE_PX,
  decalagesCouronne,
  diametreCouronne,
} from "@/components/carte-france/zoom-logique";
import { type Amas, type DonneesCarte } from "../carte-donnees";
import { libelleRoleAccorde } from "../libelle-role";
import { Marque, ROLE_DE, Visage, type RoleCle } from "./roles";

export const LIBELLE_ROLE_PLURIEL: Readonly<Record<RoleCle, string>> = {
  spec: CATEGORIES["specialiste-ia"].libellePluriel,
  dev: CATEGORIES["developpeur"].libellePluriel,
  rel: CATEGORIES["apporteur"].libellePluriel,
  part: CATEGORIES["partenaire"].libellePluriel,
  dir: CATEGORIES["direction"].libellePluriel,
};

/** Rôle ouvert : le symbole du sprite qui a la même forme (la forme porte l'information, la couleur la redouble). */
export const ROLE_DE_FORME: Readonly<Record<FormePoint, RoleCle>> = {
  rond: "dir",
  carre: "spec",
  triangle: "dev",
  losange: "rel",
  hexagone: "part",
};

/** Rôle du sprite + couleur propre d'une fiche : un rôle ouvert prend la couleur de son type. */
export function styleRole(f: FichePublique): { role: RoleCle; couleur?: string } {
  if (f.roleOuvert) {
    return { role: ROLE_DE_FORME[f.roleOuvert.forme], couleur: couleurRoleOuvert(f.roleOuvert) };
  }
  return { role: ROLE_DE[f.categorie] };
}

export interface RoleOuvertLegende {
  slug: string;
  libellePluriel: string;
  forme: FormePoint;
  couleur: string;
  nombre: number;
}

/** Légende des rôles ouverts présents sur la carte, dans l'ordre d'apparition. */
export function rolesOuvertsDe(fiches: ReadonlyArray<FichePublique>): RoleOuvertLegende[] {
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

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;

/** Libellé de rôle de la petite fiche : « Collaborateur » / « Collaboratrice », ou le rôle propre de la personne. */
export function roleAffiche(f: FichePublique): string {
  return f.roleOuvert ? f.roleOuvert.libelle : libelleRoleAccorde(f);
}

/** Identifiant de la petite fiche d'une personne (unique par carte). */
export const idFiche = (idCarte: string, slug: string) => `${idCarte}-mf-${slug}`;

/** Fiche du responsable du siège dans la liste, quand elle existe (photo et accord publiés). */
export function ficheDuSiege(fiches: ReadonlyArray<FichePublique>): FichePublique | null {
  return (
    fiches.find((f) => f.slug === SIEGE.responsable.slug) ??
    fiches.find((f) => f.estDirigeantPrincipal) ??
    null
  );
}

/**
 * Le siège : un point PLEIN (forme de la direction, comme sur la légende), petite fiche au survol comme une
 * personne, lien vers la page de son responsable. Données : `siege.ts` et sa fiche publiée si elle existe.
 */
export function PointSiege({
  href,
  idCarte,
  fiche,
  miniFiches,
}: {
  href: string;
  idCarte: string;
  fiche: FichePublique | null;
  miniFiches: boolean;
}) {
  const pos = positionSiege();
  if (!pos) return null;
  const px = (pos.x / LARGEUR_CARTE) * 100;
  const py = (pos.y / HAUTEUR_CARTE) * 100;
  const resp = SIEGE.responsable;
  const id = idFiche(idCarte, SIEGE.id);
  const visage = fiche ?? { accord: "n" as const };
  return (
    <div
      className={`pt siege ${py > 55 ? "up" : "dn"} ${px > 45 ? "g" : "d"}`}
      data-role="all"
      data-siege=""
      {...(miniFiches ? { "data-fiche": "" } : {})}
      data-x={pos.x}
      data-y={pos.y}
      style={{
        left: pct(pos.x, LARGEUR_CARTE),
        top: pct(pos.y, HAUTEUR_CARTE),
        ["--px" as string]: px.toFixed(2),
      }}
    >
      <a
        className="siege-dot souris c-dir"
        href={href}
        aria-label={libelleSiege()}
        aria-describedby={miniFiches ? id : undefined}
      >
        <span className="siege-halo" aria-hidden="true" />
        <Marque role="dir" enLigne />
      </a>
      {miniFiches ? (
        <>
          <input type="radio" name={`${idCarte}-point`} id={`${id}-r`} className="tact-r" />
          <label htmlFor={`${id}-r`} className="siege-dot tact c-dir">
            <span className="sr-only">{libelleSiege()}</span>
            <span className="siege-halo" aria-hidden="true" />
            <Marque role="dir" enLigne />
          </label>
        </>
      ) : null}
      <span className="vl siege-vl" aria-hidden="true">
        {SIEGE.libelle}
      </span>
      {miniFiches ? (
        <div className={`fiche ${fiche?.accord === "f" ? "f" : "m"}`} id={id}>
          <div className="fi-h">
            <span className="ph">
              <Visage fiche={visage} rang={0} carre alignement="xMidYMid" enLigne />
            </span>
            <div>
              <span className="fi-n">{resp.nom}</span>
              <span className="fi-v">
                {SIEGE.libelle} · {SIEGE.ville}
              </span>
            </div>
          </div>
          <span className="rl c-dir">
            <Marque role="dir" enLigne />
            <span>{resp.fonction}</span>
          </span>
          <a className="voir" href={href}>
            Voir la page de {resp.nom} <span aria-hidden="true">→</span>
          </a>
        </div>
      ) : null}
    </div>
  );
}

export function Fiche({
  f,
  lieu,
  rang,
  href,
  idCarte,
}: {
  f: FichePublique;
  lieu: string;
  rang: number;
  href: string;
  idCarte: string;
}) {
  const { role, couleur } = styleRole(f);
  const feminin = f.accord === "f";
  return (
    <div className={`fiche ${feminin ? "f" : "m"}`} id={idFiche(idCarte, f.slug)}>
      <div className="fi-h">
        <span className="ph">
          <Visage fiche={f} rang={rang} carre alignement="xMidYMid" enLigne />
        </span>
        <div>
          <span className="fi-n">{f.nom}</span>
          {lieu ? <span className="fi-v">{lieu}</span> : null}
        </div>
      </div>
      <span
        className={`rl c-${role}`}
        style={couleur ? { color: couleur } : undefined}
        data-role-ouvert={f.roleOuvert ? f.roleOuvert.slug : undefined}
      >
        <Marque role={role} enLigne />
        <span>{roleAffiche(f)}</span>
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

export function Point({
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
  idCarte,
  horsCouronne = false,
  ecart,
  recul = 0,
}: {
  /** Décalage vers l'est (pixels à l'écran) d'une personne située à la ville du siège : cf. `reculDuSiege`. */
  recul?: number;
  /** Place dans la couronne de sa ville : décalage en pixels à l'écran (constant, quel que soit le zoom). */
  ecart?: { x: number; y: number } | undefined;
  /**
   * Personne d'un groupe trop grand pour une couronne (le serveur montre « +N ») : son point est rendu mais
   * invisible à la vue d'ensemble ; le zoom de la carte de référence le fait apparaître à sa vraie place.
   */
  horsCouronne?: boolean;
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
  idCarte: string;
}) {
  const { role, couleur } = styleRole(f);
  const lieu = amas.lieux[f.slug] ?? amas.libelle;
  const nom = `${f.nom}, ${roleAffiche(f)}, ${lieu}${
    f.nouvelArrivant ? `. ${MENTION_NOUVEL_ARRIVANT}` : ""
  }`;
  const px = (x / LARGEUR_CARTE) * 100;
  const py = (y / HAUTEUR_CARTE) * 100;
  // La fiche s'ouvre vers l'intérieur de la carte : à gauche passé le milieu, au-dessus passé 55 % de la hauteur.
  const cote = px > 45 ? "g" : "d";
  const sens = py > 55 ? "up" : "dn";
  const etiquette = px > 75 ? "vl-l" : py > 75 ? "vl-t" : "";
  const classe = ["pt", dansEncart ? `omr up ${coteEncart}` : `${sens} ${cote}`, multi ? "ly" : ""]
    .filter(Boolean)
    .join(" ");
  const id = idFiche(idCarte, f.slug);
  return (
    <div
      className={classe}
      data-role={f.roleOuvert ? "ouvert" : role}
      data-point={f.slug}
      {...(miniFiches ? { "data-fiche": "" } : {})}
      {...(horsCouronne ? { "data-hors-couronne": "" } : {})}
      style={
        dansEncart
          ? undefined
          : {
              left: pct(x, LARGEUR_CARTE),
              top: pct(y, HAUTEUR_CARTE),
              ["--i" as string]: rang,
              ["--px" as string]: px.toFixed(2),
              ...(ecart && (ecart.x || ecart.y)
                ? { ["--ex" as string]: `${ecart.x}px`, ["--ey" as string]: `${ecart.y}px` }
                : {}),
              ...styleRecul(recul),
            }
      }
    >
      <a
        className={`dot souris c-${role}`}
        style={couleur ? { color: couleur } : undefined}
        href={href(f.slug)}
        aria-label={nom}
        aria-describedby={miniFiches ? id : undefined}
      >
        <Marque role={role} enLigne />
        {f.nouvelArrivant ? <span className="nv-pt" aria-hidden="true" /> : null}
      </a>
      {miniFiches ? (
        <>
          <input type="radio" name={`${idCarte}-point`} id={`${id}-r`} className="tact-r" />
          <label
            htmlFor={`${id}-r`}
            className={`dot tact c-${role}`}
            style={couleur ? { color: couleur } : undefined}
          >
            <span className="sr-only">{nom}</span>
            <Marque role={role} enLigne />
            {f.nouvelArrivant ? <span className="nv-pt" aria-hidden="true" /> : null}
          </label>
        </>
      ) : null}
      {dansEncart ? null : (
        <span className={`vl ${etiquette}`.trim()} aria-hidden="true">
          {lieu}
        </span>
      )}
      {miniFiches ? (
        <Fiche f={f} lieu={lieu} rang={rang} href={href(f.slug)} idCarte={idCarte} />
      ) : null}
    </div>
  );
}

/** Distance (unités du tracé) sous laquelle un groupe est « à la ville du siège ». */
const MEME_VILLE = 12;

/**
 * Le siège n'est jamais recouvert : un groupe posé sur lui est décalé vers l'est, de `rayon` + la demi-cible du
 * siège. Valable sans JavaScript ; l'îlot de zoom affine ensuite pour toutes les tailles d'écran (`ecarter`).
 */
export function reculDuSiege(centre: { x: number; y: number }, rayon: number): number {
  const s = positionSiege();
  return s && Math.hypot(s.x - centre.x, s.y - centre.y) < MEME_VILLE ? rayon + RAYON_SIEGE_PX : 0;
}
const styleRecul = (recul: number) => (recul ? { ["--dx" as string]: `${recul}px` } : {});

/**
 * Les points de la métropole (couronnes de groupes, points isolés, « +N » au-delà de la couronne) et le siège.
 * À poser dans le cadre de la carte (`position: relative`), par-dessus le dessin de la France.
 */
export function PointsMetropole({
  donnees: d,
  idCarte,
  hrefFiche,
  miniFiches,
  rangDe,
  siege,
  fichesSiege,
  pageListes = "",
}: {
  donnees: DonneesCarte;
  idCarte: string;
  hrefFiche: (slug: string) => string;
  miniFiches: boolean;
  rangDe: ReadonlyMap<string, number>;
  /** Dessiner le siège (jamais en double d'une personne placée au même endroit). */
  siege: boolean;
  /** Fiches parmi lesquelles trouver celle du responsable du siège (photo, accord). */
  fichesSiege: ReadonlyArray<FichePublique>;
  /** Page qui porte la liste par ville ; absente : la page courante (ancre locale). */
  pageListes?: string | undefined;
}) {
  const metropole = d.amas.filter((a) => a.outreMer === null);
  const dejaPersonne = d.amas.some((a) =>
    a.personnes.some((p) => p.slug === SIEGE.responsable.slug),
  );
  const avecSiege = siege && !dejaPersonne;
  return (
    <>
      {avecSiege ? (
        <PointSiege
          href={hrefFiche(SIEGE.responsable.slug)}
          idCarte={idCarte}
          fiche={ficheDuSiege(fichesSiege)}
          miniFiches={miniFiches}
        />
      ) : null}
      {metropole.map((a) => {
        const multi = a.personnes.length > 1;
        const cx = pct(a.centre.x, LARGEUR_CARTE);
        const cy = pct(a.centre.y, HAUTEUR_CARTE);
        if (a.decalages === null) {
          // Au-delà de la couronne : un seul point « +N » vers la liste. Les points des personnes sont rendus
          // aussi, invisibles à la vue d'ensemble : le zoom les fait apparaître, chacun à sa place.
          const recul = avecSiege ? reculDuSiege(a.centre, RAYON_PLUS_PX) : 0;
          return (
            <span
              key={a.ancre}
              style={{ display: "contents" }}
              data-amas=""
              data-x={a.centre.x}
              data-y={a.centre.y}
              data-rayon={RAYON_PLUS_PX}
            >
              <span
                className="lyl"
                aria-hidden="true"
                style={{
                  left: cx,
                  top: cy,
                  ["--dc" as string]: `${RAYON_PLUS_PX}px`,
                  ...styleRecul(recul),
                }}
              >
                <span className="vl">{a.libelle}</span>
              </span>
              <div
                className="pt g"
                data-role="all"
                style={{ left: cx, top: cy, ...styleRecul(recul) }}
              >
                <a
                  className="dot souris"
                  href={`${pageListes}#${a.ancre}`}
                  aria-label={`${a.personnes.length} collaborateurs à ${a.libelle} : voir la liste`}
                >
                  <span className="plus" aria-hidden="true">{`+${a.personnes.length}`}</span>
                </a>
              </div>
              {a.personnes.map((f) => (
                <Point
                  key={f.slug}
                  f={f}
                  amas={a}
                  x={a.centre.x}
                  y={a.centre.y}
                  rang={rangDe.get(f.slug) ?? 0}
                  multi
                  href={hrefFiche}
                  miniFiches={miniFiches}
                  dansEncart={false}
                  idCarte={idCarte}
                  horsCouronne
                />
              ))}
            </span>
          );
        }
        // Couronne d'un groupe : cercle de rayon CONSTANT à l'écran (pixels), le même à la vue d'ensemble et en
        // zoom ; deux voisines gardent chacune une cible utile de plus de 24 px.
        const ecarts = multi ? decalagesCouronne(a.personnes.length) : [];
        const diametre = diametreCouronne(a.personnes.length);
        const rayon = multi ? diametre / 2 : RAYON_MARQUE_PX;
        const recul = avecSiege ? reculDuSiege(a.centre, rayon) : 0;
        return (
          <span
            key={a.ancre}
            style={{ display: "contents" }}
            data-amas=""
            data-x={a.centre.x}
            data-y={a.centre.y}
            data-rayon={rayon}
          >
            {multi ? (
              <>
                <span
                  className="couronne"
                  aria-hidden="true"
                  style={{ left: cx, top: cy, width: diametre, ...styleRecul(recul) }}
                >
                  <b>{a.personnes.length}</b>
                </span>
                <span
                  className="lyl"
                  aria-hidden="true"
                  style={{
                    left: cx,
                    top: cy,
                    ["--dc" as string]: `${rayon}px`,
                    ...styleRecul(recul),
                  }}
                >
                  <span className="vl">{a.libelle}</span>
                </span>
              </>
            ) : null}
            {a.personnes.map((f, i) => (
              <Point
                key={f.slug}
                f={f}
                amas={a}
                x={a.centre.x}
                y={a.centre.y}
                rang={rangDe.get(f.slug) ?? 0}
                multi={multi}
                href={hrefFiche}
                miniFiches={miniFiches}
                dansEncart={false}
                idCarte={idCarte}
                ecart={ecarts[i]}
                recul={recul}
              />
            ))}
          </span>
        );
      })}
    </>
  );
}
