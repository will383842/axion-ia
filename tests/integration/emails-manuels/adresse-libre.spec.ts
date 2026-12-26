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
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true" as string | undefined,
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    jobs: new Map<string, { data: Record<string, unknown> }>(),
    /** Lectures détournées par l'intergiciel Prisma, une fois chacune. */
    panne: null as string | null,
    aveugle: null as string | null,
  };
});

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
import { encryptPii } from "../../../src/lib/pii-crypto";
import { prisma } from "../../../src/lib/prisma";
import { neutraliserEmailsManuelsPour } from "../../../src/lib/rgpd-erase";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import {
  ecrireAAdresseLibre,
  type EntreeAdresseLibre,
} from "../../../src/server/email-manuel/adresse-libre";
import { modifierBrouillon, ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { envoyerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";

const hote = new URL(process.env["DATABASE_URL"] ?? "postgresql://absent/absent");
if (!["localhost", "127.0.0.1"].includes(hote.hostname)) {
  throw new Error("REFUS : ce test écrit et supprime. Base jetable seulement.");
}

// Jamais `vi.spyOn` sur un délégué Prisma : il resterait cassé pour les tests suivants.
prisma.$use(async (params, suite) => {
  const lecture = `${params.model}.${params.action}`;
  if (h.panne === lecture) {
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
});

afterAll(async () => {
  const nees = await db.clientContact.findMany({
    where: { adresses: { some: { emailHash: { in: empreintes } } } },
    select: { clientId: true },
  });
  const clientId = { in: [...nees.map((c) => c.clientId), ...autres.clients] };
  const messages = { OR: [{ clientId }, { destinataireHash: { in: empreintes } }] };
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
  it("vide l'origine et garde la ligne ; plus rien à cette personne, une autre de la fiche reste joignable", async () => {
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
    // Jamais informée, et l'origine n'est plus connue.
    expect(await ouvrir()).toMatchObject({ ok: false, message: BLOCAGES.origineInconnue });

    const autre = adresse();
    await db.clientContact.create({
      data: {
        clientId: b.clientId,
        nom: "Autre Personne",
        origine: "saisie",
        adresses: { create: { email: autre, emailHash: hash(autre), nature: "pro" } },
      },
    });
    const o = await ouvrir();
    if (!o.ok) throw new Error(o.message);
    expect((await lignes(autre)).map((l) => l.id)).toEqual([o.brouillon.id]);
  });
});

describe("7. sans origine : refus", () => {
  it.each(["", "  ", "ab", "vu sur exemple-fictif.fr"])("précision « %s »", async (precision) => {
    const a = adresse();
    expect((await ecrireAAdresseLibre(entree(a, { precision }))).ok).toBe(false);
    expect(await fiches(a)).toEqual([]);
  });
});
