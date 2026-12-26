/**
 * Application d'une proposition (P14, ou P16 en mode `auto_borne`). Liste blanche et mode relus
 * en base dans la transaction, slug comparé avant et après, texte recontrôlé, `updatedAt`
 * d'origine conservé, journal P13 mis à jour dans la même transaction. La revalidation est faite
 * par l'appelant, avec `cheminsARevalider`.
 */
import { hashTexte, MS_JOUR, verrou28Jours } from "./journal";
import {
  annuleeRecemment,
  CHAMPS_PROPOSABLES,
  JOURS_EXPIRATION,
  verifierTexteMeta,
  type ChampProposable,
} from "./proposer";
import {
  autoChampsDepuisValeur,
  CLE_CONFIG_PILOTAGE,
  modeDepuisValeur,
  pilotageSeoActif,
} from "../interrupteur";

/**
 * Marque posée sur `decidePar` d'une écriture automatique : aucun identifiant d'administrateur,
 * et un repère exact pour le quota du jour et pour le compteur de validations HUMAINES.
 */
export const DECIDE_PAR_AUTO = "auto_borne";
export const QUOTA_MODIFS_MAX_JOUR_DEFAUT = 3;
export const CLE_QUOTA_MODIFS = "pilotage_modifs_max_jour";
/** Clé FIXE du verrou consultatif qui sérialise le recompte et l'écriture du quota auto. */
export const CLE_VERROU_QUOTA = "seo_pilotage.quota_modifs_auto";

/** Quota d'écritures automatiques par jour. Défaut 3 ; une valeur invalide retombe sur le défaut. */
export function quotaModifsDepuisValeur(valeur: unknown): number {
  return typeof valeur === "number" && Number.isFinite(valeur) && valeur >= 0
    ? Math.floor(valeur)
    : QUOTA_MODIFS_MAX_JOUR_DEFAUT;
}

/** Début du jour UTC (même convention que le quota `equipe_maj_max_jour`). */
export function debutJourneeUtc(maintenant: Date): Date {
  const d = new Date(maintenant.getTime());
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export type MotifApplication =
  | "eteint"
  | "mode_non_proposition"
  | "arret_urgence"
  | "introuvable"
  | "deja_traitee"
  | "expiree"
  | "champ_non_autorise"
  | "texte_refuse"
  | "conflit"
  | "verrou"
  | "quota_atteint"
  | "slug_modifie";

export type ResultatApplication =
  | { readonly ok: true; readonly cheminsARevalider: ReadonlyArray<string> }
  | { readonly ok: false; readonly motif: MotifApplication };

export class SlugModifieError extends Error {
  constructor(readonly cibleId: string) {
    super(`Le slug de ${cibleId} a changé pendant l'écriture`);
    this.name = "SlugModifieError";
  }
}

export interface TxApplication {
  /** Relu DANS la transaction : le mode ne vient jamais d'une valeur lue avant. */
  contentGenConfig: {
    findUnique(a: unknown): Promise<{ value: unknown } | null>;
  };
  seoModification: {
    findUnique(a: unknown): Promise<{
      id: string;
      cibleType: string;
      cibleId: string;
      champ: string;
      etat: string;
      url: string | null;
      avant: unknown;
      apres: unknown;
      hashAvant: string | null;
      proposeeLe: Date;
    } | null>;
    findFirst(a: unknown): Promise<{ appliqueeLe: Date | null } | null>;
    count(a: unknown): Promise<number>;
    updateMany(a: unknown): Promise<{ count: number }>;
  };
  articleTranslation: {
    findFirst(a: unknown): Promise<{
      slug: string;
      metaTitle: string | null;
      metaDescription: string | null;
      updatedAt: Date;
    } | null>;
    updateMany(a: unknown): Promise<{ count: number }>;
  };
  /** Verrou consultatif transactionnel (quota auto). */
  $executeRaw(template: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
}

export interface EntreeApplication {
  readonly modificationId: string;
  readonly decidePar: string;
  /** « Modifier puis appliquer » : texte corrigé par l'administrateur (mêmes contrôles). */
  readonly texteModifie?: string;
  readonly maintenant: Date;
  /**
   * Arrêt d'urgence, RELU au moment de l'écriture. Une fonction, pas le booléen de l'appelant :
   * un arrêt survenu entre le pré-contrôle et la transaction doit encore refuser.
   */
  readonly killSwitchActif: () => Promise<boolean>;
  /**
   * Liste blanche annoncée par l'appelant, PUREMENT indicative : la transaction décide sur
   * `auto_champs` RELU dans la config, jamais sur cette valeur.
   */
  readonly champsAuto?: ReadonlyArray<string>;
  /** Quota du jour des écritures auto ; le recompte transactionnel fait foi. */
  readonly quotaModifs?: number;
  readonly conforme: (texte: string) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export async function appliquerProposition(
  tx: TxApplication,
  e: EntreeApplication,
): Promise<ResultatApplication> {
  if (!pilotageSeoActif(e.env)) return { ok: false, motif: "eteint" };
  // Le mode est RELU dans la transaction : un retour à `observation` entre la décision et
  // l'écriture fige tout (le mode reçu avant l'ouverture de la transaction peut être périmé).
  // La file de validation humaine reste ouverte en mode `auto_borne` (champs hors `auto_champs`),
  // et P16 applique les champs listés par ce même chemin.
  const config = await tx.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_PILOTAGE } });
  const mode = modeDepuisValeur(config?.value);
  if (mode !== "proposition" && mode !== "auto_borne")
    return { ok: false, motif: "mode_non_proposition" };
  // Une écriture automatique n'est permise que si la base est ENCORE en `auto_borne` : un passage
  // à `proposition` entre la décision et la transaction arrête l'automatique sans rien écrire.
  if (e.decidePar === DECIDE_PAR_AUTO && mode !== "auto_borne")
    return { ok: false, motif: "mode_non_proposition" };
  if (await e.killSwitchActif()) return { ok: false, motif: "arret_urgence" };

  const m = await tx.seoModification.findUnique({
    where: { id: e.modificationId },
    // Colonnes nommées : valider doit marcher même si la base n'a pas encore celles du registre.
    select: {
      id: true,
      cibleType: true,
      cibleId: true,
      champ: true,
      etat: true,
      url: true,
      avant: true,
      apres: true,
      hashAvant: true,
      proposeeLe: true,
    },
  });
  if (!m) return { ok: false, motif: "introuvable" };
  if (m.etat !== "proposee") return { ok: false, motif: "deja_traitee" };
  if (e.maintenant.getTime() - m.proposeeLe.getTime() >= JOURS_EXPIRATION * MS_JOUR) {
    await tx.seoModification.updateMany({
      where: { id: m.id, etat: "proposee" },
      data: { etat: "expiree" },
    });
    return { ok: false, motif: "expiree" };
  }
  if (
    m.cibleType !== "article" ||
    !(CHAMPS_PROPOSABLES as ReadonlyArray<string>).includes(m.champ)
  ) {
    return { ok: false, motif: "champ_non_autorise" };
  }
  // Écriture automatique : c'est le champ LU EN BASE qui doit figurer dans `auto_champs` RELU
  // dans la config — jamais la liste annoncée par l'appelant, qui peut être périmée.
  if (e.decidePar === DECIDE_PAR_AUTO && !autoChampsDepuisValeur(config?.value).includes(m.champ)) {
    return { ok: false, motif: "champ_non_autorise" };
  }
  const champ = m.champ as ChampProposable;
  const avant = m.avant as { valeur?: unknown; slug?: unknown } | null;
  const propose = e.texteModifie ?? (m.apres as { valeur?: unknown } | null)?.valeur;
  if (typeof avant?.valeur !== "string" || typeof propose !== "string") {
    return { ok: false, motif: "introuvable" };
  }
  const texte = propose.trim();

  const tr = await tx.articleTranslation.findFirst({
    where: { articleId: m.cibleId, locale: "fr" },
    select: { slug: true, metaTitle: true, metaDescription: true, updatedAt: true },
  });
  if (!tr) return { ok: false, motif: "introuvable" };
  const actuel = (champ === "metaTitle" ? tr.metaTitle : tr.metaDescription) ?? "";
  // Le champ a bougé depuis la proposition : on ne l'écrase pas.
  if (!m.hashAvant || hashTexte(actuel) !== m.hashAvant) return { ok: false, motif: "conflit" };
  if (typeof avant.slug === "string" && avant.slug !== tr.slug)
    return { ok: false, motif: "slug_modifie" };

  if (!verifierTexteMeta(champ, actuel, texte).ok || !(await e.conforme(texte))) {
    return { ok: false, motif: "texte_refuse" };
  }
  const derniere = await tx.seoModification.findFirst({
    where: { cibleType: "article", cibleId: m.cibleId, etat: "appliquee" },
    orderBy: { appliqueeLe: "desc" },
    select: { appliqueeLe: true },
  });
  if (
    verrou28Jours(derniere?.appliqueeLe, e.maintenant) ||
    (await annuleeRecemment(tx, m.cibleId, e.maintenant))
  ) {
    return { ok: false, motif: "verrou" };
  }

  // Quota ATOMIQUE des écritures automatiques : recompté DANS la transaction, sous un verrou
  // consultatif à clé fixe, juste avant l'écriture. Deux workers ne peuvent donc pas passer
  // ensemble en lisant tous deux « quota − 1 ». Le quota ne concerne que le mode auto.
  if (e.decidePar === DECIDE_PAR_AUTO) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU_QUOTA}))`;
    const ecrituresAuto = await tx.seoModification.count({
      where: {
        decidePar: DECIDE_PAR_AUTO,
        appliqueeLe: { gte: debutJourneeUtc(e.maintenant) },
      },
    });
    if (ecrituresAuto >= (e.quotaModifs ?? QUOTA_MODIFS_MAX_JOUR_DEFAUT)) {
      return { ok: false, motif: "quota_atteint" };
    }
  }

  // Écriture CONDITIONNELLE (valeur et slug lus plus haut) ; la date publiée d'origine est rendue.
  const ecrit = await tx.articleTranslation.updateMany({
    where: {
      articleId: m.cibleId,
      locale: "fr",
      slug: tr.slug,
      [champ]: tr[champ] ?? null,
    },
    data: { [champ]: texte, updatedAt: tr.updatedAt },
  });
  if (ecrit.count !== 1) return { ok: false, motif: "conflit" };
  // Slug relu après écriture : un changement annule la transaction (l'appelant la fait échouer).
  const apres = await tx.articleTranslation.findFirst({
    where: { articleId: m.cibleId, locale: "fr" },
    select: { slug: true, metaTitle: true, metaDescription: true, updatedAt: true },
  });
  if (!apres || apres.slug !== tr.slug) throw new SlugModifieError(m.cibleId);

  const journal = await tx.seoModification.updateMany({
    where: { id: m.id, etat: "proposee" },
    data: {
      etat: "appliquee",
      apres: { valeur: texte },
      hashApres: hashTexte(texte),
      appliqueeLe: e.maintenant,
      dateAvant: tr.updatedAt,
      decidePar: e.decidePar,
    },
  });
  if (journal.count !== 1) throw new SlugModifieError(m.cibleId);
  return { ok: true, cheminsARevalider: m.url ? [m.url] : [] };
}

/** Refus d'une proposition par l'administrateur : rien n'est écrit sur le site. */
export async function refuserProposition(
  tx: Pick<TxApplication, "seoModification">,
  modificationId: string,
  decidePar: string,
  maintenant: Date = new Date(),
): Promise<{ readonly ok: boolean }> {
  const r = await tx.seoModification.updateMany({
    where: { id: modificationId, etat: "proposee" },
    // La date du refus ouvre la pause de 90 jours (`articlesEnPause`).
    data: { etat: "refusee", decidePar, annuleeLe: maintenant },
  });
  return { ok: r.count === 1 };
}
