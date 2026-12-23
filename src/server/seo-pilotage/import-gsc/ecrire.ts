/**
 * Import GSC (V2-5) : écriture. UNE transaction : journal d'import, séries quotidiennes par motif,
 * adresses de l'inventaire. Idempotent : un fichier déjà importé (même empreinte) n'écrit RIEN.
 *
 * Table absente (fenêtre « deux conteneurs ») : « indisponible », jamais une erreur 500.
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";
import { normaliserAdresseCsv } from "./adresse-csv";
import type { FichierCsv, LectureExport } from "./lecture";

export const TAILLE_LOT = 500;

export type IssueImport =
  | {
      readonly issue: "fait";
      readonly statut: "fait" | "partiel";
      readonly lignes: number;
      readonly refusees: number;
    }
  | { readonly issue: "deja_importe" }
  | { readonly issue: "indisponible" };

/** ~340 upserts à la suite + 4 lots d'adresses : le délai par défaut de Prisma (5 s) ne suffit pas. */
export const DELAI_TRANSACTION = { timeout: 30_000, maxWait: 10_000 } as const;

export type PrismaImport = Pick<PrismaClient, "$transaction">;

/** sha256 du contenu, indépendant de l'ordre des fichiers : un même dépôt n'est jamais importé deux fois. */
export function empreinteDepot(fichiers: ReadonlyArray<FichierCsv>): string {
  const h = createHash("sha256");
  for (const t of fichiers.map((f) => f.texte).sort()) h.update(t).update("\0");
  return h.digest("hex");
}

const lots = <T>(l: ReadonlyArray<T>, n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < l.length; i += n) out.push(l.slice(i, i + n));
  return out;
};

const jourDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

export interface OptionsEcriture {
  readonly empreinte: string;
  /** Jour de l'export (`YYYY-MM-DD`, heure de Paris) : date du tableau des raisons. */
  readonly jour: string;
  readonly importePar?: string | null;
}

export async function ecrireImport(
  prisma: PrismaImport,
  lecture: LectureExport,
  o: OptionsEcriture,
): Promise<IssueImport> {
  const adresses = new Map<string, { adresse: string; chemin: string }>();
  let refusees = 0;
  for (const a of lecture.adresses) {
    const n = normaliserAdresseCsv(a.adresse);
    if (n) adresses.set(n.adresse, n);
    else refusees += 1;
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const existe = await tx.seoImportGsc.findUnique({ where: { empreinte: o.empreinte } });
      if (existe) return { issue: "deja_importe" } as const;

      const statut = refusees > 0 ? "partiel" : "fait";
      await tx.seoImportGsc.create({
        data: {
          type: lecture.type,
          motif: lecture.enrichi ? `enrichi:${lecture.enrichi}` : (lecture.motif ?? null),
          empreinte: o.empreinte,
          nbLignes:
            lecture.adresses.length +
            lecture.serie.length +
            (lecture.raisons?.length ?? 0) +
            (lecture.problemes?.length ?? 0),
          nbRefusees: refusees,
          statut,
          // Des compteurs seulement : jamais une adresse.
          detail: {
            points: lecture.serie.length,
            adresses: adresses.size,
            raisons: lecture.raisons?.length ?? 0,
          },
          importePar: o.importePar ?? null,
        },
      });

      // Séries quotidiennes (le CSV de Google ne donne que des totaux : famille = "").
      const motifs: Array<{ date: string; motif: string; nombre: number }> = [
        ...lecture.serie.map((p) => ({
          date: p.date,
          motif: lecture.enrichi
            ? `enrichi:${lecture.enrichi}:${p.cle ?? "inconnu"}`
            : (p.cle ?? lecture.motif ?? "inconnu"),
          nombre: p.nombre,
        })),
        ...(lecture.raisons ?? []).map((r) => ({ date: o.jour, motif: r.motif, nombre: r.pages })),
        // N12 : le tableau des problèmes (texte de Google, aucune adresse ni personne).
        ...(lecture.problemes ?? []).map((r) => ({
          date: o.jour,
          motif: `enrichi:${lecture.enrichi}:probleme:${r.probleme
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")}`.slice(0, 120), // colonne VarChar(120)
          nombre: r.elements,
        })),
      ];
      for (const m of motifs) {
        await tx.seoMotifJour.upsert({
          where: {
            date_source_motif_famille: {
              date: jourDate(m.date),
              source: "csv",
              motif: m.motif.slice(0, 120),
              famille: "",
            },
          },
          create: {
            date: jourDate(m.date),
            source: "csv",
            motif: m.motif.slice(0, 120),
            famille: "",
            nombre: m.nombre,
          },
          update: { nombre: m.nombre },
        });
      }

      // Inventaire : les adresses du motif, avec le motif et le jour de l'export.
      const liste = [...adresses.values()];
      const motifCsv = lecture.motif ? lecture.motif.slice(0, 200) : null;
      for (const lot of lots(liste, TAILLE_LOT)) {
        await tx.seoUrlConnue.createMany({
          data: lot.map((a) => ({ adresse: a.adresse, chemin: a.chemin })),
          skipDuplicates: true,
        });
        await tx.seoUrlConnue.updateMany({
          where: { adresse: { in: lot.map((a) => a.adresse) } },
          data: { motifCsv, csvLe: jourDate(o.jour), vuCsvLe: jourDate(o.jour) },
        });
      }
      return { issue: "fait", statut, lignes: motifs.length + liste.length, refusees } as const;
    }, DELAI_TRANSACTION);
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "indisponible" };
    throw e;
  }
}
