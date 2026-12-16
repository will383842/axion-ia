/**
 * « VOIR EN TANT QUE » — décision de Will (N1, 2026-12-11) : sur un apporteur RÉEL, la signature du
 * contrat et la réponse à un avenant (accepter ou décliner, avenant 2.8 et avenant « page ») sont
 * INTERDITES en emprunt, même après « Agir comme lui ».
 *
 * On appelle les VRAIES fonctions de décision (`signerContrat`, `deciderAvenant`,
 * `deciderAvenantPage`). La garde (`signatureInterditeEnEmprunt`, testée pour elle-même dans
 * `verification.spec.ts`) est doublée ; on vérifie ici qu'elle est consultée AVANT toute lecture,
 * que le message est clair, que rien n'est lu ni écrit, et que le lien d'un apporteur ne la consulte
 * jamais.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  interdite: vi.fn(async (..._a: unknown[]) => true),
  lireDossier: vi.fn(async (..._a: unknown[]) => null),
  ecritures: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../verification", () => ({ signatureInterditeEnEmprunt: m.interdite }));
vi.mock("../../donnees", () => ({
  lireDossierParLien: m.lireDossier,
  enregistrerDeclarations: m.ecritures,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () =>
        new Proxy(
          {},
          {
            get: () => m.ecritures,
          },
        ),
    },
  ),
}));
vi.mock("@/lib/r2-storage", () => ({ uploadToR2: m.ecritures }));
vi.mock("../../envois", () => ({ envoyer: m.ecritures }));
vi.mock("../../alerte-telegram", () => ({ alerterSignatureApporteur: m.ecritures }));
vi.mock("../../annuaire", () => ({ lireRegistre: m.ecritures }));
vi.mock("../../avenant/depot", () => ({
  AvenantErreur: class extends Error {},
  changerStatut: m.ecritures,
  lireAvenantEnregistre: m.ecritures,
}));
vi.mock("../../avenant/acceptation-pdf", () => ({ rendreAvenantPdf: m.ecritures }));
vi.mock("../../avenant/pieces", () => ({ poserContratAccepte: m.ecritures }));
vi.mock("@/server/equipe/interrupteurs", () => ({}));
vi.mock("../../resiliation", () => ({ lireResiliationEnCours: m.ecritures }));
vi.mock("../../retrait", () => ({ retraitDe: m.ecritures }));
vi.mock("../../interrupteur-rendez-vous", () => ({ validationParRendezVousActive: m.ecritures }));

import { deciderAvenantPage } from "../../avenant-page/acceptation";
import { LIBELLE_REFUS_AVENANT_PAGE } from "../../avenant-page/regles";
import { deciderAvenant } from "../../avenant/acceptation";
import { signerContrat } from "../../signature";
import { JETON_EMPRUNT } from "../jeton-emprunt";
import { MESSAGE_SIGNATURE_EMPRUNT } from "../message-signature";

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON_REEL = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
const commun = { ipHash: "h", userAgent: "navigateur", empreinteLue: "ab".repeat(32) };

const signer = (jeton: string) =>
  signerContrat({
    apporteurId: A,
    jeton,
    nomTape: "Camille Durand",
    declarations: [],
    acceptations: [],
    ...commun,
  });
const avenant = (jeton: string, decision: "accepte" | "decline") =>
  deciderAvenant({ apporteurId: A, jeton, decision, cases: [], ...commun });
const avenantPage = (jeton: string, decision: "accepte" | "decline") =>
  deciderAvenantPage({ apporteurId: A, jeton, decision, cases: [], ...commun });

beforeEach(() => {
  m.interdite.mockReset().mockResolvedValue(true);
  m.lireDossier.mockReset().mockResolvedValue(null);
  m.ecritures.mockReset();
});

describe("apporteur RÉEL en emprunt (même « Agir comme lui ») : signature et avenants interdits", () => {
  it("signer le contrat : refus clair, rien lu, rien écrit", async () => {
    expect(await signer(JETON_EMPRUNT)).toEqual({
      ok: false,
      raison: "refus",
      message: MESSAGE_SIGNATURE_EMPRUNT,
    });
    expect(m.interdite).toHaveBeenCalledWith(A, "signature_contrat");
    expect(m.lireDossier).not.toHaveBeenCalled();
    expect(m.ecritures).not.toHaveBeenCalled();
  });

  it.each(["accepte", "decline"] as const)(
    "avenant 2.8, %s : refus clair, rien écrit",
    async (d) => {
      expect(await avenant(JETON_EMPRUNT, d)).toEqual({
        ok: false,
        raison: "refus",
        message: MESSAGE_SIGNATURE_EMPRUNT,
      });
      expect(m.interdite).toHaveBeenCalledWith(A, "avenant");
      expect(m.lireDossier).not.toHaveBeenCalled();
      expect(m.ecritures).not.toHaveBeenCalled();
    },
  );

  it.each(["accepte", "decline"] as const)(
    "avenant « page », %s : refus avec un code de la liste fermée, rien écrit",
    async (d) => {
      expect(await avenantPage(JETON_EMPRUNT, d)).toEqual({
        ok: false,
        raison: "refus",
        message: LIBELLE_REFUS_AVENANT_PAGE.signature_emprunt,
      });
      expect(LIBELLE_REFUS_AVENANT_PAGE.signature_emprunt).toBe(MESSAGE_SIGNATURE_EMPRUNT);
      expect(m.interdite).toHaveBeenCalledWith(A, "avenant_page");
      expect(m.lireDossier).not.toHaveBeenCalled();
      expect(m.ecritures).not.toHaveBeenCalled();
    },
  );

  it("le message dit pourquoi et ce qu'il faut faire", () => {
    expect(MESSAGE_SIGNATURE_EMPRUNT).toContain("voir en tant que");
    expect(MESSAGE_SIGNATURE_EMPRUNT).toContain("son propre lien");
    expect(MESSAGE_SIGNATURE_EMPRUNT).toContain("Rien n'a été enregistré");
  });
});

describe("contre-témoins", () => {
  it("dossier d'ESSAI en emprunt (garde → permis) : le parcours normal reprend (lecture du lien)", async () => {
    m.interdite.mockResolvedValue(false);
    expect(await signer(JETON_EMPRUNT)).toMatchObject({ ok: false, raison: "introuvable" });
    expect(m.lireDossier).toHaveBeenCalledWith(A, JETON_EMPRUNT);
    expect(await avenant(JETON_EMPRUNT, "accepte")).toMatchObject({ raison: "introuvable" });
    expect(await avenantPage(JETON_EMPRUNT, "accepte")).toMatchObject({ raison: "introuvable" });
  });

  it("le lien personnel d'un apporteur ne consulte JAMAIS la garde de l'emprunt", async () => {
    await signer(JETON_REEL);
    await avenant(JETON_REEL, "accepte");
    await avenantPage(JETON_REEL, "decline");
    expect(m.interdite).not.toHaveBeenCalled();
    expect(m.lireDossier).toHaveBeenCalledTimes(3);
  });
});
