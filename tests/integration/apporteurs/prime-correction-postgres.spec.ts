/**
 * Corriger une prime avant son versement (lot 5-D12) contre un vrai Postgres : montant corrigé, Journée
 * écartée ou comptée à la main, refus dès qu'une pièce existe, gestes simultanés, deux apporteurs.
 * Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-correction-postgres.spec.ts
 *
 * Seuls le registre public, le contrat qui prévoit les primes, la session et les alertes sont simulés.
 * Les décisions et l'historique sont non supprimables : la base doit être jetable.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as string[], role: "super_admin" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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

const NIVEAUX = [
  [1, 2, 11_100],
  [2, 6, 33_300],
] as const;
const APRES = new Date("2020-02-10T08:00:00Z");

describe.skipIf(!jetable)("corriger une prime avant son versement, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const clientId = randomUUID();
  const apporteurs: string[] = [];
  const challenges: string[] = [];
  let challengeId = "";
  let a1 = "";

  const nouvelApporteur = async () => {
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
        signeParSocieteAt: new Date("2019-01-02T10:00:00Z"),
      },
    });
    return id;
  };

  /** Une commande de Journées IA facturée le 15 janvier et payée. Rend le numéro de sa facture. */
  const commande = async (apporteurId: string, journees: number) => {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: 100_000 * journees,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2020-03-01"),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000 * journees,
        statut: "payee",
        emiseAt: new Date("2020-01-15T10:00:00Z"),
        paidAt: new Date("2020-01-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000 * journees,
        montantTtcCents: 120_000 * journees,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000 * journees,
        montantCents: 1_000,
        statut: "due",
      },
    });
    return facture.numero;
  };

  const constater = () => constat.constaterChallengesAvecEtat(APRES, { challengeId });
  const primeDe = (apporteurId = a1) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId, apporteurId } });
  const valider = async (apporteurId = a1) =>
    actions.validerPrime((await primeDe(apporteurId)).id, true);
  const corriger = async (cents: number, apporteurId = a1) =>
    actions.corrigerMontantPrime(
      (await primeDe(apporteurId)).id,
      cents,
      "journee_mal_comptee",
      "Motif d'essai",
    );
  const decider = (geste: string, numeroFacture: string, apporteurId = a1) =>
    actions.deciderJournee({
      challengeId,
      apporteurId,
      numeroFacture,
      geste,
      motif: "Motif d'essai",
    });
  const sommes = async (apporteurId = a1) =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId, activite: "prime_challenge", statut: { not: "annulee" } },
        orderBy: { montantCents: "asc" },
      })
    ).map((c) => c.montantCents);

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
  });

  beforeEach(async () => {
    h.alertes.length = 0;
    h.role = "super_admin";
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    challengeId = randomUUID();
    challenges.push(challengeId);
    const reglementSha256 = (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
      {
        titre: "Challenge d'essai",
        debutLe: "2020-01-01",
        finLe: "2020-01-31",
        paiementJusquAu: "2020-03-31",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 11_100,
        reglement: "Règlement d'essai.",
      },
      NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
    );
    await prisma.challengeApporteur.create({
      data: {
        reglementSha256,
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: new Date("2020-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "mensuel",
        version: 1,
        seuil: 2,
        primeHtCents: 11_100,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2020-01-01"),
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
        challengeId,
        versionReglement: 1,
        rang,
        seuilJournees,
        montantHtCents,
        libelle: `Niveau ${rang}`,
      })),
    });
    a1 = await nouvelApporteur();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Primes, décisions et historique ne se suppriment pas (déclencheurs) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({
        where: { challengeId: { in: challenges } },
        select: { id: true },
      });
      const ids = primes.map((p) => p.id);
      await tx.challengeHistorique.deleteMany({ where: { auteur: "adm-1" } });
      await tx.challengeDecisionJournee.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePrimeVersement.deleteMany({ where: { primeId: { in: ids } } });
      await tx.challengePrime.deleteMany({ where: { id: { in: ids } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  it("R81 : à valider, corrigée : le constat ne la réécrit pas, la validation paie le montant corrigé", async () => {
    await commande(a1, 6);
    await constater();
    expect(await corriger(15_000)).toEqual({ ok: true, plafondDepasse: false });
    await constater();
    expect(await primeDe()).toMatchObject({
      montantHtCents: 15_000,
      montantCorrigeHtCents: 15_000,
      correctionCode: "journee_mal_comptee",
    });
    const trace = await prisma.challengeHistorique.findMany({
      where: { objetType: "challenge_prime", objetId: (await primeDe()).id },
    });
    expect(trace).toMatchObject([
      { avant: { montantHtCents: 33_300 }, apres: { montantHtCents: 15_000 }, auteur: "adm-1" },
    ]);
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([15_000]);
    await constater();
    expect(await sommes()).toEqual([15_000]);
  });

  it("validée : baisse seulement ; un niveau plus haut n'ajoute aucun complément, mais alerte", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    expect(await corriger(12_000)).toMatchObject({ ok: false, code: "hausse_validee" });
    expect(await corriger(5_000)).toMatchObject({ ok: true });
    expect(await sommes()).toEqual([5_000]);
    await commande(a1, 4);
    await constater();
    expect(await sommes()).toEqual([5_000]);
    expect(
      await prisma.challengePrimeVersement.count({
        where: { primeId: (await primeDe()).id, statut: "a_valider" },
      }),
    ).toBe(0);
    expect(h.alertes).toContain("challenge_niveau_apres_correction");
  });

  it("R82 : autofacture ou virement : refus, rien n'est écrit", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    const commissionId = (await primeDe()).commissionId!;
    await prisma.commissionApporteur.update({
      where: { id: commissionId },
      data: { statut: "versee", verseeAt: new Date() },
    });
    expect(await corriger(5_000)).toMatchObject({ ok: false, code: "prime_acquise" });
    expect(await decider("ecarter", await commande(a1, 1))).toMatchObject({
      ok: false,
      code: "prime_acquise",
    });
    expect((await primeDe()).montantCorrigeHtCents).toBeNull();
    expect(await sommes()).toEqual(expect.arrayContaining([11_100]));
  });

  it("R83 : Journée écartée puis comptée : le constat recalcule la prime", async () => {
    await commande(a1, 2);
    const seconde = await commande(a1, 4);
    await constater();
    expect(await primeDe()).toMatchObject({ palierRang: 2, nbJournees: 6 });
    expect(await decider("ecarter", seconde)).toEqual({ ok: true });
    expect(await primeDe()).toMatchObject({ palierRang: 1, montantHtCents: 11_100, nbJournees: 2 });
    expect(await decider("compter", seconde)).toEqual({ ok: true });
    const prime = await primeDe();
    expect(prime).toMatchObject({ palierRang: 2, montantHtCents: 33_300, nbJournees: 6 });
    expect(prime.preuves).toEqual(
      expect.arrayContaining([expect.objectContaining({ numero: seconde, forcee: true })]),
    );
    expect(await decider("retirer", seconde)).toEqual({ ok: true });
    expect(await decider("retirer", seconde)).toMatchObject({ code: "aucune_decision" });
  });

  it("R84 : sans motif, autre rôle ou paliers éteints : refus ; plafond : alerte, pas de coupure", async () => {
    await commande(a1, 2);
    await constater();
    const { id } = await primeDe();
    expect(await actions.corrigerMontantPrime(id, 5_000, "autre", " ")).toMatchObject({
      code: "motif",
    });
    h.role = "editor";
    expect(await corriger(5_000)).toMatchObject({ ok: false, code: "role" });
    h.role = "super_admin";
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(await corriger(5_000)).toMatchObject({ ok: false, code: "eteint" });
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    await prisma.challengeReglage.upsert({
      where: { cle: "plafond_annuel_cents" },
      create: {
        cle: "plafond_annuel_cents",
        valeur: 20_000,
        modifiePar: "adm-1",
        motif: "Essai",
      },
      update: { valeur: 20_000 },
    });
    try {
      expect(await corriger(25_000)).toEqual({ ok: true, plafondDepasse: true });
      expect((await primeDe()).montantCorrigeHtCents).toBe(25_000);
      expect(h.alertes).toContain("challenge_plafond_annuel");
    } finally {
      await prisma.challengeReglage.deleteMany({ where: { cle: "plafond_annuel_cents" } });
    }
  });

  it("deux apporteurs : la décision sur l'un ne touche pas l'autre ; la facture d'un autre est refusée", async () => {
    const a2 = await nouvelApporteur();
    const n1 = await commande(a1, 2);
    const n2 = await commande(a2, 2);
    await constater();
    expect(await decider("ecarter", n2, a1)).toMatchObject({ ok: false, code: "facture_inconnue" });
    expect(await decider("ecarter", n1, a1)).toEqual({ ok: true });
    expect((await primeDe(a1)).statut).toBe("refusee");
    expect(await primeDe(a2)).toMatchObject({ statut: "a_valider", nbJournees: 2 });
  });

  it("correction et validation au même instant : jamais une somme différente de la prime", async () => {
    for (let essai = 0; essai < 8; essai += 1) {
      const apporteur = await nouvelApporteur();
      await commande(apporteur, 2);
      await constater();
      const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
      await Promise.all([
        attendre(essai % 2 ? essai : 0).then(() => valider(apporteur)),
        attendre(essai % 2 ? 0 : essai).then(() => corriger(5_000, apporteur)),
      ]);
      const prime = await primeDe(apporteur);
      const lignes = await sommes(apporteur);
      if (prime.statut === "validee")
        expect(lignes).toEqual([prime.montantCorrigeHtCents ?? prime.montantHtCents]);
      else expect(lignes).toEqual([]);
    }
  }, 60_000);

  it("deux corrections au même instant : une seule somme, deux écritures d'historique cohérentes", async () => {
    await commande(a1, 6);
    await constater();
    await valider();
    await Promise.all([corriger(20_000), corriger(10_000)]);
    const prime = await primeDe();
    expect([10_000]).toContain(prime.montantCorrigeHtCents);
    expect(await sommes()).toEqual([prime.montantCorrigeHtCents]);
  });
});
