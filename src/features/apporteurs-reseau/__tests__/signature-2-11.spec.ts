/**
 * Signature directe du contrat 2.11 par un NOUVEL apporteur (`signerContrat`). Le texte, son empreinte et la version
 * sont les VRAIS (`texteDuContrat`, `CONTRAT_V2_11_MARKDOWN`) ; seuls la base, R2, le PDF et les envois sont simulés.
 *
 * Mutations qui font rougir : signer 2.9 interrupteur allumé ; écrire « 2.9 » dans la preuve d'un texte 2.11 ; ne pas
 * passer la version au certificat ; relire la version ailleurs que côté serveur (bascule entre l'affichage et le
 * clic acceptée) ; faire passer en 2.11 un dossier déjà signé en 2.9 ; lire la base interrupteur éteint.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: false,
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
import {
  CLES_ACCEPTATIONS,
  CLES_DECLARATIONS,
  LIBELLE_REFUS_SIGNATURE,
  signerContrat,
  valeursDuContrat,
  type SignatureApporteurJson,
} from "../signature";
import { lireVersionASigner } from "../version-a-signer-lecture";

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
const texte29 = () => texteDuContrat(valeurs());
const texte211 = () => texteDuContrat(valeurs(), "2.11", CONTRAT_V2_11_MARKDOWN);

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

/** Les lectures de `signatureApporteur` faites pour choisir la version. */
const lecturesDeVersion = () =>
  h.findUnique.mock.calls.filter(
    (c) => (c[0] as { select?: Record<string, unknown> }).select?.signatureApporteur,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.allume = false;
  h.lireDossierParLien.mockResolvedValue(dossier());
  h.rendreContratPdf.mockResolvedValue(Buffer.from("%PDF"));
  h.uploadToR2.mockResolvedValue({ key: "k" });
  h.updateMany.mockResolvedValue({ count: 1 });
  h.envoyer.mockResolvedValue("envoye");
  h.findUnique.mockResolvedValue({ declarations: {}, signatureApporteur: null });
});

describe("textes 2.9 et 2.11", () => {
  it("les deux textes remplis diffèrent : l'empreinte lue désigne UNE version", () => {
    expect(texte29()).not.toBe(texte211());
    expect(empreinte(texte29())).not.toBe(empreinte(texte211()));
    expect(texte211()).not.toContain("{{");
  });
});

describe("interrupteur éteint : strictement comme avant", () => {
  it("signe la 2.9, sans version passée au PDF, sans lecture de plus en base", async () => {
    const r = await signerContrat(entree(empreinte(texte29())));
    expect(r.ok).toBe(true);
    expect(ecrite().version).toBe("2.9");
    expect(ecrite().texte).toBe(texte29());
    expect(h.rendreContratPdf.mock.calls[0]![0]).not.toHaveProperty("version");
    expect(lecturesDeVersion()).toHaveLength(0);
    expect(await lireVersionASigner(ID)).toEqual({ version: "2.9" });
    expect(lecturesDeVersion()).toHaveLength(0);
  });

  it("une page qui affichait la 2.11 ne fait rien signer", async () => {
    const r = await signerContrat(entree(empreinte(texte211())));
    expect(r).toEqual({
      ok: false,
      raison: "refus",
      message: LIBELLE_REFUS_SIGNATURE.texte_modifie,
    });
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});

describe("interrupteur allumé : un nouvel apporteur signe la 2.11", () => {
  it("texte, empreinte, preuve, PDF et clé R2 de la 2.11", async () => {
    h.allume = true;
    const r = await signerContrat(entree(empreinte(texte211())));
    expect(r).toEqual({ ok: true, sha256: empreinte(texte211()) });
    const s = ecrite();
    expect(s.version).toBe("2.11");
    expect(s.texte).toBe(texte211());
    expect(s.texteSha256).toBe(empreinte(texte211()));
    const pdf = h.rendreContratPdf.mock.calls[0]![0] as { version?: string; texte: string };
    expect(pdf.version).toBe("2.11");
    expect(pdf.texte).toBe(texte211());
    expect(h.uploadToR2.mock.calls[0]![0]).toBe(
      `apporteurs/${ID}/contrat-v2-apporteur-${empreinte(texte211()).slice(0, 8)}.pdf`,
    );
    expect(lecturesDeVersion()).toHaveLength(1);
  });

  it("🔴 bascule pendant la lecture (page en 2.9, clic en 2.11) : refus clair, rien d'écrit", async () => {
    h.allume = true;
    const r = await signerContrat(entree(empreinte(texte29())));
    expect(r).toEqual({
      ok: false,
      raison: "refus",
      message: LIBELLE_REFUS_SIGNATURE.texte_modifie,
    });
    expect(LIBELLE_REFUS_SIGNATURE.texte_modifie).toContain("relisez-le");
    expect(h.rendreContratPdf).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("🔴 dossier déjà signé en 2.9 (renvoyé « à compléter ») : il resigne la 2.9", async () => {
    h.allume = true;
    h.lireDossierParLien.mockResolvedValue(dossier({ statut: "a_completer" }));
    h.findUnique.mockResolvedValue({ declarations: {}, signatureApporteur: { version: "2.9" } });
    const refuse = await signerContrat(entree(empreinte(texte211())));
    expect(refuse.ok).toBe(false);
    expect(h.updateMany).not.toHaveBeenCalled();
    const r = await signerContrat(entree(empreinte(texte29())));
    expect(r.ok).toBe(true);
    expect(ecrite().version).toBe("2.9");
    expect(h.rendreContratPdf.mock.calls[0]![0]).not.toHaveProperty("version");
  });

  it("dossier signé en 2.9 et en attente de contresignature : rien ne se signe", async () => {
    h.allume = true;
    h.lireDossierParLien.mockResolvedValue(dossier({ statut: "a_verifier" }));
    h.findUnique.mockResolvedValue({ declarations: {}, signatureApporteur: { version: "2.9" } });
    const r = await signerContrat(entree(empreinte(texte211())));
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_SIGNATURE.non_modifiable });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("double clic : une seule écriture, une seule alerte", async () => {
    h.allume = true;
    h.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const [a, b] = await Promise.all([
      signerContrat(entree(empreinte(texte211()))),
      signerContrat(entree(empreinte(texte211()))),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(h.alerter).toHaveBeenCalledTimes(1);
    expect(
      h.envoyer.mock.calls.filter(
        (c) => (c[0] as { gabarit: string }).gabarit === "apporteur-dossier-a-verifier",
      ),
    ).toHaveLength(1);
  });

  it("toutes les cases restent exigées en 2.11 (la case facultative n'en fait pas partie)", async () => {
    h.allume = true;
    const r = await signerContrat({
      ...entree(empreinte(texte211())),
      acceptations: CLES_ACCEPTATIONS.slice(1),
    });
    expect(r).toMatchObject({ ok: false, message: LIBELLE_REFUS_SIGNATURE.cases });
    const sansCaseFacultative = await signerContrat({
      ...entree(empreinte(texte211())),
      pageProvisoire: null,
    });
    expect(sansCaseFacultative.ok).toBe(true);
  });
});
