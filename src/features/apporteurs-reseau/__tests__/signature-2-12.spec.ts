/**
 * Signature directe du contrat 2.12 par un NOUVEL apporteur (`signerContrat`), modèle `signature-2-11.spec.ts`.
 * Texte, empreinte et version sont les VRAIS ; seuls la base, R2, le PDF et les envois sont simulés.
 *
 * Mutations qui font rougir : signer 2.11 interrupteur 2.12 allumé ; archiver une autre version que celle du
 * texte ; accepter l'empreinte de la 2.11 lue avant l'allumage.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: false,
  allume2_12: false,
  lireDossierParLien: vi.fn(),
  enregistrerDeclarations: vi.fn(),
  envoyer: vi.fn(),
  uploadToR2: vi.fn(),
  updateMany: vi.fn(),
  findUnique: vi.fn(),
  rendreContratPdf: vi.fn(),
  alerter: vi.fn(),
}));

vi.mock("../interrupteur-contrat-2-11", async (orig) => ({
  ...(await orig<typeof import("../interrupteur-contrat-2-11")>()),
  contrat2_11Actif: () => h.allume,
}));
vi.mock("../interrupteur-contrat-2-12", () => ({
  contrat2_12Actif: () => h.allume2_12,
}));
vi.mock("../annuaire", () => ({ lireRegistre: vi.fn(), lireEntrepriseParSiren: vi.fn() }));
vi.mock("../alerte-telegram", () => ({
  alerterSignatureApporteur: (...a: unknown[]) => h.alerter(...a),
  alerterContresignature: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("../donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
  enregistrerDeclarations: (...a: unknown[]) => h.enregistrerDeclarations(...a),
}));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../documents-joints", () => ({ pieceContratDeLAccuse: async () => [] }));
vi.mock("../sortir-candidat-corbeille", () => ({ sortirCandidatDeLaCorbeille: vi.fn() }));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: (...a: unknown[]) => h.uploadToR2(...a),
  enteteObjetR2: vi.fn(),
  isR2Configured: () => true,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      updateMany: (...a: unknown[]) => h.updateMany(...a),
      findUnique: (...a: unknown[]) => h.findUnique(...a),
    },
  },
}));
vi.mock("../contrat-pdf", async (orig) => ({
  ...(await orig<typeof import("../contrat-pdf")>()),
  rendreContratPdf: (...a: unknown[]) => h.rendreContratPdf(...a),
}));

import { empreinte, texteDuContrat } from "../contrat-pdf";
import { CONTRAT_V2_11_MARKDOWN } from "../contrat-v2-11";
import { CONTRAT_V2_12_MARKDOWN } from "../contrat-v2-12";
import {
  CLES_ACCEPTATIONS,
  CLES_DECLARATIONS,
  LIBELLE_REFUS_SIGNATURE,
  signerContrat,
  valeursDuContrat,
  type SignatureApporteurJson,
} from "../signature";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
const MAINTENANT = new Date("2027-01-12T10:00:00Z");

function dossier(over: Record<string, unknown> = {}) {
  return {
    id: ID,
    statut: "dossier_en_cours",
    prenom: "Éloïse",
    nom: "Lefèvre",
    email: "e@exemple.fr",
    telephone: "0612345678",
    siren: "732829320",
    adresse: "1 rue des Alpes 38000 Grenoble",
    statutJuridique: "micro_entrepreneur",
    regimeTva: "franchise_293b",
    numeroTva: null,
    ibanSaisi: true,
    versionLien: 1,
    pieces: [
      { type: "identite", statut: "deposee" },
      { type: "rib", statut: "conforme" },
    ],
    ...over,
  };
}

const valeurs = () => valeursDuContrat(dossier() as never, MAINTENANT);
const texte211 = () => texteDuContrat(valeurs(), "2.11", CONTRAT_V2_11_MARKDOWN);
const texte212 = () => texteDuContrat(valeurs(), "2.12", CONTRAT_V2_12_MARKDOWN);

const entree = (empreinteLue: string) => ({
  apporteurId: ID,
  jeton: JETON,
  nomTape: "Éloïse Lefèvre",
  declarations: [...CLES_DECLARATIONS],
  acceptations: [...CLES_ACCEPTATIONS],
  ipHash: null,
  userAgent: null,
  empreinteLue,
  maintenant: MAINTENANT,
});

const ecrite = () =>
  (h.updateMany.mock.calls[0]![0] as { data: { signatureApporteur: SignatureApporteurJson } }).data
    .signatureApporteur;

beforeEach(() => {
  vi.clearAllMocks();
  h.allume = true;
  h.allume2_12 = true;
  h.lireDossierParLien.mockResolvedValue(dossier());
  h.rendreContratPdf.mockResolvedValue(Buffer.from("%PDF"));
  h.uploadToR2.mockResolvedValue({ key: "k" });
  h.updateMany.mockResolvedValue({ count: 1 });
  h.envoyer.mockResolvedValue("envoye");
  h.findUnique.mockResolvedValue({ declarations: {}, signatureApporteur: null });
});

describe("signature du contrat 2.12", () => {
  it("texte, version et empreinte archivés en 2.12, vérification bonne", async () => {
    const r = await signerContrat(entree(empreinte(texte212())));
    expect(r).toEqual({ ok: true, sha256: empreinte(texte212()) });
    const s = ecrite();
    expect(s.version).toBe("2.12");
    expect(s.texte).toBe(texte212());
    expect(s.texte).not.toContain("{{");
    expect(s.texteSha256).toBe(empreinte(texte212()));
    // La vérification de la contresignature : texte archivé, ou reconstruit depuis les valeurs.
    expect(empreinte(s.texte!)).toBe(s.texteSha256);
    const pdf = h.rendreContratPdf.mock.calls[0]![0] as { version?: string; texte: string };
    expect(pdf.version).toBe("2.12");
    expect(pdf.texte).toBe(texte212());
  });

  it("🔴 page lue en 2.11 au moment de l'allumage : refus propre, rien d'écrit", async () => {
    const r = await signerContrat(entree(empreinte(texte211())));
    expect(r).toEqual({
      ok: false,
      raison: "refus",
      message: LIBELLE_REFUS_SIGNATURE.texte_modifie,
    });
    expect(h.rendreContratPdf).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("2.12 éteinte : le nouvel apporteur signe toujours la 2.11", async () => {
    h.allume2_12 = false;
    const r = await signerContrat(entree(empreinte(texte211())));
    expect(r.ok).toBe(true);
    expect(ecrite().version).toBe("2.11");
  });
});
