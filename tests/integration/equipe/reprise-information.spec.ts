/**
 * Page d'un collaborateur : arrêt du serveur entre l'écriture de la demande et l'information, puis
 * nouvel essai. L'information repart, une seule fois. Vrai Postgres, vraie file (vrai Redis).
 */
// @vitest-environment node
import "../redis-jetable";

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
  if (!process.env["PII_ENCRYPTION_KEY"]) process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});

vi.mock("server-only", () => ({}));

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { VERSION_AVENANT_APPEL } from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { enregistrerDemandePage } from "@/server/equipe/demandes/enregistrer";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import { emailsQueue } from "@/server/queue/queues";

const cree = {
  apporteurs: [] as string[],
  membres: [] as string[],
  submissions: [] as string[],
  reglages: [] as string[],
};

async function semer() {
  const email = `reprise-${randomUUID()}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii("Essai")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      denomination: `Reprise-${randomUUID()}`,
      siren: "552100554",
    },
    select: { id: true },
  });
  cree.apporteurs.push(a.id);
  const m = await prisma.teamMember.create({
    data: {
      slug: `reprise-${randomUUID()}`,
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
  const submissionId = randomUUID();
  cree.submissions.push(submissionId);
  return {
    submissionId,
    membre: {
      id: m.id,
      slug: "reprise",
      prenom: "Test",
      apporteurReseauId: a.id,
      publicationConsentVersion: "team-publication-apporteur-v2",
    },
    siret: "73282932000074",
    rappelSouhaite: true,
    contact: { nom: "Client Essai", email: "client@exemple.invalid", telephone: null },
    message: "Bonjour.",
    ville: "Lyon",
    entreprise: "Client Essai SARL",
  };
}

const ligneDe = (submissionId: string) =>
  prisma.teamMemberDemande.findUniqueOrThrow({ where: { submissionId } });
const emailsDe = async (demandeId: string) =>
  (await emailsQueue!.getJobs(["waiting", "delayed", "prioritized", "paused"])).filter((j) =>
    String(j.id).endsWith(demandeId),
  );

/** Le serveur s'arrête juste après l'écriture de la ligne : ce premier appel ne revient jamais. */
async function arretApresEcriture(args: Awaited<ReturnType<typeof semer>>) {
  const panne = vi
    .spyOn(prisma.teamMemberEvent, "create")
    .mockImplementationOnce(() => new Promise(() => {}) as never);
  void enregistrerDemandePage(args);
  await vi.waitFor(async () => expect(panne).toHaveBeenCalledTimes(1));
  panne.mockRestore();
}

beforeAll(async () => {
  // Les trois interrupteurs : le régime « appel » ne vaut ensuite que pour un apporteur signataire.
  const depuis = new Date("2026-01-01T00:00:00Z").toISOString();
  for (const key of [
    CLES_EQUIPE.informerCollaborateur,
    CLES_EQUIPE.gardeDemandes,
    CLES_EQUIPE.appelReception,
  ]) {
    const deja = await prisma.siteSetting.findUnique({ where: { key }, select: { key: true } });
    if (deja) continue;
    await prisma.siteSetting.create({ data: { key, value: { actif: true, depuis } } });
    cree.reglages.push(key);
  }
});

beforeEach(async () => {
  // Une offre laissée ouverte par l'essai précédent occuperait la même entreprise.
  await prisma.teamMemberDemande.deleteMany({ where: { submissionId: { in: cree.submissions } } });
  await emailsQueue!.obliterate({ force: true });
});

afterAll(async () => {
  await emailsQueue!.obliterate({ force: true });
  await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: cree.membres } } });
  await prisma.teamMemberDemande.deleteMany({
    where: { submissionId: { in: cree.submissions } },
  });
  await prisma.teamMember.deleteMany({ where: { id: { in: cree.membres } } });
  await prisma.teamPageAvenant.deleteMany({ where: { apporteurId: { in: cree.apporteurs } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: cree.apporteurs } } });
  await prisma.siteSetting.deleteMany({ where: { key: { in: cree.reglages } } });
  await prisma.$disconnect();
});

/** L'apporteur a signé l'avenant de l'appel : ses demandes suivent le régime « appel ». */
async function signer(args: Awaited<ReturnType<typeof semer>>) {
  await prisma.teamPageAvenant.create({
    data: {
      apporteurId: args.membre.apporteurReseauId,
      version: VERSION_AVENANT_APPEL,
      texte: "essai",
      texteSha256: "0".repeat(64),
      statut: "accepte",
      accepteAt: new Date("2026-01-02T00:00:00Z"),
      preuve: { notifieAt: "2026-01-02T00:00:00.000Z" },
    },
  });
}

describe("reprise de l'information du collaborateur", () => {
  it("arrêt avant l'information, puis nouvel essai : un e-mail, et un seul ensuite", async () => {
    const args = await semer();
    await arretApresEcriture(args);
    const avant = await ligneDe(args.submissionId);
    expect(avant.transmiseAt).toBeNull();
    expect(await emailsDe(avant.id)).toHaveLength(0);

    expect((await enregistrerDemandePage(args)).informe).toBe(true);
    expect((await enregistrerDemandePage(args)).informe).toBe(true);
    expect(await emailsDe(avant.id)).toHaveLength(1);
    expect((await ligneDe(args.submissionId)).transmiseAt).not.toBeNull();
  });

  it("deux envois en même temps : les deux disent « informé », un seul e-mail", async () => {
    const args = await semer();
    const r = await Promise.all([enregistrerDemandePage(args), enregistrerDemandePage(args)]);
    expect(r.map((x) => x.informe)).toEqual([true, true]);
    const ligne = await ligneDe(args.submissionId);
    expect(await emailsDe(ligne.id)).toHaveLength(1);
    expect(ligne.informe).toBe("avec_coordonnees");
  });

  it("régime « appel » : arrêt avant l'heure limite, le nouvel essai la pose et envoie l'offre", async () => {
    const args = await semer();
    await signer(args);
    await arretApresEcriture(args);
    const avant = await ligneDe(args.submissionId);
    expect(avant.regime).toBe("appel_v4");
    expect(avant.gardeJusquAt).toBeNull();

    const r = await enregistrerDemandePage(args);
    await enregistrerDemandePage(args);
    const apres = await ligneDe(args.submissionId);
    expect(r.informe).toBe(true);
    expect(r.regimeAppel?.promesseClientAt).toEqual(apres.promesseClientAt);
    expect(apres.gardeJusquAt).not.toBeNull();
    const [job, ...autres] = await emailsDe(avant.id);
    expect(autres).toEqual([]);
    expect(job!.name).toBe("demande-appel-offre");
  });

  it("régime « appel », deux envois en même temps : les deux disent « informé », une seule offre", async () => {
    const args = await semer();
    await signer(args);
    const r = await Promise.all([enregistrerDemandePage(args), enregistrerDemandePage(args)]);
    expect(r.map((x) => x.informe)).toEqual([true, true]);
    expect(await emailsDe((await ligneDe(args.submissionId)).id)).toHaveLength(1);
  });

  it("ligne reprise par Axion-IA.com entre-temps : rien ne part", async () => {
    const args = await semer();
    await arretApresEcriture(args);
    await prisma.teamMemberDemande.update({
      where: { submissionId: args.submissionId },
      data: { repriseAt: new Date() },
    });
    expect((await enregistrerDemandePage(args)).informe).toBe(false);
    expect(await emailsDe((await ligneDe(args.submissionId)).id)).toHaveLength(0);
  });
});
