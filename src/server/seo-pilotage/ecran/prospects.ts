/**
 * Onglet « Prospects » (lot C7c) : lecture SEULE des données, SOMMES seulement (seule écriture,
 * interrupteur allumé : les comptes masqués de la semaine, P-mesure-9).
 *
 * Aucun calcul propre : les chiffres viennent de `lecture-unique/prospects.ts` (instantané Plausible
 * C7b, rendez-vous reliés C7a, demandes par type). Ici on ne fait que composer et PROTÉGER :
 * visites Plausible : toute case de 1 ou 2 s'affiche « moins de 3 » (décision du 07/12) ; personnes
 * (rendez-vous, demandes) : règle unique `repartirProtege` (décision du 08/12), et
 * aucune clé personnelle n'est lue ni rendue (ni nom, ni e-mail, ni identifiant).
 * `indisponible` n'est jamais un zéro.
 */
import { arriveeActive, cheminArriveeEstPublic } from "@/lib/arrivee";
import { periodesDepenses } from "../lecture-unique/periodes-paris";
import {
  lireDemandesParType,
  lireEntonnoirParPage,
  lireInstantanePagesArrivee,
  lireRendezVousParArrivee,
  pageSansBarreFinale,
  premierRendezVousLe,
  type LecteurEntonnoir,
  type LecteurProspects,
} from "../lecture-unique/prospects";

export const SEUIL_PETITS_NOMBRES = 3;
export const PAGES_AFFICHEES = 10;
export const FENETRE_JOURS = 28;
/** Au-delà, l'instantané des pages d'arrivée est signalé comme ancien. */
export const INSTANTANE_ANCIEN_JOURS = 3;
/** P-mesure-9 : un devis arrive des semaines après le rendez-vous, d'où une période plus longue. */
export const FENETRE_VALEUR_JOURS = 90;

/** P-mesure-9 ; lu par le SITE seulement. `"true"` exact ; ÉTEINT par défaut. */
export function valeurActive(env: Readonly<Record<string, string | undefined>>): boolean {
  return env["PROSPECTS_VALEUR_ENABLED"] === "true";
}

export type Compte = number | "moins_de_3" | "masque";

/** 1 et 2 → « moins de 3 » ; 0 reste 0 (vrai zéro) ; le reste passe tel quel. */
export function proteger(n: number): Compte {
  return n > 0 && n < SEUIL_PETITS_NOMBRES ? "moins_de_3" : n;
}

/**
 * Protège un TOTAL et ses CASES ensemble (suppression complémentaire).
 * Protéger chaque nombre isolément laisse déduire une case masquée par soustraction : total 13,
 * « Contact : 12 » visible → l'autre case vaut 1. Dès qu'une case est masquée (1 ou 2), on masque
 * aussi la plus petite case restante non nulle : la somme masquée vaut alors au moins 4 et ne
 * s'obtient plus que par une infinité de partages (au moins deux possibles). Sans case restante à
 * masquer, le total l'est aussi : il révélerait le contenu des cases (2 + 2 = 4).
 * Un vrai zéro reste 0.
 */
export function protegerGroupe(
  total: number,
  cases: ReadonlyArray<number>,
): { readonly total: Compte; readonly cases: ReadonlyArray<Compte> } {
  const sortie: Compte[] = cases.map(proteger);
  if (sortie.some((c) => c === "moins_de_3")) {
    let petit = -1;
    cases.forEach((n, i) => {
      if (sortie[i] === n && n > 0 && (petit === -1 || n < (cases[petit] ?? Infinity))) petit = i;
    });
    if (petit >= 0) {
      sortie[petit] = "masque";
      return { total: proteger(total), cases: sortie };
    }
    return { total: "masque", cases: sortie };
  }
  return { total: proteger(total), cases: sortie };
}

/** Total de personnes : au moins 3 pour s'afficher, sinon « moins de 3 » ; 0 reste 0. */
export const protegerTotal = proteger;

export const LIBELLE_AUTRES = "Autres";

/**
 * Règle unique des répartitions de PERSONNES (décision du pilote, 08/12).
 * Les cases de 1 ou 2, celles à regrouper de force (pages privées) et celles au-delà de `max`
 * vont dans UNE ligne « Autres ». Cette ligne doit valoir 0 (absente) ou au moins 3 ; sinon la
 * répartition ENTIÈRE est remplacée par `trop_peu`. Toute case affichée vaut donc au moins 3 :
 * aucune différence ni somme de cases affichées (ni avec le total, ni d'une répartition à
 * l'autre) ne peut rendre 1 ou 2. Un vrai zéro n'est pas listé.
 *
 * CORRIGÉ : `fermee` (canaux, types de demande) : le lecteur connaît la liste complète des
 * libellés, il déduirait les libellés cachés d'une ligne « Autres » (ex. « Autres : 4 » à côté de
 * trois types affichés sur cinq = 2 + 2). Une seule case de 1 ou 2 remplace alors TOUTE la
 * répartition, sans ligne « Autres ». Le libellé « Autres » ne dit plus « petites cases » et le
 * nombre de catégories regroupées n'est jamais montré.
 */
export function repartirProtege(
  entrees: ReadonlyArray<{
    readonly libelle: string;
    readonly nombre: number;
    readonly estPage?: boolean;
    readonly regrouper?: boolean;
  }>,
  max: number = Infinity,
  fermee = false,
): Repartition {
  const fusion = new Map<string, { nombre: number; estPage: boolean; regrouper: boolean }>();
  for (const e of entrees) {
    const f = fusion.get(e.libelle) ?? { nombre: 0, estPage: e.estPage === true, regrouper: false };
    f.nombre += e.nombre;
    f.regrouper ||= e.regrouper === true;
    fusion.set(e.libelle, f);
  }
  if (fermee) {
    for (const f of fusion.values())
      if (f.nombre > 0 && f.nombre < SEUIL_PETITS_NOMBRES) return { statut: "trop_peu" };
  }
  let autres = 0;
  const grandes: LigneRepartition[] = [];
  for (const [libelle, f] of fusion) {
    if (f.nombre <= 0) continue;
    if (f.regrouper || f.nombre < SEUIL_PETITS_NOMBRES) autres += f.nombre;
    else grandes.push({ libelle, nombre: f.nombre, estPage: f.estPage });
  }
  grandes.sort((a, b) => b.nombre - a.nombre);
  const gardees = grandes.slice(0, max);
  for (const coupee of grandes.slice(max)) autres += coupee.nombre;
  if (autres > 0 && autres < SEUIL_PETITS_NOMBRES) return { statut: "trop_peu" };
  if (autres > 0) gardees.push({ libelle: LIBELLE_AUTRES, nombre: autres, estPage: false });
  return { statut: "ok", lignes: gardees };
}

const CANAUX = [
  { cle: "google", libelle: "Google" },
  { cle: "bing", libelle: "Bing" },
  { cle: "ia", libelle: "Assistants IA" },
  { cle: "direct", libelle: "Accès direct" },
  { cle: "autres", libelle: "Autres sources" },
] as const;
type CleCanal = (typeof CANAUX)[number]["cle"];

export interface LigneCanal {
  readonly libelle: string;
  readonly visites: Compte;
}
export interface LignePage {
  readonly page: string;
  readonly total: Compte;
  readonly google: Compte;
  readonly bing: Compte;
  readonly ia: Compte;
  readonly direct: Compte;
  readonly autres: Compte;
  /** `null` : requête des passages indisponible (jamais 0). */
  readonly versAppel: Compte | null;
}
export interface LigneSansPassage {
  readonly page: string;
  readonly visites: Compte;
}

export type ArriveesEcran =
  | {
      readonly statut: "ok";
      readonly calculeLe: string | null;
      readonly ancien: boolean;
      readonly tronque: boolean;
      readonly totalVisites: Compte;
      readonly canaux: ReadonlyArray<LigneCanal>;
      readonly top: ReadonlyArray<LignePage>;
      /** `null` : passages vers /appel illisibles, liste non établie. */
      readonly sansPassage: ReadonlyArray<LigneSansPassage> | null;
    }
  | { readonly statut: "indisponible" };

/**
 * Répartition de PERSONNES (rendez-vous, demandes) : soit toutes ses cases valent au moins 3,
 * soit elle est remplacée en bloc par « trop peu pour détailler ».
 */
export interface LigneRepartition {
  readonly libelle: string;
  readonly nombre: number;
  /** Vrai pour un chemin de page (rendu en code), faux pour « Non attribué » et « Autres ». */
  readonly estPage: boolean;
}
export type Repartition =
  | { readonly statut: "ok"; readonly lignes: ReadonlyArray<LigneRepartition> }
  | { readonly statut: "trop_peu" };

export type RendezVousEcran =
  | { readonly statut: "eteint" }
  | { readonly statut: "indisponible" }
  | {
      readonly statut: "ok";
      readonly total: Compte;
      readonly parCanal: Repartition;
      readonly parPage: Repartition;
    };

export type ContactsEcran =
  | { readonly statut: "indisponible" }
  | {
      readonly statut: "ok";
      readonly total: Compte;
      readonly parType: Repartition;
    };

export type CompteValeur = number | "masque" | "indisponible";

export interface LigneValeur {
  readonly page: string;
  readonly tenus: CompteValeur;
  readonly devis: CompteValeur;
  readonly signees: CompteValeur;
}

export type ValeurEcran =
  | { readonly statut: "eteint" }
  /** Le suivi des arrivées est éteint : on ne peut rien affirmer sur les pages. */
  | { readonly statut: "suivi_eteint" }
  | { readonly statut: "indisponible" }
  | {
      readonly statut: "ok";
      /** Lundi 00:00 (Paris) : les comptes sont arrêtés là pour toute la semaine. */
      readonly arreteLe: string;
      /** Début du relevé quand il a moins de 90 jours ; sinon `null`. */
      readonly depuisLe: string | null;
      readonly lignes: ReadonlyArray<LigneValeur>;
    };

/**
 * Masque une ligne emboîtée (tenus ≥ devis ≥ signées) : toute case de 1 ou 2, et toute case à 1 ou
 * 2 d'écart d'une case affichée à sa gauche ou d'une valeur `dejaVisibles` (bloc voisin de 28
 * jours, personnes arrivées). Une case déjà masquée ou indisponible le reste.
 */
export function protegerEntonnoir(
  valeurs: ReadonlyArray<number | CompteValeur | null>,
  dejaVisibles: ReadonlyArray<number> = [],
): ReadonlyArray<CompteValeur> {
  const affichees: number[] = [...dejaVisibles];
  return valeurs.map((v) => {
    if (v === null) return "indisponible";
    if (typeof v !== "number") return v;
    const petit = (n: number): boolean => n > 0 && n < SEUIL_PETITS_NOMBRES;
    if (petit(v) || affichees.some((a) => petit(Math.abs(a - v)))) return "masque";
    affichees.push(v);
    return v;
  });
}

export interface ProspectsEcran {
  readonly valeur: ValeurEcran;
  readonly arrivees: ArriveesEcran;
  readonly rendezVous: RendezVousEcran;
  readonly contacts: ContactsEcran;
}

const LIBELLE_CANAL_RDV: Readonly<Record<string, string>> = {
  google: "Google",
  bing: "Bing",
  ia: "Assistants IA",
  direct: "Accès direct",
  autre: "Autres sources",
  non_attribue: "Non attribué",
};
const LIBELLE_TYPE: Readonly<Record<string, string>> = {
  contact: "Contact",
  audit: "Audit",
  implementation: "Implémentation",
  intervention: "Intervention",
  quote_request: "Demande de devis",
};

async function lireArrivees(db: LecteurProspects, maintenant: Date): Promise<ArriveesEcran> {
  const { pages, calculeLe } = await lireInstantanePagesArrivee(db);
  if (pages.statut !== "ok") return { statut: "indisponible" };
  // Défense en profondeur : une page privée ou porteuse d'un jeton n'est jamais nommée.
  const publiques = pages.pages.filter((p) => cheminArriveeEstPublic(p.page));
  const somme = (cle: CleCanal): number => pages.pages.reduce((s, p) => s + p[cle], 0);
  const total = pages.pages.reduce((s, p) => s + p.total, 0);
  const globaux = protegerGroupe(
    total,
    CANAUX.map((c) => somme(c.cle)),
  );
  const passageLisible = publiques.every((p) => p.versAppel !== null);
  const ancien =
    calculeLe === null ||
    maintenant.getTime() - new Date(calculeLe).getTime() > INSTANTANE_ANCIEN_JOURS * 86_400_000;
  return {
    statut: "ok",
    calculeLe,
    ancien,
    tronque: pages.tronque === true,
    totalVisites: globaux.total,
    canaux: CANAUX.map((c, i) => ({ libelle: c.libelle, visites: globaux.cases[i] ?? "masque" })),
    top: [...publiques]
      .sort((a, b) => b.total - a.total)
      .slice(0, PAGES_AFFICHEES)
      .map((p) => {
        const g = protegerGroupe(p.total, [p.google, p.bing, p.ia, p.direct, p.autres]);
        return {
          page: p.page,
          total: g.total,
          google: g.cases[0] ?? "masque",
          bing: g.cases[1] ?? "masque",
          ia: g.cases[2] ?? "masque",
          direct: g.cases[3] ?? "masque",
          autres: g.cases[4] ?? "masque",
          versAppel: p.versAppel === null ? null : proteger(p.versAppel),
        };
      }),
    sansPassage: passageLisible
      ? publiques
          .filter((p) => p.versAppel === 0 && p.total >= SEUIL_PETITS_NOMBRES)
          .sort((a, b) => b.total - a.total)
          .slice(0, PAGES_AFFICHEES)
          .map((p) => ({ page: p.page, visites: proteger(p.total) }))
      : null,
  };
}

async function lireRendezVous(
  db: LecteurProspects,
  depuis: Date,
  env: Readonly<Record<string, string | undefined>>,
): Promise<RendezVousEcran> {
  // Suivi éteint : rien n'a été écrit, on n'interroge pas la table (état vide clair, pas d'erreur).
  if (!arriveeActive(env)) return { statut: "eteint" };
  try {
    const r = await lireRendezVousParArrivee(db, depuis);
    // CORRIGÉ : une seule règle pour des personnes. Chaque répartition (canaux, pages) est
    // calculée sur la partition COMPLÈTE : petites cases et pages privées dans « Autres », et si
    // « Autres » vaut 1 ou 2 la répartition entière est remplacée. Le total ne s'affiche que
    // s'il vaut au moins 3. Aucune case < 3 n'existe nulle part : plus de déduction par
    // différence, ni entre les canaux et les pages, ni avec le total.
    return {
      statut: "ok",
      total: protegerTotal(r.total),
      parCanal: repartirProtege(
        r.parCanal.map((c) => ({
          libelle: LIBELLE_CANAL_RDV[c.canal] ?? "Autres sources",
          nombre: c.nombre,
        })),
        Infinity,
        true,
      ),
      parPage: repartirProtege(
        r.parPage.map((p) => ({
          libelle: p.page === "non_attribue" ? "Non attribué" : p.page,
          nombre: p.nombre,
          estPage: p.page !== "non_attribue",
          regrouper: p.page !== "non_attribue" && !cheminArriveeEstPublic(p.page),
        })),
        PAGES_AFFICHEES,
      ),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

async function lireContacts(db: LecteurProspects, depuis: Date): Promise<ContactsEcran> {
  try {
    const r = await lireDemandesParType(db, depuis);
    // CORRIGÉ : même règle unique que les rendez-vous (ce sont aussi des personnes).
    return {
      statut: "ok",
      total: protegerTotal(r.total),
      parType: repartirProtege(
        r.parType.map((t) => ({
          libelle: LIBELLE_TYPE[t.type] ?? "Autre demande",
          nombre: t.nombre,
        })),
        Infinity,
        true,
      ),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

/** Clé des comptes arrêtés de la semaine : déjà masqués, aucune donnée sur une personne. */
export const CLE_VALEUR_SEMAINE = "seo.prospects.valeur.semaine";

interface ValeurSemaine {
  readonly v: 1;
  readonly semaine: string;
  readonly depuisLe: string | null;
  readonly lignes: ReadonlyArray<LigneValeur>;
}

async function calculerValeurSemaine(
  db: LecteurEntonnoir,
  semaine: string,
  coupure: Date,
  env: Readonly<Record<string, string | undefined>>,
): Promise<ValeurSemaine> {
  const depuis = new Date(coupure.getTime() - FENETRE_VALEUR_JOURS * 86_400_000);
  const [pages, premier] = await Promise.all([
    lireEntonnoirParPage(db, depuis, coupure, env),
    premierRendezVousLe(db),
  ]);
  return {
    v: 1,
    semaine,
    depuisLe: premier && premier > depuis ? premier.toISOString() : null,
    // Aucune ligne de total ni « Autres » : rien ne permet de retrouver une page écartée (moins de
    // 3 personnes, page privée) par soustraction.
    lignes: pages
      .filter((p) => p.personnes >= SEUIL_PETITS_NOMBRES && cheminArriveeEstPublic(p.page))
      .sort((a, b) => b.personnes - a.personnes || a.page.localeCompare(b.page))
      .slice(0, PAGES_AFFICHEES)
      // Ordre alphabétique : l'ordre ne dit rien des cases.
      .sort((a, b) => a.page.localeCompare(b.page))
      .map((p) => {
        const [tenus, devis, signees] = protegerEntonnoir(
          [p.tenus, p.devis, p.signees],
          [p.personnes],
        );
        return {
          page: p.page,
          tenus: tenus ?? "masque",
          devis: devis ?? "masque",
          signees: signees ?? "masque",
        };
      }),
  };
}

/** Rendez-vous de 28 jours DÉJÀ affichés pour cette page (chaque ligne, et leur somme). */
function visiblesDe(page: string, rendezVous: RendezVousEcran): number[] {
  if (rendezVous.statut !== "ok" || rendezVous.parPage.statut !== "ok") return [];
  const nombres = rendezVous.parPage.lignes
    .filter((l) => l.estPage && pageSansBarreFinale(l.libelle) === page)
    .map((l) => l.nombre);
  return nombres.length > 1 ? [...nombres, nombres.reduce((s, n) => s + n, 0)] : nombres;
}

/**
 * Comptes FIGÉS par semaine : calculés au premier affichage de la semaine, arrêtés au lundi, puis
 * relus tels quels. Le mouvement d'une personne en cours de semaine ne se voit pas. Le masquage
 * contre le bloc voisin de 28 jours, qui lui bouge chaque jour, est refait à chaque lecture.
 */
async function lireValeur(
  db: LecteurEntonnoir,
  maintenant: Date,
  env: Readonly<Record<string, string | undefined>>,
  rendezVous: Promise<RendezVousEcran>,
): Promise<ValeurEcran> {
  if (!valeurActive(env)) return { statut: "eteint" };
  if (!arriveeActive(env)) return { statut: "suivi_eteint" };
  try {
    const { debutSemaine, semaineIso } = periodesDepenses(maintenant);
    const gardee = await db.contentGenConfig.findUnique({
      where: { key: CLE_VALEUR_SEMAINE },
      select: { value: true },
    });
    let valeur = gardee?.value as unknown as ValeurSemaine | undefined;
    if (valeur?.v !== 1 || valeur.semaine !== semaineIso) {
      valeur = await calculerValeurSemaine(db, semaineIso, debutSemaine, env);
      const value = JSON.parse(JSON.stringify(valeur));
      await db.contentGenConfig.upsert({
        where: { key: CLE_VALEUR_SEMAINE },
        create: { key: CLE_VALEUR_SEMAINE, value },
        update: { value },
      });
    }
    const vus = await rendezVous;
    return {
      statut: "ok",
      arreteLe: debutSemaine.toISOString(),
      depuisLe: valeur.depuisLe,
      lignes: valeur.lignes
        .filter((l) => cheminArriveeEstPublic(l.page))
        .map((l) => {
          const [tenus, devis, signees] = protegerEntonnoir(
            [l.tenus, l.devis, l.signees],
            visiblesDe(l.page, vus),
          );
          return {
            page: l.page,
            tenus: tenus ?? "masque",
            devis: devis ?? "masque",
            signees: signees ?? "masque",
          };
        }),
    };
  } catch {
    return { statut: "indisponible" };
  }
}

export async function lireProspects(deps: {
  readonly prisma: LecteurProspects & LecteurEntonnoir;
  readonly maintenant?: Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}): Promise<ProspectsEcran> {
  const maintenant = deps.maintenant ?? new Date();
  const depuis = new Date(maintenant.getTime() - FENETRE_JOURS * 86_400_000);
  const env = deps.env ?? process.env;
  const lectureRendezVous = lireRendezVous(deps.prisma, depuis, env);
  const [valeur, arrivees, rendezVous, contacts] = await Promise.all([
    lireValeur(deps.prisma, maintenant, env, lectureRendezVous),
    lireArrivees(deps.prisma, maintenant).catch((): ArriveesEcran => ({ statut: "indisponible" })),
    lectureRendezVous,
    lireContacts(deps.prisma, depuis),
  ]);
  return { valeur, arrivees, rendezVous, contacts };
}
