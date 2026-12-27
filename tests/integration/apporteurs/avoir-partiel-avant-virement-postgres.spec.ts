/**
 * Lot VM-4, contre un vrai Postgres : un avoir PARTIEL du client arrivé avant le virement est déduit
 * du même virement, par un avoir d'autofacture rattaché à la facture. Montants inventés.
 *
 * Les pièces figées sont en ajout seul : les lignes restent dans la base jetable.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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
const { enqueueEmail } = vi.hoisted(() => ({
  enqueueEmail: vi.fn(async () => ({ enqueued: true })),
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<object>()),
  enqueueEmail,
}));

import { prisma } from "@/lib/prisma";
import { reprendreApresAvoirsClients } from "@/features/apporteurs-reseau/avoir-client";
import { lireVirementsAFaire, marquerVerse } from "@/features/apporteurs-reseau/facturation";
import { constaterManquement } from "@/features/apporteurs-reseau/manquement";
import {
  PALIER_JOURNEE_IA,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "@/features/apporteurs-reseau/regles";

const court = () => randomUUID().slice(0, 12);
const numeroPiece = () => `AXI-APP-2099-${randomInt(1_000_000, 9_999_999)}`;
const PRIX = PRIX_REFERENCE_JOURNEE_IA_CENTS;
const COMMISSION = 50_000;

async function apporteur(): Promise<string> {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: "essai",
      nom: "essai",
      email: `essai-${randomUUID()}`,
      emailHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
      statut: "signe",
      siren: "000000000",
    },
    select: { id: true },
  });
  return a.id;
}

/** Une commande payée et sa commission facturée, pas encore versée. */
async function ligneFacturee(apporteurId: string, numero: string) {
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
      autofactureEmiseAt: new Date(Date.now() - 3_600_000),
      creeAt: new Date(Date.now() - 7_200_000),
    },
    select: { id: true },
  });
  return { id: l.id, factureId: f.id, clientId: c.id };
}

async function piece(apporteurId: string, numero: string, totalHtCents: number) {
  await prisma.pieceAutofactureApporteur.create({
    data: {
      numero,
      apporteurId,
      genre: "facture",
      regimeTva: "franchise_293b",
      totalHtCents,
      totalTvaCents: 0,
      totalTtcCents: totalHtCents,
      emiseAt: new Date(Date.now() - 3_600_000),
      origine: "emission",
    },
  });
}

/** Avoir du client de `part` (1 = total) sur la commande. */
async function avoirClient(l: { factureId: string; clientId: string }, part: number) {
  await prisma.factureFormation.create({
    data: {
      numero: `T-AV-${court()}`,
      clientId: l.clientId,
      destinataire: "entreprise",
      destinataireNom: "essai",
      montantHtCents: -Math.round(PRIX * part),
      statut: "emise",
      avoirDeId: l.factureId,
      emiseAt: new Date(),
    },
  });
}

const lignesDe = (apporteurId: string) =>
  prisma.commissionApporteur.findMany({ where: { apporteurId }, orderBy: { creeAt: "asc" } });
const aVirer = async (numero: string) =>
  (await lireVirementsAFaire()).find((v) => v.numero === numero)?.totalCents ?? null;

const passe = () => reprendreApresAvoirsClients();
const susp = (id: string, on = true) =>
  prisma.commissionApporteur.update({
    where: { id },
    data: { litigeDepuis: on ? new Date() : null, litigeMotif: on ? "contestation" : null },
  });

beforeAll(() => {
  vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.$disconnect();
});

describe("avoir partiel du client avant le virement", () => {
  it("est déduit du même virement, une seule fois, sans toucher l'autre apporteur", async () => {
    const un = await apporteur();
    const deux = await apporteur();
    const F = numeroPiece();
    const G = numeroPiece();
    const l = await ligneFacturee(un, F);
    await ligneFacturee(deux, G);
    await piece(un, F, COMMISSION);
    await piece(deux, G, COMMISSION);
    await avoirClient(l, 0.25);

    await reprendreApresAvoirsClients();
    await reprendreApresAvoirsClients();

    const lignes = await lignesDe(un);
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toMatchObject({ statut: "due", montantCents: COMMISSION, verseeAt: null });
    expect(lignes[1]).toMatchObject({
      statut: "reprise",
      montantCents: -12_500,
      autofactureNumero: F,
      verseeAt: null,
      palier: `reprise-de:${l.id}`,
    });
    const avoir = await prisma.pieceAutofactureApporteur.findUnique({
      where: { numero: lignes[1]!.avoirNumero! },
    });
    expect(avoir).toMatchObject({ genre: "avoir", totalHtCents: 12_500, factureRectifiee: F });
    expect(await aVirer(F)).toBe(37_500);
    expect(await aVirer(G)).toBe(COMMISSION);
    expect(await lignesDe(deux)).toHaveLength(1);

    const v = await marquerVerse(un, new Date(), F);
    expect(v).toMatchObject({ ok: true, totalCents: 37_500 });
    await reprendreApresAvoirsClients();
    expect(await lignesDe(un)).toHaveLength(2);
  });

  it("le reste annulé ensuite : ligne retenue, rien n'est déduit deux fois", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await ligneFacturee(un, F);
    await piece(un, F, 2 * COMMISSION);
    await avoirClient(l, 0.25);
    await reprendreApresAvoirsClients();
    await avoirClient(l, 0.75);
    await reprendreApresAvoirsClients();
    await reprendreApresAvoirsClients();

    const lignes = await lignesDe(un);
    expect(lignes.find((x) => x.id === l.id)!.statut).toBe("retenue");
    const avoirs = lignes.filter((x) => x.statut === "reprise");
    expect(avoirs.map((x) => x.montantCents).sort()).toEqual([-12_500, -37_500]);
    expect(avoirs.every((x) => x.verseeAt !== null && x.activite === "neutralisation")).toBe(true);
    expect(await aVirer(F)).toBe(COMMISSION);
    expect(await marquerVerse(un, new Date(), F)).toMatchObject({ totalCents: COMMISSION });
  });

  it("un manquement après une réduction neutralise le reste seulement", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await ligneFacturee(un, F);
    await piece(un, F, 2 * COMMISSION);
    await avoirClient(l, 0.25);
    await reprendreApresAvoirsClients();
    const presentation = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: un,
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
    await prisma.commissionApporteur.update({
      where: { id: l.id },
      data: { presentationId: presentation.id },
    });
    const r = await constaterManquement({
      presentationId: presentation.id,
      faits: "Faits inventés pour le test.",
      acteurId: null as never,
    });
    expect(r.ok).toBe(true);
    expect(await aVirer(F)).toBe(COMMISSION);
  });

  it("ligne suspendue ou total qui tomberait à zéro : on attend, comme avant", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await piece(un, F, COMMISSION);
    await prisma.commissionApporteur.update({
      where: { id: l.id },
      data: { litigeDepuis: new Date(), litigeMotif: "contestation d'essai" },
    });
    await avoirClient(l, 0.25);
    await reprendreApresAvoirsClients();
    expect(await lignesDe(un)).toHaveLength(1);
  });

  it("total qui tomberait à zéro : aucun avoir", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await piece(un, F, COMMISSION);
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: un,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 0,
        montantCents: -40_000,
        statut: "reprise",
        releveMois: "2099-01",
        autofactureNumero: F,
      },
    });
    await avoirClient(l, 0.25);
    await reprendreApresAvoirsClients();
    expect(await lignesDe(un)).toHaveLength(2);
  });

  it("trois passages en même temps : un seul avoir", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await piece(un, F, COMMISSION);
    await avoirClient(l, 0.25);
    await Promise.all([1, 2, 3].map(() => reprendreApresAvoirsClients()));
    expect(await lignesDe(un)).toHaveLength(2);
    expect(await aVirer(F)).toBe(37_500);
  });

  it("réduite puis suspendue : l'autre ligne est virée entière, l'avoir attend (D1)", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const a = await ligneFacturee(un, F);
    await ligneFacturee(un, F);
    await piece(un, F, 2 * COMMISSION);
    await avoirClient(a, 0.25);
    await reprendreApresAvoirsClients();
    await prisma.commissionApporteur.update({
      where: { id: a.id },
      data: { litigeDepuis: new Date(), litigeMotif: "contestation d'essai" },
    });
    expect(await aVirer(F)).toBe(COMMISSION);
    expect(await marquerVerse(un, new Date(), F)).toMatchObject({
      ok: true,
      totalCents: COMMISSION,
    });
    await avoirClient(a, 0.75);
    await reprendreApresAvoirsClients();
    await prisma.commissionApporteur.updateMany({
      where: { id: a.id },
      data: { litigeDepuis: null },
    });
    await reprendreApresAvoirsClients();
    expect((await lignesDe(un)).filter((x) => x.statut === "due")).toHaveLength(0);
    expect(await aVirer(F)).toBeNull();
  });

  it("une petite autre ligne n'est pas bloquée par la réduction d'une suspendue (D3)", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const a = await ligneFacturee(un, F);
    const b = await ligneFacturee(un, F);
    await prisma.commissionApporteur.update({
      where: { id: b.id },
      data: { montantCents: 10_000 },
    });
    await piece(un, F, 60_000);
    await avoirClient(a, 0.25);
    await reprendreApresAvoirsClients();
    await prisma.commissionApporteur.update({
      where: { id: a.id },
      data: { litigeDepuis: new Date(), litigeMotif: "contestation d'essai" },
    });
    expect(await marquerVerse(un, new Date(), F)).toMatchObject({ ok: true, totalCents: 10_000 });
  });

  it("« Virement fait » pendant l'écriture de l'avoir : refusé, rien de perdu (D2)", async () => {
    const un = await apporteur();
    const F = numeroPiece();
    const l = await ligneFacturee(un, F);
    await piece(un, F, COMMISSION);
    await avoirClient(l, 0.25);
    // Déclencheur de test : l'avoir tient la ligne 1,5 s avant de valider.
    await prisma.$executeRawUnsafe(
      `create or replace function zz_lent() returns trigger language plpgsql as $$ begin if NEW.avoir_numero is not null and NEW.apporteur_id='${un}'::uuid then perform pg_sleep(1.5); end if; return NEW; end $$`,
    );
    await prisma.$executeRawUnsafe(
      `create trigger zz_lent after insert on commissions_apporteur for each row execute function zz_lent()`,
    );
    let v: { ok: boolean };
    try {
      const passage = reprendreApresAvoirsClients();
      await new Promise((r) => setTimeout(r, 900));
      v = await marquerVerse(un, new Date(), F, { montantAttenduCents: COMMISSION }).catch(() => ({
        ok: false,
      }));
      await passage;
    } finally {
      await prisma.$executeRawUnsafe(`drop trigger zz_lent on commissions_apporteur`);
    }
    expect(v.ok).toBe(false);
    expect((await lignesDe(un)).every((x) => x.verseeAt === null)).toBe(true);
    expect(await aVirer(F)).toBe(37_500);
  });

  it("R4 : reduction de B quand A, deja reduite, est suspendue ; petite ligne B", async () => {
    const a = await apporteur();
    const F = numeroPiece();
    const A = await ligneFacturee(a, F);
    const B = await ligneFacturee(a, F);
    await piece(a, F, 100_000);
    await avoirClient(A, 0.5);
    await passe();
    await susp(A.id);
    await avoirClient(B, 0.6);
    await passe();
    expect(await aVirer(F)).toBe(20_000);
    expect(await marquerVerse(a, new Date(), F)).toMatchObject({ ok: true, totalCents: 20_000 });
    await susp(A.id, false);
    expect(await aVirer(F)).toBe(25_000);
  });
  it("R5 : alerte (D4) et version du contrat (D6)", async () => {
    const a = await apporteur();
    const F = numeroPiece();
    const A = await ligneFacturee(a, F);
    await piece(a, F, COMMISSION);
    await prisma.commissionApporteur.update({
      where: { id: A.id },
      data: { versionContrat: "2.11", regleAppliquee: "forfait_palier" },
    });
    await avoirClient(A, 0.25);
    enqueueEmail.mockClear();
    await passe();
    const m = (enqueueEmail.mock.calls as unknown[][]).filter((c) => JSON.stringify(c).includes(F));
    expect(m).toHaveLength(1);
    expect(JSON.stringify(m)).toMatch(/Nouveau montant à virer : 375/);
    expect((await lignesDe(a)).find((x) => x.statut === "reprise")).toMatchObject({
      versionContrat: "2.11",
      regleAppliquee: "forfait_palier",
    });
  });
  // Garde le correctif F3 (annexe 1).
  it("R8 : le motif de la liste du mois (F3)", async () => {
    const { lireVersementDuMois } = await import("@/features/apporteurs-reseau/versement-du-mois");
    const a = await apporteur();
    const F = numeroPiece();
    const A = await ligneFacturee(a, F);
    await ligneFacturee(a, F);
    await piece(a, F, 100_000);
    await avoirClient(A, 0.25);
    await passe();
    await susp(A.id);
    const l = await lireVersementDuMois(new Date(Date.now() + 40 * 86_400_000));
    const x = JSON.parse(
      JSON.stringify([
        ...l.aPart.map((p) => p.piece),
        ...l.personnes.flatMap((p) => [...p.groupees, ...p.autres]),
      ]),
    ).find((p: { numero: string }) => p.numero === F);
    expect(x).toMatchObject({ totalCents: 50_000, avoirs: [] });
  });
});

describe("réglage éteint : comme avant", () => {
  it("aucun avoir avant le virement, la ligne et le montant à virer ne bougent pas", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "false");
    try {
      const un = await apporteur();
      const F = numeroPiece();
      const l = await ligneFacturee(un, F);
      await piece(un, F, COMMISSION);
      await avoirClient(l, 0.25);
      await reprendreApresAvoirsClients();
      expect(await lignesDe(un)).toHaveLength(1);
      expect(await aVirer(F)).toBe(COMMISSION);
      expect(await marquerVerse(un, new Date(), F)).toMatchObject({
        ok: true,
        totalCents: COMMISSION,
      });
      await reprendreApresAvoirsClients();
      expect((await lignesDe(un)).map((x) => x.montantCents).sort()).toEqual([-12_500, COMMISSION]);
    } finally {
      vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    }
  });
});
