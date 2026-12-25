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
  }): Promise<void>;
}

export interface Depot {
  /** Une ligne de journal de cette action existe-t-elle pour cette clé ? */
  existe(action: string, cle: string): Promise<boolean>;
  lignes(actions: string[]): Promise<LigneJournal[]>;
  transaction<T>(f: (tx: Transaction) => Promise<T>): Promise<T>;
}

const nul = (v: unknown): unknown => (v === null || v === undefined ? null : v);
const memeValeur = (a: unknown, b: unknown): boolean => empreinte(nul(a)) === empreinte(nul(b));

/**
 * Override sur un contenu DÉJÀ traité : seuls les champs surchargés sont réécrits, avec leur propre
 * sauvegarde (action « override », ancienne valeur = valeur courante) écrite dans la même
 * transaction ; la sauvegarde du premier passage n'est jamais touchée.
 */
export async function appliquerOverride(
  depot: Depot,
  p: Proposition,
  planSha: string | null = null,
): Promise<boolean> {
  const champs = (p.surcharges ?? []).filter((c) => c in p.apres);
  if (champs.length === 0) return false;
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
    if (champs.every((c) => memeValeur(courant[c], apres[c]))) return false;
    for (const c of champs)
      if (!memeValeur(courant[c], avant[c]))
        throw new Error(`${p.cle}.${c} : modifié depuis l'essai à blanc, refus`);
    await tx.journaliser({
      action: ACTION_OVERRIDE,
      settingKey: p.cle,
      oldValue: avant,
      newValue: apres,
      description: notePassage(planSha),
    });
    await tx.ecrire(p.table, p.id, apres);
    return true;
  });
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
): Promise<{ ecrits: number; deja: string[] }> {
  let ecrits = 0;
  const deja: string[] = [];
  for (const p of propositions) {
    if (Object.keys(p.apres).length === 0) continue;
    // Jamais d'écrasement d'une sauvegarde existante : contenu déjà traité → on s'arrête là pour lui,
    // sauf un override humain, qui est une réécriture ciblée avec sa propre sauvegarde.
    if (detachementsSeuls.has(p.cle) || (await depot.existe(ACTION_RETRAIT, p.cle))) {
      if (await appliquerOverride(depot, p, planSha)) ecrits++;
      else deja.push(p.cle);
      continue;
    }
    await depot.transaction(async (tx) => {
      const courant = await tx.lire(p.table, p.id);
      if (!courant) throw new Error(`${p.cle} : ligne introuvable`);
      for (const [champ, ancien] of Object.entries(p.avant))
        if (!memeValeur(courant[champ], ancien))
          throw new Error(`${p.cle}.${champ} : modifié depuis l'essai à blanc, refus`);
      await tx.journaliser({
        action: ACTION_RETRAIT,
        settingKey: p.cle,
        oldValue: p.avant,
        newValue: p.apres,
        description: notePassage(planSha),
      });
      await tx.ecrire(p.table, p.id, p.apres);
    });
    ecrits++;
  }
  return { ecrits, deja };
}

/**
 * Sauvegardes déjà défaites. Une restauration cite l'id de sa sauvegarde. Les restaurations
 * ANCIENNES (sans id) gardent l'ancienne règle, par clé et par date : toute sauvegarde de la même
 * clé, antérieure à l'une d'elles, passe pour restaurée (même si un override ne l'a pas été).
 */
async function dejaRestaurees(depot: Depot): Promise<(sauvegarde: LigneJournal) => boolean> {
  const restaurations = await depot.lignes([ACTION_RESTAURATION, ACTION_RESTAURATION_OVERRIDE]);
  const citees = new Set<string>();
  const anciennes: LigneJournal[] = [];
  for (const r of restaurations) {
    if (r.description?.startsWith(PREFIXE_SAUVEGARDE))
      citees.add(r.description.slice(PREFIXE_SAUVEGARDE.length));
    else anciennes.push(r);
  }
  return (l) =>
    citees.has(l.id) ||
    anciennes.some(
      (r) =>
        r.action === actionRestaurationDe(l) &&
        r.settingKey === l.settingKey &&
        r.createdAt > l.createdAt,
    );
}

const actionRestaurationDe = (l: LigneJournal): string =>
  l.action === ACTION_OVERRIDE ? ACTION_RESTAURATION_OVERRIDE : ACTION_RESTAURATION;

/**
 * Sauvegardes d'UN passage, clé par clé : la suite ininterrompue des plus récentes qui portent son
 * PLAN_SHA. Une clé dont la plus récente vient d'ailleurs est refusée (`refusees`). Les sauvegardes
 * sans PLAN_SHA ne sont jamais retenues.
 */
function sauvegardesDuPassage(
  lignes: readonly LigneJournal[],
  planSha: string,
): { retenues: LigneJournal[]; refusees: string[]; presentes: boolean } {
  const note = notePassage(planSha);
  const parCle = new Map<string, LigneJournal[]>();
  for (const l of [...lignes].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const cle = l.settingKey ?? "";
    parCle.set(cle, [...(parCle.get(cle) ?? []), l]);
  }
  const retenues: LigneJournal[] = [];
  const refusees: string[] = [];
  for (const [cle, historique] of parCle) {
    const fin = historique.findIndex((l) => l.description !== note);
    if (fin === 0) refusees.push(cle);
    else retenues.push(...historique.slice(0, fin < 0 ? historique.length : fin));
  }
  return { retenues, refusees, presentes: lignes.some((l) => l.description === note) };
}

/**
 * Restauration : les overrides se défont d'abord (le plus récent d'abord), puis le premier passage ;
 * chaque ligne seulement si la valeur actuelle est celle que le script a écrite, et jamais deux fois.
 */
export async function restaurer(
  depot: Depot,
  only: Set<string> | null,
  urlsDe: (table: Table, ligne: Champs) => Promise<string[]>,
  /** Articles dont la traduction française est dans `only` : leurs étiquettes se restaurent aussi. */
  articlesParTraductionFr: ReadonlySet<string> = new Set(),
  /** `--restore-dernier` : PLAN_SHA du seul passage à défaire ; `null` = tous les passages. */
  passage: string | null = null,
): Promise<{ restaures: number; divergences: string[]; urls: string[]; lignes: string[] }> {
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
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  const choix = passage === null ? null : sauvegardesDuPassage(lignes, passage);
  if (choix && !choix.presentes)
    throw new Error(
      `Aucune sauvegarde du passage ${passage} pour les contenus de --only : rien n'a été écrit.`,
    );
  const estRestauree = await dejaRestaurees(depot);
  let restaures = 0;
  const divergences: string[] = (choix?.refusees ?? []).map(
    (cle) =>
      `${cle} : la sauvegarde la plus récente n'est pas du passage demandé, rien n'est écrit`,
  );
  const urls: string[] = [];
  const restaurees: string[] = [];
  for (const l of choix?.retenues ?? lignes) {
    const [table, id] = (l.settingKey ?? "").split(":") as [Table, string];
    const parTraduction = !!only && !only.has(id);
    const avant = (l.oldValue ?? {}) as Champs;
    const apres = (l.newValue ?? {}) as Champs;
    if (estRestauree(l)) continue;
    // Retenu par la traduction : seules les étiquettes, jamais les textes de l'article.
    if (parTraduction && !Object.keys(apres).every(estChampLien)) {
      if (Object.keys(apres).some(estChampLien))
        divergences.push(
          `${l.settingKey} : étiquette sauvegardée avec des textes, à restaurer avec l'id de l'article`,
        );
      continue;
    }
    await depot.transaction(async (tx) => {
      const courant = await tx.lire(table, id);
      if (!courant) {
        divergences.push(`${l.settingKey} : ligne introuvable`);
        return;
      }
      // Remet l'original SEULEMENT si la valeur actuelle est celle que le script a écrite.
      const diverge = Object.keys(apres).filter((c) => !memeValeur(courant[c], apres[c]));
      if (diverge.length > 0) {
        divergences.push(
          `${l.settingKey} : champs modifiés depuis (${diverge.join(", ")}), non restauré`,
        );
        return;
      }
      const remis = champsARestaurer(avant, apres);
      await tx.ecrire(table, id, remis);
      await tx.journaliser({
        action: actionRestaurationDe(l),
        settingKey: l.settingKey ?? "",
        oldValue: apres,
        newValue: remis,
        description: `${PREFIXE_SAUVEGARDE}${l.id}`,
      });
      restaures++;
      restaurees.push(`${l.settingKey} : ${Object.keys(remis).join(", ")}`);
      urls.push(...(await urlsDe(table, courant)));
    });
  }
  return { restaures, divergences, urls: [...new Set(urls)].sort(), lignes: restaurees };
}
