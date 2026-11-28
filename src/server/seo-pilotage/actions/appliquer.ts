/**
 * Application d'une proposition (P14) : validée par un administrateur, ou — en mode `auto_borne`
 * (P16) — appliquée sans validation humaine pour les seuls champs de `auto_champs`, par ce même
 * chemin (décision dans `auto-borne.ts`). Jamais appelée par une tâche automatique hors P16. Liste blanche de champs, slug comparé avant et après dans la même
 * transaction (annulée s'il a changé), texte recontrôlé, `ArticleTranslation.updatedAt` d'origine
 * conservé (la date publiée ne bouge pas pour une méta), journal P13 mis à jour dans la même
 * transaction. La revalidation et la purge ciblée sont faites par l'appelant, avec `cheminsARevalider`.
 */
import { hashTexte, MS_JOUR, verrou28Jours } from "./journal";
import {
  annuleeRecemment,
  CHAMPS_PROPOSABLES,
  JOURS_EXPIRATION,
  verifierTexteMeta,
  type ChampProposable,
} from "./proposer";
import { modeDepuisValeur, pilotageSeoActif } from "../interrupteur";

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
}

export interface EntreeApplication {
  readonly modificationId: string;
  readonly decidePar: string;
  /** « Modifier puis appliquer » : texte corrigé par l'administrateur (mêmes contrôles). */
  readonly texteModifie?: string;
  readonly maintenant: Date;
  readonly mode: unknown;
  readonly killSwitchActif: boolean;
  readonly conforme: (texte: string) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export async function appliquerProposition(
  tx: TxApplication,
  e: EntreeApplication,
): Promise<ResultatApplication> {
  if (!pilotageSeoActif(e.env)) return { ok: false, motif: "eteint" };
  // La file de validation humaine reste ouverte en mode `auto_borne` (champs hors `auto_champs`),
  // et P16 applique les champs listés par ce même chemin. Seul `observation` bloque l'écriture.
  const mode = modeDepuisValeur(e.mode);
  if (mode !== "proposition" && mode !== "auto_borne")
    return { ok: false, motif: "mode_non_proposition" };
  if (e.killSwitchActif) return { ok: false, motif: "arret_urgence" };

  const m = await tx.seoModification.findUnique({ where: { id: e.modificationId } });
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
): Promise<{ readonly ok: boolean }> {
  const r = await tx.seoModification.updateMany({
    where: { id: modificationId, etat: "proposee" },
    data: { etat: "refusee", decidePar },
  });
  return { ok: r.count === 1 };
}
