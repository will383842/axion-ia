/**
 * Mesures des présentations (lot 5-F6) contre un VRAI Postgres : deux apporteurs qui présentent, un groupe
 * de personnes présentées, leurs Journées, des ventes avec et sans commission. Montants inventés.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/presentations-mesure-postgres.spec.ts
 *
 * La base doit être jetable et SANS présentation. Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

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

const MAINTENANT = new Date("2027-06-15T08:00:00Z");
const PRESENTE_LE = new Date("2027-02-10T10:00:00Z");

describe.skipIf(!jetable)("mesures des présentations sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let m: typeof import("@/features/apporteurs-reseau/presentations-mesure");
  const apporteurs: string[] = [];
  const clients: string[] = [];
  const presentes: string[] = [];
  const A = randomUUID();
  const B = randomUUID();
  let ancienCout: number | null = null;

  const apporteur = async (id: string = randomUUID(), plus: { effaceLe?: Date } = {}) => {
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "Alix",
        nom: "Exemple",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        ...plus,
      },
    });
    return id;
  };
  const presenter = (presentateurId: string, presenteId: string, plus: { coupeLe?: Date } = {}) =>
    prisma.presentationContact.create({
      data: {
        presentateurId,
        presenteId,
        source: "console",
        presenteLe: PRESENTE_LE,
        ...plus,
      },
    });
  const client = async (siren: string) => {
    const id = randomUUID();
    clients.push(id);
    await prisma.client.create({
      data: { id, numero: `ESSAI-C-${id.slice(0, 18)}`, raisonSociale: "Société d'essai", siren },
    });
    return id;
  };
  const facture = async (clientId: string, ht: number, journees: number) => {
    const suffixe = randomUUID().slice(0, 18);
    const lignes = [
      journees > 0
        ? {
            offreCode: "journee-ia",
            designation: "Journée IA",
            quantite: journees,
            prixUnitaireHtCents: ht / journees,
          }
        : { designation: "Accompagnement", quantite: 1, prixUnitaireHtCents: ht },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2027-05-01"),
        journeeIa: journees > 0,
      },
    });
    const f = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: ht,
        statut: "payee",
        emiseAt: new Date("2027-03-15T10:00:00Z"),
        paidAt: new Date("2027-03-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: ht / 5,
        montantTtcCents: ht + ht / 5,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    return f.id;
  };
  const commission = (apporteurId: string, factureId: string, montantCents: number) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId,
        activite: "formation",
        factureHtCents: 100_000,
        montantCents,
        statut: "due",
      },
    });
  const lire = async () => (await m.mesurerPresentations(MAINTENANT))!;

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    m = await import("@/features/apporteurs-reseau/presentations-mesure");
    expect(await prisma.presentationContact.count()).toBe(0);
    const reglage = await prisma.challengeReglage.findUnique({
      where: { cle: "cout_production_journee_cents" },
    });
    ancienCout = (reglage?.valeur as number | undefined) ?? null;
    await prisma.challengeReglage.upsert({
      where: { cle: "cout_production_journee_cents" },
      create: { cle: "cout_production_journee_cents", valeur: 90_000 },
      update: { valeur: 90_000 },
    });
    await apporteur(A);
    await apporteur(B);
    const commun = await client("900000001");
    // Dix personnes présentées, cinq par chacun des deux apporteurs, une Journée chacune :
    // 1 000 de prix, 200 de commission, 900 de coût : manque 100 par personne.
    for (let i = 0; i < 10; i++) {
      const id = await apporteur();
      presentes.push(id);
      await presenter(i % 2 ? B : A, id);
      await commission(id, await facture(commun, 100_000, 1), 20_000);
    }
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    await prisma.presentationContact.deleteMany({ where: { presentateurId: { in: [A, B] } } });
    await prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId: { in: clients } } });
    await prisma.devis.deleteMany({ where: { clientId: { in: clients } } });
    await prisma.client.deleteMany({ where: { id: { in: clients } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    if (ancienCout === null)
      await prisma.challengeReglage.deleteMany({
        where: { cle: "cout_production_journee_cents" },
      });
    await prisma.$disconnect();
  });

  it("les deux apporteurs sont réunis : manque sans complément = rouge", async () => {
    const r = await lire();
    expect(r.ensemble.presentes).toBe(10);
    expect(r.ensemble.chiffres).toMatchObject({
      avecJournee: 10,
      avecDeuxJournees: 0,
      nbJournees: 10,
      resultatJourneesCents: -100_000,
      complementairesHtCents: 0,
    });
    expect(r.ensemble.indicateur.etat).toBe("rouge");
    expect(r.groupes.map((g) => g.mois)).toEqual(["2027-02"]);
    expect(await m.lireIndicateurPresentations(MAINTENANT)).toEqual(r.ensemble.indicateur);
    const texte = JSON.stringify(r);
    for (const id of [A, B, ...presentes]) expect(texte).not.toContain(id);
    expect(texte).not.toContain("Exemple");
  });

  it("présentation coupée, personne effacée : elles ne comptent pas", async () => {
    for (const [plus, fiche] of [
      [{ coupeLe: new Date() }, {}],
      [{}, { effaceLe: new Date() }],
    ] as const) {
      const id = await apporteur(randomUUID(), fiche);
      await presenter(A, id, plus);
      await commission(id, await facture(await client("900000002"), 100_000, 1), 0);
    }
    expect((await lire()).ensemble.presentes).toBe(10);
  });

  it("une vente sans commission d'une entreprise présentée compte", async () => {
    const siren = "900000003";
    const clientId = await client(siren);
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: presentes[0]!,
        siren,
        denomination: "Société d'essai",
        personneNom: "essai",
        personneEmail: "essai",
        recueAt: new Date("2027-03-01T10:00:00Z"),
      },
    });
    await facture(clientId, 40_000, 0);
    // Sous le manque : toujours rouge.
    let r = await lire();
    expect(r.ensemble.chiffres!.complementairesHtCents).toBe(40_000);
    expect(r.ensemble.indicateur.etat).toBe("rouge");
    // Au-dessus : la marge de ces ventes n'est pas connue.
    await facture(clientId, 80_000, 0);
    r = await lire();
    expect(r.ensemble.chiffres!.complementairesHtCents).toBe(120_000);
    expect(r.ensemble.indicateur.etat).toBe("a_trancher");
  });

  it("moins de deux mois de recul : pas assez de recul", async () => {
    const r = (await m.mesurerPresentations(new Date("2027-03-25T08:00:00Z")))!;
    expect(r.ensemble).toMatchObject({ presentes: null, chiffres: null });
    expect(r.ensemble.indicateur.etat).toBe("pas_assez_de_recul");
  });

  it("réglage éteint : rien", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(await m.mesurerPresentations(MAINTENANT)).toBeNull();
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  });
});
