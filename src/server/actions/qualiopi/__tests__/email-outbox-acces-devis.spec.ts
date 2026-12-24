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
  reglage: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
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
  prisma: {
    emailOutbox: { findUnique: h.findUnique, updateMany: h.updateMany },
    emailAutomationSetting: h.reglage,
  },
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

import {
  approuverEmailAction,
  definirReglageEmailAction,
  refuserEmailAction,
  supprimerReglageEmailAction,
} from "../email-outbox";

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

const HORS = ["editor", "secretaire", "responsable_qualite"];
const DEDANS = ["super_admin", "admin"];
const GARDES = [
  "devis-envoi",
  "relance-devis-client",
  "devis-commande-confirmation",
  "visio-email-suivi",
  "piece-exemplaire-signe",
];

describe("remise d'un exemplaire signé : validation gardée", () => {
  it.each(HORS)("refuse au rôle %s, sans rien écrire", async (role) => {
    h.role.v = role;
    h.findUnique.mockResolvedValue(ligne("piece-exemplaire-signe", {}));
    expect(await approuverEmailAction({ id: ID })).toEqual({
      error: expect.stringContaining("remise d'un exemplaire signé"),
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it.each(DEDANS)("accorde au rôle %s", async (role) => {
    h.role.v = role;
    h.findUnique.mockResolvedValue(ligne("piece-exemplaire-signe", {}));
    expect(await approuverEmailAction({ id: ID })).toEqual({ data: { id: ID, envoye: true } });
  });
});

describe("refus d'un e-mail réservé", () => {
  for (const role of HORS) {
    it.each(GARDES)(`%s : refusé au rôle ${role}, sans rien écrire`, async (t) => {
      h.role.v = role;
      h.findUnique.mockResolvedValue(ligne(t, {}));
      const r = await refuserEmailAction({ id: ID, motif: "non" });
      expect(r).toEqual({ error: expect.stringContaining("Le refus d'un e-mail") });
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.log).not.toHaveBeenCalled();
    });
  }

  it.each(DEDANS)("accorde au rôle %s", async (role) => {
    h.role.v = role;
    for (const t of GARDES) {
      h.findUnique.mockResolvedValue(ligne(t, {}));
      expect(await refuserEmailAction({ id: ID, motif: "non" })).toEqual({
        data: { id: ID, jetonsRevoques: 0 },
      });
    }
  });

  it("gabarit formateur indépendant : réservé au super-admin", async () => {
    h.findUnique.mockResolvedValue(ligne("formateur-issue-non-retenu", {}));
    for (const role of ["admin", ...HORS]) {
      h.role.v = role;
      expect(await refuserEmailAction({ id: ID, motif: "non" })).toEqual({
        error: expect.stringContaining("super-admin"),
      });
    }
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("un e-mail ordinaire garde la règle actuelle", async () => {
    h.role.v = "editor";
    h.findUnique.mockResolvedValue(ligne("contact-confirmed", {}));
    expect(await refuserEmailAction({ id: ID, motif: "non" })).toMatchObject({ data: { id: ID } });
  });
});

describe("réglages d'envoi : pas de contournement de l'approbation", () => {
  const ID_REGLE = "00000000-0000-4000-8000-000000000002";
  beforeEach(() => {
    h.reglage.findFirst.mockResolvedValue(null);
    h.reglage.create.mockResolvedValue({ id: ID_REGLE });
    h.reglage.delete.mockResolvedValue({});
  });
  const poser = (template: string | null, mode: "auto" | "validation") =>
    definirReglageEmailAction({ scope: "global", template, mode });
  const retirer = (template: string | null, mode: "auto" | "validation") => {
    h.reglage.findUnique.mockResolvedValue({ template, mode });
    return supprimerReglageEmailAction({ id: ID_REGLE });
  };

  it.each(HORS)("%s : ni poser ni retirer une règle qui touche un e-mail réservé", async (role) => {
    h.role.v = role;
    const refus = { error: expect.stringContaining("réservé") };
    for (const t of GARDES) {
      expect(await poser(t, "auto")).toEqual(refus);
      expect(await poser(t, "validation")).toEqual(refus);
      expect(await retirer(t, "validation")).toEqual(refus);
    }
    expect(await poser(null, "auto")).toEqual(refus);
    expect(await retirer(null, "validation")).toEqual(refus);
    expect(h.reglage.create).not.toHaveBeenCalled();
    expect(h.reglage.update).not.toHaveBeenCalled();
    expect(h.reglage.delete).not.toHaveBeenCalled();
  });

  it.each(HORS)("%s : les autres règles restent permises", async (role) => {
    h.role.v = role;
    const ok = { data: { id: ID_REGLE } };
    expect(await poser("contact-confirmed", "auto")).toEqual(ok);
    expect(await poser(null, "validation")).toEqual(ok);
    expect(await retirer(null, "auto")).toEqual(ok);
    expect(await retirer("contact-confirmed", "validation")).toEqual(ok);
  });

  it.each(DEDANS)("%s : pose et retire tout", async (role) => {
    h.role.v = role;
    const ok = { data: { id: ID_REGLE } };
    expect(await poser("devis-envoi", "auto")).toEqual(ok);
    expect(await poser(null, "auto")).toEqual(ok);
    expect(await retirer("piece-exemplaire-signe", "validation")).toEqual(ok);
    expect(await retirer(null, "validation")).toEqual(ok);
  });
});
