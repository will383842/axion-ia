/**
 * CHAÎNE E-MAILS — la question du super administrateur après un appel noté, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/chaine-emails-question-appel-postgres.spec.ts
 *
 * Vraie action serveur, vraies gardes (rôle relu en base), vraie relecture au départ, vrai worker et vrai rendu.
 * Simulés : BullMQ, SMTP, réseau et la session d'administration. Sans base jetable : SAUTÉ.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  baseJetable,
  couperLeReseau,
  demarrerWorker,
  faireLesDeparts,
  jobsPour,
  mailsPour,
  poserEnvironnement,
  viderLaFile,
} from "./outillage-chaine-emails";
import { creerSemence, type Semence } from "./semence-chaine-emails";

vi.mock("@/lib/redis", async (importOriginal) =>
  (await import("./outillage-chaine-emails")).redisSimule(
    await importOriginal<typeof import("@/lib/redis")>(),
  ),
);
vi.mock("bullmq", async () => (await import("./outillage-chaine-emails")).bullmqSimule());
vi.mock("@/server/queue/connection", async () =>
  (await import("./outillage-chaine-emails")).connexionSimulee(),
);
vi.mock("nodemailer", async () => (await import("./outillage-chaine-emails")).nodemailerSimule());
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}));
const session = vi.hoisted(() => ({
  valeur: null as null | { user: { id: string; role: string } },
}));
vi.mock("@/auth", () => ({ auth: async () => session.valeur }));

const CONSOLE = "equipe.console_appels";
const EMAILS = "equipe.e_mails_demande_appel";
const GABARIT = "demande-appel-question-declaration";
const QUESTION = "Pouvez-vous préciser avec qui vous avez échangé lors de cet appel ?";

describe.skipIf(!baseJetable)("question après un appel noté, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let action: typeof import("@/server/actions/equipe/question-appel");
  let reglages: typeof import("@/server/equipe/interrupteurs");
  let semence: Semence;
  const demandes: string[] = [];
  const fiches: string[] = [];
  const soumissions: string[] = [];
  const comptes: string[] = [];

  async function interrupteur(cle: string, actif: boolean) {
    const value = { actif, depuis: actif ? "2026-12-01T00:00:00.000Z" : null };
    await prisma.siteSetting.upsert({
      where: { key: cle },
      create: { key: cle, value },
      update: { value },
    });
    reglages.viderCacheInterrupteursEquipe();
  }

  /** Une demande `appel_v4` et un appel noté par son apporteur, pas encore tranché. */
  async function appelNote() {
    const a = await semence.apporteur();
    const submissionId = randomUUID();
    soumissions.push(submissionId);
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Atelier Fictif",
        contactName: "Camille Essai",
        contactEmail: `client-${submissionId}@exemple.invalid`,
        details: {},
      },
    });
    const memberId = randomUUID();
    fiches.push(memberId);
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `essai-question-${memberId}`,
        category: "test",
        firstName: "Essai",
        jobTitle: "Essai",
      },
    });
    const demandeId = randomUUID();
    demandes.push(demandeId);
    await prisma.teamMemberDemande.create({
      data: {
        id: demandeId,
        submissionId,
        memberId,
        apporteurId: a.id,
        informe: "avec_coordonnees",
        regime: "appel_v4",
      },
    });
    const ligne = await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId,
        apporteurId: a.id,
        auteur: "apporteur",
        nature: "contact",
        faitAt: new Date(Date.now() - 3_600_000),
        moyen: "telephone",
        controle: "a_controler",
      },
      select: { id: true },
    });
    return { apporteur: a, demandeId, ligneId: ligne.id };
  }

  function poser(c: { demandeId: string; ligneId: string }, question = QUESTION) {
    const fd = new FormData();
    fd.set("demandeId", c.demandeId);
    fd.set("ligneId", c.ligneId);
    fd.set("derniereLigneId", c.ligneId);
    fd.set("question", question);
    return action.poserQuestionAppel(null, fd);
  }
  const enFile = (email: string) => jobsPour(email).filter((j) => j.name === GABARIT);

  beforeAll(async () => {
    poserEnvironnement();
    couperLeReseau();
    ({ prisma } = await import("@/lib/prisma"));
    semence = await creerSemence(prisma);
    action = await import("@/server/actions/equipe/question-appel");
    reglages = await import("@/server/equipe/interrupteurs");
    await demarrerWorker();
  });

  beforeEach(async () => {
    viderLaFile();
    session.valeur = { user: { id: semence.adminId, role: "super_admin" } };
    await interrupteur(CONSOLE, true);
    await interrupteur(EMAILS, true);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: demandes } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: demandes } } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: fiches } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: fiches } } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.siteSetting.deleteMany({ where: { key: { in: [CONSOLE, EMAILS] } } });
    await prisma.adminUser.deleteMany({ where: { id: { in: comptes } } });
    await semence.nettoyer();
    await prisma.$disconnect();
  });

  it("UNE question, au bon destinataire, prénom en clair, texte présent", async () => {
    const c = await appelNote();
    const autre = await appelNote();
    expect(await poser(c)).toMatchObject({ ok: true });
    expect(enFile(c.apporteur.email)).toHaveLength(1);
    const partis = await faireLesDeparts();
    expect(partis.map((x) => x.gabarit)).toEqual([GABARIT]);
    const { mail } = partis[0]!;
    expect(mail.to).toBe(c.apporteur.email);
    for (const corps of [mail.html, mail.text]) expect(corps).toContain("Dominique");
    expect(mail.text).toContain(QUESTION);
    expect(mail.html).toContain("avec qui vous avez échangé");
    expect(mailsPour(autre.apporteur.email)).toHaveLength(0);
  });

  it("double clic : un seul envoi ; un clic plus tard, après le départ : toujours un seul", async () => {
    const c = await appelNote();
    const [r1, r2] = await Promise.all([poser(c), poser(c)]);
    expect([r1, r2].filter((r) => r?.ok)).toHaveLength(1);
    expect([r1, r2].find((r) => !r?.ok)).toMatchObject({ code: "deja_posee" });
    expect(enFile(c.apporteur.email)).toHaveLength(1);
    await faireLesDeparts();
    expect(await poser(c)).toMatchObject({ ok: false, code: "deja_posee" });
    expect(enFile(c.apporteur.email)).toHaveLength(0);
    expect(mailsPour(c.apporteur.email)).toHaveLength(1);
  });

  it.each([CONSOLE, EMAILS])("%s éteint : rien n'est mis en file", async (cle) => {
    const c = await appelNote();
    await interrupteur(cle, false);
    expect(await poser(c)).toMatchObject({ ok: false, code: "interrupteur_eteint" });
    expect(enFile(c.apporteur.email)).toHaveLength(0);
  });

  it("interrupteur des e-mails éteint entre la mise en file et le départ : rien ne part", async () => {
    const c = await appelNote();
    expect(await poser(c)).toMatchObject({ ok: true });
    expect(enFile(c.apporteur.email)).toHaveLength(1);
    await interrupteur(EMAILS, false);
    expect(await faireLesDeparts()).toHaveLength(0);
    expect(mailsPour(c.apporteur.email)).toHaveLength(0);
    const journal = await prisma.emailLog.findFirstOrThrow({
      where: { entityId: c.apporteur.id, template: GABARIT },
    });
    expect(journal.status).not.toBe("sent");
    expect(journal.error).toContain("e_mails_demande_appel");
  });

  it.each([
    ["aucune session", null, "super_admin"],
    ["session d'un rôle « admin »", "admin", "super_admin"],
    ["session « super_admin » mais compte « admin » en base", "super_admin", "admin"],
  ] as const)(
    "rôle insuffisant (%s) : refusé, rien n'est écrit",
    async (_cas, roleSession, roleBase) => {
      const c = await appelNote();
      const id = randomUUID();
      comptes.push(id);
      await prisma.adminUser.create({
        data: {
          id,
          name: "Compte d'essai",
          email: `compte-${id}@exemple.invalid`,
          passwordHash: "x",
          role: roleBase,
        },
      });
      session.valeur = roleSession ? { user: { id, role: roleSession } } : null;
      expect(await poser(c)).toMatchObject({ ok: false, code: "acces_refuse" });
      expect(enFile(c.apporteur.email)).toHaveLength(0);
      expect(
        await prisma.teamMemberEvent.count({
          where: { details: { path: ["ligneId"], equals: c.ligneId } },
        }),
      ).toBe(0);
    },
  );
});
