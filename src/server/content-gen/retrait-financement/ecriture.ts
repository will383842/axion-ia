/**
 * Retrait des mentions de financement — ÉCRITURE et RESTAURATION, sans Prisma : tout passe par un
 * `Depot` (adaptateur écrit dans le script, en mémoire dans les tests). Aucune suppression, aucune
 * sauvegarde existante n'est écrasée : chaque écriture ajoute une ligne de journal.
 *
 * Colonne `description` du journal, deux formes fixes :
 *   `plan-sha=<PLAN_SHA>` sur une sauvegarde (retrait, override) : le passage qui l'a écrite ;
 *   `sauvegarde=<id>`     sur une restauration : la ligne de sauvegarde défaite.
 */
import {
  ACTION_OVERRIDE,
  ACTION_RESTAURATION,
  ACTION_RESTAURATION_OVERRIDE,
  ACTION_RETRAIT,
  type Champs,
  type Proposition,
  type Table,
  champsARestaurer,
  empreinte,
} from "./plan";
import { estChampCitation } from "./citations";
import { estChampEtiquette } from "./etiquettes";

/**
 * Version du moteur d'écriture, vérifiée par le script : le workflow peut copier un script neuf sur
 * une image qui porte un ancien `ecriture.ts`. À augmenter (ici et dans le script) quand ce qui est
 * écrit ou restauré change.
 */
export const VERSION_ECRITURE: number = 3;

/** Lien d'article (étiquette ou citation), et non un texte. */
const estChampLien = (c: string): boolean => estChampEtiquette(c) || estChampCitation(c);

/** Toute écriture (`--apply`, `--restore`) exige `--only` : message d'erreur, ou `null` si permis. */
export function refusEcritureSansOnly(
  mode: "dry-run" | "apply" | "restore" | "restore-dernier",
  only: ReadonlySet<string> | null,
): string | null {
  if (mode === "dry-run" || (only && only.size > 0)) return null;
  return `--${mode} exige --only=<id,id,…> : aucune écriture sur tout le périmètre. Rien n'a été lu ni écrit.`;
}

const notePassage = (planSha: string | null): string | null =>
  planSha ? `plan-sha=${planSha}` : null;
const PREFIXE_SAUVEGARDE = "sauvegarde=";

export interface LigneJournal {
  id: string;
  description?: string | null;
  action: string;
  settingKey: string | null;
  oldValue: unknown;
  newValue: unknown;
  createdAt: Date;
}

/** Une transaction : lecture, écriture d'une ligne de contenu, ajout au journal. */
export interface Transaction {
  lire(table: Table, id: string): Promise<Champs | null>;
  ecrire(table: Table, id: string, champs: Champs): Promise<void>;
  journaliser(entree: {
    action: string;
    settingKey: string;
    oldValue: Champs;
    newValue: Champs;
    description: string | null;
    /** Rend l'id de la ligne ajoutée : c'est lui qu'on recherche une fois la transaction finie. */
  }): Promise<string>;
}

export interface Depot {
  /** Une ligne de journal de cette action existe-t-elle pour cette clé ? */
  existe(action: string, cle: string): Promise<boolean>;
  lignes(actions: string[]): Promise<LigneJournal[]>;
  /** Lecture HORS transaction : cette ligne de journal est-elle vraiment en base ? */
  journalPresent(id: string): Promise<boolean>;
  transaction<T>(f: (tx: Transaction) => Promise<T>): Promise<T>;
}

const nul = (v: unknown): unknown => (v === null || v === undefined ? null : v);
const memeValeur = (a: unknown, b: unknown): boolean => empreinte(nul(a)) === empreinte(nul(b));

/**
 * Une transaction qui se termine sans erreur ne prouve pas que la base l'a validée : si la connexion
 * tombe pendant le COMMIT, Prisma 5.22 ne rejette pas. Rien n'est donc compté sans avoir retrouvé, hors
 * transaction, la ligne de journal écrite avec le contenu. Rend `null` si elle y est, sinon le motif.
 * Le détail d'une erreur de lecture n'est pas repris : le rapport est publié.
 */
async function defautDeConfirmation(depot: Depot, idJournal: string): Promise<string | null> {
  try {
    if (await depot.journalPresent(idJournal)) return null;
    return "ligne de journal absente après la transaction";
  } catch {
    return "relecture du journal impossible après la transaction";
  }
}

/**
 * Override sur un contenu DÉJÀ traité : seuls les champs surchargés sont réécrits, avec leur propre
 * sauvegarde (action « override », ancienne valeur = valeur courante) écrite dans la même
 * transaction ; la sauvegarde du premier passage n'est jamais touchée. Rend l'id de la ligne de
 * journal à confirmer, ou `null` s'il n'y avait rien à écrire.
 */
export async function appliquerOverride(
  depot: Depot,
  p: Proposition,
  planSha: string | null = null,
): Promise<string | null> {
  const champs = (p.surcharges ?? []).filter((c) => c in p.apres);
  if (champs.length === 0) return null;
  const avant: Champs = {};
  const apres: Champs = {};
  for (const c of champs) {
    avant[c] = nul(p.avant[c]);
    apres[c] = p.apres[c];
  }
  return depot.transaction(async (tx) => {
    const courant = await tx.lire(p.table, p.id);
    if (!courant) throw new Error(`${p.cle} : ligne introuvable`);
    // Déjà à la valeur voulue : rien à faire (relance idempotente).
    if (champs.every((c) => memeValeur(courant[c], apres[c]))) return null;
    for (const c of champs)
      if (!memeValeur(courant[c], avant[c]))
        throw new Error(`${p.cle}.${c} : modifié depuis l'essai à blanc, refus`);
    const idJournal = await tx.journaliser({
      action: ACTION_OVERRIDE,
      settingKey: p.cle,
      oldValue: avant,
      newValue: apres,
      description: notePassage(planSha),
    });
    await tx.ecrire(p.table, p.id, apres);
    return idJournal;
  });
}

export interface Application {
  /** Contenus écrits, sauvegarde retrouvée en base après la transaction. */
  ecrits: number;
  deja: string[];
  /** « clé : motif » : écriture lancée mais sauvegarde non retrouvée. Jamais comptée. */
  nonConfirmes: string[];
  /** Après une interruption : contenus ni faits ni confirmés. */
  restants: string[];
}

/** Erreur survenue pendant `appliquer` : `partiel` porte ce qui est fait et ce qui reste. */
export class ApplicationInterrompue extends Error {
  constructor(
    cause: unknown,
    readonly partiel: Application,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

export async function appliquer(
  depot: Depot,
  propositions: Proposition[],
  /**
   * Clés retenues par la seule traduction française : détachement d'étiquette sans les textes. Il est
   * sauvegardé comme un override, pour que l'article ne passe pas pour « déjà traité ».
   */
  detachementsSeuls: ReadonlySet<string> = new Set(),
  /** PLAN_SHA du passage, noté sur chaque sauvegarde : `--restore-dernier` le retrouve. */
  planSha: string | null = null,
): Promise<Application> {
  let ecrits = 0;
  const deja: string[] = [];
  const nonConfirmes: string[] = [];
  const aEcrire = propositions.filter((p) => Object.keys(p.apres).length > 0);
  const traiter = async (p: Proposition): Promise<void> => {
    const compter = async (idJournal: string): Promise<void> => {
      const defaut = await defautDeConfirmation(depot, idJournal);
      if (defaut) nonConfirmes.push(`${p.cle} : ${defaut}`);
      else ecrits++;
    };
    // Jamais d'écrasement d'une sauvegarde existante : contenu déjà traité → on s'arrête là pour lui,
    // sauf un override humain, qui est une réécriture ciblée avec sa propre sauvegarde.
    if (detachementsSeuls.has(p.cle) || (await depot.existe(ACTION_RETRAIT, p.cle))) {
      const idJournal = await appliquerOverride(depot, p, planSha);
      if (idJournal === null) deja.push(p.cle);
      else await compter(idJournal);
      return;
    }
    const idJournal = await depot.transaction(async (tx) => {
      const courant = await tx.lire(p.table, p.id);
      if (!courant) throw new Error(`${p.cle} : ligne introuvable`);
      for (const [champ, ancien] of Object.entries(p.avant))
        if (!memeValeur(courant[champ], ancien))
          throw new Error(`${p.cle}.${champ} : modifié depuis l'essai à blanc, refus`);
      const ligne = await tx.journaliser({
        action: ACTION_RETRAIT,
        settingKey: p.cle,
        oldValue: p.avant,
        newValue: p.apres,
        description: notePassage(planSha),
      });
      await tx.ecrire(p.table, p.id, p.apres);
      return ligne;
    });
    await compter(idJournal);
  };
  for (const [i, p] of aEcrire.entries()) {
    try {
      await traiter(p);
    } catch (e) {
      const restants = aEcrire.slice(i).map((x) => x.cle);
      throw new ApplicationInterrompue(e, { ecrits, deja, nonConfirmes, restants });
    }
  }
  return { ecrits, deja, nonConfirmes, restants: [] };
}

const actionRestaurationDe = (l: LigneJournal): string =>
  l.action === ACTION_OVERRIDE ? ACTION_RESTAURATION_OVERRIDE : ACTION_RESTAURATION;

/**
 * Plus récent d'abord. À date égale, l'id départage : l'ordre est seulement STABLE, l'ordre réel des
 * deux écritures n'est pas connu.
 */
const recentDAbord = (a: LigneJournal, b: LigneJournal): number =>
  b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id);

/** `restauration` peut-elle avoir défait `l` ? Même clé, postérieure. */
const peutDefaire = (restauration: LigneJournal, l: LigneJournal): boolean =>
  restauration.action === actionRestaurationDe(l) &&
  restauration.settingKey === l.settingKey &&
  restauration.createdAt > l.createdAt;

/**
 * Sauvegardes déjà défaites. Une restauration cite l'id de sa sauvegarde. Une restauration ANCIENNE
 * (sans id) est reconnue par ses valeurs (`oldValue` = valeurs écrites, `newValue` = valeurs
 * remises) et ne défait qu'UNE sauvegarde, la plus récente qui précède. Si aucune ne correspond, les
 * sauvegardes antérieures de la clé sont `douteuse` : on ne sait pas si elles sont défaites.
 */
async function dejaRestaurees(
  depot: Depot,
  sauvegardes: readonly LigneJournal[],
): Promise<{
  restauree: (l: LigneJournal) => boolean;
  douteuse: (l: LigneJournal) => boolean;
}> {
  const restaurations = await depot.lignes([ACTION_RESTAURATION, ACTION_RESTAURATION_OVERRIDE]);
  const defaites = new Set<string>();
  const anciennes: LigneJournal[] = [];
  for (const r of restaurations) {
    if (r.description?.startsWith(PREFIXE_SAUVEGARDE))
      defaites.add(r.description.slice(PREFIXE_SAUVEGARDE.length));
    else anciennes.push(r);
  }
  const candidates = [...sauvegardes].sort(recentDAbord);
  const inexpliquees: LigneJournal[] = [];
  for (const r of anciennes.sort((a, b) => recentDAbord(b, a))) {
    const l = candidates.find(
      (c) =>
        !defaites.has(c.id) &&
        peutDefaire(r, c) &&
        memeValeur(c.newValue, r.oldValue) &&
        memeValeur(
          champsARestaurer((c.oldValue ?? {}) as Champs, (c.newValue ?? {}) as Champs),
          r.newValue,
        ),
    );
    if (l) defaites.add(l.id);
    else inexpliquees.push(r);
  }
  const restauree = (l: LigneJournal) => defaites.has(l.id);
  return {
    restauree,
    douteuse: (l) => !restauree(l) && inexpliquees.some((r) => peutDefaire(r, l)),
  };
}

/** Pourquoi `--restore-dernier` refuse une clé, d'après sa sauvegarde la plus récente. */
function motifDeRefus(recente: LigneJournal, defaite: boolean): string {
  if (!recente.description?.startsWith("plan-sha="))
    return "la sauvegarde la plus récente n'a pas de PLAN_SHA (écrite par l'ancien code, seul --restore la défait)";
  if (defaite)
    return "la sauvegarde la plus récente, déjà défaite, vient d'un autre passage (on n'enchaîne pas deux retours sur un même contenu, seul --restore remet le reste)";
  return "la sauvegarde la plus récente n'est pas du passage demandé";
}

/**
 * Sauvegardes d'UN passage, clé par clé : la suite ininterrompue des plus récentes qui portent son
 * PLAN_SHA. Une clé dont la plus récente vient d'ailleurs est refusée (`refusees`, sa sauvegarde la
 * plus récente). Les sauvegardes sans PLAN_SHA ne sont jamais retenues.
 */
function sauvegardesDuPassage(
  lignes: readonly LigneJournal[],
  planSha: string,
): { retenues: LigneJournal[]; refusees: LigneJournal[]; presentes: boolean } {
  const note = notePassage(planSha);
  const parCle = new Map<string, LigneJournal[]>();
  for (const l of [...lignes].sort(recentDAbord)) {
    const cle = l.settingKey ?? "";
    parCle.set(cle, [...(parCle.get(cle) ?? []), l]);
  }
  const retenues: LigneJournal[] = [];
  const refusees: LigneJournal[] = [];
  for (const historique of parCle.values()) {
    const fin = historique.findIndex((l) => l.description !== note);
    if (fin === 0) refusees.push(historique[0]!);
    else retenues.push(...historique.slice(0, fin < 0 ? historique.length : fin));
  }
  return { retenues, refusees, presentes: lignes.some((l) => l.description === note) };
}

export interface Restauration {
  restaures: number;
  divergences: string[];
  /** URL à purger : contenus restaurés ici, et ceux déjà restaurés auparavant. */
  urls: string[];
  lignes: string[];
  /** « clé : URL » des contenus déjà restaurés auparavant (rien n'est écrit pour eux ici). */
  dejaRestaures: string[];
  /** Restauration lancée mais non retrouvée au journal, ou sautée à cause d'elle. Jamais comptée. */
  nonConfirmes: string[];
  /** Après une interruption : « clé : champs » ni restaurés ni confirmés. */
  restants: string[];
  /** Doute, restauration non confirmée, champ non restauré, ligne introuvable ou clé refusée : le script sort en erreur. */
  refus: boolean;
}

/**
 * Erreur survenue pendant les écritures : `partiel` porte ce qui a déjà été fait, pour que le script
 * écrive quand même le rapport et les URL avant de relancer l'erreur.
 */
export class RestaurationInterrompue extends Error {
  constructor(
    cause: unknown,
    readonly partiel: Restauration,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

/**
 * Restauration : les overrides se défont d'abord (le plus récent d'abord), puis le premier passage ;
 * chaque ligne seulement si la valeur actuelle est celle que le script a écrite, et jamais deux fois.
 */
export async function restaurer(
  depot: Depot,
  only: Set<string> | null,
  urlsDe: (table: Table, ligne: Champs) => Promise<string[]>,
  /**
   * Articles dont la traduction française est dans `only` : leurs étiquettes se restaurent aussi.
   * En `Map` article → id de traduction, cet id ne passe pas pour « sans sauvegarde ».
   */
  articlesParTraductionFr: ReadonlySet<string> | ReadonlyMap<string, string> = new Set<string>(),
  /** `--restore-dernier` : PLAN_SHA du seul passage à défaire ; `null` = tous les passages. */
  passage: string | null = null,
): Promise<Restauration> {
  /** La clé est-elle visée par `only` (par son id, ou par la traduction française de l'article) ? */
  const visee = (cle: string): boolean => {
    const [table, id] = cle.split(":") as [Table, string];
    if (!table || !id) return false;
    return !only || only.has(id) || (table === "article" && articlesParTraductionFr.has(id));
  };
  const lignes = (await depot.lignes([ACTION_OVERRIDE, ACTION_RETRAIT]))
    .filter((l) => visee(l.settingKey ?? ""))
    .sort(
      (a, b) =>
        Number(b.action === ACTION_OVERRIDE) - Number(a.action === ACTION_OVERRIDE) ||
        recentDAbord(a, b),
    );
  const choix = passage === null ? null : sauvegardesDuPassage(lignes, passage);
  if (choix && !choix.presentes)
    throw new Error(
      `Aucune sauvegarde du passage ${passage} pour les contenus de --only : rien n'a été écrit.`,
    );
  const etat = await dejaRestaurees(depot, lignes);
  let restaures = 0;
  let refus = false;
  const divergences: string[] = [];
  /** Divergence qui donne un code de sortie non nul (les autres sont de simples messages). */
  const bloquer = (message: string): void => {
    refus = true;
    divergences.push(message);
  };
  for (const l of choix?.refusees ?? []) {
    const message = `${l.settingKey} : ${motifDeRefus(l, etat.restauree(l))}, rien n'est écrit`;
    // Article visé par sa seule traduction, rien du passage sur lui, et la traduction est traitée
    // (un échec sur elle refuse de son côté) : signalé, sans refus.
    const [table, id] = (l.settingKey ?? "").split(":") as [Table, string];
    const traduction =
      table === "article" && only && !only.has(id) && "get" in articlesParTraductionFr
        ? articlesParTraductionFr.get(id)
        : undefined;
    const signalerSeulement =
      !!traduction &&
      choix!.retenues.some((r) => r.settingKey === `article_translation:${traduction}`) &&
      !lignes.some((x) => x.settingKey === l.settingKey && x.description === notePassage(passage));
    if (signalerSeulement) divergences.push(message);
    else bloquer(message);
  }
  // Sans la correspondance article → traduction (un `Set` non vide), un id de traduction ne peut pas
  // être dit « sans sauvegarde » : sans passage, on se tait.
  if (only && (choix || "get" in articlesParTraductionFr || articlesParTraductionFr.size === 0)) {
    const sauvegardes = new Set<string>();
    for (const l of lignes) {
      const [table, id] = (l.settingKey ?? "").split(":") as [Table, string];
      sauvegardes.add(id);
      if (table === "article" && "get" in articlesParTraductionFr)
        sauvegardes.add(articlesParTraductionFr.get(id) ?? id);
    }
    // Sans passage, ce n'est qu'un message ; avec, c'est un refus.
    const dire = choix ? bloquer : (message: string) => void divergences.push(message);
    for (const id of [...only].filter((x) => !sauvegardes.has(x)).sort())
      dire(`${id} : aucune sauvegarde pour cet id de --only`);
  }
  const urls: string[] = [];
  const restaurees: string[] = [];
  const dejaRestaures = new Map<string, string>();
  const nonConfirmes: string[] = [];
  /** Clés dont une restauration a été lancée ici : elles ne sont plus dites « déjà restaurées ». */
  const lanceesIci = new Set<string>();
  const clesNonConfirmees = new Set<string>();
  const bilan = (restants: string[] = []): Restauration => ({
    restaures,
    divergences,
    urls: [...new Set(urls)].sort(),
    lignes: restaurees,
    dejaRestaures: [...dejaRestaures]
      .filter(([cle]) => !lanceesIci.has(cle))
      .map(([cle, u]) => `${cle} : ${u}`),
    nonConfirmes,
    restants,
    refus,
  });
  const aTraiter = choix?.retenues ?? lignes;
  const cible = (l: LigneJournal) => {
    const [table, id] = (l.settingKey ?? "").split(":") as [Table, string];
    return { table, id, parTraduction: !!only && !only.has(id) };
  };
  const apresDe = (l: LigneJournal) => (l.newValue ?? {}) as Champs;
  /** Retenu par la seule traduction : les liens seulement, jamais les textes de l'article. */
  const textesHorsDemande = (l: LigneJournal): boolean =>
    cible(l).parTraduction && !Object.keys(apresDe(l)).every(estChampLien);
  let position = 0;
  try {
    // Déjà restaurés : lecture seule, AVANT les écritures, pour redonner les URL à purger.
    for (const l of aTraiter) {
      const { table, id } = cible(l);
      const cle = l.settingKey ?? "";
      if (!etat.restauree(l) || dejaRestaures.has(cle)) continue;
      if (textesHorsDemande(l)) continue;
      // Une lecture qui échoue ne doit pas empêcher les restaurations qui suivent.
      try {
        const trouvees = await depot.transaction(async (tx) => {
          const courant = await tx.lire(table, id);
          return courant ? urlsDe(table, courant) : null;
        });
        urls.push(...(trouvees ?? []));
        dejaRestaures.set(cle, trouvees ? trouvees.join(", ") : "ligne introuvable, aucune URL");
      } catch {
        bloquer(`${cle} : déjà restauré, URL non retrouvée, à purger à la main`);
      }
    }
    for (const [i, l] of aTraiter.entries()) {
      position = i;
      const { table, id } = cible(l);
      const cle = l.settingKey ?? "";
      const avant = (l.oldValue ?? {}) as Champs;
      const apres = apresDe(l);
      if (etat.restauree(l)) continue;
      if (etat.douteuse(l)) {
        bloquer(
          `${l.settingKey} : une restauration ancienne du journal ne correspond à aucune sauvegarde, impossible de savoir si celle-ci (${Object.keys(apres).join(", ")}) est défaite : rien n'est écrit pour elle, à vérifier à la main`,
        );
        continue;
      }
      if (textesHorsDemande(l)) {
        if (Object.keys(apres).some(estChampLien))
          bloquer(
            `${l.settingKey} : étiquette sauvegardée avec des textes, à restaurer avec l'id de l'article`,
          );
        else
          divergences.push(
            `${l.settingKey} : textes de l'article non restaurés (visé par sa seule traduction), à restaurer avec l'id de l'article`,
          );
        continue;
      }
      // Le retour précédent sur ce contenu est incertain : défaire une sauvegarde plus ancienne par
      // dessus n'aurait pas de sens. La relance reprend dans l'ordre.
      if (clesNonConfirmees.has(cle)) {
        nonConfirmes.push(
          `${cle} (sauvegarde ${l.id}) : non tentée, la restauration précédente de ce contenu n'est pas confirmée`,
        );
        continue;
      }
      const faite = await depot.transaction(async (tx) => {
        const courant = await tx.lire(table, id);
        if (!courant) {
          bloquer(`${l.settingKey} : ligne introuvable`);
          return null;
        }
        // Remet l'original SEULEMENT si la valeur actuelle est celle que le script a écrite.
        const diverge = Object.keys(apres).filter((c) => !memeValeur(courant[c], apres[c]));
        if (diverge.length > 0) {
          bloquer(`${l.settingKey} : champs modifiés depuis (${diverge.join(", ")}), non restauré`);
          return null;
        }
        const remis = champsARestaurer(avant, apres);
        await tx.ecrire(table, id, remis);
        const idJournal = await tx.journaliser({
          action: actionRestaurationDe(l),
          settingKey: l.settingKey ?? "",
          oldValue: apres,
          newValue: remis,
          description: `${PREFIXE_SAUVEGARDE}${l.id}`,
        });
        // Notées avant la validation : purger une page de trop est sans effet, en oublier non.
        urls.push(...(await urlsDe(table, courant)));
        return { idJournal, texte: `${cle} : ${Object.keys(remis).join(", ")}` };
      });
      if (!faite) continue;
      lanceesIci.add(cle);
      // Comptée seulement si sa ligne de journal est retrouvée hors transaction.
      const defaut = await defautDeConfirmation(depot, faite.idJournal);
      if (defaut) {
        refus = true;
        clesNonConfirmees.add(cle);
        nonConfirmes.push(`${cle} (sauvegarde ${l.id}) : ${defaut}`);
        continue;
      }
      restaures++;
      restaurees.push(faite.texte);
    }
  } catch (e) {
    const restantes = aTraiter
      .slice(position)
      .filter((l) => !etat.restauree(l) && !textesHorsDemande(l));
    for (const l of restantes) lanceesIci.add(l.settingKey ?? "");
    throw new RestaurationInterrompue(
      e,
      bilan(restantes.map((l) => `${l.settingKey} : ${Object.keys(apresDe(l)).join(", ")}`)),
    );
  }
  return bilan();
}
