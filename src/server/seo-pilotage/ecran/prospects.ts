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
import { arriveeActive, cheminArriveeEstPublic } from "../adaptateur/axion-lib-arrivee";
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
  /** La ligne de relevé n'a jamais été écrite ; toute autre absence de chiffres est une panne. */
  | { readonly statut: "pas_de_releve" }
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
      /** Posé quand le bloc est figé à la semaine (valeur par page allumée). */
      readonly arreteLe?: string;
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
  /** Aucun rendez-vous relié avant le début de la semaine : on ne peut encore rien dire. */
  | { readonly statut: "releve_trop_recent" }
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
  if (pages.statut !== "ok") {
    return { statut: pages.raison === "instantane_absent" ? "pas_de_releve" : "indisponible" };
  }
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
  finExclue?: Date,
): Promise<RendezVousEcran> {
  // Suivi éteint : rien n'a été écrit, on n'interroge pas la table (état vide clair, pas d'erreur).
  if (!arriveeActive(env)) return { statut: "eteint" };
  try {
    const r = await lireRendezVousParArrivee(db, depuis, finExclue);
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
  readonly v: 2;
  readonly semaine: string;
  readonly depuisLe: string | null;
  /** Bloc des 28 jours arrêtés au lundi, déjà protégé. */
  readonly rendezVous: RendezVousEcran;
  /** `null` : pas encore calculées (panne) ; recalculées à la lecture suivante. */
  readonly lignes: ReadonlyArray<LigneValeur> | null;
}

const JOUR_PARIS = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

/** Rendez-vous de 28 jours DÉJÀ affichés pour cette page (chaque ligne, et leur somme). */
function visiblesDe(page: string, rendezVous: RendezVousEcran): number[] {
  if (rendezVous.statut !== "ok" || rendezVous.parPage.statut !== "ok") return [];
  const nombres = rendezVous.parPage.lignes
    .filter((l) => l.estPage && pageSansBarreFinale(l.libelle) === page)
    .map((l) => l.nombre);
  return nombres.length > 1 ? [...nombres, nombres.reduce((s, n) => s + n, 0)] : nombres;
}

function ligneProtegee(
  page: string,
  valeurs: ReadonlyArray<number | CompteValeur | null>,
  visibles: ReadonlyArray<number>,
): LigneValeur {
  const [tenus, devis, signees] = protegerEntonnoir(valeurs, visibles);
  return {
    page,
    tenus: tenus ?? "masque",
    devis: devis ?? "masque",
    signees: signees ?? "masque",
  };
}

async function calculerLignes(
  db: LecteurEntonnoir,
  coupure: Date,
  env: Readonly<Record<string, string | undefined>>,
  rendezVous: RendezVousEcran,
): Promise<LigneValeur[]> {
  const depuis = new Date(coupure.getTime() - FENETRE_VALEUR_JOURS * 86_400_000);
  const pages = await lireEntonnoirParPage(db, depuis, coupure, env);
  // Aucune ligne de total ni « Autres » : rien ne permet de retrouver une page écartée (moins de
  // 3 personnes, page privée) par soustraction.
  return (
    pages
      .filter((p) => p.personnes >= SEUIL_PETITS_NOMBRES && cheminArriveeEstPublic(p.page))
      .sort((a, b) => b.personnes - a.personnes || a.page.localeCompare(b.page))
      .slice(0, PAGES_AFFICHEES)
      // Ordre alphabétique : l'ordre ne dit rien des cases.
      .sort((a, b) => a.page.localeCompare(b.page))
      .map((p) =>
        ligneProtegee(
          p.page,
          [p.tenus, p.devis, p.signees],
          [p.personnes, ...visiblesDe(p.page, rendezVous)],
        ),
      )
  );
}

const incomplete = (l: LigneValeur): boolean =>
  [l.tenus, l.devis, l.signees].includes("indisponible");

/**
 * Complète les lignes « indisponible » avec un nouveau calcul. Ce qui a déjà été montré ne bouge
 * pas : une case masquée le reste, un chiffre qui aurait changé est masqué.
 */
function completer(
  gardees: ReadonlyArray<LigneValeur>,
  recalcul: ReadonlyArray<LigneValeur>,
  rendezVous: RendezVousEcran,
): LigneValeur[] {
  const caseDe = (ancienne: CompteValeur, neuve: CompteValeur): CompteValeur => {
    if (ancienne === "indisponible") return neuve;
    return ancienne === neuve ? ancienne : "masque";
  };
  return gardees.map((l) => {
    const n = incomplete(l) ? recalcul.find((x) => x.page === l.page) : undefined;
    if (!n) return l;
    return ligneProtegee(
      l.page,
      [caseDe(l.tenus, n.tenus), caseDe(l.devis, n.devis), caseDe(l.signees, n.signees)],
      visiblesDe(l.page, rendezVous),
    );
  });
}

async function lireSemaine(
  db: LecteurEntonnoir,
): Promise<{ readonly brute: unknown; readonly valeur: ValeurSemaine | null } | null> {
  const ligne = await db.contentGenConfig.findUnique({
    where: { key: CLE_VALEUR_SEMAINE },
    select: { value: true },
  });
  if (!ligne) return null;
  const v = ligne.value as unknown as ValeurSemaine | null;
  return { brute: ligne.value, valeur: v?.v === 2 ? v : null };
}

/**
 * Écrit sans écraser : création, ou remplacement de la valeur LUE. Si quelqu'un d'autre a écrit
 * entre-temps, c'est le sien qu'on rend : une semaine n'a qu'une version affichée.
 */
async function garderSemaine(
  db: LecteurEntonnoir,
  lue: { readonly brute: unknown } | null,
  neuve: ValeurSemaine,
): Promise<ValeurSemaine> {
  const value = JSON.parse(JSON.stringify(neuve));
  if (lue) {
    const { count } = await db.contentGenConfig.updateMany({
      where: { key: CLE_VALEUR_SEMAINE, value: { equals: lue.brute as never } },
      data: { value },
    });
    if (count > 0) return neuve;
  } else {
    try {
      await db.contentGenConfig.create({ data: { key: CLE_VALEUR_SEMAINE, value } });
      return neuve;
    } catch {
      // Clé prise entre la lecture et l'écriture : on relit ci-dessous.
    }
  }
  const autre = (await lireSemaine(db))?.valeur;
  if (autre?.semaine !== neuve.semaine) throw new Error("valeur de la semaine : écriture perdue");
  return autre;
}

/**
 * Comptes FIGÉS par semaine : calculés au premier affichage de la semaine, arrêtés au lundi, puis
 * relus tels quels, AVEC le bloc des 28 jours (s'il bougeait chaque jour, une case masquée
 * pourrait se déduire d'un jour à l'autre). Seules les lignes « indisponible » sont recalculées.
 */
async function lireValeur(
  db: LecteurProspects & LecteurEntonnoir,
  maintenant: Date,
  env: Readonly<Record<string, string | undefined>>,
): Promise<{ readonly valeur: ValeurEcran; readonly rendezVous: RendezVousEcran }> {
  const { debutSemaine, semaineIso } = periodesDepenses(maintenant);
  const depuis28 = new Date(debutSemaine.getTime() - FENETRE_JOURS * 86_400_000);
  let rendezVous: RendezVousEcran = { statut: "indisponible" };
  try {
    const premier = await premierRendezVousLe(db);
    if (!premier || premier >= debutSemaine) {
      // Rien d'arrêté à montrer : le bloc des 28 jours garde sa lecture du jour.
      const direct = new Date(maintenant.getTime() - FENETRE_JOURS * 86_400_000);
      return {
        valeur: { statut: "releve_trop_recent" },
        rendezVous: await lireRendezVous(db, direct, env),
      };
    }
    const lue = await lireSemaine(db);
    let gardee = lue?.valeur?.semaine === semaineIso ? lue.valeur : null;
    if (gardee) rendezVous = gardee.rendezVous;
    else {
      const bloc = await lireRendezVous(db, depuis28, env, debutSemaine);
      if (bloc.statut !== "ok") throw new Error("bloc des 28 jours illisible");
      rendezVous = { ...bloc, arreteLe: debutSemaine.toISOString() };
    }
    const debut90 = new Date(debutSemaine.getTime() - FENETRE_VALEUR_JOURS * 86_400_000);
    const base: ValeurSemaine = gardee ?? {
      v: 2,
      semaine: semaineIso,
      // Le jour seul : l'instant du premier rendez-vous est celui d'une personne.
      depuisLe: premier > debut90 ? JOUR_PARIS.format(premier) : null,
      rendezVous,
      lignes: null,
    };
    if (!gardee || !gardee.lignes || gardee.lignes.some(incomplete)) {
      let lignes = base.lignes;
      try {
        const recalcul = await calculerLignes(db, debutSemaine, env, rendezVous);
        lignes = lignes ? completer(lignes, recalcul, rendezVous) : recalcul;
      } catch {
        // Panne : on garde ce qui est figé ; le bloc des 28 jours l'est quand même.
      }
      const neuve = { ...base, lignes };
      if (!gardee || JSON.stringify(lignes) !== JSON.stringify(gardee.lignes)) {
        gardee = await garderSemaine(db, lue, neuve);
        rendezVous = gardee.rendezVous;
      }
    }
    if (!gardee?.lignes) return { valeur: { statut: "indisponible" }, rendezVous };
    return {
      valeur: {
        statut: "ok",
        arreteLe: debutSemaine.toISOString(),
        depuisLe: gardee.depuisLe,
        lignes: gardee.lignes.filter((l) => cheminArriveeEstPublic(l.page)),
      },
      rendezVous,
    };
  } catch {
    // Jamais le bloc du jour ici : il se comparerait aux comptes figés déjà montrés.
    return { valeur: { statut: "indisponible" }, rendezVous };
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
  // Valeur par page allumée : le bloc des rendez-vous est figé avec elle, à la semaine.
  const lecture: Promise<{ valeur: ValeurEcran; rendezVous: RendezVousEcran }> =
    valeurActive(env) && arriveeActive(env)
      ? lireValeur(deps.prisma, maintenant, env)
      : lireRendezVous(deps.prisma, depuis, env).then((rendezVous) => ({
          valeur: { statut: valeurActive(env) ? "suivi_eteint" : "eteint" },
          rendezVous,
        }));
  const [{ valeur, rendezVous }, arrivees, contacts] = await Promise.all([
    lecture,
    lireArrivees(deps.prisma, maintenant).catch((): ArriveesEcran => ({ statut: "indisponible" })),
    lireContacts(deps.prisma, depuis),
  ]);
  return { valeur, arrivees, rendezVous, contacts };
}
