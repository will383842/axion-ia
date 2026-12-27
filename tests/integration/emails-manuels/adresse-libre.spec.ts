/**
 * F8 — « Écrire à une nouvelle adresse », sur un VRAI Postgres.
 *
 * Vrais : la base, la porte de création des fiches, l'éligibilité, le rendu, `enqueueEmail`,
 * l'adaptateur du worker. Simulés : BullMQ, Redis, débit, stockage.
 * Base jetable locale seulement ; tout ce qui est créé ici est retiré à la fin.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  process.env["EMAIL_MANUEL_ACTIF"] = "true";
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  process.env["AUTH_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true" as string | undefined,
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    jobs: new Map<string, { data: Record<string, unknown> }>(),
    /** Lectures détournées par l'intergiciel Prisma, une fois chacune. */
    panne: null as string | null,
    /** Nombre de lectures laissées passer avant la panne. */
    passer: 0,
    aveugle: null as string | null,
    /** L'administrateur vu par la vraie action « Éditer ». */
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

import { PrismaClient } from "../../../prisma/generated/client";
import {
  preparerRetraitPersonne,
  retirerPersonne,
} from "../../../src/features/dossier-client/retrait-personne";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { prisma } from "../../../src/lib/prisma";
import { neutraliserEmailsManuelsPour } from "../../../src/lib/rgpd-erase";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { updateClientAction } from "../../../src/server/actions/qualiopi/clients";
import {
  ecrireAAdresseLibre,
  type EntreeAdresseLibre,
} from "../../../src/server/email-manuel/adresse-libre";
import { modifierBrouillon, ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { informationDue, memeNomRenseigne } from "../../../src/server/email-manuel/information";
import { envoyerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";
import {
  NOM_A_COMPLETER,
  definirContactFacturation,
} from "../../../src/server/qualiopi/crm/contact-facturation";

const hote = new URL(process.env["DATABASE_URL"] ?? "postgresql://absent/absent");
if (!["localhost", "127.0.0.1"].includes(hote.hostname)) {
  throw new Error("REFUS : ce test écrit et supprime. Base jetable seulement.");
}

// Jamais `vi.spyOn` sur un délégué Prisma : il resterait cassé pour les tests suivants.
prisma.$use(async (params, suite) => {
  const lecture = `${params.model}.${params.action}`;
  if (h.panne === lecture && h.passer-- <= 0) {
    h.passer = 0;
    h.panne = null;
    throw new Error("base injoignable");
  }
  if (h.aveugle === lecture) {
    h.aveugle = null;
    return [];
  }
  return suite(params);
});

const db = new PrismaClient();
let acteur: { id: string; role: string; nom: string };
const empreintes: string[] = [];
const autres = {
  trainer: [] as string[],
  trainee: [] as string[],
  apporteur: [] as string[],
  rdv: [] as string[],
  demande: [] as string[],
  candidature: [] as string[],
  clients: [] as string[],
};

const hash = (a: string) => hashEmailForLookup(a)!;
const adresse = (domaine = "exemple-fictif.fr") => {
  const a = `f8-${randomUUID()}@${domaine}`;
  empreintes.push(hash(a));
  return a;
};

const entree = (a: string, extra: Partial<EntreeAdresseLibre> = {}): EntreeAdresseLibre => ({
  acteur,
  adresse: a,
  raisonSociale: `Entreprise F8 ${randomUUID()}`,
  prenom: "Camille",
  nomFamille: "Fictive",
  provenance: "site_entreprise",
  precision: "page Contact",
  demandeExplicite: false,
  motif: "",
  cleIdempotence: randomUUID(),
  ...extra,
});

const fiches = (a: string) =>
  db.client.findMany({
    where: { contacts: { some: { adresses: { some: { emailHash: hash(a) } } } } },
    select: { id: true, source: true, statut: true },
  });
const lignes = (a: string) => db.emailManuel.findMany({ where: { destinataireHash: hash(a) } });

async function creer(a: string, extra: Partial<EntreeAdresseLibre> = {}) {
  const r = await ecrireAAdresseLibre(entree(a, extra));
  if (!r.ok || r.statut !== "cree") throw new Error(JSON.stringify(r));
  // Mémorisée ici : sans adresse (retrait, effacement), le ménage ne la retrouverait plus.
  autres.clients.push(r.clientId);
  const l = (await lignes(a))[0]!;
  const contact = await db.clientContact.findFirstOrThrow({
    where: { clientId: r.clientId },
    include: { adresses: true },
  });
  return { clientId: r.clientId, id: l.id, adresseId: contact.adresses[0]!.id, ligne: l };
}

async function apercu(b: { id: string; adresseId: string }) {
  const m = await modifierBrouillon({
    acteur,
    emailManuelId: b.id,
    adresseId: b.adresseId,
    objet: "Une proposition d'échange",
    corpsSource: "Bonjour Camille,\n\nPouvons-nous échanger ?",
  });
  if (!m.ok) throw new Error(m.message);
  const g = await gelerBrouillon({ acteur, emailManuelId: b.id });
  if (!g.ok) throw new Error(g.message);
  return g;
}

beforeAll(async () => {
  const u = await db.adminUser.create({
    data: {
      name: "Test F8",
      email: `f8-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  acteur = { id: u.id, role: "admin", nom: "Test F8" };
  h.admin = u.id;
});

afterAll(async () => {
  const nees = await db.clientContact.findMany({
    where: { adresses: { some: { emailHash: { in: empreintes } } } },
    select: { clientId: true },
  });
  // Une fiche dont l'adresse a été retirée ou effacée ne se retrouve que par son nom d'essai.
  const parNom = await db.client.findMany({
    where: { raisonSociale: { startsWith: "Entreprise F8 " } },
    select: { id: true },
  });
  const clientId = {
    in: [...nees.map((c) => c.clientId), ...parNom.map((c) => c.id), ...autres.clients],
  };
  const messages = { OR: [{ clientId }, { destinataireHash: { in: empreintes } }] };
  // Journal des fusions en ajout seul (déclencheur) : levé pour les seules lignes créées ici.
  const fusions = (
    await db.clientFusion.findMany({ where: { absorbantId: clientId }, select: { id: true } })
  ).map((f) => f.id);
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
    await tx.clientFusionElement.deleteMany({ where: { fusionId: { in: fusions } } });
    await tx.clientFusion.deleteMany({ where: { id: { in: fusions } } });
  });
  await db.emailManuel.deleteMany({ where: messages });
  await db.clientContact.deleteMany({ where: { clientId } });
  await db.client.deleteMany({ where: { id: clientId } });
  await db.trainer.deleteMany({ where: { id: { in: autres.trainer } } });
  await db.trainee.deleteMany({ where: { id: { in: autres.trainee } } });
  await db.apporteurReseau.deleteMany({ where: { id: { in: autres.apporteur } } });
  await db.calendlyEvent.deleteMany({ where: { id: { in: autres.rdv } } });
  await db.submission.deleteMany({ where: { id: { in: autres.demande } } });
  await db.jobApplication.deleteMany({ where: { id: { in: autres.candidature } } });
  await db.emailOpposition.deleteMany({ where: { emailHash: { in: empreintes } } });
  await db.emailLog.deleteMany({ where: { recipient: { startsWith: "f8-" } } });
  await db.$disconnect();
  await prisma.$disconnect();
});

describe("1. refus AVANT toute création", () => {
  const cas = {
    opposée: async (a: string) => {
      await db.emailOpposition.create({ data: { emailHash: hash(a) } });
      return BLOCAGES.oppose;
    },
    "mise à l'écart": async (a: string) => {
      await db.emailOpposition.create({
        data: { emailHash: hash(a), effacementDemandeLe: new Date() },
      });
      return BLOCAGES.effacement;
    },
    "en rebond": async (a: string) => {
      await db.emailLog.create({
        data: {
          recipient: a,
          template: "contact-confirmed",
          status: "bounced",
          bounceType: "hard",
          bouncedAt: new Date(),
        },
      });
      return BLOCAGES.rebond;
    },
  };
  it.each(Object.keys(cas))("personne %s : aucune fiche, aucun brouillon", async (nom) => {
    const a = adresse();
    const message = await cas[nom as keyof typeof cas](a);
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({ ok: false, message });
    expect(await fiches(a)).toEqual([]);
    expect(await lignes(a)).toEqual([]);
  });

  it("lecture en panne : refus, rien n'est créé", async () => {
    const a = adresse();
    h.panne = "EmailOpposition.findMany";
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: false,
      message: BLOCAGES.verification,
    });
    expect(h.panne).toBeNull();
    expect(await fiches(a)).toEqual([]);
  });

  it("sans le droit, ou interrupteur éteint : refus", async () => {
    const a = adresse();
    const r = await ecrireAAdresseLibre(entree(a, { acteur: { ...acteur, role: "lecture" } }));
    expect(r.ok).toBe(false);
    h.env.EMAIL_MANUEL_ACTIF = undefined;
    expect((await ecrireAAdresseLibre(entree(a))).ok).toBe(false);
    h.env.EMAIL_MANUEL_ACTIF = "true";
    expect(await fiches(a)).toEqual([]);
  });
});

describe("2. adresse déjà connue : proposition, aucune création", () => {
  const sources: Record<string, (a: string) => Promise<string>> = {
    "contact client": async (a) => {
      const c = await db.client.create({
        data: {
          numero: `T-${randomUUID().slice(0, 30)}`,
          raisonSociale: "Entreprise connue",
          contacts: {
            create: {
              nom: "Camille Connue",
              origine: "saisie",
              adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
            },
          },
        },
      });
      autres.clients.push(c.id);
      return `qualiopi/clients/${c.id}`;
    },
    "fiche client": async (a) => {
      const c = await db.client.create({
        data: {
          numero: `T-${randomUUID().slice(0, 30)}`,
          raisonSociale: "Entreprise connue",
          contactEmail: a,
        },
      });
      autres.clients.push(c.id);
      return `qualiopi/clients/${c.id}`;
    },
    apporteur: async (a) => {
      const x = await db.apporteurReseau.create({
        data: {
          prenom: "Camille",
          nom: "Fictive",
          email: encryptPii(a),
          emailHash: hash(a),
        },
      });
      autres.apporteur.push(x.id);
      return `apporteurs/${x.id}`;
    },
    formateur: async (a) => {
      const x = await db.trainer.create({
        data: {
          prenom: "Camille",
          nom: "Fictive",
          email: a,
          emailHash: hash(a),
          statut: "sous_traitant",
        },
      });
      autres.trainer.push(x.id);
      return `qualiopi/formateurs/${x.id}`;
    },
    stagiaire: async (a) => {
      const x = await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } });
      autres.trainee.push(x.id);
      return `qualiopi/stagiaires/${x.id}`;
    },
    "rendez-vous": async (a) => {
      const x = await db.calendlyEvent.create({
        data: {
          eventTypeName: "Échange fictif",
          eventTypeSlug: "echange-fictif",
          rawPayload: {},
          inviteeEmail: a,
        },
      });
      autres.rdv.push(x.id);
      return `contacts/appels/${x.id}`;
    },
    demande: async (a) => {
      const x = await db.submission.create({
        data: {
          companyName: "Entreprise fictive",
          contactName: "Camille Fictive",
          contactEmail: encryptPii(a),
          contactEmailHash: hash(a),
          type: "contact",
          details: {},
        },
      });
      autres.demande.push(x.id);
      return `contacts/messages/${x.id}`;
    },
    candidature: async (a) => {
      const x = await db.jobApplication.create({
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
      });
      autres.candidature.push(x.id);
      return `contacts/candidatures/${x.id}`;
    },
  };

  it.each(Object.keys(sources))("%s", async (source) => {
    const a = adresse();
    const chemin = await sources[source]!(a);
    const avant = await db.client.count();
    const r = await ecrireAAdresseLibre(entree(a.toUpperCase()));
    expect(r).toMatchObject({ ok: true, statut: "connue" });
    expect(r.ok && r.statut === "connue" && r.propositions.map((p) => p.chemin)).toContain(chemin);
    expect(await db.client.count()).toBe(avant);
    expect(await lignes(a)).toEqual([]);
  });
});

describe("3. inconnue professionnelle : une fiche, un contact, un brouillon informé", () => {
  it("fiche prospect, origine gardée, bloc à chaque aperçu, envoi et départ", async () => {
    const a = adresse();
    const b = await creer(a);
    expect(await fiches(a)).toEqual([
      { id: b.clientId, source: "email-manuel", statut: "prospect" },
    ]);
    expect(await db.clientContact.count({ where: { clientId: b.clientId } })).toBe(1);
    expect(await lignes(a)).toHaveLength(1);
    expect(b.ligne).toMatchObject({
      premierContact: true,
      origineAdresse: "le site de votre entreprise (page Contact)",
    });
    for (let i = 0; i < 2; i += 1) {
      const g = await apercu(b);
      expect(g.html).toContain("Pourquoi vous recevez ce message");
      expect(g.html).toContain("le site de votre entreprise (page Contact)");
    }
    const g = await apercu(b);
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });
    const job = h.jobs.get(`email-manuel-${b.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(job.payload);
    const l = (await ad.lire(b.id))!;
    expect(l.bodyHtml).toContain("le site de votre entreprise (page Contact)");
    expect(await ad.avantEnvoi(l, a)).toMatchObject({ arret: false });
    // Le même job, avec un rendu sans le bloc : retenu.
    expect(await ad.avantEnvoi({ ...l, corpsHtml: "<p>sans bloc</p>" }, a)).toEqual({
      arret: true,
    });
  });

  it("tant que rien n'est parti, un autre brouillon porte aussi le bloc", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b); // le premier brouillon n'est plus vierge
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Client",
      entiteId: b.clientId,
      cleIdempotence: randomUUID(),
    });
    if (!o.ok) throw new Error(o.message);
    expect(o.brouillon.id).not.toBe(b.id);
    const second = { id: o.brouillon.id, adresseId: b.adresseId };
    expect((await apercu(second)).html).toContain("le site de votre entreprise (page Contact)");
    // Une fois un message informé parti, le suivant ne répète plus le bloc.
    await db.emailManuel.update({
      where: { id: second.id },
      data: { statut: "envoye", envoyeLe: new Date() },
    });
    const o2 = await ouvrirBrouillon({
      acteur,
      entiteType: "Client",
      entiteId: b.clientId,
      cleIdempotence: randomUUID(),
    });
    if (!o2.ok) throw new Error(o2.message);
    const suivant = await apercu({ id: o2.brouillon.id, adresseId: b.adresseId });
    expect(suivant.html).not.toContain("Pourquoi vous recevez ce message");
  });

  it("le premier brouillon ne change pas de destinataire", async () => {
    const a = adresse();
    const b = await creer(a);
    const autre = adresse();
    const contact = await db.clientContact.create({
      data: {
        clientId: b.clientId,
        nom: "Autre Personne",
        origine: "saisie",
        adresses: { create: { email: autre, emailHash: hash(autre), nature: "pro" } },
      },
      include: { adresses: true },
    });
    const r = await modifierBrouillon({
      acteur,
      emailManuelId: b.id,
      adresseId: contact.adresses[0]!.id,
      objet: "Objet",
      corpsSource: "Bonjour,\n\nTexte.",
    });
    expect(r).toMatchObject({ ok: false, refus: "invalide" });
  });

  it("fiche née sans brouillon : rien ne part sans origine ; la même saisie la reprend", async () => {
    const a = adresse();
    const b = await creer(a);
    await db.emailManuel.deleteMany({ where: { id: b.id } });
    const ouvrir = () =>
      ouvrirBrouillon({
        acteur,
        entiteType: "Client",
        entiteId: b.clientId,
        cleIdempotence: randomUUID(),
      });
    expect(await ouvrir()).toMatchObject({ ok: false, message: BLOCAGES.origineInconnue });
    const avant = await db.client.count();
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: true,
      statut: "cree",
      clientId: b.clientId,
    });
    expect(await db.client.count()).toBe(avant);
    expect((await lignes(a))[0]).toMatchObject({ premierContact: true });
  });
});

describe("4. adresse personnelle", () => {
  const perso = () => adresse("gmail.com");
  it("sans case ni motif, ou motif qui nomme la personne : refus, rien n'est créé", async () => {
    const a = perso();
    for (const extra of [
      {},
      { demandeExplicite: true, motif: "court" },
      { demandeExplicite: false, motif: "elle a demandé un devis au salon" },
      { demandeExplicite: true, motif: "Camille a demandé un devis au salon" },
      { demandeExplicite: true, motif: `demande reçue de ${a}` },
    ]) {
      expect((await ecrireAAdresseLibre(entree(a, extra))).ok).toBe(false);
    }
    expect(await fiches(a)).toEqual([]);
  });

  it("avec la case et un motif : journal avec le geste et l'identifiant, sans adresse ni nom", async () => {
    const a = perso();
    const b = await creer(a, {
      demandeExplicite: true,
      motif: "demande de devis reçue au salon",
    });
    const journal = await db.activityLog.findMany({
      where: { targetId: b.clientId, action: "email-manuel.adresse_personnelle" },
    });
    expect(journal).toHaveLength(1);
    expect(journal[0]!.adminUserId).toBe(acteur.id);
    const ecrit = JSON.stringify(journal[0]!.changes);
    expect(ecrit).toContain("demande de devis");
    expect(ecrit).not.toContain("@");
    expect(ecrit).not.toContain("Camille");
  });
});

describe("5 et 6. deux clics, et le refus de la porte", () => {
  it("deux clics en même temps : une seule fiche, l'autre reçoit le motif et le lien", async () => {
    for (let essai = 0; essai < 3; essai += 1) {
      const a = adresse();
      const resultats = await Promise.all([
        ecrireAAdresseLibre(entree(a)),
        ecrireAAdresseLibre(entree(a)),
      ]);
      const f = await fiches(a);
      expect(f).toHaveLength(1);
      expect(await lignes(a)).toHaveLength(1);
      const perdu = resultats.find((r) => !r.ok || r.statut !== "cree")!;
      // Selon l'ordre : la porte répond « motif requis », ou la recherche trouve la fiche.
      expect(JSON.stringify(perdu)).toContain(f[0]!.id);
    }
  });

  it("« motif requis » de la porte : son message et la fiche arrivent à l'écran", async () => {
    const a = adresse();
    const c = await db.client.create({
      data: {
        numero: `T-${randomUUID().slice(0, 30)}`,
        raisonSociale: "Entreprise arrivée entre-temps",
        contactEmail: a,
      },
    });
    autres.clients.push(c.id);
    // La recherche de l'écran ne la voit pas (créée après) ; la porte, elle, la voit.
    h.aveugle = "Client.findMany";
    const r = await ecrireAAdresseLibre(entree(a));
    expect(h.aveugle).toBeNull();
    expect(r).toMatchObject({ ok: false, propositions: [{ chemin: `qualiopi/clients/${c.id}` }] });
    expect(!r.ok && r.message).toContain("déjà connue");
    expect(await db.client.count({ where: { contactEmail: a } })).toBe(1);
  });
});

describe("8. effacement", () => {
  it("vide l'origine et garde la ligne ; plus rien à cette personne, une autre de la fiche passe par la saisie", async () => {
    const a = adresse();
    const b = await creer(a, { precision: "transmise par Camille Fictive" });
    expect(b.ligne.origineAdresse).toContain("Camille Fictive");
    await neutraliserEmailsManuelsPour(a);
    const apres = await lignes(a);
    expect(apres).toHaveLength(1);
    expect(apres[0]).toMatchObject({ id: b.id, origineAdresse: null, premierContact: true });
    expect(JSON.stringify(apres[0])).not.toContain("Camille");

    const ouvrir = () =>
      ouvrirBrouillon({
        acteur,
        entiteType: "Client",
        entiteId: b.clientId,
        cleIdempotence: randomUUID(),
      });
    // Jamais informée, et l'origine a été effacée.
    expect(await ouvrir()).toMatchObject({ ok: false, message: BLOCAGES.personneEffacee });

    const autre = await ajouterContact(b.clientId);
    expect(await ouvrirSur("ClientContact", autre.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
    await reprendre(autre, b.clientId);
    expect(await lignes(autre.a)).toHaveLength(1);
  });
});

describe("7. sans origine : refus", () => {
  it.each(["", "  ", "ab", "vu sur exemple-fictif.fr"])("précision « %s »", async (precision) => {
    const a = adresse();
    expect((await ecrireAAdresseLibre(entree(a, { precision }))).ok).toBe(false);
    expect(await fiches(a)).toEqual([]);
  });
});

const BLOC = "Pourquoi vous recevez ce message";

/** Un contact de plus sur la fiche, ajouté à la main. */
async function ajouterContact(
  clientId: string,
  extra: { origine?: "saisie" | "mention"; estContactFacturation?: boolean } = {},
) {
  const a = adresse();
  const c = await db.clientContact.create({
    data: {
      clientId,
      nom: "Autre Personne",
      origine: "saisie",
      ...extra,
      adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
    },
    include: { adresses: true },
  });
  return { a, id: c.id, adresseId: c.adresses[0]!.id };
}

const ouvrirSur = (entiteType: string, entiteId: string) =>
  ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });

/** La fiche naît, le brouillon échoue : ce que laisse une panne entre les deux. */
async function neeSansBrouillon(a: string) {
  h.panne = "EmailManuel.create";
  const r = await ecrireAAdresseLibre(entree(a));
  expect(h.panne).toBeNull();
  expect(r.ok).toBe(false);
  const [f] = await fiches(a);
  autres.clients.push(f!.id);
  const contact = await db.clientContact.findFirstOrThrow({
    where: { clientId: f!.id },
    include: { adresses: true },
  });
  return { clientId: f!.id, contactId: contact.id, adresseId: contact.adresses[0]!.id };
}

const TIERS_NOM = "Dominique Tierce";
const TIERS = `transmise par ${TIERS_NOM}`;

/** La saisie reprend la fiche pour CE contact, avec sa propre origine ; puis l'aperçu. */
async function reprendre(c: { a: string; adresseId: string }, clientId: string) {
  expect(
    await ecrireAAdresseLibre(
      entree(c.a, { provenance: "rencontre", precision: "donnée au salon" }),
    ),
  ).toEqual({ ok: true, statut: "cree", clientId });
  const l = (await lignes(c.a)).find((x) => x.origineAdresse !== null)!;
  return { id: l.id, ...(await apercu({ id: l.id, adresseId: c.adresseId })) };
}

const due = (a: string, contactId: string | null, clientId: string) =>
  informationDue({
    empreinte: hash(a),
    empreintesDeLaPersonne: [hash(a)],
    contactId,
    clientId,
    origineInformation: null,
  });

describe("9. rebond et adresse corrigée", () => {
  const partir = (id: string, extra: { rebondiLe?: Date } = {}) =>
    db.emailManuel.update({
      where: { id },
      data: { statut: "envoye", envoyeLe: new Date(), ...extra },
    });

  it("un message rebondi n'informe pas, et l'adresse corrigée reçoit le bloc", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partir(b.id, { rebondiLe: new Date() });
    const contactId = b.ligne.contactId!;
    expect(await due(a, contactId, b.clientId)).toMatchObject({ due: true });

    const corrigee = adresse();
    await db.clientContactAdresse.update({
      where: { id: b.adresseId },
      data: { email: corrigee, emailHash: hash(corrigee) },
    });
    const o = await ouvrirSur("Client", b.clientId);
    if (!o.ok) throw new Error(o.message);
    expect((await apercu({ id: o.brouillon.id, adresseId: b.adresseId })).html).toContain(BLOC);
  });

  it("parti sans rebond vers une AUTRE adresse : le bloc est répété", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partir(b.id);
    expect(await due(a, b.ligne.contactId, b.clientId)).toEqual({ due: false });
    expect(await due(adresse(), b.ligne.contactId, b.clientId)).toMatchObject({ due: true });
  });
});

describe("10. la trace est celle de la personne, pas de la fiche", () => {
  it("a. la ligne d'un contact « mention » ne lève rien pour la personne d'origine", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    const b = await ajouterContact(f.clientId, { origine: "mention" });
    const o = await ouvrirSur("ClientContact", b.id);
    if (!o.ok) throw new Error(o.message);
    await apercu({ id: o.brouillon.id, adresseId: b.adresseId });

    expect(await ouvrirSur("ClientContact", f.contactId)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
    expect(await due(a, null, f.clientId)).toEqual({ due: true, origine: null });
  });

  it("un contact ajouté ensuite à la main : refus, puis reprise par la saisie", async () => {
    const f = await neeSansBrouillon(adresse());
    const b = await ajouterContact(f.clientId);
    expect(await ouvrirSur("ClientContact", b.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
    expect((await reprendre(b, f.clientId)).html).toContain(BLOC);
  });

  it("b. la reprise vise le contact de l'adresse saisie, pas le premier de la fiche", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    await db.clientContact.update({
      where: { id: f.contactId },
      data: { estContactFacturation: false },
    });
    const b = await ajouterContact(f.clientId, { estContactFacturation: true });
    expect(await ecrireAAdresseLibre(entree(a))).toMatchObject({ ok: true, statut: "cree" });
    expect((await lignes(a))[0]).toMatchObject({ contactId: f.contactId, premierContact: true });
    expect(await lignes(b.a)).toEqual([]);
  });

  it("c. fiche absorbée par une fusion : l'information reste due", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    const autre = await db.client.create({
      data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise absorbante" },
    });
    await db.clientFusion.create({
      data: {
        absorbeId: f.clientId,
        absorbantId: autre.id,
        parAdminId: acteur.id,
        motif: "doublon fictif de test",
        elements: { create: { type: "contact", elementId: f.contactId } },
      },
    });
    await db.clientContact.update({
      where: { id: f.contactId },
      data: { clientId: autre.id, estContactFacturation: false },
    });
    autres.clients.push(autre.id, f.clientId);
    expect(await due(a, f.contactId, autre.id)).toEqual({ due: true, origine: null });
    expect(await ouvrirSur("Client", autre.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
  });
});

describe("11. adresse personnelle : la reprise repasse la case, le motif et le journal", () => {
  it("panne du journal, puis sans motif (refus), puis avec (une ligne)", async () => {
    const a = adresse("gmail.com");
    const bon = { demandeExplicite: true, motif: "demande de devis reçue au salon" };
    h.panne = "ActivityLog.create";
    expect((await ecrireAAdresseLibre(entree(a, bon))).ok).toBe(false);
    expect(h.panne).toBeNull();
    const [f] = await fiches(a);

    expect((await ecrireAAdresseLibre(entree(a))).ok).toBe(false);
    expect(await lignes(a)).toEqual([]);
    expect(await ecrireAAdresseLibre(entree(a, bon))).toMatchObject({ ok: true, statut: "cree" });
    expect(
      await db.activityLog.count({
        where: { targetId: f!.id, action: "email-manuel.adresse_personnelle" },
      }),
    ).toBe(1);
  });
});

describe("12. mineurs", () => {
  it("un second brouillon déjà vu se revoit une fois le premier parti", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    const o = await ouvrirSur("Client", b.clientId);
    if (!o.ok) throw new Error(o.message);
    const second = { id: o.brouillon.id, adresseId: b.adresseId };
    await apercu(second);
    await db.emailManuel.update({
      where: { id: b.id },
      data: { statut: "envoye", envoyeLe: new Date() },
    });
    expect((await apercu(second)).html).not.toContain(BLOC);
  });

  it("un brouillon plus récent au corps vide ne masque pas l'origine connue", async () => {
    const a = adresse();
    const b = await creer(a);
    const o = await ouvrirSur("Client", b.clientId);
    if (!o.ok) throw new Error(o.message);
    await apercu({ id: b.id, adresseId: b.adresseId });
    const second = await ouvrirSur("Client", b.clientId);
    if (!second.ok) throw new Error(second.message);
    await db.emailManuel.update({
      where: { id: second.brouillon.id },
      data: { premierContact: true, corpsSource: "" },
    });
    expect(await due(a, b.ligne.contactId, b.clientId)).toEqual({
      due: true,
      origine: b.ligne.origineAdresse,
    });
  });

  it.each(["raisonSociale", "prenom", "nomFamille", "precision", "motif"] as const)(
    "caractère nul dans %s : refus avant toute création",
    async (champ) => {
      const a = adresse();
      const r = await ecrireAAdresseLibre(entree(a, { [champ]: "salon\u0000 fictif" }));
      expect(r).toMatchObject({ ok: false });
      expect(!r.ok && r.message).toContain("caractère invisible");
      expect(await fiches(a)).toEqual([]);
    },
  );

  it("adresse d'un stagiaire effacé, sans autre trace : refus, rien n'est créé", async () => {
    const a = adresse();
    const x = await db.trainee.create({
      data: { prenom: "Camille", nom: "Fictive", email: a, deletedAt: new Date() },
    });
    autres.trainee.push(x.id);
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({ ok: false, message: BLOCAGES.effacee });
    expect(await fiches(a)).toEqual([]);
  });

  it("vérification en panne APRÈS le rendu : l'aperçu n'est pas figé", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await db.emailManuel.update({ where: { id: b.id }, data: { corpsHtml: null } });
    h.passer = 1;
    h.panne = "EmailOpposition.findMany";
    const g = await gelerBrouillon({ acteur, emailManuelId: b.id });
    expect(h.panne).toBeNull();
    expect(g).toMatchObject({ ok: false, refus: "bloque" });
    expect((await lignes(a))[0]!.corpsHtml).toBeNull();
  });
});

const partie = (id: string, extra: { rebondiLe?: Date } = {}) =>
  db.emailManuel.update({
    where: { id },
    data: { statut: "envoye", envoyeLe: new Date(), ...extra },
  });

/** « Éditer » : nom ET adresse corrigés, par la vraie fonction. */
async function corrigerNomEtAdresse(clientId: string) {
  const a = adresse();
  const r = await prisma.$transaction((tx) =>
    definirContactFacturation(tx, {
      clientId,
      nom: "Camile Corrigée",
      email: a,
      nomCorrige: true,
    }),
  );
  const contact = await db.clientContact.findUniqueOrThrow({
    where: { id: r.contactId! },
    include: { adresses: true },
  });
  return { a, id: contact.id, adresseId: contact.adresses[0]!.id };
}

async function fusion(absorbeId: string, contactIds: string[]) {
  const absorbant = await db.client.create({
    data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise absorbante" },
  });
  autres.clients.push(absorbant.id, absorbeId);
  await db.clientFusion.create({
    data: {
      absorbeId,
      absorbantId: absorbant.id,
      parAdminId: acteur.id,
      motif: "doublon fictif de test",
      elements: { create: contactIds.map((elementId) => ({ type: "contact", elementId })) },
    },
  });
  await db.clientContact.updateMany({
    where: { id: { in: contactIds } },
    data: { clientId: absorbant.id, estContactFacturation: false },
  });
  return absorbant.id;
}

describe("13. rebond, puis nom ET adresse corrigés", () => {
  it("le nouveau contact : refus, puis reprise avec le bloc à l'aperçu, l'envoi et au worker", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partie(b.id, { rebondiLe: new Date() });
    const n = await corrigerNomEtAdresse(b.clientId);
    expect(n.id).not.toBe(b.ligne.contactId);
    expect(await due(n.a, n.id, b.clientId)).toEqual({ due: true, origine: null });
    expect(await ouvrirSur("ClientContact", n.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
    const g = await reprendre(n, b.clientId);
    expect(g.html).toContain(BLOC);
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: g.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });
    const job = h.jobs.get(`email-manuel-${g.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(job.payload);
    const l = (await ad.lire(g.id))!;
    expect(await ad.avantEnvoi(l, n.a)).toMatchObject({ arret: false });
    expect(await ad.avantEnvoi({ ...l, corpsHtml: "<p>sans bloc</p>" }, n.a)).toEqual({
      arret: true,
    });
    // Une fois le bloc reçu sans rebond, il n'est pas répété à cette personne.
    await partie(g.id);
    expect(await due(n.a, n.id, b.clientId)).toEqual({ due: false });
  });

  it("personne d'origine informée : un contact ajouté ne reçoit rien de nouveau", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partie(b.id);
    const c = await ajouterContact(b.clientId);
    expect(await due(c.a, c.id, b.clientId)).toEqual({ due: false });
    expect(await due(a, b.ligne.contactId, b.clientId)).toEqual({ due: false });
  });

  it("fiche ordinaire : rien de nouveau", async () => {
    const f = await db.client.create({
      data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise ordinaire" },
    });
    autres.clients.push(f.id);
    const c = await ajouterContact(f.id);
    expect(await due(c.a, c.id, f.id)).toEqual({ due: false });
  });

  it("après une fusion : le contact corrigé ensuite reçoit le bloc, pas l'ancien", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partie(b.id, { rebondiLe: new Date() });
    const g = await db.client.create({
      data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise ordinaire" },
    });
    const ancien = await ajouterContact(g.id);
    autres.clients.push(g.id, b.clientId);
    await db.clientFusion.create({
      data: {
        absorbeId: b.clientId,
        absorbantId: g.id,
        parAdminId: acteur.id,
        motif: "doublon fictif de test",
        elements: { create: { type: "contact", elementId: b.ligne.contactId! } },
      },
    });
    await db.clientContact.update({
      where: { id: b.ligne.contactId! },
      data: { clientId: g.id, estContactFacturation: false },
    });
    expect(await due(ancien.a, ancien.id, g.id)).toEqual({ due: false });
    const neuf = await ajouterContact(g.id);
    expect(await due(neuf.a, neuf.id, g.id)).toMatchObject({ due: true });
  });
});

describe("14. la provenance « email-manuel » ne se change pas", () => {
  const source = async (id: string) =>
    (await db.client.findUniqueOrThrow({ where: { id }, select: { source: true } })).source;

  it("changement refusé par la vraie action, les autres champs s'enregistrent", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    for (const autre of ["salon", ""]) {
      const r = await updateClientAction({ id: f.clientId, source: autre });
      expect("error" in r && r.error).toContain("provenance");
    }
    expect(await source(f.clientId)).toBe("email-manuel");
    expect(await due(a, f.contactId, f.clientId)).toEqual({ due: true, origine: null });
    const r = await updateClientAction({
      id: f.clientId,
      source: "email-manuel",
      secteur: "Services",
    });
    expect(r).toMatchObject({ data: { id: f.clientId } });
    expect(
      await db.client.findUniqueOrThrow({ where: { id: f.clientId }, select: { secteur: true } }),
    ).toEqual({ secteur: "Services" });
  });

  it("une autre fiche change de provenance comme avant", async () => {
    const f = await db.client.create({
      data: {
        numero: `T-${randomUUID().slice(0, 30)}`,
        raisonSociale: "Entreprise ordinaire",
        source: "bouche à oreille",
      },
    });
    autres.clients.push(f.id);
    expect(await updateClientAction({ id: f.id, source: "salon" })).toMatchObject({
      data: { id: f.id },
    });
    expect(await source(f.id)).toBe("salon");
  });
});

describe("15. effacée avant d'être informée : pas recréée", () => {
  it("adresse vidée puis effacement : la même saisie est refusée", async () => {
    const a = adresse();
    const b = await creer(a);
    await prisma.$transaction((tx) =>
      definirContactFacturation(tx, { clientId: b.clientId, email: null }),
    );
    await neutraliserEmailsManuelsPour(a);
    const avant = await db.client.count();
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
    expect(await db.client.count()).toBe(avant);
  });
});

describe("16. fiche absorbée : ignorée par la recherche d'adresse", () => {
  it("la reprise se fait sur la fiche restante", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    const restante = await fusion(f.clientId, [f.contactId]);
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: true,
      statut: "cree",
      clientId: restante,
    });
    expect((await lignes(a))[0]).toMatchObject({
      clientId: restante,
      contactId: f.contactId,
      premierContact: true,
    });
  });
});

describe("17. personne d'origine retirée de la fiche", () => {
  async function retirer(contactId: string, clientId: string) {
    const arg = { contactId, clientId, acteurId: acteur.id };
    // Le contact de facturation ne se retire pas : on en désigne d'abord un autre.
    await db.clientContact.update({
      where: { id: contactId },
      data: { estContactFacturation: false },
    });
    await db.client.update({
      where: { id: clientId },
      data: { contactEmail: null, contactNom: null },
    });
    const p = await preparerRetraitPersonne({ ...arg, confirmation: "EFFACER" });
    if (!p.ok) throw new Error(p.motif);
    const r = await retirerPersonne({ ...arg, jeton: p.jeton, code: contactId.slice(0, 8) });
    if (!r.ok) throw new Error(r.motif);
  }
  const rajouter = async (clientId: string, a: string) =>
    db.clientContact.create({
      data: {
        clientId,
        nom: "Camille Fictive",
        origine: "saisie",
        adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
      },
    });

  it("sans origine enregistrée : refus, même rajoutée à la main", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    await ajouterContact(f.clientId);
    await retirer(f.contactId, f.clientId);
    const c = await rajouter(f.clientId, a);
    expect(await due(a, c.id, f.clientId)).toEqual({ due: true, origine: null });
    expect(await ouvrirSur("ClientContact", c.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
  });

  it("le contact restant est informé : la personne retirée puis rajoutée reste refusée", async () => {
    const a = adresse();
    const b = await creer(a, { precision: TIERS });
    const autre = await ajouterContact(b.clientId);
    await partie((await reprendre(autre, b.clientId)).id);
    await db.emailManuel.update({
      where: { id: b.id },
      data: { contactId: null, destinataireHash: hash(adresse()) },
    });
    await retirer(b.ligne.contactId!, b.clientId);
    const c = await rajouter(b.clientId, a);
    expect(await due(a, c.id, b.clientId)).toEqual({ due: true, origine: null });
    expect(await ouvrirSur("ClientContact", c.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
  });

  it("avec l'origine d'une autre sur la fiche : refus, puis reprise sans le nom du tiers", async () => {
    const a = adresse();
    const b = await creer(a, { precision: TIERS });
    await db.emailManuel.update({
      where: { id: b.id },
      data: { contactId: null, destinataireHash: hash(adresse()) },
    });
    await ajouterContact(b.clientId);
    await retirer(b.ligne.contactId!, b.clientId);
    const c = await rajouter(b.clientId, a);
    expect(await due(a, c.id, b.clientId)).toEqual({ due: true, origine: null });
    const refus = await ouvrirSur("ClientContact", c.id);
    expect(refus).toMatchObject({ ok: false, message: BLOCAGES.origineInconnue });
    expect(JSON.stringify(refus)).not.toContain(TIERS_NOM);
    const [adresseDeC] = await db.clientContactAdresse.findMany({ where: { contactId: c.id } });
    const g = await reprendre({ a, adresseId: adresseDeC!.id }, b.clientId);
    expect(g.html).toContain("donnée au salon");
    expect(JSON.stringify([g, await lignes(a)])).not.toContain(TIERS_NOM);
  });
});

describe("18. jamais l'origine d'une personne à une autre", () => {
  it("fiche sans origine, nom et adresse corrigés : refus", async () => {
    const f = await neeSansBrouillon(adresse());
    const n = await corrigerNomEtAdresse(f.clientId);
    expect(n.id).not.toBe(f.contactId);
    expect(await ouvrirSur("ClientContact", n.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.origineInconnue,
    });
    expect(await lignes(n.a)).toEqual([]);
  });

  it("contact B après A non informée : refus, et le tiers de A n'apparaît nulle part", async () => {
    const a = adresse();
    const f = await creer(a, { precision: TIERS });
    const b = await ajouterContact(f.clientId);
    const refus = await ouvrirSur("ClientContact", b.id);
    expect(refus).toMatchObject({ ok: false, message: BLOCAGES.origineInconnue });
    expect(JSON.stringify(refus)).not.toContain(TIERS_NOM);
    expect(await lignes(b.a)).toEqual([]);

    const g = await reprendre(b, f.clientId);
    expect(g.html).toContain(BLOC);
    expect(g.html).toContain("donnée au salon");
    expect(JSON.stringify([g, await lignes(b.a)])).not.toContain(TIERS_NOM);
    // La personne d'origine reçoit toujours son propre bloc.
    expect((await apercu(f)).html).toContain(TIERS_NOM);
  });

  it("contact « mention » déjà informé sans rebond : pas de second bloc", async () => {
    const f = await neeSansBrouillon(adresse());
    const m = await ajouterContact(f.clientId, { origine: "mention" });
    const premier = await ouvrirSur("ClientContact", m.id);
    if (!premier.ok) throw new Error(premier.message);
    const b = { id: premier.brouillon.id, adresseId: m.adresseId };
    expect((await apercu(b)).html).toContain(BLOC);
    await partie(b.id);
    const suivant = await ouvrirSur("ClientContact", m.id);
    if (!suivant.ok) throw new Error(suivant.message);
    const g = await apercu({ id: suivant.brouillon.id, adresseId: m.adresseId });
    expect(g.html).not.toContain(BLOC);
  });

  it("personne effacée : sa phrase, sans renvoi vers la saisie ni donnée effacée", async () => {
    const a = adresse();
    const b = await creer(a, { precision: TIERS });
    await neutraliserEmailsManuelsPour(a);
    const refus = await ecrireAAdresseLibre(entree(a));
    expect(refus).toEqual({ ok: false, message: BLOCAGES.personneEffacee });
    expect(await ouvrirSur("ClientContact", b.ligne.contactId!)).toMatchObject({
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
    expect(BLOCAGES.personneEffacee).not.toContain("nouvelle adresse");
    expect(BLOCAGES.personneEffacee).not.toContain(TIERS_NOM);
  });

  it("adresse vue sur un rendez-vous, ajoutée aux contacts : la saisie reprend", async () => {
    const f = await neeSansBrouillon(adresse());
    const c = await ajouterContact(f.clientId);
    const rdv = await db.calendlyEvent.create({
      data: {
        eventTypeName: "Échange fictif",
        eventTypeSlug: "echange-fictif",
        rawPayload: {},
        inviteeEmail: c.a,
      },
    });
    autres.rdv.push(rdv.id);
    expect((await reprendre(c, f.clientId)).html).toContain(BLOC);
  });
});

/** « Éditer » : un seul champ à la fois, par la vraie fonction. */
const editer = (clientId: string, champs: { nom?: string; email?: string | null }) =>
  prisma.$transaction((tx) =>
    definirContactFacturation(tx, { clientId, nomCorrige: champs.nom !== undefined, ...champs }),
  );

const contactLu = async (id: string) => {
  const c = await db.clientContact.findUniqueOrThrow({
    where: { id },
    include: { adresses: true },
  });
  return { id, adresses: c.adresses };
};

/** La nouvelle personne est refusée, puis reprise par la saisie avec SA propre origine. */
async function refusPuisReprise(clientId: string, contactId: string, a: string) {
  expect(await due(a, contactId, clientId)).toEqual({ due: true, origine: null });
  const c = await contactLu(contactId);
  const adresseId = c.adresses.find((x) => x.emailHash === hash(a))!.id;
  // L'adresse quittée reste proposée (c'est celle de la première personne) ; la nouvelle, non.
  const o = await ouvrirSur("ClientContact", contactId);
  if (o.ok) {
    expect(o.destinataires.find((x) => x.adresseId === adresseId)).toMatchObject({
      blocage: BLOCAGES.origineInconnue,
    });
  } else {
    expect(o.message).toBe(BLOCAGES.origineInconnue);
  }
  const g = await reprendre({ a, adresseId }, clientId);
  expect(g.html).toContain("donnée au salon");
  expect(JSON.stringify([g, await lignes(a)])).not.toContain(TIERS_NOM);
}

describe("19. le même contact change de personne", () => {
  it("le nom de remplacement de la fiche n'est pas un nom renseigné", () => {
    expect(memeNomRenseigne(NOM_A_COMPLETER, NOM_A_COMPLETER)).toBe(false);
  });

  it.each([false, true])(
    "a. saisi sans nom, nom ET adresse changés (première informée : %s)",
    async (informee) => {
      const b = await creer(adresse(), { prenom: "", nomFamille: "", precision: TIERS });
      if (informee) {
        await apercu(b);
        await partie(b.id);
      }
      const n = await corrigerNomEtAdresse(b.clientId);
      expect(n.id).toBe(b.ligne.contactId);
      await refusPuisReprise(b.clientId, n.id, n.a);
    },
  );

  it("b. personne nommée, renommée, puis adresse changée dans un second enregistrement", async () => {
    const b = await creer(adresse(), { precision: TIERS });
    const contactId = b.ligne.contactId!;
    await editer(b.clientId, { nom: "Camile Corrigée" });
    // Le premier brouillon, réenregistré entre les deux, garde le nom de SA personne.
    await apercu(b);
    const a = adresse();
    await editer(b.clientId, { email: a });
    await refusPuisReprise(b.clientId, contactId, a);
  });

  it("c. adresse corrigée sous le même nom : garde son bloc", async () => {
    const b = await creer(adresse(), { precision: TIERS });
    const a = adresse();
    await editer(b.clientId, { email: a });
    expect(await due(a, b.ligne.contactId, b.clientId)).toEqual({
      due: true,
      origine: b.ligne.origineAdresse,
    });
    const o = await ouvrirSur("Client", b.clientId);
    if (!o.ok) throw new Error(o.message);
    const c = await contactLu(b.ligne.contactId!);
    const adresseId = c.adresses.find((x) => x.emailHash === hash(a))!.id;
    expect((await apercu({ id: o.brouillon.id, adresseId })).html).toContain(TIERS_NOM);
  });

  it("d. l'ancien brouillon ne passe pas à la nouvelle personne, même informée", async () => {
    const b = await creer(adresse(), { precision: TIERS });
    await apercu(b);
    await editer(b.clientId, { nom: "Camile Corrigée" });
    const a = adresse();
    await editer(b.clientId, { email: a });
    const c = await contactLu(b.ligne.contactId!);
    const adresseId = c.adresses.find((x) => x.emailHash === hash(a))!.id;
    await partie((await reprendre({ a, adresseId }, b.clientId)).id);
    const r = await modifierBrouillon({
      acteur,
      emailManuelId: b.id,
      adresseId,
      objet: "Objet",
      corpsSource: "Bonjour,\n\nTexte.",
    });
    expect(r).toMatchObject({ ok: false, refus: "invalide" });
  });
});

describe("20. effacée après avoir été informée : refusée", () => {
  it.each([false, true])("ni envoi ni nouvelle fiche (adresse vidée : %s)", async (videe) => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partie(b.id);
    if (videe) await editer(b.clientId, { email: null });
    await neutraliserEmailsManuelsPour(a);
    const avant = await db.client.count();
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
    expect(await db.client.count()).toBe(avant);
    expect(await due(a, b.ligne.contactId, b.clientId)).toMatchObject({ effacee: true });
  });

  it("contact effacé dont l'adresse a changé : la saisie ne tente pas de reprise", async () => {
    const x = adresse();
    const b = await creer(x);
    await neutraliserEmailsManuelsPour(x);
    const a = adresse();
    await db.clientContactAdresse.update({
      where: { id: b.adresseId },
      data: { email: a, emailHash: hash(a) },
    });
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
    expect(await lignes(a)).toEqual([]);
  });
});

describe("21. présente sur plusieurs fiches : le message le dit", () => {
  it("contact d'une fiche née d'une adresse saisie, aussi stagiaire", async () => {
    const a = adresse();
    const f = await neeSansBrouillon(a);
    const x = await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } });
    autres.trainee.push(x.id);
    const attendu = { ok: false, message: BLOCAGES.plusieursFiches };
    expect(await ouvrirSur("ClientContact", f.contactId)).toMatchObject(attendu);
    expect(await ouvrirSur("Trainee", x.id)).toMatchObject(attendu);
    expect(await ecrireAAdresseLibre(entree(a))).toMatchObject(attendu);
  });
});

describe("22. relecture de F8 : une personne effacée reste refusée", () => {
  it("e-mail en file avec le bloc, effacement sur l'autre adresse du contact : retenu au départ", async () => {
    const a = adresse();
    const b = await creer(a);
    const autre = adresse();
    const contact = await db.clientContactAdresse.findUniqueOrThrow({
      where: { id: b.adresseId },
      select: { contactId: true },
    });
    const seconde = await db.clientContactAdresse.create({
      data: { contactId: contact.contactId, email: autre, emailHash: hash(autre), nature: "pro" },
    });
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Client",
      entiteId: b.clientId,
      cleIdempotence: randomUUID(),
      saisie: { empreinte: hash(autre), origine: b.ligne.origineAdresse! },
    });
    if (!o.ok) throw new Error(o.message);
    const g = await apercu({ id: o.brouillon.id, adresseId: seconde.id });
    expect(g.html).toContain("Pourquoi vous recevez ce message");
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: o.brouillon.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });

    await neutraliserEmailsManuelsPour(a);

    const job = h.jobs.get(`email-manuel-${o.brouillon.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(job.payload);
    const l = (await ad.lire(o.brouillon.id))!;
    expect(await ad.avantEnvoi(l, autre)).toEqual({ arret: true });
    expect(await db.emailManuel.findUniqueOrThrow({ where: { id: o.brouillon.id } })).toMatchObject(
      {
        statut: "retenu",
        motif: "retenu au départ : les informations sur cette personne ont été effacées",
      },
    );
  });

  it("stagiaire effacé, seule trace une ligne de stagiaire : la saisie ne recrée pas de fiche", async () => {
    const a = adresse();
    const x = await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } });
    autres.trainee.push(x.id);
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Trainee",
      entiteId: x.id,
      cleIdempotence: randomUUID(),
    });
    if (!o.ok) throw new Error(o.message);
    await apercu({ id: o.brouillon.id, adresseId: o.destinataires[0]!.adresseId });
    await partie(o.brouillon.id);
    await neutraliserEmailsManuelsPour(a);
    // L'adresse a ensuite quitté la fiche stagiaire : la ligne est la seule trace.
    await db.trainee.update({ where: { id: x.id }, data: { email: adresse() } });
    const avant = await db.client.count();
    expect(await ecrireAAdresseLibre(entree(a))).toEqual({
      ok: false,
      message: BLOCAGES.personneEffacee,
    });
    expect(await db.client.count()).toBe(avant);
  });

  it("effacée par une adresse : refusée aussi par l'autre adresse de son contact", async () => {
    const a = adresse();
    const b = adresse();
    const x = await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } });
    autres.trainee.push(x.id);
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Trainee",
      entiteId: x.id,
      cleIdempotence: randomUUID(),
    });
    if (!o.ok) throw new Error(o.message);
    await apercu({ id: o.brouillon.id, adresseId: o.destinataires[0]!.adresseId });
    await partie(o.brouillon.id);
    await neutraliserEmailsManuelsPour(a);
    await db.trainee.update({ where: { id: x.id }, data: { email: adresse() } });
    const client = await db.client.create({
      data: {
        numero: `T-${randomUUID().slice(0, 30)}`,
        raisonSociale: `Entreprise F8 ${randomUUID()}`,
      },
    });
    autres.clients.push(client.id);
    const contact = await db.clientContact.create({
      data: {
        clientId: client.id,
        nom: "Camille Fictive",
        origine: "saisie",
        adresses: {
          create: [
            { email: a, emailHash: hash(a), nature: "pro" },
            { email: b, emailHash: hash(b), nature: "pro" },
          ],
        },
      },
      include: { adresses: true },
    });
    // Une seconde personne joignable : sans elle, l'ouverture entière est refusée.
    const joignable = adresse();
    await db.clientContact.create({
      data: {
        clientId: client.id,
        nom: "Dominique Joignable",
        origine: "saisie",
        adresses: {
          create: { email: joignable, emailHash: hash(joignable), nature: "pro" },
        },
      },
    });
    const adresseB = contact.adresses.find((c) => c.emailHash === hash(b))!;
    expect(
      await informationDue({
        empreinte: hash(b),
        empreintesDeLaPersonne: [hash(b), hash(a)],
        contactId: contact.id,
        clientId: client.id,
        origineInformation: null,
      }),
    ).toEqual({ due: true, origine: null, effacee: true });
    const c = await ouvrirBrouillon({
      acteur,
      entiteType: "Client",
      entiteId: client.id,
      cleIdempotence: randomUUID(),
    });
    if (!c.ok) throw new Error(c.message);
    expect(c.destinataires.find((d) => d.adresseId === adresseB.id)).toMatchObject({
      blocage: BLOCAGES.personneEffacee,
    });
  });

  it("origine devenue inconnue après la mise en file : retenu au départ", async () => {
    const a = adresse();
    const b = await creer(a);
    const g = await apercu(b);
    expect(g.html).toContain("Pourquoi vous recevez ce message");
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: b.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });
    // Le bloc est dans le rendu, mais plus aucune trace ne dit d'où vient l'adresse.
    await db.emailManuel.update({ where: { id: b.id }, data: { origineAdresse: null } });
    const job = h.jobs.get(`email-manuel-${b.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(job.payload);
    const l = (await ad.lire(b.id))!;
    expect(await ad.avantEnvoi(l, a)).toEqual({ arret: true });
    expect(await db.emailManuel.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({
      statut: "retenu",
      motif: "retenu au départ : information sur l'origine de l'adresse due",
    });
  });

  it("le composeur ne rend ni nom ni adresse d'une personne effacée", async () => {
    const a = adresse();
    const autre = adresse();
    const client = await db.client.create({
      data: {
        numero: `T-${randomUUID().slice(0, 30)}`,
        raisonSociale: `Entreprise F8 ${randomUUID()}`,
      },
    });
    autres.clients.push(client.id);
    for (const [nom, email] of [
      ["Camille Effacee", a],
      ["Dominique Joignable", autre],
    ] as const) {
      await db.clientContact.create({
        data: {
          clientId: client.id,
          nom,
          origine: "saisie",
          adresses: { create: { email, emailHash: hash(email), nature: "pro" } },
        },
      });
    }
    const effacee = await db.clientContactAdresse.findFirstOrThrow({
      where: { emailHash: hash(a) },
    });
    const ouvrir = () =>
      ouvrirBrouillon({
        acteur,
        entiteType: "Client",
        entiteId: client.id,
        cleIdempotence: randomUUID(),
      });
    const premier = await ouvrir();
    if (!premier.ok) throw new Error(premier.message);
    await apercu({ id: premier.brouillon.id, adresseId: effacee.id });
    await neutraliserEmailsManuelsPour(a);
    const o = await ouvrir();
    if (!o.ok) throw new Error(o.message);
    expect(o.destinataires.find((d) => d.adresseId === effacee.id)).toEqual({
      adresseId: effacee.id,
      blocage: BLOCAGES.personneEffacee,
    });
  });
});

describe("23. protections du départ et de la lecture", () => {
  it("premier message en rebond, seconde adresse, puis nom changé après la mise en file : retenu", async () => {
    const a = adresse();
    const b = await creer(a);
    await apercu(b);
    await partie(b.id, { rebondiLe: new Date() });
    const autre = adresse();
    const seconde = await db.clientContactAdresse.create({
      data: {
        contactId: b.ligne.contactId!,
        email: autre,
        emailHash: hash(autre),
        nature: "pro",
      },
    });
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Client",
      entiteId: b.clientId,
      cleIdempotence: randomUUID(),
    });
    if (!o.ok) throw new Error(o.message);
    const g = await apercu({ id: o.brouillon.id, adresseId: seconde.id });
    expect(g.html).toContain("Pourquoi vous recevez ce message");
    expect(
      await envoyerEmailManuel({ acteur, emailManuelId: o.brouillon.id, empreinte: g.empreinte }),
    ).toMatchObject({ ok: true });
    await db.clientContact.update({
      where: { id: b.ligne.contactId! },
      data: { nom: "Dominique Autre" },
    });

    const job = h.jobs.get(`email-manuel-${o.brouillon.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(job.payload);
    const l = (await ad.lire(o.brouillon.id))!;
    expect(await ad.avantEnvoi(l, autre)).toEqual({ arret: true });
    expect(await db.emailManuel.findUniqueOrThrow({ where: { id: o.brouillon.id } })).toMatchObject(
      {
        statut: "retenu",
        motif: "retenu au départ : information sur l'origine de l'adresse due",
      },
    );
  });

  it("ligne de stagiaire à l'adresse illisible : on ne conclut pas, la lecture lève", async () => {
    const a = adresse();
    const x = await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } });
    autres.trainee.push(x.id);
    const o = await ouvrirBrouillon({
      acteur,
      entiteType: "Trainee",
      entiteId: x.id,
      cleIdempotence: randomUUID(),
    });
    if (!o.ok) throw new Error(o.message);
    const empreinte = hash(a);
    const cle = process.env["PII_ENCRYPTION_KEY"]!;
    delete process.env["PII_ENCRYPTION_KEY"];
    try {
      await expect(
        informationDue({
          empreinte,
          empreintesDeLaPersonne: [empreinte],
          contactId: null,
          clientId: null,
          origineInformation: null,
        }),
      ).rejects.toThrow("adresse illisible");
    } finally {
      process.env["PII_ENCRYPTION_KEY"] = cle;
    }
  });
});

describe("24. ancienne adresse d'une fiche, saisie librement", () => {
  it("formateur passé de A à B puis à C, effacement demandé sur A : B est refusée, un autre non", async () => {
    const [a, b, c] = [adresse(), adresse(), adresse()];
    const f = await db.trainer.create({
      data: { prenom: "Camille", nom: "Fictive", email: a, statut: "sous_traitant" },
    });
    autres.trainer.push(f.id);
    for (const suivante of [b, c]) {
      const o = await ouvrirBrouillon({
        acteur,
        entiteType: "Trainer",
        entiteId: f.id,
        cleIdempotence: randomUUID(),
      });
      if (!o.ok) throw new Error(o.message);
      const choisie = o.destinataires[0]!.adresseId;
      await apercu({ id: o.brouillon.id, adresseId: choisie });
      await partie(o.brouillon.id);
      await db.trainer.update({ where: { id: f.id }, data: { email: suivante } });
    }
    await db.emailOpposition.create({
      data: { emailHash: hash(a), effacementDemandeLe: new Date() },
    });
    expect(await ecrireAAdresseLibre(entree(b))).toMatchObject({
      ok: false,
      message: BLOCAGES.effacement,
    });
    expect(await fiches(b)).toEqual([]);
    await creer(adresse());
  });
});

describe("25. liens déjà en base, adresse saisie librement", () => {
  async function refusee(saisie: string, marquee: string) {
    await db.emailOpposition.create({
      data: { emailHash: hash(marquee), effacementDemandeLe: new Date() },
    });
    expect(await ecrireAAdresseLibre(entree(saisie))).toMatchObject({
      ok: false,
      message: BLOCAGES.effacement,
    });
    expect(await fiches(saisie)).toEqual([]);
    expect(await lignes(saisie)).toEqual([]);
  }
  const sens = ["ancienne", "nouvelle"] as const;
  /** `[adresse saisie, adresse effacée]` pour un passage de `a` à `b`. */
  const roles = (marque: (typeof sens)[number], a: string, b: string) =>
    marque === "ancienne" ? ([b, a] as const) : ([a, b] as const);

  it.each(sens)("apporteur, changement confirmé, effacement sur l'%s", async (marque) => {
    const [a, b] = [adresse(), adresse()];
    const apporteur = await db.apporteurReseau.create({
      data: { prenom: "N", nom: "F", email: encryptPii(b), emailHash: hash(b) },
    });
    autres.apporteur.push(apporteur.id);
    const id = randomUUID();
    await db.apporteurChangementEmail.create({
      data: {
        id,
        apporteurId: apporteur.id,
        statut: "confirmee",
        confirmeeAt: new Date(),
        origine: "espace",
        ancienEmail: encryptPii(a, { aad: `changement-email:${id}:ancien` }),
        ancienEmailHash: hash(a),
        nouvelEmail: encryptPii(b, { aad: `changement-email:${id}:nouvel` }),
        nouvelEmailHash: hash(b),
        ancienMasque: "x",
        nouveauMasque: "x",
      } as never,
    });
    await refusee(...roles(marque, a, b));
  });

  // La saisie reconnaît la fiche formateur à ses deux adresses : rien n'est créé, et elle refuse.
  it.each(sens)("formateur, adresse remplacée, effacement sur l'%s", async (marque) => {
    const [a, b] = [adresse(), adresse()];
    const f = await db.trainer.create({
      data: {
        prenom: "Camille",
        nom: "Fictive",
        email: b,
        emailRemplace: a,
        statut: "sous_traitant",
      },
    });
    autres.trainer.push(f.id);
    const [saisie, marquee] = roles(marque, a, b);
    await db.emailOpposition.create({
      data: { emailHash: hash(marquee), effacementDemandeLe: new Date() },
    });
    // L'adresse saisie est cherchée aussi : la fiche, et son autre adresse, sont vues avant tout.
    expect(await ecrireAAdresseLibre(entree(saisie))).toEqual({
      ok: false,
      message: BLOCAGES.effacement,
    });
    expect(await fiches(saisie)).toEqual([]);
    expect(await ouvrirSur("Trainer", f.id)).toMatchObject({
      ok: false,
      message: BLOCAGES.effacement,
    });
    expect(await lignes(saisie)).toEqual([]);
  });

  it.each([false, true])(
    "contact client passé de A à B, effacement sur B, A saisie (B déjà écrite : %s)",
    async (ecriteB) => {
      const [a, b] = [adresse(), adresse()];
      const k = await creer(a);
      await apercu(k);
      await partie(k.id);
      await db.clientContactAdresse.update({
        where: { id: k.adresseId },
        data: { email: b, emailHash: hash(b) },
      });
      if (ecriteB) {
        const o = await ouvrirSur("Client", k.clientId);
        if (!o.ok) throw new Error(o.message);
        await apercu({ id: o.brouillon.id, adresseId: k.adresseId });
        await partie(o.brouillon.id);
      }
      await db.emailOpposition.create({
        data: { emailHash: hash(b), effacementDemandeLe: new Date() },
      });
      expect(await ecrireAAdresseLibre(entree(a))).toMatchObject({
        ok: false,
        message: BLOCAGES.effacement,
      });
      expect((await lignes(a)).map((l) => l.id)).toEqual([k.id]);
    },
  );
});
