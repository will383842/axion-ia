/**
 * Lot 4 — serveur des e-mails écrits à la main (préparer, voir, envoyer, rejouer) sur un VRAI
 * Postgres (`pnpm test:integration tests/integration/emails-manuels`).
 *
 * Vrais : la base (verrous, journal d'effacement, règles d'automatisation), les destinataires,
 * l'éligibilité, le rendu, `enqueueEmail`, l'adaptateur du worker. Simulés : BullMQ, Redis, débit,
 * stockage, session.
 *
 * AUCUNE suppression : identifiants aléatoires, base jetable de Gate D. Refuse de tourner hors d'une
 * base locale. Sans `DATABASE_URL`, il ÉCHOUE.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  // Relu par le worker au départ (le site, lui, lit `env`).
  process.env["EMAIL_MANUEL_ACTIF"] = "true";
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true" as string | undefined,
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    debit: vi.fn(async (_cle: string, _c: Record<string, unknown>) => ({ allowed: true })),
    jobs: new Map<string, { data: Record<string, unknown>; etat: string }>(),
    file: {
      // « muet » : Redis coupé, BullMQ ne rejette pas, il attend.
      ajout: "ok" as "ok" | "perdu" | "sans_reponse" | "muet",
      lecture: "ok" as "ok" | "panne" | "muet",
    },
  };
});

// L'historique monte « Réessayer » : ses dépendances d'écran ne servent pas ici.
vi.mock("@/features/email-manuel/actions", () => ({ rejouerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (cle: string, c: Record<string, unknown>) => h.debit(cle, c),
}));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: async () => Buffer.from("contenu"),
}));
vi.mock("@/server/careers/clamav", () => ({ analyserFlux: vi.fn() }));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("bullmq", () => ({
  Queue: class {
    constructor(readonly nom: string) {}
    on() {
      return this;
    }
    async waitUntilReady() {}
    async add(_n: string, data: Record<string, unknown>, o: { jobId?: string }) {
      if (this.nom !== "emails") return { id: "autre" };
      if (h.file.ajout === "muet") return new Promise<never>(() => {});
      if (h.file.ajout === "perdu") throw new Error("file injoignable");
      h.jobs.set(o.jobId!, { data, etat: "waiting" });
      if (h.file.ajout === "sans_reponse") throw new Error("pas de réponse");
      return { id: o.jobId };
    }
    async getJob(id: string) {
      if (h.file.lecture === "muet") return new Promise<never>(() => {});
      if (h.file.lecture === "panne") throw new Error("file injoignable");
      const j = h.jobs.get(id);
      return j ? { id, data: j.data, getState: async () => j.etat, remove: async () => {} } : null;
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

import { renderToStaticMarkup } from "react-dom/server";

import { HistoriqueEmailsManuels } from "../../../src/components/admin/email-manuel/HistoriqueEmailsManuels";
import { Prisma, PrismaClient } from "../../../prisma/generated/client";
import { CORPS_MAX } from "../../../src/lib/email-manuel/composeur";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { prisma } from "../../../src/lib/prisma";
import { neutraliserEmailsManuelsPour } from "../../../src/lib/rgpd-erase";
import { effacerFormateurIndependant } from "../../../src/lib/rgpd-formateur-independant";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import {
  brouillonMasque,
  modifierBrouillon,
  ouvrirBrouillon,
} from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { envoyerEmailManuel, rejouerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { empreinteApercu } from "../../../src/server/email-manuel/rendu";
import { retirerPieceJointe } from "../../../src/server/email-manuel/retirer-piece";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";

const ORIGINES_ACCEPTEES = ["saisie", "calendly", "reprise_client"] as const;
const db = new PrismaClient();
type Acteur = { id: string; role: string; nom: string };
let A: Acteur;
let B: Acteur;

/** Forme exigée par la base pour les adresses d'un changement. */
const CHIFFRE_V2 = `enc:v2:${"a".repeat(24)}:aa:${"b".repeat(32)}`;
const hash = (a: string) => hashEmailForLookup(a)!;
const adresseNeuve = () => `p-${randomUUID()}@exemple-fictif.fr`;

async function admin(): Promise<Acteur> {
  const u = await db.adminUser.create({
    data: {
      name: "Test lot 4",
      email: `l4-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  return { id: u.id, role: "admin", nom: "Test lot 4" };
}

/** Fiches créées ici, retirées à la fin : la fixture volumétrique refuse une base déjà peuplée. */
const clientsCrees: string[] = [];

/** Une fiche client et un contact par adresse demandée. */
async function fiche(...adresses: string[]) {
  const client = await db.client.create({
    data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise fictive" },
  });
  clientsCrees.push(client.id);
  const contacts = [];
  for (const a of adresses.length ? adresses : [adresseNeuve()]) {
    contacts.push(
      await db.clientContact.create({
        data: {
          clientId: client.id,
          nom: "Camille Fictive",
          prenom: "Camille",
          origine: "saisie",
          adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
        },
        include: { adresses: true },
      }),
    );
  }
  return { clientId: client.id, contacts };
}

const ouvrir = (clientId: string, acteur: Acteur = A, cle = randomUUID()) =>
  ouvrirBrouillon({ acteur, entiteType: "Client", entiteId: clientId, cleIdempotence: cle });

async function brouillon(adresses: string[] = []) {
  const f = await fiche(...adresses);
  const r = await ouvrir(f.clientId);
  if (!r.ok) throw new Error(r.message);
  return { ...f, id: r.brouillon.id, adresseId: r.destinataires[0]!.adresseId };
}

const modifier = (
  b: { id: string; adresseId: string },
  champs: Partial<{ objet: string; corpsSource: string }> = {},
) =>
  modifierBrouillon({
    acteur: A,
    emailManuelId: b.id,
    adresseId: b.adresseId,
    objet: "Suite à notre échange",
    corpsSource: "Bonjour Camille,\n\nMerci pour votre temps.",
    ...champs,
  });

const geler = (id: string) => gelerBrouillon({ acteur: A, emailManuelId: id });

async function pret(adresses: string[] = []) {
  const b = await brouillon(adresses);
  const m = await modifier(b);
  if (!m.ok) throw new Error(m.message);
  const g = await geler(b.id);
  if (!g.ok) throw new Error(g.message);
  return { ...b, empreinte: g.empreinte };
}

const envoyer = (p: { id: string; empreinte: string }, acteur: Acteur = A) =>
  envoyerEmailManuel({ acteur, emailManuelId: p.id, empreinte: p.empreinte });
const rejouer = (id: string) => rejouerEmailManuel({ acteur: A, emailManuelId: id });
const ligne = (id: string) => db.emailManuel.findUniqueOrThrow({ where: { id } });
const jobsDe = (id: string) => [...h.jobs.keys()].filter((k) => k.includes(id)).sort();

const piece = (emailManuelId: string, statut = "acceptee", antivirus: string | null = "sain") =>
  db.emailManuelPieceJointe.create({
    data: {
      emailManuelId,
      nomFichier: "offre.pdf",
      format: "pdf",
      tailleOctets: 1000,
      cleStockage: `emails-manuels/${emailManuelId}/${randomUUID()}.pdf`,
      statut,
      antivirus,
    },
  });

const opposer = (adresse: string, extra: Record<string, unknown> = {}) =>
  db.emailOpposition.create({ data: { emailHash: hash(adresse), ...extra } });

const mentionner = (contactId: string) =>
  db.clientContact.update({ where: { id: contactId }, data: { origine: "mention" } });

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Un effacement en cours : la ligne est verrouillée et journalisée, puis la transaction est validée
 * APRÈS que `acte` a buté sur le verrou.
 */
async function pendantUnEffacement<T>(id: string, acte: () => Promise<T>): Promise<T> {
  let resultat!: Promise<T>;
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "emails_manuels" WHERE id = ${id}::uuid FOR UPDATE`;
      await tx.effacementJournal.create({
        data: { tableCible: "emails_manuels", ligneId: id, motif: "art17" },
      });
      // La base interdit un rendu vide hors brouillon : seul un brouillon est vidé ici.
      await tx.emailManuel.updateMany({
        where: { id, statut: "brouillon" },
        data: { objet: "", corpsSource: "", corpsHtml: null, corpsTexte: null, messageId: null },
      });
      resultat = acte();
      await attendre(700);
    },
    { timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
  return resultat;
}

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  A = await admin();
  B = await admin();
});
afterAll(async () => {
  const clientId = { in: clientsCrees };
  const messages = { OR: [{ clientId }, { contact: { clientId } }] };
  await db.emailManuelPieceJointe.deleteMany({ where: { emailManuel: messages } });
  await db.emailManuel.deleteMany({ where: messages });
  await db.clientFusion.deleteMany({
    where: { OR: [{ absorbeId: clientId }, { absorbantId: clientId }] },
  });
  await db.clientContact.deleteMany({ where: { clientId } });
  await db.client.deleteMany({ where: { id: clientId } });
  await db.$disconnect();
});
beforeEach(() => {
  h.env.EMAIL_MANUEL_ACTIF = "true";
  h.file.ajout = "ok";
  h.file.lecture = "ok";
  h.debit.mockReset().mockResolvedValue({ allowed: true });
});

describe("ouvrir", () => {
  it("refuse sans le droit ou interrupteur éteint, sans rien écrire", async () => {
    const f = await fiche();
    expect(await ouvrir(f.clientId, { ...A, role: "lecture" })).toMatchObject({ refus: "acte" });
    h.env.EMAIL_MANUEL_ACTIF = undefined;
    expect(await ouvrir(f.clientId)).toMatchObject({ refus: "eteint" });
    expect(await db.emailManuel.count({ where: { entiteId: f.clientId } })).toBe(0);
  });

  it("refuse un type de fiche inconnu", async () => {
    for (const entiteType of ["Autre", "Submission"]) {
      const r = await ouvrirBrouillon({
        acteur: A,
        entiteType,
        entiteId: randomUUID(),
        cleIdempotence: randomUUID(),
      });
      expect(r).toMatchObject({ ok: false, refus: "type_ferme" });
    }
  });

  it("crée un brouillon salué, puis reprend ce brouillon resté vierge", async () => {
    const f = await fiche();
    const r = await ouvrir(f.clientId);
    expect(r).toMatchObject({
      ok: true,
      brouillon: { corpsSource: "Bonjour Camille,\n\n", tutoiement: false },
    });
    const encore = await ouvrir(f.clientId);
    expect(r.ok && encore.ok && encore.brouillon.id === r.brouillon.id).toBe(true);
    expect(await db.emailManuel.count({ where: { entiteId: f.clientId } })).toBe(1);
    // Un autre auteur ne reprend pas ce brouillon, et la clé d'un autre ne révèle rien.
    const autre = await ouvrir(f.clientId, B);
    expect(autre.ok && r.ok && autre.brouillon.id !== r.brouillon.id).toBe(true);
  });

  it("même clé, autre auteur : introuvable", async () => {
    const f = await fiche();
    const cle = randomUUID();
    expect((await ouvrir(f.clientId, A, cle)).ok).toBe(true);
    expect(await ouvrir(f.clientId, B, cle)).toMatchObject({ refus: "inconnu" });
  });

  it("personne opposée dès l'ouverture : aucun brouillon ; une autre personne reste possible", async () => {
    const seule = adresseNeuve();
    const f = await fiche(seule);
    await opposer(seule);
    expect(await ouvrir(f.clientId)).toMatchObject({ refus: "bloque", message: BLOCAGES.oppose });
    expect(await db.emailManuel.count({ where: { entiteId: f.clientId } })).toBe(0);

    const [opposee, libre] = [adresseNeuve(), adresseNeuve()];
    const g = await fiche(opposee, libre);
    await opposer(opposee);
    const r = await ouvrir(g.clientId);
    expect(r.ok && r.destinataires.map((d) => d.blocage)).toEqual(
      expect.arrayContaining([BLOCAGES.oppose, null]),
    );
    expect(r.ok && (await ligne(r.brouillon.id)).destinataireHash).toBe(hash(libre));
  });

  it("demande d'effacement, rebond définitif : bloqués", async () => {
    const [efface, rebondi] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(efface);
    await opposer(efface, { effacementDemandeLe: new Date() });
    expect(await ouvrir(f.clientId)).toMatchObject({ message: BLOCAGES.effacement });
    const g = await fiche(rebondi);
    await db.emailLog.create({
      data: {
        recipient: rebondi,
        template: "essai",
        status: "bounced",
        bounceType: "hard",
        bouncedAt: new Date(),
      },
    });
    expect(await ouvrir(g.clientId)).toMatchObject({ message: BLOCAGES.rebond });
  });

  it("demande d'effacement : ni nom ni adresse, même par le brouillon repris", async () => {
    const [libre, efface] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(efface, libre);
    const cle = randomUUID();
    const premier = await ouvrir(f.clientId, A, cle);
    if (!premier.ok) throw new Error(premier.message);
    const id = premier.brouillon.id;
    const adresseId = premier.destinataires.find((d) => d.email === efface)!.adresseId;
    await modifier({ id, adresseId });
    await geler(id);
    await opposer(efface, { effacementDemandeLe: new Date() });

    const r = await ouvrir(f.clientId, A, cle);
    if (!r.ok) throw new Error(r.message);
    expect(r.destinataires.find((d) => d.adresseId === adresseId)).toStrictEqual({
      adresseId,
      blocage: BLOCAGES.effacement,
    });
    expect(r.brouillon).toMatchObject({ objet: "", corpsSource: "", apercuHtml: null });
    expect(JSON.stringify(r)).not.toContain(efface);
    // Vue seulement : la ligne n'est pas touchée.
    expect((await ligne(id)).corpsSource).toContain("Merci");
  });

  it("demande d'effacement : le brouillon vierge à son nom n'est pas repris", async () => {
    const [efface, libre] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(efface);
    const avant = await ouvrir(f.clientId);
    if (!avant.ok) throw new Error(avant.message);
    await db.clientContact.create({
      data: {
        clientId: f.clientId,
        nom: "Dominique Fictif",
        prenom: "Dominique",
        origine: "saisie",
        adresses: { create: { email: libre, emailHash: hash(libre), nature: "pro" } },
      },
    });
    await opposer(efface, { effacementDemandeLe: new Date() });
    const r = await ouvrir(f.clientId);
    if (!r.ok) throw new Error(r.message);
    expect(r.brouillon.id).not.toBe(avant.brouillon.id);
    expect(r.brouillon.corpsSource).toBe("Bonjour Dominique,\n\n");
    expect(JSON.stringify(r)).not.toMatch(new RegExp(`Camille|${efface}`));
  });

  /** Brouillon écrit et figé pour `ecrite`, sur une fiche qui a aussi une autre personne. */
  async function ecritPourA() {
    const [ecrite, libre] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(ecrite, libre);
    const cle = randomUUID();
    const premier = await ouvrir(f.clientId, A, cle);
    if (!premier.ok) throw new Error(premier.message);
    const id = premier.brouillon.id;
    const adresseId = premier.destinataires.find((d) => d.email === ecrite)!.adresseId;
    await modifier({ id, adresseId });
    await geler(id);
    const rouvrir = async () => {
      const r = await ouvrir(f.clientId, A, cle);
      if (!r.ok) throw new Error(r.message);
      return r.brouillon;
    };
    return { id, adresseId, ecrite, contactId: f.contacts[0]!.id, rouvrir };
  }
  const VIDE = { objet: "", corpsSource: "", apercuHtml: null, masque: true };
  const effacerAdresse = (id: string) =>
    db.clientContactAdresse.update({
      where: { id },
      data: { email: `erased:${randomUUID()}`, effaceLe: new Date() },
    });

  it("adresse de la ligne effacée (plus aucun destinataire) : texte masqué", async () => {
    const p = await ecritPourA();
    await effacerAdresse(p.adresseId);
    const b = await p.rouvrir();
    expect(b).toMatchObject({ adresseId: null, ...VIDE });
    expect(JSON.stringify(b)).not.toMatch(/Camille|Merci/);
  });

  it("adresse retirée, effacement demandé sur une autre adresse de la personne : masqué", async () => {
    const p = await ecritPourA();
    const autre = adresseNeuve();
    await db.clientContactAdresse.update({
      where: { id: p.adresseId },
      data: { email: autre, emailHash: hash(autre) },
    });
    await opposer(autre, { effacementDemandeLe: new Date() });
    expect(await p.rouvrir()).toMatchObject(VIDE);
  });

  it("adresse changée puis personne effacée : tout est masqué", async () => {
    const p = await ecritPourA();
    const nouvelle = adresseNeuve();
    await db.clientContactAdresse.update({
      where: { id: p.adresseId },
      data: { email: nouvelle, emailHash: hash(nouvelle) },
    });
    await effacerAdresse(p.adresseId);
    const b = await p.rouvrir();
    expect(b).toMatchObject(VIDE);
    expect(JSON.stringify(b)).not.toMatch(/Camille|Merci/);
  });

  it("même adresse recréée sur une nouvelle fiche : texte rendu", async () => {
    const ancienne = await ecritPourA();
    await effacerAdresse(ancienne.adresseId);
    const f = await fiche(ancienne.ecrite);
    const cle = randomUUID();
    const premier = await ouvrir(f.clientId, A, cle);
    if (!premier.ok) throw new Error(premier.message);
    await modifier({ id: premier.brouillon.id, adresseId: premier.destinataires[0]!.adresseId });
    const r = await ouvrir(f.clientId, A, cle);
    expect(r.ok && r.brouillon).toMatchObject({ masque: false });
    expect(r.ok && r.brouillon.corpsSource).toContain("Merci");
  });

  it("contact introuvable : masqué", async () => {
    const p = await ecritPourA();
    expect(await brouillonMasque(p.id)).toBe(false);
    const delegue = prisma.clientContact;
    const origine = delegue.findUnique;
    delegue.findUnique = (async () => null) as never;
    try {
      expect(await brouillonMasque(p.id)).toBe(true);
    } finally {
      delegue.findUnique = origine;
    }
  });

  it("liste des adresses de la personne incomplète : masqué", async () => {
    const p = await ecritPourA();
    const delegue = prisma.clientContact;
    const origine = delegue.findMany;
    // Trop de fiches : `elargirAuxContacts` rend `null`.
    delegue.findMany = (async () =>
      Array.from({ length: 1000 }, () => ({ adresses: [] }))) as never;
    try {
      expect(await brouillonMasque(p.id)).toBe(true);
    } finally {
      delegue.findMany = origine;
    }
  });

  it("adresse seulement corrigée : le texte reste", async () => {
    const p = await ecritPourA();
    const corrigee = adresseNeuve();
    await db.clientContactAdresse.update({
      where: { id: p.adresseId },
      data: { email: corrigee, emailHash: hash(corrigee) },
    });
    const b = await p.rouvrir();
    expect(b).toMatchObject({ adresseId: null, masque: false });
    expect(b.corpsSource).toContain("Merci");
  });

  it("effacement illisible : masqué", async () => {
    const p = await ecritPourA();
    const delegue = prisma.clientContactAdresse;
    const origine = delegue.findFirst;
    delegue.findFirst = (async () => {
      throw new Error("base indisponible");
    }) as never;
    try {
      expect(await p.rouvrir()).toMatchObject(VIDE);
    } finally {
      delegue.findFirst = origine;
    }
  });

  it("opposition : le nom et l'adresse restent, avec la phrase de blocage", async () => {
    const [opposee, libre] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(opposee, libre);
    await opposer(opposee);
    const r = await ouvrir(f.clientId);
    expect(r.ok && r.destinataires).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          email: opposee,
          nom: expect.stringContaining("Camille"),
          blocage: BLOCAGES.oppose,
        }),
      ]),
    );
  });

  it("journal des rebonds illisible : refus, jamais « on laisse passer »", async () => {
    const f = await fiche();
    const delegue = prisma.emailLog;
    const origine = delegue.findFirst;
    delegue.findFirst = (async () => {
      throw new Error("base indisponible");
    }) as never;
    try {
      expect(await ouvrir(f.clientId)).toMatchObject({ message: BLOCAGES.verification });
    } finally {
      delegue.findFirst = origine;
    }
  });

  it("apporteur opposé au réseau, ou en opposition sans retour : bloqué", async () => {
    for (const cas of ["reseau", "sans_retour"] as const) {
      const a = adresseNeuve();
      const f = await fiche(a);
      const apporteur = await db.apporteurReseau.create({
        data: { prenom: "N", nom: "F", email: encryptPii(a), emailHash: hash(a) },
      });
      if (cas === "reseau") {
        await db.apporteurReseauOpposition.create({
          data: { apporteurId: apporteur.id, opposeeLe: new Date(), source: "crm_optout" },
        });
      } else {
        await db.apporteurChangementEmail.create({
          data: {
            apporteurId: apporteur.id,
            motifAbandon: "opposition_sans_retour",
            opposeeAt: new Date(),
            statut: "opposee",
            origine: "espace",
            nouvelEmail: CHIFFRE_V2,
            nouvelEmailHash: hash(adresseNeuve()),
            ancienMasque: "x",
            nouveauMasque: "x",
            ancienEmail: CHIFFRE_V2,
            ancienEmailHash: hash(adresseNeuve()),
          } as never,
        });
      }
      expect(await ouvrir(f.clientId)).toMatchObject({ refus: "bloque" });
    }
  });

  it("lecture en panne : refus, rien n'est préparé ni mis en file", async () => {
    const p = await pret();
    const f = await fiche();
    const delegue = prisma.emailOpposition;
    const origine = delegue.findMany;
    delegue.findMany = (async () => {
      throw new Error("base indisponible");
    }) as never;
    try {
      expect(await ouvrir(f.clientId)).toMatchObject({ message: BLOCAGES.verification });
      expect(await geler(p.id)).toMatchObject({ message: BLOCAGES.verification });
      expect(await envoyer(p)).toMatchObject({ message: BLOCAGES.verification });
    } finally {
      delegue.findMany = origine;
    }
    expect(jobsDe(p.id)).toEqual([]);
    expect(await db.emailManuel.count({ where: { entiteId: f.clientId } })).toBe(0);
  });

  it("fiche d'essai : refusée hors liste blanche, permise dedans", async () => {
    const a = adresseNeuve();
    const f = await fiche(a);
    await db.clientTestInterne.create({ data: { clientId: f.clientId } });
    expect(await ouvrir(f.clientId)).toMatchObject({ message: BLOCAGES.essai });
    await db.setting.upsert({
      where: { key: "qualiopi.essai.adresses_test" },
      create: { key: "qualiopi.essai.adresses_test", value: { adresses: [a] } },
      update: { value: { adresses: [a] } },
    });
    expect((await ouvrir(f.clientId)).ok).toBe(true);
  });
});

describe("modifier et voir", () => {
  it("refuse de figer sans objet ou sans texte", async () => {
    const b = await brouillon();
    for (const champs of [{ objet: "" }, { corpsSource: "Bonjour Camille,\n\n" }]) {
      await modifier(b, champs);
      expect(await geler(b.id)).toMatchObject({ refus: "incomplet" });
    }
  });

  it("deux adresses web au plus, liens et adresses en clair comptés", async () => {
    const b = await brouillon();
    const corps = (s: string) => ({ corpsSource: `Bonjour Camille,\n\nVoir ${s}` });
    await modifier(b, corps("[ici](https://a.example/x) et https://b.example"));
    expect((await geler(b.id)).ok).toBe(true);
    await modifier(b, corps("[ici](https://a.example/x), https://b.example et exemple.fr/page"));
    expect(await geler(b.id)).toMatchObject({ refus: "liens" });
  });

  it("un brouillon marqué premier contact, sans origine ni information due, se revoit sans bloc", async () => {
    const b = await brouillon();
    await modifier(b);
    await db.emailManuel.update({ where: { id: b.id }, data: { premierContact: true } });
    expect(await geler(b.id)).toMatchObject({ ok: true, premierContact: false });
    expect((await ligne(b.id)).corpsHtml).not.toContain("Pourquoi vous recevez ce message");
  });

  it("fige le rendu, et relit l'opposition à l'aperçu", async () => {
    const a = adresseNeuve();
    const p = await pret([a]);
    const l = await ligne(p.id);
    expect(l.corpsHtml).toContain("Merci pour votre temps.");
    expect(l.messageId).toBe(`<email-manuel-${p.id}@axion-ia.com>`);
    await opposer(a);
    expect(await geler(p.id)).toMatchObject({ refus: "bloque" });
  });

  it.each([
    ["opposition", {}, BLOCAGES.oppose],
    ["demande d'effacement", { effacementDemandeLe: new Date() }, BLOCAGES.effacement],
  ])(
    "%s posée après l'ouverture : rien de la personne n'est écrit",
    async (_cas, extra, message) => {
      const [libre, bloquee] = [adresseNeuve(), adresseNeuve()];
      const f = await fiche(libre, bloquee);
      const r = await ouvrir(f.clientId);
      if (!r.ok) throw new Error(r.message);
      const cible = r.destinataires.find((d) => d.email === bloquee)!;
      const avant = await ligne(r.brouillon.id);
      await opposer(bloquee, extra);
      expect(await modifier({ id: avant.id, adresseId: cible.adresseId })).toMatchObject({
        refus: "bloque",
        message,
      });
      const { destinataireHash, objet, corpsSource } = avant;
      expect(await ligne(avant.id)).toMatchObject({ destinataireHash, objet, corpsSource });
    },
  );

  it("autre auteur : introuvable partout", async () => {
    const p = await pret();
    expect(
      await modifierBrouillon({
        acteur: B,
        emailManuelId: p.id,
        adresseId: p.adresseId,
        objet: "x",
        corpsSource: "y",
      }),
    ).toMatchObject({ refus: "inconnu" });
    expect(await gelerBrouillon({ acteur: B, emailManuelId: p.id })).toMatchObject({
      refus: "inconnu",
    });
    expect(await envoyer(p, B)).toMatchObject({ refus: "inconnu" });
    expect((await ligne(p.id)).statut).toBe("brouillon");
  });

  it("adresse d'une autre fiche : refusée", async () => {
    const b = await brouillon();
    const autre = await brouillon();
    expect(await modifier({ id: b.id, adresseId: autre.adresseId })).toMatchObject({
      refus: "inconnu",
    });
  });
});

describe("effacement en cours", () => {
  it("modifier : refus, contenu toujours vide", async () => {
    const p = await pret();
    const r = await pendantUnEffacement(p.id, () => modifier(p));
    expect(r).toMatchObject({ refus: "neutralise" });
    expect((await ligne(p.id)).corpsSource).toBe("");
  });

  it("voir : refus, rendu toujours vide", async () => {
    const b = await brouillon();
    await modifier(b);
    const r = await pendantUnEffacement(b.id, () => geler(b.id));
    expect(r).toMatchObject({ refus: "neutralise" });
    expect((await ligne(b.id)).corpsHtml).toBeNull();
  });

  it("envoyer : refus, rien en file", async () => {
    const p = await pret();
    const r = await pendantUnEffacement(p.id, () => envoyer(p));
    expect(r).toMatchObject({ refus: "neutralise" });
    expect((await ligne(p.id)).statut).toBe("brouillon");
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("retirer une pièce : refus", async () => {
    const b = await brouillon();
    const pj = await piece(b.id);
    const r = await pendantUnEffacement(b.id, () =>
      retirerPieceJointe({ acteur: A, emailManuelId: b.id, pieceId: pj.id }),
    );
    expect(r).toMatchObject({ refus: "neutralise" });
  });
});

describe("envoyer", () => {
  it("met en file une tâche numérotée, avec TOUTES les pièces acceptées, sans adresse", async () => {
    const b = await brouillon();
    await modifier(b);
    const p1 = await piece(b.id);
    const p2 = await piece(b.id);
    await piece(b.id, "refusee", null);
    const g = await geler(b.id);
    expect(g.ok && g.pieces.length).toBe(2);
    const r = await envoyer({ id: b.id, empreinte: g.ok ? g.empreinte : "" });
    expect(r).toEqual({ ok: true, dejaParti: false });

    const jobId = `email-manuel-${b.id}-1`;
    expect(jobsDe(b.id)).toEqual([jobId]);
    const data = h.jobs.get(jobId)!.data as { to: string; payload: Record<string, unknown> };
    expect(data.to).toBe("");
    expect(data.payload).toEqual({ emailManuelId: b.id, piecesIds: [p1.id, p2.id], n: 1 });
    expect(await ligne(b.id)).toMatchObject({ statut: "en_file", tentatives: 1 });

    // La charge émise est bien celle que le worker lit : il part avec les deux pièces.
    const a = adaptateurEmailManuel(data.payload);
    const lu = (await a.lire(b.id))!;
    expect(lu.deliveryStatus).toBe("pending");
    const controle = await a.avantEnvoi(lu, b.contacts[0]!.adresses[0]!.email);
    expect(controle).toMatchObject({ arret: false });
    expect(!controle.arret && controle.params.attachments?.length).toBe(2);
  });

  it("une règle « à valider » nommant le gabarit ne retient pas l'envoi", async () => {
    const p = await pret();
    await db.emailAutomationSetting.create({
      data: { scope: "client", clientId: p.clientId, template: "email-manuel", mode: "validation" },
    });
    expect((await envoyer(p)).ok).toBe(true);
    expect(jobsDe(p.id)).toHaveLength(1);
    expect(await db.emailOutbox.count({ where: { entityId: p.id } })).toBe(0);
  });

  it("double clic : une ligne, une tâche", async () => {
    const p = await pret();
    const r = await Promise.all([envoyer(p), envoyer(p)]);
    expect(r.every((x) => x.ok)).toBe(true);
    expect(jobsDe(p.id)).toHaveLength(1);
    expect((await ligne(p.id)).tentatives).toBe(1);
  });

  it("e-mail d'un autre auteur déjà en file : introuvable, rien n'est révélé", async () => {
    const p = await pret();
    await envoyer(p);
    expect(await envoyer(p, B)).toMatchObject({ refus: "inconnu" });
    expect(await rejouerEmailManuel({ acteur: B, emailManuelId: p.id })).toMatchObject({
      refus: "inconnu",
    });
  });

  it("aperçu refait pendant l'envoi : « aperçu périmé », rien en file", async () => {
    const p = await pret();
    await modifier(p, { corpsSource: "Bonjour Camille,\n\nUn autre texte." });
    await geler(p.id);
    expect(await envoyer(p)).toMatchObject({ refus: "apercu_perime" });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("pièce en attente ou en contrôle : refus", async () => {
    for (const statut of ["attendue", "controle"]) {
      const p = await pret();
      await piece(p.id, statut, null);
      expect(await envoyer(p)).toMatchObject({ refus: "pieces" });
      expect(jobsDe(p.id)).toEqual([]);
    }
  });

  it("destinataire changé après l'aperçu, rendu identique : aperçu périmé", async () => {
    const [a, b] = [adresseNeuve(), adresseNeuve()];
    const p = await pret([a, b]);
    const l = await ligne(p.id);
    const autre = p.contacts.find((c) => c.id !== l.contactId)!;
    const adresse = autre.adresses[0]!.email;
    await db.emailManuel.update({
      where: { id: p.id },
      data: {
        contactId: autre.id,
        destinataireChiffre: encryptPii(adresse),
        destinataireHash: hash(adresse),
      },
    });
    expect(await envoyer(p)).toMatchObject({ refus: "apercu_perime" });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("opposition posée après l'aperçu, même sur une autre adresse : refus sans mise en file", async () => {
    const a = adresseNeuve();
    const p = await pret([a]);
    const autre = adresseNeuve();
    await db.clientContactAdresse.create({
      data: {
        contactId: p.contacts[0]!.id,
        email: autre,
        emailHash: hash(autre),
        nature: "perso",
        ajouteeLe: new Date(Date.now() + 1000),
      },
    });
    await opposer(autre);
    expect(await envoyer(p)).toMatchObject({ refus: "bloque" });
    expect((await ligne(p.id)).statut).toBe("brouillon");
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("débit dépassé : refus, rien en file ; Redis en panne = refus demandé", async () => {
    const p = await pret();
    h.debit.mockResolvedValue({ allowed: false });
    expect(await envoyer(p)).toMatchObject({ refus: "debit" });
    expect(await rejouer(p.id)).toMatchObject({ refus: "debit" });
    expect(jobsDe(p.id)).toEqual([]);
    h.debit.mockReset().mockResolvedValue({ allowed: true });
    await envoyer(p);
    expect(h.debit.mock.calls.map((c) => c[1])).toEqual([
      { limit: 20, windowSec: 3600, surPanne: "refuser" },
      { limit: 100, windowSec: 86400, surPanne: "refuser" },
    ]);
  });

  it("éteint : ni envoi ni rejeu", async () => {
    const p = await pret();
    h.env.EMAIL_MANUEL_ACTIF = "false";
    expect(await envoyer(p)).toMatchObject({ refus: "eteint" });
    expect(await rejouer(p.id)).toMatchObject({ refus: "eteint" });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("journal : une ligne par geste, sans adresse, nom, objet ni texte", async () => {
    const a = adresseNeuve();
    const p = await pret([a]);
    await envoyer(p);
    const lignes = await db.activityLog.findMany({
      where: { targetId: p.id },
      orderBy: { createdAt: "asc" },
    });
    expect(lignes.map((l) => l.action)).toEqual([
      "email-manuel.brouillon",
      "email-manuel.modification",
      "email-manuel.apercu",
      "email-manuel.envoi",
    ]);
    const texte = JSON.stringify(lignes.map((l) => l.changes));
    for (const interdit of [a, "Camille", "Suite à notre", "Merci"]) {
      expect(texte).not.toContain(interdit);
    }
  });
});

describe("file en panne et « Réessayer »", () => {
  it("la file dit ne pas avoir la tâche : « echec », puis le rejeu en ajoute une nouvelle", async () => {
    const p = await pret();
    h.file.ajout = "perdu";
    expect(await envoyer(p)).toMatchObject({ refus: "file" });
    expect(await ligne(p.id)).toMatchObject({ statut: "echec", tentatives: 1 });
    h.file.ajout = "ok";
    expect(await rejouer(p.id)).toEqual({ ok: true, dejaParti: false });
    expect(jobsDe(p.id)).toEqual([`email-manuel-${p.id}-2`]);
    expect(await ligne(p.id)).toMatchObject({ statut: "en_file", tentatives: 2, motif: null });
  });

  it("ajout sans réponse mais tâche présente : reste en file", async () => {
    const p = await pret();
    h.file.ajout = "sans_reponse";
    expect(await envoyer(p)).toEqual({ ok: true, dejaParti: false });
    expect((await ligne(p.id)).statut).toBe("en_file");
  });

  it("état de la tâche illisible : jamais « echec »", async () => {
    const p = await pret();
    h.file.ajout = "perdu";
    h.file.lecture = "panne";
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
    expect((await ligne(p.id)).statut).toBe("en_file");
  });

  it("tâche en échec sur une ligne restée en file : « incertain », rien n'est remis en file", async () => {
    const p = await pret();
    await envoyer(p);
    h.jobs.get(`email-manuel-${p.id}-1`)!.etat = "failed";
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
    expect(await rejouer(p.id)).toMatchObject({ refus: "file_incertaine" });
    expect(jobsDe(p.id)).toEqual([`email-manuel-${p.id}-1`]);
    expect(await ligne(p.id)).toMatchObject({ statut: "en_file", tentatives: 1 });
  });

  const enEchec = async (motif = "refus du relais") => {
    const p = await pret();
    await envoyer(p);
    await db.emailManuel.update({
      where: { id: p.id },
      data: { statut: "echec", echecLe: new Date(), motif },
    });
    h.jobs.get(`email-manuel-${p.id}-1`)!.etat = "completed";
    return p;
  };

  it("issue inconnue : pas de rejeu", async () => {
    const { PREFIXE_ISSUE_INCONNUE } = await import("../../../src/lib/email/reponse-manuelle-etat");
    const p = await enEchec(`${PREFIXE_ISSUE_INCONNUE} on ne sait pas`);
    expect(await rejouer(p.id)).toMatchObject({ refus: "issue_inconnue" });
    expect(jobsDe(p.id)).toHaveLength(1);
  });

  it("« issue inconnue » notée pendant les vérifications du rejeu : refus sous le verrou", async () => {
    const { PREFIXE_ISSUE_INCONNUE } = await import("../../../src/lib/email/reponse-manuelle-etat");
    const p = await enEchec();
    const delegue = prisma.emailOpposition;
    const origine = delegue.findMany;
    delegue.findMany = (async (q: never) => {
      await db.emailManuel.update({
        where: { id: p.id },
        data: { motif: `${PREFIXE_ISSUE_INCONNUE} notée par le worker` },
      });
      return origine(q);
    }) as never;
    try {
      expect(await rejouer(p.id)).toMatchObject({ refus: "issue_inconnue" });
    } finally {
      delegue.findMany = origine;
    }
    expect(jobsDe(p.id)).toHaveLength(1);
  });

  it("tâche précédente encore vivante : pas de rejeu", async () => {
    const p = await enEchec();
    h.jobs.get(`email-manuel-${p.id}-1`)!.etat = "active";
    expect(await rejouer(p.id)).toMatchObject({ refus: "en_cours" });
    expect(jobsDe(p.id)).toHaveLength(1);
  });

  it("opposition ou effacement entre-temps : pas de rejeu", async () => {
    const p = await enEchec();
    await opposer(p.contacts[0]!.adresses[0]!.email);
    expect(await rejouer(p.id)).toMatchObject({ refus: "bloque" });
    const q = await enEchec();
    const r = await pendantUnEffacement(q.id, () => rejouer(q.id));
    expect(r).toMatchObject({ refus: "neutralise" });
    expect(jobsDe(q.id)).toHaveLength(1);
  });

  it("un brouillon n'est pas rejouable", async () => {
    const p = await pret();
    expect(await rejouer(p.id)).toMatchObject({ refus: "inconnu" });
  });
});

/** Une écriture concurrente tient la ligne : `acte` attend le verrou, puis lit ce qu'elle a écrit. */
async function pendantUneEcriture<T>(
  id: string,
  data: Prisma.EmailManuelUncheckedUpdateInput,
  acte: () => Promise<T>,
): Promise<T> {
  let resultat!: Promise<T>;
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "emails_manuels" WHERE id = ${id}::uuid FOR UPDATE`;
      await tx.emailManuel.update({ where: { id }, data });
      resultat = acte();
      await attendre(700);
    },
    { timeout: 20_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
  return resultat;
}

describe("un autre message parti du même brouillon", () => {
  it("deux onglets : le message non parti n'est jamais dit « déjà parti »", async () => {
    const [a, b] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(a, b);
    const [o1, o2] = [await ouvrir(f.clientId), await ouvrir(f.clientId)];
    if (!o1.ok || !o2.ok) throw new Error("ouverture");
    expect(o2.brouillon.id).toBe(o1.brouillon.id);
    const id = o1.brouillon.id;
    const adresseDe = (email: string) =>
      (o1.destinataires as ReadonlyArray<{ email?: string; adresseId: string }>).find(
        (d) => d.email === email,
      )!.adresseId;
    // Onglet 2 voit un message pour B, puis l'onglet 1 envoie un message pour A.
    await modifier({ id, adresseId: adresseDe(b) });
    const vuB = await geler(id);
    await modifier({ id, adresseId: adresseDe(a) });
    const vuA = await geler(id);
    if (!vuA.ok || !vuB.ok) throw new Error("aperçu");
    expect(await envoyer({ id, empreinte: vuA.empreinte })).toEqual({ ok: true, dejaParti: false });

    expect(await envoyer({ id, empreinte: vuB.empreinte })).toMatchObject({
      ok: false,
      refus: "autre_message",
    });
    // Le vrai double clic reste accepté, en file puis parti.
    expect(await envoyer({ id, empreinte: vuA.empreinte })).toEqual({ ok: true, dejaParti: true });
    await db.emailManuel.update({
      where: { id },
      data: { statut: "envoye", envoyeLe: new Date() },
    });
    expect(await envoyer({ id, empreinte: vuA.empreinte })).toEqual({ ok: true, dejaParti: true });
    expect(await envoyer({ id, empreinte: vuB.empreinte })).toMatchObject({
      refus: "autre_message",
    });
    expect(jobsDe(id)).toHaveLength(1);
  });
});

describe("Redis coupé : la file ne répond pas", { timeout: 40_000 }, () => {
  it("ajout sans réponse : « incertain » après le délai, jamais « echec » ni « déjà parti »", async () => {
    const p = await pret();
    h.file.ajout = "muet";
    h.file.lecture = "muet";
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
    expect((await ligne(p.id)).statut).toBe("en_file");
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
    expect(await rejouer(p.id)).toMatchObject({ refus: "file_incertaine" });
    // La file répond mais n'a pas la tâche : toujours pas « déjà parti ».
    h.file.lecture = "ok";
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
  });

  it("ajout refusé puis lecture muette : « incertain », la ligne reste en file", async () => {
    const p = await pret();
    h.file.ajout = "perdu";
    h.file.lecture = "muet";
    expect(await envoyer(p)).toMatchObject({ refus: "file_incertaine" });
    expect((await ligne(p.id)).statut).toBe("en_file");
  });

  it("rejeu : la lecture de la tâche précédente est bornée, rien n'est écrit", async () => {
    const p = await pret();
    h.file.ajout = "perdu";
    await envoyer(p);
    h.file.ajout = "ok";
    h.file.lecture = "muet";
    expect(await rejouer(p.id)).toMatchObject({ refus: "file_incertaine" });
    expect(await ligne(p.id)).toMatchObject({ statut: "echec", tentatives: 1 });
  });
});

describe("protections de l'envoi et du rejeu", () => {
  it("aperçu refait PENDANT l'envoi : la comparaison se fait avec la ligne lue sous le verrou", async () => {
    const p = await pret();
    const r = await pendantUneEcriture(p.id, { corpsHtml: "<p>autre rendu</p>" }, () => envoyer(p));
    expect(r).toMatchObject({ refus: "apercu_perime" });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("destinataire changé PENDANT l'envoi : la personne non vérifiée ne reçoit rien", async () => {
    const [a, b] = [adresseNeuve(), adresseNeuve()];
    const p = await pret([a, b]);
    const l = await ligne(p.id);
    const autre = p.contacts.find((c) => c.id !== l.contactId)!;
    const adresse = autre.adresses[0]!.email;
    await opposer(adresse);
    // L'empreinte est celle du message pour la personne opposée.
    const empreinte = empreinteApercu(l.objet, l.corpsHtml!, hash(adresse), []);
    const r = await pendantUneEcriture(
      p.id,
      {
        contactId: autre.id,
        destinataireChiffre: encryptPii(adresse),
        destinataireHash: hash(adresse),
      },
      () => envoyer({ id: p.id, empreinte }),
    );
    expect(r).toMatchObject({ refus: "apercu_perime" });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("pièce abandonnée depuis longtemps : expirée, l'envoi n'est pas bloqué", async () => {
    const p = await pret();
    const pj = await piece(p.id, "attendue", null);
    await db.emailManuelPieceJointe.update({
      where: { id: pj.id },
      data: { creeLe: new Date(Date.now() - 3 * 86_400_000) },
    });
    expect((await envoyer(p)).ok).toBe(true);
    expect(
      (await db.emailManuelPieceJointe.findUniqueOrThrow({ where: { id: pj.id } })).statut,
    ).toBe("non_recue");
  });

  it("rejeu d'une ligne déjà partie : aucune nouvelle tâche", async () => {
    const p = await pret();
    h.file.ajout = "perdu";
    await envoyer(p);
    h.file.ajout = "ok";
    await db.emailManuel.update({ where: { id: p.id }, data: { envoyeLe: new Date() } });
    expect(await rejouer(p.id)).toEqual({ ok: true, dejaParti: true });
    expect(jobsDe(p.id)).toEqual([]);
  });

  it("deux ouvertures simultanées avec la même clé : une ligne, deux réponses", async () => {
    const f = await fiche();
    const cle = randomUUID();
    // Les deux passent la lecture de la clé avant qu'aucune ne crée.
    const delegue = prisma.emailManuel;
    const origine = delegue.findMany;
    let arrivees = 0;
    let ouvrirLaPorte!: () => void;
    const porte = new Promise<void>((r) => (ouvrirLaPorte = r));
    delegue.findMany = (async (q: never) => {
      if (++arrivees === 2) ouvrirLaPorte();
      await porte;
      return origine(q);
    }) as never;
    try {
      const r = await Promise.all([ouvrir(f.clientId, A, cle), ouvrir(f.clientId, A, cle)]);
      expect(r.map((x) => x.ok)).toEqual([true, true]);
      expect(new Set(r.map((x) => x.ok && x.brouillon.id)).size).toBe(1);
    } finally {
      delegue.findMany = origine;
    }
    expect(await db.emailManuel.count({ where: { entiteId: f.clientId } })).toBe(1);
  });
});

describe("retirer une pièce", () => {
  const statutDe = async (id: string) =>
    (await db.emailManuelPieceJointe.findUniqueOrThrow({ where: { id } })).statut;
  const retirer = (emailManuelId: string, pieceId: string, acteur: Acteur = A) =>
    retirerPieceJointe({ acteur, emailManuelId, pieceId });

  it("retrait réussi : la pièce ne part plus", async () => {
    const b = await brouillon();
    await modifier(b);
    const [gardee, retiree] = [await piece(b.id), await piece(b.id)];
    expect(await retirer(b.id, retiree.id)).toEqual({ ok: true });
    expect(await statutDe(retiree.id)).toBe("refusee");
    const g = await geler(b.id);
    if (!g.ok) throw new Error(g.message);
    await envoyer({ id: b.id, empreinte: g.empreinte });
    const data = h.jobs.get(`email-manuel-${b.id}-1`)!.data as { payload: { piecesIds: string[] } };
    expect(data.payload.piecesIds).toEqual([gardee.id]);
  });

  it("autre auteur : refusé, la pièce reste", async () => {
    const b = await brouillon();
    const pj = await piece(b.id);
    expect(await retirer(b.id, pj.id, B)).toMatchObject({ refus: "inconnu" });
    expect(await statutDe(pj.id)).toBe("acceptee");
  });

  it("e-mail déjà en file : refusé, la pièce reste", async () => {
    const b = await brouillon();
    await modifier(b);
    const pj = await piece(b.id);
    const g = await geler(b.id);
    if (!g.ok) throw new Error(g.message);
    await envoyer({ id: b.id, empreinte: g.empreinte });
    expect(await retirer(b.id, pj.id)).toMatchObject({ refus: "inconnu" });
    expect(await statutDe(pj.id)).toBe("acceptee");
  });
});

describe("texte trop long, brouillon vierge, fiches fusionnées", () => {
  it("texte trop long : refus « trop longues », rien n'est écrit", async () => {
    const b = await brouillon();
    expect(await modifier(b, { corpsSource: "a".repeat(CORPS_MAX + 1) })).toMatchObject({
      refus: "invalide",
      message: expect.stringContaining("trop longues"),
    });
  });

  it("brouillon vierge d'une personne devenue bloquée : un autre est créé", async () => {
    const [a, b] = [adresseNeuve(), adresseNeuve()];
    const f = await fiche(a, b);
    const avant = await ouvrir(f.clientId);
    if (!avant.ok) throw new Error(avant.message);
    const vise = await ligne(avant.brouillon.id);
    await opposer(vise.destinataireHash === hash(a) ? a : b);
    const apres = await ouvrir(f.clientId);
    if (!apres.ok) throw new Error(apres.message);
    expect(apres.brouillon.id).not.toBe(avant.brouillon.id);
    expect((await ligne(apres.brouillon.id)).destinataireHash).not.toBe(vise.destinataireHash);
  });

  it("fiche absorbée par une fusion : le rejeu et le départ suivent les contacts", async () => {
    const a = adresseNeuve();
    const p = await pret([a]);
    h.file.ajout = "perdu";
    await envoyer(p);
    h.file.ajout = "ok";
    const absorbant = await fiche();
    await db.clientContact.update({
      where: { id: p.contacts[0]!.id },
      data: { clientId: absorbant.clientId },
    });
    await db.clientFusion.create({
      data: {
        absorbeId: p.clientId,
        absorbantId: absorbant.clientId,
        parAdminId: A.id,
        motif: "doublon fictif",
      },
    });
    expect(await rejouer(p.id)).toEqual({ ok: true, dejaParti: false });
    const data = h.jobs.get(`email-manuel-${p.id}-2`)!.data as { payload: Record<string, unknown> };
    const ad = adaptateurEmailManuel(data.payload);
    expect(await ad.avantEnvoi((await ad.lire(p.id))!, a)).toMatchObject({ arret: false });
  });
});

describe("contact « mention » : information due, levée par le bloc du rendu", () => {
  it("ouverture permise ; l'aperçu porte le bloc et l'origine, les autres origines non", async () => {
    const f = await fiche();
    await mentionner(f.contacts[0]!.id);
    const o = await ouvrir(f.clientId);
    if (!o.ok) throw new Error(o.message);
    const b = { id: o.brouillon.id, adresseId: o.destinataires[0]!.adresseId };
    await modifier(b);
    const g = await geler(b.id);
    if (!g.ok) throw new Error(g.message);
    expect(g.premierContact).toBe(true);
    expect(g.html).toContain("Pourquoi vous recevez ce message");
    expect(g.html).toContain("rendez-vous auquel vous ne participiez pas");
    expect(await envoyer({ id: b.id, empreinte: g.empreinte })).toMatchObject({ ok: true });
    for (const origine of ORIGINES_ACCEPTEES) {
      const autre = await brouillon();
      await db.clientContact.update({ where: { id: autre.contacts[0]!.id }, data: { origine } });
      await modifier(autre);
      const r = await geler(autre.id);
      if (!r.ok) throw new Error(r.message);
      expect(r.html).not.toContain("Pourquoi vous recevez ce message");
    }
  });

  it("devenu « mention » après l'aperçu : l'ancien aperçu ne part pas, le nouveau porte le bloc", async () => {
    const p = await pret();
    await mentionner(p.contacts[0]!.id);
    expect(await envoyer(p)).toMatchObject({ message: BLOCAGES.information });
    expect(jobsDe(p.id)).toEqual([]);
    const g = await geler(p.id);
    if (!g.ok) throw new Error(g.message);
    expect(await envoyer({ id: p.id, empreinte: g.empreinte })).toMatchObject({ ok: true });
  });

  it("devenu « mention » après la mise en file : ni rejeu ni départ", async () => {
    const a = adresseNeuve();
    const p = await pret([a]);
    await envoyer(p);
    const data = h.jobs.get(`email-manuel-${p.id}-1`)!.data as { payload: Record<string, unknown> };
    await mentionner(p.contacts[0]!.id);
    const ad = adaptateurEmailManuel(data.payload);
    expect(await ad.avantEnvoi((await ad.lire(p.id))!, a)).toEqual({ arret: true });
    expect((await ligne(p.id)).statut).toBe("retenu");

    const q = await pret();
    h.file.ajout = "perdu";
    await envoyer(q);
    h.file.ajout = "ok";
    await mentionner(q.contacts[0]!.id);
    expect(await rejouer(q.id)).toMatchObject({ message: BLOCAGES.information });
    expect(jobsDe(q.id)).toEqual([]);
  });
});

describe("départ : refus relus par le worker", () => {
  async function enFile() {
    const a = adresseNeuve();
    const p = await pret([a]);
    await envoyer(p);
    const data = h.jobs.get(`email-manuel-${p.id}-1`)!.data as { payload: Record<string, unknown> };
    const ad = adaptateurEmailManuel(data.payload);
    const depart = async () => ad.avantEnvoi((await ad.lire(p.id))!, a);
    return { ...p, a, depart };
  }
  const poserReglage = (adresses: string[]) =>
    db.setting.upsert({
      where: { key: "qualiopi.essai.adresses_test" },
      create: { key: "qualiopi.essai.adresses_test", value: { adresses } },
      update: { value: { adresses } },
    });

  it("opposition « sans retour » de l'apporteur posée après la mise en file : retenu", async () => {
    const p = await enFile();
    const apporteur = await db.apporteurReseau.create({
      data: { prenom: "N", nom: "F", email: encryptPii(p.a), emailHash: hash(p.a) },
    });
    await db.apporteurChangementEmail.create({
      data: {
        apporteurId: apporteur.id,
        motifAbandon: "opposition_sans_retour",
        opposeeAt: new Date(),
        statut: "opposee",
        origine: "espace",
        nouvelEmail: CHIFFRE_V2,
        nouvelEmailHash: hash(adresseNeuve()),
        ancienMasque: "x",
        nouveauMasque: "x",
        ancienEmail: CHIFFRE_V2,
        ancienEmailHash: hash(adresseNeuve()),
      } as never,
    });
    expect(await p.depart()).toEqual({ arret: true });
    expect((await ligne(p.id)).statut).toBe("retenu");
  });

  it("fiche devenue « d'essai » : retenu hors liste blanche, part si l'adresse y est", async () => {
    const hors = await enFile();
    const dedans = await enFile();
    await db.clientTestInterne.create({ data: { clientId: hors.clientId } });
    await db.clientTestInterne.create({ data: { clientId: dedans.clientId } });
    await poserReglage([dedans.a]);
    expect(await hors.depart()).toEqual({ arret: true });
    expect((await ligne(hors.id)).statut).toBe("retenu");
    expect(await dedans.depart()).toMatchObject({ arret: false });
  });

  it("liste d'essai illisible : le départ lève (nouvel essai), la ligne reste en file", async () => {
    const p = await enFile();
    await db.clientTestInterne.create({ data: { clientId: p.clientId } });
    const delegue = prisma.setting;
    const origine = delegue.findUnique;
    delegue.findUnique = (async () => {
      throw new Error("base indisponible");
    }) as never;
    try {
      await expect(p.depart()).rejects.toThrow("base indisponible");
    } finally {
      delegue.findUnique = origine;
    }
    expect((await ligne(p.id)).statut).toBe("en_file");
  });
});

// ---------------------------------------------------------------------------
// Lot 8 — rendez-vous, apporteur, formateur, stagiaire : même circuit, mêmes refus.

/** Lignes fictives créées par le lot 8, retirées à la fin (base jetable). */
const fichesLot8: string[] = [];
const demandesLot8: string[] = [];
const oppositionsLot8: string[] = [];
afterAll(async () => {
  const nettoyeur = new PrismaClient();
  const id = { in: fichesLot8 };
  const messages = { entiteId: id };
  await nettoyeur.emailManuelPieceJointe.deleteMany({ where: { emailManuel: messages } });
  await nettoyeur.emailManuel.deleteMany({ where: messages });
  await nettoyeur.calendlyEvent.deleteMany({ where: { id } });
  const uuids = { in: fichesLot8.filter((v) => v.includes("-")) };
  await nettoyeur.apporteurReseauOpposition.deleteMany({ where: { apporteurId: uuids } });
  await nettoyeur.apporteurReseau.deleteMany({ where: { id: uuids } });
  await nettoyeur.trainer.deleteMany({ where: { id: uuids } });
  await nettoyeur.trainee.deleteMany({ where: { id: uuids } });
  await nettoyeur.submission.deleteMany({ where: { id: { in: demandesLot8 } } });
  await nettoyeur.emailOpposition.deleteMany({ where: { emailHash: { in: oppositionsLot8 } } });
  await nettoyeur.activityLog.deleteMany({ where: { targetId: uuids } });
  await nettoyeur.$disconnect();
});
const retenir = <T extends { id: string }>(ligne: T): string => {
  fichesLot8.push(ligne.id);
  return ligne.id;
};

const FICHES = {
  CalendlyEvent: async (a: string) =>
    retenir(
      await db.calendlyEvent.create({
        data: {
          eventTypeName: "Échange fictif",
          eventTypeSlug: "echange-fictif",
          rawPayload: {},
          inviteeEmail: a,
          inviteeName: "Camille Fictive",
        },
      }),
    ),
  ApporteurReseau: async (a: string) =>
    retenir(
      await db.apporteurReseau.create({
        data: {
          prenom: encryptPii("Camille"),
          nom: encryptPii("Fictive"),
          email: encryptPii(a),
          emailHash: hash(a),
        },
      }),
    ),
  Trainer: async (a: string) =>
    retenir(
      await db.trainer.create({
        data: { prenom: "Camille", nom: "Fictive", email: a, statut: "sous_traitant" },
      }),
    ),
  Trainee: async (a: string) =>
    retenir(await db.trainee.create({ data: { prenom: "Camille", nom: "Fictive", email: a } })),
} as const;

function outils(entiteType: keyof typeof FICHES) {
  async function creer() {
    const a = adresseNeuve();
    return { a, entiteId: await FICHES[entiteType](a) };
  }
  const ouvrirFiche = (entiteId: string, acteur: Acteur = A) =>
    ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });

  /** Ouvert et rempli, pas encore figé. */
  async function redige(f: { a: string; entiteId: string }) {
    const r = await ouvrirFiche(f.entiteId);
    if (!r.ok) throw new Error(r.message);
    const b = { id: r.brouillon.id, adresseId: r.destinataires[0]!.adresseId };
    const m = await modifier(b);
    if (!m.ok) throw new Error(m.message);
    return { ...f, ...b };
  }
  async function pretFiche(f?: { a: string; entiteId: string }) {
    const b = await redige(f ?? (await creer()));
    const g = await geler(b.id);
    if (!g.ok) throw new Error(g.message);
    return { ...b, empreinte: g.empreinte };
  }
  async function departDe(p: { id: string; a: string }) {
    const data = h.jobs.get(`email-manuel-${p.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };
    const ad = adaptateurEmailManuel(data.payload);
    return async () => ad.avantEnvoi((await ad.lire(p.id))!, p.a);
  }
  return { creer, ouvrirFiche, redige, pretFiche, departDe };
}

/** L'adresse de la fiche est remplacée en base, sans passer par le circuit d'e-mail. */
async function changerAdresse(entiteType: keyof typeof FICHES, id: string) {
  const a = adresseNeuve();
  const where = { id };
  if (entiteType === "CalendlyEvent") {
    await db.calendlyEvent.update({ where, data: { inviteeEmail: a } });
  } else if (entiteType === "ApporteurReseau") {
    await db.apporteurReseau.update({ where, data: { email: encryptPii(a), emailHash: hash(a) } });
  } else if (entiteType === "Trainer") {
    await db.trainer.update({ where, data: { email: a } });
  } else {
    await db.trainee.update({ where, data: { email: a } });
  }
  return a;
}

describe.each(Object.keys(FICHES) as Array<keyof typeof FICHES>)("fiche %s", (entiteType) => {
  const { creer, ouvrirFiche, redige, pretFiche, departDe } = outils(entiteType);

  it("adresse changée après l'ouverture : aperçu, envoi et départ refusés", async () => {
    // Aperçu : l'ancienne adresse n'est plus choisissable, rien ne bascule sur la nouvelle.
    const b = await redige(await creer());
    await changerAdresse(entiteType, b.entiteId);
    expect(await modifier(b)).toMatchObject({ ok: false });
    expect(await geler(b.id)).toMatchObject({ ok: false });
    expect(await ligne(b.id)).toMatchObject({ destinataireHash: hash(b.a), corpsHtml: null });

    const p = await pretFiche();
    await changerAdresse(entiteType, p.entiteId);
    expect(await envoyer(p)).toMatchObject({ ok: false });
    expect(jobsDe(p.id)).toEqual([]);

    const q = await pretFiche();
    expect(await envoyer(q)).toMatchObject({ ok: true });
    const depart = await departDe(q);
    await changerAdresse(entiteType, q.entiteId);
    expect(await depart()).toEqual({ arret: true });
    expect((await ligne(q.id)).statut).not.toBe("en_file");
  });

  it("écrit à l'adresse de la fiche, sans client ni contact, et part au worker", async () => {
    const p = await pretFiche();
    expect(await envoyer(p)).toEqual({ ok: true, dejaParti: false });
    const l = await ligne(p.id);
    expect(l).toMatchObject({
      entiteType,
      entiteId: p.entiteId,
      clientId: null,
      contactId: null,
      destinataireHash: hash(p.a),
      statut: "en_file",
    });
    expect(await (await departDe(p))()).toMatchObject({ arret: false });
  });

  it("sans le droit, ou interrupteur éteint : refus, rien d'écrit", async () => {
    const f = await creer();
    expect(await ouvrirFiche(f.entiteId, { ...A, role: "lecture" })).toMatchObject({
      refus: "acte",
    });
    h.env.EMAIL_MANUEL_ACTIF = undefined;
    expect(await ouvrirFiche(f.entiteId)).toMatchObject({ refus: "eteint" });
    expect(await db.emailManuel.count({ where: { entiteId: f.entiteId } })).toBe(0);
  });

  it("opposition : refus à l'ouverture, et au départ si elle arrive après", async () => {
    const f = await creer();
    await opposer(f.a);
    expect(await ouvrirFiche(f.entiteId)).toMatchObject({ message: BLOCAGES.oppose });
    expect(await db.emailManuel.count({ where: { entiteId: f.entiteId } })).toBe(0);

    const p = await pretFiche();
    await envoyer(p);
    const depart = await departDe(p);
    await opposer(p.a);
    expect(await depart()).toEqual({ arret: true });
    expect((await ligne(p.id)).statut).toBe("retenu");
  });

  it("adresse d'un contact « mention » : sans le bloc, ni envoi ni départ", async () => {
    const f = await creer();
    const c = await fiche(f.a);
    await mentionner(c.contacts[0]!.id);
    expect((await ouvrirFiche(f.entiteId)).ok).toBe(true);

    const p = await pretFiche();
    const d = await fiche(p.a);
    await mentionner(d.contacts[0]!.id);
    expect(await envoyer(p)).toMatchObject({ message: BLOCAGES.information });
    expect(jobsDe(p.id)).toEqual([]);

    const q = await pretFiche();
    await envoyer(q);
    const depart = await departDe(q);
    const e = await fiche(q.a);
    await mentionner(e.contacts[0]!.id);
    expect(await depart()).toEqual({ arret: true });
    expect((await ligne(q.id)).statut).toBe("retenu");
  });
});

describe("personne effacée dont la fiche a changé d'adresse", () => {
  const cas = (Object.keys(FICHES) as Array<keyof typeof FICHES>).flatMap((type) => [
    [type, "avec"] as const,
    [type, "sans"] as const,
  ]);

  it.each(cas)(
    "fiche %s, %s demande enregistrée : la nouvelle adresse est refusée",
    async (...c) => {
      const [entiteType, demande] = c;
      const { creer, ouvrirFiche, pretFiche, departDe } = outils(entiteType);
      const partie = (id: string) =>
        db.emailManuel.update({
          where: { id },
          data: { statut: "envoye", envoyeLe: new Date() },
        });

      // Parti à A, puis la fiche passe à B : elle reste joignable tant que rien n'est effacé.
      const f = await creer();
      await partie((await pretFiche(f)).id);
      const b = await changerAdresse(entiteType, f.entiteId);
      const fb = { a: b, entiteId: f.entiteId };
      const dejaPartie = await pretFiche(fb);
      await partie(dejaPartie.id);
      const figee = await pretFiche(fb);
      const enFile = await pretFiche(fb);
      expect(await envoyer(enFile)).toMatchObject({ ok: true });
      const depart = await departDe({ id: enFile.id, a: b });
      expect(await brouillonMasque(figee.id)).toBe(false);
      // Témoin : une autre personne du même type de fiche.
      const temoin = await creer();
      await partie((await pretFiche(temoin)).id);

      if (demande === "avec") {
        oppositionsLot8.push(hash(f.a));
        await opposer(f.a, { effacementDemandeLe: new Date() });
      }
      await neutraliserEmailsManuelsPour(f.a);

      const refus = {
        ok: false,
        message: demande === "avec" ? BLOCAGES.effacement : BLOCAGES.personneEffacee,
      };
      expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus);
      expect(await geler(figee.id)).toMatchObject(refus);
      expect(await envoyer(figee)).toMatchObject(refus);
      expect(jobsDe(figee.id)).toEqual([]);
      expect(await depart()).toEqual({ arret: true });
      expect(await ligne(enFile.id)).toMatchObject({
        statut: "retenu",
        motif: "retenu au départ : les informations sur cette personne ont été effacées",
      });
      expect(await brouillonMasque(figee.id)).toBe(true);
      const html = renderToStaticMarkup(
        await HistoriqueEmailsManuels({ acteurId: null, entiteType, entiteId: f.entiteId }),
      );
      expect(html).toContain("Personne bloquée");
      expect(html).not.toContain("Camille");

      expect((await ouvrirFiche(temoin.entiteId)).ok).toBe(true);
      expect((await geler((await pretFiche(temoin)).id)).ok).toBe(true);
    },
  );

  it("fiche client : l'autre contact de la même fiche reste joignable", async () => {
    const a = adresseNeuve();
    const autre = adresseNeuve();
    const c = await fiche(a);
    const second = await db.clientContact.create({
      data: {
        clientId: c.clientId,
        nom: "Dominique Joignable",
        origine: "saisie",
        adresses: { create: { email: autre, emailHash: hash(autre), nature: "pro" } },
      },
      include: { adresses: true },
    });
    const ouvrir = () =>
      ouvrirBrouillon({
        acteur: A,
        entiteType: "Client",
        entiteId: c.clientId,
        cleIdempotence: randomUUID(),
      });
    const premier = await ouvrir();
    if (!premier.ok) throw new Error(premier.message);
    await db.emailManuel.update({
      where: { id: premier.brouillon.id },
      data: { statut: "envoye", envoyeLe: new Date(), corpsHtml: "<p>x</p>" },
    });
    await neutraliserEmailsManuelsPour(a);
    const o = await ouvrir();
    if (!o.ok) throw new Error(o.message);
    const destinataire = o.destinataires.find((d) => d.adresseId === second.adresses[0]!.id);
    expect(destinataire).toMatchObject({ blocage: null, nom: "Dominique Joignable" });
  });
});

describe("ancienne adresse : demande ou opposition, e-mails pas encore vidés", () => {
  const TYPES = Object.keys(FICHES) as Array<keyof typeof FICHES>;
  const partie = (id: string) =>
    db.emailManuel.update({ where: { id }, data: { statut: "envoye", envoyeLe: new Date() } });
  const marquer = async (a: string, effacement: boolean) => {
    oppositionsLot8.push(hash(a));
    await opposer(a, effacement ? { effacementDemandeLe: new Date() } : {});
  };
  const refus = (effacement: boolean) => ({
    ok: false,
    message: effacement ? BLOCAGES.effacement : BLOCAGES.oppose,
  });
  const historique = async (f: Parameters<typeof HistoriqueEmailsManuels>[0]) =>
    renderToStaticMarkup(await HistoriqueEmailsManuels(f));
  /** Un e-mail écrit depuis une fiche, posé directement en base. */
  const ecrit = async (entiteType: string, entiteId: string, a: string) => {
    if (entiteType !== "Client") fichesLot8.push(entiteId);
    await db.emailManuel.create({
      data: {
        cleIdempotence: randomUUID(),
        entiteType,
        entiteId,
        destinataireChiffre: encryptPii(a),
        destinataireHash: hash(a),
        destinataireNom: "Camille Fictive",
        expediteurNom: "Axion-IA.com",
        objet: "Ancien",
        corpsSource: "Bonjour",
        ecritParNom: "Test",
      },
    });
  };
  const enEchecPuis = async (p: { id: string; empreinte: string }) => {
    h.file.ajout = "perdu";
    await envoyer(p);
    h.file.ajout = "ok";
    expect((await ligne(p.id)).statut).toBe("echec");
  };

  it.each(TYPES.flatMap((t) => [[t, true] as const, [t, false] as const]))(
    "fiche %s passée de A à B, effacement demandé sur A : %s",
    async (entiteType, effacement) => {
      const { creer, ouvrirFiche, pretFiche, departDe } = outils(entiteType);
      const f = await creer();
      await partie((await pretFiche(f)).id);
      const b = await changerAdresse(entiteType, f.entiteId);
      const fb = { a: b, entiteId: f.entiteId };
      const figee = await pretFiche(fb);
      const enEchec = await pretFiche(fb);
      await enEchecPuis(enEchec);
      const enFile = await pretFiche(fb);
      expect(await envoyer(enFile)).toMatchObject({ ok: true });
      const depart = await departDe({ id: enFile.id, a: b });
      const temoin = await creer();
      await partie((await pretFiche(temoin)).id);

      await marquer(f.a, effacement);

      expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus(effacement));
      expect(await geler(figee.id)).toMatchObject(refus(effacement));
      expect(await envoyer(figee)).toMatchObject(refus(effacement));
      expect(await rejouer(enEchec.id)).toMatchObject(refus(effacement));
      expect(jobsDe(figee.id)).toEqual([]);
      expect(jobsDe(enEchec.id)).toEqual([]);
      expect(await depart()).toEqual({ arret: true });
      expect(await ligne(enFile.id)).toMatchObject({
        statut: "retenu",
        motif: "retenu au départ : opposition sur une adresse de la personne",
      });
      // Une simple opposition ne masque pas le nom ; une demande d'effacement, si.
      expect(await brouillonMasque(figee.id)).toBe(effacement);
      const html = await historique({ acteurId: null, entiteType, entiteId: f.entiteId });
      expect(html.includes("Camille")).toBe(!effacement);

      expect((await ouvrirFiche(temoin.entiteId)).ok).toBe(true);
      expect(await brouillonMasque((await pretFiche(temoin)).id)).toBe(false);
    },
  );

  it.each([true, false])(
    "contact client dont A a été retirée, effacement demandé sur A : %s",
    async (effacement) => {
      const [a, autre] = [adresseNeuve(), adresseNeuve()];
      const c = await fiche(a, autre);
      const contact = c.contacts[0]!;
      const redige = async (adresseId: string) => {
        const o = await ouvrir(c.clientId);
        if (!o.ok) throw new Error(o.message);
        const m = await modifier({ id: o.brouillon.id, adresseId });
        if (!m.ok) throw new Error(m.message);
        const g = await geler(o.brouillon.id);
        if (!g.ok) throw new Error(g.message);
        return { id: o.brouillon.id, empreinte: g.empreinte };
      };
      await partie((await redige(contact.adresses[0]!.id)).id);
      const b = adresseNeuve();
      const adresse = await db.clientContactAdresse.update({
        where: { id: contact.adresses[0]!.id },
        data: { email: b, emailHash: hash(b) },
      });
      const figee = await redige(adresse.id);
      const enFile = await redige(adresse.id);
      expect(await envoyer(enFile)).toMatchObject({ ok: true });
      const job = h.jobs.get(`email-manuel-${enFile.id}-1`)!.data as {
        payload: Record<string, unknown>;
      };

      await marquer(a, effacement);

      expect(await envoyer(figee)).toMatchObject(refus(effacement));
      const ad = adaptateurEmailManuel(job.payload);
      expect(await ad.avantEnvoi((await ad.lire(enFile.id))!, b)).toEqual({ arret: true });
      expect(await brouillonMasque(figee.id)).toBe(effacement);
      const html = await historique({ acteurId: null, clientId: c.clientId });
      expect(html.includes("Camille")).toBe(!effacement);
      // L'autre contact de la même fiche reste joignable.
      const o = await ouvrir(c.clientId);
      if (!o.ok) throw new Error(o.message);
      expect(
        o.destinataires.find((d) => d.adresseId === c.contacts[1]!.adresses[0]!.id)!.blocage,
      ).toBeNull();
      const autreId = await redige(c.contacts[1]!.adresses[0]!.id);
      expect(await brouillonMasque(autreId.id)).toBe(false);
    },
  );

  it.each(TYPES)(
    "fiche %s passée de A à B, B aussi sur un contact client : refus depuis ce contact",
    async (entiteType) => {
      const { creer, pretFiche } = outils(entiteType);
      const f = await creer();
      await partie((await pretFiche(f)).id);
      // Rien n'a encore été écrit à B depuis cette fiche : seule son adresse actuelle relie.
      const b = await changerAdresse(entiteType, f.entiteId);
      const p = await pret([b]);
      await marquer(f.a, true);
      expect(await envoyer(p)).toMatchObject(refus(true));
      expect(await ouvrir(p.clientId)).toMatchObject(refus(true));
      expect(await brouillonMasque(p.id)).toBe(true);
    },
  );

  it.each(TYPES)(
    "fiche %s passée à B, à qui rien n'a été écrit : refus à l'ouverture",
    async (t) => {
      const { creer, ouvrirFiche, pretFiche } = outils(t);
      const f = await creer();
      await partie((await pretFiche(f)).id);
      await changerAdresse(t, f.entiteId);
      await marquer(f.a, true);
      expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus(true));
    },
  );

  it("fiche passée de A à B puis à C, B sur un contact client : refus depuis ce contact", async () => {
    const { creer, pretFiche } = outils("Trainer");
    const f = await creer();
    await partie((await pretFiche(f)).id);
    const b = await changerAdresse("Trainer", f.entiteId);
    await partie((await pretFiche({ a: b, entiteId: f.entiteId })).id);
    const c = await changerAdresse("Trainer", f.entiteId);
    const p = await pret([b]);
    await marquer(f.a, true);
    expect(await envoyer(p)).toMatchObject(refus(true));

    // Opposition sur l'adresse ACTUELLE d'une fiche connue par l'ancienne.
    const g = await creer();
    await partie((await pretFiche(g)).id);
    const actuelle = await changerAdresse("Trainer", g.entiteId);
    const q = await pret([g.a]);
    await marquer(actuelle, false);
    expect(await envoyer(q)).toMatchObject(refus(false));
    expect(c).not.toBe(b);
  });

  it("ancienne adresse d'une fiche, aussi sur un contact client opposé par son autre adresse", async () => {
    const { creer, ouvrirFiche, pretFiche } = outils("Trainer");
    const f = await creer();
    await partie((await pretFiche(f)).id);
    await changerAdresse("Trainer", f.entiteId);
    const c = await fiche(f.a);
    const autre = adresseNeuve();
    await db.clientContactAdresse.create({
      data: { contactId: c.contacts[0]!.id, email: autre, emailHash: hash(autre), nature: "pro" },
    });
    expect((await ouvrirFiche(f.entiteId)).ok).toBe(true);
    await marquer(autre, false);
    expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus(false));
  });

  it("deux fiches reliées par l'ancienne adresse de l'une et l'actuelle de l'autre", async () => {
    const rdv = outils("CalendlyEvent");
    const stagiaire = outils("Trainee");
    const s = await stagiaire.creer();
    await partie((await stagiaire.pretFiche(s)).id);
    const b = await changerAdresse("Trainee", s.entiteId);
    // Le rendez-vous a porté B, puis C : B n'est plus connue en clair que par son e-mail.
    const r = { a: b, entiteId: await FICHES.CalendlyEvent(b) };
    await partie((await rdv.pretFiche(r)).id);
    await changerAdresse("CalendlyEvent", r.entiteId);
    expect((await rdv.ouvrirFiche(r.entiteId)).ok).toBe(true);
    await marquer(s.a, true);
    expect(await rdv.ouvrirFiche(r.entiteId)).toMatchObject(refus(true));
  });

  it("ancienne adresse portée par un apporteur opposé au réseau : refus et retenue au départ", async () => {
    const { creer, ouvrirFiche, pretFiche, departDe } = outils("Trainer");
    const f = await creer();
    await partie((await pretFiche(f)).id);
    const b = await changerAdresse("Trainer", f.entiteId);
    const enFile = await pretFiche({ a: b, entiteId: f.entiteId });
    expect(await envoyer(enFile)).toMatchObject({ ok: true });
    const apporteurId = await FICHES.ApporteurReseau(f.a);
    await db.apporteurReseauOpposition.create({
      data: { apporteurId, opposeeLe: new Date(), source: "crm_optout" },
    });
    expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus(false));
    expect(await (await departDe({ id: enFile.id, a: b }))()).toEqual({ arret: true });
    expect((await ligne(enFile.id)).motif).toBe("retenu au départ : oppose (réseau)");
  });

  /** Le changement A → B tel qu'il reste en base, sans aucun e-mail écrit. */
  const CHANGEMENTS = {
    "apporteur (changement confirmé)": async (a: string, b: string) => {
      const apporteurId = await FICHES.ApporteurReseau(b);
      const id = randomUUID();
      await db.apporteurChangementEmail.create({
        data: {
          id,
          apporteurId,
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
    },
    "formateur (adresse remplacée)": async (a: string, b: string) => {
      const id = await FICHES.Trainer(b);
      await db.trainer.update({
        where: { id },
        data: { emailRemplace: a, emailRemplaceAt: new Date() },
      });
    },
  };
  /** Ouverture, envoi et départ depuis le contact client à `ecrite`, avant et après `marque`. */
  async function refuseDepuisUnContact(ecrite: string, marque: string) {
    const figee = await pret([ecrite]);
    const enFile = await ouvrir(figee.clientId);
    if (!enFile.ok) throw new Error(enFile.message);
    const second = { id: enFile.brouillon.id, adresseId: figee.adresseId };
    await modifier(second);
    const g = await geler(second.id);
    if (!g.ok) throw new Error(g.message);
    expect(await envoyer({ id: second.id, empreinte: g.empreinte })).toMatchObject({ ok: true });
    const job = h.jobs.get(`email-manuel-${second.id}-1`)!.data as {
      payload: Record<string, unknown>;
    };

    await marquer(marque, true);

    expect(await ouvrir(figee.clientId)).toMatchObject(refus(true));
    expect(await envoyer(figee)).toMatchObject(refus(true));
    expect(jobsDe(figee.id)).toEqual([]);
    const ad = adaptateurEmailManuel(job.payload);
    expect(await ad.avantEnvoi((await ad.lire(second.id))!, ecrite)).toEqual({ arret: true });
    expect((await ligne(second.id)).statut).toBe("retenu");
    expect(await brouillonMasque(figee.id)).toBe(true);
  }

  describe.each(Object.keys(CHANGEMENTS) as Array<keyof typeof CHANGEMENTS>)("%s", (cas) => {
    it.each(["ancienne", "nouvelle"])(
      "effacement sur l'adresse %s : refus depuis un contact client à l'autre",
      async (marquee) => {
        const [a, b] = [adresseNeuve(), adresseNeuve()];
        await CHANGEMENTS[cas](a, b);
        const [ecrite, marque] = marquee === "ancienne" ? [b, a] : [a, b];
        await refuseDepuisUnContact(ecrite, marque);
      },
    );
  });

  /** Un contact client à qui A a été écrite, et qui porte maintenant B. */
  async function contactPasse() {
    const a = adresseNeuve();
    const b = adresseNeuve();
    const k = await pret([a]);
    await partie(k.id);
    await db.clientContactAdresse.updateMany({
      where: { contactId: k.contacts[0]!.id },
      data: { email: b, emailHash: hash(b) },
    });
    return { a, b, contactId: k.contacts[0]!.id };
  }

  it.each(["ancienne", "nouvelle"])(
    "contact client passé de A à B, effacement sur l'adresse %s : refus depuis un autre contact",
    async (marquee) => {
      const { a, b } = await contactPasse();
      const [ecrite, marque] = marquee === "ancienne" ? [b, a] : [a, b];
      await refuseDepuisUnContact(ecrite, marque);
    },
  );

  it("contact client passé de A à B, effacement sur A : refus depuis une fiche stagiaire à B", async () => {
    const { a, b } = await contactPasse();
    const { ouvrirFiche, pretFiche, departDe } = outils("Trainee");
    const f = { a: b, entiteId: await FICHES.Trainee(b) };
    const figee = await pretFiche(f);
    const enFile = await pretFiche(f);
    expect(await envoyer(enFile)).toMatchObject({ ok: true });
    const depart = await departDe({ id: enFile.id, a: b });
    await marquer(a, true);
    expect(await ouvrirFiche(f.entiteId)).toMatchObject(refus(true));
    expect(await envoyer(figee)).toMatchObject(refus(true));
    expect(await depart()).toEqual({ arret: true });
    expect(await brouillonMasque(figee.id)).toBe(true);
  });

  it("deux personnes sans lien, chacune avec son histoire : elles ne sont pas mélangées", async () => {
    const touchee = await contactPasse();
    const autre = await contactPasse();
    const liees = [adresseNeuve(), adresseNeuve()] as const;
    await CHANGEMENTS["apporteur (changement confirmé)"](...liees);
    const fiches = await fiche(autre.b, liees[1]);
    await marquer(touchee.a, true);
    const o = await ouvrir(fiches.clientId);
    if (!o.ok) throw new Error(o.message);
    expect(o.destinataires.map((d) => d.blocage)).toEqual([null, null]);
    await marquer(liees[0], true);
    const apres = await ouvrir(fiches.clientId);
    if (!apres.ok) throw new Error(apres.message);
    const blocage = (adresseId: string) =>
      apres.destinataires.find((d) => d.adresseId === adresseId)!.blocage;
    expect(blocage(fiches.contacts[0]!.adresses[0]!.id)).toBeNull();
    expect(blocage(fiches.contacts[1]!.adresses[0]!.id)).not.toBeNull();
  });

  it("liens trop nombreux pour être suivis : refus, rien ne part, tout est masqué", async () => {
    const { creer, ouvrirFiche, pretFiche, departDe } = outils("Trainee");
    const f = await creer();
    const figee = await pretFiche(f);
    const enFile = await pretFiche(f);
    expect(await envoyer(enFile)).toMatchObject({ ok: true });
    let precedente = f.a;
    for (let i = 0; i < 25; i += 1) {
      const [id, suivante] = [randomUUID(), adresseNeuve()];
      await ecrit("Trainee", id, precedente);
      await ecrit("Trainee", id, suivante);
      precedente = suivante;
    }
    const doute = { ok: false, message: BLOCAGES.verification };
    expect(await ouvrirFiche(f.entiteId)).toMatchObject(doute);
    expect(await envoyer(figee)).toMatchObject(doute);
    expect(await (await departDe({ id: enFile.id, a: f.a }))()).toEqual({ arret: true });
    expect(await ligne(enFile.id)).toMatchObject({
      statut: "echec",
      motif: "impossible de vérifier toutes les adresses de cette personne : rien n'est parti",
    });
    expect(await brouillonMasque(figee.id)).toBe(true);
    const fiche = { acteurId: null, entiteType: "Trainee" as const, entiteId: f.entiteId };
    expect(await historique(fiche)).not.toContain("Camille");
  });
});

describe("fiche d'essai hors liste blanche (lot 8)", () => {
  it("formateur du banc d'essai : refusé à l'ouverture et au départ", async () => {
    const a = adresseNeuve();
    const entiteId = await FICHES.Trainer(a);
    const ouvrirT = () =>
      ouvrirBrouillon({
        acteur: A,
        entiteType: "Trainer",
        entiteId,
        cleIdempotence: randomUUID(),
      });
    await db.setting.deleteMany({ where: { key: "qualiopi.essai.adresses_test" } });
    await db.trainer.update({ where: { id: entiteId }, data: { estTestInterne: true } });
    expect(await ouvrirT()).toMatchObject({ message: BLOCAGES.essai });
    await db.setting.upsert({
      where: { key: "qualiopi.essai.adresses_test" },
      create: { key: "qualiopi.essai.adresses_test", value: { adresses: [a] } },
      update: { value: { adresses: [a] } },
    });
    expect((await ouvrirT()).ok).toBe(true);
  });

  it("formateur devenu « d'essai » après la mise en file : retenu au départ", async () => {
    const { pretFiche, departDe } = outils("Trainer");
    const p = await pretFiche();
    expect(await envoyer(p)).toMatchObject({ ok: true });
    const depart = await departDe(p);
    await db.setting.deleteMany({ where: { key: "qualiopi.essai.adresses_test" } });
    await db.trainer.update({ where: { id: p.entiteId }, data: { estTestInterne: true } });
    expect(await depart()).toEqual({ arret: true });
    expect((await ligne(p.id)).statut).toBe("retenu");
  });

  it("stagiaire effacé : refusé", async () => {
    const entiteId = await FICHES.Trainee(adresseNeuve());
    await db.trainee.update({ where: { id: entiteId }, data: { deletedAt: new Date() } });
    const r = await ouvrirBrouillon({
      acteur: A,
      entiteType: "Trainee",
      entiteId,
      cleIdempotence: randomUUID(),
    });
    expect(r).toMatchObject({ ok: false, refus: "inconnu" });
  });
});

describe("masquage après effacement (lot 8)", () => {
  const CLE_DOSSIER = "formateurs.dossier_en_ligne";
  let reglageAvant: { value: unknown } | null = null;
  beforeAll(async () => {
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
    const nettoyeur = new PrismaClient();
    if (reglageAvant === null) {
      await nettoyeur.setting.deleteMany({ where: { key: CLE_DOSSIER } });
    } else {
      await nettoyeur.setting.update({
        where: { key: CLE_DOSSIER },
        data: { value: reglageAvant.value as Prisma.InputJsonValue },
      });
    }
    await nettoyeur.$disconnect();
  });

  const effacer = async (trainerId: string) => {
    const r = await effacerFormateurIndependant(trainerId, {
      acteurId: A.id,
      journal: async () => ({
        adminUserId: A.id,
        action: "test.effacement",
        targetType: "Trainer",
        targetId: trainerId,
        changes: {} as never,
        ipAddress: null,
        userAgent: null,
      }),
    });
    // Sans lien contractuel : identité et adresse remplacées.
    expect(r.formateur).toBe("efface");
  };

  const historique = async (
    fiche: { clientId: string } | { entiteType: "Trainer" | "CalendlyEvent"; entiteId: string },
  ) => renderToStaticMarkup(await HistoriqueEmailsManuels({ acteurId: null, ...fiche }));
  const masque = (html: string) => {
    expect(html).toContain("Personne bloquée");
    expect(html).toContain("(objet masqué)");
    expect(html).not.toContain("Camille");
    expect(html).not.toContain("Suite à notre");
  };
  const lisible = (html: string) => {
    expect(html).toContain("Camille Fictive");
    expect(html).toContain("Suite à notre échange");
  };

  it("formateur effacé : nom et objet absents de l'historique", async () => {
    const { pretFiche } = outils("Trainer");
    const p = await pretFiche();
    expect(await envoyer(p)).toMatchObject({ ok: true });
    const fiche = { entiteType: "Trainer" as const, entiteId: p.entiteId };
    lisible(await historique(fiche));
    await effacer(p.entiteId);
    // Ce geste ne pose aucune marque d'effacement : seul le refus de la fiche masque.
    expect(await db.emailOpposition.count({ where: { emailHash: hash(p.a) } })).toBe(0);
    masque(await historique(fiche));
  });

  it("brouillon ouvert puis formateur effacé : brouillon masqué", async () => {
    const { creer, redige } = outils("Trainer");
    const b = await redige(await creer());
    expect(await brouillonMasque(b.id)).toBe(false);
    await effacer(b.entiteId);
    expect(await brouillonMasque(b.id)).toBe(true);
  });

  it("effacement demandé sur une autre adresse de la fiche : brouillon masqué", async () => {
    const { creer, redige } = outils("Trainer");
    const f = await creer();
    const ancienne = adresseNeuve();
    await db.trainer.update({ where: { id: f.entiteId }, data: { emailRemplace: ancienne } });
    const b = await redige(f);
    expect(await brouillonMasque(b.id)).toBe(false);
    oppositionsLot8.push(hash(ancienne));
    await opposer(ancienne, { effacementDemandeLe: new Date() });
    expect(await brouillonMasque(b.id)).toBe(true);
  });

  it("e-mail d'un rendez-vous : même masquage sur le rendez-vous et sur la fiche client", async () => {
    const { creer, pretFiche } = outils("CalendlyEvent");
    const client = await fiche();
    const autre = adresseNeuve();
    const demande = await db.submission.create({
      data: {
        type: "contact",
        companyName: "Entreprise fictive",
        contactName: "Camille Fictive",
        contactEmail: autre,
        contactEmailHash: hash(autre),
        details: {},
        ficheClientId: client.clientId,
      },
    });
    demandesLot8.push(demande.id);
    const f = await creer();
    await db.calendlyEvent.update({
      where: { id: f.entiteId },
      data: { linkedSubmissionId: demande.id },
    });
    const p = await pretFiche(f);
    expect(await envoyer(p)).toMatchObject({ ok: true });
    expect(await ligne(p.id)).toMatchObject({ clientId: client.clientId, contactId: null });
    const rdv = { entiteType: "CalendlyEvent" as const, entiteId: f.entiteId };
    const surLeClient = { clientId: client.clientId };
    lisible(await historique(rdv));
    lisible(await historique(surLeClient));

    oppositionsLot8.push(hash(autre));
    const opposition = await opposer(autre, { effacementDemandeLe: new Date() });
    masque(await historique(rdv));
    masque(await historique(surLeClient));

    // Fiche d'origine introuvable : masqué aussi, sans la marque d'effacement.
    await db.emailOpposition.delete({ where: { id: opposition.id } });
    lisible(await historique(surLeClient));
    await db.calendlyEvent.delete({ where: { id: f.entiteId } });
    masque(await historique(surLeClient));
  });
});
