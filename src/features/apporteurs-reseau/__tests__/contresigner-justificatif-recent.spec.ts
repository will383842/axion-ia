import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Décision de Will (04/12) : un justificatif d'immatriculation (Kbis, extrait RNE ou avis INSEE)
// jugé Conforme il y a 90 jours au plus permet la contresignature quand le registre n'est pas à jour.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  registre: vi.fn(),
  appFindUnique: vi.fn(),
  appUpdate: vi.fn(),
  appUpdateMany: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  journal: vi.fn(),
  pieces: vi.fn(),
}));

vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
  lireRegistre: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("../alerte-telegram", () => ({ alerterContresignature: vi.fn() }));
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
      update: (...a: unknown[]) => h.appUpdate(...a),
      updateMany: (...a: unknown[]) => h.appUpdateMany(...a),
    },
    pieceApporteur: { findMany: (...a: unknown[]) => h.pieces(...a) },
    activityLog: { create: (...a: unknown[]) => h.journal(...a) },
  },
}));

import { apercuDecision, appliquerDecision } from "../verification";
import { libelleMotifKbis } from "../regles-kbis";
import { NOM_A_CONFIRMER_SANS_REGISTRE } from "../preuve-immatriculation";
import { JUSTIFICATIF_RECENT_JOURS, preuveRecenteDe } from "../preuve-immatriculation";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ADMIN = "11111111-2222-4333-8444-555566667777";
const MARQUEUR = {
  _registre_indisponible: "2026-12-01T10:00:00.000Z",
  _registre_raison: "indisponible",
};

const OK = (over: Record<string, unknown> = {}) => ({
  ok: true,
  entreprise: {
    siren: "732829320",
    active: true,
    francaise: true,
    naf: "7022Z",
    personnes: [{ nom: "MARTIN", prenoms: "CLAIRE", qualite: "Gérant" }],
    dirigeantsSocietes: 0,
    ...over,
  },
});

const PIECE_ID = "AB12CD34-0000-4000-8000-00000000AAAA";
const joursAvant = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);
// Le filtre de la requête (statut, type, remplacée) est celui de Prisma : le mock rend ce que la
// base rendrait ; la règle des 90 jours, elle, est celle du code.
function piece(over: Record<string, unknown> = {}) {
  return {
    id: PIECE_ID,
    type: "immatriculation",
    statut: "conforme",
    verifieeAt: joursAvant(10),
    ...over,
  };
}

function dossier(statutKbis: string | null, declarations: Record<string, string> = MARQUEUR) {
  return {
    id: ID,
    statut: "a_verifier",
    versionLien: 1,
    prenom: "Claire",
    nom: "Martin",
    email: "claire@exemple.fr",
    siren: "732829320",
    declarations,
    pieces: [
      { type: "identite", statut: "conforme" },
      { type: "rib", statut: "conforme" },
      ...(statutKbis ? [{ type: "immatriculation", statut: statutKbis }] : []),
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.registre.mockResolvedValue(OK({ active: false }));
  h.lireDossier.mockResolvedValue(dossier("conforme", {}));
  h.pieces.mockResolvedValue([piece()]);
  h.appFindUnique.mockResolvedValue({
    signatureApporteur: {
      nomTape: "Claire Martin",
      signeAt: "2026-10-05T10:00:00.000Z",
      texteSha256: sha(TEXTE),
      texte: TEXTE,
      valeurs: {},
    },
    declarations: MARQUEUR,
  });
});

const refusSansEcriture = () => {
  expect(h.appUpdateMany).not.toHaveBeenCalled();
  expect(h.envoyer).not.toHaveBeenCalled();
};
const CASE = { nomVerifie: true, kbisVerifie: true, acteurId: ADMIN };

describe("preuve d'immatriculation récente", () => {
  it("pièce Conforme de 10 jours + registre cessé : contresigné, tracé « justificatif »", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.journal).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "apporteur_reseau.contresignature_preuve",
        changes: { preuveActivite: "justificatif", pieceId: PIECE_ID.toLowerCase() },
      }),
    });
  });

  it("registre introuvable : passe aussi", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "introuvable" });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
  });

  it("registre indisponible : passe aussi", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
  });

  it("la case du nom est exigée : sans elle, refus, rien d'écrit", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, {
      kbisVerifie: true,
      acteurId: ADMIN,
    });
    expect(r).toEqual({ ok: false, message: NOM_A_CONFIRMER_SANS_REGISTRE });
    refusSansEcriture();
  });

  it("(1) sans la case Kbis : refus, rien d'écrit", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, {
      nomVerifie: true,
      acteurId: ADMIN,
    });
    expect(r).toEqual({ ok: false, message: libelleMotifKbis("case_a_cocher") });
    refusSansEcriture();
  });

  it("(2) nomVerifie + kbisVerifie : contresigné, sans trace de nom ni « sur Kbis »", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
    const actions = h.journal.mock.calls.map(
      (c) => (c[0] as { data: { action: string } }).data.action,
    );
    expect(actions).toContain("apporteur_reseau.contresignature_preuve");
    expect(actions).not.toContain("apporteur_reseau.nom_registre_confirme");
    expect(actions).not.toContain("apporteur_reseau.contresignature_sur_kbis");
  });

  it("(3) SIREN changé après le jugement : la pièce n'est plus Conforme, plus de preuve → refus", async () => {
    // Après enregistrerActivite, la pièce est redevenue « déposée » : la requête ne la rend plus.
    h.pieces.mockResolvedValue([]);
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: false });
    refusSansEcriture();
  });

  it("(4) la requête ne demande que les pièces de CET apporteur, conformes, courantes", async () => {
    await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(h.pieces).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          apporteurId: ID,
          type: "immatriculation",
          statut: "conforme",
          remplaceeAt: null,
          purgeeAt: null,
          verifieeAt: { not: null },
        }),
      }),
    );
  });

  it("l'aperçu porte la ligne « registre public pas encore à jour » et la case du nom", async () => {
    const r = (await apercuDecision(ID, "contresigner", null)) as {
      ok: boolean;
      registrePasAJour?: string;
      alerteNom?: string;
    };
    expect(r.ok).toBe(true);
    expect(r.registrePasAJour).toMatch(
      /^Registre public pas encore à jour : contresignature sur le justificatif d'immatriculation jugé Conforme le \d{1,2} \S+ \d{4}\.$/,
    );
    expect(r.alerteNom).toContain("J'ai vérifié : cette personne");
  });

  it.each([
    ["en attente", []],
    ["rejetée (à retransmettre)", []],
    ["validée il y a 91 jours", [piece({ verifieeAt: joursAvant(JUSTIFICATIF_RECENT_JOURS + 1) })]],
    ["sans date de validation", [piece({ verifieeAt: null })]],
    ["sans pièce", []],
  ])("pièce %s : refus, avec le conseil", async (_n, lues) => {
    h.pieces.mockResolvedValue(lues);
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain(
      "jugez « Conforme » son justificatif d'immatriculation (Kbis, extrait RNE ou avis INSEE)",
    );
    refusSansEcriture();
  });

  it("une pièce en attente ou rejetée n'est jamais une preuve (garde pure)", () => {
    const base = { id: "x", type: "immatriculation", verifieeAt: joursAvant(1) };
    expect(preuveRecenteDe([{ ...base, statut: "deposee" }], new Date())).toBeNull();
    expect(preuveRecenteDe([{ ...base, statut: "a_retransmettre" }], new Date())).toBeNull();
    expect(preuveRecenteDe([{ ...base, statut: "conforme", type: "rib" }], new Date())).toBeNull();
    expect(preuveRecenteDe([{ ...base, statut: "conforme" }], new Date())).not.toBeNull();
  });

  it("90 jours exactement passent, 91 non (garde pure)", () => {
    const maintenant = new Date("2026-12-04T10:00:00Z");
    const p = (j: number) => ({
      id: "x",
      type: "immatriculation",
      statut: "conforme",
      verifieeAt: new Date(maintenant.getTime() - j * 24 * 3600 * 1000),
    });
    expect(preuveRecenteDe([p(90)], maintenant)).not.toBeNull();
    expect(preuveRecenteDe([p(91)], maintenant)).toBeNull();
  });

  it("SIREN invalide, même avec pièce récente : refus", async () => {
    h.lireDossier.mockResolvedValue({ ...dossier("conforme", {}), siren: "123" });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: false });
    refusSansEcriture();
  });

  it("SIREN d'Axion, même avec pièce récente : refus", async () => {
    const { IDENTITE_LEGALE } = await import("@/lib/identite-legale-ssot");
    h.lireDossier.mockResolvedValue({ ...dossier("conforme", {}), siren: IDENTITE_LEGALE.siren });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: false });
    refusSansEcriture();
  });

  it("cessée ET NAF exclu : refus malgré la pièce récente", async () => {
    h.registre.mockResolvedValue(OK({ active: false, naf: "6910Z" }));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: false });
    refusSansEcriture();
  });

  it("registre actif : trace « registre », aucune lecture de pièce", async () => {
    h.registre.mockResolvedValue(OK());
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { acteurId: ADMIN });
    expect(r).toMatchObject({ ok: true });
    expect(h.pieces).not.toHaveBeenCalled();
    expect(h.journal).toHaveBeenCalledWith({
      data: expect.objectContaining({ changes: { preuveActivite: "registre" } }),
    });
  });
});
