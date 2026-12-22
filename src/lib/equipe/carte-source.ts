/**
 * SOURCE UNIQUE de la carte de France des collaborateurs (G7).
 *
 * Le hub `/fr/equipe`, les hubs par type, la section « Partout en France » d'une fiche et les cartes de
 * département ou de région lisent TOUS ici : même chaîne (`listPublishedMembers` + `listMapPoints` →
 * `construireHubEquipe`, puis `preparerCarte` côté composant : `lib/` n'importe pas `components/`), une seule lecture mise en cache sous l'étiquette
 * `carte-collaborateurs`. `revaliderFicheEquipe` expire cette étiquette à chaque publication et chaque
 * retrait : toutes les cartes se mettent à jour d'un coup.
 *
 * Localisation : le DÉPARTEMENT (et la ville seulement si la personne l'affiche) ; jamais la rue. Une ville
 * masquée est absente de la fiche (`villePublique`), donc le point tombe au centre du département.
 *
 * Le cache porte la France entière ; les variantes (région, département) sont filtrées ensuite : une seule
 * entrée à invalider, et aucune variante ne peut contredire une autre.
 */
import { unstable_cache } from "next/cache";

import { listMapPoints, listPublishedMembers, lireNouveauxArrivants } from "./collaborateurs";
import {
  generiquesIndexables,
  listFichesProvisoires,
  listPointsProvisoires,
} from "./provisoire-lecture";
import {
  generiquesDuDepartement,
  pointProvisoireEncoreValide,
  provisoiresDuDepartement,
  type ProvisoireDuDepartement,
} from "./provisoires-departement";
import { filtrerFichesCarte, type FiltreCarte } from "./carte-filtre";
import { construireHubEquipe, fichesCarteDepuisPoints, membresIndexablesEquipe } from "./hub";
import type { FichePublique } from "./types";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { ETIQUETTE_CARTE_COLLABORATEURS } from "./carte-etiquette";
// [refonte/carte-siege] AJOUT MINIMAL dans ce fichier (une autre session y travaille) : lecture des types de
// collaborateur pour les rôles ouverts de la carte. Ne touche ni le cache ni les signatures exportées.
import { lireTypesCollaborateur } from "./types-collaborateur";
import { rolesOuverts } from "./role-ouvert";

export { ETIQUETTE_CARTE_COLLABORATEURS };
/** Filet de sécurité : l'étiquette est expirée à chaque publication ; ceci n'est que le plafond. */
export const REVALIDATE_CARTE_S = 3600;

/**
 * Durée de vie d'une page rendue SANS base (image construite sur GitHub Actions, base `stub.invalid`) : une seconde.
 * Sans cela, la page construite sans personne restait en ligne une heure après CHAQUE mise en ligne (la carte de
 * l'accueil, de `/fr/equipe` et de `/fr/journee-ia` était vide, alors qu'une fiche rendue à la demande était juste).
 */
export const REVALIDATE_SANS_BASE_S = 1;
/** Base en panne ou lecture partielle au moment du rendu : la page est refaite au bout d'une minute. */
export const REVALIDATE_APRES_ECHEC_S = 60;

/** `ok` : la base a répondu (zéro fiche est une réponse) ; `base-absente` : construction sans base ; `echec` : panne. */
export type EtatLectureCarte = "ok" | "base-absente" | "echec";

export interface LectureCarte {
  etat: EtatLectureCarte;
  fiches: FichePublique[];
}

/** Même test que `collaborateurs.ts` et `cities.ts` (contrat de construction, AGENTS.md). */
const baseAbsente = (): boolean => process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;

/**
 * Une lecture sans base ou en échec n'est JAMAIS une réponse : rien n'est rangé dans le cache de données, et la
 * page qui l'a rendue est refaite très vite. `unstable_cache` abaisse la durée de la page en cours de rendu à sa
 * propre durée : c'est le seul effet recherché ici (la valeur rangée ne sert à rien).
 */
async function signalerLectureIncomplete(etat: Exclude<EtatLectureCarte, "ok">): Promise<void> {
  try {
    await unstable_cache(async () => etat, ["carte-lecture-incomplete", etat], {
      revalidate: etat === "base-absente" ? REVALIDATE_SANS_BASE_S : REVALIDATE_APRES_ECHEC_S,
    })();
  } catch {
    // Hors rendu (test, script) : rien à abaisser.
  }
}

/** Lecture où une partie a manqué (pages provisoires illisibles) : rendue telle quelle, jamais mise en cache. */
class LecturePartielle extends Error {
  constructor(readonly donnees: CarteEnCache) {
    super("lecture partielle de la carte");
  }
}

export interface CarteCollaborateurs {
  /** Fiches placées sur la carte (même jeu que le JSON-LD et la liste texte). */
  fiches: FichePublique[];
}

/** Pose `nouvelArrivant: true` sur les fiches contresignées depuis moins de 60 jours ; les autres sont inchangées. */
async function avecNouveauxArrivants(fiches: FichePublique[]): Promise<FichePublique[]> {
  // Interrupteur `equipe.nouvel_arrivant` éteint (ou illisible) : aucune mention, aucune lecture.
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.nouvelArrivant).catch(() => false)))
    return fiches;
  // Une lecture en échec ne fait jamais tomber la carte : sans la mention, la carte reste juste.
  const recents = await lireNouveauxArrivants(fiches.map((f) => f.slug)).catch(
    () => new Set<string>(),
  );
  if (recents.size === 0) return fiches;
  return fiches.map((f) => (recents.has(f.slug) ? { ...f, nouvelArrivant: true } : f));
}

/** Points des pages provisoires ; `[]` si les interrupteurs sont éteints OU si la lecture échoue. */
async function lirePointsProvisoiresSansEchec(): Promise<{
  points: Awaited<ReturnType<typeof listPointsProvisoires>>;
  echec: boolean;
}> {
  try {
    return { points: await listPointsProvisoires(), echec: false };
  } catch {
    return { points: [], echec: true };
  }
}

/** Cache de la carte : les fiches, et la fin des 90 jours de chaque page provisoire (relue à la lecture). */
interface CarteEnCache {
  fiches: FichePublique[];
  echeances: Record<string, string>;
  /** Une lecture a manqué : le résultat s'affiche, mais n'entre pas dans le cache. Jamais rangé. */
  partielle?: boolean;
}

async function lireToutesLesFiches(): Promise<CarteEnCache> {
  const [membres, points, lectureProvisoires] = await Promise.all([
    listPublishedMembers(),
    listMapPoints(),
    // Pages provisoires visibles (interrupteurs `equipe.page_provisoire` ET `equipe.provisoire_sur_carte` ; sinon `[]`).
    // Points seulement : jamais dans les listes du hub, ni dans le plan du site (`membresIndexablesEquipe`).
    // Une lecture en échec ne fait jamais disparaître les fiches publiées.
    lirePointsProvisoiresSansEchec(),
  ]);
  const provisoires = lectureProvisoires.points;
  const dejaPresents = new Set(points.map((p) => p.slug));
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  // Types créés en console : leur couleur, leur forme et leur légende (jamais d'exception, repli = aucun rôle ouvert).
  const roles = rolesOuverts(await lireTypesCollaborateur().catch(() => []));
  const fiches = construireHubEquipe(
    membres,
    [...points, ...provisoires.filter((p) => !dejaPresents.has(p.slug))],
    logoPhoto,
    roles,
  ).fichesCarte;
  const echeances: Record<string, string> = {};
  for (const p of provisoires) {
    if (p.provisoireJusquau && !dejaPresents.has(p.slug)) echeances[p.slug] = p.provisoireJusquau;
  }
  // La forme des données change : chaque fiche de page provisoire porte `provisoire: true` (clé de cache v3).
  // Marquées d'après la liste des provisoires elle-même, avec ou sans date de fin.
  const slugsProvisoires = new Set(
    provisoires.filter((p) => !dejaPresents.has(p.slug)).map((p) => p.slug),
  );
  const marquees = fiches.map((f) =>
    slugsProvisoires.has(f.slug) ? { ...f, provisoire: true } : f,
  );
  return {
    fiches: await avecNouveauxArrivants(marquees),
    echeances,
    ...(lectureProvisoires.echec ? { partielle: true } : {}),
  };
}

/** Retire d'une carte en cache les pages provisoires dont les 90 jours sont passés depuis son remplissage. */
function sansProvisoiresEchues(
  { fiches, echeances }: CarteEnCache,
  maintenant: Date,
): FichePublique[] {
  return fiches.filter((f) =>
    pointProvisoireEncoreValide({ provisoireJusquau: echeances[f.slug] }, maintenant),
  );
}

/**
 * Lecture en cache, avec son état. Trois règles :
 * - sans base (construction) : aucune lecture, rien en cache, page refaite au premier passage en ligne ;
 * - base en panne ou lecture partielle : rien en cache non plus, page refaite une minute plus tard ;
 * - base lue, zéro fiche : c'est une réponse, elle entre dans le cache comme les autres.
 */
async function lireAvecEtat(
  cle: string[],
  brute: () => Promise<CarteEnCache>,
): Promise<LectureCarte> {
  if (baseAbsente()) {
    await signalerLectureIncomplete("base-absente");
    return { etat: "base-absente", fiches: [] };
  }
  try {
    const lecture = unstable_cache(
      async () => {
        const donnees = await brute();
        if (donnees.partielle) throw new LecturePartielle(donnees);
        return JSON.stringify(donnees);
      },
      cle,
      { tags: [ETIQUETTE_CARTE_COLLABORATEURS], revalidate: REVALIDATE_CARTE_S },
    );
    // La fin des 90 jours est relue à chaque lecture ; `provisoireJusquau` ne sort jamais d'ici.
    return {
      etat: "ok",
      fiches: sansProvisoiresEchues(JSON.parse(await lecture()) as CarteEnCache, new Date()),
    };
  } catch (e) {
    if (e instanceof LecturePartielle) {
      await signalerLectureIncomplete("echec");
      return { etat: "echec", fiches: sansProvisoiresEchues(e.donnees, new Date()) };
    }
    // Hors contexte de cache (test, script) ou base indisponible : lecture directe, sinon carte vide.
    try {
      const donnees = await brute();
      if (donnees.partielle) await signalerLectureIncomplete("echec");
      return { etat: donnees.partielle ? "echec" : "ok", fiches: donnees.fiches };
    } catch {
      await signalerLectureIncomplete("echec");
      return { etat: "echec", fiches: [] };
    }
  }
}

async function lireFichesEnCache(): Promise<FichePublique[]> {
  return (await lireAvecEtat(["carte-collaborateurs", "v3"], lireToutesLesFiches)).fiches;
}

export async function lireCarteCollaborateurs(
  filtre: FiltreCarte = {},
): Promise<CarteCollaborateurs> {
  const toutes = await lireFichesEnCache();
  const fiches = filtrerFichesCarte(toutes, filtre);
  return { fiches };
}

/**
 * Pages provisoires visibles d'un département (D3 : promise par le texte d'accord). Même étiquette que la carte :
 * une création, un retrait ou un interrupteur éteint (commande du pilote, revalidation distante) l'expirent.
 * Interrupteurs éteints : `[]`. Base indisponible : `[]` (la section ne s'affiche pas, la page reste servie).
 */
export async function lireProvisoiresDuDepartement(
  code: string,
): Promise<ProvisoireDuDepartement[]> {
  let points: Awaited<ReturnType<typeof listPointsProvisoires>>;
  try {
    const lecture = unstable_cache(
      async () => JSON.stringify(await listPointsProvisoires()),
      ["provisoires-carte", "v2"],
      { tags: [ETIQUETTE_CARTE_COLLABORATEURS], revalidate: REVALIDATE_CARTE_S },
    );
    points = JSON.parse(await lecture()) as typeof points;
  } catch {
    try {
      points = await listPointsProvisoires();
    } catch {
      return [];
    }
  }
  return provisoiresDuDepartement(
    points.filter((p) => pointProvisoireEncoreValide(p)),
    code,
  );
}

/**
 * Pages génériques visibles d'un département (ItemList de sa page). Même lecture que le plan du site et la liste
 * de la page Équipe (`listFichesProvisoires`) : pas de seconde règle de visibilité, et pas besoin que la carte soit
 * allumée. Coupe-circuit `equipe.pages_generiques_retirees` allumé : `[]` (hors des moteurs). Panne : `[]` (le JSON-LD garde ses collaborateurs, la page reste servie).
 */
export async function lireGeneriquesDuDepartement(
  code: string,
): Promise<Array<{ slug: string; prenom: string }>> {
  try {
    if (!(await generiquesIndexables())) return [];
    return generiquesDuDepartement(await listFichesProvisoires(), code);
  } catch {
    return [];
  }
}

/**
 * Hub par type + sa carte : le hub ne garde que ses fiches indexables (celles de sa liste), prises dans la
 * source unique. Même fiche, même point que sur le hub général.
 */
export async function avecCarteDuHub<H extends { fiches: ReadonlyArray<{ slug: string }> }>(
  hub: H,
): Promise<H & { fichesCarte: FichePublique[] }> {
  const { fiches } = await lireCarteCollaborateurs();
  const montres = new Set(hub.fiches.map((f) => f.slug));
  return { ...hub, fichesCarte: fiches.filter((f) => montres.has(f.slug)) };
}

/**
 * Équipe de l'accueil : MÊME filtre que le plan des pages (`membresIndexablesEquipe`), puis `fichePublique`
 * (prénom seul, ville affichée seulement si la personne l'accepte). Aucune liste en dur : un nouveau
 * collaborateur publié apparaît à la publication (étiquette expirée) ou au plus tard 1 h après.
 * Base indisponible ou stub : `[]`, jamais mis en cache (`lireAvecEtat`) ; l'accueil montre alors la carte des régions.
 */
async function lireEquipeAccueilBrute(): Promise<CarteEnCache> {
  const [membres, points, lectureProvisoires] = await Promise.all([
    listPublishedMembers(),
    listMapPoints(),
    // Pages provisoires visibles (`[]` tant que `equipe.page_provisoire` et `equipe.provisoire_sur_carte` sont éteints).
    lirePointsProvisoiresSansEchec(),
  ]);
  const provisoires = lectureProvisoires.points;
  const indexables = membresIndexablesEquipe(membres);
  const slugs = new Set(indexables.map((m) => m.slug));
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  const publiees = fichesCarteDepuisPoints(
    points.filter((p) => slugs.has(p.slug)),
    indexables,
    logoPhoto,
  );
  // Points seulement (prénom, lieu) : sans doublon avec une fiche publiée, filtre des fiches publiées inchangé.
  const dejaLa = new Set([...points.map((p) => p.slug), ...publiees.map((f) => f.slug)]);
  const provisoiresFiches = fichesCarteDepuisPoints(
    provisoires.filter((p) => !dejaLa.has(p.slug)),
    [],
    logoPhoto,
  );
  const echeances: Record<string, string> = {};
  for (const p of provisoires) {
    if (p.provisoireJusquau && !dejaLa.has(p.slug)) echeances[p.slug] = p.provisoireJusquau;
  }
  return {
    fiches: await avecNouveauxArrivants([
      ...publiees,
      ...provisoiresFiches.map((f) => ({ ...f, provisoire: true })),
    ]),
    echeances,
    ...(lectureProvisoires.echec ? { partielle: true } : {}),
  };
}

/** Équipe de l'accueil, avec l'état de la lecture : la page sait si « aucune fiche » est une réponse ou une panne. */
export function lireEquipeAccueilAvecEtat(): Promise<LectureCarte> {
  return lireAvecEtat(["equipe-accueil", "v5"], lireEquipeAccueilBrute);
}

export async function lireEquipeAccueil(): Promise<FichePublique[]> {
  return (await lireEquipeAccueilAvecEtat()).fiches;
}
