/**
 * Périmètre des soumissions — schéma de filtres et construction du `where`.
 *
 * POURQUOI CE MODULE EXISTE (2026-08-18)
 * --------------------------------------
 * Le listing et l'export CSV construisaient chacun LEUR `where`, à deux endroits
 * de `actions.ts`. Celui de l'export en avait oublié quatre clauses :
 *
 *   · `deletedAt` — il ressortait les messages mis à la CORBEILLE ;
 *   · `archivedAt` — et les archivés, que l'écran masque ;
 *   · `submittedAt` — la plage de dates de l'écran était ignorée ;
 *   · `replyStatus` — le filtre « statut réponse » aussi.
 *
 * Un commentaire de `actions.ts` disait pourtant, à propos d'un autre filtre :
 * « un CSV qui ne correspond pas à ce qu'on regarde est pire qu'un export
 * absent ». La règle était juste, elle n'était appliquée qu'une fois sur cinq.
 *
 * Deux `where` séparés divergent toujours. Il n'y en a plus qu'un.
 *
 * ⚠️ Ce fichier n'est PAS un module `"use server"` : il exporte des fonctions
 * synchrones, ce que Next.js interdit dans un fichier de Server Actions.
 */

import { z } from "zod";
import { Prisma } from "../../../prisma/generated/client";
import { FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";

/**
 * Périmètres NOMMÉS d'une vue, en plus de ses catégories (2026-09-19).
 *
 * `unifiedTypeIn` ne sait dire que « telle catégorie du formulaire ». Or la
 * catégorie « recrutement » mélange deux populations : les apporteurs
 * d'affaires (qui portent en plus `subType = candidature-commerciale`) et les
 * messages /contact d'une personne qui cherche un poste. Le périmètre les
 * sépare : « Apporteurs » ne montre que les premiers, « Autres » accueille les
 * seconds.
 *
 * 🔑 Un NOM, pas un `where` Prisma passé en paramètre : le périmètre voyage
 *    dans l'URL de l'export CSV, et `listSubmissionsAction` est un point
 *    d'entrée réseau — une clause libre y serait une lecture arbitraire offerte
 *    à qui appelle l'action. Une liste fermée ne peut dire que ce qui est prévu.
 */
export const PERIMETRES_SUBMISSIONS = ["apporteurs", "hors-apporteurs"] as const;
export type PerimetreSubmissions = (typeof PERIMETRES_SUBMISSIONS)[number];

/**
 * Le complément EXACT de `FILTRE_APPORTEUR_PRISMA` : « pas (recrutement ET
 * sous-type apporteur) ».
 *
 * 🔴 JAMAIS `NOT: FILTRE_APPORTEUR_PRISMA`. Postgres évalue
 *    `details #> '{subType}' = 'x'` à NULL quand la clé est ABSENTE, et
 *    `NOT NULL` reste NULL : la ligne sortirait des deux côtés de la négation.
 *    C'est précisément la ligne qu'on veut garder — un message /contact
 *    « recrutement », qui n'a pas de `subType`. Chaque branche nomme donc le cas
 *    absent (`AnyNull` : clé absente ou JSON null) à côté du cas différent
 *    (`not`, qui rend `<>` et ignore les absents). SQL relevé sur Postgres 16
 *    le 2026-09-19 : `(x = 'null' OR x IS NULL)` et `x <> 'valeur'`.
 */
export const FILTRE_HORS_APPORTEUR_PRISMA: Prisma.SubmissionWhereInput = {
  OR: [
    { details: { path: ["unifiedType"], equals: Prisma.AnyNull } },
    { details: { path: ["unifiedType"], not: "recrutement" } },
    { details: { path: ["subType"], equals: Prisma.AnyNull } },
    { details: { path: ["subType"], not: CANDIDATURE_COMMERCIALE_SUBTYPE } },
  ],
};

export const listSubmissionsSchema = z.object({
  type: z.enum(["audit", "implementation", "intervention", "contact", "all"]).default("all"),
  /** Filtre fin sur details.unifiedType (ex « recrutement » → onglet Commercial). */
  unifiedType: z.string().optional(),
  /**
   * Filtre multi-types sur details.unifiedType (ex onglet « Clients » = audit +
   * implementation + formation + un_a_un + devis + support_client). Prioritaire
   * sur `unifiedType` si fourni.
   */
  unifiedTypeIn: z.array(z.string()).optional(),
  /** Périmètre nommé de la vue (cf. `PERIMETRES_SUBMISSIONS`). */
  perimetre: z.enum(PERIMETRES_SUBMISSIONS).optional(),
  status: z.enum(["new", "in_progress", "processed", "archived", "all"]).default("all"),
  locale: z.enum(["fr", "en", "all"]).default("all"),
  search: z.string().optional(),
  /** ISO date YYYY-MM-DD inclusif. */
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  /**
   * Ordre de la liste. Liste FERMÉE, comme `perimetre` et pour la même raison :
   * `listSubmissionsAction` est un point d'entrée réseau, et une clause libre y
   * serait une lecture arbitraire offerte à qui appelle l'action.
   *
   * Le défaut `recent` ne change rien nulle part — seule la vue « À traiter »
   * demande `ancien`, parce qu'une liste de choses à faire se lit par le haut
   * et que le plus vieux message est celui qui a le plus attendu.
   */
  tri: z.enum(["recent", "ancien"]).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
  /**
   * Sprint Notif Infra 2026-05-26 / fix P0-2 audit 2026-05-27 — par défaut on
   * masque les submissions archivées (archivedAt non null). L'admin peut
   * activer le toggle pour les voir.
   */
  includeArchived: z.coerce.boolean().default(false),
  /**
   * Sprint Notif Infra 2026-05-26 / fix P1-2 audit 2026-05-27 — filtre
   * sur le statut réponse (computed depuis replyCount + dernière deliveryStatus).
   */
  replyStatus: z.enum(["all", "unanswered", "answered", "failed"]).default("all"),
  /**
   * Corbeille (2026-07-10) — `false` (défaut) masque les messages soft-deleted
   * (deletedAt non null). `true` = onglet « Corbeille » : n'affiche QUE les
   * soft-deleted (le filtre archivés est alors ignoré).
   */
  deleted: z.coerce.boolean().default(false),
});
export type ListSubmissionsInput = z.infer<typeof listSubmissionsSchema>;

/**
 * Traduit les filtres de l'écran en clause Prisma.
 *
 * 🔴 SEULE la recherche libre (`search`) n'est PAS ici, et c'est structurel :
 * `contactEmail` / `contactName` sont chiffrés avec un IV aléatoire, donc aucun
 * `contains` SQL ne peut matcher. Elle est appliquée EN MÉMOIRE après
 * déchiffrement, par l'appelant. Voir `matchSubmissionSearch`.
 */
export function buildSubmissionsWhere(parsed: ListSubmissionsInput): Prisma.SubmissionWhereInput {
  const where: Prisma.SubmissionWhereInput = {};

  if (parsed.type !== "all") where.type = parsed.type;

  // Filtre par catégorie (details.unifiedType en JSON Postgres). `unifiedTypeIn`
  // (onglet « Clients » = plusieurs types) → OR de equals ; sinon type unique.
  // NB : `where.OR` est libre (la recherche est filtrée en mémoire, elle ne pose
  // plus de clause OR SQL).
  if (parsed.unifiedTypeIn && parsed.unifiedTypeIn.length > 0) {
    where.OR = parsed.unifiedTypeIn.map((t) => ({
      details: { path: ["unifiedType"], equals: t },
    }));
  } else if (parsed.unifiedType) {
    where.details = { path: ["unifiedType"], equals: parsed.unifiedType };
  }

  // Le périmètre s'AJOUTE aux catégories, dans un `AND` : il ne remplace ni
  // `where.OR` (les catégories), ni `where.details` (la catégorie unique). Deux
  // clés `details` dans le même objet, la seconde écraserait la première en
  // silence et la liste « Apporteurs » redeviendrait toute la catégorie.
  if (parsed.perimetre === "apporteurs") where.AND = [FILTRE_APPORTEUR_PRISMA];
  else if (parsed.perimetre === "hors-apporteurs") where.AND = [FILTRE_HORS_APPORTEUR_PRISMA];

  if (parsed.status !== "all") where.status = parsed.status;
  if (parsed.locale !== "all") where.locale = parsed.locale;

  // Corbeille — l'onglet « Corbeille » n'affiche QUE les soft-deleted et ignore
  // le filtre archivés ; sinon on masque toujours les soft-deleted.
  if (parsed.deleted) {
    where.deletedAt = { not: null };
  } else {
    where.deletedAt = null;
    if (!parsed.includeArchived) where.archivedAt = null;
  }

  // Statut réponse. « answered » = replyCount > 0, « failed » = au moins une
  // reply en échec.
  //
  // 🔴 2026-09-21 — « unanswered » LISAIT `needsAttention`, ET N'ÉTAIT DONC PAS
  // LE CONTRAIRE D'« answered ». Une fiche à laquelle personne n'a répondu mais
  // dont on a levé l'attention (« marquer comme lu ») sortait des DEUX filtres :
  // absente de « sans réponse » parce que lue, absente de « répondu » parce que
  // sans réponse. Elle n'existait sous aucun des deux.
  //
  // 🔑 Le dépôt avait déjà tranché ailleurs, avec son raisonnement écrit :
  // `admin-inbox/counters.ts` explique qu'il a REFUSÉ `needsAttention` pour le
  // badge de la barre latérale, parce qu'« un message dont on a levé l'attention
  // sans y répondre comptait dans la liste et pas dans le badge ». Le même
  // arbitrage n'avait jamais été reporté ici. Il l'est.
  //
  // Conséquence voulue : la tuile d'accueil « apporteurs en attente », le badge
  // de la barre latérale et ce filtre comptent enfin la même chose — et le
  // chiffre de l'accueil se REPRODUIT en ouvrant la liste.
  if (parsed.replyStatus === "unanswered") {
    // ⚠️ `replyCount` SEUL ne suffit pas, et l'oubli se voyait à l'accueil : une
    // fiche marquée « traité » sans réponse écrite restait dans ce filtre, alors
    // que la tuile « apporteurs en attente » l'excluait. Le chiffre de l'accueil
    // annonçait alors zéro en ouvrant une liste qui montrait une ligne.
    //
    // 🔑 La définition de la maison pour « reste à faire » est écrite dans
    // `admin-inbox/counters.ts` : `replyCount === 0` ET un statut qui n'est ni
    // `processed` ni `archived`. C'est elle, et elle seule, dans les TROIS
    // endroits — badge de la barre latérale, ce filtre, tuile d'accueil.
    where.replyCount = 0;
    where.status = { notIn: ["processed", "archived"] };
  } else if (parsed.replyStatus === "answered") {
    where.replyCount = { gt: 0 };
  } else if (parsed.replyStatus === "failed") {
    where.replies = { some: { deliveryStatus: { in: ["failed", "bounced"] } } };
  }

  if (parsed.dateFrom || parsed.dateTo) {
    const plage: { gte?: Date; lte?: Date } = {};
    if (parsed.dateFrom) plage.gte = new Date(parsed.dateFrom);
    if (parsed.dateTo) {
      const to = new Date(parsed.dateTo);
      // Borne INCLUSIVE : « jusqu'au 31 » doit garder le 31 en entier.
      to.setUTCHours(23, 59, 59, 999);
      plage.lte = to;
    }
    where.submittedAt = plage;
  }

  return where;
}

/** Terme de recherche normalisé, ou `null` si trop court pour être utile. */
export function normalizeSearch(search: string | undefined): string | null {
  const s = search?.trim().toLowerCase();
  return s && s.length >= 2 ? s : null;
}

/**
 * Recherche libre, appliquée APRÈS déchiffrement (cf. `buildSubmissionsWhere`).
 * Partagée par le listing et l'export : sans elle, exporter depuis un écran
 * filtré par nom ramenait toute la boîte.
 */
export function matchSubmissionSearch(
  row: {
    contactEmail: string | null;
    contactName: string | null;
    companyName: string | null;
    contactPhone: string | null;
  },
  terme: string,
): boolean {
  return (
    (row.contactEmail ?? "").toLowerCase().includes(terme) ||
    (row.contactName ?? "").toLowerCase().includes(terme) ||
    (row.companyName ?? "").toLowerCase().includes(terme) ||
    memeTelephone(row.contactPhone, terme)
  );
}

/** `06 39 98`, `+33 6 39 98` et `0033639…` trouvent le même numéro ; au moins quatre chiffres. */
function memeTelephone(telephone: string | null, terme: string): boolean {
  if (!telephone || !/^[+\d\s().-]+$/.test(terme)) return false;
  const cherche = terme.replace(/\D/g, "").replace(/^0+/, "");
  return cherche.length >= 4 && telephone.replace(/\D/g, "").includes(cherche);
}

/**
 * Périmètre consigné au journal RGPD (`activity_logs.action = 'submission.exported'`).
 *
 * Il doit décrire ce qui a RÉELLEMENT été exporté : il ne portait que trois
 * champs sur onze, ce qui rendait le journal incapable de dire de quel extrait
 * une demande d'accès avait fait l'objet.
 */
export function exportedScope(parsed: ListSubmissionsInput): Record<string, unknown> {
  return {
    type: parsed.type,
    status: parsed.status,
    locale: parsed.locale,
    replyStatus: parsed.replyStatus,
    deleted: parsed.deleted,
    includeArchived: parsed.includeArchived,
    ...(parsed.unifiedType ? { unifiedType: parsed.unifiedType } : {}),
    ...(parsed.unifiedTypeIn?.length ? { unifiedTypeIn: parsed.unifiedTypeIn } : {}),
    ...(parsed.perimetre ? { perimetre: parsed.perimetre } : {}),
    ...(parsed.dateFrom ? { dateFrom: parsed.dateFrom } : {}),
    ...(parsed.dateTo ? { dateTo: parsed.dateTo } : {}),
    // 🔴 Le TERME de recherche n'est jamais consigné : un opérateur cherche par
    // adresse e-mail, et `activity_logs` est justement l'endroit où ce dépôt
    // s'interdit de réintroduire une PII en clair (cf. `hashEmailForAudit`).
    // Savoir QU'UNE recherche restreignait l'extrait suffit à l'audit.
    ...(normalizeSearch(parsed.search) ? { rechercheAppliquee: true } : {}),
  };
}
