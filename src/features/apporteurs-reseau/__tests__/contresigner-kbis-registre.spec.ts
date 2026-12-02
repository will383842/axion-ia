import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// (Copie des mocks de contresigner-nom-registre.) Décision de Will (10/10) : un nom de contrat qui ne correspond à personne au registre ne
// BLOQUE pas la contresignature, mais l'aperçu l'affiche et l'envoi exige la case cochée
// (revérifiée au serveur), tracée au journal d'activité. Tout le serveur est remplacé.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  registre: vi.fn(),
  appFindUnique: vi.fn(),
  appUpdateMany: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  journal: vi.fn(),
  alerteContresignature: vi.fn(),
}));

vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
  lireRegistre: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("../alerte-telegram", () => ({
  alerterContresignature: (...a: unknown[]) => h.alerteContresignature(...a),
}));
vi.mock("../apercu-envoi", () => ({
  apercu: vi.fn(async () => ({ sujet: "s", html: "<p/>", destinataire: "x" })),
}));
vi.mock("../envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
  avecTexteLibre: (payload: Record<string, unknown>) => payload,
}));
vi.mock("../donnees", () => ({
  lireDossier: (...a: unknown[]) => h.lireDossier(...a),
  purgerContenuPieces: vi.fn(),
}));
const TEXTE = "CONTRAT signé";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
vi.mock("../contrat-pdf", async () => {
  const { createHash } = await import("node:crypto");
  return {
    texteDuContrat: vi.fn(),
    empreinte: (t: string) => createHash("sha256").update(t).digest("hex"),
    rendreContratPdf: vi.fn(async () => Buffer.from("%PDF")),
  };
});
vi.mock("@/lib/r2-storage", () => ({
  deleteFromR2: vi.fn(),
  getObjectBufferR2: vi.fn(),
  isR2Configured: () => true,
  uploadToR2: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: (...a: unknown[]) => h.appFindUnique(...a),
      updateMany: (...a: unknown[]) => h.appUpdateMany(...a),
    },
    pieceApporteur: { findMany: vi.fn().mockResolvedValue([]) },
    activityLog: { create: (...a: unknown[]) => h.journal(...a) },
  },
}));

import { apercuDecision, appliquerDecision, KBIS_A_CONFIRMER } from "../verification";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ADMIN = "11111111-2222-4333-8444-555566667777";

const MARQUEUR = { _registre_indisponible: "2026-11-01T10:00:00.000Z" };
const KBIS_CONFORME = { type: "immatriculation", statut: "conforme" };
const BLOCAGE_KBIS =
  "Registre indisponible : contresignature impossible tant que l'extrait Kbis n'est pas reçu et jugé conforme. Cliquez « Demander les pièces ».";

const dossier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "a_verifier",
  versionLien: 1,
  prenom: "Claire",
  nom: "Martin",
  email: "claire@exemple.fr",
  siren: "732829320",
  declarations: MARQUEUR,
  pieces: [{ type: "identite", statut: "conforme" }],
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.appFindUnique.mockResolvedValue({
    signatureApporteur: {
      nomTape: "Claire Martin",
      signeAt: "2026-10-05T10:00:00.000Z",
      texteSha256: sha(TEXTE),
      texte: TEXTE,
      valeurs: {},
    },
  });
});

describe("registre indisponible, aucun Kbis conforme", () => {
  it.each([
    ["indisponible", BLOCAGE_KBIS],
    ["introuvable", "introuvable au registre public"],
  ])("%s : contresignature impossible", async (raison, attendu) => {
    h.lireDossier.mockResolvedValue(dossier());
    h.registre.mockResolvedValue({ ok: false, raison });
    const apercu = await apercuDecision(ID, "contresigner", null);
    const applique = await appliquerDecision(ID, "contresigner", null, undefined, {
      kbisVerifie: true,
    });
    for (const r of [apercu, applique]) {
      expect(r).toMatchObject({ ok: false });
      expect((r as { message: string }).message).toContain(attendu);
    }
    expect(h.appUpdateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("un Kbis seulement déposé (non jugé) ne suffit pas", async () => {
    h.lireDossier.mockResolvedValue(
      dossier({ pieces: [{ type: "immatriculation", statut: "deposee" }] }),
    );
    h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
    expect(await apercuDecision(ID, "contresigner", null)).toEqual({
      ok: false,
      message: BLOCAGE_KBIS,
    });
  });
});

describe("Kbis conforme, registre toujours muet", () => {
  beforeEach(() => {
    h.lireDossier.mockResolvedValue(dossier({ pieces: [KBIS_CONFORME] }));
    h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
  });

  it("l'aperçu porte alerteKbis", async () => {
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.alerteKbis).toMatch(/Kbis/);
  });

  it("case non cochée : refus, rien n'est contresigné", async () => {
    const r = await appliquerDecision(ID, "contresigner", null);
    expect(r).toEqual({ ok: false, message: KBIS_A_CONFIRMER });
    expect(h.appUpdateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("case cochée : contresigné et tracé", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, {
      kbisVerifie: true,
      acteurId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.journal).toHaveBeenCalledWith({
      data: expect.objectContaining({
        adminUserId: ADMIN,
        action: "apporteur_reseau.kbis_verifie",
        targetId: ID,
      }),
    });
  });

  it("introuvable, Kbis conforme et case cochée : refuse", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "introuvable" });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain("introuvable au registre public");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.appUpdateMany).not.toHaveBeenCalled();
  });
});

describe("les refus qui restent, Kbis conforme et case cochée", () => {
  const confirme = { kbisVerifie: true };
  it("entreprise cessée", async () => {
    h.lireDossier.mockResolvedValue(dossier({ pieces: [KBIS_CONFORME] }));
    h.registre.mockResolvedValue({
      ok: true,
      entreprise: { siren: "732829320", active: false, personnes: [], dirigeantsSocietes: 0 },
    });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, confirme);
    expect(r.ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("SIREN invalide", async () => {
    h.lireDossier.mockResolvedValue(dossier({ pieces: [KBIS_CONFORME], siren: "123456789" }));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, confirme);
    expect(r.ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("SIREN d'Axion", async () => {
    const { IDENTITE_LEGALE } = await import("@/lib/identite-legale-ssot");
    h.lireDossier.mockResolvedValue(
      dossier({ pieces: [KBIS_CONFORME], siren: IDENTITE_LEGALE.siren }),
    );
    const r = await appliquerDecision(ID, "contresigner", null, undefined, confirme);
    expect(r.ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("le registre répond OK malgré le marqueur", () => {
  it("pas de Kbis exigé, pas de case, et l'admission est rejouée", async () => {
    h.lireDossier.mockResolvedValue(dossier());
    h.registre.mockResolvedValue({
      ok: true,
      entreprise: {
        siren: "732829320",
        active: true,
        francaise: true,
        naf: "62.01Z",
        personnes: [{ nom: "MARTIN", prenoms: "CLAIRE", qualite: null }],
        dirigeantsSocietes: 0,
      },
    });
    const a = await apercuDecision(ID, "contresigner", null);
    expect(a.ok && a.alerteKbis).toBeFalsy();
    expect(await appliquerDecision(ID, "contresigner", null)).toMatchObject({ ok: true });
  });

  it("profession exclue au registre : refusé malgré tout", async () => {
    h.lireDossier.mockResolvedValue(dossier());
    h.registre.mockResolvedValue({
      ok: true,
      entreprise: {
        siren: "732829320",
        active: true,
        francaise: true,
        naf: "69.10Z",
        personnes: [],
        dirigeantsSocietes: 0,
      },
    });
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r.ok).toBe(false);
  });
});
