/**
 * Toutes les adresses d'une personne, lien par lien et dans les deux sens, sur un VRAI Postgres
 * (`pnpm test:integration tests/integration/emails-manuels`).
 *
 * La demande d'effacement est posée AVANT tout e-mail écrit : seul le lien déjà en base peut faire
 * refuser l'ouverture. Aucun envoi. Tout ce qui est créé est retiré par identifiant mémorisé, sauf
 * les changements d'adresse d'apporteur : la base interdit de les supprimer.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true",
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
  };
});
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));

import { PrismaClient } from "../../../prisma/generated/client";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";

const db = new PrismaClient();
const acteur = { id: "", role: "admin", nom: "Test liens" };
const hash = (a: string) => hashEmailForLookup(a)!;
const neuve = () => `l-${randomUUID()}@exemple-fictif.fr`;

const crees = {
  clients: [] as string[],
  contacts: [] as string[],
  apporteurs: [] as string[],
  formateurs: [] as string[],
  stagiaires: [] as string[],
  rdvs: [] as string[],
  demandes: [] as string[],
  candidatures: [] as string[],
  annuaire: [] as string[],
  equipe: [] as string[],
  rencontres: [] as string[],
  oppositions: [] as string[],
};
const garder = async (ou: keyof typeof crees, ligne: Promise<{ id: string }>): Promise<string> => {
  const { id } = await ligne;
  crees[ou].push(id);
  return id;
};

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test liens",
      email: `liens-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  acteur.id = u.id;
});
afterAll(async () => {
  const id = (ou: keyof typeof crees) => ({ id: { in: crees[ou] } });
  await db.emailManuel.deleteMany({ where: { ecritParId: acteur.id } });
  await db.activityLog.deleteMany({ where: { adminUserId: acteur.id } });
  await db.teamMember.deleteMany({ where: id("equipe") });
  await db.documentRecipient.deleteMany({ where: id("annuaire") });
  await db.rencontre.deleteMany({ where: id("rencontres") });
  await db.jobApplication.deleteMany({ where: id("candidatures") });
  await db.calendlyEvent.deleteMany({ where: id("rdvs") });
  await db.submission.deleteMany({ where: id("demandes") });
  await db.apporteurReseau.deleteMany({ where: id("apporteurs") });
  await db.trainer.deleteMany({ where: id("formateurs") });
  await db.trainee.deleteMany({ where: id("stagiaires") });
  await db.clientContact.deleteMany({ where: id("contacts") });
  await db.client.deleteMany({ where: id("clients") });
  await db.emailOpposition.deleteMany({ where: { emailHash: { in: crees.oppositions } } });
  await db.adminUser.deleteMany({ where: { id: acteur.id } });
  await db.$disconnect();
});

// ── Les fiches ───────────────────────────────────────────────────────────────

async function client(a: string) {
  const clientId = await garder(
    "clients",
    db.client.create({
      data: { numero: `L-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise fictive" },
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
const formateur = (a: string, plus: Record<string, unknown> = {}) =>
  garder(
    "formateurs",
    db.trainer.create({
      data: { prenom: "Camille", nom: "Fictive", email: a, statut: "sous_traitant", ...plus },
    }),
  );
const stagiaire = (a: string) =>
  garder(
    "stagiaires",
    db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } }),
  );
const apporteur = (a: string, plus: Record<string, unknown> = {}) =>
  garder(
    "apporteurs",
    db.apporteurReseau.create({
      data: {
        prenom: encryptPii("Camille"),
        nom: encryptPii("Fictive"),
        email: encryptPii(a),
        emailHash: hash(a),
        ...plus,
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
/** `empreinte` à `null` : une ligne ancienne, écrite avant que la colonne existe. */
const demande = (a: string, empreinte: string | null = hash(a), chiffre = encryptPii(a)) =>
  garder(
    "demandes",
    db.submission.create({
      data: {
        type: "contact",
        companyName: "Entreprise fictive",
        contactName: "Camille Fictive",
        contactEmail: chiffre,
        contactEmailHash: empreinte,
        details: {},
      },
    }),
  );
const candidature = (
  a: string,
  plus: Record<string, unknown> = {},
  empreinte: string | null = hash(a),
) =>
  garder(
    "candidatures",
    db.jobApplication.create({
      data: {
        offerTitleSnap: "Offre fictive",
        firstName: encryptPii("Camille"),
        lastName: encryptPii("Fictive"),
        email: encryptPii(a),
        emailHash: empreinte,
        phone: encryptPii(""),
        consentVersion: "test",
        ...plus,
      },
    }),
  );
const membre = (plus: Record<string, unknown>) =>
  garder(
    "equipe",
    db.teamMember.create({
      data: {
        slug: `liens-${randomUUID()}`,
        category: "apporteur",
        firstName: "Camille",
        jobTitle: "Fonction fictive",
        ...plus,
      },
    }),
  );
async function changement(
  apporteurId: string,
  [a, b]: readonly [string, string],
  plus: Record<string, unknown> = {},
) {
  const id = randomUUID();
  await db.apporteurChangementEmail.create({
    data: {
      id,
      apporteurId,
      statut: "confirmee",
      confirmeeAt: new Date(),
      origine: "espace",
      ancienEmail: encryptPii(a, { aad: `changement-email:${id}:ancien`, cleExigee: true }),
      ancienEmailHash: hash(a),
      nouvelEmail: encryptPii(b, { aad: `changement-email:${id}:nouvel`, cleExigee: true }),
      nouvelEmailHash: hash(b),
      ancienMasque: "x",
      nouveauMasque: "x",
      ...plus,
    },
  });
}

// ── Les gestes ───────────────────────────────────────────────────────────────

const demanderLEffacement = async (a: string) => {
  crees.oppositions.push(hash(a));
  await db.emailOpposition.create({
    data: { emailHash: hash(a), effacementDemandeLe: new Date() },
  });
};
const ouvrir = (entiteType: string, entiteId: string) =>
  ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });
const REFUS = { ok: false, message: BLOCAGES.effacement };

async function refusee(entiteType: string, entiteId: string, attendu: object = REFUS) {
  expect(await ouvrir(entiteType, entiteId)).toMatchObject(attendu);
  expect(await db.emailManuel.count({ where: { entiteId } })).toBe(0);
}
const acceptee = async (entiteType: string, entiteId: string) =>
  expect(await ouvrir(entiteType, entiteId)).toMatchObject({ ok: true });

// ── Les liens : `a` et `b` sont deux adresses de la même personne ─────────────

const LIENS: Record<string, (a: string, b: string) => Promise<unknown>> = {
  "formateur, candidature d'origine": async (a, b) =>
    formateur(b, { candidatureId: await candidature(a) }),
  "formateur, candidature rattachée": async (a, b) =>
    candidature(a, { trainerId: await formateur(b) }),
  "formateur, adresse remplacée": (a, b) => formateur(b, { emailRemplace: a }),
  "formateur, annuaire des documents": async (a, b) => {
    const trainerId = await formateur(b);
    return garder(
      "annuaire",
      db.documentRecipient.create({ data: { email: a, role: "formateur", trainerId } }),
    );
  },
  "apporteur, demande d'origine": async (a, b) => apporteur(b, { submissionId: await demande(a) }),
  "apporteur, changement confirmé": async (a, b) => changement(await apporteur(b), [a, b]),
  "apporteur, page « Équipe »": async (a, b) =>
    membre({
      apporteurReseauId: await apporteur(b),
      contactEmailHash: hash(a),
      contactEmailEnc: encryptPii(a),
    }),
  "page « Équipe », invitation à une autre adresse": (a, b) =>
    membre({
      contactEmailHash: hash(b),
      contactEmailEnc: encryptPii(b),
      invites: {
        create: {
          category: "apporteur",
          questionnaireVersion: "test",
          tokenHash: randomUUID(),
          emailHash: hash(a),
          contactEmailEnc: encryptPii(a),
          expiresAt: new Date(),
          createdByAdminId: "test",
        },
      },
    }),
  "rendez-vous, demande liée": async (a, b) => rdv(b, { linkedSubmissionId: await demande(a) }),
  "rendez-vous, candidature liée": async (a, b) =>
    rdv(b, { linkedJobApplicationId: await candidature(a) }),
  "rendez-vous, entretien d'une candidature": async (a, b) =>
    candidature(a, {
      interviews: {
        create: {
          mode: "visio",
          scheduledAt: new Date(),
          conductedByName: "Test",
          calendlyEventId: await rdv(b),
        },
      },
    }),
  "contact client, adresse relevée à un rendez-vous": async (a, b) => {
    const k = await client(b);
    return garder(
      "rencontres",
      db.rencontre.create({
        data: {
          source: "saisie_manuelle",
          rattachementStatut: "valide",
          type: "visio",
          titre: "Rencontre fictive",
          clientId: k.clientId,
          participants: {
            create: { ...k, nomAffiche: "Camille Fictive", role: "client", emailHash: hash(a) },
          },
        },
      }),
    );
  },
  "sans empreinte : formateur, candidature d'origine": async (a, b) =>
    formateur(b, { candidatureId: await candidature(a, {}, null) }),
  "sans empreinte : formateur, candidature rattachée": async (a, b) =>
    candidature(a, { trainerId: await formateur(b) }, null),
  "sans empreinte : apporteur, demande d'origine": async (a, b) =>
    apporteur(b, { submissionId: await demande(a, null) }),
  "sans empreinte : apporteur, changement confirmé": async (a, b) =>
    changement(await apporteur(b), [a, b], { ancienEmailHash: null }),
  "sans empreinte : rendez-vous, demande liée": async (a, b) =>
    rdv(b, { linkedSubmissionId: await demande(a, null) }),
  "sans empreinte : rendez-vous, candidature liée": async (a, b) =>
    rdv(b, { linkedJobApplicationId: await candidature(a, {}, null) }),
  // Deux fiches, chacune passée de `a` commune à une autre adresse : seul le clair les relie.
  "apporteur et formateur partis de la même adresse": async (a, b) => {
    const commune = neuve();
    await changement(await apporteur(b), [commune, b]);
    await formateur(a, { emailRemplace: commune });
  },
  "demande liée et formateur partis de la même adresse": async (a, b) => {
    const commune = neuve();
    await rdv(b, { linkedSubmissionId: await demande(commune) });
    await formateur(a, { emailRemplace: commune });
  },
  "candidature liée et formateur partis de la même adresse": async (a, b) => {
    const commune = neuve();
    await rdv(b, { linkedJobApplicationId: await candidature(commune) });
    await formateur(a, { emailRemplace: commune });
  },
};

describe.each(Object.keys(LIENS))("%s", (nom) => {
  it.each(["première", "seconde"] as const)(
    "effacement demandé sur la %s adresse : refus depuis un contact client à l'autre",
    async (marquee) => {
      const [a, b] = [neuve(), neuve()];
      await LIENS[nom]!(a, b);
      const [ecrite, marque] = marquee === "première" ? [b, a] : [a, b];
      await demanderLEffacement(marque);
      await refusee("Client", (await client(ecrite)).clientId);
    },
  );

  it("sans demande d'effacement : accepté", async () => {
    const [a, b] = [neuve(), neuve()];
    await LIENS[nom]!(a, b);
    await acceptee("Client", (await client(b)).clientId);
    await acceptee("Client", (await client(a)).clientId);
  });
});

describe("première ouverture, aucun e-mail écrit : l'adresse de la fiche est cherchée ailleurs", () => {
  const DEPARTS = {
    Trainee: stagiaire,
    ApporteurReseau: apporteur,
    CalendlyEvent: rdv,
    Client: async (a: string) => (await client(a)).clientId,
  };
  it.each(Object.keys(DEPARTS) as Array<keyof typeof DEPARTS>)(
    "%s à l'adresse quittée par un formateur, effacement sur sa nouvelle adresse",
    async (type) => {
      const [a, b] = [neuve(), neuve()];
      await formateur(b, { emailRemplace: a });
      const id = await DEPARTS[type](a);
      await acceptee(type, await DEPARTS[type](neuve()));
      await demanderLEffacement(b);
      await refusee(type, id);
    },
  );

  it("fiche formateur, adresse lue au dernier pas", async () => {
    const [a, c, d] = [neuve(), neuve(), neuve()];
    const id = await formateur(d, { emailRemplace: a });
    // Un second formateur a quitté `c` pour `a`.
    await formateur(a, { emailRemplace: c });
    await demanderLEffacement(c);
    await refusee("Trainer", id);
  });
});

describe("ce qui ne relie pas", () => {
  it.each([
    "a_confirmer",
    "opposee",
    "annulee",
    "remplacee",
    "expiree",
    "abandonnee",
    "annulee_retour",
  ])("changement d'apporteur « %s » : pas de refus", async (statut) => {
    const [a, b] = [neuve(), neuve()];
    // La fiche porte toujours `a` ; `b` n'a jamais été confirmée, ou a été annulée.
    await changement(await apporteur(a), [a, b], { statut });
    await changement(await apporteur(neuve()), [neuve(), neuve()], { statut });
    await demanderLEffacement(b);
    await acceptee("Client", (await client(a)).clientId);
  });

  it("ancienne adresse d'un changement non confirmé : pas de refus", async () => {
    const [a, b, b2] = [neuve(), neuve(), neuve()];
    await changement(await apporteur(b), [a, b], { statut: "remplacee" });
    await changement(await apporteur(b2), [a, b2], { statut: "remplacee", ancienEmailHash: null });
    await demanderLEffacement(a);
    await acceptee("Client", (await client(b)).clientId);
    await acceptee("Client", (await client(b2)).clientId);
  });

  it("deux personnes dont la demande a été vidée ne sont pas reliées entre elles", async () => {
    const [a, b] = [neuve(), neuve()];
    const videe = "erased:commune@erased.local";
    for (const [adresse, empreinte] of [
      [a, null],
      [b, null],
      [a, "erased:commune"],
      [b, "erased:commune"],
    ] as const) {
      await rdv(adresse, { linkedSubmissionId: await demande(adresse, empreinte, videe) });
    }
    // Deux rendez-vous vidés, chacun lié à la demande d'une personne différente.
    for (const adresse of [a, b]) {
      await rdv(videe, { linkedSubmissionId: await demande(adresse) });
    }
    await demanderLEffacement(a);
    await refusee("Client", (await client(a)).clientId);
    // `b` n'hérite pas de la demande d'effacement de `a` : il est refusé pour sa seule demande vidée.
    await refusee("Client", (await client(b)).clientId, {
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
  });

  it("une candidature vidée ne relie pas deux personnes", async () => {
    const [a, b] = [neuve(), neuve()];
    for (const adresse of [a, b]) {
      await formateur(adresse, {
        candidatureId: await candidature("[erased-rgpd-art17]", {}, null),
      });
    }
    await demanderLEffacement(a);
    await refusee("Client", (await client(a)).clientId);
    await acceptee("Client", (await client(b)).clientId);
  });
});

describe("adresse liée illisible : refus, jamais un doute passé sous silence", () => {
  const DOUTE = { ok: false, message: BLOCAGES.verification };
  const illisible = (prefixe: string) =>
    `${prefixe}${"a".repeat(24)}:${"ab".repeat(8)}:${"b".repeat(32)}`;

  it("adresse quittée par un apporteur", async () => {
    const [a, b] = [neuve(), neuve()];
    await changement(await apporteur(b), [a, b], { ancienEmail: illisible("enc:v2:") });
    await refusee("Client", (await client(b)).clientId, DOUTE);
    await refusee("Client", (await client(a)).clientId, DOUTE);
  });

  it("demande liée à un rendez-vous", async () => {
    const [a, b] = [neuve(), neuve()];
    await rdv(b, { linkedSubmissionId: await demande(a, hash(a), illisible("enc:v1:")) });
    await refusee("Client", (await client(b)).clientId, DOUTE);
  });
});
