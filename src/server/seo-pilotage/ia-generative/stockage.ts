/**
 * G7 · Stockage des imports « IA générative » (Google) et « AI Performance » (Bing). SANS migration :
 * une ligne `ContentGenConfig` par source, REMPLACÉE à chaque import. Un fichier identique (même
 * empreinte) n'est jamais réimporté. Une erreur de base REMONTE à l'appelant.
 * Jamais de texte de requête : voir `lecture-csv.ts`.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { lireExportIa, type ResultatLectureIa, type SourceIa } from "./lecture-csv";

export const CLES_IA: Readonly<Record<SourceIa, string>> = {
  google: "seo:ia-generative-google",
  bing: "seo:ia-generative-bing",
};

export interface ImportIaStocke {
  readonly source: SourceIa;
  readonly importeLe: string;
  readonly empreinte: string;
  readonly nbLignes: number;
  readonly nbRefusees: number;
  readonly debut: string | null;
  readonly fin: string | null;
  readonly total: { clics: number | null; impressions: number | null; citations: number | null };
  readonly parJour: ReadonlyArray<{
    jour: string;
    clics: number | null;
    impressions: number | null;
    citations: number | null;
  }>;
  readonly pages: ReadonlyArray<{
    page: string;
    clics: number | null;
    impressions: number | null;
    citations: number | null;
  }>;
}

export type ResultatImportIa =
  | { readonly issue: "fait"; readonly nbLignes: number; readonly nbRefusees: number }
  | { readonly issue: "deja_importe" }
  | {
      readonly issue: "refuse";
      readonly raison: Extract<ResultatLectureIa, { ok: false }>["raison"];
      readonly attendu?: string;
    };

export const empreinteDe = (contenu: string): string =>
  createHash("sha256").update(contenu).digest("hex");

export async function importerIa(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  source: SourceIa,
  contenu: string,
  maintenant: Date,
): Promise<ResultatImportIa> {
  const lu = lireExportIa(source, contenu);
  if (!lu.ok)
    return { issue: "refuse", raison: lu.raison, ...(lu.attendu ? { attendu: lu.attendu } : {}) };
  const empreinte = empreinteDe(contenu);
  const cle = CLES_IA[source];
  const actuel = await prisma.contentGenConfig.findUnique({
    where: { key: cle },
    select: { value: true },
  });
  const ancienne =
    actuel?.value && typeof actuel.value === "object" && !Array.isArray(actuel.value)
      ? (actuel.value as { empreinte?: unknown }).empreinte
      : undefined;
  if (ancienne === empreinte) return { issue: "deja_importe" };
  const valeur: ImportIaStocke = {
    source,
    importeLe: maintenant.toISOString(),
    empreinte,
    nbLignes: lu.nbLignes,
    nbRefusees: lu.nbRefusees,
    debut: lu.debut,
    fin: lu.fin,
    total: { ...lu.total },
    parJour: lu.parJour.map((p) => ({ ...p })),
    pages: lu.pages.map((p) => ({ ...p })),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: cle },
    update: { value: json },
    create: {
      key: cle,
      value: json,
      description:
        source === "google"
          ? "Dernier import « IA générative » de la Search Console (G7)"
          : "Dernier import « AI Performance » de Bing (G7)",
    },
  });
  return { issue: "fait", nbLignes: lu.nbLignes, nbRefusees: lu.nbRefusees };
}
