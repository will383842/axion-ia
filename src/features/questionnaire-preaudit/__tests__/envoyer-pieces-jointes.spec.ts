/**
 * L'envoi du questionnaire avec fiches jointes : pièces exactes dans la file, refus AVANT toute
 * réservation, et l'essai part à l'adresse d'essai, jamais au client, sans rien écrire en base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));

const m = vi.hoisted(() => ({
  prisma: {
    questionnaireAvantAudit: { findUnique: vi.fn() },
  },
  enqueueEmail: vi.fn(),
  reserverEnvoi: vi.fn(),
  annulerEnvoi: vi.fn(),
  preparer: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("../serveur", () => ({
  reserverEnvoi: m.reserverEnvoi,
  annulerEnvoi: m.annulerEnvoi,
  urlPreaudit: (id: string) => `https://axion-ia.com/q/${id}`,
  urlArretRelances: (id: string) => `https://axion-ia.com/q/${id}/arret`,
}));
vi.mock("../gabarit-invitation", () => ({ resoudreTexte: vi.fn(async () => ({})) }));
vi.mock("../fiches-jointes", () => ({ preparerPiecesJointes: m.preparer }));

import { MessagePourWill } from "@/features/dossier-client/message-affichable";
import { envoyerEssaiInvitation, envoyerQuestionnaire } from "../envoyer";

const ID = "11111111-1111-4111-8111-111111111111";
const PIECES = [
  {
    filename: "axion-ia-com-audit.pdf",
    r2Key: "supports-client/v1/abc/audit.pdf",
    contentType: "application/pdf",
    taille: 1234,
    titre: "L'audit IA",
  },
  {
    filename: "axion-ia-com-journee-ia.pdf",
    r2Key: "supports-client/v1/abc/journee-ia.pdf",
    contentType: "application/pdf",
    taille: 4567,
    titre: "La Journée IA : l'affiche",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("QUESTIONNAIRE_AVANT_AUDIT_ENABLED", "true");
  vi.stubEnv("QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI", "essai@exemple.test");
  m.prisma.questionnaireAvantAudit.findUnique.mockResolvedValue({
    id: ID,
    clientId: null,
    rencontre: null,
  });
  m.reserverEnvoi.mockResolvedValue({ envoyeLe: null });
  m.enqueueEmail.mockResolvedValue({ enqueued: true });
  m.preparer.mockResolvedValue(PIECES);
});

describe("envoyerQuestionnaire avec fiches", () => {
  it("passe exactement filename, r2Key et contentType, et annonce titres et tailles dans le payload", async () => {
    const r = await envoyerQuestionnaire({
      questionnaireId: ID,
      destinataire: "dirigeant@exemple.test",
      prenom: "Camille",
      fiches: ["audit", "journee-ia"],
    });
    expect(r).toBe("envoye");
    expect(m.preparer).toHaveBeenCalledWith(["audit", "journee-ia"]);
    const [gabarit, a, , payload, options] = m.enqueueEmail.mock.calls[0]!;
    expect(gabarit).toBe("questionnaire-avant-audit");
    expect(a).toBe("dirigeant@exemple.test");
    expect(options.attachments).toEqual([
      {
        filename: "axion-ia-com-audit.pdf",
        r2Key: "supports-client/v1/abc/audit.pdf",
        contentType: "application/pdf",
      },
      {
        filename: "axion-ia-com-journee-ia.pdf",
        r2Key: "supports-client/v1/abc/journee-ia.pdf",
        contentType: "application/pdf",
      },
    ]);
    // Non facultatives : la pièce promise par l'e-mail doit partir avec lui.
    for (const pj of options.attachments) expect(pj).not.toHaveProperty("facultative");
    expect(payload.fichesJointes).toEqual([
      { titre: "L'audit IA", taille: 1234 },
      { titre: "La Journée IA : l'affiche", taille: 4567 },
    ]);
  });

  it("sans fiche : aucune pièce jointe et le module des fiches n'est pas appelé", async () => {
    await envoyerQuestionnaire({
      questionnaireId: ID,
      destinataire: "dirigeant@exemple.test",
      prenom: "",
      fiches: [],
    });
    expect(m.preparer).not.toHaveBeenCalled();
    const options = m.enqueueEmail.mock.calls[0]![4];
    expect(options).not.toHaveProperty("attachments");
    expect(m.enqueueEmail.mock.calls[0]![3]).not.toHaveProperty("fichesJointes");
  });

  it("refus des pièces (trop lourdes, R2 absent) : AUCUNE réservation, rien en file", async () => {
    m.preparer.mockRejectedValue(new MessagePourWill("Trop lourd."));
    await expect(
      envoyerQuestionnaire({
        questionnaireId: ID,
        destinataire: "dirigeant@exemple.test",
        prenom: "",
        fiches: ["audit"],
      }),
    ).rejects.toThrow("Trop lourd.");
    expect(m.reserverEnvoi).not.toHaveBeenCalled();
    expect(m.enqueueEmail).not.toHaveBeenCalled();
  });
});

describe("envoyerEssaiInvitation", () => {
  it("part à l'adresse d'essai, objet [TEST], mêmes pièces, jamais au client, sans base", async () => {
    await envoyerEssaiInvitation({
      questionnaireId: ID,
      prenom: "Camille",
      fiches: ["audit", "journee-ia"],
    });
    const [gabarit, a, , payload, options] = m.enqueueEmail.mock.calls[0]!;
    expect(gabarit).toBe("questionnaire-avant-audit");
    expect(a).toBe("essai@exemple.test");
    expect(options.sujetForce).toMatch(/^\[TEST\] /);
    expect(options.jobId).toMatch(new RegExp(`^preaudit-essai-${ID}-\\d+$`));
    expect(options.attachments).toHaveLength(2);
    expect(payload.fichesJointes).toHaveLength(2);
    // Le lien d'un essai est celui de l'essai (il n'écrit rien à l'ouverture).
    expect(payload.lien).toMatch(/essai=1/);
    // Aucune écriture : ni réservation, ni lecture du client, ni annulation.
    expect(m.reserverEnvoi).not.toHaveBeenCalled();
    expect(m.annulerEnvoi).not.toHaveBeenCalled();
    expect(m.prisma.questionnaireAvantAudit.findUnique).not.toHaveBeenCalled();
  });

  it("sans adresse d'essai : refus, rien en file", async () => {
    vi.stubEnv("QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI", "");
    await expect(envoyerEssaiInvitation({ questionnaireId: ID, prenom: "" })).rejects.toThrow(
      /adresse de test/,
    );
    expect(m.enqueueEmail).not.toHaveBeenCalled();
  });
});
