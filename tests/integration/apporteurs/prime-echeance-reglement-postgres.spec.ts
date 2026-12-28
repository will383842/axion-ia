/**
 * La date limite imprimée sur la facture d'une prime ne dépasse jamais celle du règlement, contre un
 * vrai Postgres. Données FICTIVES, montants inventés.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-echeance-reglement-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const pieces = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    pieces.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: async () => "https://signe.invalid",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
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

const REGLEMENT =
  "Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée.";
/** Dix Journées : la dixième est payée le 20/01/2027. */
const PREUVES = Array.from({ length: 10 }, (_, i) => ({
  factureId: `F${i}`,
  numero: `FA-${i}`,
  jourFacture: `2026-12-${String(i + 1).padStart(2, "0")}`,
  journees: 1,
  payeeIntegralementLe: i === 9 ? "2027-01-20" : "2027-01-05",
}));
const LE_16_FEVRIER = new Date("2027-02-16T09:00:00Z");

describe.skipIf(!jetable)("échéance d'une prime sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  const apporteurId = randomUUID();
  const ids: string[] = [];

  /** Challenge + prime validée + commission ; rend l'identifiant de la commission. */
  async function semer(
    numero: string,
    reglement: string,
    emise: Date,
    preuves: typeof PREUVES = PREUVES,
  ): Promise<string> {
    const challengeId = randomUUID();
    const primeId = randomUUID();
    ids.push(challengeId);
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        // Périodes disjointes : la base refuse deux primes sur des périodes qui se recoupent.
        debutLe: new Date(`20${10 + ids.length}-01-01`),
        finLe: new Date(`20${10 + ids.length}-01-31`),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 10,
        primeHtCents: 1_000,
        reglement,
        statut: "publie",
        publieAt: new Date("2026-11-30"),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "validee",
        atteintLe: new Date("2026-12-10"),
        nbJournees: 10,
        preuves,
      },
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: 1_000,
        statut: "due",
        autofactureNumero: numero,
        autofactureEmiseAt: emise,
      },
    });
    return c.id;
  }

  /** La date limite sur la facture, dans la console (« à virer » et liste), l'espace et le relevé. */
  async function echeances(commissionId: string, numero: string, emise: Date) {
    const { genererPdfAutofacture } = await import("@/features/apporteurs-reseau/commissions");
    const { lireVirementsAFaire } = await import("@/features/apporteurs-reseau/facturation");
    const { etatEcheances, dateFr } =
      await import("@/features/apporteurs-reseau/autofacture-donnees");
    const pdf = await genererPdfAutofacture({
      apporteurId,
      numero,
      periodeLibelle: "essai",
      commissionIds: [commissionId],
      totalCents: 1_000,
      maintenant: emise,
      regime: { regimeTva: "franchise_293b", numeroTva: null },
    });
    expect(pdf).not.toBeNull();
    const v = (await lireVirementsAFaire()).find((x) => x.numero === numero)!;
    const { lireCommissions } = await import("@/features/apporteurs-reseau/commissions");
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const l = (await lireCommissions(null)).find((x) => x.id === commissionId)!;
    const espace = await lireEspaceCommissions(
      { id: apporteurId, regimeTva: "franchise_293b" },
      emise,
    );
    const releve = calculerReleve(
      await lireEntreeReleve(
        apporteurId,
        emise.toISOString().slice(0, 7),
        new Date("2027-07-02T08:00:00Z"),
      ),
    ).contenu.facturees.lignes.find((x) => x.pieceNumero === numero)!;
    expect(releve.encaissementIntegralLe).toBeNull(); // aucun client n'a payé « ce jour-là »
    const dates = [
      pieces.at(-1)!["dateEcheance"],
      dateFr(etatEcheances(v.emissionAt, emise, v.paiementIntegralAt).echeance),
      dateFr(etatEcheances(l.emissionAt, emise, l.paiementIntegralAt).echeance),
      dateFr(espace.virements.find((x) => x.numero === numero)!.echeanceLe),
      releve.statut?.code === "facturee"
        ? dateFr(new Date(`${releve.statut.echeanceLe}T12:00:00Z`))
        : null,
    ];
    return [...new Set(dates)];
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    const { encryptPii } = await import("@/lib/pii-crypto");
    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: encryptPii("Alex"),
        nom: encryptPii("Essai"),
        email: encryptPii(`${apporteurId}@exemple.invalid`),
        emailHash: apporteurId,
        statut: "signe",
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        siren: "732829320",
        adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
        regimeTva: "franchise_293b",
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({ where: { challengeId: { in: ids } } });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: ids } } });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: ids } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: ids } } });
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("dixième Journée payée le 20/01, facture du 16/02 : échéance au 19/02", async () => {
    const id = await semer("ESSAI-1", REGLEMENT, LE_16_FEVRIER);
    expect(await echeances(id, "ESSAI-1", LE_16_FEVRIER)).toEqual(["19 février 2027"]);
  });

  it("date promise déjà passée à l'émission : échéance le jour même", async () => {
    const le = new Date("2027-03-02T09:00:00Z");
    const id = await semer("ESSAI-2", REGLEMENT, le);
    expect(await echeances(id, "ESSAI-2", le)).toEqual(["2 mars 2027"]);
  });

  it("date promise après le délai légal : émission + 30 jours, comme avant", async () => {
    const le = new Date("2027-01-10T09:00:00Z");
    const id = await semer("ESSAI-3", REGLEMENT, le);
    expect(await echeances(id, "ESSAI-3", le)).toEqual(["9 février 2027"]);
  });

  it("complément d'une prime à niveaux : le délai part de la Journée qui atteint CE niveau", async () => {
    const le = new Date("2027-02-16T09:00:00Z");
    const id = await semer("ESSAI-4", REGLEMENT, le);
    const { factureId: primeId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id },
    });
    const { challengeId } = await prisma.challengePrime.findUniqueOrThrow({
      where: { id: primeId },
    });
    await prisma.challengePalier.create({
      data: {
        challengeId,
        rang: 2,
        seuilJournees: 9,
        montantHtCents: 2_000,
        libelle: "Niveau 2",
      },
    });
    const versement = await prisma.challengePrimeVersement.create({
      data: { primeId, palierRang: 2, montantHtCents: 1_000 },
    });
    await prisma.commissionApporteur.update({ where: { id }, data: { factureId: versement.id } });
    // Neuvième Journée payée le 05/01 : promis le 04/02, déjà passé le 16/02.
    expect(await echeances(id, "ESSAI-4", le)).toEqual(["16 février 2027"]);
  });

  it("décembre : dixième payée le 12/12, facture du 08/01, échéance au 11/01, relevé compris", async () => {
    const le = new Date("2027-01-08T09:00:00Z");
    const payees = PREUVES.map((p) => ({ ...p, payeeIntegralementLe: "2026-12-12" }));
    const id = await semer("ESSAI-5", REGLEMENT, le, payees);
    expect(await echeances(id, "ESSAI-5", le)).toEqual(["11 janvier 2027"]);
  });

  it("dix factures du même jour : la même échéance, quel que soit l'ordre enregistré", async () => {
    const le = new Date("2027-02-01T09:00:00Z");
    // La dixième par numéro (FA-9) est la dernière payée, le 20/01 : promis le 19/02.
    const memeJour = PREUVES.map((p) => ({ ...p, jourFacture: "2026-12-04" }));
    const melange = [memeJour[9]!, ...memeJour.slice(0, 9)];
    const a = await semer("ESSAI-6", REGLEMENT, le, memeJour);
    const b = await semer("ESSAI-7", REGLEMENT, le, melange);
    expect(await echeances(a, "ESSAI-6", le)).toEqual(["19 février 2027"]);
    expect(await echeances(b, "ESSAI-7", le)).toEqual(["19 février 2027"]);
  });

  it("niveau 2 sauté : la facture du niveau 3 garde la date du niveau 2", async () => {
    const le = new Date("2027-01-25T09:00:00Z");
    const id = await semer("ESSAI-8", REGLEMENT, le);
    const { factureId: primeId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id },
    });
    const { challengeId } = await prisma.challengePrime.findUniqueOrThrow({
      where: { id: primeId },
    });
    await prisma.challengePalier.createMany({
      data: [5, 9, 10].map((seuilJournees, i) => ({
        challengeId,
        rang: i + 1,
        seuilJournees,
        montantHtCents: 1_000 * (i + 1),
        libelle: `Niveau ${i + 1}`,
      })),
    });
    await prisma.challengePrime.update({
      where: { id: primeId },
      data: { montantHtCents: 1_000 },
    });
    await prisma.challengePrimeVersement.create({
      data: { primeId, palierRang: 1, montantHtCents: 400, statut: "validee" },
    });
    const v = await prisma.challengePrimeVersement.create({
      data: { primeId, palierRang: 3, montantHtCents: 600 },
    });
    await prisma.commissionApporteur.update({ where: { id }, data: { factureId: v.id } });
    // Niveau 2 : neuvième Journée payée le 05/01, promis le 04/02 (le niveau 3 : 19/02).
    expect(await echeances(id, "ESSAI-8", le)).toEqual(["4 février 2027"]);
  });
});
