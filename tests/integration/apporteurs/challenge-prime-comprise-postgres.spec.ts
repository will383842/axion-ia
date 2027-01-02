/**
 * La prime d'un challenge du mois comprise dans les niveaux d'un challenge de démarrage, contre un vrai
 * Postgres. Montants, dates et personnes INVENTÉS. L'année est tirée au sort : un seul challenge du mois
 * doit couvrir le mois lu, même si la base garde les essais précédents.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-prime-comprise-postgres.spec.ts
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as string[],
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4e",
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string; jobId: string }) => {
    h.alertes.push(a.jobId);
    return true;
  },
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

const AN = 3000 + randomInt(5000);
const J = (mois: string, jour: string) => `${AN}-${mois}-${jour}`;
const D = (j: string, heure = "10:00") => new Date(`${j}T${heure}:00.000Z`);

const DEMARRAGE = [
  [1, 110],
  [2, 220],
  [3, 330],
  [4, 440],
  [8, 900],
  [12, 1_700],
] as const;
const MARS = [
  [3, 130],
  [5, 470],
  [12, 1_700],
] as const;
const paliersDe = (l: ReadonlyArray<readonly [number, number]>) =>
  l.map(([seuil, euros], i) => ({ marche: i + 1, seuil, montantHtCents: euros * 100 }));

const PHRASE_1 = `Les montants des niveaux à 8 et à 12 journées comprennent la prime du challenge de mars ${AN}.`;
const PHRASE_2 = `Tant qu'une de vos journées facturées en mars ${AN} attend son paiement, et jusqu'au 15 mai ${AN} au plus tard, ces niveaux ne sont pas versés.`;
const REGLEMENT = `Règlement inventé. ${PHRASE_1} ${PHRASE_2}`;

describe.skipIf(!jetable)("prime du mois comprise dans les niveaux, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let M: typeof import("@/features/apporteurs-reseau/challenge-prime-comprise");
  let paliers: typeof import("@/features/apporteurs-reseau/challenge-paliers");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  const challenges: string[] = [];
  let mensuel = "";
  let demarrage = "";

  async function creerChallenge(o: {
    niveau: "mensuel" | "demarrage";
    debut: string;
    fin: string;
    paiement: string;
    niveaux: ReadonlyArray<readonly [number, number]>;
    reglement?: string;
    statut?: string;
    archiveAt?: Date;
  }): Promise<string> {
    const id = randomUUID();
    challenges.push(id);
    const regle = {
      titre: "Challenge d'essai",
      debutLe: o.debut,
      finLe: o.fin,
      paiementJusquAu: o.paiement,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: o.niveaux[0]![0],
      primeHtCents: o.niveaux[0]![1] * 100,
      reglement: o.reglement ?? "Règlement d'essai.",
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: D(o.debut, "00:00"),
        finLe: D(o.fin, "00:00"),
        paiementJusquAu: D(o.paiement, "00:00"),
        reglementSha256: empreinteChallenge(regle, paliersDe(o.niveaux)),
        niveau: o.niveau,
        version: 1,
        statut: o.statut ?? "publie",
        publieAt: D(o.debut, "08:00"),
        ...(o.archiveAt ? { archiveAt: o.archiveAt } : {}),
      },
    });
    await prisma.challengePalier.createMany({
      data: paliersDe(o.niveaux).map((p) => ({
        challengeId: id,
        versionReglement: 1,
        rang: p.marche,
        seuilJournees: p.seuil,
        montantHtCents: p.montantHtCents,
        libelle: `Palier ${p.marche}`,
      })),
    });
    return id;
  }

  /** Un apporteur signé qui a présenté une entreprise (son client). */
  async function personne() {
    const id = randomUUID();
    const clientId = randomUUID();
    const siren = String(randomInt(100_000_000, 999_999_999));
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
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
        siren,
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: id,
        siren,
        denomination: "Client d'essai",
        personneNom: "x",
        personneEmail: "x",
        recueAt: new Date("2019-02-01T10:00:00Z"),
        statut: "confirmee",
        confirmeeAt: new Date("2019-02-02T10:00:00Z"),
        protegeeJusquAt: D(J("12", "31")),
      },
    });
    return { id, clientId };
  }
  type Personne = Awaited<ReturnType<typeof personne>>;

  /** Une commande de `journees` Journées, facturée un jour, payée ou non (avec sa commission). */
  async function commande(
    p: Personne,
    journees: number,
    factureeLe: string,
    payeeLe: string | null,
  ) {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const ht = 100_000 * journees;
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId: p.clientId,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: D(J("12", "31")),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId: p.clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: ht,
        statut: payeeLe ? "payee" : "emise",
        emiseAt: D(factureeLe),
        paidAt: payeeLe ? D(payeeLe) : null,
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: ht / 5,
        montantTtcCents: ht + ht / 5,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    if (payeeLe) await commissionner(p, facture.id, ht);
    return { facture, devis, lignes, ht };
  }
  const commissionner = (p: Personne, factureId: string, ht: number) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId,
        activite: "formation",
        factureHtCents: ht,
        montantCents: 1_000,
        statut: "due",
      },
    });

  async function payer(p: Personne, c: Awaited<ReturnType<typeof commande>>, le: string) {
    await prisma.factureFormation.update({
      where: { id: c.facture.id },
      data: { statut: "payee", paidAt: D(le) },
    });
    await commissionner(p, c.facture.id, c.ht);
  }

  /** Remboursement total : avoir, et commission annulée. */
  async function rembourser(p: Personne, c: Awaited<ReturnType<typeof commande>>) {
    await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
        clientId: p.clientId,
        avoirDeId: c.facture.id,
        lignes: c.lignes,
        montantHtCents: -c.ht,
        statut: "emise",
        emiseAt: D(J("04", "02")),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: -c.ht / 5,
        montantTtcCents: -(c.ht + c.ht / 5),
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    await prisma.commissionApporteur.updateMany({
      where: { factureId: c.facture.id },
      data: { statut: "annulee" },
    });
  }

  const prime = (p: Personne, donnees: Record<string, unknown> = {}) =>
    prisma.challengePrime.create({
      data: {
        challengeId: mensuel,
        apporteurId: p.id,
        statut: "a_valider",
        atteintLe: D(J("03", "20"), "00:00"),
        nbJournees: 5,
        preuves: [],
        palierRang: 2,
        montantHtCents: 47_000,
        // Les contraintes de la base : un refus a son motif, une correction tous ses champs.
        ...(donnees["statut"] === "refusee" ? { motif: "Motif d'essai" } : {}),
        ...(donnees["montantCorrigeHtCents"] !== undefined
          ? {
              correctionCode: "erreur_calcul",
              correctionMotif: "Motif d'essai",
              corrigeePar: h.admin,
              corrigeeAt: D(J("05", "01")),
            }
          : {}),
        ...donnees,
      },
    });
  /** Une commission de prime virée (ou autre statut) sur le challenge du mois. */
  const virement = (p: Personne, cents: number, statut = "versee", palier?: string) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId: randomUUID(),
        activite: "prime_challenge",
        palier: palier ?? `challenge:${mensuel}`,
        factureHtCents: 0,
        montantCents: cents,
        statut: statut as "versee",
      },
    });

  const lire = async (p: Personne, aujourdhui = J("04", "20"), id = demarrage) =>
    M.lirePrimeCompriseDe({
      challenge: await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } }),
      apporteurId: p.id,
      aujourdhui,
      recompter: constat.recompterPrime,
    });
  const lue = async (p: Personne, aujourdhui?: string) => {
    const r = await lire(p, aujourdhui);
    if (r.etat !== "lue") throw new Error(`lecture ${r.etat}`);
    return r;
  };
  /** Les Journées que le challenge de démarrage compte, et ce qu'il verse et garde. */
  async function demarrageDe(p: Personne, aujourdhui = J("05", "20")) {
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: demarrage } });
    const { nbJournees } = await constat.recompterPrime({ ...c, seuil: 1 }, p.id);
    const publies = (await paliers.lirePaliers([c])).get(c.id)!;
    const comprise = await lire(p, aujourdhui);
    const n = paliers.niveauxDeLaPersonne(
      publies,
      comprise,
      await paliers.lirePaliersDeLaVersion(demarrage, 1),
    );
    return {
      nbJournees,
      comprise,
      rangs: n.pourGarder.map((x) => x.marche),
      versables: n.pourVerser.map((x) => x.marche),
      du: (paliers.palierAtteint(n.pourVerser, nbJournees)?.montantHtCents ?? 0) / 100,
    };
  }

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    M = await import("@/features/apporteurs-reseau/challenge-prime-comprise");
    paliers = await import("@/features/apporteurs-reseau/challenge-paliers");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      create: {
        id: h.admin,
        email: "essai-comprise@exemple.invalid",
        passwordHash: "x",
        name: "Essai",
        role: "super_admin",
      },
      update: {},
    });
    mensuel = await creerChallenge({
      niveau: "mensuel",
      debut: J("03", "01"),
      fin: J("03", "31"),
      paiement: J("05", "15"),
      niveaux: MARS,
    });
    demarrage = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      reglement: REGLEMENT,
    });
  });
  beforeEach(() => {
    h.alertes.length = 0;
  });
  afterAll(async () => {
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: challenges } },
      data: { statut: "brouillon" },
    });
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it.each([
    [0, 8, 0, [1, 2, 3, 4, 5, 6], 900, 900],
    [0, 12, 0, [1, 2, 3, 4, 5, 6], 1_700, 1_700],
    [2, 10, 0, [1, 2, 3, 4, 5, 6], 1_700, 1_700],
    [3, 5, 130, [1, 2, 3, 4, 5, 6], 770, 900],
    [3, 9, 130, [1, 2, 3, 4, 5, 6], 1_570, 1_700],
    [4, 8, 130, [1, 2, 3, 4, 5, 6], 1_570, 1_700],
    [5, 0, 470, [1, 2, 3, 4, 6], 440, 910],
    [5, 3, 470, [1, 2, 3, 4, 6], 440, 910],
    [5, 7, 470, [1, 2, 3, 4, 6], 1_230, 1_700],
    [12, 0, 1_700, [1, 2, 3, 4], 440, 2_140],
    [12, 4, 1_700, [1, 2, 3, 4], 440, 2_140],
  ])("exemple : %i ventes en mars, %i après", async (mars, apres, j, rangs, dem, total) => {
    const p = await personne();
    if (mars) await commande(p, mars, J("03", "10"), J("03", "20"));
    if (apres) await commande(p, apres, J("04", "10"), J("04", "18"));
    const r = await demarrageDe(p);
    expect(r.nbJournees).toBe(mars + apres);
    expect(r.comprise).toMatchObject({ etat: "lue", primeHtCents: j * 100, attente: false });
    expect(r.rangs).toEqual(rangs);
    expect(r.du).toBe(dem);
    expect(r.du + j).toBe(total);
  });

  it("paiement tardif : attente, puis J selon le jour du paiement", async () => {
    const preparer = async () => {
      const p = await personne();
      await commande(p, 4, J("03", "10"), J("03", "20"));
      const cinquieme = await commande(p, 1, J("03", "25"), null);
      await commande(p, 8, J("04", "05"), J("04", "12"));
      return { p, cinquieme };
    };
    const a = await preparer();
    const le20 = await demarrageDe(a.p, J("04", "20"));
    expect(le20.comprise).toMatchObject({
      attente: true,
      ventesEnAttente: 1,
      primeHtCents: 13_000,
      finAttenteLe: J("05", "15"),
    });
    expect(le20.versables).toEqual([1, 2, 3, 4]);
    expect(le20.du).toBe(440);

    await payer(a.p, a.cinquieme, J("05", "10"));
    expect(await lue(a.p, J("05", "10"))).toMatchObject({
      attente: false,
      ventesEnAttente: 0,
      primeHtCents: 47_000,
      finAttenteLe: J("05", "10"),
    });

    const b = await preparer();
    expect(await lue(b.p, J("05", "15"))).toMatchObject({ attente: true });
    expect(await lue(b.p, J("05", "16"))).toMatchObject({
      attente: false,
      ventesEnAttente: 1,
      primeHtCents: 13_000,
    });
    await payer(b.p, b.cinquieme, J("05", "20"));
    expect(await lue(b.p, J("05", "21"))).toMatchObject({
      primeHtCents: 13_000,
      ventesEnAttente: 0,
      finAttenteLe: J("05", "15"),
    });
  });

  it("une facture impayée sans commission est invisible du recompte mais met en attente", async () => {
    const p = await personne();
    await commande(p, 4, J("03", "10"), J("03", "20"));
    await commande(p, 1, J("03", "25"), null);
    const ventes = await constat.lireVentes(true, true, true);
    expect(ventes.filter((v) => v.apporteurId === p.id)).toHaveLength(1);
    expect(await M.ventesDuMoisEnAttente(p.id, J("03", "01"), J("03", "31"))).toBe(1);
    expect(await M.ventesDuMoisEnAttente(p.id, J("04", "01"), J("04", "30"))).toBe(0);
    const autre = await personne();
    expect(await M.ventesDuMoisEnAttente(autre.id, J("03", "01"), J("03", "31"))).toBe(0);
  });

  it("une facture impayée annulée par avoir ne met pas en attente", async () => {
    const p = await personne();
    const c = await commande(p, 1, J("03", "25"), null);
    await rembourser(p, c);
    expect(await M.ventesDuMoisEnAttente(p.id, J("03", "01"), J("03", "31"))).toBe(0);
  });

  describe("décisions : 5 ventes en mars, 8 après, une vente de mars remboursée", () => {
    async function depart() {
      const p = await personne();
      const mars = [];
      for (let i = 0; i < 5; i++) mars.push(await commande(p, 1, J("03", "10"), J("03", "20")));
      await commande(p, 8, J("04", "05"), J("04", "12"));
      return { p, mars };
    }
    const J_de = async (p: Personne) => (await lue(p, J("05", "20"))).primeHtCents / 100;

    it("rien de viré : J = 130", async () => {
      const { p, mars } = await depart();
      expect(await J_de(p)).toBe(470);
      await rembourser(p, mars[0]!);
      expect(await J_de(p)).toBe(130);
    });
    it("mars déjà viré (470) : J = 470", async () => {
      const { p, mars } = await depart();
      await prime(p, { statut: "validee" });
      await virement(p, 47_000);
      await rembourser(p, mars[0]!);
      expect(await J_de(p)).toBe(470);
    });
    it("mars refusé par une personne, rien de viré : J = 0", async () => {
      const { p, mars } = await depart();
      await prime(p, { statut: "refusee", decideePar: h.admin });
      await rembourser(p, mars[0]!);
      expect(await J_de(p)).toBe(0);
    });
    it("mars corrigé à 300 à la main : J = 300", async () => {
      const { p, mars } = await depart();
      await prime(p, { montantCorrigeHtCents: 30_000 });
      await rembourser(p, mars[0]!);
      expect(await J_de(p)).toBe(300);
    });
  });

  describe("l'autre prime dans chaque état (5 ventes en mars : niveau 470)", () => {
    async function cinq() {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      return p;
    }
    const J_de = async (p: Personne) => (await lue(p)).primeHtCents / 100;

    it.each([
      ["absente", null],
      ["à valider", { statut: "a_valider" }],
      ["validée", { statut: "validee" }],
      ["refusée par le constat", { statut: "refusee", motif: "recompte sous le seuil" }],
      ["à reprendre", { statut: "a_reprendre" }],
    ])("%s : le niveau atteint", async (_n, d) => {
      const p = await cinq();
      if (d) await prime(p, d);
      expect(await J_de(p)).toBe(470);
    });
    it("virée au-delà du niveau : la somme virée", async () => {
      const p = await cinq();
      await prime(p, { statut: "validee" });
      await virement(p, 60_000);
      expect(await J_de(p)).toBe(600);
    });
    it("commission non virée : elle ne compte pas comme virée", async () => {
      const p = await cinq();
      await virement(p, 60_000, "due");
      expect(await J_de(p)).toBe(470);
    });
    it("refusée par une personne : 0 ; avec un virement : ce qui reste viré", async () => {
      const p = await cinq();
      await prime(p, { statut: "refusee", decideePar: h.admin });
      expect(await J_de(p)).toBe(0);
      await virement(p, 13_000);
      expect(await J_de(p)).toBe(130);
    });
    it("reprise : les lignes de reprise se retirent du viré", async () => {
      const p = await cinq();
      await prime(p, { statut: "reprise" });
      expect(await J_de(p)).toBe(0);
      const v = await virement(p, 47_000);
      await virement(p, -34_000, "reprise", `reprise-de:${v.id}`);
      expect(await J_de(p)).toBe(130);
    });
    it("corrigée : le plus grand du corrigé et du viré", async () => {
      const p = await cinq();
      await prime(p, { montantCorrigeHtCents: 30_000, statut: "validee" });
      expect(await J_de(p)).toBe(300);
      await virement(p, 47_000);
      expect(await J_de(p)).toBe(470);
    });
  });

  describe("illisible : jamais au-dessus des niveaux de la version 1", () => {
    async function avecVentes() {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      return p;
    }
    const demarrageAvec = (reglement: string) =>
      creerChallenge({
        niveau: "demarrage",
        debut: J("03", "01"),
        fin: J("06", "30"),
        paiement: J("07", "31"),
        niveaux: DEMARRAGE,
        reglement,
      });

    it.each([
      ["une seule phrase", `Règlement. ${PHRASE_1}`],
      ["mois inconnu", REGLEMENT.replaceAll("mars", "marsse")],
      ["seuil qui n'est pas un niveau", REGLEMENT.replace("à 12", "à 13")],
      ["date de paiement différente", REGLEMENT.replace("15 mai", "16 mai")],
      ["aucun challenge ce mois-là", REGLEMENT.replaceAll("mars", "janvier")],
    ])("%s", async (_n, reglement) => {
      const id = await demarrageAvec(reglement);
      const p = await avecVentes();
      expect(await lire(p, J("04", "20"), id)).toEqual({ etat: "illisible" });
    });

    it("sans les phrases : sans objet, les niveaux publiés", async () => {
      const id = await demarrageAvec("Règlement ordinaire.");
      expect(await lire(await avecVentes(), J("04", "20"), id)).toEqual({ etat: "sans_objet" });
    });

    it("panne de lecture du recompte", async () => {
      const r = await M.lirePrimeCompriseDe({
        challenge: await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: demarrage } }),
        apporteurId: (await avecVentes()).id,
        aujourdhui: J("04", "20"),
        recompter: async () => {
          throw new Error("panne");
        },
      });
      expect(r).toEqual({ etat: "illisible" });
    });

    it("deux challenges ce mois-là ; un archivé avant son début ne compte pas", async () => {
      const p = await avecVentes();
      const doublon = {
        niveau: "mensuel" as const,
        debut: J("03", "01"),
        fin: J("03", "31"),
        paiement: J("05", "15"),
        niveaux: MARS,
      };
      await creerChallenge({
        ...doublon,
        statut: "archive",
        archiveAt: D(J("02", "10")),
      });
      expect((await lire(p)).etat).toBe("lue");
      const second = await creerChallenge(doublon);
      expect(await lire(p)).toEqual({ etat: "illisible" });
      await prisma.challengeApporteur.update({
        where: { id: second },
        data: { statut: "brouillon" },
      });
      expect((await lire(p)).etat).toBe("lue");
    });

    it("l'alerte critique : une par jour et par challenge", async () => {
      await M.alerterPrimeCompriseIllisible(demarrage, D(J("04", "20")));
      await M.alerterPrimeCompriseIllisible(demarrage, D(J("04", "20"), "18:00"));
      await M.alerterPrimeCompriseIllisible(demarrage, D(J("04", "21")));
      expect(new Set(h.alertes).size).toBe(2);
    });
  });

  describe("garde de « Améliorer pour tous »", () => {
    const VERSION_1 = DEMARRAGE.slice(0, 4);
    const demande = (complement: string) => ({
      paliers: paliersDe(DEMARRAGE),
      complement,
    });
    const nouveau = (reglement = "Règlement d'essai.") =>
      creerChallenge({
        niveau: "demarrage",
        debut: J("03", "01"),
        fin: J("06", "30"),
        paiement: J("07", "31"),
        niveaux: VERSION_1,
        reglement,
      });

    it("refuse sans les phrases, accepte avec, puis refuse un changement de réponse", async () => {
      const id = await nouveau();
      const refus = await actions.appliquerAmelioration(
        id,
        demande("Deux niveaux de plus."),
        "essai de garde",
      );
      expect(refus).toMatchObject({
        ok: false,
        message:
          "Ajoutez les deux phrases sur la prime du mois : sans elles, les deux primes s'additionnent.",
      });
      expect(await paliers.lirePaliersDeLaVersion(id, 2)).toBeNull();
      expect(
        await actions.appliquerAmelioration(
          id,
          demande(`${PHRASE_1} ${PHRASE_2}`),
          "essai de garde",
        ),
      ).toEqual({ ok: true });
      const change = await actions.appliquerAmelioration(
        id,
        {
          paliers: paliersDe([...DEMARRAGE.slice(0, 5), [12, 1_800]]),
          complement: PHRASE_1,
        },
        "essai de garde",
      );
      expect(change).toMatchObject({ ok: false, code: "amelioration" });
    });
  });
});
