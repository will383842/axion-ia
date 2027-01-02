/**
 * Tests — Server Actions Portail stagiaire (AGENT B — T14).
 *
 * Strategie :
 *   - Mock @/lib/prisma, @/server/actions/qualiopi/_guards
 *   - Mock services AGENT A (portail-service, cookie, rgpd-service, satisfaction-service)
 *   - Mock @/lib/pii-crypto (encryptPii)
 *   - Verifie : accederPortail, quitterPortail, soumettreSatisfaction,
 *               declarerHandicap, demanderExport/Suppression RGPD,
 *               genererPortailAcces (admin), revoquerPortailAcces (admin)
 */

import { describe, it, expect, vi, beforeEach, assert } from "vitest";

// ─────────────────────────────────────────────────────────────────────────────
// Mocks declares AVANT tout import des modules testes
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainee: { update: vi.fn(), findUnique: vi.fn() },
    questionnaire: { findUnique: vi.fn() },
  },
}));

// 🔴 Mocké EXPRÈS, et pas laissé à l'écart. L'ouverture d'un accès envoie
// désormais le lien ; sans ce mock, l'appel réel échouait, le `catch` fail-soft
// l'absorbait, et les tests passaient au vert sur un envoi qui n'avait pas lieu
// — c'est-à-dire exactement le défaut qu'on vient de corriger, reproduit dans
// la suite de tests.
// ⚠️ Le mock doit rendre la MEME forme que la vraie fonction :
// `enqueueEmail` ne lève pas quand la mise en file échoue, elle rend
// `{ enqueued: boolean }`. Un `vi.fn()` nu rendait `undefined`, et l'action
// qui lit désormais ce drapeau (`D5-3-01`) tombait dans son propre fail-soft :
// la suite testait un chemin d'ERREUR en croyant tester le chemin nominal.
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn().mockResolvedValue({ enqueued: true }),
}));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-uuid-1" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  logQualiopiActivity: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/qualiopi/portail/portail-service", () => ({
  creerAcces: vi.fn(),
  verifierToken: vi.fn(),
  revoquerAcces: vi.fn(),
}));

vi.mock("@/server/qualiopi/portail/cookie", () => ({
  setPortailCookie: vi.fn().mockResolvedValue(undefined),
  getPortailToken: vi.fn(),
  clearPortailCookie: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/qualiopi/portail/session-portail", () => ({
  fermerSessionPortail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/server/qualiopi/portail/rgpd-service", () => ({
  creerDemandeRgpd: vi.fn(),
}));

vi.mock("@/server/qualiopi/satisfaction/satisfaction-service", () => ({
  soumettreReponses: vi.fn(),
}));

// `declarerHandicapAction` porte désormais un limiteur (relecture sécurité
// #1103). Sans ce doublon, le VRAI compteur tourne ici, sur un Redis simulé :
// ce fichier appelle l'action quatre fois, et l'une d'elles finissait refusée —
// un rouge qui ne dit rien du sujet testé. Ce fichier ne garde pas le limiteur
// (c'est `declaration-besoin-sans-handicap.spec.ts` qui le fait) : il déclare
// simplement qu'il laisse passer.
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1, remaining: 4 })),
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: vi.fn((v: string) => `enc:v1:${v}`),
  decryptPii: vi.fn((v: string) => v),
  // Doublon COMPLET : `portail.ts` refuse d'écrire ce qui n'est pas chiffré.
  // Un doublon partiel fait échouer le fichier entier, pas seulement le cas.
  isEncryptedPii: (v: unknown) => typeof v === "string" && v.startsWith("enc:"),
  PII_DECRYPT_PLACEHOLDER: "[encrypted — key missing]",
}));

// ─────────────────────────────────────────────────────────────────────────────
// Imports (apres mocks)
// ─────────────────────────────────────────────────────────────────────────────

import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import {
  creerAcces,
  verifierToken,
  revoquerAcces,
} from "@/server/qualiopi/portail/portail-service";
import { getPortailToken, clearPortailCookie } from "@/server/qualiopi/portail/cookie";
import { creerDemandeRgpd } from "@/server/qualiopi/portail/rgpd-service";
import { fermerSessionPortail } from "@/server/qualiopi/portail/session-portail";
import { enqueueEmail } from "@/server/queue/queues";
import { soumettreReponses } from "@/server/qualiopi/satisfaction/satisfaction-service";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import {
  quitterPortailAction,
  soumettreSatisfactionPortailAction,
  declarerHandicapAction,
  demanderExportRgpdAction,
  demanderSuppressionRgpdAction,
  genererPortailAccesAction,
  revoquerPortailAccesAction,
} from "@/server/actions/qualiopi/portail";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers types
// ─────────────────────────────────────────────────────────────────────────────

function mockCall<T>(fn: ReturnType<typeof vi.fn>, callIndex = 0): T {
  const call = fn.mock.calls[callIndex];
  assert(call !== undefined, `mockCall: aucun appel a l'index ${callIndex}`);
  return call[0] as T;
}

const mockRequireAdminWrite = requireAdminWrite as ReturnType<typeof vi.fn>;
const mockLogActivity = logQualiopiActivity as ReturnType<typeof vi.fn>;
const mockCreerAcces = creerAcces as ReturnType<typeof vi.fn>;
const mockVerifierToken = verifierToken as ReturnType<typeof vi.fn>;
const mockRevoquerAcces = revoquerAcces as ReturnType<typeof vi.fn>;
const mockGetPortailToken = getPortailToken as ReturnType<typeof vi.fn>;
const mockClearPortailCookie = clearPortailCookie as ReturnType<typeof vi.fn>;
const mockCreerDemandeRgpd = creerDemandeRgpd as ReturnType<typeof vi.fn>;
const mockSoumettreReponses = soumettreReponses as ReturnType<typeof vi.fn>;
const mockEncryptPii = encryptPii as ReturnType<typeof vi.fn>;
const mockPrisma = prisma as unknown as {
  trainee: { update: ReturnType<typeof vi.fn> };
  questionnaire: { findUnique: ReturnType<typeof vi.fn> };
};

const TRAINEE_UUID = "550e8400-e29b-41d4-a716-446655440001";
const ACCES_UUID = "550e8400-e29b-41d4-a716-446655440002";
const VALID_TOKEN = "a".repeat(64);
// 🔴 `D4-5-S1` — le questionnaire se désigne par son identifiant.
// ⚠️ `VALID_TOKEN` reste un JETON : c'est celui de l'ACCÈS au portail
// (`accederPortailAction`), qui lui est bien un sésame et le reste.
const QUEST_ID = "11111111-2222-4333-8444-555555555555";
const EXPIRES_FUTURE = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 2026-08-25 — les tests d'`accederPortailAction` ont été RETIRÉS avec elle.
//
// Cette Server Action échangeait un token portail contre le cookie de session
// SANS le rate-limit anti-brute-force que porte la route `portail/acces/[token]`.
// Elle n'avait aucun appelant de production : un second chemin d'entrée, non
// protégé, ouvert en HTTP par le `"use server"` du fichier.
//
// La propriété qui la remplace — « un seul chemin pose le cookie de session » —
// est gardée par `src/server/actions/qualiopi/__tests__/un-seul-chemin-vers-le-cookie-portail.spec.ts`.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// quitterPortailAction
// ─────────────────────────────────────────────────────────────────────────────

describe("quitterPortailAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("appelle clearPortailCookie et retourne { data: { ok: true } }", async () => {
    const result = await quitterPortailAction();

    expect(mockClearPortailCookie).toHaveBeenCalledOnce();
    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.ok).toBe(true);
  });

  it("ferme la session côté serveur avant d'effacer le cookie (REFONTE-524)", async () => {
    mockGetPortailToken.mockResolvedValue("s.session");
    await quitterPortailAction();

    expect(fermerSessionPortail).toHaveBeenCalledWith("s.session");
    expect(vi.mocked(fermerSessionPortail).mock.invocationCallOrder[0]).toBeLessThan(
      mockClearPortailCookie.mock.invocationCallOrder[0] as number,
    );
  });

  it("sans cookie : rien à fermer, le cookie est quand même effacé", async () => {
    mockGetPortailToken.mockResolvedValue(null);
    await quitterPortailAction();

    expect(fermerSessionPortail).not.toHaveBeenCalled();
    expect(mockClearPortailCookie).toHaveBeenCalledOnce();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// soumettreSatisfactionPortailAction
// ─────────────────────────────────────────────────────────────────────────────

describe("soumettreSatisfactionPortailAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPortailToken.mockResolvedValue(VALID_TOKEN);
    mockVerifierToken.mockResolvedValue({ traineeId: TRAINEE_UUID });
    mockSoumettreReponses.mockResolvedValue({ id: "quest-repondu-1" });
    // A-01 : questionnaire appartient au stagiaire connecté par défaut
    mockPrisma.questionnaire.findUnique.mockResolvedValue({
      enrollment: { traineeId: TRAINEE_UUID },
    });
  });

  it("retourne { data: { id } } pour des reponses valides", async () => {
    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "oui" },
    });

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.id).toBe("quest-repondu-1");
  });

  it("Lot L08 — questionnaire v2 : seules les réponses du contenu sont stockées", async () => {
    mockPrisma.questionnaire.findUnique.mockResolvedValue({
      type: "satisfaction_chaud",
      version: { version: 2 },
      enrollment: { traineeId: TRAINEE_UUID },
    });
    await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { noteContenu: 4, acquisParObjectif: { A: 3 }, intrus: "x" },
      noteGlobale: 4,
    });
    const call = mockCall<{ reponses: Record<string, unknown> }>(mockSoumettreReponses);
    expect(call.reponses).toEqual({ noteContenu: 4, acquisParObjectif: { A: 3 } });
  });

  it("Lot L08 — questionnaire sans version : réponses transmises telles quelles (inchangé)", async () => {
    mockPrisma.questionnaire.findUnique.mockResolvedValue({
      type: "satisfaction_chaud",
      version: null,
      enrollment: { traineeId: TRAINEE_UUID },
    });
    await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { commentaire: "ok", libre: 1 },
    });
    const call = mockCall<{ reponses: Record<string, unknown> }>(mockSoumettreReponses);
    expect(call.reponses).toEqual({ commentaire: "ok", libre: 1 });
  });

  it("transmet noteGlobale a soumettreReponses si fourni", async () => {
    await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "satisfait" },
      noteGlobale: 5,
    });

    expect(mockSoumettreReponses).toHaveBeenCalledOnce();
    const call = mockCall<{ noteGlobale: number }>(mockSoumettreReponses);
    expect(call.noteGlobale).toBe(5);
  });

  it("ne transmet pas noteGlobale si absent (exactOptionalPropertyTypes)", async () => {
    await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "oui" },
    });

    const call = mockCall<Record<string, unknown>>(mockSoumettreReponses);
    expect("noteGlobale" in call).toBe(false);
  });

  it("retourne { error } si cookie portail absent", async () => {
    mockGetPortailToken.mockResolvedValue(null);

    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: {},
    });

    expect("error" in result).toBe(true);
    expect(mockSoumettreReponses).not.toHaveBeenCalled();
  });

  it("retourne { error } si token cookie invalide (session expiree)", async () => {
    mockVerifierToken.mockResolvedValue(null);

    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: {},
    });

    expect("error" in result).toBe(true);
  });

  it("retourne { error } si soumettreReponses retourne null", async () => {
    mockSoumettreReponses.mockResolvedValue(null);

    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "oui" },
    });

    expect("error" in result).toBe(true);
  });

  it("retourne { error } si noteGlobale hors plage (6)", async () => {
    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: {},
      noteGlobale: 6,
    });

    expect("error" in result).toBe(true);
    if (!("error" in result)) return;
    expect(result.error).toBe("Données invalides");
  });

  // A-01 (IDOR) — vérification propriété questionnaire
  it("A-01 : retourne { error } si le questionnaire appartient a un autre stagiaire (IDOR)", async () => {
    const autreTraineeId = "550e8400-e29b-41d4-a716-000000000099";
    mockPrisma.questionnaire.findUnique.mockResolvedValue({
      enrollment: { traineeId: autreTraineeId },
    });

    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "oui" },
    });

    expect("error" in result).toBe(true);
    if (!("error" in result)) return;
    expect(result.error).toMatch(/non autorisé|introuvable/i);
    expect(mockSoumettreReponses).not.toHaveBeenCalled();
  });

  it("A-01 : retourne { error } si le questionnaire est introuvable en DB", async () => {
    mockPrisma.questionnaire.findUnique.mockResolvedValue(null);

    const result = await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "oui" },
    });

    expect("error" in result).toBe(true);
    expect(mockSoumettreReponses).not.toHaveBeenCalled();
  });

  it("A-01 : appelle soumettreReponses si le questionnaire appartient bien au stagiaire connecté", async () => {
    // Le beforeEach configure questionnaire.traineeId === TRAINEE_UUID
    await soumettreSatisfactionPortailAction({
      questionnaireId: QUEST_ID,
      reponses: { q1: "ok" },
    });

    expect(mockSoumettreReponses).toHaveBeenCalledOnce();
  });

  // 🔴 D6 (relecture #1095) — le oui/non du besoin d'adaptation ne se vérifiait
  // que dans le navigateur. Un ancien formulaire en cache (case à cocher)
  // enverrait `false` pour une question jamais lue.
  describe("positionnement — le besoin d'adaptation se répond, côté SERVEUR aussi", () => {
    beforeEach(() => {
      mockPrisma.questionnaire.findUnique.mockResolvedValue({
        type: "positionnement",
        enrollment: { traineeId: TRAINEE_UUID },
      });
    });

    it("refuse un positionnement sans réponse explicite — même un `false` d'ancien formulaire", async () => {
      for (const reponses of [
        { attentes: "x" },
        { attentes: "x", besoinAdaptation: false },
        { attentes: "x", besoinAdaptationRepondu: true },
        { attentes: "x", besoinAdaptation: "non", besoinAdaptationRepondu: true },
      ]) {
        const result = await soumettreSatisfactionPortailAction({
          questionnaireId: QUEST_ID,
          reponses,
        });
        expect(result).toEqual({ error: expect.stringContaining("oui ou non") });
      }
      expect(mockSoumettreReponses).not.toHaveBeenCalled();
    });

    it("accepte un « non » explicite, et n'écrit PAS le marqueur en base", async () => {
      const result = await soumettreSatisfactionPortailAction({
        questionnaireId: QUEST_ID,
        reponses: { attentes: "x", besoinAdaptation: false, besoinAdaptationRepondu: true },
      });
      expect("data" in result).toBe(true);
      const call = mockCall<{ reponses: Record<string, unknown> }>(mockSoumettreReponses);
      expect(call.reponses).toEqual({ attentes: "x", besoinAdaptation: false });
    });

    it("une satisfaction n'est pas concernée", async () => {
      mockPrisma.questionnaire.findUnique.mockResolvedValue({
        type: "satisfaction_chaud",
        enrollment: { traineeId: TRAINEE_UUID },
      });
      const result = await soumettreSatisfactionPortailAction({
        questionnaireId: QUEST_ID,
        reponses: { q1: "oui" },
      });
      expect("data" in result).toBe(true);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// declarerHandicapAction
// ─────────────────────────────────────────────────────────────────────────────

describe("declarerHandicapAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPortailToken.mockResolvedValue(VALID_TOKEN);
    mockVerifierToken.mockResolvedValue({ traineeId: TRAINEE_UUID });
    mockPrisma.trainee.update.mockResolvedValue({});
    mockEncryptPii.mockImplementation((v: string) => `enc:v1:${v}`);
  });

  it("retourne { data: { ok: true } } et chiffre le besoin", async () => {
    const result = await declarerHandicapAction({ besoin: "Besoin sous-titrage" });

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.ok).toBe(true);
    expect(mockEncryptPii).toHaveBeenCalledOnce();
  });

  it("appelle prisma.trainee.update avec situationHandicap=true et handicapDetailsChiffre", async () => {
    await declarerHandicapAction({ besoin: "Besoin adapt" });

    expect(mockPrisma.trainee.update).toHaveBeenCalledOnce();
    const call = mockCall<{
      where: { id: string };
      data: { situationHandicap: boolean; handicapDetailsChiffre: string };
    }>(mockPrisma.trainee.update);
    expect(call.where.id).toBe(TRAINEE_UUID);
    expect(call.data.situationHandicap).toBe(true);
    expect(call.data.handicapDetailsChiffre).toBe("enc:v1:Besoin adapt");
  });

  it("retourne { error } si cookie portail absent", async () => {
    mockGetPortailToken.mockResolvedValue(null);

    const result = await declarerHandicapAction({ besoin: "test" });

    expect("error" in result).toBe(true);
    expect(mockPrisma.trainee.update).not.toHaveBeenCalled();
  });

  it("retourne { error } si besoin est vide (Zod min(1))", async () => {
    const result = await declarerHandicapAction({ besoin: "" });

    expect("error" in result).toBe(true);
    expect(mockPrisma.trainee.update).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// demanderExportRgpdAction
// ─────────────────────────────────────────────────────────────────────────────

describe("demanderExportRgpdAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPortailToken.mockResolvedValue(VALID_TOKEN);
    mockVerifierToken.mockResolvedValue({ traineeId: TRAINEE_UUID });
    mockCreerDemandeRgpd.mockResolvedValue({
      id: "rgpd-export-1",
      type: "export",
      demandeAt: new Date(),
    });
  });

  it("retourne { data: { id } } et cree une demande export", async () => {
    const result = await demanderExportRgpdAction();

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.id).toBe("rgpd-export-1");
    expect(mockCreerDemandeRgpd).toHaveBeenCalledOnce();
    const call = mockCall<[string, string]>(mockCreerDemandeRgpd);
    expect(call).toBe(TRAINEE_UUID); // premier argument
  });

  it("passe le type 'export' a creerDemandeRgpd", async () => {
    await demanderExportRgpdAction();

    const callArgs = mockCreerDemandeRgpd.mock.calls[0] as [string, string];
    expect(callArgs[1]).toBe("export");
  });

  it("retourne { error } si cookie portail absent", async () => {
    mockGetPortailToken.mockResolvedValue(null);

    const result = await demanderExportRgpdAction();

    expect("error" in result).toBe(true);
    expect(mockCreerDemandeRgpd).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// demanderSuppressionRgpdAction
// ─────────────────────────────────────────────────────────────────────────────

describe("demanderSuppressionRgpdAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPortailToken.mockResolvedValue(VALID_TOKEN);
    mockVerifierToken.mockResolvedValue({ traineeId: TRAINEE_UUID });
    mockCreerDemandeRgpd.mockResolvedValue({
      id: "rgpd-supp-1",
      type: "suppression",
      demandeAt: new Date(),
    });
  });

  it("retourne { data: { id } } et cree une demande suppression", async () => {
    const result = await demanderSuppressionRgpdAction();

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.id).toBe("rgpd-supp-1");
  });

  it("passe le type 'suppression' a creerDemandeRgpd", async () => {
    await demanderSuppressionRgpdAction();

    const callArgs = mockCreerDemandeRgpd.mock.calls[0] as [string, string];
    expect(callArgs[1]).toBe("suppression");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// genererPortailAccesAction (ADMIN)
// ─────────────────────────────────────────────────────────────────────────────

describe("genererPortailAccesAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminWrite.mockResolvedValue({ userId: "admin-uuid-1" });
    mockLogActivity.mockResolvedValue(undefined);
    mockCreerAcces.mockResolvedValue({
      id: ACCES_UUID,
      token: VALID_TOKEN,
      expiresAt: EXPIRES_FUTURE,
    });
  });

  // ─── 🔴 L'ENVOI — il n'existait pas ───────────────────────────────────────
  //
  // `creerAcces` créait le jeton, journalisait, rendait l'URL. Rien ne partait.
  // Et la fiche session affichait « Accès actif — expire le … » : vrai en base,
  // faux pour la personne, qui n'avait jamais rien reçu.

  it.each([
    [undefined, 90],
    [7, 7],
  ])("l'e-mail annonce la durée de l'accès créé (%s → %i jours)", async (saisie, jours) => {
    (prisma.trainee.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      email: "stagiaire@exemple.test",
      prenom: "Camille",
      nom: "Essai",
    });

    await genererPortailAccesAction({
      traineeId: "11111111-1111-4111-8111-111111111111",
      ...(saisie === undefined ? {} : { joursValidite: saisie }),
    });

    expect(mockCreerAcces).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", jours);
    const charge = (enqueueEmail as ReturnType<typeof vi.fn>).mock.calls[0]?.[3];
    expect(charge).toMatchObject({ joursValidite: jours });
  });

  it("🔴 envoie le lien au stagiaire — c'est tout le défaut", async () => {
    (prisma.trainee.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      email: "simone@example.invalid",
      nom: "Blanc",
      prenom: "Simone",
    });

    const r = await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    expect(enqueueEmail, "aucun e-mail n'a été enfilé").toHaveBeenCalledTimes(1);
    const appel = (enqueueEmail as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      string,
      string,
      Record<string, unknown>,
    ];
    expect(appel[0]).toBe("qualiopi-portail-acces");
    expect(appel[1]).toBe("simone@example.invalid");
    expect("data" in r && r.data.envoyeAuStagiaire).toBe(true);
  });

  it("🔴 le message dit que l'ORGANISME a ouvert l'accès, pas le stagiaire", async () => {
    // Sans ce drapeau, le gabarit dit « vous avez demandé un nouveau lien […]
    // vous pouvez ignorer cet email » à quelqu'un qui n'a rien demandé —
    // exactement le défaut corrigé le 15/08 sur le positionnement.
    (prisma.trainee.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      email: "simone@example.invalid",
      nom: "Blanc",
      prenom: "Simone",
    });

    await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    const payload = (enqueueEmail as ReturnType<typeof vi.fn>).mock.calls[0]?.[3] as Record<
      string,
      unknown
    >;
    expect(payload["ouvertParOrganisme"]).toBe(true);
  });

  it("l'envoi est FAIL-SOFT : l'accès survit à un e-mail qui ne part pas", async () => {
    // Perdre l'accès parce que la file d'e-mails est indisponible serait pire
    // que devoir transmettre le lien à la main. Mais l'appelant doit SAVOIR.
    (prisma.trainee.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      email: "simone@example.invalid",
      nom: "Blanc",
      prenom: "Simone",
    });
    (enqueueEmail as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("redis down"));

    const r = await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    expect("data" in r, "l'accès a été perdu à cause de l'e-mail").toBe(true);
    if (!("data" in r)) return;
    expect(r.data.token).toBe(VALID_TOKEN);
    expect(r.data.envoyeAuStagiaire, "l'écran croirait le lien transmis").toBe(false);
  });

  it("retourne { data: { id, token, url, expiresAt } } pour un traineeId valide", async () => {
    const result = await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.id).toBe(ACCES_UUID);
    expect(result.data.token).toBe(VALID_TOKEN);
    expect(result.data.url).toContain(VALID_TOKEN);
    expect(result.data.expiresAt).toBeInstanceOf(Date);
  });

  it("appelle creerAcces avec le traineeId et 90 j par defaut", async () => {
    await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    expect(mockCreerAcces).toHaveBeenCalledOnce();
    const callArgs = mockCreerAcces.mock.calls[0] as [string, number | undefined];
    expect(callArgs[0]).toBe(TRAINEE_UUID);
  });

  it("passe joursValidite personnalise a creerAcces", async () => {
    await genererPortailAccesAction({ traineeId: TRAINEE_UUID, joursValidite: 30 });

    const callArgs = mockCreerAcces.mock.calls[0] as [string, number];
    expect(callArgs[1]).toBe(30);
  });

  it("logge l'activite admin avec la bonne action", async () => {
    await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    expect(mockLogActivity).toHaveBeenCalledOnce();
    const logCall = mockCall<{ action: string; targetType: string; targetId: string }>(
      mockLogActivity,
    );
    expect(logCall.action).toBe("qualiopi.portail.generer_acces");
    expect(logCall.targetType).toBe("PortailAcces");
    expect(logCall.targetId).toBe(ACCES_UUID);
  });

  it("retourne { error } si traineeId n'est pas un UUID", async () => {
    const result = await genererPortailAccesAction({ traineeId: "pas-uuid" });

    expect("error" in result).toBe(true);
    expect(mockCreerAcces).not.toHaveBeenCalled();
  });

  it("L'URL contient /portail/acces/ et le token", async () => {
    const result = await genererPortailAccesAction({ traineeId: TRAINEE_UUID });

    if (!("data" in result)) return;
    expect(result.data.url).toMatch(/portail\/acces\//);
    expect(result.data.url).toContain(VALID_TOKEN);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// revoquerPortailAccesAction (ADMIN)
// ─────────────────────────────────────────────────────────────────────────────

describe("revoquerPortailAccesAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminWrite.mockResolvedValue({ userId: "admin-uuid-1" });
    mockLogActivity.mockResolvedValue(undefined);
    mockRevoquerAcces.mockResolvedValue({ liens: 2, sessions: 3 });
  });

  it("retourne { data: { id } } sur succes", async () => {
    const result = await revoquerPortailAccesAction({ id: ACCES_UUID });

    expect("data" in result).toBe(true);
    if (!("data" in result)) return;
    expect(result.data.id).toBe(ACCES_UUID);
  });

  it("appelle revoquerAcces avec l'id", async () => {
    await revoquerPortailAccesAction({ id: ACCES_UUID });

    expect(mockRevoquerAcces).toHaveBeenCalledOnce();
    expect(mockRevoquerAcces).toHaveBeenCalledWith(ACCES_UUID);
  });

  it("logge l'activite admin avec la bonne action", async () => {
    await revoquerPortailAccesAction({ id: ACCES_UUID });

    expect(mockLogActivity).toHaveBeenCalledOnce();
    const logCall = mockCall<{ action: string }>(mockLogActivity);
    expect(logCall.action).toBe("qualiopi.portail.revoquer_acces");
  });

  it("journalise les liens et les sessions séparément", async () => {
    await revoquerPortailAccesAction({ id: ACCES_UUID });

    const logCall = mockCall<{ changes: unknown }>(mockLogActivity);
    expect(logCall.changes).toEqual({ revoked: true, nbAccesRevoques: 2, nbSessionsFermees: 3 });
  });

  it("retourne { error } si id n'est pas un UUID", async () => {
    const result = await revoquerPortailAccesAction({ id: "pas-uuid" });

    expect("error" in result).toBe(true);
    expect(mockRevoquerAcces).not.toHaveBeenCalled();
  });
});
