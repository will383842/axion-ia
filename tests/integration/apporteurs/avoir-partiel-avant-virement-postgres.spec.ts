/**
 * Lot VM-4, contre un vrai Postgres : un avoir PARTIEL du client arrivé avant le virement est déduit
 * du même virement, par un avoir d'autofacture rattaché à la facture. Montants inventés.
 *
 * Les pièces figées sont en ajout seul : les lignes restent dans la base jetable.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { afterAll, describe, expect, it, vi } from "vitest";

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

afterAll(async () => {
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
});
