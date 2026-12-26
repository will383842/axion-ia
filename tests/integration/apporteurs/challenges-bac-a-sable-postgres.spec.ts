/**
 * Jeu d'essai des challenges : rejoué deux fois contre un vrai Postgres, puis essai à blanc.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts \
 *     tests/integration/apporteurs/challenges-bac-a-sable-postgres.spec.ts
 *
 * Sans base jetable, il est sauté. Les lignes restent : la base interdit de supprimer une prime.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("jeu d'essai des challenges sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let bac: typeof import("../../../prisma/seeds/challenges-bac-a-sable");

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    bac = await import("../../../prisma/seeds/challenges-bac-a-sable");
    await bac.semerBacASable(prisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  const primes = () =>
    prisma.challengePrime.findMany({
      where: { challengeId: { in: Object.values(bac.CHALLENGES) } },
      orderBy: { id: "asc" },
    });
  const commissions = () =>
    prisma.commissionApporteur.findMany({
      where: { apporteurId: { in: Object.values(bac.APPORTEURS) } },
      orderBy: { id: "asc" },
    });

  it("rejoué : aucune ligne créée, aucun doublon", async () => {
    const avant = await commissions();
    expect(await bac.semerBacASable(prisma)).toBe(0);
    expect(await commissions()).toEqual(avant);
    expect(await primes()).toHaveLength(1);
  });

  it("essai à blanc : les bonnes Journées comptent, rien n'est écrit", async () => {
    const avant = { primes: await primes(), commissions: await commissions() };
    const lignes = await bac.essaiABlanc();
    const lire = (challenge: string, apporteur: string) =>
      lignes.find((l) => l.challenge === challenge && l.apporteur === apporteur)!;

    const a = lire("mois", "a");
    expect(a.factures).toContain(bac.factureDe("a-deux"));
    expect(a.factures).not.toContain(bac.factureDe("a-remboursee-avant"));
    expect(lire("mois", "b").journees).toBe(1);
    expect(lire("mois", "entrantDeDecembre").journees).toBe(2);
    expect(lire("mois", "presente").journees).toBe(1);
    expect(lignes.flatMap((l) => l.factures)).not.toContain(bac.factureDe("trouvee-par-axion"));
    // Prime déjà versée, Journée remboursée ensuite : le recompte retombe à zéro.
    expect(lire("tempsFort", "b").journees).toBe(0);

    expect({ primes: await primes(), commissions: await commissions() }).toEqual(avant);
  });
});
