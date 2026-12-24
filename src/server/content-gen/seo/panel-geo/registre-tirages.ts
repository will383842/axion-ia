/**
 * Panel IA v2 (P-ia-5) : registre des tirages PARTIS, une ligne `ContentGenConfig` par mois
 * (`seo:geo-tirages:AAAA-MM`). Sans migration, sans texte de réponse.
 *
 * Pourquoi : la ligne de mesure n'est écrite qu'après la réponse. Un appel payé dont l'écriture échoue
 * (ou dont le worker meurt) ne laissait aucune trace et était reposé un autre jour. Le tirage est donc
 * inscrit AVANT l'appel, sous verrou : deux workers ou un rejeu ne le prennent qu'une fois.
 */
import type { Prisma, PrismaClient } from "../../../../../prisma/generated/client";
import { TIRAGES_PAR_MOIS, type TirageFait } from "./tirages";

export const PREFIXE_TIRAGES = "seo:geo-tirages:";
const CLE_VERROU = "seo_geo_tirages";

type Base = Pick<PrismaClient, "contentGenConfig" | "geoPanelReponse">;
export interface TirageParti extends TirageFait {
  readonly moteur: string;
}

const cle = (jour: string): string => `${PREFIXE_TIRAGES}${jour.slice(0, 7)}`;

/** Absent : aucun tirage. Présent mais illisible : erreur, jamais « aucun tirage ». */
function lireValeur(valeur: unknown): TirageParti[] {
  const l = (valeur as { tirages?: unknown } | null)?.tirages;
  if (!Array.isArray(l)) throw new Error("geo_tirages_registre_illisible");
  return l as TirageParti[];
}

/**
 * Tirages du mois de `jour`, jusqu'à `jour` : mesures écrites ET appels partis, sans doublon. Toutes
 * versions de la liste confondues : un identifiant de question n'est jamais réutilisé.
 * Lit les deux colonnes de la v2 : si la migration manque, l'erreur tombe ici, avant toute dépense.
 */
export async function lireTiragesDuMois(prisma: Base, jour: string): Promise<TirageParti[]> {
  const lignes = await prisma.geoPanelReponse.findMany({
    where: {
      date: {
        gte: new Date(`${jour.slice(0, 7)}-01T00:00:00Z`),
        lte: new Date(`${jour}T00:00:00Z`),
      },
    },
    select: { questionId: true, moteur: true, date: true, marqueCitee: true, faitsExacts: true },
  });
  const registre = await prisma.contentGenConfig.findUnique({
    where: { key: cle(jour) },
    select: { value: true },
  });
  const tous = new Map<string, TirageParti>();
  for (const t of [
    ...lignes.map((l) => ({
      questionId: l.questionId,
      moteur: l.moteur,
      jour: l.date.toISOString().slice(0, 10),
    })),
    ...(registre ? lireValeur(registre.value) : []),
  ])
    tous.set(`${t.questionId}|${t.moteur}|${t.jour}`, t);
  return [...tous.values()];
}

/** Inscrit le tirage avant l'appel. `false` : déjà pris aujourd'hui, ou trois tirages dans le mois. */
export async function prendreTirage(
  prisma: Pick<PrismaClient, "$transaction">,
  t: TirageParti,
): Promise<boolean> {
  return prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CLE_VERROU}))`;
      const deja = (await lireTiragesDuMois(tx, t.jour)).filter(
        (x) => x.questionId === t.questionId && x.moteur === t.moteur,
      );
      if (deja.length >= TIRAGES_PAR_MOIS || deja.some((x) => x.jour === t.jour)) return false;
      const key = cle(t.jour);
      const actuel = await tx.contentGenConfig.findUnique({
        where: { key },
        select: { value: true },
      });
      const tirages = [
        ...(actuel ? lireValeur(actuel.value) : []),
        { questionId: t.questionId, moteur: t.moteur, jour: t.jour },
      ].map((x) => ({ ...x }));
      await tx.contentGenConfig.upsert({
        where: { key },
        update: { value: { tirages } },
        create: {
          key,
          value: { tirages },
          description: "Panel IA v2 : appels partis dans le mois (P-ia-5), sans texte",
        },
        select: { id: true },
      });
      return true;
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}
