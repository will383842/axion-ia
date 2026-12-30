/**
 * Signature électronique : remplacement, refus, révocation, annulation pendant une signature, et
 * devis classique périmé (REFONTE-429). Postgres RÉEL (étape « Devis : tests d'intégration »).
 *
 * Réel : `signerDocument`, `declineDevisAction`, `acceptDevisAction`, `annulerDocumentAction`,
 * `revoquerTokensDocument`, `generateDocument` (rectification), le passage d'expiration.
 * Simulé : stockage R2 (et de l'image de signature, PILOTABLE : c'est la fenêtre réelle où le geste
 * d'un administrateur peut tomber), session d'administration, e-mails, journal.
 *
 * Numéros uniques : le fichier se rejoue sur la même base. Ses lignes sont retirées en `afterAll`,
 * par identifiant : la suite de la Gate D attend une base sans client. Sans `DATABASE_URL`, le fichier ÉCHOUE — il ne se saute pas.
 */
import { randomUUID } from "node:crypto";
import React from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";

type Porte = { promise: Promise<void>; ouvrir: () => void };
function porte(): Porte {
  let ouvrir!: () => void;
  const promise = new Promise<void>((r) => {
    ouvrir = r;
  });
  return { promise, ouvrir };
}

const h = vi.hoisted(() => {
  process.env["SKIP_ENV_VALIDATION"] = "true";
  return {
    /** Retient l'envoi de l'image : `entre` signale l'arrivée, `porte` libère. */
    stockage: null as { entre: () => void; porte: Promise<void> } | null,
    imagesSupprimees: [] as string[],
    adminId: "00000000-0000-4000-8000-000000004290",
    role: "super_admin" as string,
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.adminId, role: h.role } }) }));
vi.mock("@/server/actions/qualiopi/_guards", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/actions/qualiopi/_guards")>()),
  requireAdminWrite: vi.fn(async () => ({ userId: h.adminId, role: h.role })),
  requireHabilitation: vi.fn(async () => ({ userId: h.adminId, role: h.role })),
  logQualiopiActivity: vi.fn(async () => undefined),
}));
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ etag: "" })),
  getSignedUrlR2: vi.fn(async (k: string) => `mem://${k}`),
}));
vi.mock("@/server/qualiopi/emargement/storage", () => ({
  storeSignatureImage: vi.fn(async (a: { id: string }) => {
    if (h.stockage !== null) {
      const attente = h.stockage;
      attente.entre();
      await attente.porte;
    }
    return {
      key: `essai/${a.id}.png`,
      sha256: "e".repeat(64),
      mimeType: "image/png",
      sizeBytes: 8,
    };
  }),
  supprimerImageSignature: vi.fn(async (cle: string) => void h.imagesSupprimees.push(cle)),
}));

import {
  revoquerSignatureDocument,
  signerDocument,
} from "../../../src/server/qualiopi/documents/signature/document-signature-service";
import { revoquerTokensDocument } from "../../../src/server/qualiopi/documents/signature/token-document";
import { generateDocument } from "../../../src/server/qualiopi/documents/documents-service";
import { acceptDevisAction, declineDevisAction } from "../../../src/server/actions/qualiopi/devis";
import { annulerDocumentAction } from "../../../src/server/actions/qualiopi/documents";
import { prolongerValiditeDevisAction } from "../../../src/server/actions/qualiopi/devis-prolonger-validite";
import { enAttente } from "../../../src/server/qualiopi/documents/signature/pieces-en-attente";
import { formationCronsHandler } from "../../../src/server/queue/workers/qualiopi-formation-crons-worker";

const db = new PrismaClient();
const JOUR = 86_400_000;
const HASH = "c".repeat(64);
const N = 30;
const suffixe = () => randomUUID().slice(0, 10).toUpperCase();

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL (base d'essai) est obligatoire.");
  await db.adminUser.upsert({
    where: { id: h.adminId },
    create: {
      id: h.adminId,
      name: "Admin essai 429",
      email: "admin-429@exemple.test",
      passwordHash: "x".repeat(20),
      role: "super_admin",
    },
    update: {},
  });
});

/** Clients créés par ce fichier : le ménage part d'eux. */
const clientsCrees: string[] = [];

afterAll(async () => {
  const clients = { clientId: { in: clientsCrees } };
  const pieces = (await db.documentGenere.findMany({ where: clients, select: { id: true } })).map(
    (p) => p.id,
  );
  const devis = (await db.devis.findMany({ where: clients, select: { id: true } })).map(
    (d) => d.id,
  );
  await db.$transaction(
    async (tx) => {
      // Les preuves et les pièces signées sont protégées par la base : protection suspendue
      // pour ces seules lignes, dans cette transaction, comme les essais voisins.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.documentSignature.deleteMany({ where: { documentGenereId: { in: pieces } } });
      await tx.documentSignatureToken.deleteMany({ where: { documentGenereId: { in: pieces } } });
      await tx.devis.deleteMany({ where: { id: { in: devis } } });
      await tx.documentGenere.deleteMany({ where: { id: { in: pieces } } });
      // Le reste avec les clés étrangères : une ligne liée oubliée ferait échouer le ménage.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = origin");
      await tx.client.deleteMany({ where: { id: { in: clientsCrees } } });
    },
    { timeout: 60_000 },
  );
  await db.$disconnect();
});

beforeEach(() => {
  h.stockage = null;
  h.role = "super_admin";
  h.imagesSupprimees.length = 0;
});

// ── Données ──────────────────────────────────────────────────────────────────

interface Jeu {
  clientId: string;
  pieceId: string;
  numero: string;
  devisId: string | null;
  jetonId: string;
}

async function creerJeton(pieceId: string, expiresAt = new Date(Date.now() + 2 * JOUR)) {
  return db.documentSignatureToken.create({
    data: {
      documentGenereId: pieceId,
      partie: "client",
      tokenHash: (randomUUID() + randomUUID()).replace(/-/g, "").slice(0, 64),
      signataireNom: "Camille Durand",
      signataireEmail: "camille@client.test",
      signataireQualite: "Gérante",
      expiresAt,
    },
  });
}

async function creer(
  type: "devis" | "convention",
  o: { dateValidite?: Date; statut?: "envoye" | "expire" } = {},
): Promise<Jeu> {
  const s = suffixe();
  const client = await db.client.create({
    data: { numero: `T429-CLI-${s}`, raisonSociale: `Client essai ${s}` },
  });
  clientsCrees.push(client.id);
  const piece = await db.documentGenere.create({
    data: {
      type,
      numero: `T429-DOC-${s}`,
      clientId: client.id,
      hashSha256: HASH,
      statutSignature: "en_attente",
      suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
    },
  });
  const devis =
    type === "devis"
      ? await db.devis.create({
          data: {
            numero: `T429-DEV-${s}`,
            clientId: client.id,
            lignes: [],
            montantTotalHtCents: 100000,
            mentionTva: "TVA 20 %",
            statut: o.statut ?? "envoye",
            dateValidite: o.dateValidite ?? new Date(Date.now() + 30 * JOUR),
            sentAt: new Date(Date.now() - JOUR),
            documentGenereId: piece.id,
          },
        })
      : null;
  const jeton = await creerJeton(piece.id);
  return {
    clientId: client.id,
    pieceId: piece.id,
    numero: piece.numero,
    devisId: devis?.id ?? null,
    jetonId: jeton.id,
  };
}

// ── Gestes ───────────────────────────────────────────────────────────────────

const signer = (jeu: Jeu) =>
  signerDocument({
    documentGenereId: jeu.pieceId,
    porteur: { type: "signataire_jeton", tokenId: jeu.jetonId, partie: "client" },
    methode: "trace",
    imageDataUrl: "data:image/png;base64,AAAA",
    partiesRequises: ["client", "axionia"],
    ...(jeu.devisId !== null ? { cgvVersion: "essai" } : {}),
  });

const contresigner = (jeu: Jeu) =>
  signerDocument({
    documentGenereId: jeu.pieceId,
    porteur: { type: "organisme_authentifie", adminId: h.adminId, partie: "axionia" },
    methode: "confirmation_accessible",
    partiesRequises: ["client", "axionia"],
  });

const refuser = (jeu: Jeu) => declineDevisAction(jeu.devisId!);
const revoquer = (jeu: Jeu) =>
  revoquerTokensDocument({ documentGenereId: jeu.pieceId, motif: "essai 429" });
const annuler = (jeu: Jeu) =>
  annulerDocumentAction({ documentId: jeu.pieceId, motif: "Essai 429 : pièce à annuler." });
async function rectifier(jeu: Jeu) {
  const { Document, Page, Text } = await import("@react-pdf/renderer");
  return generateDocument({
    type: "convention",
    buildElement: (numero) =>
      React.createElement(
        Document,
        null,
        React.createElement(Page, null, React.createElement(Text, null, numero)),
      ),
    refs: { clientId: jeu.clientId },
    rectificationMotif: "Essai 429 : prix corrigé.",
  });
}

const signatures = (jeu: Jeu) =>
  db.documentSignature.count({ where: { documentGenereId: jeu.pieceId, revokedAt: null } });

/** Retient l'envoi de l'image ; `entre` se résout quand la signature y arrive. */
function retenirStockage() {
  const entre = porte();
  const libere = porte();
  h.stockage = { entre: entre.ouvrir, porte: libere.promise };
  return { entre: entre.promise, liberer: libere.ouvrir };
}

/** Transaction tenue OUVERTE après `travail`, jusqu'à `valider()`. */
function tenir(travail: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  const pret = porte();
  const fin = porte();
  const resultat = db.$transaction(
    async (tx) => {
      await travail(tx);
      pret.ouvrir();
      await fin.promise;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  return { pret: pret.promise, valider: fin.ouvrir, resultat };
}

async function resteEnAttente(p: Promise<unknown>): Promise<boolean> {
  const verdict = await Promise.race([
    p.then(
      () => "fini",
      () => "fini",
    ),
    new Promise<string>((r) => setTimeout(() => r("attend"), 500)),
  ]);
  return verdict === "attend";
}

/** Signature du client « en cours » : verrou de la ligne tenu, preuve écrite, pas encore validée. */
function signatureEnCours(jeu: Jeu) {
  return tenir(async (tx) => {
    if (jeu.devisId !== null) {
      await tx.$queryRaw`SELECT id FROM devis WHERE id = ${jeu.devisId}::uuid FOR NO KEY UPDATE`;
    }
    await tx.$queryRaw`SELECT id FROM documents_generes WHERE id = ${jeu.pieceId}::uuid FOR NO KEY UPDATE`;
    await tx.documentSignature.create({
      data: {
        documentGenereId: jeu.pieceId,
        provider: "interne",
        partie: "client",
        signataireNom: "Camille Durand",
        signataireEmail: "camille@client.test",
        documentHashSha256: HASH,
        methode: "confirmation_accessible",
        selfHash: (randomUUID() + randomUUID()).replace(/-/g, "").slice(0, 64),
        hashVersion: 3,
        mentionVersion: "essai",
        consentementVersion: "essai",
        signeAt: new Date(),
        suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
      },
    });
  });
}

// ── D1 ───────────────────────────────────────────────────────────────────────

describe("D1 : une pièce remplacée ne se signe plus", () => {
  it("client et contresignature refusés, motif piece_remplacee", async () => {
    const jeu = await creer("convention");
    await db.documentGenere.update({
      where: { id: jeu.pieceId },
      data: { remplaceeParNumero: "T429-NEUVE" },
    });
    expect(await signer(jeu)).toMatchObject({ ok: false, raison: "piece_remplacee" });
    expect(await contresigner(jeu)).toMatchObject({ ok: false, raison: "piece_remplacee" });
    expect(await signatures(jeu)).toBe(0);
    // Refusée AVANT tout envoi d'image : rien à nettoyer.
    expect(h.imagesSupprimees).toHaveLength(0);
    // Et elle sort de la liste des pièces à signer.
    expect(enAttente()).toMatchObject({ remplaceeParNumero: null });
  });

  it("la rectification révoque les liens de l'ancienne pièce, avec le numéro de la neuve", async () => {
    const jeu = await creer("convention");
    const neuve = await rectifier(jeu);
    const jeton = await db.documentSignatureToken.findUniqueOrThrow({ where: { id: jeu.jetonId } });
    expect(jeton.revokedAt).not.toBeNull();
    expect(jeton.revokedMotif).toBe(`Pièce remplacée par ${neuve.numero}`);
  });

  it("qui a déjà signé garde son lien", async () => {
    const jeu = await creer("convention");
    expect(await signer(jeu)).toMatchObject({ ok: true });
    await rectifier(jeu);
    const jeton = await db.documentSignatureToken.findUniqueOrThrow({ where: { id: jeu.jetonId } });
    expect(jeton.revokedAt).toBeNull();
  });
});

// ── D2 ───────────────────────────────────────────────────────────────────────

const GESTES = [
  {
    nom: "refus du devis",
    type: "devis",
    geste: refuser,
    raisons: ["devis_non_signable", "jeton_inactif"],
  },
  { nom: "révocation du lien", type: "devis", geste: revoquer, raisons: ["jeton_inactif"] },
  { nom: "annulation de la pièce", type: "convention", geste: annuler, raisons: ["piece_annulee"] },
  {
    nom: "rectification de la pièce",
    type: "convention",
    geste: rectifier,
    raisons: ["piece_remplacee", "jeton_inactif"],
  },
] as const;

describe.each(GESTES)("D2 : $nom contre signature", ({ type, geste, raisons }) => {
  it("le geste d'abord, pendant l'envoi de l'image : signature refusée, image retirée", async () => {
    const jeu = await creer(type);
    const stockage = retenirStockage();
    const s = signer(jeu);
    await stockage.entre;
    await geste(jeu);
    stockage.liberer();
    const res = await s;
    expect(res.ok).toBe(false);
    if (!res.ok) expect(raisons).toContain(res.raison);
    expect(await signatures(jeu)).toBe(0);
    expect(h.imagesSupprimees).toHaveLength(1);
  });

  it("la signature d'abord : elle est inscrite, le geste ne la contredit pas", async () => {
    const jeu = await creer(type);
    expect(await signer(jeu)).toMatchObject({ ok: true });
    const r = (await geste(jeu)) as unknown;
    expect(await signatures(jeu)).toBe(1);
    if (jeu.devisId !== null) {
      const d = await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId } });
      expect(d.statut).toBe("envoye");
      if (geste === refuser) expect(r).toHaveProperty("error");
    }
  });

  it(`${N} fois en simultané : jamais « écarté ET signé après », aucun interblocage`, async () => {
    const jeux = await Promise.all(Array.from({ length: N }, () => creer(type)));
    // Par paquets : la réserve de connexions n'est pas le sujet de l'essai.
    for (let i = 0; i < N; i += 5) {
      await Promise.all(
        jeux.slice(i, i + 5).map(async (jeu, k) => {
          const decalage = () => new Promise((r) => setTimeout(r, (i + k) % 7));
          const [s] = await Promise.all([
            decalage().then(() => signer(jeu)),
            geste(jeu) as Promise<unknown>,
          ]);
          const n = await signatures(jeu);
          expect(n).toBe(s.ok ? 1 : 0);
          if (jeu.devisId !== null) {
            const d = await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId } });
            expect(d.statut === "refuse" && n > 0).toBe(false);
          }
        }),
      );
    }
  }, 60_000);
});

describe("D2 : la signature attend le geste en cours, puis relit", () => {
  const cas = [
    {
      nom: "refus",
      type: "devis",
      raison: "devis_non_signable",
      ecrire: (tx: Prisma.TransactionClient, jeu: Jeu) =>
        tx.devis.update({ where: { id: jeu.devisId! }, data: { statut: "refuse" } }),
    },
    {
      nom: "révocation",
      type: "convention",
      raison: "jeton_inactif",
      ecrire: (tx: Prisma.TransactionClient, jeu: Jeu) =>
        tx.documentSignatureToken.update({
          where: { id: jeu.jetonId },
          data: { revokedAt: new Date(), revokedMotif: "essai" },
        }),
    },
    {
      nom: "expiration du lien",
      type: "convention",
      raison: "jeton_inactif",
      ecrire: (tx: Prisma.TransactionClient, jeu: Jeu) =>
        tx.documentSignatureToken.update({
          where: { id: jeu.jetonId },
          data: { expiresAt: new Date(Date.now() - JOUR) },
        }),
    },
    {
      nom: "annulation",
      type: "convention",
      raison: "piece_annulee",
      ecrire: (tx: Prisma.TransactionClient, jeu: Jeu) =>
        tx.documentGenere.update({
          where: { id: jeu.pieceId },
          data: {
            annuleeAt: new Date(),
            annuleeMotif: "Essai 429 : annulée.",
            annuleePar: "essai",
          },
        }),
    },
    {
      nom: "rectification",
      type: "convention",
      raison: "piece_remplacee",
      ecrire: (tx: Prisma.TransactionClient, jeu: Jeu) =>
        tx.documentGenere.update({
          where: { id: jeu.pieceId },
          data: { remplaceeParNumero: "T429-NEUVE" },
        }),
    },
  ] as const;

  it.each(cas)("$nom non encore validé", async ({ type, raison, ecrire }) => {
    const jeu = await creer(type);
    const stockage = retenirStockage();
    const s = signer(jeu);
    await stockage.entre;
    const geste = tenir((tx) => ecrire(tx, jeu));
    await geste.pret;
    stockage.liberer();
    expect(await resteEnAttente(s)).toBe(true);
    geste.valider();
    await geste.resultat;
    expect(await s).toMatchObject({ ok: false, raison });
    expect(await signatures(jeu)).toBe(0);
  });
});

describe("D2 : le geste attend la signature en cours, puis relit", () => {
  it("refus du devis : refusé à son tour, le devis reste envoyé", async () => {
    const jeu = await creer("devis");
    const s = signatureEnCours(jeu);
    await s.pret;
    const g = refuser(jeu);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toHaveProperty("error");
    expect((await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId! } })).statut).toBe(
      "envoye",
    );
  });

  it("acceptation à la main : refusée à son tour", async () => {
    const jeu = await creer("devis");
    const s = signatureEnCours(jeu);
    await s.pret;
    const g = acceptDevisAction(jeu.devisId!);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toHaveProperty("error");
    expect((await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId! } })).statut).toBe(
      "envoye",
    );
  });

  it("expiration automatique : le devis signé à l'instant du passage n'expire pas", async () => {
    const jeu = await creer("devis", { dateValidite: new Date(Date.now() - JOUR) });
    const s = signatureEnCours(jeu);
    await s.pret;
    const g = formationCronsHandler({ type: "formation-crons.devis-expiration", tick: "essai" });
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    await g;
    expect((await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId! } })).statut).toBe(
      "envoye",
    );
  });

  it("prolongation de validité : refusée à son tour, la date ne bouge pas", async () => {
    const avant = new Date(Date.now() + 2 * JOUR);
    const jeu = await creer("devis", { dateValidite: avant });
    const s = signatureEnCours(jeu);
    await s.pret;
    const dans = new Date(Date.now() + 20 * JOUR).toISOString().slice(0, 10);
    const g = prolongerValiditeDevisAction({ devisId: jeu.devisId!, nouvelleDate: dans });
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toHaveProperty("error");
    const d = await db.devis.findUniqueOrThrow({ where: { id: jeu.devisId! } });
    expect(d.dateValidite.getTime()).toBe(avant.getTime());
  });

  it("annulation par un rôle sans ce pouvoir : la signature recomptée la refuse", async () => {
    h.role = "editor";
    const jeu = await creer("convention");
    const s = signatureEnCours(jeu);
    await s.pret;
    const g = annuler(jeu);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toHaveProperty("error");
    const p = await db.documentGenere.findUniqueOrThrow({ where: { id: jeu.pieceId } });
    expect(p.annuleeAt).toBeNull();
  });

  it("révocation du lien : elle attend le verrou du jeton, sans rien ajouter au service", async () => {
    const jeu = await creer("convention");
    const s = tenir(async (tx) => {
      await tx.$queryRaw`SELECT id FROM document_signature_tokens WHERE id = ${jeu.jetonId}::uuid FOR NO KEY UPDATE`;
    });
    await s.pret;
    const g = revoquer(jeu);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toBe(1);
  });
});

// ── D3 ───────────────────────────────────────────────────────────────────────

describe("D3 : devis classique périmé", () => {
  it("date dépassée, statut encore « envoyé » : le client ne signe plus", async () => {
    const jeu = await creer("devis", { dateValidite: new Date(Date.now() - 2 * JOUR) });
    expect(await signer(jeu)).toMatchObject({ ok: false, raison: "devis_expire" });
    expect(await signatures(jeu)).toBe(0);
  });

  it("dernier jour de validité, heure déjà passée : encore signable jusqu'à minuit à Paris", async () => {
    const jeu = await creer("devis", { dateValidite: new Date("2027-03-10T00:30:00+01:00") });
    await db.documentSignatureToken.update({
      where: { id: jeu.jetonId },
      data: { expiresAt: new Date("2028-01-01T00:00:00Z") },
    });
    const res = await signerDocument({
      documentGenereId: jeu.pieceId,
      porteur: { type: "signataire_jeton", tokenId: jeu.jetonId, partie: "client" },
      methode: "confirmation_accessible",
      partiesRequises: ["client", "axionia"],
      cgvVersion: "essai",
      maintenant: new Date("2027-03-10T23:30:00+01:00"),
    });
    expect(res).toMatchObject({ ok: true });
  });

  it("la contresignature d'un devis expiré signé par le client reste possible", async () => {
    const jeu = await creer("devis");
    expect(await signer(jeu)).toMatchObject({ ok: true });
    await db.devis.update({
      where: { id: jeu.devisId! },
      data: { statut: "expire", dateValidite: new Date(Date.now() - JOUR) },
    });
    expect(await contresigner(jeu)).toMatchObject({ ok: true });
  });
});

// ── REFONTE-446 : révocation pendant une signature ───────────────────────────

const revoquerSignature = (signatureId: string) =>
  revoquerSignatureDocument({ signatureId, motif: "Essai 446", parAdminId: h.adminId });

const lignes = (jeu: Jeu) =>
  db.documentSignature.findMany({
    where: { documentGenereId: jeu.pieceId, revokedAt: null },
    select: { partie: true, prevHash: true, selfHash: true },
  });

/** Aucun maillon vivant ne désigne un maillon absent, et le statut décrit les lignes vivantes. */
async function registreCoherent(jeu: Jeu) {
  const vivantes = await lignes(jeu);
  const empreintes = new Set(vivantes.map((l) => l.selfHash));
  for (const l of vivantes) {
    if (l.prevHash !== null) expect(empreintes).toContain(l.prevHash);
  }
  const piece = await db.documentGenere.findUniqueOrThrow({ where: { id: jeu.pieceId } });
  if (vivantes.length === 0) expect(piece.statutSignature).toBe("en_attente");
  else expect(piece.statutSignature).toBe(vivantes.length === 2 ? "signee" : "partielle");
}

describe("REFONTE-446 : la révocation d'une signature passe sous le verrou de la pièce", () => {
  it("un maillon suivant en cours d'inscription : la révocation attend, puis est refusée", async () => {
    const jeu = await creer("convention");
    const premiere = await signer(jeu);
    if (!premiere.ok) throw new Error("préparation");
    const s = tenir(async (tx) => {
      await tx.$queryRaw`SELECT id FROM documents_generes WHERE id = ${jeu.pieceId}::uuid FOR NO KEY UPDATE`;
      await tx.documentSignature.create({
        data: {
          documentGenereId: jeu.pieceId,
          provider: "interne",
          partie: "axionia",
          signataireNom: "Admin essai",
          documentHashSha256: HASH,
          methode: "confirmation_accessible",
          prevHash: premiere.selfHash,
          selfHash: (randomUUID() + randomUUID()).replace(/-/g, "").slice(0, 64),
          hashVersion: 3,
          mentionVersion: "essai",
          consentementVersion: "essai",
          signeAt: new Date(),
          suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
        },
      });
      await tx.documentGenere.update({
        where: { id: jeu.pieceId },
        data: { statutSignature: "signee" },
      });
    });
    await s.pret;
    const g = revoquerSignature(premiere.signatureId);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toMatchObject({ ok: false, raison: "revocation_maillon_interne_interdite" });
    await registreCoherent(jeu);
  });

  it("une révocation de la même signature en cours : la seconde répond deja_revoquee", async () => {
    const jeu = await creer("convention");
    const premiere = await signer(jeu);
    if (!premiere.ok) throw new Error("préparation");
    const s = tenir(async (tx) => {
      await tx.$queryRaw`SELECT id FROM documents_generes WHERE id = ${jeu.pieceId}::uuid FOR NO KEY UPDATE`;
      await tx.documentSignature.update({
        where: { id: premiere.signatureId },
        data: { revokedAt: new Date(), revokedMotif: "essai première", revokedById: h.adminId },
      });
      await tx.documentGenere.update({
        where: { id: jeu.pieceId },
        data: { statutSignature: "en_attente" },
      });
    });
    await s.pret;
    const g = revoquerSignature(premiere.signatureId);
    expect(await resteEnAttente(g)).toBe(true);
    s.valider();
    await s.resultat;
    expect(await g).toMatchObject({ ok: false, raison: "deja_revoquee" });
    const l = await db.documentSignature.findUniqueOrThrow({
      where: { id: premiere.signatureId },
    });
    expect(l.revokedMotif).toBe("essai première");
  });

  it(`${N} fois en simultané avec la contresignature : la chaîne reste entière`, async () => {
    const jeux = await Promise.all(Array.from({ length: N }, () => creer("convention")));
    for (let i = 0; i < N; i += 5) {
      await Promise.all(
        jeux.slice(i, i + 5).map(async (jeu, k) => {
          const premiere = await signer(jeu);
          if (!premiere.ok) throw new Error("préparation");
          const decalage = (ms: number) => new Promise((r) => setTimeout(r, ms));
          await Promise.all([
            decalage((i + k) % 4).then(() => contresigner(jeu)),
            decalage((i + k) % 7).then(() => revoquerSignature(premiere.signatureId)),
          ]);
          await registreCoherent(jeu);
        }),
      );
    }
  }, 60_000);
});

// ── REFONTE-446 : devis accepté pendant la signature ─────────────────────────

describe("REFONTE-446 : le message dit l'accord quand le devis vient d'être accepté", () => {
  const accepter = (jeu: Jeu) => (tx: Prisma.TransactionClient) =>
    tx.devis.update({ where: { id: jeu.devisId! }, data: { statut: "accepte" } });

  async function signerPendantAcceptation(
    jeu: Jeu,
    geste: (jeu: Jeu) => ReturnType<typeof signer>,
    avant: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    const stockage = retenirStockage();
    const s = geste(jeu);
    await stockage.entre;
    const t = tenir(avant);
    await t.pret;
    stockage.liberer();
    t.valider();
    await t.resultat;
    return s;
  }

  it("cette partie n'a pas signé : l'accord existant est annoncé", async () => {
    const jeu = await creer("devis");
    const res = await signerPendantAcceptation(jeu, signer, accepter(jeu));
    expect(res).toMatchObject({
      ok: false,
      raison: "devis_deja_accepte",
      message:
        "Ce devis a déjà fait l'objet d'un accord. Aucune nouvelle signature n'est nécessaire.",
    });
    expect(await signatures(jeu)).toBe(0);
  });

  it("cette partie a une signature vivante : deja_signe", async () => {
    const jeu = await creer("devis");
    const res = await signerPendantAcceptation(jeu, signer, async (tx) => {
      await tx.documentSignature.create({
        data: {
          documentGenereId: jeu.pieceId,
          provider: "interne",
          partie: "client",
          signataireNom: "Camille Durand",
          documentHashSha256: HASH,
          methode: "confirmation_accessible",
          selfHash: (randomUUID() + randomUUID()).replace(/-/g, "").slice(0, 64),
          hashVersion: 3,
          mentionVersion: "essai",
          consentementVersion: "essai",
          signeAt: new Date(),
          suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
        },
      });
      await accepter(jeu)(tx);
    });
    expect(res).toMatchObject({ ok: false, raison: "deja_signe" });
  });
});
