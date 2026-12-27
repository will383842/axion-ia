/**
 * Jeu d'essai des challenges contre un vrai Postgres : l'horloge d'essai et le vrai constat, date
 * après date, puis la semence rejouée et l'essai à blanc.
 *
 *   DATABASE_URL=postgresql://…/axion_bac_test pnpm exec vitest run \
 *     --config vitest.integration.config.ts tests/integration/apporteurs/challenges-bac-a-sable-postgres.spec.ts
 *
 * Il lui faut une base À LUI (« bac » dans son nom), sinon il est sauté. Les lignes restent : la base
 * interdit de supprimer une prime. Le déroulé date par date demande une base neuve.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Aucun message ne part : les alertes du constat sont retenues ici.
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn(async () => ({ enqueued: true })) }));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      /(^|[_-])bac([_-]|$)/i.test(base) &&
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
    vi.stubEnv("APPORTEUR_BAC_A_SABLE", "1");
    ({ prisma } = await import("@/lib/prisma"));
    bac = await import("../../../prisma/seeds/challenges-bac-a-sable");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", String(bac.PRIX_MINIMUM_ESSAI));
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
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

  /** « challenge/apporteur » → statut de la prime. */
  const statuts = async () => {
    const cle = (table: Record<string, string>, v: string) =>
      Object.keys(table).find((k) => table[k] === v)!;
    return Object.fromEntries(
      (await primes()).map((p) => [
        `${cle(bac.CHALLENGES, p.challengeId)}/${cle(bac.APPORTEURS, p.apporteurId)}`,
        p.statut,
      ]),
    );
  };

  it("date après date, le vrai constat donne les primes attendues", async (ctx) => {
    if ((await primes()).length > 0) ctx.skip();
    const { constaterChallengesAvecEtat } =
      await import("@/features/apporteurs-reseau/challenge-constat");
    const a = async (quand: Date) => {
      await bac.semerBacASable(prisma, quand);
      expect(await bac.semerBacASable(prisma, quand)).toBe(0);
      expect((await constaterChallengesAvecEtat(quand)).interrompu).toBeNull();
      return statuts();
    };
    const h = bac.HORLOGE_ESSAI;
    expect(await a(h.apresDecembre)).toEqual({});
    expect(await a(h.pendantLeMois)).toEqual({});

    const mars = {
      "mois/a": "a_valider",
      "mois/entrantDeDecembre": "a_valider",
      "mois/presente": "a_valider",
      "decembre/entrantDeDecembre": "a_valider",
    };
    expect(await a(h.lendemainDeLaFin)).toEqual(mars);

    const apres = { ...mars, "mois/a": "refusee" };
    expect(await a(h.apresLeRemboursementAvant)).toEqual(apres);
    const versee = { ...apres, "tempsFort/b": "validee" };
    expect(await a(h.apresLeVirement)).toEqual(versee);
    // Remboursée après le virement : la prime est acquise, elle ne passe plus « à reprendre ».
    expect(await a(h.apresLeRemboursementApres)).toEqual(versee);
  });

  it("rejoué : aucune ligne créée ni modifiée", async () => {
    const jusquAu = bac.HORLOGE_ESSAI.apresLeRemboursementApres;
    await bac.semerBacASable(prisma, jusquAu);
    const avant = { primes: await primes(), commissions: await commissions() };
    expect(await bac.semerBacASable(prisma, jusquAu)).toBe(0);
    expect({ primes: await primes(), commissions: await commissions() }).toEqual(avant);
  });

  it("essai à blanc : les bonnes Journées comptent, rien n'est écrit", async () => {
    const avant = { primes: await primes(), commissions: await commissions() };
    const lignes = await bac.essaiABlanc();
    const comptes = (challenge: string) =>
      Object.fromEntries(
        lignes.filter((l) => l.challenge === challenge).map((l) => [l.apporteur, l.journees]),
      );

    const vide = { a: 0, b: 0, entrantDeDecembre: 0, presente: 0, dossierEssai: 0 };
    expect(comptes("mois")).toEqual({
      a: 1,
      b: 1,
      entrantDeDecembre: 2,
      presente: 2,
      dossierEssai: 2,
    });
    expect(comptes("tempsFort")).toEqual(vide);
    expect(comptes("decembre")).toEqual({ ...vide, b: 1, entrantDeDecembre: 2 });
    expect(lignes.filter((l) => l.ecarte).map((l) => l.apporteur)).toEqual([
      "dossierEssai",
      "dossierEssai",
      "dossierEssai",
    ]);
    const factures = lignes.flatMap((l) => l.factures);
    expect(factures).not.toContain(bac.factureDe("trouvee-par-axion"));
    expect(factures).not.toContain(bac.factureDe("dec-payee-trop-tard"));

    expect({ primes: await primes(), commissions: await commissions() }).toEqual(avant);
  });
});
