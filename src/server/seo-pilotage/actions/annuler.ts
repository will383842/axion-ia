/**
 * Retour arrière d'une modification journalisée (P13). Refusé si le corps actuel n'est plus
 * celui que la modification a écrit (retouche entre-temps) : le conflit est rendu, rien n'est écrit.
 * Restaure le corps ET les dates d'origine. Aucun fichier écrit.
 */
import { Prisma } from "../../../../prisma/generated/client";
import { estAnnulable } from "./types-mesures";
import { CLE_CONFIG_RETRAITS } from "../adaptateur/axion-lib-seo-plans-exclusions";
import { lireEtatRetraits } from "../plans-du-site/retraits";
import { CHAMP_CORPS, ConflitEcritureError, hashTexte, type AvantCorps } from "./journal";

export type ResultatAnnulation =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly motif:
        "introuvable" | "deja_traitee" | "champ_non_gere" | "conflit" | "avant_absent";
    };

export interface TxAnnulation {
  seoModification: {
    findUnique(a: unknown): Promise<{
      id: string;
      cibleType: string;
      cibleId: string;
      url?: string | null;
      champ: string;
      etat: string;
      avant: unknown;
      apres: unknown;
      hashApres: string | null;
      dateAvant: Date | null;
    } | null>;
    updateMany(a: unknown): Promise<{ count: number }>;
  };
  articleTranslation: {
    findFirst(a: unknown): Promise<{
      body: string;
      metaTitle?: string | null;
      metaDescription?: string | null;
      updatedAt?: Date;
    } | null>;
    updateMany(a: unknown): Promise<{ count: number }>;
  };
  article: { update(a: unknown): Promise<unknown> };
  contentGenConfig?: {
    findUnique(a: unknown): Promise<{ value: unknown } | null>;
    updateMany(a: unknown): Promise<{ count: number }>;
  };
}

/** Retrait du plan (cible « plan ») : l'adresse revient au plan et passe en « refusée ». */
async function annulerRetraitPlan(
  tx: TxAnnulation,
  m: { id: string; cibleId: string; url?: string | null },
  decidePar: string,
): Promise<ResultatAnnulation> {
  if (!tx.contentGenConfig) return { ok: false, motif: "champ_non_gere" };
  const prise = await tx.seoModification.updateMany({
    where: { id: m.id, etat: { in: ["appliquee", "mesuree"] } },
    data: { etat: "annulee", annulePar: decidePar, annuleeLe: new Date() },
  });
  if (prise.count !== 1) return { ok: false, motif: "deja_traitee" };
  const where = { key: CLE_CONFIG_RETRAITS };
  const etat = lireEtatRetraits((await tx.contentGenConfig.findUnique({ where }))?.value);
  const exclus = { ...etat.exclus };
  // `cibleId` est tronqué à 120 caractères ; l'adresse entière est dans `url`.
  const chemin = m.url ?? m.cibleId;
  delete exclus[chemin];
  const value = JSON.parse(
    JSON.stringify({ ...etat, exclus, refuses: [...new Set([...etat.refuses, chemin])] }),
  ) as object;
  await tx.contentGenConfig.updateMany({ where, data: { value } });
  return { ok: true };
}

function avantValide(v: unknown): v is AvantCorps {
  return typeof v === "object" && v !== null && typeof (v as { body?: unknown }).body === "string";
}

export async function annulerModification(
  tx: TxAnnulation,
  modificationId: string,
  decidePar: string,
): Promise<ResultatAnnulation> {
  // Colonnes nommées : annuler doit marcher même si la base n'a pas encore celles du registre.
  const m = await tx.seoModification.findUnique({
    where: { id: modificationId },
    select: {
      id: true,
      cibleType: true,
      cibleId: true,
      url: true,
      champ: true,
      etat: true,
      avant: true,
      apres: true,
      hashApres: true,
      dateAvant: true,
    },
  });
  if (!m) return { ok: false, motif: "introuvable" };
  if (m.etat !== "appliquee" && m.etat !== "mesuree") return { ok: false, motif: "deja_traitee" };
  // P-sitemap-8 : un retrait du plan s'annule en retirant l'adresse de la liste (et elle n'y revient plus).
  if (m.cibleType === "plan") return annulerRetraitPlan(tx, m, decidePar);
  // Lot 28 : seul l'article est annulable ; tout autre type est refusé AVANT toute écriture.
  if (!estAnnulable(m.cibleType)) return { ok: false, motif: "champ_non_gere" };
  if (m.cibleType === "article" && (m.champ === "metaTitle" || m.champ === "metaDescription")) {
    return annulerMeta(tx, m, decidePar);
  }
  if (m.champ !== CHAMP_CORPS || m.cibleType !== "article") {
    return { ok: false, motif: "champ_non_gere" };
  }
  if (!avantValide(m.avant)) return { ok: false, motif: "avant_absent" };

  const actuel = await tx.articleTranslation.findFirst({
    where: { articleId: m.cibleId, locale: "fr" },
    select: { body: true, metaTitle: true, metaDescription: true },
  });
  if (!actuel || !m.hashApres || hashTexte(actuel.body) !== m.hashApres) {
    return { ok: false, motif: "conflit" };
  }

  const avant = m.avant;
  // Méta : restaurées seulement si la modification les avait remplacées (`avant` les porte), et
  // seulement si elles valent encore ce qu'elle avait écrit.
  const apres = (m.apres ?? {}) as { metaTitle?: string; metaDescription?: string };
  const metaEcrites: { metaTitle?: string | null; metaDescription?: string | null } = {};
  const metaRendues: { metaTitle?: string | null; metaDescription?: string | null } = {};
  for (const champ of ["metaTitle", "metaDescription"] as const) {
    if (!Object.prototype.hasOwnProperty.call(avant, champ)) continue;
    const ecrite = apres[champ] ?? null;
    if ((actuel[champ] ?? null) !== ecrite) return { ok: false, motif: "conflit" };
    metaEcrites[champ] = ecrite;
    metaRendues[champ] = avant[champ] ?? null;
  }
  // 1. Prise de l'annulation, conditionnelle à l'état : deux clics ne passent pas ensemble.
  const prise = await tx.seoModification.updateMany({
    where: { id: m.id, etat: { in: ["appliquee", "mesuree"] } },
    data: { etat: "annulee", annulePar: decidePar, annuleeLe: new Date() },
  });
  if (prise.count !== 1) return { ok: false, motif: "deja_traitee" };
  // 2. Restauration CONDITIONNELLE au corps dont le hachage vient d'être vérifié : une écriture
  //    arrivée entre-temps n'est jamais écrasée (la transaction est alors annulée).
  const rendu = await tx.articleTranslation.updateMany({
    where: { articleId: m.cibleId, locale: "fr", body: actuel.body, ...metaEcrites },
    data: {
      ...metaRendues,
      body: avant.body,
      bodyText: avant.bodyText,
      bodyJson:
        avant.bodyJson === null || avant.bodyJson === undefined
          ? Prisma.DbNull
          : (avant.bodyJson as Prisma.InputJsonValue),
      ...(m.dateAvant ? { updatedAt: m.dateAvant } : {}),
    },
  });
  if (rendu.count !== 1) throw new ConflitEcritureError(m.cibleId);
  if (avant.articleUpdatedAt) {
    await tx.article.update({
      where: { id: m.cibleId },
      data: { updatedAt: new Date(avant.articleUpdatedAt) },
    });
  }
  return { ok: true };
}

/** Retour arrière d'une méta (P14) : refusé si le champ a été retouché depuis l'application. */
async function annulerMeta(
  tx: TxAnnulation,
  m: {
    id: string;
    cibleId: string;
    champ: string;
    avant: unknown;
    hashApres: string | null;
    dateAvant: Date | null;
  },
  decidePar: string,
): Promise<ResultatAnnulation> {
  const valeur = (m.avant as { valeur?: unknown } | null)?.valeur;
  if (typeof valeur !== "string") return { ok: false, motif: "avant_absent" };
  const champ = m.champ as "metaTitle" | "metaDescription";
  const actuel = await tx.articleTranslation.findFirst({
    where: { articleId: m.cibleId, locale: "fr" },
    select: { body: true, metaTitle: true, metaDescription: true, updatedAt: true },
  });
  const courant = (actuel?.[champ] ?? "") as string;
  if (!actuel || !m.hashApres || hashTexte(courant) !== m.hashApres) {
    return { ok: false, motif: "conflit" };
  }
  const prise = await tx.seoModification.updateMany({
    where: { id: m.id, etat: { in: ["appliquee", "mesuree"] } },
    data: { etat: "annulee", annulePar: decidePar, annuleeLe: new Date() },
  });
  if (prise.count !== 1) return { ok: false, motif: "deja_traitee" };
  const rendu = await tx.articleTranslation.updateMany({
    where: { articleId: m.cibleId, locale: "fr", [champ]: actuel[champ] ?? null },
    data: {
      [champ]: valeur === "" ? null : valeur,
      // La date publiée ACTUELLE est conservée : une retouche du corps entre-temps ne recule pas.
      ...(actuel.updatedAt ? { updatedAt: actuel.updatedAt } : {}),
    },
  });
  if (rendu.count !== 1) throw new ConflitEcritureError(m.cibleId);
  return { ok: true };
}
