// Contenus « à fournir » de la page fondateur (`/fr/equipe/williams`) : INTERFACE MINIMALE ISOLÉE.
//
// ⚠️ Provisoire (lot L3 du plan F1·F2·F3). Le lot L2 (`pc/f-fondateur-ssot`) livre le schéma de
// référence (`src/lib/equipe/fondateur/champs.ts`), l'écran console et l'action d'écriture ; il
// n'était pas fusionné quand L3 a été écrit. Ce fichier LIT seulement la même clé `SiteSetting`
// (`equipe.fondateur.contenu`) avec les champs du plan (§ 1) ; quand L2 arrive, il remplace ce
// fichier et `PageFondateur` change d'import, rien d'autre.
//
// Sûreté : build (stub.invalid), clé absente, valeur illisible ou hors schéma, erreur de base =
// objet VIDE. Un bloc vide n'est jamais affiché, et n'entre jamais au JSON-LD.
// Aucun `server-only` ni `next/*` : testable sans Next.

import { z } from "zod";

import { prisma } from "@/lib/prisma";

export const CLE_CONTENU_FONDATEUR = "equipe.fondateur.contenu";

const texte = (max: number) => z.string().trim().min(1).max(max);

/** Date ISO courte (AAAA-MM-JJ) : seule forme acceptée pour une date montrée au public. */
const dateCourte = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const urlHttps = z
  .string()
  .url()
  .refine((u) => u.startsWith("https://"), "https seulement");

export const schemaContenuFondateur = z
  .object({
    parcours: z
      .array(
        z
          .object({
            periode: texte(40),
            fonction: texte(120),
            effectifMax: z.number().int().positive().max(100_000).optional(),
            international: z.boolean().optional(),
          })
          .strict(),
      )
      .max(12)
      .optional(),
    declic: texte(600).optional(),
    citations: z
      .array(z.object({ texte: texte(300), date: dateCourte, contexte: texte(120) }).strict())
      .max(5)
      .optional(),
    refus: z.array(texte(200)).max(3).optional(),
    cas: z
      .array(
        z
          .object({
            titre: texte(120),
            avant: texte(200),
            apres: texte(200),
            /** Date de l'accord écrit du client : sans elle, le cas n'est pas publiable. */
            accordClient: dateCourte,
          })
          .strict(),
      )
      .max(3)
      .optional(),
    medias: z
      .array(z.object({ titre: texte(160), url: urlHttps }).strict())
      .max(10)
      .optional(),
    certifications: z
      .array(z.object({ nom: texte(120), statut: z.enum(["obtenue", "en_cours"]) }).strict())
      .max(6)
      .optional(),
    sameAsPlus: z.array(urlHttps).max(6).optional(),
    photoHeros: z
      .object({
        fichier: z.string().regex(/^\/[a-z0-9/_.-]+\.(avif|webp|jpg|jpeg|png)$/),
        alt: texte(160),
      })
      .strict()
      .optional(),
    effectifs: z
      .object({
        membres: z.number().int().positive().optional(),
        roles: z.number().int().positive().optional(),
        regions: z.number().int().positive().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type ContenuFondateur = z.infer<typeof schemaContenuFondateur>;

export interface LectureContenuFondateur {
  contenu: ContenuFondateur;
  /** `updatedAt` de la ligne : entre dans `dateModified` (JSON-LD = date visible = lastmod). */
  majLe: Date | null;
}

export const CONTENU_VIDE: LectureContenuFondateur = { contenu: {}, majLe: null };

/** Analyse tolérante : hors schéma = objet vide (jamais un contenu à moitié validé). */
export function analyserContenuFondateur(valeur: unknown): ContenuFondateur {
  const r = schemaContenuFondateur.safeParse(valeur);
  return r.success ? r.data : {};
}

type Db = Pick<typeof prisma, "siteSetting">;

export async function lireContenuFondateur(db: Db = prisma): Promise<LectureContenuFondateur> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return CONTENU_VIDE;
  try {
    const ligne = await db.siteSetting.findUnique({
      where: { key: CLE_CONTENU_FONDATEUR },
      select: { value: true, updatedAt: true },
    });
    if (!ligne) return CONTENU_VIDE;
    const contenu = analyserContenuFondateur(ligne.value);
    return { contenu, majLe: Object.keys(contenu).length > 0 ? (ligne.updatedAt ?? null) : null };
  } catch {
    return CONTENU_VIDE;
  }
}
