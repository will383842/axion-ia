/**
 * Une prime à plusieurs niveaux contre un vrai Postgres : premier versement, compléments, doubles clics,
 * remboursement, erreur sur une personne. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-complement-postgres.spec.ts
 *
 * Challenges, niveaux, primes, versements, factures, devis et commissions sont réels ; seuls le registre
 * public, le contrat qui prévoit les primes, la session et les e-mails sont simulés. Sème ses propres
 * lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as string[],
  role: "super_admin",
  sansAvenant: new Set<string>(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(decodeURIComponent(url));
  },
}));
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
  voiesDesPrimes: async (a: Array<{ id: string }>) =>
    new Map(a.map((x) => [x.id, h.sansAvenant.has(x.id) ? "facture_apporteur" : "autofacture"])),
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

const NIVEAUX = [
  [1, 2, 11_100],
  [2, 6, 33_300],
  [3, 10, 77_700],
] as const;
const APRES = new Date("2020-02-10T08:00:00Z");

describe.skipIf(!jetable)("prime à plusieurs niveaux sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const apporteurs: string[] = [];
  const clientId = randomUUID();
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

  /** Une commande de Journées IA, facturée le 15 janvier et payée. Rend l'identifiant de sa commission. */
  let rangFacture = 0;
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
        // Numéros qui se suivent, comme les vrais : ils rangent les factures d'un même jour.
        numero: `ESSAI-F-${String(++rangFacture).padStart(4, "0")}-${suffixe}`,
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
    // Une facture « payée » a son encaissement : sans lui, la prime attend comme la commission.
    await prisma.payment.create({
      data: {
        factureFormationId: facture.id,
        provider: "manual_check",
        type: "balance",
        status: "succeeded",
        amountCents: 120_000 * journees,
        paidAt: new Date("2020-01-20T10:00:00Z"),
      },
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000 * journees,
        montantCents: 1_000,
        statut: "due",
      },
    });
    return c.id;
  };

  const constater = () => constat.constaterChallengesAvecEtat(APRES, { challengeId });
  const primeDe = (apporteurId: string) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId, apporteurId } });
  const valider = async (apporteurId = a1) =>
    actions.validerPrime((await primeDe(apporteurId)).id, true);
  const versements = async (apporteurId = a1) =>
    prisma.challengePrimeVersement.findMany({
      where: { primeId: (await primeDe(apporteurId)).id },
      orderBy: { palierRang: "asc" },
    });
  const sommes = async (apporteurId = a1) =>
    prisma.commissionApporteur.findMany({
      where: { apporteurId, activite: "prime_challenge" },
      orderBy: { montantCents: "asc" },
    });
  const montants = async () => (await sommes()).map((c) => c.montantCents);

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
    // Même période pour chaque essai : les Journées des essais d'avant ne comptent plus.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    challengeId = randomUUID();
    challenges.push(challengeId);
    // Empreinte de publication, niveaux compris : le second argument sert dès que la fonction le lit.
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
    // Primes et versements ne se suppriment pas (déclencheurs de la base) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({
        where: { challengeId: { in: challenges } },
        select: { id: true },
      });
      await tx.challengeRemiseLot.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      // Les numéros d'avoir pris par « ramener » sont réservés à leur apporteur : sans ce ménage, un second
      // passage sur la même base les reprendrait pour un autre et la base refuserait.
      await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
      await tx.$executeRaw`DELETE FROM pieces_autofacture_apporteur WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.payment.deleteMany({ where: { factureFormation: { clientId } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  it("2, puis 6, puis 10 Journées : le total du niveau moins ce qui est déjà versé", async () => {
    await commande(a1, 2);
    expect(await constater()).toMatchObject({ creees: 1, interrompu: null });
    expect(await valider()).toEqual({ ok: true });
    await commande(a1, 4);
    expect((await constater()).interrompu).toBeNull();
    expect(await primeDe(a1)).toMatchObject({ palierRang: 1, montantHtCents: 11_100 });
    expect(await valider()).toEqual({ ok: true });
    await commande(a1, 4);
    expect((await constater()).interrompu).toBeNull();
    expect(await valider()).toEqual({ ok: true });
    expect(await montants()).toEqual([11_100, 22_200, 44_400]);
    expect(await primeDe(a1)).toMatchObject({ palierRang: 3, montantHtCents: 77_700 });
    expect((await constater()).interrompu).toBeNull();
    expect((await versements()).map((v) => v.statut)).toEqual(["validee", "validee", "validee"]);
  });

  it("page Commissions : une prime ne s'y décide pas, et la reprise marche toujours", async () => {
    const commissions = await import("@/features/apporteurs-reseau/actions-commissions");
    const fiche = await import("@/features/apporteurs-reseau/actions-prestation-fiche");
    await commande(a1, 2);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    const [prime] = await sommes();
    const lire = () =>
      prisma.commissionApporteur.findUniqueOrThrow({
        where: { id: prime!.id },
        select: {
          statut: true,
          montantCents: true,
          prestationRealiseeAt: true,
          litigeDepuis: true,
        },
      });
    const avant = await lire();
    const geste = async (
      action: (fd: FormData) => Promise<void>,
      champs: Record<string, string>,
    ) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ id: prime!.id, ...champs })) fd.set(k, v);
      return action(fd).then(
        () => "",
        (e: Error) => e.message,
      );
    };
    for (const role of ["admin", "super_admin"]) {
      h.role = role;
      const ajuster = commissions.ajusterCommissionAction;
      const commun = { confirmer: "oui", motif: "Essai" };
      expect(await geste(ajuster, { ...commun, mode: "annuler" })).toContain("page des primes");
      expect(await geste(ajuster, { ...commun, mode: "reduire", prix: "10" })).toContain(
        "page des primes",
      );
      const realisee = { realiseeLe: "2020-01-31" };
      expect(await geste(commissions.marquerRealiseeAction, realisee)).toContain("page des primes");
      expect(await geste(fiche.marquerRealiseeFicheAction, realisee)).toContain("page+des+primes");
      expect(await geste(commissions.annulerRealisationAction, { motif: "Essai" })).toContain(
        "page des primes",
      );
    }
    h.role = "admin";
    expect(await geste(commissions.suspendreCommissionAction, { motif: "Essai" })).toContain(
      "super administrateur",
    );
    expect(await geste(commissions.leverSuspensionAction, {})).toContain("super administrateur");
    expect(await lire()).toEqual(avant);
    // Le super administrateur garde la suspension et sa levée : la page des primes ne les a pas.
    h.role = "super_admin";
    await geste(commissions.suspendreCommissionAction, { motif: "Contestation d'essai" });
    expect((await lire()).litigeDepuis).not.toBeNull();
    await geste(commissions.leverSuspensionAction, {});
    expect((await lire()).litigeDepuis).toBeNull();
    // La reprise d'une prime non versée, depuis sa page : la commande tombe, le constat la passe « à
    // reprendre », la confirmation annule bien sa commission.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, activite: "formation" },
      data: { statut: "annulee" },
    });
    await constater();
    const { id: primeId, statut } = await primeDe(a1);
    expect(statut).toBe("a_reprendre");
    expect(await actions.confirmerReprisePrime(primeId, "Essai")).toMatchObject({ ok: true });
    expect((await lire()).statut).toBe("annulee");
  });

  it("page Commissions : la commission de test de 1 € s'annule toujours", async () => {
    const commissions = await import("@/features/apporteurs-reseau/actions-commissions");
    await commande(a1, 2);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    const [prime] = await sommes();
    // La forme écrite par `commission-test.ts` : même activité qu'une prime, sans challenge.
    await prisma.commissionApporteur.update({
      where: { id: prime!.id },
      data: { palier: "TEST 1 €" },
    });
    h.role = "admin";
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      id: prime!.id,
      confirmer: "oui",
      motif: "Essai",
      mode: "annuler",
    }))
      fd.set(k, v);
    await commissions.ajusterCommissionAction(fd).catch(() => undefined);
    const apres = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: prime!.id },
      select: { statut: true },
    });
    expect(apres.statut).toBe("annulee");
  });

  it("encaissement rejeté : le complément est suspendu aussi, et sa levée regarde son niveau", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    const { rejeterEncaissement } = await import("@/features/apporteurs-reseau/facturation");
    const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
    await commande(a1, 2);
    await constater();
    await valider();
    const seconde = await commande(a1, 4);
    await constater();
    await valider();
    const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: seconde },
    });
    await prisma.payment.deleteMany({ where: { factureFormationId: factureId } });
    const paiement = await prisma.payment.create({
      data: {
        factureFormationId: factureId,
        provider: "manual_check",
        type: "balance",
        status: "succeeded",
        amountCents: 480_000,
        paidAt: new Date("2020-01-20T10:00:00Z"),
      },
    });
    const rejet = await rejeterEncaissement({
      paymentId: paiement.id,
      motif: "Rejet d'essai",
      acteurId: null as unknown as string,
    });
    expect(rejet.ok).toBe(true);
    const [premiere, complement] = await sommes();
    expect(premiere!.litigeMotif).toContain("[encaissement rejeté]");
    expect(complement!.litigeMotif).toContain("[encaissement rejeté]");
    // Deux Journées restent payées : le niveau 1 se libère, pas le niveau 2.
    expect(await leverSuspension(complement!.id)).toMatchObject({ ok: false });
    expect(await leverSuspension(premiere!.id)).toEqual({ ok: true });
    await prisma.payment.deleteMany({ where: { factureFormationId: factureId } });
  });

  it("niveau modifié en base après la publication : la validation est refusée", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await commande(a1, 4);
    await constater();
    await prisma.challengePalier.updateMany({
      where: { challengeId, rang: 2 },
      data: { montantHtCents: 55_500 },
    });
    expect(await valider()).toMatchObject({ ok: false, code: "niveaux_modifies" });
    expect(await montants()).toEqual([11_100]);
    await prisma.challengePalier.updateMany({
      where: { challengeId, rang: 2 },
      data: { montantHtCents: 33_300 },
    });
    expect(await valider()).toEqual({ ok: true });
    expect(await montants()).toEqual([11_100, 22_200]);
  });

  it("levée et rejet au même instant : la prime ne reste jamais libre sur un client impayé", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    const { rejeterEncaissement } = await import("@/features/apporteurs-reseau/facturation");
    const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
    let liberees = 0;
    for (let essai = 0; essai < 12; essai += 1) {
      const apporteur = await nouvelApporteur();
      const premiere = await commande(apporteur, 2);
      await constater();
      await valider(apporteur);
      const seconde = await commande(apporteur, 4);
      await constater();
      await valider(apporteur);
      const [, complement] = await sommes(apporteur);
      await prisma.commissionApporteur.update({
        where: { id: complement!.id },
        data: { litigeDepuis: new Date(), litigeMotif: "Le client conteste" },
      });
      // Le rejet vise une AUTRE facture du même devis que celle inscrite dans la preuve (un acompte).
      const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
        where: { id: seconde },
      });
      const solde = await prisma.factureFormation.findUniqueOrThrow({ where: { id: factureId } });
      const acompte = await prisma.factureFormation.create({
        data: {
          numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
          clientId,
          devisId: solde.devisId,
          lignes: [],
          montantHtCents: 100_000,
          statut: "payee",
          emiseAt: new Date("2020-01-10T10:00:00Z"),
          paidAt: new Date("2020-01-12T10:00:00Z"),
          activite: "audit",
          destinataire: "entreprise",
          destinataireNom: "Société d'essai",
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          tvaExoneree: false,
          regimeTva: "assujetti",
        },
      });
      const paiement = await prisma.payment.create({
        data: {
          factureFormationId: acompte.id,
          provider: "manual_check",
          type: "deposit",
          status: "succeeded",
          amountCents: 120_000,
          paidAt: new Date("2020-01-12T10:00:00Z"),
        },
      });
      const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const decalage = (essai % 4) * 2;
      await Promise.all([
        attendre(essai % 2 ? decalage : 0).then(() => leverSuspension(complement!.id)),
        attendre(essai % 2 ? 0 : decalage).then(() =>
          rejeterEncaissement({
            paymentId: paiement.id,
            motif: "Rejet d'essai",
            acteurId: null as unknown as string,
          }),
        ),
      ]);
      const [, apres] = await sommes(apporteur);
      if (apres!.litigeDepuis === null) liberees += 1;
      await prisma.payment.deleteMany({ where: { factureFormationId: acompte.id } });
      await prisma.commissionApporteur.updateMany({
        where: { id: { in: [premiere, seconde] } },
        data: { statut: "annulee" },
      });
    }
    expect(liberees).toBe(0);
  }, 60_000);

  it("la levée attend un rejet en cours sur un acompte du même devis, puis refuse", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
    await commande(a1, 2);
    await constater();
    await valider();
    const seconde = await commande(a1, 4);
    await constater();
    await valider();
    const [, complement] = await sommes();
    await prisma.commissionApporteur.update({
      where: { id: complement!.id },
      data: { litigeDepuis: new Date(), litigeMotif: "Le client conteste" },
    });
    const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: seconde },
    });
    const solde = await prisma.factureFormation.findUniqueOrThrow({ where: { id: factureId } });
    // L'acompte n'est pas dans la preuve de la prime : seul le devis le relie à elle.
    const acompte = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
        clientId,
        devisId: solde.devisId,
        lignes: [],
        montantHtCents: 100_000,
        statut: "payee",
        emiseAt: new Date("2020-01-16T10:00:00Z"),
        paidAt: new Date("2020-01-18T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    const paiement = await prisma.payment.create({
      data: {
        factureFormationId: acompte.id,
        provider: "manual_check",
        type: "deposit",
        status: "succeeded",
        amountCents: 120_000,
        paidAt: new Date("2020-01-18T10:00:00Z"),
      },
    });
    let finie = false;
    let levee!: Promise<{ ok: boolean }>;
    // Un rejet en cours : son verrou sur l'acompte, son écriture pas encore validée.
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${acompte.id}::uuid FOR UPDATE`;
        await tx.factureFormation.update({
          where: { id: acompte.id },
          data: { statut: "en_retard", paidAt: null },
        });
        await tx.payment.update({ where: { id: paiement.id }, data: { status: "failed" } });
        levee = leverSuspension(complement!.id).finally(() => {
          finie = true;
        });
        await new Promise((r) => setTimeout(r, 700));
        expect(finie).toBe(false);
      },
      { timeout: 10_000 },
    );
    expect(await levee).toMatchObject({ ok: false });
    expect((await sommes())[1]!.litigeDepuis).not.toBeNull();
    await prisma.payment.deleteMany({ where: { factureFormationId: acompte.id } });
  }, 30_000);

  it("lot à la place du virement : choisi après la vraie validation, remis une fois la prime réglée", async () => {
    const lots = await import("@/features/apporteurs-reseau/challenge-recompenses");
    await prisma.challengePalier.updateMany({
      where: { challengeId, rang: 1 },
      data: {
        typeRecompense: "coffret",
        libelleRecompense: "Coffret d'essai",
        valeurHtCents: 11_100,
      },
    });
    await commande(a1, 2);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(await versements()).toHaveLength(1);
    const { id: primeId, commissionId } = await primeDe(a1);
    const choix = await lots.choisirLot({ primeId, apporteurId: a1, index: 0 });
    expect(choix).toMatchObject({ ok: true });
    const id = (choix as { id: string }).id;
    const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    expect(
      await lots.marquerLotCommande(id, "adm-1", {
        fournisseur: "Maison",
        commandeLe: jour,
        montantTtcCents: 11_100,
      }),
    ).toEqual({ ok: true, id });
    const remise = {
      remisLe: jour,
      preuve: "bon signé",
      factureNumero: "F-1",
      factureAuNomDeLApporteur: true,
      coutReelTtcCents: 11_100,
    };
    expect(await lots.marquerLotRemis(id, "adm-1", remise)).toEqual({
      ok: false,
      code: "commission",
    });
    await prisma.commissionApporteur.update({
      where: { id: commissionId! },
      data: { statut: "versee", verseeAt: new Date() },
    });
    expect(await lots.marquerLotRemis(id, "adm-1", remise)).toEqual({ ok: true, id });
  });

  it("lot commandé pendant un virement : la commande attend, puis est refusée", async () => {
    const lots = await import("@/features/apporteurs-reseau/challenge-recompenses");
    await prisma.challengePalier.updateMany({
      where: { challengeId, rang: 1 },
      data: { typeRecompense: "coffret", libelleRecompense: "Coffret", valeurHtCents: 11_100 },
    });
    await commande(a1, 2);
    await constater();
    await valider();
    const { id: primeId, commissionId } = await primeDe(a1);
    const choix = await lots.choisirLot({ primeId, apporteurId: a1, index: 0 });
    const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
    let geste: Promise<unknown> = Promise.resolve();
    await prisma.$transaction(async (tx) => {
      await tx.commissionApporteur.update({
        where: { id: commissionId! },
        data: { statut: "versee", verseeAt: new Date() },
      });
      geste = lots.marquerLotCommande((choix as { id: string }).id, "adm-1", {
        fournisseur: "Maison",
        commandeLe: jour,
        montantTtcCents: 11_100,
      });
      await new Promise((r) => setTimeout(r, 500));
    });
    expect(await geste).toEqual({ ok: false, code: "commission" });
  });

  it("validation pendant un rejet en cours : le complément n'est pas payé sur un client impayé", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    await commande(a1, 2);
    await constater();
    await valider();
    const seconde = await commande(a1, 4);
    await constater();
    const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: seconde },
    });
    let validation!: ReturnType<typeof valider>;
    // Un rejet en cours : son verrou sur la facture, son écriture pas encore validée.
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${factureId}::uuid FOR UPDATE`;
        await tx.factureFormation.update({
          where: { id: factureId },
          data: { statut: "en_retard", paidAt: null },
        });
        validation = valider();
        await new Promise((r) => setTimeout(r, 700));
      },
      { timeout: 10_000 },
    );
    expect(await validation).toMatchObject({ ok: false, code: "compte_baisse" });
    expect(await montants()).toEqual([11_100]);
  }, 30_000);

  it("liste des produits changée après la publication : validation refusée, rien n'est versé", async () => {
    await commande(a1, 2);
    await constater();
    // Règle figée par la base à la publication : levée pour ce seul essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengeApporteur.update({
        where: { id: challengeId },
        data: { produitsEligibles: ["journee-ia", "formation"] },
      });
    });
    expect(await valider()).toMatchObject({ ok: false, code: "niveaux_modifies" });
    expect(await montants()).toEqual([]);
  });

  it("deux clics et deux constats en même temps : jamais deux versements", async () => {
    await commande(a1, 2);
    await constater();
    const un = await Promise.all([valider(), valider(), valider()]);
    expect(un.filter((r) => r.ok)).toHaveLength(1);
    await commande(a1, 8);
    await Promise.all([constater(), constater()]);
    const deux = await Promise.all([valider(), valider(), constater()]);
    expect(deux.filter((r) => "ok" in r && r.ok)).toHaveLength(1);
    expect(await montants()).toEqual([11_100, 66_600]);
    expect(await versements()).toHaveLength(2);
  });

  it("complément annulé à la main : le niveau suivant paie le reste du total", async () => {
    await commande(a1, 2);
    await constater();
    await valider();
    await commande(a1, 4);
    await constater();
    await valider();
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, montantCents: 22_200 },
      data: { statut: "annulee" },
    });
    // L'enveloppe ne compte plus la somme annulée.
    const { lireConsommation } = await import("@/features/apporteurs-reseau/challenge-budget");
    const an = (await primeDe(a1)).atteintLe.getUTCFullYear();
    const conso = async () => (await lireConsommation(an)).mensuel;
    const avant = await conso();
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, montantCents: 22_200 },
      data: { statut: "due" },
    });
    expect((await conso()) - avant).toBe(22_200);
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, montantCents: 22_200 },
      data: { statut: "annulee" },
    });
    await commande(a1, 4);
    await constater();
    // Niveau suivant en attente : son total, ni plus ni moins.
    expect((await conso()) - avant).toBe(77_700 - 11_100);
    expect(await valider()).toEqual({ ok: true });
    expect((await conso()) - avant).toBe(77_700 - 11_100);
    expect(await montants()).toEqual([11_100, 22_200, 66_600]);
    expect((await versements()).map((v) => v.statut)).toEqual(["validee", "reprise", "validee"]);
  });

  it("première somme virée, puis tout est remboursé : elle reste, le complément est annulé", async () => {
    const c1 = await commande(a1, 2);
    await constater();
    await valider();
    const c2 = await commande(a1, 4);
    await constater();
    await valider();
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, montantCents: 11_100 },
      data: { statut: "versee" },
    });
    await prisma.commissionApporteur.updateMany({
      where: { id: { in: [c1, c2] } },
      data: { statut: "annulee" },
    });
    await constater();
    const { id, statut } = await primeDe(a1);
    expect(statut).toBe("a_reprendre");
    expect((await sommes()).map((c) => c.litigeDepuis !== null)).toEqual([false, true]);
    expect(await actions.confirmerReprisePrime(id, "client remboursé")).toEqual({ ok: true });
    expect((await sommes()).map((c) => c.statut)).toEqual(["versee", "annulee"]);
    expect(await primeDe(a1)).toMatchObject({ statut: "validee", montantHtCents: 11_100 });
    await prisma.commissionApporteur.updateMany({
      where: { id: { in: [c1, c2] } },
      data: { statut: "due" },
    });
    await commande(a1, 4);
    expect((await constater()).interrompu).toBeNull();
    expect(await valider()).toEqual({ ok: true });
    expect(await montants()).toEqual([11_100, 22_200, 66_600]);
  });

  /** Toutes les Journées remboursées, reprise confirmée, puis les mêmes Journées de nouveau dues. */
  const reprendreTout = async (commandes: string[]) => {
    const where = { id: { in: commandes } };
    await prisma.commissionApporteur.updateMany({ where, data: { statut: "annulee" } });
    await constater();
    const { id } = await primeDe(a1);
    expect(await actions.confirmerReprisePrime(id, "client remboursé")).toEqual({ ok: true });
    await prisma.commissionApporteur.updateMany({ where, data: { statut: "due" } });
  };
  const sommeDe = async (montantCents: number, data: Record<string, unknown>) =>
    prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, activite: "prime_challenge", montantCents },
      data,
    });
  const gagner = async (journees: number) => {
    const id = await commande(a1, journees);
    expect((await constater()).interrompu).toBeNull();
    expect(await valider()).toEqual({ ok: true });
    return id;
  };
  /** Constat au niveau regagné : une alerte, aucune somme créée. */
  const regagne = async () => {
    h.alertes.length = 0;
    h.role = "super_admin";
    const avant = await montants();
    expect((await constater()).interrompu).toBeNull();
    expect(h.alertes).toContain("challenge_niveau_regagne");
    expect(await montants()).toEqual(avant);
    expect((await versements()).some((v) => v.statut === "a_valider")).toBe(false);
  };

  it("cas A, première somme virée, compléments repris : niveau regagné, alerte sans paiement", async () => {
    const c1 = await gagner(2);
    await sommeDe(11_100, { statut: "versee" });
    const c2 = await gagner(4);
    const c3 = await gagner(4);
    await reprendreTout([c1, c2, c3]);
    await regagne();
  });

  it("cas B, complément viré, première somme suspendue puis reprise : alerte sans paiement", async () => {
    const c1 = await gagner(2);
    await sommeDe(11_100, { litigeDepuis: new Date() });
    const c2 = await gagner(4);
    await sommeDe(22_200, { statut: "versee" });
    await reprendreTout([c1, c2]);
    await commande(a1, 4);
    await regagne();
  });

  it("cas C, première somme annulée à la main : silence au même niveau, alerte au suivant", async () => {
    await gagner(2);
    await gagner(4);
    await sommeDe(11_100, { statut: "annulee" });
    h.alertes.length = 0;
    h.role = "super_admin";
    await constater();
    expect(h.alertes).not.toContain("challenge_niveau_regagne");
    await commande(a1, 4);
    await regagne();
  });

  it("contrat fini entre les commandes et leurs factures : le constat ne baisse pas la somme validée", async () => {
    const c = await commande(a1, 2);
    await commande(a1, 8);
    const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: c } });
    await prisma.factureFormation.update({
      where: { id: factureId },
      data: { emiseAt: new Date("2020-01-08T10:00:00Z") },
    });
    await prisma.devis.updateMany({
      where: { clientId },
      data: { acceptedAt: new Date("2020-01-05T10:00:00Z") },
    });
    const reglement = "Le contrat doit être en cours le jour où le client signe la commande.";
    const fiche = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: challengeId } });
    const reglementSha256 = (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
      {
        titre: fiche.titre,
        debutLe: "2020-01-01",
        finLe: "2020-01-31",
        paiementJusquAu: "2020-03-31",
        produit: fiche.produit,
        critere: fiche.critere,
        seuil: fiche.seuil,
        primeHtCents: fiche.primeHtCents,
        reglement,
      },
      NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
    );
    // Règlement figé par la base à la publication : levé pour ce seul essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengeApporteur.update({
        where: { id: challengeId },
        data: { reglement, reglementSha256 },
      });
    });
    await prisma.apporteurReseau.update({
      where: { id: a1 },
      data: { resilieAt: new Date("2020-01-12T10:00:00Z") },
    });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    await constater();
    expect(await montants()).toEqual([77_700]);
  });

  it("prime gardée : gel levé et versements de nouveau validés", async () => {
    const c1 = await commande(a1, 6);
    await constater();
    await valider();
    await prisma.commissionApporteur.update({ where: { id: c1 }, data: { statut: "annulee" } });
    await constater();
    expect((await versements())[0]!.statut).toBe("a_reprendre");
    expect(await actions.garderPrime((await primeDe(a1)).id, "geste")).toEqual({ ok: true });
    expect((await versements())[0]!.statut).toBe("validee");
    expect((await sommes())[0]!.litigeDepuis).toBeNull();
  });

  it("la base refuse le complément d'une personne : la suivante est tout de même traitée", async () => {
    const a2 = await nouvelApporteur();
    await commande(a1, 2);
    const rembourse = await commande(a2, 2);
    await constater();
    await valider(a1);
    await valider(a2);
    await commande(a1, 4);
    await prisma.commissionApporteur.update({
      where: { id: rembourse },
      data: { statut: "annulee" },
    });
    const { id } = await primeDe(a1);
    await prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION essai_refus() RETURNS trigger AS $$ BEGIN IF NEW."prime_id" = '${id}' THEN RAISE EXCEPTION 'refus d''essai'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER essai_refus_trg BEFORE INSERT ON "challenges_primes_versements" FOR EACH ROW EXECUTE FUNCTION essai_refus()`,
    );
    try {
      expect((await constater()).interrompu).toBe("technique");
    } finally {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER essai_refus_trg ON "challenges_primes_versements"`,
      );
      await prisma.$executeRawUnsafe(`DROP FUNCTION essai_refus()`);
    }
    expect((await primeDe(a2)).statut).toBe("a_reprendre");
    expect(h.alertes).toContain("challenge_prime_non_recomptee");
    expect((await constater()).interrompu).toBeNull();
    expect(await valider(a1)).toEqual({ ok: true });
  });

  describe("factures attendues : chaque versement dit son challenge, son montant et sa date", () => {
    // Sans phrase sur l'ordre des Journées : les deux lectures (paiements, factures) doivent s'accorder.
    const REGLE =
      "Chaque niveau est versé au plus tard 30 jours après le paiement en entier de la Journée qui le fait atteindre.";
    const attendues = async () => {
      const { lirePrimesAttendues } = await import("@/features/apporteurs-reseau/facture-recue");
      return (await lirePrimesAttendues({ apporteurId: a1 }))
        .sort((a, b) => a.montantCents - b.montantCents)
        .map((p) => [p.montantCents, p.challengeTitre, p.complement, p.datePromise]);
    };
    /** Une commande payée le jour dit : chaque niveau a alors sa propre date promise. */
    const payee = async (journees: number, jour: string) => {
      const id = await commande(a1, journees);
      const c = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id } });
      await prisma.factureFormation.update({
        where: { id: c.factureId },
        data: { paidAt: new Date(`${jour}T10:00:00Z`) },
      });
    };
    const monter = async () => {
      // Le règlement n'entre pas dans le calcul des montants : seule la date promise s'y lit.
      const { reglement } = await prisma.challengeApporteur.findUniqueOrThrow({
        where: { id: challengeId },
      });
      const dater = (texte: string) =>
        prisma.challengeApporteur.update({
          where: { id: challengeId },
          data: { reglement: texte },
        });
      const etape = async (journees: number, jour: string) => {
        await dater(reglement);
        await payee(journees, jour);
        await constater();
        expect(await valider()).toEqual({ ok: true });
        await dater(REGLE);
      };
      return etape;
    };
    const P1 = [11_100, "Challenge d'essai", false, "2020-02-19"];
    const C1 = [22_200, "Challenge d'essai", true, "2020-03-02"];
    const C2 = [44_400, "Challenge d'essai", true, "2020-03-12"];

    beforeEach(() => h.sansAvenant.clear());

    it("sans avenant : prime seule, puis un et deux compléments", async () => {
      h.sansAvenant.add(a1);
      const etape = await monter();
      await etape(2, "2020-01-20");
      expect(await attendues()).toEqual([P1]);
      await etape(4, "2020-02-01");
      expect(await attendues()).toEqual([P1, C1]);
      await etape(4, "2020-02-11");
      expect(await attendues()).toEqual([P1, C1, C2]);
    });

    it("facture reçue pour le complément et pas pour la prime : sa date, et seul lui sort", async () => {
      h.sansAvenant.add(a1);
      const etape = await monter();
      await etape(2, "2020-01-20");
      await etape(4, "2020-02-01");
      const { declarerConforme, lirePrimesAttendues } =
        await import("@/features/apporteurs-reseau/facture-recue");
      const complement = (await lirePrimesAttendues({ apporteurId: a1 })).find(
        (p) => p.complement,
      )!;
      const id = randomUUID();
      await prisma.apporteurFactureRecue.create({
        data: {
          id,
          apporteurId: a1,
          numeroFournisseur: "F-C",
          numeroNorme: `FC${id}`,
          dateFacture: new Date("2020-02-12"),
          recueLe: new Date("2020-02-12"),
          regimeTva: "franchise_293b",
          totalHtCents: 22_200,
          totalTvaCents: 0,
          totalTtcCents: 22_200,
          commissionIds: [complement.commissionId],
          cleR2: `essai-${id}`,
          sha256: "0".repeat(64),
          taille: 1,
          saisiePar: "adm-2",
        },
      });
      const { CASES_CONTROLE } = await import("@/features/apporteurs-reseau/facture-recue-regles");
      expect(
        await declarerConforme({ id, cases: Object.keys(CASES_CONTROLE), adminId: "adm-1" }),
      ).toMatchObject({ ok: true });
      expect(await attendues()).toEqual([P1]);
      const f = await prisma.apporteurFactureRecue.findUniqueOrThrow({ where: { id } });
      expect(f.echeanceLe?.toISOString().slice(0, 10)).toBe("2020-03-02");
    });

    it("avec l'avenant : aucune facture attendue, prime et compléments", async () => {
      const etape = await monter();
      await etape(2, "2020-01-20");
      await etape(4, "2020-02-01");
      await etape(4, "2020-02-11");
      expect(await attendues()).toEqual([]);
    });

    it("une facture pour la prime et son complément : la date du complément tient encore", async () => {
      h.sansAvenant.add(a1);
      const etape = await monter();
      await etape(2, "2020-01-20");
      await etape(4, "2020-02-01");
      const { declarerConforme, lirePrimesAttendues } =
        await import("@/features/apporteurs-reseau/facture-recue");
      const { CASES_CONTROLE } = await import("@/features/apporteurs-reseau/facture-recue-regles");
      const id = randomUUID();
      // Reçue le 20/02 : trop tard pour le 19/02 (prime), à temps pour le 02/03 (complément).
      await prisma.apporteurFactureRecue.create({
        data: {
          id,
          apporteurId: a1,
          numeroFournisseur: "F-2",
          numeroNorme: `F2${id}`,
          dateFacture: new Date("2020-02-20"),
          recueLe: new Date("2020-02-20"),
          regimeTva: "franchise_293b",
          totalHtCents: 33_300,
          totalTvaCents: 0,
          totalTtcCents: 33_300,
          commissionIds: (await lirePrimesAttendues({ apporteurId: a1 })).map(
            (p) => p.commissionId,
          ),
          cleR2: `essai-${id}`,
          sha256: "0".repeat(64),
          taille: 1,
          saisiePar: "adm-2",
        },
      });
      expect(
        await declarerConforme({ id, cases: Object.keys(CASES_CONTROLE), adminId: "adm-1" }),
      ).toMatchObject({ ok: true });
      const f = await prisma.apporteurFactureRecue.findUniqueOrThrow({ where: { id } });
      expect(f.echeanceLe?.toISOString().slice(0, 10)).toBe("2020-03-02");
    });

    it("niveau 2 sauté : le complément unique garde la date du niveau 2, puis celle du 3", async () => {
      h.sansAvenant.add(a1);
      const etape = await monter();
      await etape(2, "2020-01-20");
      await payee(4, "2020-02-01");
      await prisma.challengeApporteur.update({
        where: { id: challengeId },
        data: { reglement: "Règlement d'essai." },
      });
      await etape(4, "2020-02-11");
      expect(await attendues()).toEqual([P1, [66_600, "Challenge d'essai", true, "2020-03-02"]]);
      const { lirePrimesAttendues } = await import("@/features/apporteurs-reseau/facture-recue");
      const c = (await lirePrimesAttendues({ apporteurId: a1 })).find((p) => p.complement);
      expect(c?.datesPromises).toEqual(["2020-03-02", "2020-03-12"]);
    });

    it("prime gelée : la console ne propose plus d'envoyer le détail", async () => {
      h.sansAvenant.add(a1);
      const etape = await monter();
      await etape(2, "2020-01-20");
      await prisma.apporteurReseau.update({
        where: { id: a1 },
        data: { regimeTva: "franchise_293b" },
      });
      const { BlocFacturesRecues } =
        await import("@/components/admin/apporteurs/commissions/BlocFacturesRecues");
      const { renderToStaticMarkup } = await import("react-dom/server");
      const bloc = async () =>
        renderToStaticMarkup((await BlocFacturesRecues({ base: "/x", peutFacturer: true }))!);
      expect(await bloc()).toContain("Envoyez le détail du calcul");
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: a1, activite: "prime_challenge" },
        data: { litigeDepuis: new Date(), litigeMotif: "Essai" },
      });
      const html = await bloc();
      expect(html).toContain("Prime suspendue");
      expect(html).not.toContain("Envoyez le détail du calcul");
      expect(html).not.toContain("Voir le texte à envoyer");
    });
  });

  describe("ramener au niveau atteint", () => {
    const vives = async () =>
      (await sommes())
        .filter((c) => !["annulee", "retenue", "reprise"].includes(c.statut))
        .map((c) => c.montantCents);
    const facturer = (montantCents: number) =>
      prisma.commissionApporteur.updateMany({
        where: { apporteurId: a1, montantCents, statut: "due" },
        data: {
          autofactureNumero: `ESSAI-AF-${randomUUID().slice(0, 12)}`,
          autofactureEmiseAt: new Date("2020-02-05T10:00:00Z"),
        },
      });
    const annuler = (id: string) =>
      prisma.commissionApporteur.update({ where: { id }, data: { statut: "annulee" } });
    const ramener = async () =>
      actions.ramenerAuNiveau((await primeDe(a1)).id, "autofacture trop haute");

    /** 333 d'un coup, facturés, puis retour à 2 Journées. */
    const premiereFacturee = async () => {
      await commande(a1, 2);
      const c = await commande(a1, 4);
      await constater();
      await valider();
      await facturer(33_300);
      await annuler(c);
      await constater();
    };

    it("première ligne facturée : une seule ligne neuve, malgré deux clics et un constat", async () => {
      await premiereFacturee();
      expect((await sommes())[0]!.litigeMotif).toContain("[niveau à vérifier]");
      const r = await Promise.all([ramener(), ramener(), constater()]);
      expect(r.filter((x) => "ok" in x && x.ok)).toHaveLength(1);
      await constater();
      expect(await vives()).toEqual([11_100]);
      const p = await primeDe(a1);
      expect(p).toMatchObject({ statut: "validee", montantHtCents: 11_100, palierRang: 1 });
      expect((await sommes()).find((c) => c.id === p.commissionId)!.montantCents).toBe(11_100);
      expect((await versements()).filter((v) => v.statut === "validee")).toHaveLength(1);
      // Le compte remonte : jamais plus que le niveau atteint.
      await commande(a1, 4);
      await constater();
      expect(await valider()).toEqual({ ok: true });
      expect(await vives()).toEqual([11_100, 22_200]);
    });

    it("payée sur la facture de la personne : aucun avoir, et la ligne neuve attend SA facture", async () => {
      await commande(a1, 2);
      const c = await commande(a1, 4);
      await constater();
      await valider();
      const { id } = (await sommes())[0]!;
      const reference = `AXI-FRA-2020-${String(Math.floor(Math.random() * 9000) + 1000)}`;
      await prisma.commissionApporteur.update({
        where: { id },
        data: {
          autofactureNumero: reference,
          autofactureEmiseAt: new Date("2020-02-05T10:00:00Z"),
        },
      });
      await prisma.apporteurFactureRecue.create({
        data: {
          apporteurId: a1,
          numeroFournisseur: "F-1",
          numeroNorme: "F-1",
          dateFacture: new Date("2020-02-04"),
          recueLe: new Date("2020-02-05"),
          regimeTva: "franchise_293b",
          totalHtCents: 33_300,
          totalTvaCents: 0,
          totalTtcCents: 33_300,
          commissionIds: [id],
          cleR2: `essai/${id}.pdf`,
          sha256: "a".repeat(64),
          taille: 10,
          saisiePar: "adm-1",
          statut: "conforme",
          reference,
          echeanceLe: new Date("2020-03-06"),
          mentions: ["personne", "societe", "numero_date", "objet", "montants", "paiement"],
          decideePar: "adm-1",
          decideeAt: new Date("2020-02-05T10:00:00Z"),
        },
      });
      await annuler(c);
      await constater();
      expect(await ramener()).toEqual({ ok: true });
      const lignes = await sommes();
      expect(lignes.filter((l) => l.avoirNumero !== null)).toEqual([]);
      expect(await vives()).toEqual([11_100]);
      const neuve = lignes.find((l) => l.statut === "due")!;
      expect(neuve.autofactureAttenteMotif).toBe("la facture à établir par l'apporteur");
    });

    it("une seule facture de la personne pour trois versements : un clic suffit", async () => {
      await commande(a1, 2);
      await constater();
      await valider();
      const c2 = await commande(a1, 4);
      await constater();
      await valider();
      const c3 = await commande(a1, 4);
      await constater();
      await valider();
      const ids = (await sommes()).map((l) => l.id);
      const reference = `AXI-FRA-2020-${String(Math.floor(Math.random() * 9000) + 1000)}`;
      await prisma.commissionApporteur.updateMany({
        where: { id: { in: ids } },
        data: {
          autofactureNumero: reference,
          autofactureEmiseAt: new Date("2020-02-05T10:00:00Z"),
        },
      });
      await prisma.apporteurFactureRecue.create({
        data: {
          apporteurId: a1,
          numeroFournisseur: "F-3",
          numeroNorme: "F-3",
          dateFacture: new Date("2020-02-04"),
          recueLe: new Date("2020-02-05"),
          regimeTva: "franchise_293b",
          totalHtCents: 77_700,
          totalTvaCents: 0,
          totalTtcCents: 77_700,
          commissionIds: ids,
          cleR2: "essai/F-3.pdf",
          sha256: "c".repeat(64),
          taille: 10,
          saisiePar: "adm-1",
          statut: "conforme",
          reference,
          echeanceLe: new Date("2020-03-06"),
          mentions: ["personne", "societe", "numero_date", "objet", "montants", "paiement"],
          decideePar: "adm-1",
          decideeAt: new Date("2020-02-05T10:00:00Z"),
        },
      });
      await annuler(c2);
      await annuler(c3);
      await constater();
      const { prevenirAjustement } = await import("@/features/apporteurs-reseau/avoir-client");
      vi.mocked(prevenirAjustement).mockClear();
      expect(await ramener()).toEqual({ ok: true });
      // Facture retirée : la console demande de prévenir la personne, aucun e-mail partiel.
      expect(prevenirAjustement).not.toHaveBeenCalled();
      expect(await vives()).toEqual([11_100]);
      expect((await sommes()).filter((l) => l.avoirNumero !== null)).toEqual([]);
    });

    it("complément facturé après une somme virée : la somme virée reste, le manque seul repart", async () => {
      await commande(a1, 2);
      await constater();
      await valider();
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: a1, montantCents: 11_100 },
        data: { statut: "versee" },
      });
      await commande(a1, 4);
      const c3 = await commande(a1, 4);
      await constater();
      await valider();
      await facturer(66_600);
      await annuler(c3);
      await constater();
      expect(await ramener()).toEqual({ ok: true });
      await constater();
      expect(await vives()).toEqual([11_100, 22_200]);
      expect(await primeDe(a1)).toMatchObject({ montantHtCents: 33_300, palierRang: 2 });
    });

    it("échec après l'avoir : le second clic termine, un seul avoir", async () => {
      await premiereFacturee();
      const { id } = await primeDe(a1);
      await prisma.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION essai_refus() RETURNS trigger AS $$ BEGIN IF NEW."id" = '${id}' THEN RAISE EXCEPTION 'refus d''essai'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER essai_refus_trg BEFORE UPDATE ON "challenges_primes" FOR EACH ROW EXECUTE FUNCTION essai_refus()`,
      );
      try {
        expect(await ramener()).toMatchObject({ ok: false, code: "technique" });
      } finally {
        await prisma.$executeRawUnsafe(`DROP TRIGGER essai_refus_trg ON "challenges_primes"`);
        await prisma.$executeRawUnsafe(`DROP FUNCTION essai_refus()`);
      }
      expect(await vives()).toEqual([]);
      await constater();
      expect(await ramener()).toEqual({ ok: true });
      expect(await vives()).toEqual([11_100]);
      expect(
        await prisma.commissionApporteur.count({
          where: { apporteurId: a1, statut: "reprise", avoirNumero: { not: null } },
        }),
      ).toBe(1);
    });

    /** Fait échouer l'écriture de la prime, donc le geste APRÈS son avoir. */
    const enPanne = async (geste: () => Promise<unknown>) => {
      const { id } = await primeDe(a1);
      await prisma.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION essai_refus() RETURNS trigger AS $$ BEGIN IF NEW."id" = '${id}' THEN RAISE EXCEPTION 'refus d''essai'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
      );
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER essai_refus_trg BEFORE UPDATE ON "challenges_primes" FOR EACH ROW EXECUTE FUNCTION essai_refus()`,
      );
      try {
        await geste();
      } finally {
        await prisma.$executeRawUnsafe(`DROP TRIGGER essai_refus_trg ON "challenges_primes"`);
        await prisma.$executeRawUnsafe(`DROP FUNCTION essai_refus()`);
      }
    };

    it("panne après l'avoir puis compte remonté : 333 reviennent, puis 444 à valider, 777 en tout", async () => {
      await premiereFacturee();
      await enPanne(async () =>
        expect(await ramener()).toMatchObject({ ok: false, code: "technique" }),
      );
      await commande(a1, 8);
      await constater();
      expect(await ramener()).toEqual({ ok: true });
      expect(await vives()).toEqual([33_300]);
      await constater();
      expect(await valider()).toEqual({ ok: true });
      expect(await vives()).toEqual([33_300, 44_400]);
      expect(await primeDe(a1)).toMatchObject({ montantHtCents: 77_700, palierRang: 3 });
    });

    it("rejet sur une somme déjà facturée : jamais libre, puis ramenée au niveau atteint", async () => {
      vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
      const { rejeterEncaissement } = await import("@/features/apporteurs-reseau/facturation");
      const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
      await commande(a1, 2);
      const seconde = await commande(a1, 4);
      await constater();
      await valider();
      await facturer(33_300);
      const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
        where: { id: seconde },
      });
      await prisma.payment.deleteMany({ where: { factureFormationId: factureId } });
      const paiement = await prisma.payment.create({
        data: {
          factureFormationId: factureId,
          provider: "manual_check",
          type: "balance",
          status: "succeeded",
          amountCents: 480_000,
          paidAt: new Date("2020-01-20T10:00:00Z"),
        },
      });
      const rejet = await rejeterEncaissement({
        paymentId: paiement.id,
        motif: "Rejet d'essai",
        acteurId: null as unknown as string,
      });
      expect(rejet.ok).toBe(true);
      await constater();
      const { id } = (await sommes())[0]!;
      expect(await leverSuspension(id, null, APRES)).toMatchObject({ ok: false });
      expect((await sommes())[0]!.litigeMotif).toContain("[niveau à vérifier]");
      expect(await ramener()).toEqual({ ok: true });
      expect(await vives()).toEqual([11_100]);
      await prisma.payment.deleteMany({ where: { factureFormationId: factureId } });
    });

    it.each(["true", "false"])(
      "constat en panne pendant la levée, réglage du rejet à %s : la somme n'est jamais libre",
      async (reglage) => {
        const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
        await commande(a1, 2);
        const c = await commande(a1, 4);
        await constater();
        await valider();
        await facturer(33_300);
        const { id } = (await sommes())[0]!;
        await prisma.commissionApporteur.update({
          where: { id },
          data: { litigeDepuis: APRES, litigeMotif: "[encaissement rejeté] essai" },
        });
        await annuler(c);
        vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", reglage);
        const table = prisma.challengeApporteur as unknown as { findMany: unknown };
        const lire = table.findMany;
        table.findMany = async () => {
          throw new Error("panne d'essai");
        };
        try {
          await leverSuspension(id, null, APRES);
        } finally {
          table.findMany = lire;
        }
        expect((await sommes())[0]!.litigeMotif).toContain("[niveau à vérifier]");
        expect(await ramener()).toEqual({ ok: true });
        expect(await vives()).toEqual([11_100]);
      },
    );

    it("lot commandé sur la ligne à ramener : refusé, aucune ligne touchée", async () => {
      await commande(a1, 2);
      const c = await commande(a1, 4);
      await constater();
      await valider();
      await facturer(11_100 * 3);
      await annuler(c);
      await constater();
      const { id: primeId } = await primeDe(a1);
      await prisma.challengeRemiseLot.create({
        data: {
          primeId,
          palierRang: 2,
          typeRecompense: "coffret",
          libelle: "Coffret d'essai",
          valeurHtCents: 33_300,
          statut: "commande",
          fournisseur: "Maison",
          commandeLe: new Date(),
        },
      });
      const avant = await sommes();
      expect(await ramener()).toMatchObject({ ok: false, code: "lot_commande" });
      expect(await sommes()).toEqual(avant);
    });

    it("contrat fini entre la commande et la facture : ramené au niveau commandé, 333", async () => {
      await commande(a1, 6);
      const c = await commande(a1, 4);
      await prisma.devis.updateMany({
        where: { clientId },
        data: { acceptedAt: new Date("2020-01-05T10:00:00Z") },
      });
      await prisma.apporteurReseau.update({
        where: { id: a1 },
        data: { resilieAt: new Date("2020-01-12T10:00:00Z") },
      });
      await constater();
      expect(await valider()).toEqual({ ok: true });
      await facturer(77_700);
      await annuler(c);
      await constater();
      expect(await ramener()).toEqual({ ok: true });
      expect(await vives()).toEqual([33_300]);
    });

    it.each([
      ["commandé, ligne pas encore facturée : le constat la suspend, sans la baisser", true],
      ["choisi, puis prime ramenée : la commande à l'ancienne valeur est refusée", false],
    ])("lot %s", async (_, commandeAvant) => {
      const lots = await import("@/features/apporteurs-reseau/challenge-recompenses");
      await prisma.challengePalier.updateMany({
        where: { challengeId, rang: 2 },
        data: { typeRecompense: "coffret", libelleRecompense: "Coffret", valeurHtCents: 33_300 },
      });
      await commande(a1, 2);
      const c = await commande(a1, 4);
      await constater();
      await valider();
      const { id: primeId } = await primeDe(a1);
      const choix = await lots.choisirLot({ primeId, apporteurId: a1, index: 0 });
      const id = (choix as { id: string }).id;
      const commander = () =>
        lots.marquerLotCommande(id, "adm-1", {
          fournisseur: "Maison",
          commandeLe: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
            new Date(),
          ),
          montantTtcCents: 33_300,
        });
      if (commandeAvant) expect(await commander()).toMatchObject({ ok: true });
      await annuler(c);
      await constater();
      if (!commandeAvant) {
        expect(await vives()).toEqual([11_100]);
        expect(await commander()).toEqual({ ok: false, code: "valeur" });
        return;
      }
      expect(await vives()).toEqual([33_300]);
      expect((await sommes())[0]!.litigeMotif).toContain("[niveau à vérifier]");
      expect(await ramener()).toMatchObject({ ok: false, code: "lot_commande" });
      // Commande annulée et remboursée : le constat suivant baisse la ligne et la libère.
      expect(await lots.refuserLot(id, "adm-1", "commande annulée", true)).toMatchObject({
        ok: true,
      });
      await constater();
      expect(await vives()).toEqual([11_100]);
      expect((await sommes())[0]!.litigeDepuis).toBeNull();
    });

    it("suspendue à la main avant la baisse, puis levée : rien de virable, puis 111", async () => {
      const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
      await commande(a1, 2);
      const c = await commande(a1, 4);
      await constater();
      await valider();
      await facturer(33_300);
      const { id } = (await sommes())[0]!;
      await prisma.commissionApporteur.update({
        where: { id },
        data: { litigeDepuis: APRES, litigeMotif: "à vérifier" },
      });
      await annuler(c);
      await constater();
      expect(await leverSuspension(id, "adm-1", APRES)).toMatchObject({
        ok: false,
        message: expect.stringContaining("reposée"),
      });
      const virables = (await sommes()).filter(
        (x) => x.statut === "due" && x.litigeDepuis === null,
      );
      expect(virables).toEqual([]);
      expect(await ramener()).toEqual({ ok: true });
      expect(await vives()).toEqual([11_100]);
    });
  });
});
