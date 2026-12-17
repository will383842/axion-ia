/**
 * V4-1 — « jamais de dépassement, même en concurrence » sur un VRAI Postgres. 20 clients Prisma
 * distincts (vraies connexions) réservent en même temps ; la somme accordée ne dépasse jamais le
 * plafond, au dix-millième. Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../../prisma/generated/client";
import { reserver } from "../../../src/server/seo-pilotage/equipe/depense/reserver";
import { solder } from "../../../src/server/seo-pilotage/equipe/depense/solder";
import { nouveauClient, vider } from "./aide";

const LARGE = { passage: 1000, jour: 1000, semaine: 1000, mois: 1000 };
let clients: PrismaClient[] = [];
let sonde: PrismaClient;

beforeAll(() => {
  clients = Array.from({ length: 20 }, nouveauClient);
  sonde = nouveauClient();
});
afterAll(async () => {
  await Promise.all([...clients, sonde].map((c) => c.$disconnect()));
});

async function sommeComptee(): Promise<number> {
  const l = await sonde.seoEquipeDepense.findMany({ where: { compte: { not: "forfait" } } });
  return l.reduce((s, x) => s + Number(x.coutUsd ?? x.reserveUsd), 0);
}

const rafale = (n: number, demande: number, plafonds: typeof LARGE, tour: number, cle = "r") =>
  Promise.all(
    Array.from({ length: n }, (_, i) =>
      reserver(clients[i % clients.length]!, {
        cleIdem: `${cle}-${tour}-${i}`,
        semaine: "2026-S50",
        mode: "essai",
        compte: "A",
        demandeUsd: demande,
        runId: `${cle}-${tour}-${i}`, // un passage par demande : seul le plafond du mois borne
        plafonds,
      }),
    ),
  );

describe("concurrence sur le vrai Postgres", () => {
  it("20 réservations simultanées de 10 $, plafond mois 130 $ ⇒ exactement 13 accordées, Σ ≤ 130 — 50 fois", async () => {
    for (let tour = 0; tour < 50; tour++) {
      await vider(sonde);
      const r = await rafale(20, 10, { ...LARGE, mois: 130 }, tour);
      const accordees = r.filter((x) => x.ok);
      expect(accordees).toHaveLength(13);
      const somme = await sommeComptee();
      expect(somme).toBeLessThanOrEqual(130);
      expect(somme).toBe(130);
    }
  }, 300_000);

  it("plafonds jour 18 / semaine 22 / mois 47 mélangés (valeurs de test) ⇒ jamais plus de 18 $ le même jour", async () => {
    for (let tour = 0; tour < 10; tour++) {
      await vider(sonde);
      await rafale(20, 10, { passage: 18, jour: 18, semaine: 22, mois: 47 }, tour, "m");
      expect(await sommeComptee()).toBeLessThanOrEqual(18);
    }
  }, 120_000);

  it("plafond du passage : 20 comptes d'un MÊME run ⇒ Σ ≤ 18 $", async () => {
    await vider(sonde);
    const r = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        reserver(clients[i]!, {
          cleIdem: `p-${i}`,
          semaine: "2026-S50",
          mode: "secours",
          compte: "B",
          demandeUsd: 5,
          runId: "meme-run",
          plafonds: { ...LARGE, passage: 18 },
        }),
      ),
    );
    expect(r.filter((x) => x.ok)).toHaveLength(3); // pleine, pleine, partielle (le reste dépasse le minimum utile)
    expect(await sommeComptee()).toBe(18);
  }, 60_000);

  it("10 réservations + 10 soldes entremêlés : un solde au réel ne fait jamais dépasser le plafond du mois", async () => {
    await vider(sonde);
    const premieres = await rafale(10, 10, { ...LARGE, mois: 130 }, 0, "e");
    const ids = premieres.flatMap((x) => (x.ok ? [x.id] : []));
    const mix = await Promise.all([
      ...ids.map((id, i) =>
        solder(clients[i]!, { id, sortie: { total_cost_usd: 4 } }, async () => ({
          connu: () => false,
          calcul: () => 0,
        })),
      ),
      ...Array.from({ length: 10 }, (_, i) =>
        reserver(clients[10 + i]!, {
          cleIdem: `e2-${i}`,
          semaine: "2026-S50",
          mode: "essai",
          compte: "A",
          demandeUsd: 10,
          runId: `e2-${i}`,
          plafonds: { ...LARGE, mois: 130 },
        }),
      ),
    ]);
    expect(mix).toHaveLength(ids.length + 10);
    expect(await sommeComptee()).toBeLessThanOrEqual(130);
  }, 60_000);
});
