/**
 * Avoir PARTIEL jamais publié, repris par le passage horaire après que la libération puis la
 * réimputation ont changé la commission : la reprise lit la PIÈCE FIGÉE. Vrai Postgres ; seuls le
 * rendu du PDF et le stockage sont remplacés. Montants inventés.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** GARDE : ce test écrit des lignes, sur une base locale jetable seulement. */
vi.hoisted(() => {
  const u = new URL(process.env["DATABASE_URL"] ?? "absent:");
  const base = u.pathname.replace(/^\//, "");
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci")
  )
    throw new Error("REFUS : ce test exige une base locale jetable.");
});
vi.mock("server-only", () => ({}));
const { enqueueEmail, pdf } = vi.hoisted(() => ({
  enqueueEmail: vi.fn(async () => ({ enqueued: true })),
  pdf: { echoue: false, demandes: [] as Array<Record<string, unknown>> },
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<object>()),
  enqueueEmail,
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<object>()),
  existsInR2: vi.fn(async () => false),
}));
vi.mock("@/features/apporteurs-reseau/commissions", async (original) => ({
  ...(await original<object>()),
  genererPdfAutofacture: vi.fn(async (e: Record<string, unknown>) => {
    if (pdf.echoue) return null;
    pdf.demandes.push(e);
    const total = e["totalCents"] as number;
    return {
      r2Key: `k/${String(e["numero"])}`,
      cleDefinitive: `k/${String(e["numero"])}`,
      buffer: Buffer.from("pdf"),
      filename: `${String(e["numero"])}.pdf`,
      totalTtcCents: total,
      regimeTva: "franchise_293b" as const,
      numeroTva: null,
      totalHtCents: total,
      totalTvaCents: 0,
    };
  }),
}));

import { prisma } from "@/lib/prisma";
import { existsInR2 } from "@/lib/r2-storage";
import { reprendreApresAvoirsClients } from "@/features/apporteurs-reseau/avoir-client";
import { imputerReprisesSurPiecesEmises } from "@/features/apporteurs-reseau/facturation";
import {
  constaterManquement,
  regenererAvoirsSansPiece,
} from "@/features/apporteurs-reseau/manquement";
import { figerPiecesManquantes } from "@/features/apporteurs-reseau/tva-pieces";
import {
  PALIER_JOURNEE_IA,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "@/features/apporteurs-reseau/regles";

const PRIX = PRIX_REFERENCE_JOURNEE_IA_CENTS;
const COMMISSION = 50_000;
const court = () => randomUUID().slice(0, 12);
const numeroPiece = (annee: number) => `AXI-APP-${annee}-${randomInt(1_000_000, 9_999_999)}`;
const EMISE_F = new Date("2026-12-01T09:00:00Z");
const EN_2027 = new Date("2027-01-04T09:00:00Z");
/** Le passage qui reprend : plus de 15 minutes après toute émission faite pendant l'essai. */
const passage = () =>
  new Date(Math.max(Date.now() + 20 * 60_000, Date.parse("2027-01-05T09:00:00Z")));
const jour = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

async function apporteur(): Promise<string> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: "essai",
      nom: "essai",
      email: `essai-${randomUUID()}`,
      emailHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
      statut: "signe",
      siren: "000000000",
      regimeTva: "franchise_293b",
    },
    select: { id: true },
  });
  return a.id;
}

async function ligne(apporteurId: string, numero: string, presentationId?: string) {
  const c = await prisma.client.create({
    data: { numero: `T-CLI-${court()}`, raisonSociale: "essai" },
    select: { id: true },
  });
  const f = await prisma.factureFormation.create({
    data: {
      numero: `T-FAC-${court()}`,
      clientId: c.id,
      destinataire: "entreprise",
      destinataireNom: "essai",
      montantHtCents: PRIX,
      statut: "payee",
      paidAt: new Date(Date.now() - 86_400_000),
      emiseAt: new Date(Date.now() - 2 * 86_400_000),
    },
    select: { id: true },
  });
  const l = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      factureId: f.id,
      activite: "formation",
      palier: PALIER_JOURNEE_IA,
      prixPublicHtCents: PRIX,
      factureHtCents: PRIX,
      montantCents: COMMISSION,
      statut: "due",
      autofactureNumero: numero,
      autofactureEmiseAt: EMISE_F,
      ...(presentationId ? { presentationId } : {}),
    },
    select: { id: true },
  });
  return { id: l.id, factureId: f.id, clientId: c.id };
}

async function pieceFacture(apporteurId: string, numero: string, total: number) {
  await prisma.pieceAutofactureApporteur.create({
    data: {
      numero,
      apporteurId,
      genre: "facture",
      regimeTva: "franchise_293b",
      totalHtCents: total,
      totalTvaCents: 0,
      totalTtcCents: total,
      emiseAt: EMISE_F,
      origine: "emission",
    },
  });
}

/** Un avoir partiel numéroté et figé dont le PDF a échoué, sur la facture F. */
async function avoirPartielNonPublie() {
  const a = await apporteur();
  const F = numeroPiece(2026);
  const presentation = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: a,
      siren: "000000000",
      statut: "reservee",
      denomination: "essai",
      personneNom: "x",
      personneEmail: "x",
      recueAt: new Date(),
      protegeeJusquAt: new Date(Date.now() + 86_400_000),
    },
    select: { id: true },
  });
  const A = await ligne(a, F);
  await ligne(a, F, presentation.id);
  // Une reprise plus ancienne déjà imputée sur F : elle rend la libération possible.
  await prisma.commissionApporteur.create({
    data: {
      apporteurId: a,
      factureId: randomUUID(),
      activite: "formation",
      factureHtCents: 0,
      montantCents: -45_000,
      statut: "reprise",
      releveMois: "2026-12",
      autofactureNumero: F,
    },
  });
  await pieceFacture(a, F, 2 * COMMISSION);
  await prisma.factureFormation.create({
    data: {
      numero: `T-AV-${court()}`,
      clientId: A.clientId,
      destinataire: "entreprise",
      destinataireNom: "essai",
      montantHtCents: -Math.round(PRIX / 4),
      statut: "emise",
      avoirDeId: A.factureId,
      emiseAt: new Date(),
    },
  });
  pdf.echoue = true;
  await reprendreApresAvoirsClients();
  pdf.echoue = false;
  const avoir = await prisma.commissionApporteur.findFirstOrThrow({
    where: { apporteurId: a, avoirNumero: { not: null } },
  });
  const figee = await prisma.pieceAutofactureApporteur.findUniqueOrThrow({
    where: { numero: avoir.avoirNumero! },
  });
  expect(figee).toMatchObject({ genre: "avoir", factureRectifiee: F, totalHtCents: 12_500 });
  return { a, F, presentationId: presentation.id, avoirId: avoir.id, figee };
}

async function liberer(s: Awaited<ReturnType<typeof avoirPartielNonPublie>>) {
  pdf.echoue = true; // l'avoir de neutralisation de l'autre ligne ne nous occupe pas
  const r = await constaterManquement({
    presentationId: s.presentationId,
    faits: "Faits inventés pour le test.",
    acteurId: null as never,
  });
  pdf.echoue = false;
  expect(r.ok).toBe(true);
  const l = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: s.avoirId } });
  expect(l.autofactureNumero).toBeNull();
}

async function repris(numero: string) {
  pdf.demandes.length = 0;
  await regenererAvoirsSansPiece(passage());
  return pdf.demandes.filter((d) => d["numero"] === numero);
}

function attendu(s: Awaited<ReturnType<typeof avoirPartielNonPublie>>) {
  return {
    numero: s.figee.numero,
    maintenant: s.figee.emiseAt,
    totalCents: 12_500,
    regime: { regimeTva: "franchise_293b", numeroTva: null },
    periodeLibelle: expect.stringContaining(jour(s.figee.emiseAt)),
    avoir: {
      factureInitiale: s.F,
      dateFactureInitiale: jour(EMISE_F),
      imputation: `déduit du virement de l'autofacture N° ${s.F}`,
    },
  };
}

beforeAll(() => {
  vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
});
beforeEach(() => {
  pdf.echoue = false;
  pdf.demandes.length = 0;
  enqueueEmail.mockClear();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.$disconnect();
});

describe("avoir partiel jamais publié : repris depuis la pièce figée", () => {
  it("(a) libéré : même numéro, même date, même facture rectifiée, même montant, même TVA", async () => {
    const s = await avoirPartielNonPublie();
    await liberer(s);
    const d = await repris(s.figee.numero);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject(attendu(s));
  });

  it("(b) libéré puis réimputé sur une facture de 2027 : la pièce reste celle d'origine", async () => {
    const s = await avoirPartielNonPublie();
    await liberer(s);
    // Le virement de F est fait : la reprise libre ira sur une pièce suivante.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: s.a, autofactureNumero: s.F, statut: "due" },
      data: { statut: "versee", verseeAt: new Date() },
    });
    const G = numeroPiece(2027);
    await ligne(s.a, G);
    await ligne(s.a, G);
    await ligne(s.a, G);
    await pieceFacture(s.a, G, 3 * COMMISSION);
    pdf.echoue = false;
    await imputerReprisesSurPiecesEmises(s.a, EN_2027);
    const l = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: s.avoirId } });
    expect(l).toMatchObject({ autofactureNumero: G, autofactureEmiseAt: EN_2027 });
    const d = await repris(s.figee.numero);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject(attendu(s));
  });

  it("(c) sans pièce figée, ou sans facture rectifiée : aucun PDF deviné, une alerte", async () => {
    for (const avecPiece of [false, true]) {
      const a = await apporteur();
      const numero = numeroPiece(2026);
      const l = await prisma.commissionApporteur.create({
        data: {
          apporteurId: a,
          factureId: randomUUID(),
          activite: "formation",
          factureHtCents: 0,
          montantCents: -12_500,
          statut: "reprise",
          avoirNumero: numero,
          autofactureEmiseAt: EN_2027,
        },
      });
      await prisma.activityLog.create({
        data: {
          action: "commission_apporteur.avoir_partiel",
          targetType: "commission_apporteur",
          targetId: l.id,
        },
      });
      if (avecPiece)
        await prisma.pieceAutofactureApporteur.create({
          data: {
            numero,
            apporteurId: a,
            genre: "avoir",
            regimeTva: "franchise_293b",
            emiseAt: EMISE_F,
            origine: "rattrapage",
          },
        });
      enqueueEmail.mockClear();
      expect(await repris(numero)).toHaveLength(0);
      const alertes = (enqueueEmail.mock.calls as unknown[][]).filter((c) =>
        JSON.stringify(c).includes(numero),
      );
      expect(alertes).toHaveLength(1);
      expect(JSON.stringify(alertes)).toContain("apporteur_avoir_sans_piece");
    }
  });
});

/** Une ligne facturée sur F et un avoir non publié, écrits comme l'émission les écrit. */
async function avoirEcrit(o: {
  partiel: boolean;
  emiseAt?: Date;
  /** Aucune pièce figée à l'émission : c'est le rattrapage qui les fige. */
  sansPieces?: boolean;
  sur?: { a: string; F: string; origineId: string };
}) {
  const emiseAt = o.emiseAt ?? new Date("2026-12-10T09:00:00Z");
  const a = o.sur?.a ?? (await apporteur());
  const F = o.sur?.F ?? numeroPiece(2026);
  const origineId = o.sur?.origineId ?? (await ligne(a, F)).id;
  const numero = numeroPiece(2026);
  const l = await prisma.commissionApporteur.create({
    data: {
      apporteurId: a,
      factureId: randomUUID(),
      activite: o.partiel ? "formation" : "neutralisation",
      palier: `reprise-de:${origineId}`,
      factureHtCents: 0,
      montantCents: -12_500,
      statut: "reprise",
      releveMois: "2026-12",
      autofactureNumero: F,
      autofactureEmiseAt: emiseAt,
      avoirNumero: numero,
      ...(o.partiel ? {} : { verseeAt: emiseAt }),
    },
    select: { id: true },
  });
  if (o.partiel)
    await prisma.activityLog.create({
      data: {
        action: "commission_apporteur.avoir_partiel",
        targetType: "commission_apporteur",
        targetId: l.id,
      },
    });
  if (!o.sansPieces) {
    if (!o.sur) await pieceFacture(a, F, COMMISSION);
    await prisma.pieceAutofactureApporteur.create({
      data: {
        numero,
        apporteurId: a,
        genre: "avoir",
        regimeTva: "franchise_293b",
        totalHtCents: 12_500,
        totalTvaCents: 0,
        totalTtcCents: 12_500,
        factureRectifiee: F,
        emiseAt,
        origine: "emission",
      },
    });
  }
  return { a, F, origineId, numero, id: l.id, emiseAt };
}

const envoisDe = (texte: string) =>
  (enqueueEmail.mock.calls as unknown[][]).filter((c) => JSON.stringify(c).includes(texte));

describe("relecture Y59 : ce que la reprise ne doit jamais deviner", () => {
  it("(d) avoir né de l'avoir du CLIENT : ni libellé ni e-mail de manquement", async () => {
    const a = await apporteur();
    const F = numeroPiece(2026);
    const A = await ligne(a, F);
    await ligne(a, F);
    await pieceFacture(a, F, 2 * COMMISSION);
    await prisma.factureFormation.create({
      data: {
        numero: `T-AV-${court()}`,
        clientId: A.clientId,
        destinataire: "entreprise",
        destinataireNom: "essai",
        montantHtCents: -PRIX,
        statut: "emise",
        avoirDeId: A.factureId,
        emiseAt: new Date(),
      },
    });
    pdf.echoue = true;
    await reprendreApresAvoirsClients();
    pdf.echoue = false;
    const avoir = await prisma.commissionApporteur.findFirstOrThrow({
      where: { apporteurId: a, activite: "neutralisation" },
    });
    enqueueEmail.mockClear();
    const d = await repris(avoir.avoirNumero!);
    expect(d).toHaveLength(1);
    expect(d[0]!["periodeLibelle"]).toMatch(/^régularisation de l'autofacture au /);
    expect(JSON.stringify(d[0])).not.toMatch(/manquement|4\.5 bis/);
    expect(envoisDe("apporteur-manquement")).toHaveLength(0);
  });

  it("(e) neutralisation figée au rattrapage : facture retrouvée sur la ligne, pièce publiée", async () => {
    const s = await avoirEcrit({ partiel: false, sansPieces: true });
    await figerPiecesManquantes(s.a);
    const p = await prisma.pieceAutofactureApporteur.findUniqueOrThrow({
      where: { numero: s.numero },
    });
    expect(p).toMatchObject({ origine: "rattrapage", factureRectifiee: null });
    const d = await repris(s.numero);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({
      maintenant: s.emiseAt,
      totalCents: 12_500,
      avoir: { factureInitiale: s.F, dateFactureInitiale: jour(EMISE_F) },
    });
  });

  it("(f) figée au rattrapage : partiel, date de repli ou facture différente → en attente, une alerte", async () => {
    const partiel = await avoirEcrit({ partiel: true, sansPieces: true });
    const sansDate = await avoirEcrit({ partiel: false, sansPieces: true });
    await prisma.commissionApporteur.update({
      where: { id: sansDate.id },
      data: { autofactureEmiseAt: null },
    });
    const autre = await avoirEcrit({ partiel: false, sansPieces: true });
    await prisma.commissionApporteur.update({
      where: { id: autre.id },
      data: { autofactureNumero: numeroPiece(2026) },
    });
    for (const s of [partiel, sansDate, autre]) {
      await figerPiecesManquantes(s.a);
      enqueueEmail.mockClear();
      expect(await repris(s.numero)).toHaveLength(0);
      expect(envoisDe(`apporteur-avoir-sans-piece-${s.numero}`)).toHaveLength(1);
    }
  });

  it("(g) facture figée après coup avec une date de repli : la date de la ligne fait foi", async () => {
    const s = await avoirEcrit({ partiel: true });
    await prisma.pieceAutofactureApporteur.update({
      where: { numero: s.F },
      data: { origine: "reprise_migration", emiseAt: new Date("2026-12-20T09:00:00Z") },
    });
    const d = await repris(s.numero);
    expect(d[0]).toMatchObject({ avoir: { dateFactureInitiale: jour(EMISE_F) } });
  });

  it("(h) le montant demandé est celui de la pièce figée, pas celui de la ligne", async () => {
    const s = await avoirEcrit({ partiel: true });
    await prisma.commissionApporteur.update({
      where: { id: s.id },
      data: { montantCents: -9_900 },
    });
    expect((await repris(s.numero))[0]).toMatchObject({ totalCents: 12_500 });
  });

  it("(i) deux avoirs sur la même commission, minuit de Paris : chacun garde sa date", async () => {
    const un = await avoirEcrit({ partiel: true, emiseAt: new Date("2026-12-31T22:30:00Z") });
    const deux = await avoirEcrit({
      partiel: true,
      emiseAt: new Date("2026-12-31T23:30:00Z"),
      sur: un,
    });
    pdf.demandes.length = 0;
    await regenererAvoirsSansPiece(passage());
    const de = (n: string) => pdf.demandes.filter((d) => d["numero"] === n);
    expect(de(un.numero)).toHaveLength(1);
    expect(de(deux.numero)).toHaveLength(1);
    expect(de(un.numero)[0]).toMatchObject({
      maintenant: un.emiseAt,
      periodeLibelle: expect.stringContaining("31 décembre 2026"),
    });
    expect(de(deux.numero)[0]).toMatchObject({
      maintenant: deux.emiseAt,
      periodeLibelle: expect.stringContaining("1 janvier 2027"),
    });
  });

  it("(j) stockage en panne : ni PDF ni alerte ; PDF en échec : une seule alerte, puis publié une fois", async () => {
    const s = await avoirEcrit({ partiel: true });
    vi.mocked(existsInR2).mockRejectedValue(new Error("panne"));
    expect(await repris(s.numero)).toHaveLength(0);
    expect(envoisDe(s.numero)).toHaveLength(0);
    vi.mocked(existsInR2).mockResolvedValue(false);

    pdf.echoue = true;
    await repris(s.numero);
    const cle = `apporteur-avoir-sans-piece-${s.numero}`;
    expect(envoisDe(cle)).toHaveLength(1);
    // Ce que la vraie mise en file écrit au journal des e-mails.
    await prisma.emailLog.create({
      data: { jobId: cle, template: "qualiopi-alerte-interne", recipient: "x", status: "pending" },
    });
    await repris(s.numero);
    expect(envoisDe(cle)).toHaveLength(1);

    pdf.echoue = false;
    expect(await repris(s.numero)).toHaveLength(1);
    expect(await repris(s.numero)).toHaveLength(0);
    expect(envoisDe(cle)).toHaveLength(1);
  });

  it("(k) deux reprises en même temps : une seule publication (verrou de Postgres)", async () => {
    const s = await avoirEcrit({ partiel: true });
    pdf.demandes.length = 0;
    // Les deux passages lisent le stockage avant que l'un d'eux ait publié.
    vi.mocked(existsInR2).mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 300));
      return pdf.demandes.some((d) => d["numero"] === s.numero);
    });
    try {
      await Promise.all([regenererAvoirsSansPiece(passage()), regenererAvoirsSansPiece(passage())]);
    } finally {
      vi.mocked(existsInR2).mockResolvedValue(false);
    }
    expect(pdf.demandes.filter((d) => d["numero"] === s.numero)).toHaveLength(1);
  });
});
