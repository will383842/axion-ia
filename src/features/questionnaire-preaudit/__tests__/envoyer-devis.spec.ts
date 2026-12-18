/**
 * L'envoi du questionnaire AVEC devis : le bloc et les PDF de devis arrivent dans le MÊME e-mail, et
 * l'essai n'écrit rien (lien factice `#apercu`, aucun appel au service d'envoi réel).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));

const m = vi.hoisted(() => ({
  prisma: { questionnaireAvantAudit: { findUnique: vi.fn() } },
  enqueueEmail: vi.fn(),
  reserverEnvoi: vi.fn(),
  annulerEnvoi: vi.fn(),
  envoyerAvecDevis: vi.fn(),
  blocsDevisApercu: vi.fn(),
  pdfApercuDevis: vi.fn(),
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
vi.mock("../devis-joints", async () => ({
  idsDevisValides: (l: string[]) => l,
  envoyerAvecDevis: m.envoyerAvecDevis,
  blocsDevisApercu: m.blocsDevisApercu,
  pdfApercuDevis: m.pdfApercuDevis,
}));

import { envoyerEssaiInvitation, envoyerQuestionnaire } from "../envoyer";

const ID = "11111111-1111-4111-8111-111111111111";
const CLIENT = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("QUESTIONNAIRE_AVANT_AUDIT_ENABLED", "true");
  vi.stubEnv("QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI", "essai@exemple.test");
  m.prisma.questionnaireAvantAudit.findUnique.mockResolvedValue({
    id: ID,
    clientId: CLIENT,
    rencontre: null,
  });
  m.reserverEnvoi.mockResolvedValue({ envoyeLe: null });
  m.enqueueEmail.mockResolvedValue({ enqueued: true });
});

describe("envoyerQuestionnaire avec devis", () => {
  it("un seul e-mail : le bloc et les PDF de devis passent par le service d'envoi réel", async () => {
    m.envoyerAvecDevis.mockImplementation(async (a) => {
      const resultat = await a.enfiler(
        [
          {
            numero: "DEV-A",
            montantTtcCents: 120000,
            lien: "https://axion-ia.com/fr/portail/signer/t",
          },
        ],
        [
          {
            filename: "DEV-A.pdf",
            r2Key: "documents/2026/devis/D.pdf",
            contentType: "application/pdf",
            taille: 10,
          },
        ],
      );
      return { resultat, envoyes: [] };
    });
    const r = await envoyerQuestionnaire({
      questionnaireId: ID,
      destinataire: "dirigeant@exemple.test",
      prenom: "Camille",
      devis: ["a"],
    });
    expect(r).toBe("envoye");
    expect(m.envoyerAvecDevis).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: CLIENT, ids: ["a"] }),
    );
    expect(m.enqueueEmail).toHaveBeenCalledTimes(1);
    const [, , , payload, options] = m.enqueueEmail.mock.calls[0]!;
    expect(payload.devisASigner).toEqual([
      {
        numero: "DEV-A",
        montantTtcCents: 120000,
        lien: "https://axion-ia.com/fr/portail/signer/t",
      },
    ]);
    expect(options.attachments).toEqual([
      {
        filename: "DEV-A.pdf",
        r2Key: "documents/2026/devis/D.pdf",
        contentType: "application/pdf",
      },
    ]);
  });

  it("le service refuse : l'envoi réservé est annulé et l'erreur remonte", async () => {
    m.envoyerAvecDevis.mockRejectedValue(new Error("refus"));
    await expect(
      envoyerQuestionnaire({
        questionnaireId: ID,
        destinataire: "dirigeant@exemple.test",
        prenom: "C",
        devis: ["a"],
      }),
    ).rejects.toThrow("refus");
    expect(m.annulerEnvoi).toHaveBeenCalledTimes(1);
    expect(m.enqueueEmail).not.toHaveBeenCalled();
  });

  it("sans devis : le service d'envoi réel n'est jamais appelé", async () => {
    await envoyerQuestionnaire({
      questionnaireId: ID,
      destinataire: "d@exemple.test",
      prenom: "C",
    });
    expect(m.envoyerAvecDevis).not.toHaveBeenCalled();
    expect(m.enqueueEmail.mock.calls[0]![3].devisASigner).toBeUndefined();
  });
});

describe("envoyerEssaiInvitation avec devis", () => {
  it("lien factice et PDF d'aperçu, à l'adresse d'essai ; aucun envoi réel de devis", async () => {
    m.blocsDevisApercu.mockResolvedValue({
      blocs: [{ numero: "DEV-A", montantTtcCents: 120000, lien: "#apercu" }],
      rendus: [{ numero: "DEV-A", data: {} }],
    });
    m.pdfApercuDevis.mockResolvedValue([
      {
        filename: "apercu-devis-DEV-A.pdf",
        r2Key: "apercu-devis/v1/x.pdf",
        contentType: "application/pdf",
        taille: 5,
      },
    ]);
    await envoyerEssaiInvitation({ questionnaireId: ID, prenom: "C", devis: ["a"] });
    expect(m.envoyerAvecDevis).not.toHaveBeenCalled();
    expect(m.reserverEnvoi).not.toHaveBeenCalled();
    const [, destinataire, , payload, options] = m.enqueueEmail.mock.calls[0]!;
    expect(destinataire).toBe("essai@exemple.test");
    expect(payload.devisASigner[0].lien).toBe("#apercu");
    expect(options.attachments).toEqual([
      {
        filename: "apercu-devis-DEV-A.pdf",
        r2Key: "apercu-devis/v1/x.pdf",
        contentType: "application/pdf",
      },
    ]);
  });
});
