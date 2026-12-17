/** V4-1 — 10 réservations parallèles de MÊME `cle_idem` ⇒ UNE ligne, le même id. Échoue sans base. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../../prisma/generated/client";
import { reserver } from "../../../src/server/seo-pilotage/equipe/depense/reserver";
import { nouveauClient, vider } from "./aide";

let clients: PrismaClient[] = [];
beforeAll(() => {
  clients = Array.from({ length: 10 }, nouveauClient);
});
afterAll(async () => {
  await Promise.all(clients.map((c) => c.$disconnect()));
});

describe("idempotence sur le vrai Postgres", () => {
  it("10 réservations parallèles avec la MÊME cle_idem ⇒ 1 ligne, 1 id", async () => {
    await vider(clients[0]!);
    const r = await Promise.all(
      clients.map((c) =>
        reserver(c, {
          cleIdem: "777-1-A",
          semaine: "2026-S50",
          mode: "secours",
          compte: "A",
          demandeUsd: 30,
          runId: "777",
          plafonds: { passage: 30, jour: 30, semaine: 35, mois: 80 }, // valeurs de test
        }),
      ),
    );
    expect(r.every((x) => x.ok)).toBe(true);
    expect(new Set(r.map((x) => (x.ok ? x.id : ""))).size).toBe(1);
    expect(r.filter((x) => x.ok && !x.rejoue)).toHaveLength(1);
    expect(await clients[0]!.seoEquipeDepense.count()).toBe(1);
  }, 60_000);
});
