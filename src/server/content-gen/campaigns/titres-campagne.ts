// Liste de titres d'une campagne, rangée dans `ContentGenConfig` sous `campagne_titres:<id>`.
// ⚠️ Importé par un WORKER (tsx, hors de Next) : ni `server-only` ni next-auth, ni dans ses
// dépendances.

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { poidsBlogFromTitreSeul, type EtatTitres, type ListeTitres } from "./titres-regles";

export * from "./titres-regles";

const LONGUEUR_MAX_TITRE = 200;

export const cleTitres = (id: string): string => `campagne_titres:${id}`;

const VALEUR = z.object({
  version: z.literal(1),
  offre: z.string().nullable(),
  titres: z.array(z.string().transform((t) => t.slice(0, LONGUEUR_MAX_TITRE))),
});

/** Erreur de base : LEVÉE (l'appelant échoue fermé). */
export async function lireEtatTitres(
  id: string,
  db: Pick<typeof prisma, "contentGenConfig"> = prisma,
): Promise<EtatTitres> {
  const ligne = await db.contentGenConfig.findUnique({ where: { key: cleTitres(id) } });
  if (!ligne) return { etat: "absente" };
  const r = VALEUR.safeParse(ligne.value);
  return r.success
    ? { etat: "ok", liste: { offre: r.data.offre, titres: r.data.titres } }
    : { etat: "invalide" };
}

/** `null` : liste absente ou mal formée. */
export async function lireTitres(
  id: string,
  db: Pick<typeof prisma, "contentGenConfig"> = prisma,
): Promise<ListeTitres | null> {
  const e = await lireEtatTitres(id, db);
  return e.etat === "ok" ? e.liste : null;
}

/** Vrai si la campagne a une clé de titres (même mal formée). */
export async function estCampagneATitres(
  c: { readonly id: string; readonly contentTypeWeights: unknown },
  db: Pick<typeof prisma, "contentGenConfig"> = prisma,
): Promise<boolean> {
  return poidsBlogFromTitreSeul(c) && (await lireEtatTitres(c.id, db)).etat !== "absente";
}

/** Écrit la liste. `db` = la transaction qui écrit aussi le total de la campagne. */
export async function ecrireTitres(
  db: Pick<typeof prisma, "contentGenConfig">,
  id: string,
  liste: ListeTitres,
  auteur: string,
): Promise<void> {
  const value = { version: 1, offre: liste.offre, titres: [...liste.titres] };
  await db.contentGenConfig.upsert({
    where: { key: cleTitres(id) },
    create: { key: cleTitres(id), value, updatedBy: auteur },
    update: { value, updatedBy: auteur },
  });
}
