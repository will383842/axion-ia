/**
 * B3-S1 — valider un e-mail de devis (avec ou sans lien) exige l'accès aux échanges,
 * comme son aperçu.
 * La vraie garde `exigerAccesEchanges` tourne : seule la session est simulée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "00000000-0000-4000-8000-000000000001";

const h = vi.hoisted(() => ({
  role: { v: "editor" as string },
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  envoyer: vi.fn(),
  log: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: h.role.v } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: h.role.v }),
  logQualiopiActivity: (...a: unknown[]) => h.log(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { emailOutbox: { findUnique: h.findUnique, updateMany: h.updateMany } },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(),
  sonderEnvoiOutboxAvecLien: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/lien-a-l-envoi", () => ({
  CLE_MARQUEUR: "lienSignatureALEnvoi",
  EnvoiOccupe: class extends Error {},
  envoyerAvecLienALEnvoi: (...a: unknown[]) => h.envoyer(...a),
}));

import { approuverEmailAction } from "../email-outbox";

const LIEN = "https://exemple.test/fr/portail/signer/JETON-FICTIF";
const MARQUEUR = { lienSignatureALEnvoi: { v: 1, nature: "devis-renvoi" } };

const ligne = (template: string, payload: Record<string, unknown>) => ({
  id: ID,
  template,
  recipient: "destinataire@exemple.test",
  locale: "fr",
  payload,
  sujet: "Objet",
  statut: "a_valider",
  clientId: null,
  entityType: "Devis",
  entityId: "devis-1",
  attachments: null,
});

const DEVIS: [string, Record<string, unknown>][] = [
  ["devis-envoi", {}],
  ["relance-devis-client", {}],
  ["devis-envoi", MARQUEUR],
  ["devis-envoi", { signatureUrl: LIEN }],
  ["relance-devis-client", MARQUEUR],
  ["relance-devis-client", { signatureUrl: LIEN }],
  // Posé « à valider » sans marqueur (`confirmation-commande.ts`) : montants et devis signé joint.
  ["devis-commande-confirmation", {}],
];

beforeEach(() => {
  vi.clearAllMocks();
  h.updateMany.mockResolvedValue({ count: 1 });
  h.envoyer.mockResolvedValue({ type: "enfile", res: { enqueued: true } });
});

describe("B3-S1 — accès aux échanges pour un e-mail de devis", () => {
  for (const role of ["editor", "secretaire", "responsable_qualite"]) {
    it.each(DEVIS)(`refuse %s %o au rôle ${role}, sans rien écrire`, async (t, p) => {
      h.role.v = role;
      h.findUnique.mockResolvedValue(ligne(t, p));
      const r = await approuverEmailAction({ id: ID });
      expect(r).toEqual({ error: expect.stringContaining("validation d'un e-mail de devis") });
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.envoyer).not.toHaveBeenCalled();
      expect(h.log).not.toHaveBeenCalled();
    });
  }

  for (const role of ["super_admin", "admin"]) {
    it.each(DEVIS)(`accorde %s %o au rôle ${role}`, async (t, p) => {
      h.role.v = role;
      h.findUnique.mockResolvedValue(ligne(t, p));
      const r = await approuverEmailAction({ id: ID });
      expect(r).toEqual({ data: { id: ID, envoye: true } });
      expect(h.envoyer).toHaveBeenCalledTimes(1);
    });
  }

  it.each([
    ["convention-envoi", { signatureUrl: LIEN }],
    ["contact-confirmed", {}],
  ])("%s garde la règle actuelle (rôle qui écrit)", async (t, p) => {
    h.role.v = "editor";
    h.findUnique.mockResolvedValue(ligne(t, p));
    const r = await approuverEmailAction({ id: ID });
    expect(r).toEqual({ data: { id: ID, envoye: true } });
  });
});

describe("I2-3 — e-mail de suivi d'un rendez-vous (texte tiré du compte rendu)", () => {
  for (const role of ["editor", "secretaire", "responsable_qualite"]) {
    it(`refuse au rôle ${role}, sans rien écrire`, async () => {
      h.role.v = role;
      h.findUnique.mockResolvedValue(ligne("visio-email-suivi", {}));
      const r = await approuverEmailAction({ id: ID });
      expect(r).toEqual({
        error: expect.stringContaining("validation d'un e-mail de suivi de rendez-vous"),
      });
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.envoyer).not.toHaveBeenCalled();
      expect(h.log).not.toHaveBeenCalled();
    });
  }

  it.each(["super_admin", "admin"])("accorde au rôle %s", async (role) => {
    h.role.v = role;
    h.findUnique.mockResolvedValue(ligne("visio-email-suivi", {}));
    expect(await approuverEmailAction({ id: ID })).toEqual({ data: { id: ID, envoye: true } });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
});
