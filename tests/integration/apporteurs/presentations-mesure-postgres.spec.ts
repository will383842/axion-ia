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
  const challenges: string[] = [];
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
    // Base jetable : la garde « une prime ne se supprime pas » est levée pour ce seul nettoyage.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
    });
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

  it("vente commissionnée, Journée et accompagnement sans prix : aucun verdict", async () => {
    const vendre = async (autreHtCents: number, prixConnu: boolean) => {
      const factureId = await facture(clients[0]!, 100_000 + autreHtCents, 1);
      const f = (await prisma.factureFormation.findUnique({ where: { id: factureId } }))!;
      await prisma.devis.update({
        where: { id: f.devisId! },
        data: {
          lignes: [
            {
              offreCode: "journee-ia",
              designation: "Journée IA",
              quantite: 1,
              prixUnitaireHtCents: 100_000,
            },
            {
              designation: "Accompagnement",
              quantite: 1,
              ...(prixConnu && { prixUnitaireHtCents: autreHtCents }),
            },
          ],
        },
      });
      const c = await commission(presentes[1]!, factureId, (100_000 + autreHtCents) / 5);
      const { etat } = (await lire()).ensemble.indicateur;
      await prisma.commissionApporteur.delete({ where: { id: c.id } });
      await prisma.factureFormation.delete({ where: { id: factureId } });
      return etat;
    };
    expect(await vendre(120_000, true)).toBe("a_trancher");
    // Sans le prix, tout passerait en Journées : « rouge » puis « vert », tous deux faux.
    expect(await vendre(120_000, false)).toBe("pas_assez_de_recul");
    expect(await vendre(400_000, false)).toBe("pas_assez_de_recul");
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

    // Un prix de ligne manque : la vente compte en entier hors Journée, jamais zéro.
    const id = await facture(clientId, 70_000, 1);
    const { devisId } = (await prisma.factureFormation.findUnique({ where: { id } }))!;
    const devis = (await prisma.devis.findUnique({ where: { id: devisId! } }))!;
    await prisma.devis.update({
      where: { id: devis.id },
      data: {
        lignes: [...(devis.lignes as object[]), { designation: "Accompagnement", quantite: 1 }],
      },
    });
    r = await lire();
    await prisma.factureFormation.delete({ where: { id } });
    expect(r.ensemble.chiffres!.complementairesHtCents).toBe(190_000);
  });

  it("moins de deux mois de recul : pas assez de recul", async () => {
    const r = (await m.mesurerPresentations(new Date("2027-03-25T08:00:00Z")))!;
    expect(r.ensemble).toMatchObject({ presentes: null, chiffres: null });
    expect(r.ensemble.indicateur.etat).toBe("pas_assez_de_recul");
  });

  it("primes, part du présentateur, reprise et dossier d'essai : l'argent compte juste", async () => {
    const avant = (await lire()).ensemble.chiffres!;
    const challenge = async (niveau: string) => {
      const c = await prisma.challengeApporteur.create({
        data: {
          titre: "Essai",
          debutLe: new Date("2027-02-01"),
          finLe: new Date("2027-04-30"),
          seuil: 1,
          primeHtCents: 7_000,
          statut: "publie",
          produit: "journee-ia",
          critere: "facturees_dans_la_periode",
          reglement: "Essai",
          niveau,
        },
      });
      challenges.push(c.id);
      return c.id;
    };
    const mensuel = await challenge("mensuel");
    const cooptation = await challenge("cooptation");
    const prime = (
      challengeId: string,
      apporteurId: string,
      montantHtCents: number,
      plus: { presenteId?: string; statut?: string; motif?: string } = {},
    ) =>
      prisma.challengePrime.create({
        data: {
          challengeId,
          apporteurId,
          atteintLe: new Date("2027-03-20"),
          nbJournees: 1,
          preuves: [],
          montantHtCents,
          ...plus,
        },
      });
    const presente = presentes[2]!;
    // Comptent : 5 000 + 7 000 + 7 000. Ne comptent pas : la refusée, et la prime ordinaire du présentateur.
    await prime(mensuel, presentes[0]!, 5_000);
    await prime(cooptation, A, 7_000, { presenteId: presente });
    await prime(cooptation, presente, 7_000, { presenteId: presente });
    await prime(mensuel, presentes[3]!, 9_999, { statut: "refusee", motif: "essai" });
    await prime(mensuel, A, 8_888);
    let c = (await lire()).ensemble.chiffres!;
    expect(c.primesCents).toBe(19_000);
    expect(c.resultatJourneesCents).toBe(avant.resultatJourneesCents! - 19_000);

    // La part du présentateur coûte 2 000 de plus ; une reprise rend 4 000.
    const ligne = (await prisma.commissionApporteur.findFirst({
      where: { apporteurId: presente, parrainage: false },
    }))!;
    const commune = { factureHtCents: 100_000, activite: "formation" };
    await prisma.commissionApporteur.create({
      data: {
        ...commune,
        apporteurId: A,
        factureId: ligne.factureId,
        parrainage: true,
        montantCents: 2_000,
        statut: "due",
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        ...commune,
        apporteurId: presente,
        factureId: randomUUID(),
        activite: "reprise",
        palier: `reprise-de:${ligne.id}`,
        montantCents: -4_000,
        statut: "reprise",
      },
    });
    c = (await lire()).ensemble.chiffres!;
    expect(c.resultatJourneesCents).toBe(avant.resultatJourneesCents! - 17_000);

    // Un dossier d'essai présenté ne change rien.
    const essai = await apporteur();
    await prisma.apporteurReseau.update({
      where: { id: essai },
      data: { noteInterne: "ESSAI recette : dossier d'essai" },
    });
    await presenter(A, essai);
    await commission(essai, await facture(clients[0]!, 100_000, 1), 90_000);
    const r = await lire();
    expect(r.ensemble.presentes).toBe(10);
    expect(r.ensemble.chiffres).toEqual(c);
  });

  it("moins de dix personnes avec une Journée : aucun chiffre", async () => {
    const une = { apporteurId: presentes[9]!, parrainage: false };
    await prisma.commissionApporteur.updateMany({ where: une, data: { statut: "annulee" } });
    const r = await lire();
    await prisma.commissionApporteur.updateMany({ where: une, data: { statut: "due" } });
    expect(r.ensemble).toMatchObject({ presentes: 10, chiffres: null });
    expect(r.ensemble.indicateur.etat).toBe("pas_assez_de_recul");
  });

  it("réglage éteint : rien", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(await m.mesurerPresentations(MAINTENANT)).toBeNull();
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  });
});
