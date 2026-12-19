/**
 * V4-1 — « contre-calcul SQL indépendant » : un SQL écrit à la main, SANS le module, recalcule les
 * cumuls d'une fixture de 200 lignes (fuseaux, non soldées, dépassements, forfait) ; le résultat est
 * égal au dix-millième à `cumuls.ts`. Échoue sans `DATABASE_URL`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../../prisma/generated/client";
import { lireCumuls } from "../../../src/server/seo-pilotage/equipe/depense/cumuls";
import { nouveauClient, vider } from "./aide";

let c: PrismaClient;
beforeAll(() => {
  c = nouveauClient();
});
afterAll(async () => {
  await c.$disconnect();
});

const SQL = `
WITH p AS (SELECT
  date_trunc('day',   $1::timestamptz AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris' AS jour,
  date_trunc('week',  $1::timestamptz AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris' AS semaine,
  date_trunc('month', $1::timestamptz AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris' AS mois)
SELECT
 (SELECT ROUND(COALESCE(SUM(COALESCE(cout_usd, reserve_usd)),0) * 10000)::text FROM seo_equipe_depenses d, p
   WHERE d.compte <> 'forfait' AND d.reserve_le >= p.jour) AS jour,
 (SELECT ROUND(COALESCE(SUM(COALESCE(cout_usd, reserve_usd)),0) * 10000)::text FROM seo_equipe_depenses d, p
   WHERE d.compte <> 'forfait' AND d.reserve_le >= p.semaine) AS semaine,
 (SELECT ROUND(COALESCE(SUM(COALESCE(cout_usd, reserve_usd)),0) * 10000)::text FROM seo_equipe_depenses d, p
   WHERE d.compte <> 'forfait' AND d.reserve_le >= p.mois) AS mois,
 (SELECT ROUND(COALESCE(SUM(COALESCE(cout_usd, reserve_usd)),0) * 10000)::text FROM seo_equipe_depenses d
   WHERE d.compte <> 'forfait' AND d.semaine = '2026-S50' AND d.mode = 'secours' AND d.run_id = 'run-7'
     AND d.reserve_le >= LEAST((SELECT jour FROM p), (SELECT semaine FROM p), (SELECT mois FROM p),
                               $1::timestamptz - interval '24 hours')) AS passage`;

describe("contre-calcul SQL indépendant", () => {
  it("200 lignes (fuseaux, non soldées, dépassements, forfait) ⇒ cumuls identiques au dix-millième", async () => {
    await vider(c);
    const maintenant = new Date("2026-12-09T10:00:00Z"); // mercredi
    let graine = 42;
    const alea = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
    const comptes = ["A", "B", "C", "forfait"];
    const lignes = Array.from({ length: 200 }, (_, i) => {
      // De fin novembre à maintenant, avec des instants autour des minuits de Paris.
      const t = new Date(
        Date.UTC(2026, 10, 25) +
          Math.floor(alea() * 14.4 * 86_400_000) +
          (i % 5 === 0 ? 23 * 3_600_000 : 0),
      );
      const reserve = Math.round(alea() * 300_000) / 10_000;
      const soldee = alea() > 0.4;
      const depasse = soldee && alea() > 0.85;
      return {
        cleIdem: `fx-${i}`,
        semaine: "2026-S50",
        mode: i % 3 === 0 ? "secours" : "essai",
        compte: comptes[i % 4]!,
        reserveUsd: reserve,
        runId: i % 7 === 0 ? "run-7" : `run-${i}`,
        reserveLe: t < maintenant ? t : maintenant,
        etat: soldee ? "soldee" : "reservee",
        coutUsd: soldee ? Math.round(reserve * (depasse ? 1.08 : alea()) * 10_000) / 10_000 : null,
        depassement: depasse,
      };
    });
    await c.seoEquipeDepense.createMany({ data: lignes });

    const attendu = (await c.$queryRawUnsafe<Array<Record<string, string>>>(SQL, maintenant))[0]!;
    const obtenu = await lireCumuls(
      c,
      { semaine: "2026-S50", mode: "secours", runId: "run-7" },
      maintenant,
    );
    expect(obtenu).toEqual({
      passage: Number(attendu["passage"]),
      jour: Number(attendu["jour"]),
      semaine: Number(attendu["semaine"]),
      mois: Number(attendu["mois"]),
    });
    expect(obtenu.mois).toBeGreaterThan(obtenu.semaine - 1);
    expect(obtenu.mois).toBeGreaterThan(0);
  }, 60_000);
});
