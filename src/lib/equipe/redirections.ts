/**
 * Adresses de pages retirées (D9). Sans `server-only` : le worker peut l'importer.
 *
 * Seule une EMPREINTE à clé (HMAC-SHA256, séparation de domaine) du slug est gardée, jamais le slug,
 * le prénom ni l'identifiant de la fiche. Aucune ligne n'est jamais supprimée.
 *
 * Le secret vient uniquement de `secretEmpreinte()` (`src/lib/security/empreinte-secret.ts`).
 * Limite connue : sans secret d'empreinte dédié, il retombe sur la clé de chiffrement des données
 * personnelles ; une rotation de cette clé rendrait les anciennes redirections muettes (même limite
 * que `src/lib/security/email-hash.ts`).
 */
import { createHmac } from "node:crypto";

import { secretEmpreinte } from "@/lib/security/empreinte-secret";

export type MotifRedirection = "retrait" | "effacement" | "fin_contrat";

/** Accepte `prisma` et une transaction `tx` (types structurels, sans dépendre du client généré). */
export type ClientRedirection = {
  teamMemberRedirection: {
    findUnique(args: {
      where: { empreinte: string };
      select: { id: true };
    }): PromiseLike<{ id: string } | null>;
    createMany(args: {
      data: Array<{ empreinte: string; motif: string }>;
      skipDuplicates: boolean;
    }): PromiseLike<unknown>;
  };
};

/**
 * L'adresse de cette fiche a-t-elle déjà été en ligne ? Page publiée (`publishedAt`) OU page provisoire mise en
 * ligne. `provisoireEnLigneAt` est remis à zéro au retrait ; `provisoireGabarit`, posé à la mise en ligne et jamais
 * effacé, en garde la trace.
 */
export function aEteEnLigne(m: {
  publishedAt?: Date | null;
  provisoireEnLigneAt?: Date | null;
  provisoireGabarit?: string | null;
}): boolean {
  return Boolean(m.publishedAt || m.provisoireEnLigneAt || m.provisoireGabarit);
}

let journalDejaFait = false;

function journaliserSecretIndisponible(): void {
  if (journalDejaFait) return;
  journalDejaFait = true;
  console.error("[equipe] secret d'empreinte indisponible : redirections inactives");
}

/** Remise à zéro du « une fois » (tests). */
export function reinitialiserJournalRedirections(): void {
  journalDejaFait = false;
}

function baseStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

function tableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

/** Empreinte hexadécimale (64 caractères) du slug, ou `null` si aucun secret n'est disponible. Ne lève jamais. */
export function empreinteSlug(slug: string): string | null {
  try {
    const secret = secretEmpreinte();
    if (!secret) {
      journaliserSecretIndisponible();
      return null;
    }
    return createHmac("sha256", secret)
      .update(`equipe-slug-redirection:${slug.trim().toLowerCase()}`)
      .digest("hex");
  } catch {
    journaliserSecretIndisponible();
    return null;
  }
}

/** `true` si l'adresse a déjà été retirée ou effacée. Base stub, secret absent ou table absente : `false`. */
export async function estSlugRedirige(client: ClientRedirection, slug: string): Promise<boolean> {
  if (baseStub()) return false;
  if (!client.teamMemberRedirection) return false;
  const empreinte = empreinteSlug(slug);
  if (empreinte === null) return false;
  try {
    const ligne = await client.teamMemberRedirection.findUnique({
      where: { empreinte },
      select: { id: true },
    });
    return ligne !== null;
  } catch (e) {
    if (tableAbsente(e)) return false;
    throw e;
  }
}

/** Note l'adresse d'une page retirée. Ne lève jamais (table absente avalée). */
export async function noterRedirection(
  client: ClientRedirection,
  slug: string,
  motif: MotifRedirection,
): Promise<void> {
  const empreinte = empreinteSlug(slug);
  if (empreinte === null) return;
  if (!client.teamMemberRedirection) return;
  try {
    await client.teamMemberRedirection.createMany({
      data: [{ empreinte, motif }],
      skipDuplicates: true,
    });
  } catch (e) {
    if (tableAbsente(e)) return;
    console.error("[equipe] redirection non notée", e instanceof Error ? e.name : "erreur");
  }
}
