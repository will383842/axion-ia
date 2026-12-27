/**
 * Toute fiche vidée par un effacement bloque le bouton « Écrire un e-mail », à la composition ET au
 * départ, sur un VRAI Postgres (`pnpm test:integration tests/integration/emails-manuels`).
 * Chaque cas a son témoin. Aucun envoi : BullMQ est simulé.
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

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: h.admin, role: "admin" }),
  requireHabilitation: async () => ({ userId: h.admin, role: "admin" }),
  logQualiopiActivity: async () => {},
}));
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
import { supprimerDefinitivement } from "../../../src/features/apporteurs-reseau/retrait";
import { encryptPii } from "../../../src/lib/pii-crypto";
import {
  effacerCibleParAdresses,
  eraseCalendlyEventsForEmail,
  eraseDocumentRecipientsForEmail,
  eraseReseauApporteurForEmail,
} from "../../../src/lib/rgpd-erase";
import { effacerFormateurIndependant } from "../../../src/lib/rgpd-formateur-independant";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { ecrireAAdresseLibre } from "../../../src/server/email-manuel/adresse-libre";
import {
  brouillonMasque,
  modifierBrouillon,
  ouvrirBrouillon,
} from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { envoyerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";

const db = new PrismaClient();
let acteur = { id: "", role: "admin", nom: "Test videes" };
const hash = (a: string) => hashEmailForLookup(a)!;
const neuve = () => `t-${randomUUID()}@exemple-fictif.fr`;

const crees = {
  clients: [] as string[],
  contacts: [] as string[],
  rdvs: [] as string[],
  demandes: [] as string[],
  stagiaires: [] as string[],
  rencontres: [] as string[],
  apporteurs: [] as string[],
  formateurs: [] as string[],
  candidatures: [] as string[],
  annuaire: [] as string[],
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
      name: "Test videes",
      email: `videes-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  acteur = { id: u.id, role: "admin", nom: "Test videes" };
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
  await db.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: crees.apporteurs } } });
  await db.apporteurReseau.deleteMany({ where: id("apporteurs") });
  await db.rencontre.deleteMany({ where: id("rencontres") });
  await db.calendlyEvent.deleteMany({ where: id("rdvs") });
  await db.trainer.deleteMany({ where: id("formateurs") });
  await db.jobApplication.deleteMany({ where: id("candidatures") });
  await db.submission.deleteMany({ where: id("demandes") });
  await db.rgpdDemande.deleteMany({ where: { traineeId: { in: crees.stagiaires } } });
  await db.trainee.deleteMany({ where: id("stagiaires") });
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
const rencontre = (
  calendlyEventId: string,
  { clientId, contactId }: { clientId: string; contactId: string },
  adresse: string | null,
) =>
  garder(
    "rencontres",
    db.rencontre.create({
      data: {
        source: "calendly",
        calendlyEventId,
        rattachementStatut: "valide",
        type: "visio",
        titre: "Rencontre fictive",
        clientId,
        participants: {
          create: {
            clientId,
            contactId,
            nomAffiche: "Camille Fictive",
            role: "client",
            emailHash: adresse === null ? null : hash(adresse),
          },
        },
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
/** Changement d'adresse confirmé : l'ancienne et la nouvelle adresse, chiffrées à la ligne. */
async function changement(apporteurId: string, ancienne: string) {
  const id = randomUUID();
  const nouvelle = neuve();
  await db.apporteurChangementEmail.create({
    data: {
      id,
      apporteurId,
      statut: "confirmee",
      origine: "espace",
      ancienEmail: encryptPii(ancienne, { aad: `changement-email:${id}:ancien` }),
      nouvelEmail: encryptPii(nouvelle, { aad: `changement-email:${id}:nouveau` }),
      ancienEmailHash: hash(ancienne),
      nouvelEmailHash: hash(nouvelle),
      ancienMasque: "a***@exemple-fictif.fr",
      nouveauMasque: "b***@exemple-fictif.fr",
    },
  });
}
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
const VIDEE = { ok: false, message: BLOCAGES.personneEffacee };

/** Refus à la composition et au départ pour `k` ; le témoin `t` passe. */
async function refusEtTemoin(
  effacer: () => Promise<unknown>,
  k: { adresse: string; clientId: string },
  t: { adresse: string; clientId: string },
) {
  const depart = await enFile("Client", k.clientId);
  const temoin = await enFile("Client", t.clientId);
  await effacer();
  expect(await depart(k.adresse)).toMatchObject(RETENU);
  expect(await temoin(t.adresse)).toMatchObject(PARTI);
  expect(await ouvrir("Client", k.clientId)).toMatchObject(VIDEE);
  expect(await ouvrir("Client", t.clientId)).toMatchObject({ ok: true });
}
const fiche = async (adresse: string) => ({ adresse, ...(await client(adresse)) });

describe("toute fiche vidée par un effacement bloque", () => {
  it("1. rendez-vous vidé, demande intacte à une autre adresse", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    await rdv(a, { linkedSubmissionId: await demande(b) });
    await rdv(c, { linkedSubmissionId: await demande(d) });
    await refusEtTemoin(() => eraseCalendlyEventsForEmail(a), await fiche(b), await fiche(d));
  });

  it("2. participation puis rendez-vous vidés, contact connu par une autre adresse", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    const k = await fiche(b);
    await rencontre(await rdv(a), k, a);
    const t = await fiche(d);
    await rencontre(await rdv(c), t, c);
    await refusEtTemoin(
      async () => {
        await effacerCibleParAdresses([a]);
        await eraseCalendlyEventsForEmail(a);
      },
      k,
      t,
    );
  });

  it("3. apporteur vidé, demande intacte à une autre adresse", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    await apporteur(a, await demande(b));
    await apporteur(c, await demande(d));
    await refusEtTemoin(() => eraseReseauApporteurForEmail(a), await fiche(b), await fiche(d));
  });

  it("3 bis. apporteur sous contrat : changement d'adresse vidé par l'effacement", async () => {
    const [a, b, ancienne, d] = [neuve(), neuve(), neuve(), neuve()];
    const id = await apporteur(a, await demande(b));
    await apporteur(neuve(), await demande(d));
    await db.apporteurReseau.update({
      where: { id },
      data: { signeParSocieteAt: new Date(), contratSigneCle: "contrats/fictif.pdf" },
    });
    await changement(id, ancienne);
    await refusEtTemoin(() => eraseReseauApporteurForEmail(a), await fiche(b), await fiche(d));
  });

  const effacerFormateur = async (trainerId: string) => {
    const r = await effacerFormateurIndependant(trainerId, {
      acteurId: acteur.id,
      journal: async () => ({
        adminUserId: acteur.id,
        action: "test.effacement",
        targetType: "Trainer",
        targetId: trainerId,
        changes: {} as never,
        ipAddress: null,
        userAgent: null,
      }),
    });
    expect(r.formateur).toBe("efface");
  };

  it("4a. formateur vidé, candidature intacte à une autre adresse", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    const id = await formateur(a, await candidature(b));
    await formateur(c, await candidature(d));
    await refusEtTemoin(() => effacerFormateur(id), await fiche(b), await fiche(d));
  });

  it("4b. ligne d'annuaire du formateur vidée, candidature intacte", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    const annuaire = (email: string, trainerId: string) =>
      garder(
        "annuaire",
        db.documentRecipient.create({ data: { email, trainerId, role: "formateur" } }),
      );
    await annuaire(a, await formateur(neuve(), await candidature(b)));
    await annuaire(c, await formateur(neuve(), await candidature(d)));
    await refusEtTemoin(() => eraseDocumentRecipientsForEmail(a), await fiche(b), await fiche(d));
  });

  it("5. témoin : dossier apporteur jamais engagé, effacé par ménage : accepté", async () => {
    const a = neuve();
    const id = await apporteur(a, await demande(a));
    await changement(id, a);
    const k = await client(a);
    // Un e-mail écrit depuis sa fiche garde le lien avec le dossier après l'effacement.
    await redige("ApporteurReseau", id);
    const depart = await enFile("Client", k.clientId);
    expect(await supprimerDefinitivement(id, acteur.id, "Camille Fictive")).toMatchObject({
      ok: true,
    });
    expect(await depart(a)).toMatchObject(PARTI);
    expect(await ouvrir("Client", k.clientId)).toMatchObject({ ok: true });
  });

  it("6. témoin : participant sans adresse, nom normal : accepté", async () => {
    const a = neuve();
    const k = await client(a);
    await rencontre(await rdv(neuve()), k, null);
    const depart = await enFile("Client", k.clientId);
    expect(await depart(a)).toMatchObject(PARTI);
    expect(await ouvrir("Client", k.clientId)).toMatchObject({ ok: true });
  });

  it("7. témoin : le rendez-vous vidé d'un collègue ne bloque pas le participant", async () => {
    const [a, b, reservant] = [neuve(), neuve(), neuve()];
    const k = await client(a);
    await rencontre(await rdv(reservant), k, b);
    const depart = await enFile("Client", k.clientId);
    await eraseCalendlyEventsForEmail(reservant);
    expect(await depart(a)).toMatchObject(PARTI);
    expect(await ouvrir("Client", k.clientId)).toMatchObject({ ok: true });
  });

  it("8. nouvelle adresse vers un stagiaire en suppression : refusé, aucune fiche", async () => {
    const [a, temoin] = [neuve(), neuve()];
    const traineeId = await stagiaire(a);
    await db.rgpdDemande.create({
      data: { traineeId, type: "suppression", statut: "demandee", demandeAt: new Date() },
    });
    await stagiaire(temoin);
    const saisir = (adresse: string) =>
      ecrireAAdresseLibre({
        acteur,
        adresse,
        raisonSociale: `Entreprise fictive ${randomUUID().slice(0, 8)}`,
        prenom: "Camille",
        nomFamille: "Fictive",
        provenance: "rencontre",
        precision: "un salon fictif",
        demandeExplicite: true,
        motif: "Elle m'a demandé de la recontacter",
        cleIdempotence: randomUUID(),
      });
    const avant = await db.client.count();
    expect(await saisir(a)).toEqual({ ok: false, message: BLOCAGES.effacement });
    expect(await db.client.count()).toBe(avant);
    // Témoin : sans demande, la fiche stagiaire est seulement proposée.
    expect(await saisir(temoin)).toMatchObject({ ok: true, statut: "connue" });
  });

  describe("9. un réservant tiers aux 521 rendez-vous", () => {
    const masse = async (a: string) => {
      const donnees = Array.from({ length: 520 }, () => ({
        eventTypeName: "Échange fictif",
        eventTypeSlug: "echange-fictif",
        rawPayload: {},
        inviteeEmail: a,
        inviteeUri: `https://exemple-fictif.fr/invitees/${randomUUID()}`,
      }));
      await db.calendlyEvent.createMany({ data: donnees });
      const lus = await db.calendlyEvent.findMany({
        where: { inviteeEmail: a },
        select: { id: true },
      });
      crees.rdvs.push(...lus.map((r) => r.id));
    };

    it("la fiche du participant s'ouvre", async () => {
      const [a, b, tiers] = [neuve(), neuve(), neuve()];
      const k = await client(a);
      await rencontre(await rdv(tiers), k, b);
      await masse(tiers);
      const depart = await enFile("Client", k.clientId);
      expect(await depart(a)).toMatchObject(PARTI);
    });

    it("rendez-vous lié à la personne : l'adresse du réservant est suivie", async () => {
      const [a, b, tiers] = [neuve(), neuve(), neuve()];
      const k = await client(a);
      await rencontre(await rdv(tiers, { linkedSubmissionId: await demande(a) }), k, b);
      await masse(tiers);
      // Suivie, l'adresse dépasse la borne : on refuse, jamais de liste tronquée.
      expect(await ouvrir("Client", k.clientId)).toMatchObject({
        ok: false,
        message: BLOCAGES.verification,
      });
    });
  });

  it("10. brouillon ouvert avant l'effacement d'une fiche liée : texte masqué", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    await rdv(a, { linkedSubmissionId: await demande(b) });
    await rdv(c, { linkedSubmissionId: await demande(d) });
    const id = await redige("Client", (await client(b)).clientId);
    const temoin = await redige("Client", (await client(d)).clientId);
    expect(await brouillonMasque(id)).toBe(false);
    await eraseCalendlyEventsForEmail(a);
    expect(await brouillonMasque(id)).toBe(true);
    expect(await brouillonMasque(temoin)).toBe(false);
  });
});
