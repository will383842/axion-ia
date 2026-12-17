/**
 * SQL canonique des cumuls de dépenses de l'équipe (L6) : la SEULE requête `FROM seo_equipe_depenses`
 * avec `SUM` de la garde. Périodes à l'heure de Paris (`periodes-paris.ts`).
 *
 * Montant compté d'une ligne : `cout_usd` s'il est connu, sinon `reserve_usd` — une réservation
 * jamais soldée compte donc AU MAXIMUM, sans limite de temps (rien ne « libère » de l'argent à tort).
 * Le compte `forfait` (Max, 0 $) ne compte dans aucun plafond. Rendu en DIX-MILLIÈMES entiers.
 */
import { Prisma, type PrismaClient } from "../../../../../prisma/generated/client";
import { periodesDepenses } from "../../lecture-unique/periodes-paris";
import type { Cumuls } from "./decider";

export type ClientCumuls = Pick<PrismaClient, "$queryRaw">;

export interface ContextePassage {
  /** Semaine du verrou, ex. 2026-S50. */
  semaine: string;
  mode: string;
  runId: string | null;
}

export async function lireCumuls(
  client: ClientCumuls,
  ctx: ContextePassage,
  maintenant: Date = new Date(),
): Promise<Cumuls> {
  const p = periodesDepenses(maintenant);
  // Un passage dure des heures : ses lignes sont cherchées sur 24 h au plus, même s'il enjambe un minuit.
  const bas = new Date(
    Math.min(
      p.debutMois.getTime(),
      p.debutSemaine.getTime(),
      p.debutJour.getTime(),
      maintenant.getTime() - 24 * 3_600_000,
    ),
  );
  const lignes = await client.$queryRaw<
    Array<{
      passage: string | null;
      jour: string | null;
      semaine: string | null;
      mois: string | null;
    }>
  >(Prisma.sql`
    SELECT
      COALESCE(ROUND(SUM(CASE WHEN cout_usd IS NOT NULL THEN cout_usd ELSE reserve_usd END)
        FILTER (WHERE semaine = ${ctx.semaine} AND mode = ${ctx.mode}
                AND run_id IS NOT DISTINCT FROM ${ctx.runId}::text) * 10000), 0)::text AS passage,
      COALESCE(ROUND(SUM(CASE WHEN cout_usd IS NOT NULL THEN cout_usd ELSE reserve_usd END)
        FILTER (WHERE reserve_le >= ${p.debutJour}) * 10000), 0)::text AS jour,
      COALESCE(ROUND(SUM(CASE WHEN cout_usd IS NOT NULL THEN cout_usd ELSE reserve_usd END)
        FILTER (WHERE reserve_le >= ${p.debutSemaine}) * 10000), 0)::text AS semaine,
      COALESCE(ROUND(SUM(CASE WHEN cout_usd IS NOT NULL THEN cout_usd ELSE reserve_usd END)
        FILTER (WHERE reserve_le >= ${p.debutMois}) * 10000), 0)::text AS mois
    FROM seo_equipe_depenses
    WHERE compte <> 'forfait' AND reserve_le >= ${bas}`);
  const l = lignes[0];
  const n = (v: string | null | undefined) => {
    const x = Number(v ?? "0");
    if (!Number.isSafeInteger(x) || x < 0) throw new Error("cumul de dépenses illisible");
    return x;
  };
  return { passage: n(l?.passage), jour: n(l?.jour), semaine: n(l?.semaine), mois: n(l?.mois) };
}
