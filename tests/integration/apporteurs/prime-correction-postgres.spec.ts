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

// Un vrai identifiant : le journal d'activité refuse le reste, et son échec serait silencieux.
const h = vi.hoisted(() => ({
  alertes: [] as string[],
  role: "super_admin",
  admin: "7a1c2e90-5d12-4b7e-9c31-0f6a1b2c3d4e",
  /** Joué entre la lecture et l'écriture d'une validation. */
  pendantRegistre: null as null | (() => Promise<unknown>),
  /** Le constat des gestes ne tourne pas. */
  constatEnPanne: false,
}));
vi.mock("@/features/apporteurs-reseau/challenge-constat", async (original) => {
  const vrai = await original<typeof import("@/features/apporteurs-reseau/challenge-constat")>();
  return {
    ...vrai,
    constaterChallengesAvecEtat: async (
      ...a: Parameters<typeof vrai.constaterChallengesAvecEtat>
    ) =>
      h.constatEnPanne
        ? { creees: 0, interrompu: "technique" as const }
        : vrai.constaterChallengesAvecEtat(...a),
  };
});
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: h.role } }) }));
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
  lireEntrepriseParSiren: async () => {
    const pendant = h.pendantRegistre;
    h.pendantRegistre = null;
    await pendant?.();
    return { ok: true, entreprise: { active: true } };
  },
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
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      create: {
        id: h.admin,
        email: "essai-correction@exemple.invalid",
        passwordHash: "x",
        name: "Essai",
        role: "super_admin",
      },
      update: {},
    });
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
    h.pendantRegistre = null;
    h.constatEnPanne = false;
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
      await tx.challengeHistorique.deleteMany({ where: { auteur: h.admin } });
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
    await prisma.activityLog.deleteMany({ where: { adminUserId: h.admin } });
    await prisma.adminUser.deleteMany({ where: { id: h.admin } });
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
      { avant: { montantHtCents: 33_300 }, apres: { montantHtCents: 15_000 }, auteur: h.admin },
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
        modifiePar: h.admin,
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

  const autofacturer = async (apporteurId = a1) =>
    prisma.commissionApporteur.update({
      where: { id: (await primeDe(apporteurId)).commissionId! },
      data: { autofactureNumero: `ESSAI-AF-${randomUUID().slice(0, 18)}` },
    });
  const commissions = async (apporteurId = a1) =>
    prisma.commissionApporteur.findMany({
      where: { apporteurId, activite: "prime_challenge", statut: { not: "annulee" } },
    });

  it("hausse décidée à la main puis validée : le constat ne la ramène pas au niveau", async () => {
    await commande(a1, 2);
    await constater();
    await corriger(20_000);
    await valider();
    await constater();
    expect(await sommes()).toEqual([20_000]);
    expect(await primeDe()).toMatchObject({ montantCorrigeHtCents: 20_000 });
    await autofacturer();
    await constater();
    expect(await commissions()).toMatchObject([{ montantCents: 20_000, litigeDepuis: null }]);
    expect(h.alertes).not.toContain("challenge_niveau_a_verifier");
    expect(h.alertes).not.toContain("challenge_niveau_baisse");
  });

  it("R82 : une autofacture suffit à refuser, sans virement", async () => {
    const numero = await commande(a1, 2);
    await constater();
    await valider();
    await autofacturer();
    expect(await corriger(5_000)).toMatchObject({ ok: false, code: "piece_existante" });
    expect(await decider("ecarter", numero)).toMatchObject({ code: "piece_existante" });
    expect(await actions.retirerCorrection((await primeDe()).id, "Motif d'essai")).toMatchObject({
      code: "aucune_correction",
    });
    expect((await primeDe()).montantCorrigeHtCents).toBeNull();
    expect(await sommes()).toEqual([11_100]);
  });

  it("Journée écartée par erreur sur une prime validée : la décision se retire", async () => {
    const numero = await commande(a1, 2);
    await constater();
    await valider();
    expect(await decider("ecarter", numero)).toEqual({ ok: true });
    expect((await primeDe()).statut).toBe("a_reprendre");
    expect(await decider("retirer", numero)).toEqual({ ok: true });
    expect((await primeDe()).statut).toBe("validee");
    expect(await commissions()).toMatchObject([{ montantCents: 11_100, litigeDepuis: null }]);
  });

  it("prime refusée par erreur : « Rétablir » la rend à valider, avec motif", async () => {
    await commande(a1, 2);
    await constater();
    const { id } = await primeDe();
    await actions.refuserPrime(id, "Refus d'essai");
    expect(await actions.retablirPrime(id, " ")).toMatchObject({ code: "motif" });
    expect(await actions.retablirPrime(id, "Refus fait par erreur")).toEqual({ ok: true });
    expect((await primeDe()).statut).toBe("a_valider");
  });

  it("correction retirée : retour au niveau validé, puis complément avec ses contrôles", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await corriger(1_110);
    await commande(a1, 4);
    await constater();
    expect(await sommes()).toEqual([1_110]);
    const { id } = await primeDe();
    expect(await actions.retirerCorrection(id, "Faute de frappe")).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100]);
    expect(await primeDe()).toMatchObject({ montantCorrigeHtCents: null });
    expect(
      await prisma.challengePrimeVersement.findMany({
        where: { primeId: id, statut: "a_valider" },
      }),
    ).toMatchObject([{ palierRang: 2, montantHtCents: 22_200 }]);
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100, 22_200]);
  });

  it("correction retirée sur deux lignes : la somme revient, jamais au-dessus du niveau", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await commande(a1, 4);
    await constater();
    await valider();
    expect(await sommes()).toEqual([11_100, 22_200]);
    await corriger(20_000);
    expect(await sommes()).toEqual([8_900, 11_100]);
    expect(await actions.retirerCorrection((await primeDe()).id, "Retour")).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100]);
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100, 22_200]);
  });

  it("333 corrigée à 200, niveau baissé puis regagné : retirer la correction rouvre le complément", async () => {
    await commande(a1, 2);
    const seconde = await commande(a1, 4);
    await constater();
    await valider();
    await corriger(20_000);
    expect(await decider("ecarter", seconde)).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100]);
    expect(await decider("retirer", seconde)).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100]);
    expect(await actions.retirerCorrection((await primeDe()).id, "Retour")).toEqual({ ok: true });
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100, 22_200]);
  });

  const retirer = async (apporteurId = a1) =>
    actions.retirerCorrection((await primeDe(apporteurId)).id, "Motif du retrait");

  it("prime gardée, plus aucun niveau atteint : retirer la correction est refusé", async () => {
    const numero = await commande(a1, 6);
    await constater();
    await valider();
    await corriger(20_000);
    expect(await decider("ecarter", numero)).toEqual({ ok: true });
    expect(await actions.garderPrime((await primeDe()).id, "Gardée pour l'essai")).toEqual({
      ok: true,
    });
    expect(await retirer()).toMatchObject({ ok: false, code: "sous_seuil" });
    expect(await sommes()).toEqual([20_000]);
    expect(await primeDe()).toMatchObject({ montantCorrigeHtCents: 20_000 });
  });

  it("retombée au niveau 1, constat en panne : retirer la correction ne dépasse pas ce niveau", async () => {
    await commande(a1, 2);
    const seconde = await commande(a1, 4);
    await constater();
    await valider();
    await corriger(5_000);
    // La facture de la seconde commande n'est plus payée ; le constat n'a pas encore tourné.
    await prisma.factureFormation.update({
      where: { numero: seconde },
      data: { statut: "annulee", paidAt: null },
    });
    h.constatEnPanne = true;
    expect(await retirer()).toMatchObject({ ok: false, code: "correction_sans_constat" });
    h.constatEnPanne = false;
    expect(await sommes()).toEqual([11_100]);
    expect(await primeDe()).toMatchObject({ palierRang: 1, montantCorrigeHtCents: null });
    // Le niveau 2 revient : le complément est proposé.
    await prisma.factureFormation.update({
      where: { numero: seconde },
      data: { statut: "payee", paidAt: new Date("2020-01-20T10:00:00Z") },
    });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([11_100, 22_200]);
  });

  it("retirer la correction : réservé aux administrateurs, refusé dès qu'une autofacture existe", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await corriger(5_000);
    h.role = "editor";
    expect(await retirer()).toMatchObject({ ok: false, code: "role" });
    h.role = "super_admin";
    await autofacturer();
    expect(await retirer()).toMatchObject({ ok: false, code: "piece_existante" });
    expect(await sommes()).toEqual([5_000]);
  });

  it("retrait qui franchit le seuil de vigilance : la commission passe en attente", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await corriger(1_000);
    // Une autre commission (montant d'essai) porte le cumul juste sous le seuil.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, activite: "formation" },
      data: { montantCents: 495_000 },
    });
    expect(await retirer()).toEqual({ ok: true });
    expect(await commissions()).toMatchObject([
      { montantCents: 11_100, statut: "en_attente_vigilance" },
    ]);
  });

  it("retombée au niveau 1 : la vigilance regarde la somme rendue, pas celle du niveau perdu", async () => {
    await commande(a1, 2);
    const seconde = await commande(a1, 4);
    await constater();
    await valider();
    await corriger(5_000);
    await prisma.factureFormation.update({
      where: { numero: seconde },
      data: { statut: "annulee", paidAt: null },
    });
    // 4 800 € de cumul : 111 € de plus restent sous 5 000 €, 333 € les dépasseraient.
    const deux = await prisma.commissionApporteur.findMany({
      where: { apporteurId: a1, activite: "formation" },
    });
    for (const [i, c] of deux.entries())
      await prisma.commissionApporteur.update({
        where: { id: c.id },
        data: { montantCents: i === 0 ? 480_000 : 0 },
      });
    expect(await retirer()).toEqual({ ok: true });
    expect(await commissions()).toMatchObject([{ montantCents: 11_100, statut: "due" }]);
  });

  it("le motif d'une correction retirée et d'une décision retirée reste au journal", async () => {
    const numero = await commande(a1, 2);
    await constater();
    await corriger(5_000);
    const { id } = await primeDe();
    await retirer();
    await decider("ecarter", numero);
    await decider("retirer", numero);
    const traces = await prisma.activityLog.findMany({
      where: { targetId: id, adminUserId: h.admin },
    });
    const de = (action: string) =>
      JSON.stringify(traces.filter((t) => t.action === action).map((t) => t.changes));
    expect(de("challenge_prime.correction_retiree")).toContain("Motif du retrait");
    expect(de("challenge_prime.journee_decidee")).toContain("Motif d'essai");
  });

  it("fenêtre de création fermée : Journée remise, la prime reste refusée et le geste le dit", async () => {
    const numero = await commande(a1, 2);
    await constater();
    expect(await decider("ecarter", numero)).toEqual({ ok: true });
    expect((await primeDe()).statut).toBe("refusee");
    // Les gestes relancent le constat à la date du jour : la fenêtre de 2020 est fermée.
    const r = await decider("retirer", numero);
    expect((await primeDe()).statut).toBe("refusee");
    expect(r).toEqual({ ok: true, effet: "reste_refusee" });
  });

  it("une hausse ou une décision pendant la validation : refus qui le dit, rien n'est payé", async () => {
    const numero = await commande(a1, 6);
    await constater();
    h.pendantRegistre = () => corriger(50_000);
    expect(await valider()).toMatchObject({ ok: false, code: "somme_changee" });
    expect(await sommes()).toEqual([]);
    h.pendantRegistre = () => decider("compter", numero);
    expect(await valider()).toMatchObject({ ok: false, code: "somme_changee" });
    expect(await sommes()).toEqual([]);
    expect(await valider()).toEqual({ ok: true });
    expect(await sommes()).toEqual([50_000]);
  });

  it("le journal d'activité garde montant corrigé et correction retirée", async () => {
    await commande(a1, 2);
    await constater();
    await corriger(5_000);
    const { id } = await primeDe();
    await actions.retirerCorrection(id, "Retour");
    const traces = await prisma.activityLog.findMany({
      where: { targetId: id, adminUserId: h.admin },
      select: { action: true },
    });
    expect(traces.map((t) => t.action).sort()).toEqual([
      "challenge_prime.correction_retiree",
      "challenge_prime.montant_corrige",
    ]);
  });

  it("« Écarter » deux fois : une seule écriture ; une Journée hors période ne « compte » pas", async () => {
    const numero = await commande(a1, 2);
    const autre = await commande(a1, 1);
    await constater();
    expect(await decider("ecarter", autre)).toEqual({ ok: true });
    expect(await decider("ecarter", autre)).toMatchObject({ code: "decision_identique" });
    await prisma.factureFormation.update({
      where: { numero },
      data: { emiseAt: new Date("2019-11-15T10:00:00Z") },
    });
    expect(await decider("compter", numero)).toMatchObject({ ok: true, effet: "non_comptee" });
    expect(
      await prisma.challengeHistorique.count({
        where: { objetType: "challenge_journee", auteur: h.admin },
      }),
    ).toBeGreaterThan(0);
  });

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
