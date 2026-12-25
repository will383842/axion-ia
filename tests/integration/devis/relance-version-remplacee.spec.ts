/**
 * B3, passe 3 (M1) — une version remplacée PENDANT l'approbation d'une relance : aucun jeton n'est
 * créé et rien ne part (Gate D, Postgres réel, même étape que les autres tests de ce dossier).
 *
 * La clôture est rejouée par une seconde transaction qui tient la ligne (`FOR NO KEY UPDATE`, comme
 * `cloreVersionRemplacee`) et commite pendant que l'approbation est déjà lancée : seul le verrou
 * `FOR SHARE` de la relance la fait attendre et lire l'état commité.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas.
 */
import { afterAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

const h = vi.hoisted(() => ({
  pieceId: "" as string,
  mode: "auto" as "auto" | "validation",
  enqueueEmail: vi.fn(),
  creerToken: vi.fn(async (..._a: unknown[]) => ({ token: "tok" })),
  generateDocument: vi.fn(),
}));

// B2, PR 3 : le mode d'envoi est imposé (sans lui, la règle par défaut de `devis-envoi` est
// « validation » et les deux premiers scénarios ne passeraient plus par le chemin « auto »).
vi.mock("@/server/email/outbox-service", () => ({ resoudreMode: async () => h.mode }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// B3-S1 : la garde d'accès aux échanges lit la session (rôle habilité ici).
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u-1", role: "super_admin" } }),
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(async () => ({
    userId: "00000000-0000-4000-8000-0000000000aa",
    role: "super_admin",
  })),
  requireHabilitation: vi.fn(async () => ({
    userId: "00000000-0000-4000-8000-0000000000aa",
    role: "super_admin",
  })),
  logQualiopiActivity: vi.fn(async () => undefined),
}));
vi.mock("@/server/actions/qualiopi/documents", () => ({ genererConventionAction: vi.fn() }));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: async () => false,
}));
vi.mock("@/server/qualiopi/documents/donnees-pdf-devis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/documents/donnees-pdf-devis")>()),
  lireContextePdfDevis: vi.fn(async () => ({})),
  donneesPdfDevis: vi.fn(() => ({ identite: {}, formules: undefined })),
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => h.generateDocument(...a),
}));
vi.mock("@/server/qualiopi/documents/signature/token-document", () => ({
  creerTokenDocument: (...a: unknown[]) => h.creerToken(...a),
  revoquerTokensDocument: vi.fn(async () => 0),
  TokenDocumentError: class extends Error {},
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => h.enqueueEmail(...a),
  // OUT-1 : sonde « l'envoi est-il déjà fait ? » appelée sous le verrou ; ici, jamais rien en file.
  sonderEnvoiOutboxAvecLien: async () => ({ dejaFait: false, urlEnFile: null }),
}));
vi.mock("@/server/partners-sync/producteurs/devis", () => ({
  emettreDevisEmis: vi.fn(async () => null),
  emettreDevisSigne: vi.fn(),
  transactionDevisSigne: vi.fn(),
  devisConcernesPourEmission: vi.fn(async () => []),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => undefined) }));

import { approuverEmailAction } from "../../../src/server/actions/qualiopi/email-outbox";

const db = new PrismaClient();
const HASH = "b".repeat(64);
const dansUnAn = new Date(Date.now() + 365 * 86_400_000);
const creees: { devis: string[]; pieces: string[]; clients: string[]; outbox: string[] } = {
  devis: [],
  pieces: [],
  clients: [],
  outbox: [],
};

afterAll(async () => {
  try {
    await db.emailOutbox.deleteMany({ where: { id: { in: creees.outbox } } });
    await db.devis.deleteMany({ where: { id: { in: creees.devis } } });
    await db.documentGenere.deleteMany({ where: { id: { in: creees.pieces } } });
    await db.client.deleteMany({ where: { id: { in: creees.clients } } });
  } catch (e) {
    // Nettoyage au mieux : la base de CI est jetable.
    console.warn("[relance-version-remplacee] nettoyage incomplet", e);
  } finally {
    await db.$disconnect();
  }
});

describe("relance approuvée pendant la clôture de la version, Postgres réel (M1)", () => {
  it("la clôture commite pendant l'approbation : refus, aucun jeton, aucun courriel", async () => {
    const client = await db.client.create({
      data: {
        numero: "TEST-CLI-B3M1",
        raisonSociale: "Client test B3 M1",
        contactEmail: "client-b3m1@example.test",
      },
    });
    creees.clients.push(client.id);
    const piece = await db.documentGenere.create({
      data: {
        type: "devis",
        numero: "TEST-DOC-B3M1",
        clientId: client.id,
        hashSha256: HASH,
        suppressionPrevueAt: dansUnAn,
      },
    });
    creees.pieces.push(piece.id);
    const commun = {
      clientId: client.id,
      lignes: [],
      montantTotalHtCents: 100000,
      mentionTva: "TVA 20 %",
      dateValidite: dansUnAn,
    };
    const pdf = "documents/2026/devis/TEST-DOC-B3M1.pdf";
    const devis = await db.devis.create({
      data: {
        ...commun,
        numero: "TEST-DEV-B3M1",
        statut: "envoye",
        sentAt: new Date(),
        documentGenereId: piece.id,
        fichierPdfUrl: pdf,
      },
    });
    creees.devis.push(devis.id);
    const ligne = await db.emailOutbox.create({
      data: {
        template: "relance-devis-client",
        recipient: "client-b3m1@example.test",
        payload: {
          numero: "TEST-DEV-B3M1",
          lienSignatureALEnvoi: {
            v: 1,
            nature: "devis-renvoi",
            documentGenereId: piece.id,
            partie: "client",
            devisId: devis.id,
          },
        } as never,
        sujet: "Devis : un point ?",
        entityType: "Devis",
        entityId: devis.id,
        attachments: [{ filename: "TEST-DEV-B3M1.pdf", r2Key: pdf }] as never,
      },
    });
    creees.outbox.push(ligne.id);
    h.enqueueEmail.mockResolvedValue({ enqueued: true });

    let approbation: ReturnType<typeof approuverEmailAction> | undefined;
    await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT statut::text FROM devis WHERE id = ${devis.id}::uuid FOR NO KEY UPDATE`;
        await tx.devis.update({ where: { id: devis.id }, data: { statut: "expire" } });
        const suivante = await tx.devis.create({
          data: {
            ...commun,
            numero: "TEST-DEV-B3M1-V2",
            statut: "envoye",
            replacesDevisId: devis.id,
          },
        });
        creees.devis.unshift(suivante.id);
        approbation = approuverEmailAction({ id: ligne.id });
        // Laisse l'approbation aller jusqu'au verrou de ligne avant de commiter.
        await new Promise((r) => setTimeout(r, 1_500));
      },
      { timeout: 20_000 },
    );
    const resultat = await approbation!;

    expect("error" in resultat).toBe(true);
    expect(h.creerToken).not.toHaveBeenCalled();
    expect(h.enqueueEmail).not.toHaveBeenCalled();
  });
});
