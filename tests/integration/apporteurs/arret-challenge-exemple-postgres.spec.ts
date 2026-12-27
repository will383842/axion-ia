/**
 * Une prime à plusieurs niveaux contre un vrai Postgres : premier versement, compléments, doubles clics,
 * remboursement, erreur sur une personne. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/arret-challenge-exemple-postgres.spec.ts
 *
 * Challenges, niveaux, primes, versements, factures, devis et commissions sont réels ; seuls le registre
 * public, le contrat qui prévoit les primes, la session et les e-mails sont simulés. Sème ses propres
 * lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as string[] }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.alertes.push(a.code);
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));

// Le circuit de paiement des lots n'est pas prêt : l'interrupteur est simulé pour le parcours d'un lot.
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => true,
}));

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

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";

const J = (s: string) => new Date(s);
describe.skipIf(!jetable)("exemple de Will : 150 € pour 2 Journées, arrêt le 15", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let susp: typeof import("@/features/apporteurs-reseau/challenge-suspension");
  const clientId = randomUUID();
  let jan = "",
    fev = "";
  const apporteurs: string[] = [];
  const challenges: string[] = [];
  const app = async () => {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "123456789",
        signeParSocieteAt: J("2026-01-02T10:00:00Z"),
      },
    });
    return id;
  };
  const cmd = async (
    apporteurId: string,
    journees: number,
    emise: string,
    payee: string | null,
  ) => {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const x = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${x}`,
        clientId,
        lignes,
        montantTotalHtCents: 100_000 * journees,
        mentionTva: "TVA 20 %",
        dateValidite: J("2027-06-01"),
        journeeIa: true,
      },
    });
    const f = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${x}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000 * journees,
        statut: payee ? "payee" : "emise",
        emiseAt: J(emise),
        paidAt: payee ? J(payee) : null,
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Essai",
        montantTvaCents: 20_000 * journees,
        montantTtcCents: 120_000 * journees,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: f.id,
        activite: "formation",
        factureHtCents: 100_000 * journees,
        montantCents: 10_000,
        statut: "due",
      },
    });
    return f.id;
  };
  const chal = async (debut: string, fin: string, limite: string, paliers: [number, number][]) => {
    const id = randomUUID();
    challenges.push(id);
    const base = {
      titre: "Essai",
      debutLe: debut,
      finLe: fin,
      paiementJusquAu: limite,
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: paliers[0]![0],
      primeHtCents: paliers[0]![1],
      reglement: "Règlement d'essai.",
    };
    const reglementSha256 = (empreinteChallenge as (a: unknown, b: unknown) => string)(
      base,
      paliers.map(([seuil, montantHtCents], i) => ({ marche: i + 1, seuil, montantHtCents })),
    );
    await prisma.challengeApporteur.create({
      data: {
        ...base,
        id,
        reglementSha256,
        debutLe: J(debut),
        finLe: J(fin),
        paiementJusquAu: J(limite),
        niveau: "mensuel",
        version: 1,
        statut: "publie",
        publieAt: J(debut),
      },
    });
    await prisma.challengePalier.createMany({
      data: paliers.map(([seuilJournees, montantHtCents], i) => ({
        challengeId: id,
        versionReglement: 1,
        rang: i + 1,
        seuilJournees,
        montantHtCents,
        libelle: `N${i + 1}`,
      })),
    });
    return id;
  };
  const arreter = async (id: string, quand: string) => {
    vi.setSystemTime(J(quand));
    const v = (
      await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } })
    ).majAt.toISOString();
    expect(await susp.suspendreChallenge(id, "adm-1", v, "erreur d'essai")).toEqual({ ok: true });
  };
  const passer = async (quand: string) => {
    vi.setSystemTime(J(quand));
    const r = await constat.constaterChallengesAvecEtat(J(quand));
    expect(r.interrompu).toBeNull();
  };
  const primes = async (a: string) =>
    (
      await prisma.challengePrime.findMany({
        where: { apporteurId: a },
        orderBy: { creeAt: "asc" },
      })
    ).map((p) => [
      p.challengeId === jan ? "jan" : p.challengeId === fev ? "fev" : "autre",
      p.statut,
      p.montantHtCents,
      p.nbJournees,
    ]);
  const valider = async (a: string, c = jan) =>
    actions.validerPrime(
      (await prisma.challengePrime.findFirstOrThrow({ where: { apporteurId: a, challengeId: c } }))
        .id,
      true,
    );
  const versees = async (a: string) =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId: a, activite: "prime_challenge" },
        orderBy: { creeAt: "asc" },
      })
    ).map((c) => [c.montantCents, c.statut, c.litigeDepuis ?? null]);
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    susp = await import("@/features/apporteurs-reseau/challenge-suspension");
    await prisma.client.create({
      data: { id: clientId, numero: `ESSAI-C-${clientId.slice(0, 18)}`, raisonSociale: "Essai" },
    });
  });
  beforeEach(async () => {
    h.alertes.length = 0;
    // Les lignes des essais d'avant ne comptent plus.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: challenges } },
      data: { statut: "archive", archiveAt: J("2020-01-01") },
    });
    jan = await chal("2027-01-01", "2027-01-31", "2027-03-31", [[2, 15_000]]);
    fev = await chal("2027-02-01", "2027-02-28", "2027-04-30", [[2, 15_000]]);
  });
  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Primes et versements ne se suppriment pas (déclencheurs) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const deCeTest = { challengeId: { in: challenges } };
      const primes = await tx.challengePrime.findMany({ where: deCeTest, select: { id: true } });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrime.deleteMany({ where: deCeTest });
      await tx.challengePalier.deleteMany({ where: deCeTest });
      await tx.challengeHistorique.deleteMany({ where: { objetId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId, avoirDeId: { not: null } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });
  it("tableau des cas, arrêt le 15 janvier à 10 h", async () => {
    const cas: Array<[string, Array<[number, string, string | null]>, number]> = [
      [
        "2 payées le 10",
        [
          [1, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z"],
          [1, "2027-01-06T10:00:00Z", "2027-01-10T10:00:00Z"],
        ],
        15000,
      ],
      [
        "1 payée le 15, 1 payée le 20",
        [
          [1, "2027-01-05T10:00:00Z", "2027-01-15T10:00:00Z"],
          [1, "2027-01-06T10:00:00Z", "2027-01-20T10:00:00Z"],
        ],
        0,
      ],
      [
        "2 payées le 15 au soir, après le clic",
        [[2, "2027-01-05T10:00:00Z", "2027-01-15T21:00:00Z"]],
        15000,
      ],
      ["2 payées le 16 à 0 h 30 Paris", [[2, "2027-01-05T10:00:00Z", "2027-01-15T23:30:00Z"]], 0],
      ["2 facturées et payées le 20", [[2, "2027-01-20T10:00:00Z", "2027-01-20T10:00:00Z"]], 0],
      ["2 facturées le 5, jamais payées", [[2, "2027-01-05T10:00:00Z", null]], 0],
      [
        "2 payées le 10 + 5 payées le 20",
        [
          [2, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z"],
          [5, "2027-01-18T10:00:00Z", "2027-01-20T10:00:00Z"],
        ],
        15000,
      ],
      [
        "février : 2 payées le 10 février",
        [[2, "2027-02-05T10:00:00Z", "2027-02-10T10:00:00Z"]],
        15000,
      ],
    ];
    const ids: string[] = [];
    for (const [, l] of cas) {
      const a = await app();
      ids.push(a);
      for (const x of l) await cmd(a, ...x);
    }
    await arreter(jan, "2027-01-15T09:00:00Z");
    const avant = await prisma.commissionApporteur.findMany({
      where: { apporteurId: { in: ids } },
      orderBy: { id: "asc" },
    });
    await passer("2027-01-16T08:00:00Z");
    expect(await prisma.challengePrime.count({ where: { challengeId: jan } })).toBe(0);
    for (const q of [
      "2027-02-01T08:00:00Z",
      "2027-02-02T08:00:00Z",
      "2027-03-01T08:00:00Z",
      "2027-04-01T08:00:00Z",
    ])
      await passer(q);
    const obtenu = [];
    for (const [i, [nom]] of cas.entries()) obtenu.push([nom, await primes(ids[i]!)]);
    for (const [i, c] of cas.entries())
      expect([c[0], (await primes(ids[i]!)).reduce((s, p) => s + (p[2] as number), 0)]).toEqual([
        c[0],
        c[2],
      ]);
    // Les commissions habituelles : identiques, ligne à ligne.
    expect(
      await prisma.commissionApporteur.findMany({
        where: { apporteurId: { in: ids } },
        orderBy: { id: "asc" },
      }),
    ).toEqual(avant);
    // La prime due va jusqu'à la somme à verser.
    expect(await valider(ids[0]!)).toEqual({ ok: true });
    expect(await versees(ids[0]!)).toEqual([[15000, "due", null]]);
    await passer("2027-04-02T08:00:00Z");
    expect(await versees(ids[0]!)).toEqual([[15000, "due", null]]);
  });
  it("prime déjà validée, arrêt ensuite : intacte, ni gelée ni reprise ; reprise du challenge sans effet", async () => {
    const a = await app();
    await cmd(a, 2, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await valider(a)).toEqual({ ok: true });
    await arreter(jan, "2027-02-05T09:00:00Z");
    for (const q of ["2027-02-06T08:00:00Z", "2027-06-15T08:00:00Z"]) await passer(q);
    expect(await versees(a)).toEqual([[15000, "due", null]]);
    expect(await primes(a)).toEqual([["jan", "validee", 15000, 2]]);
  });
  it("encaissement du 14 saisi en retard, après l'arrêt : compte", async () => {
    const a = await app();
    const f = await cmd(a, 2, "2027-01-05T10:00:00Z", null);
    await arreter(jan, "2027-01-15T09:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await primes(a)).toEqual([]);
    await prisma.factureFormation.update({
      where: { id: f },
      data: { statut: "payee", paidAt: J("2027-01-14T10:00:00Z") },
    });
    await passer("2027-02-03T08:00:00Z");
    expect(await primes(a)).toEqual([["jan", "a_valider", 15000, 2]]);
  });
  it("avoir après l'arrêt : 2 -> 1 Journée, prime à valider retirée", async () => {
    const a = await app();
    await cmd(a, 1, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z");
    const f = await cmd(a, 1, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z");
    await arreter(jan, "2027-01-15T09:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await primes(a)).toHaveLength(1);
    await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
        clientId,
        avoirDeId: f,
        montantHtCents: -100_000,
        montantTvaCents: -20_000,
        montantTtcCents: -120_000,
        statut: "emise",
        emiseAt: J("2027-02-02T10:00:00Z"),
        destinataire: "entreprise",
        destinataireNom: "Essai",
      },
    });
    await passer("2027-02-03T08:00:00Z");
    expect((await primes(a))[0]![1]).toBe("refusee");
  });
  it("arrêt, reprise, second arrêt plus tard : la règle suit la dernière date", async () => {
    const a = await app();
    await cmd(a, 2, "2027-01-05T10:00:00Z", "2027-01-18T10:00:00Z");
    await arreter(jan, "2027-01-15T09:00:00Z");
    vi.setSystemTime(J("2027-01-16T09:00:00Z"));
    const v = (
      await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: jan } })
    ).majAt.toISOString();
    expect(await susp.reprendreChallenge(jan, "adm-1", v)).toEqual({ ok: true });
    await arreter(jan, "2027-01-20T09:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await primes(a)).toEqual([["jan", "a_valider", 15000, 2]]);
  });
  it("niveaux : 2 payées avant l'arrêt, 4 après : la validation au clic paie le niveau 1, jamais le 2", async () => {
    const c = await chal("2027-01-01", "2027-01-31", "2027-03-31", [
      [2, 15_000],
      [6, 45_000],
    ]);
    await prisma.challengeApporteur.update({
      where: { id: jan },
      data: { statut: "archive", archiveAt: J("2020-01-01") },
    });
    const a = await app();
    await cmd(a, 2, "2027-01-05T10:00:00Z", "2027-01-10T10:00:00Z");
    await cmd(a, 4, "2027-01-06T10:00:00Z", "2027-01-20T10:00:00Z");
    await arreter(c, "2027-01-15T09:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await valider(a, c)).toEqual({ ok: true });
    expect(await versees(a)).toEqual([[15000, "due", null]]);
    await passer("2027-02-02T08:00:00Z");
    expect(await versees(a)).toEqual([[15000, "due", null]]);
  });
  it("la simulation annonce ce que le constat crée : rien pour une Journée payée après l'arrêt", async () => {
    const { simulerChallenge } = await import("@/features/apporteurs-reseau/challenge-simulation");
    const a = await app();
    await cmd(a, 1, "2027-01-05T10:00:00Z", "2027-01-15T10:00:00Z");
    await cmd(a, 1, "2027-01-06T10:00:00Z", "2027-01-20T10:00:00Z");
    await arreter(jan, "2027-01-15T09:00:00Z");
    await passer("2027-02-01T08:00:00Z");
    expect(await primes(a)).toEqual([]);
    expect(await simulerChallenge(jan, J("2027-02-01T08:00:00Z"))).toMatchObject({
      ok: true,
      totalHtCents: 0,
    });
  });
});
