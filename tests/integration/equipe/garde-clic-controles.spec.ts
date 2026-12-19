/**
 * « Je prends cette demande » contre un vrai Postgres : contrôles sous le verrou par SIREN.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/equipe/garde-clic-controles.spec.ts
 *
 * Deux preuves que les tests à base simulée ne donnent pas :
 *   · même SIREN que l'apporteur : refus `non_reservable` et la transaction est VRAIMENT annulée (l'acceptation n'est pas écrite) ;
 *   · réservation vivante du même périmètre : la demande est liée à la présentation existante, dont les dates ne bougent pas.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il refuse de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !(/test/i.test(base) || base === "axion_ia_ci") ||
    process.env["NODE_ENV"] === "production"
  ) {
    throw new Error("REFUS : ce test écrit et supprime des lignes ; base jetable exigée.");
  }
  if (!process.env["PII_ENCRYPTION_KEY"]) {
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  }
});

vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { presentationNeeDUneAcceptation } from "@/features/apporteurs-reseau/offre-acceptee";
import { REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import { enregistrerClicGarde, MESSAGE_NON_RESERVABLE } from "@/server/equipe/demandes/garde-clic";

const SIREN_APPORTEUR = "111222333";
const SIREN_CLIENT = "444555666";
// Troisième test : un SIREN client à part (et valide), pour ne pas rencontrer la réservation vivante du deuxième.
const SIREN_CLIENT_SANS_RESERVATION = "552000010";
const JOUR = 86_400_000;
const MAINTENANT = new Date("2026-12-16T10:00:00.000Z");

const cree = { apporteurs: [] as string[], membres: [] as string[], demandes: [] as string[] };

async function semer(
  sirenApporteur: string,
  ref: Date = MAINTENANT,
  sirenClient: string = SIREN_CLIENT,
) {
  const email = `garde-clic-${randomUUID()}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii("Essai")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "dossier_en_cours",
      denomination: `Garde-clic-${randomUUID()}`,
      siren: sirenApporteur,
    },
    select: { id: true },
  });
  cree.apporteurs.push(a.id);
  const m = await prisma.teamMember.create({
    data: {
      slug: `garde-clic-${randomUUID()}`,
      category: "apporteur",
      status: "en_apercu",
      firstName: "Test",
      jobTitle: "Apporteur",
      apporteurReseauId: a.id,
      photoKind: "reelle",
    },
    select: { id: true },
  });
  cree.membres.push(m.id);
  const d = await prisma.teamMemberDemande.create({
    data: {
      submissionId: randomUUID(),
      memberId: m.id,
      apporteurId: a.id,
      siren: sirenClient,
      informe: "avec_coordonnees",
      regime: REGIME_GARDE,
      promesseClientAt: new Date(ref.getTime() - 3_600_000),
      gardeJusquAt: new Date(ref.getTime() + 3_600_000),
    },
    select: { id: true },
  });
  cree.demandes.push(d.id);
  return { apporteurId: a.id, demandeId: d.id };
}

const clic = (s: { apporteurId: string; demandeId: string }, maintenant: Date = MAINTENANT) =>
  enregistrerClicGarde({
    demandeId: s.demandeId,
    apporteurId: s.apporteurId,
    issue: "acceptee",
    maintenant,
  });

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
});

afterAll(async () => {
  const sur = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch {
      // Ligne en ajout seul ou déjà partie : la base est jetable.
    }
  };
  await sur(() => prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: cree.membres } } }));
  await sur(() => prisma.teamMemberDemande.deleteMany({ where: { id: { in: cree.demandes } } }));
  await sur(() =>
    prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: cree.apporteurs } } }),
  );
  await sur(() => prisma.teamMember.deleteMany({ where: { id: { in: cree.membres } } }));
  await sur(() => prisma.apporteurReseau.deleteMany({ where: { id: { in: cree.apporteurs } } }));
  await prisma.$disconnect();
});

describe("garde-clic contre Postgres", () => {
  it("même SIREN que l'apporteur : refusé, et RIEN n'est écrit (acceptation annulée avec la transaction)", async () => {
    const s = await semer(SIREN_CLIENT);
    const r = await clic(s);
    expect(r).toMatchObject({
      ok: false,
      raison: "non_reservable",
      message: MESSAGE_NON_RESERVABLE,
    });
    const d = await prisma.teamMemberDemande.findUniqueOrThrow({ where: { id: s.demandeId } });
    expect(d.rappelPersonneAt).toBeNull();
    expect(d.rappelPersonneIssue).toBeNull();
    expect(d.presentationId).toBeNull();
    expect(
      await prisma.presentationEntreprise.count({ where: { apporteurId: s.apporteurId } }),
    ).toBe(0);
  });

  it("réservation vivante du même périmètre : la demande est liée, les dates de la réservation ne bougent pas", async () => {
    const s = await semer(SIREN_APPORTEUR);
    const fin = new Date(MAINTENANT.getTime() + 10 * JOUR);
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: s.apporteurId,
        siren: SIREN_CLIENT,
        statut: "reservee",
        denomination: "Entreprise d'essai",
        personneNom: encryptPii("Camille")!,
        personneEmail: encryptPii("camille@exemple.invalid")!,
        recueAt: new Date(MAINTENANT.getTime() - 5 * JOUR),
        creeAt: new Date(MAINTENANT.getTime() - 5 * JOUR),
      },
      select: { id: true },
    });
    await prisma.presentationReservation.create({
      data: { presentationId: p.id, regle: "rendez_vous", reserveeJusquAt: fin },
    });
    const r = await clic(s);
    expect(r).toEqual({ ok: true, deja: false });
    const d = await prisma.teamMemberDemande.findUniqueOrThrow({ where: { id: s.demandeId } });
    expect(d.presentationId).toBe(p.id);
    expect(d.rappelPersonneAt?.getTime()).toBe(MAINTENANT.getTime());
    expect(
      await prisma.presentationEntreprise.count({ where: { apporteurId: s.apporteurId } }),
    ).toBe(1);
    const res = await prisma.presentationReservation.findMany({ where: { presentationId: p.id } });
    expect(res).toHaveLength(1);
    expect(res[0]!.reserveeJusquAt.getTime()).toBe(fin.getTime());
    // Second clic : « déjà noté », toujours une seule présentation.
    expect(await clic(s)).toEqual({ ok: true, deja: true });
    expect(
      await prisma.presentationEntreprise.count({ where: { apporteurId: s.apporteurId } }),
    ).toBe(1);
    // Déclarée avant l'acceptation et seulement liée : pas « née d'une acceptation », le démenti reste possible.
    expect(await presentationNeeDUneAcceptation(p.id)).toBe(false);
  });

  it("aucune présentation avant le clic : celle que l'acceptation crée est « née d'une acceptation »", async () => {
    const maintenant = new Date();
    const s = await semer(SIREN_APPORTEUR, maintenant, SIREN_CLIENT_SANS_RESERVATION);
    expect(await clic(s, maintenant)).toEqual({ ok: true, deja: false });
    const d = await prisma.teamMemberDemande.findUniqueOrThrow({ where: { id: s.demandeId } });
    expect(d.presentationId).not.toBeNull();
    expect(await presentationNeeDUneAcceptation(d.presentationId!)).toBe(true);
  });
});
