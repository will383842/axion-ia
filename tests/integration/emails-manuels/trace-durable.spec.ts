/**
 * Trace durable d'un effacement (`empreintes_interdites`), lue par « Écrire un e-mail » à la
 * composition ET au départ, sur un VRAI Postgres avec la migration appliquée
 * (`pnpm test:integration tests/integration/emails-manuels`). Aucun envoi : BullMQ est simulé.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  process.env["AUTH_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  process.env["EMAIL_MANUEL_ACTIF"] = "true";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true",
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    jobs: new Map<string, { data: Record<string, unknown> }>(),
    admin: "",
  };
});

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/server/notifications", () => ({ notify: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: h.admin, role: "admin" }),
  requireAdminPublish: async () => ({ userId: h.admin, role: "admin" }),
  requireHabilitation: async () => ({ userId: h.admin, role: "admin" }),
  logQualiopiActivity: async () => {},
}));
vi.mock("@/server/actions/intervention-documents/_guards", () => ({
  requireAdminWrite: async () => ({ user: { id: h.admin, role: "admin" } }),
}));
vi.mock("@/server/intervention-documents/activity-log", () => ({ logActivity: async () => {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("bullmq", () => ({
  Queue: class {
    on() {
      return this;
    }
    async waitUntilReady() {}
    async add(_n: string, data: Record<string, unknown>, o: { jobId?: string }) {
      h.jobs.set(o.jobId ?? randomUUID(), { data });
      return { id: o.jobId };
    }
    async getJob(id: string) {
      return h.jobs.get(id) ?? null;
    }
  },
  Worker: class {},
  QueueEvents: class {
    on() {
      return this;
    }
  },
  FlowProducer: class {},
  DelayedError: class extends Error {},
  UnrecoverableError: class extends Error {},
}));

import { Prisma, PrismaClient } from "../../../prisma/generated/client";
import { deleteApplicationAction } from "../../../src/features/admin-job-applications/actions";
import {
  bulkEffacerCandidatsAction,
  eraseSubmissionAction,
} from "../../../src/features/admin-submissions/actions";
import { supprimerDefinitivement } from "../../../src/features/apporteurs-reseau/retrait";
import {
  bilanSuppression,
  preparerSuppression,
  supprimerManuellement,
} from "../../../src/features/dossier-client/suppression-manuelle";
import { encryptPii } from "../../../src/lib/pii-crypto";
import {
  effacerCibleParAdresses,
  eraseClientsForEmail,
  purgerPreuvesAccordEchues,
  eraseReseauApporteurForEmail,
  eraseSubmissionsForEmail,
} from "../../../src/lib/rgpd-erase";
import { effacerFormateurIndependant } from "../../../src/lib/rgpd-formateur-independant";
import { deleteRecipientAction } from "../../../src/server/actions/intervention-documents/recipients.actions";
import { traiterDemandeRgpdAction } from "../../../src/server/actions/qualiopi/appreciations";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { effacerCandidaturesPour } from "../../../src/server/careers/candidature-rgpd";
import { effacerCandidatureParLeCandidat } from "../../../src/server/careers/effacement-par-le-candidat";
import {
  brouillonMasque,
  modifierBrouillon,
  ouvrirBrouillon,
} from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { envoyerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import {
  MESSAGE_MENAGE_REFUSE,
  MESSAGE_TRACE_NON_PREPAREE,
} from "../../../src/server/email-manuel/trace-refus";
import { effacerDefinitivement } from "../../../src/server/equipe/retrait/retrait";
import { supprimerStagiaire } from "../../../src/server/qualiopi/portail/rgpd-service";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";
import { executerPurgeRetention } from "../../../src/server/queue/workers/retention-purge-worker";
import { signEffacementCandidatureToken } from "../../../src/server/vivier/token";

const db = new PrismaClient();
let acteur = { id: "", role: "admin", nom: "Test trace" };
const hash = (a: string) => hashEmailForLookup(a)!;
const neuve = () => `t-${randomUUID()}@exemple-fictif.fr`;

const crees = {
  clients: [] as string[],
  contacts: [] as string[],
  rdvs: [] as string[],
  demandes: [] as string[],
  stagiaires: [] as string[],
  apporteurs: [] as string[],
  formateurs: [] as string[],
  candidatures: [] as string[],
  annuaire: [] as string[],
  equipe: [] as string[],
};
const garder = async (ou: keyof typeof crees, ligne: Promise<{ id: string }>): Promise<string> => {
  const { id } = await ligne;
  crees[ou].push(id);
  return id;
};

const CLE_DOSSIER = "formateurs.dossier_en_ligne";
let reglageAvant: { value: unknown } | null = null;

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test trace",
      email: `trace-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  acteur = { id: u.id, role: "admin", nom: "Test trace" };
  h.admin = u.id;
  reglageAvant = await db.setting.findUnique({
    where: { key: CLE_DOSSIER },
    select: { value: true },
  });
  await db.setting.upsert({
    where: { key: CLE_DOSSIER },
    create: { key: CLE_DOSSIER, value: { actif: true } },
    update: { value: { actif: true } },
  });
});
afterAll(async () => {
  const id = (ou: keyof typeof crees) => ({ id: { in: crees[ou] } });
  if (reglageAvant === null) await db.setting.deleteMany({ where: { key: CLE_DOSSIER } });
  else {
    await db.setting.update({
      where: { key: CLE_DOSSIER },
      data: { value: reglageAvant.value as Prisma.InputJsonValue },
    });
  }
  await db.emailManuel.deleteMany({ where: { ecritParId: acteur.id } });
  await db.documentRecipient.deleteMany({ where: id("annuaire") });
  await db.$transaction(async (tx) => {
    // Feuilles signées (cas 2) et changements d'e-mail (cas 16) : preuves que la base interdit de
    // supprimer, retirées avec les gardes suspendues.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.emargementSignature.deleteMany({
      where: { enrollment: { traineeId: { in: crees.stagiaires } } },
    });
    await tx.enrollment.deleteMany({ where: { traineeId: { in: crees.stagiaires } } });
    await tx.apporteurChangementEmail.deleteMany({
      where: { apporteurId: { in: crees.apporteurs } },
    });
    // Le reste avec les clés étrangères : une ligne liée oubliée ferait échouer le ménage.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = origin");
    await tx.apporteurReseauRetrait.deleteMany({
      where: { apporteurId: { in: crees.apporteurs } },
    });
    await tx.apporteurReseau.deleteMany({ where: id("apporteurs") });
    await tx.calendlyEvent.deleteMany({ where: id("rdvs") });
    await tx.trainer.deleteMany({ where: id("formateurs") });
    await tx.jobApplication.deleteMany({ where: id("candidatures") });
    await tx.submission.deleteMany({ where: id("demandes") });
    await tx.teamMember.deleteMany({ where: id("equipe") });
    await tx.rgpdDemande.deleteMany({ where: { traineeId: { in: crees.stagiaires } } });
  });
  await db.trainee.deleteMany({ where: id("stagiaires") });
  await db.rencontre.deleteMany({ where: { clientId: { in: crees.clients } } });
  await db.clientContact.deleteMany({ where: id("contacts") });
  await db.client.deleteMany({ where: id("clients") });
  await db.$disconnect();
});

async function client(a: string) {
  const clientId = await garder(
    "clients",
    db.client.create({
      data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise fictive" },
    }),
  );
  const contactId = await garder(
    "contacts",
    db.clientContact.create({
      data: {
        clientId,
        nom: "Camille Fictive",
        origine: "saisie",
        adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
      },
    }),
  );
  return { clientId, contactId };
}
const demande = (a: string) =>
  garder(
    "demandes",
    db.submission.create({
      data: {
        type: "contact",
        companyName: "Entreprise fictive",
        contactName: "Camille Fictive",
        contactEmail: encryptPii(a),
        contactEmailHash: hash(a),
        details: {},
      },
    }),
  );
const rdv = (a: string, plus: Record<string, unknown> = {}) =>
  garder(
    "rdvs",
    db.calendlyEvent.create({
      data: {
        eventTypeName: "Échange fictif",
        eventTypeSlug: "echange-fictif",
        rawPayload: {},
        inviteeEmail: a,
        inviteeName: "Camille Fictive",
        ...plus,
      },
    }),
  );
const apporteur = (a: string, submissionId: string) =>
  garder(
    "apporteurs",
    db.apporteurReseau.create({
      data: {
        prenom: encryptPii("Camille"),
        nom: encryptPii("Fictive"),
        email: encryptPii(a),
        emailHash: hash(a),
        submissionId,
      },
    }),
  );
const candidature = (a: string) =>
  garder(
    "candidatures",
    db.jobApplication.create({
      data: {
        firstName: encryptPii("Camille"),
        lastName: encryptPii("Fictive"),
        email: encryptPii(a),
        emailHash: hash(a),
        phone: encryptPii(""),
        offerTitleSnap: "Offre fictive",
        consentVersion: "v1",
        locale: "fr",
      },
    }),
  );
const formateur = (a: string, candidatureId: string) =>
  garder(
    "formateurs",
    db.trainer.create({
      data: { prenom: "Camille", nom: "Fictive", email: a, statut: "sous_traitant", candidatureId },
    }),
  );
const stagiaire = (a: string) =>
  garder(
    "stagiaires",
    db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } }),
  );

const ouvrir = (entiteType: string, entiteId: string) =>
  ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });

/** Brouillon rempli (non figé). */
async function redige(entiteType: string, entiteId: string) {
  const o = await ouvrir(entiteType, entiteId);
  if (!o.ok) throw new Error(o.message);
  const id = o.brouillon.id;
  const m = await modifierBrouillon({
    acteur,
    emailManuelId: id,
    adresseId: o.destinataires[0]!.adresseId,
    objet: "Une proposition d'échange",
    corpsSource: "Bonjour,\n\nPouvons-nous échanger ?",
  });
  if (!m.ok) throw new Error(m.message);
  return id;
}

/** Brouillon figé et mis en file (accepté) ; rend le contrôle que le worker fera au départ. */
async function enFile(entiteType: string, entiteId: string) {
  const emailManuelId = await redige(entiteType, entiteId);
  const g = await gelerBrouillon({ acteur, emailManuelId });
  if (!g.ok) throw new Error(g.message);
  const envoi = await envoyerEmailManuel({ acteur, emailManuelId, empreinte: g.empreinte });
  expect(envoi).toMatchObject({ ok: true });
  const job = h.jobs.get(`email-manuel-${emailManuelId}-1`)!.data as {
    payload: Record<string, unknown>;
  };
  return async (adresse: string) => {
    const ad = adaptateurEmailManuel(job.payload);
    const resultat = await ad.avantEnvoi((await ad.lire(emailManuelId))!, adresse);
    const ligne = await db.emailManuel.findUniqueOrThrow({ where: { id: emailManuelId } });
    return { ...resultat, statut: ligne.statut, motif: ligne.motif };
  };
}
const PARTI = { arret: false, statut: "en_file" };
const RETENU = { arret: true, statut: "retenu" };

const fiche = async (adresse: string) => ({ adresse, ...(await client(adresse)) });

/** Comme un effacement fait AVANT cette trace : il ne reste rien dans la table. */
const sansTrace = () => db.empreinteInterdite.deleteMany({});
const oppositions = () => db.emailOpposition.count();
const traces = (cibleId: string) => db.empreinteInterdite.findMany({ where: { cibleId } });
const EFFACEE = { ok: false, message: BLOCAGES.personneEffacee };
const ACCEPTE = { ok: true };

async function supprimerDemande(id: string, motif: string) {
  await db.submission.update({ where: { id }, data: { deletedAt: new Date() } });
  const f = new FormData();
  f.set("id", id);
  f.set("motif", motif);
  f.set("mot", "EFFACER");
  expect(await eraseSubmissionAction({ ok: false, error: "" }, f)).toMatchObject({ ok: true });
}
async function opposer(adresse: string) {
  await db.emailOpposition.create({ data: { emailHash: hash(adresse) } });
}
const anonymiser = (id: string) =>
  db.trainee.update({ where: { id }, data: { email: `supprime-${id}@anonymise.invalid` } });
/** Une feuille de présence signée, contraintes de clés étrangères suspendues pour ce test. */
async function signature(traineeId: string, signataireEmail: string) {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    const n = await tx.enrollment.create({ data: { sessionId: randomUUID(), traineeId } });
    await tx.emargementSignature.create({
      data: {
        contexteType: "collectif",
        creneauId: randomUUID(),
        enrollmentId: n.id,
        date: new Date("2026-01-05"),
        demiJournee: "matin",
        heureDebut: "09:00",
        heureFin: "12:00",
        formationIntitule: "Formation fictive",
        modulesSnapshot: [],
        formateurNom: "Formateur Fictif",
        methode: "canvas",
        signataireNom: "Camille Fictive",
        signataireEmail,
        signeAt: new Date("2026-01-05T09:00:00Z"),
        selfHash: "0".repeat(64),
        mentionVersion: "v1",
      },
    });
  });
}
async function candidatureEtFormateur() {
  const [a, b] = [neuve(), neuve()];
  const id = await candidature(a);
  const trainerId = await formateur(b, id);
  return { a, b, id, trainerId };
}

describe("trace durable d'un effacement", () => {
  it("1. stagiaire supprimé : le contact client à la même adresse est refusé, même déjà en file", async () => {
    const [a, temoin] = [neuve(), neuve()];
    const traineeId = await stagiaire(a);
    const k = await fiche(a);
    const t = await fiche(temoin);
    const avant = await oppositions();
    const depart = await enFile("Client", k.clientId);
    const departTemoin = await enFile("Client", t.clientId);
    await supprimerStagiaire(traineeId);
    await db.rgpdDemande.create({
      data: { traineeId, type: "suppression", statut: "traitee", demandeAt: new Date() },
    });
    expect(await depart(a)).toMatchObject(RETENU);
    expect(await departTemoin(temoin)).toMatchObject(PARTI);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
    expect(await ouvrir("Client", t.clientId)).toMatchObject(ACCEPTE);
    expect(await oppositions()).toBe(avant);
  });

  it("2. stagiaire anonymisé sans trace, retrouvé par sa signature (casse mixte)", async () => {
    const a = neuve();
    const traineeId = await stagiaire(a);
    await signature(traineeId, a.replace("t-", "T-").replace("fictif", "Fictif"));
    await anonymiser(traineeId);
    const k = await client(a);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
  });

  const demandeEtRendezVous = async () => {
    const [a, b] = [neuve(), neuve()];
    const id = await demande(a);
    await rdv(b, { linkedSubmissionId: id });
    return { a, id, k: await fiche(b) };
  };

  it("3. demande supprimée à la demande de la personne : refusé vers l'autre adresse", async () => {
    const { id, k } = await demandeEtRendezVous();
    const depart = await enFile("Client", k.clientId);
    await supprimerDemande(id, "demande_personne");
    expect(await depart(k.adresse)).toMatchObject(RETENU);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
  });

  it("4. témoin : même geste au motif « doublon », personne non opposée : accepté, aucune trace", async () => {
    const { id, k } = await demandeEtRendezVous();
    const depart = await enFile("Client", k.clientId);
    await supprimerDemande(id, "doublon");
    expect(await depart(k.adresse)).toMatchObject(PARTI);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(ACCEPTE);
    expect(await traces(id)).toEqual([]);
  });

  it("5. « doublon » d'une adresse opposée : refusé vers l'autre, texte non masqué", async () => {
    const { a, id, k } = await demandeEtRendezVous();
    const brouillon = await redige("Client", k.clientId);
    const depart = await enFile("Client", k.clientId);
    await opposer(a);
    await supprimerDemande(id, "doublon");
    expect((await traces(id)).map((l) => l.nature)).toContain("opposition");
    expect(await depart(k.adresse)).toMatchObject(RETENU);
    expect(await ouvrir("Client", k.clientId)).toMatchObject({
      ok: false,
      message: BLOCAGES.oppose,
    });
    expect(await brouillonMasque(brouillon)).toBe(false);
  });

  const gestesCandidature: ReadonlyArray<
    [string, (p: { a: string; id: string }) => Promise<unknown>]
  > = [
    [
      "par le candidat",
      async ({ id }) =>
        expect(
          await effacerCandidatureParLeCandidat(await signEffacementCandidatureToken(id), {
            ip: "127.0.0.1",
          }),
        ).toBe("efface"),
    ],
    [
      "par la console",
      async ({ id }) => {
        const f = new FormData();
        f.set("id", id);
        expect(await deleteApplicationAction({ ok: false, error: "" }, f)).toMatchObject({
          ok: true,
        });
      },
    ],
    ["par l'adresse", ({ a }) => effacerCandidaturesPour(a)],
  ];
  it.each(gestesCandidature)(
    "6. candidature supprimée %s : le formateur est refusé",
    async (_n, geste) => {
      const p = await candidatureEtFormateur();
      const depart = await enFile("Trainer", p.trainerId);
      await geste(p);
      expect(await depart(p.b)).toMatchObject(RETENU);
      expect(await ouvrir("Trainer", p.trainerId)).toMatchObject(EFFACEE);
    },
  );

  it("7. purge à 24 mois : aucune trace, sauf pour une personne opposée", async () => {
    const [a, b] = [neuve(), neuve()];
    const [libre, opposee] = [await candidature(a), await candidature(b)];
    await opposer(b);
    await db.jobApplication.updateMany({
      where: { id: { in: [libre, opposee] } },
      data: { submittedAt: new Date("2020-01-01"), updatedAt: new Date("2020-01-01") },
    });
    await executerPurgeRetention();
    expect(await db.jobApplication.count({ where: { id: { in: [libre, opposee] } } })).toBe(0);
    expect(await traces(libre)).toEqual([]);
    expect((await traces(opposee)).map((l) => l.nature)).toContain("opposition");
  });

  it("8. apporteur sous contrat effacé, adresse gardée : refusé", async () => {
    const a = neuve();
    const id = await apporteur(a, await demande(neuve()));
    await db.apporteurReseau.update({
      where: { id },
      data: { signeParSocieteAt: new Date(), contratSigneCle: "contrats/fictif.pdf" },
    });
    const k = await client(a);
    const depart = await enFile("Client", k.clientId);
    await eraseReseauApporteurForEmail(a);
    expect(await depart(a)).toMatchObject(RETENU);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
  });

  it("8 bis (A2). le ménage d'un dossier déjà vidé par un effacement ne lève pas le blocage", async () => {
    const [a, b] = [neuve(), neuve()];
    const id = await apporteur(a, await demande(b));
    const k = await client(b);
    await redige("ApporteurReseau", id);
    const depart = await enFile("Client", k.clientId);
    await eraseReseauApporteurForEmail(a);
    await sansTrace(); // effacement passé, sans trace : le ménage doit la poser
    // Depuis, l'effacement date la fiche et le ménage y est refusé : ici, un effacement d'avant cette date.
    expect(await supprimerDefinitivement(id, acteur.id, "x")).toMatchObject({ ok: false });
    await db.apporteurReseau.update({ where: { id }, data: { effaceLe: null } });
    const nom = "[erased-rgpd-art17] [erased-rgpd-art17]";
    expect(await supprimerDefinitivement(id, acteur.id, nom)).toMatchObject({ ok: true });
    expect(await depart(b)).toMatchObject(RETENU);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
  });

  it("8 ter (A1). contact client effacé sans rendez-vous : refusé par sa fiche", async () => {
    const [a, b] = [neuve(), neuve()];
    const k1 = await client(a);
    await db.clientContactAdresse.create({
      data: { contactId: k1.contactId, email: b, emailHash: hash(b), nature: "perso" },
    });
    const autre = await client(b);
    const depart = await enFile("Client", autre.clientId);
    await effacerCibleParAdresses([a]);
    await sansTrace(); // la règle du nom suffit, sans la trace
    expect(await depart(b)).toMatchObject(RETENU);
    expect(await ouvrir("Client", autre.clientId)).toMatchObject(EFFACEE);
    // Témoin : la même adresse recréée sur une nouvelle fiche reste acceptée (effacement simulé
    // comme au test « même adresse recréée » : adresse neutralisée, nom effacé).
    const c = neuve();
    const ancien = await client(c);
    await db.clientContactAdresse.updateMany({
      where: { contactId: ancien.contactId },
      data: { email: `erased:${ancien.contactId}@erased.local`, emailHash: hash(neuve()) },
    });
    await db.clientContact.update({
      where: { id: ancien.contactId },
      data: { nom: "Personne effacée" },
    });
    expect(await ouvrir("Client", (await client(c)).clientId)).toMatchObject(ACCEPTE);
  });

  it("9. formateur effacé qui change ensuite d'adresse : refusé par l'empreinte de sa fiche", async () => {
    const [a, c] = [neuve(), neuve()];
    const id = await formateur(a, await candidature(neuve()));
    await db.trainer.update({ where: { id }, data: { sousTraitantContratSigneAt: new Date() } });
    await effacerFormateurIndependant(id, {
      acteurId: acteur.id,
      journal: async () => ({
        adminUserId: acteur.id,
        action: "test.effacement",
        targetType: "Trainer",
        targetId: id,
        changes: {} as never,
        ipAddress: null,
        userAgent: null,
      }),
    });
    await db.trainer.update({ where: { id }, data: { email: c, candidatureId: null } });
    expect(await ouvrir("Trainer", id)).toMatchObject(EFFACEE);
  });

  it("10. transaction annulée : ni effacement ni trace ; deux exécutions : pas de doublon", async () => {
    const inconnu = randomUUID();
    await expect(supprimerStagiaire(inconnu)).rejects.toThrow();
    expect(await traces(inconnu)).toEqual([]);
    const a = neuve();
    await demande(a);
    await eraseSubmissionsForEmail(a);
    const apres = await traces(hash(a));
    expect(apres.length).toBeGreaterThan(0);
    await eraseSubmissionsForEmail(a);
    expect((await traces(hash(a))).length).toBe(apres.length);
  });

  it("11. suivi impossible : effacement fait, trace incomplète, tout envoi refusé jusqu'à la levée", async () => {
    const [a, temoin] = [neuve(), neuve()];
    const t = await client(temoin);
    const illisible = await demande(neuve());
    await db.submission.update({
      where: { id: illisible },
      data: { contactEmail: "enc:v1:illisible", contactEmailHash: null },
    });
    const id = await demande(a);
    try {
      await eraseSubmissionsForEmail(a);
    } finally {
      await db.submission.delete({ where: { id: illisible } });
    }
    expect((await db.submission.findUniqueOrThrow({ where: { id } })).contactEmailHash).toBeNull();
    expect((await traces(hash(a))).every((l) => !l.complete)).toBe(true);
    expect(await ouvrir("Client", t.clientId)).toMatchObject({
      ok: false,
      message: BLOCAGES.verification,
    });
    await db.empreinteInterdite.updateMany({
      where: { cibleId: hash(a) },
      data: { leveeLe: new Date() },
    });
    expect(await ouvrir("Client", t.clientId)).toMatchObject(ACCEPTE);
  });

  it("12. table absente : refus, rien ne part, l'effacement échoue sans rien supprimer", async () => {
    const a = neuve();
    const k = await fiche(a);
    const traineeId = await stagiaire(neuve());
    const depart = await enFile("Client", k.clientId);
    await db.$executeRawUnsafe("ALTER TABLE empreintes_interdites RENAME TO empreintes_absentes");
    try {
      expect(await ouvrir("Client", k.clientId)).toMatchObject({
        ok: false,
        message: BLOCAGES.verification,
      });
      await expect(depart(a)).rejects.toThrow();
      await expect(supprimerStagiaire(traineeId)).rejects.toThrow();
      expect(
        (await db.trainee.findUniqueOrThrow({ where: { id: traineeId } })).deletedAt,
      ).toBeNull();
    } finally {
      await db.$executeRawUnsafe("ALTER TABLE empreintes_absentes RENAME TO empreintes_interdites");
    }
  });

  it("13. trace levée : accepté ; nature inconnue : refusé ; nouveau geste : trace reposée", async () => {
    const [a, b] = [neuve(), neuve()];
    await eraseSubmissionsForEmail(a);
    const k = await client(a);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
    const lever = () =>
      db.empreinteInterdite.updateMany({
        where: { cibleId: hash(a) },
        data: { leveeLe: new Date() },
      });
    await lever();
    expect(await ouvrir("Client", k.clientId)).toMatchObject(ACCEPTE);
    await eraseSubmissionsForEmail(a);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
    await db.empreinteInterdite.create({
      data: { empreinte: hash(b), nature: "autre", origine: "demande", cibleId: "x" },
    });
    expect(await ouvrir("Client", (await client(b)).clientId)).toMatchObject({
      ok: false,
      message: BLOCAGES.verification,
    });
  });

  it("14. aucune adresse dans la table", async () => {
    const lignes = await db.empreinteInterdite.findMany();
    expect(lignes.length).toBeGreaterThan(0);
    expect(JSON.stringify(lignes)).not.toContain("@");
  });

  /** Joue `geste` pendant qu'une ligne illisible rend le suivi de toute personne impossible. */
  async function suiviImpossible(geste: () => Promise<unknown>): Promise<void> {
    const illisible = await demande(neuve());
    await db.submission.update({
      where: { id: illisible },
      data: { contactEmail: "enc:v1:illisible", contactEmailHash: null },
    });
    try {
      await geste();
    } finally {
      await db.submission.delete({ where: { id: illisible } });
    }
  }
  /** Joue `geste` sans la table des empreintes : la trace ne peut pas être préparée. */
  async function sansTable(geste: () => Promise<void>): Promise<void> {
    await db.$executeRawUnsafe("ALTER TABLE empreintes_interdites RENAME TO empreintes_absentes");
    try {
      await geste();
    } finally {
      await db.$executeRawUnsafe("ALTER TABLE empreintes_absentes RENAME TO empreintes_interdites");
    }
  }
  const lever = (cibleId: string) =>
    db.empreinteInterdite.updateMany({ where: { cibleId }, data: { leveeLe: new Date() } });
  const ARRET = { ok: false, message: BLOCAGES.verification };

  it("15. trace incomplète : relancer le geste ne la répare pas ; levée puis relancée, elle est complète", async () => {
    const [a, temoin] = [neuve(), neuve()];
    const t = await client(temoin);
    await suiviImpossible(() => eraseSubmissionsForEmail(a));
    expect(await ouvrir("Client", t.clientId)).toMatchObject(ARRET);
    await eraseSubmissionsForEmail(a);
    expect((await traces(hash(a))).some((l) => !l.complete && l.leveeLe === null)).toBe(true);
    expect(await ouvrir("Client", t.clientId)).toMatchObject(ARRET);
    // La levée a débloqué tout le monde : un nouveau geste bloque la personne, elle seule.
    await lever(hash(a));
    await eraseSubmissionsForEmail(a);
    expect(await ouvrir("Client", t.clientId)).toMatchObject(ACCEPTE);
    expect(await ouvrir("Client", (await client(a)).clientId)).toMatchObject(EFFACEE);
  });

  it.each([
    [
      "candidature supprimée",
      async () => {
        const { a, trainerId } = await candidatureEtFormateur();
        return { a, geste: () => effacerCandidaturesPour(a), cible: ["Trainer", trainerId] };
      },
    ],
    [
      // La trace minimale ne porte ici que l'adresse : le geste relancé la contient toute.
      "demande vidée sur place",
      async () => {
        const [a, b] = [neuve(), neuve()];
        await rdv(b, { linkedSubmissionId: await demande(a) });
        const { clientId } = await client(b);
        return { a, geste: () => eraseSubmissionsForEmail(a), cible: ["Client", clientId] };
      },
    ],
  ] as const)(
    "15 bis. %s pendant un suivi impossible : relancé, l'arrêt reste et la personne liée est injoignable",
    async (_n, preparer) => {
      const { a, geste, cible } = await preparer();
      const [type, id] = cible as [string, string];
      const temoin = await client(neuve());
      expect(await ouvrir(type, id)).toMatchObject(ACCEPTE);
      await suiviImpossible(geste);
      try {
        await geste();
        expect((await traces(hash(a))).some((l) => !l.complete)).toBe(true);
        expect(await ouvrir(type, id)).toMatchObject({ ok: false });
        expect(await ouvrir("Client", temoin.clientId)).toMatchObject(ARRET);
      } finally {
        await lever(hash(a)); // l'arrêt général ne doit pas gêner les cas suivants
      }
    },
  );

  it("15 ter. trace complète, puis nouveau geste au suivi impossible : l'arrêt est posé", async () => {
    const [a, b] = [neuve(), neuve()];
    await demande(a);
    await eraseSubmissionsForEmail(a);
    expect((await traces(hash(a))).every((l) => l.complete)).toBe(true);
    const { clientId } = await client(b);
    const temoin = await client(neuve());
    expect(await ouvrir("Client", temoin.clientId)).toMatchObject(ACCEPTE);
    // Elle revient, liée cette fois à une autre adresse que le suivi ne peut pas voir.
    await rdv(b, { linkedSubmissionId: await demande(a) });
    await suiviImpossible(() => eraseSubmissionsForEmail(a));
    try {
      expect((await traces(hash(a))).some((l) => !l.complete && l.leveeLe === null)).toBe(true);
      expect(await ouvrir("Client", clientId)).toMatchObject({ ok: false });
      expect(await ouvrir("Client", temoin.clientId)).toMatchObject(ARRET);
    } finally {
      await lever(hash(a));
    }
  });

  const OPPOSEE = { ok: false, message: BLOCAGES.oppose };

  it("16. ménage d'un dossier apporteur : l'opposition « sans retour » est gardée", async () => {
    const a = neuve();
    const id = await apporteur(a, await demande(neuve()));
    const idChangement = randomUUID();
    const chiffre = (champ: string) =>
      encryptPii(neuve(), { aad: `changement-email:${idChangement}:${champ}` });
    await db.apporteurChangementEmail.create({
      data: {
        id: idChangement,
        ancienEmail: chiffre("ancien"),
        nouvelEmail: chiffre("nouvel"),
        apporteurId: id,
        statut: "opposee",
        origine: "espace",
        ancienMasque: "a***",
        nouveauMasque: "b***",
        motifAbandon: "opposition_sans_retour",
        opposeeAt: new Date(),
      },
    });
    const k = await client(a);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(OPPOSEE);
    expect(await supprimerDefinitivement(id, acteur.id, "Camille Fictive")).toMatchObject({
      ok: true,
    });
    expect((await traces(id)).map((l) => l.nature)).toContain("opposition");
    expect(await ouvrir("Client", k.clientId)).toMatchObject(OPPOSEE);
  });

  /** Contact opposé sur une ancienne adresse connue par sa seule participation à un rendez-vous. */
  async function rencontreOpposee(quand: Date) {
    const [ancienne, actuelle] = [neuve(), neuve()];
    const k = await client(actuelle);
    const rencontre = await db.rencontre.create({
      data: {
        source: "calendly",
        type: "visio",
        titre: "Rencontre fictive",
        rattachementStatut: "valide",
        clientId: k.clientId,
        debutPrevu: quand,
        participants: {
          create: {
            ...k,
            nomAffiche: "Camille Fictive",
            role: "client",
            emailHash: hash(ancienne),
          },
        },
      },
    });
    await opposer(ancienne);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(OPPOSEE);
    return { ...k, rencontreId: rencontre.id };
  }

  it("17. rendez-vous supprimé à la main : l'opposition de la participation est gardée", async () => {
    const k = await rencontreOpposee(new Date());
    const cible = { type: "rencontre" as const, id: k.rencontreId, acteurId: acteur.id };
    const p = await preparerSuppression({ ...cible, confirmation: "EFFACER" });
    if (!p.ok) throw new Error(p.motif);
    const code = (await bilanSuppression("rencontre", k.rencontreId))!.code;
    expect(await supprimerManuellement({ ...cible, jeton: p.jeton, code })).toMatchObject({
      ok: true,
    });
    expect((await traces(k.contactId)).map((l) => l.nature)).toContain("opposition");
    expect(await ouvrir("Client", k.clientId)).toMatchObject(OPPOSEE);
  });

  it("18. ligne d'annuaire supprimée : l'opposition de son adresse est gardée", async () => {
    const [ancienne, actuelle] = [neuve(), neuve()];
    const { trainerId } = await candidatureEtFormateur();
    await db.trainer.update({ where: { id: trainerId }, data: { email: actuelle } });
    const ligne = await garder(
      "annuaire",
      db.documentRecipient.create({ data: { email: ancienne, role: "formateur", trainerId } }),
    );
    await opposer(ancienne);
    expect(await ouvrir("Trainer", trainerId)).toMatchObject(OPPOSEE);
    expect(await deleteRecipientAction({ id: ligne })).toMatchObject({ ok: true });
    expect((await traces(ligne)).map((l) => l.nature)).toContain("opposition");
    expect(await ouvrir("Trainer", trainerId)).toMatchObject(OPPOSEE);
  });

  it("19. fin de conservation d'un rendez-vous : l'opposition de la participation est gardée", async () => {
    const k = await rencontreOpposee(new Date("2000-01-01"));
    await purgerPreuvesAccordEchues(new Date("2100-01-01"));
    expect(await db.rencontre.count({ where: { id: k.rencontreId } })).toBe(0);
    expect(await ouvrir("Client", k.clientId)).toMatchObject(OPPOSEE);
  });

  it("20. effacement demandé d'une fiche client : la personne est tracée", async () => {
    const a = neuve();
    const k = await client(a);
    await db.client.update({ where: { id: k.clientId }, data: { contactEmail: a } });
    await eraseClientsForEmail(a);
    expect((await traces(hash(a))).map((l) => l.nature)).toContain("effacement");
    expect(await ouvrir("Client", k.clientId)).toMatchObject(EFFACEE);
  });

  it("21. suivi impossible : les trois ménages refusent et ne suppriment rien", async () => {
    const k = await rencontreOpposee(new Date("2000-01-01"));
    const cible = { type: "rencontre" as const, id: k.rencontreId, acteurId: acteur.id };
    const p = await preparerSuppression({ ...cible, confirmation: "EFFACER" });
    if (!p.ok) throw new Error(p.motif);
    const code = (await bilanSuppression("rencontre", k.rencontreId))!.code;
    const ligne = await garder(
      "annuaire",
      db.documentRecipient.create({ data: { email: neuve(), role: "formateur" } }),
    );
    const avant = await db.empreinteInterdite.count();
    await suiviImpossible(async () => {
      expect(await supprimerManuellement({ ...cible, jeton: p.jeton, code })).toEqual({
        ok: false,
        motif: MESSAGE_MENAGE_REFUSE,
      });
      expect(await deleteRecipientAction({ id: ligne })).toEqual({
        ok: false,
        error: MESSAGE_MENAGE_REFUSE,
      });
      await expect(purgerPreuvesAccordEchues(new Date("2100-01-01"))).rejects.toThrow(
        MESSAGE_MENAGE_REFUSE,
      );
    });
    expect(await db.rencontre.count({ where: { id: k.rencontreId } })).toBe(1);
    expect(await db.documentRecipient.count({ where: { id: ligne } })).toBe(1);
    expect(await db.empreinteInterdite.count()).toBe(avant);
  });

  const REFUSE = { ok: false, error: MESSAGE_TRACE_NON_PREPAREE };

  it("22. trace impossible à préparer : la console le dit et rien n'est effacé", async () => {
    const [id, unite, lot, traineeId] = [
      await candidature(neuve()),
      await demande(neuve()),
      await demande(neuve()),
      await stagiaire(neuve()),
    ];
    await db.submission.updateMany({
      where: { id: { in: [unite, lot] } },
      data: { deletedAt: new Date() },
    });
    const membre = await garder(
      "equipe",
      db.teamMember.create({
        data: {
          slug: `t-${randomUUID()}`,
          category: "autres",
          firstName: "Camille",
          jobTitle: "Fictive",
        },
      }),
    );
    const demandeRgpd = await db.rgpdDemande.create({
      data: { traineeId, type: "suppression", statut: "demandee", demandeAt: new Date() },
    });
    const formulaire = (champs: Record<string, string>) => {
      const f = new FormData();
      for (const [c, v] of Object.entries(champs)) f.set(c, v);
      return f;
    };
    const vide = { ok: false as const, error: "" };
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    await sansTable(async () => {
      expect(await deleteApplicationAction(vide, formulaire({ id }))).toEqual(REFUSE);
      const f = formulaire({ id: unite, motif: "demande_personne", mot: "EFFACER" });
      expect(await eraseSubmissionAction(vide, f)).toEqual(REFUSE);
      expect(await bulkEffacerCandidatsAction([lot], "demande_personne", "EFFACER")).toEqual({
        ok: false,
        details: [{ id: lot, ok: false, raison: MESSAGE_TRACE_NON_PREPAREE }],
      });
      expect(
        await effacerDefinitivement({
          memberId: membre,
          confirmation: "EFFACER",
          acteur: "test",
        }),
      ).toEqual({ ok: false, erreur: MESSAGE_TRACE_NON_PREPAREE });
      expect(await traiterDemandeRgpdAction({ demandeId: demandeRgpd.id })).toEqual({
        error: MESSAGE_TRACE_NON_PREPAREE,
      });
    });
    const dit = journal.mock.calls.flat().join("\n");
    journal.mockRestore();
    expect(dit).toContain("[trace-effacement]");
    expect(dit).not.toContain("@");
    expect(await db.jobApplication.count({ where: { id } })).toBe(1);
    expect(await db.submission.count({ where: { id: { in: [unite, lot] } } })).toBe(2);
    expect(await db.teamMember.count({ where: { id: membre } })).toBe(1);
    expect((await db.trainee.findUniqueOrThrow({ where: { id: traineeId } })).deletedAt).toBeNull();
    const { statut } = await db.rgpdDemande.findUniqueOrThrow({ where: { id: demandeRgpd.id } });
    expect(statut).toBe("demandee");
  });
});
