/**
 * Réception d'une demande depuis la page d'un collaborateur, contre un vrai Postgres : contrôles du dossier et de
 * l'entreprise du collaborateur, pour tous les régimes.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/equipe/reception-controles.spec.ts
 *
 * Preuves que les tests à base simulée ne donnent pas : les vraies lectures (`collaborateurSollicitable`, SIREN du
 * dossier) sur les vraies tables ; la ligne est écrite avec le motif attendu, sans régime ni avenant, et reprise par
 * Axion-IA.com. Seul l'e-mail au collaborateur est doublé (aucune file).
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il refuse de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

const h = vi.hoisted(() => ({ informer: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/demandes/informer", () => ({ informerCollaborateur: h.informer }));

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import { enregistrerDemandePage } from "@/server/equipe/demandes/enregistrer";

const SIREN_APPORTEUR = "552100554";
const SIRET_APPORTEUR = `${SIREN_APPORTEUR}00017`;
const SIRET_AUTRE = "73282932000074";

const cree = {
  apporteurs: [] as string[],
  membres: [] as string[],
  submissions: [] as string[],
  reglages: [] as string[],
};

async function semer(o: {
  statut?: "signe" | "resilie";
  siren?: string | null;
  retire?: boolean;
}): Promise<{ apporteurId: string; memberId: string }> {
  const email = `reception-${randomUUID()}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii("Essai")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: o.statut ?? "signe",
      ...(o.statut === "resilie" ? { resilieAt: new Date("2026-12-01T00:00:00Z") } : {}),
      denomination: `Reception-${randomUUID()}`,
      siren: o.siren === undefined ? SIREN_APPORTEUR : o.siren,
    },
    select: { id: true },
  });
  cree.apporteurs.push(a.id);
  if (o.retire) {
    await prisma.apporteurReseauRetrait.create({
      data: { apporteurId: a.id, motif: "essai de retrait" },
    });
  }
  const m = await prisma.teamMember.create({
    data: {
      slug: `reception-${randomUUID()}`,
      category: "apporteur",
      status: "publie",
      firstName: "Test",
      jobTitle: "Apporteur",
      apporteurReseauId: a.id,
      photoKind: "reelle",
      publicationConsentVersion: "team-publication-apporteur-v2",
    },
    select: { id: true },
  });
  cree.membres.push(m.id);
  return { apporteurId: a.id, memberId: m.id };
}

async function recevoir(s: { apporteurId: string; memberId: string }, siret: string | null) {
  const submissionId = randomUUID();
  cree.submissions.push(submissionId);
  const r = await enregistrerDemandePage({
    submissionId,
    membre: {
      id: s.memberId,
      slug: "reception",
      prenom: "Test",
      apporteurReseauId: s.apporteurId,
      publicationConsentVersion: "team-publication-apporteur-v2",
    },
    siret,
    rappelSouhaite: true,
    contact: { nom: "Client Essai", email: "client@exemple.invalid", telephone: null },
    message: "Bonjour.",
    ville: "Lyon",
    entreprise: "Client Essai SARL",
  });
  const ligne = await prisma.teamMemberDemande.findUniqueOrThrow({
    where: { submissionId },
    select: {
      informe: true,
      regime: true,
      avenantPageId: true,
      transmiseAt: true,
      gardeJusquAt: true,
    },
  });
  return { r, ligne };
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  const depuis = new Date("2026-01-01T00:00:00Z").toISOString();
  for (const key of [CLES_EQUIPE.informerCollaborateur]) {
    const deja = await prisma.siteSetting.findUnique({ where: { key }, select: { key: true } });
    if (deja) continue;
    await prisma.siteSetting.create({ data: { key, value: { actif: true, depuis } } });
    cree.reglages.push(key);
  }
});

beforeEach(() => {
  h.informer.mockReset();
  h.informer.mockResolvedValue({ informe: true, motif: "avec_coordonnees" });
});

afterAll(async () => {
  const sur = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch {
      // Base jetable.
    }
  };
  await sur(() => prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: cree.membres } } }));
  await sur(() =>
    prisma.teamMemberDemande.deleteMany({ where: { submissionId: { in: cree.submissions } } }),
  );
  await sur(() => prisma.teamMember.deleteMany({ where: { id: { in: cree.membres } } }));
  await sur(() =>
    prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: cree.apporteurs } } }),
  );
  await sur(() => prisma.apporteurReseau.deleteMany({ where: { id: { in: cree.apporteurs } } }));
  await sur(() => prisma.siteSetting.deleteMany({ where: { key: { in: cree.reglages } } }));
  await prisma.$disconnect();
});

describe("réception contre Postgres : dossier et entreprise du collaborateur", () => {
  it("témoin : dossier actif, autre entreprise : avec coordonnées, e-mail au collaborateur", async () => {
    const { r, ligne } = await recevoir(await semer({}), SIRET_AUTRE);
    expect(ligne.informe).toBe("avec_coordonnees");
    expect(r.avecCoordonnees).toBe(true);
    expect(h.informer).toHaveBeenCalledTimes(1);
  });

  it("même SIREN que le dossier : la demande reste chez Axion-IA.com, rien n'est transmis", async () => {
    const { r, ligne } = await recevoir(await semer({}), SIRET_APPORTEUR);
    expect(r).toEqual({ informe: false, avecCoordonnees: false });
    expect(ligne).toMatchObject({
      informe: "non_envoye_meme_entreprise",
      regime: null,
      avenantPageId: null,
      transmiseAt: null,
      gardeJusquAt: null,
    });
    expect(h.informer).not.toHaveBeenCalled();
  });

  it("dossier sans SIREN : jamais « même entreprise »", async () => {
    const { ligne } = await recevoir(await semer({ siren: null }), SIRET_APPORTEUR);
    expect(ligne.informe).toBe("avec_coordonnees");
  });

  it("dossier résilié : la demande reste chez Axion-IA.com, rien n'est transmis", async () => {
    const { r, ligne } = await recevoir(await semer({ statut: "resilie" }), SIRET_AUTRE);
    expect(r).toEqual({ informe: false, avecCoordonnees: false });
    expect(ligne).toMatchObject({ informe: "non_envoye_dossier_inactif", transmiseAt: null });
    expect(h.informer).not.toHaveBeenCalled();
  });

  it("dossier retiré du réseau (même sans SIRET du client) : rien n'est transmis", async () => {
    const s = await semer({ retire: true });
    const avec = await recevoir(s, SIRET_AUTRE);
    expect(avec.ligne.informe).toBe("non_envoye_dossier_inactif");
    const sans = await recevoir(s, null);
    expect(sans.ligne.informe).toBe("non_envoye_dossier_inactif");
    expect(h.informer).not.toHaveBeenCalled();
  });
});
