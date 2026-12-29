/**
 * La liste du mois et « Virement fait » par personne (lot VM-2). Données FICTIVES, montants inventés.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/versement-du-mois-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enExamen = vi.hoisted(() => new Set<string>());
vi.mock("@/features/apporteurs-reseau/examen-commission", async (original) => {
  const vrai = await original<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  const etat = async () => ({ enExamen: new Set(enExamen), nonRetenues: new Set<string>() });
  return { ...vrai, etatExamenPresentations: etat, etatExamenDansTransaction: etat };
});
const pieces = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const courriels = vi.hoisted(() => [] as unknown[][]);
const annonces = vi.hoisted(() => [] as Array<{ numero: string; echeance: Date }>);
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
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ key: "k", etag: null, sizeBytes: 1 })),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async (...a: unknown[]) => {
    courriels.push(a);
    return { enqueued: true };
  },
}));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async (e: { numero: string; echeance: Date }) => {
    annonces.push(e);
  },
}));

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  marquerVerseAction: vi.fn(),
  ouvrirRibAVirerAction: vi.fn(),
}));
vi.mock("@/components/admin/apporteurs/commissions/CopiesVersement", () => ({
  CopiesVersement: ({ reference }: { reference: string }) => `[référence ${reference}]`,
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

const MESSAGE = "Le montant a changé, rechargez la page.";

describe.skipIf(!jetable)("versement du mois, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let M: typeof import("@/features/apporteurs-reseau/versement-du-mois");
  let F: typeof import("@/features/apporteurs-reseau/facturation");
  const apporteurs: string[] = [];
  const factures: string[] = [];
  const clients: string[] = [];
  const challenges: string[] = [];
  const le = (jour: string) => new Date(`${jour}T09:00:00Z`);

  async function apporteur(
    version = "2.13",
    regimeTva: "franchise_293b" | "assujetti" = "franchise_293b",
  ): Promise<string> {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: encryptPii("Alex"),
        nom: encryptPii(`Essai ${id.slice(0, 4)}`),
        email: encryptPii(`${id}@exemple.invalid`),
        emailHash: id,
        statut: "signe",
        signeParApporteurAt: new Date("2026-01-02T10:00:00Z"),
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        signatureApporteur: { version, signature: "essai" },
        adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
        siren: "732829320",
        regimeTva,
      },
    });
    return id;
  }

  async function factureClient(payeLe: string) {
    const court = randomUUID().slice(0, 8);
    const client = await prisma.client.create({
      data: { numero: `VM-${court}`, raisonSociale: `Client ${court}` },
    });
    clients.push(client.id);
    const paye = new Date(`${payeLe}T10:00:00Z`);
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `VM-FAC-${court}`,
        clientId: client.id,
        activite: "implementation",
        destinataire: "entreprise",
        destinataireNom: `Client ${court}`,
        montantHtCents: 4_000,
        statut: "payee",
        emiseAt: paye,
        paidAt: paye,
      },
    });
    factures.push(facture.id);
    return facture.id;
  }

  async function commission(
    apporteurId: string,
    payeLe: string,
    montantCents = 1_000,
    extra: Record<string, unknown> = {},
  ) {
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: await factureClient(payeLe),
        activite: "implementation",
        factureHtCents: 4_000,
        montantCents,
        statut: "due",
        ...extra,
      },
    });
    return c.id;
  }

  async function facturer(apporteurId: string, jour: string): Promise<string> {
    const r = await F.facturerApporteur(apporteurId, le(jour));
    if (!r.ok) throw new Error(r.message);
    return r.numero;
  }

  /** Une reprise imputée sur la pièce `numero`, avec son avoir. */
  async function avoirSur(apporteurId: string, numero: string, montantCents: number) {
    const avoir = `AXI-APP-2027-${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
    await commission(apporteurId, "2026-11-05", -montantCents, {
      statut: "reprise",
      autofactureNumero: numero,
      avoirNumero: avoir,
      autofactureEmiseAt: le("2027-02-01"),
    });
    return avoir;
  }

  const personne = async (id: string, jour: string) =>
    (await M.lireVersementDuMois(le(jour))).personnes.find((p) => p.apporteurId === id);
  const aPart = async (id: string, jour: string) =>
    (await M.lireVersementDuMois(le(jour))).aPart.filter((x) => x.piece.apporteurId === id);
  const arrive = async (id: string, jour: string) =>
    (await M.lireVersementDuMois(le(jour))).arrive.find((x) => x.apporteurId === id);

  async function confirmer(id: string, jour: string) {
    const p = (await personne(id, jour))!;
    return {
      apporteurId: id,
      numeros: p.groupees.map((x) => x.numero),
      avoirs: p.groupees.flatMap((x) => x.avoirs),
      attenduCents: p.totalGroupeCents,
      saisie: { fin4Lue: "", compte: null, acteurId: "essai" },
    };
  }
  const statuts = async (id: string) =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId: id, statut: { not: "reprise" } },
        orderBy: { montantCents: "asc" },
        select: { statut: true, montantCents: true },
      })
    ).map((c) => `${c.montantCents}:${c.statut}`);
  const mails = (id: string) =>
    courriels.filter((a) => a[0] === "apporteur-virement-fait" && JSON.stringify(a).includes(id))
      .length;

  /** Le bloc « Versement du mois » tel que rendu, avec ce qui est lu en base à cette date. */
  async function ecran(jour: string): Promise<string> {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { VersementDuMois } =
      await import("@/components/admin/apporteurs/commissions/VersementDuMois");
    const html = renderToStaticMarkup(
      createElement(VersementDuMois, {
        lu: await M.lireVersementDuMois(le(jour)),
        examens: 0,
        adminPrefix: "x",
        peutPayer: true,
        v10: false,
        controleFin4: false,
      }),
    );
    return html.replace(/[\u00a0\u202f]/g, " ");
  }

  beforeAll(async () => {
    process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"] = "true";
    ({ prisma } = await import("@/lib/prisma"));
    M = await import("@/features/apporteurs-reseau/versement-du-mois");
    F = await import("@/features/apporteurs-reseau/facturation");
  });

  afterAll(async () => {
    delete process.env["APPORTEUR_VERSEMENT_MENSUEL_ENABLED"];
    if (!prisma) return;
    const where = { apporteurId: { in: apporteurs } };
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.commissionApporteur.deleteMany({ where });
      for (const id of apporteurs)
        await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id::text = ${id}`;
      await tx.pieceAutofactureApporteur.deleteMany({ where });
      await tx.apporteurChangementIban.deleteMany({ where });
      await tx.challengeMandatFacture.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      await tx.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
      await tx.factureFormation.deleteMany({ where: { id: { in: factures } } });
      await tx.client.deleteMany({ where: { id: { in: clients } } });
    });
    await prisma.$disconnect();
  });

  it("payé le 31 et payé le 1er : seul le premier est viré ; deux apporteurs isolés", async () => {
    const a = await apporteur();
    const b = await apporteur();
    await commission(a, "2027-01-31", 1_000);
    await commission(a, "2027-02-01", 2_000);
    await commission(b, "2027-01-15", 7_000);
    await facturer(a, "2027-02-02");
    await facturer(a, "2027-02-02");
    await facturer(b, "2027-02-02");
    expect((await personne(a, "2027-02-04"))!.totalGroupeCents).toBe(1_000);
    expect((await arrive(a, "2027-02-04"))!.totalCents).toBe(2_000);
    const lu = await M.lireVersementDuMois(le("2027-02-04"));
    expect(lu).toMatchObject({
      mois: "2027-01",
      moisVersement: "2027-02",
      reference: "Axion-IA.com 01/2027",
      fenetre: { premier: "2027-02-01", dernier: "2027-02-08" },
    });
    // Les factures d'une autre personne : refus, rien n'est écrit.
    const deB = await confirmer(b, "2027-02-04");
    const deA = await confirmer(a, "2027-02-04");
    expect(
      await M.confirmerVersementDuMois({ ...deA, numeros: deB.numeros }, le("2027-02-04")),
    ).toEqual({ ok: false, message: MESSAGE });
    expect(await M.confirmerVersementDuMois(deA, le("2027-02-04"))).toMatchObject({
      ok: true,
      totalCents: 1_000,
    });
    expect(await statuts(a)).toEqual(["1000:versee", "2000:due"]);
    expect(await statuts(b)).toEqual(["7000:due"]);
    expect((await M.lireVersementDuMois(le("2027-02-04"))).dejaVire).toContainEqual(
      expect.objectContaining({ apporteurId: a, totalCents: 1_000 }),
    );
  });

  it("trois factures et un avoir : un total, deux clics, un seul effet et un seul e-mail", async () => {
    const a = await apporteur();
    let premiere = "";
    for (const m of [1_000, 2_000, 3_000]) {
      await commission(a, "2027-01-10", m);
      const n = await facturer(a, "2027-01-11");
      premiere ||= n;
    }
    const avoir = await avoirSur(a, premiere, 300);
    const e = await confirmer(a, "2027-02-02");
    expect(e.attenduCents).toBe(5_700);
    expect(e.numeros).toHaveLength(3);
    expect(e.avoirs).toEqual([avoir]);
    // Un avoir absent de la liste envoyée : refus.
    expect(await M.confirmerVersementDuMois({ ...e, avoirs: [] }, le("2027-02-02"))).toMatchObject({
      ok: false,
    });
    const deux = await Promise.allSettled([
      M.confirmerVersementDuMois(e, le("2027-02-02")),
      M.confirmerVersementDuMois(e, le("2027-02-02")),
    ]);
    expect(deux.filter((r) => r.status === "fulfilled" && r.value.ok)).toHaveLength(1);
    expect(await M.confirmerVersementDuMois(e, le("2027-02-02"))).toMatchObject({ ok: false });
    expect(await statuts(a)).toEqual(["1000:versee", "2000:versee", "3000:versee"]);
    expect(mails(a)).toBe(1);
  });

  it("facture arrivée entre l'affichage et le clic : refus, rien n'est écrit", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 1_000);
    await facturer(a, "2027-01-11");
    const e = await confirmer(a, "2027-02-02");
    await commission(a, "2027-01-30", 500);
    await facturer(a, "2027-02-01");
    expect(await M.confirmerVersementDuMois(e, le("2027-02-02"))).toEqual({
      ok: false,
      message: MESSAGE,
    });
    expect(await statuts(a)).toEqual(["500:due", "1000:due"]);
  });

  it("avoir plus grand que la facture : aucun virement", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 1_000);
    const n = await facturer(a, "2027-01-11");
    await avoirSur(a, n, 2_000);
    expect(await personne(a, "2027-02-02")).toBeUndefined();
    expect(await aPart(a, "2027-02-02")).toEqual([]);
  });

  it("examen libéré après le virement : le reste se règle à part", async () => {
    const a = await apporteur();
    const presentation = randomUUID();
    const id = await commission(a, "2027-01-10", 1_000);
    await commission(a, "2027-01-12", 2_000);
    await facturer(a, "2027-01-13");
    await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
      prisma.commissionApporteur.update({ where: { id }, data: { presentationId: presentation } }),
    ]);
    enExamen.add(presentation);
    const e = await confirmer(a, "2027-02-02");
    expect(e.attenduCents).toBe(2_000);
    expect(await M.confirmerVersementDuMois(e, le("2027-02-02"))).toMatchObject({ ok: true });
    enExamen.clear();
    expect(await personne(a, "2027-02-05")).toBeUndefined();
    expect((await aPart(a, "2027-02-05")).map((x) => x.piece.totalCents)).toEqual([1_000]);
  });

  const DECEMBRE =
    "Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée.";

  it("prime de décembre payée le 01/01 : à part, en janvier comme en février", async () => {
    const a = await apporteur("2.12");
    const challengeId = randomUUID();
    const primeId = randomUUID();
    challenges.push(challengeId);
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2026-12-01"),
        finLe: new Date("2026-12-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 10,
        primeHtCents: 1_000,
        reglement: DECEMBRE,
        statut: "publie",
        publieAt: new Date("2026-11-30"),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId: a,
        statut: "validee",
        atteintLe: new Date("2027-01-01T10:00:00Z"),
        nbJournees: 10,
        preuves: Array.from({ length: 10 }, (_, i) => ({
          factureId: `F${i}`,
          journees: 1,
          payeeIntegralementLe: "2027-01-01",
        })),
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: 1_000,
        statut: "due",
      },
    });
    // Contrat sans les primes : la seule autofacture possible passe par l'accord de la personne.
    await prisma.challengeMandatFacture.create({
      data: {
        apporteurId: a,
        challengeId,
        versionTexte: 1,
        texte: "Accord d'essai",
        texteSha256: "0".repeat(64),
        canal: "espace_clic",
      },
    });
    await facturer(a, "2027-01-04");
    for (const jour of ["2027-01-05", "2027-02-02"]) {
      const [x] = await aPart(a, jour);
      expect(x!.piece.totalCents).toBe(1_000);
      expect(x!.piece.echeance.toISOString().slice(0, 10)).toBe("2027-01-31");
      expect(await personne(a, jour)).toBeUndefined();
    }
  });

  it("contrat signé payé le 1er : visible à part pendant le mois, dans la liste ensuite", async () => {
    const a = await apporteur("2.12");
    await commission(a, "2027-01-01", 1_000);
    await facturer(a, "2027-01-02");
    expect(await aPart(a, "2027-01-20")).toHaveLength(1);
    const p = (await personne(a, "2027-02-02"))!;
    expect(p.groupees[0]!.echeanceDepassee).toBe(true);
    expect(await aPart(a, "2027-02-02")).toEqual([]);
  });

  it("un mois plus ancien, pas viré : à part, rien ne disparaît", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 1_000);
    await facturer(a, "2027-01-11");
    expect((await aPart(a, "2027-03-02")).map((x) => x.piece.mois)).toEqual(["2027-01"]);
  });

  it("personne gelée : visible et marquée, le virement est refusé", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 1_000);
    await facturer(a, "2027-01-11");
    const e = await confirmer(a, "2027-02-02");
    await prisma.$transaction([
      prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
      prisma.apporteurChangementIban.create({
        data: {
          apporteurId: a,
          statut: "a_confirmer",
          iban: `enc:v2:${"0".repeat(24)}:ab:${"0".repeat(32)}`,
          ibanEmpreinte: "a".repeat(64),
          ibanFin4: "0000",
          origine: "console",
          demandeeAt: le("2027-02-01"),
        },
      }),
    ]);
    expect((await personne(a, "2027-02-02"))!.gelee).toBe(true);
    expect(await M.confirmerVersementDuMois(e, le("2027-02-02"))).toMatchObject({ ok: false });
    expect(await statuts(a)).toEqual(["1000:due"]);
  });

  it("paiement rejeté ou contesté : hors de la liste", async () => {
    const a = await apporteur();
    const id = await commission(a, "2027-01-10", 1_000);
    await facturer(a, "2027-01-11");
    await prisma.commissionApporteur.update({
      where: { id },
      data: { litigeDepuis: le("2027-01-20"), litigeMotif: "paiement rejeté (essai)" },
    });
    expect(await personne(a, "2027-02-02")).toBeUndefined();
    expect(await aPart(a, "2027-02-02")).toEqual([]);
  });

  it("TVA comprise pour un assujetti, sans TVA en franchise", async () => {
    const tva = await apporteur("2.13", "assujetti");
    const sans = await apporteur();
    await commission(tva, "2027-01-10", 1_000);
    await commission(sans, "2027-01-10", 1_000);
    await facturer(tva, "2027-01-11");
    await facturer(sans, "2027-01-11");
    expect((await personne(tva, "2027-02-02"))!.totalGroupeCents).toBe(1_200);
    expect((await personne(sans, "2027-02-02"))!.totalGroupeCents).toBe(1_000);
  });

  it("facture reçue de la personne : même liste, mais marquée à part", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 1_000);
    await facturer(a, "2027-01-11");
    const recue = `AXI-FRA-2027-${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
    await commission(a, "2027-01-15", 400, {
      autofactureNumero: recue,
      autofactureEmiseAt: le("2027-01-16"),
    });
    const p = (await personne(a, "2027-02-02"))!;
    expect(p.totalGroupeCents).toBe(1_000);
    expect(p.autres.map((x) => [x.numero, x.totalCents])).toEqual([[recue, 400]]);
    expect(await F.marquerVerse(a, le("2027-02-02"), [recue], {})).toMatchObject({ ok: false });
  });

  it("défaut 1 : reprise après la facture, dite sur la ligne (300 € virés, 100 € à part)", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 30_000);
    await facturer(a, "2027-01-11");
    await commission(a, "2026-11-05", -10_000, { statut: "reprise" });
    const p = (await personne(a, "2027-02-04"))!;
    expect(p.totalGroupeCents).toBe(30_000);
    expect(p.repriseEnAttenteCents).toBe(10_000);
    expect(await ecran("2027-02-04")).toContain(
      "Reprise en attente : 100 € HT, pas encore déduite",
    );
  });

  it("défaut 2 : client remboursé avant le virement, rien n'est « déjà viré »", async () => {
    const a = await apporteur();
    const jour = new Date().toISOString().slice(0, 10);
    const base = {
      statut: "reprise",
      verseeAt: le(jour),
      autofactureNumero: `NEU-${a.slice(0, 8)}`,
    };
    await commission(a, "2027-01-10", -30_000, { ...base, activite: "neutralisation" });
    const lu = await M.lireVersementDuMois(le(jour));
    expect(lu.dejaVire.filter((x) => x.apporteurId === a)).toEqual([]);
  });

  it("défaut 3 : « en retard » suit l'échéance de la pièce, pas un nombre de jours", async () => {
    // Dates de 2021 : aucune autre ligne de la base n'est échue à ce moment-là.
    const { lireComplementATraiter } =
      await import("@/server/admin/apporteurs-complement-a-traiter");
    const retard = async (jour: string) =>
      (await lireComplementATraiter("/fr/x", le(jour), { echeances: true })).versementEnRetard;
    const a = await apporteur();
    await commission(a, "2021-01-31", 30_000, { creeAt: le("2021-01-31") });
    await facturer(a, "2021-02-02");
    // Payé le 31/01, contrat 2.13 : dû le 10/02.
    expect(await retard("2021-02-10")).toBe(false);
    expect(await retard("2021-02-11")).toBe(true);
    // Pas encore facturée : 30 jours.
    const b = await apporteur();
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: a } });
    await commission(b, "2021-03-01", 100, { creeAt: le("2021-03-01") });
    expect(await retard("2021-03-31")).toBe(false);
    expect(await retard("2021-04-01")).toBe(true);
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: b } });
  });

  it("défaut 4 : échéance du 10 dépassée le 15, la ligne le dit", async () => {
    const a = await apporteur();
    await commission(a, "2027-01-10", 30_000);
    const n = await facturer(a, "2027-01-11");
    const p = (await personne(a, "2027-02-15"))!;
    expect(p.groupees[0]!.echeanceAvantFinDePeriode).toBe(false);
    expect(await ecran("2027-02-15")).toContain(`La facture ${n} a dépassé sa date`);
  });

  it("défaut 5 : réglé à part, la référence porte le mois du paiement", async () => {
    const a = await apporteur();
    await commission(a, "2026-12-15", 30_000);
    await facturer(a, "2027-01-04");
    const html = await ecran("2027-02-04");
    const ligne = html.split("<li").find((x) => x.includes(a))!;
    expect(ligne).toContain("[référence Axion-IA.com 12/2026]");
  });
});
