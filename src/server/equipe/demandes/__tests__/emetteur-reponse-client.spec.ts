// A8 : l'identifiant d'une réponse reçue est un `cuid` (`SubmissionInboundReply.id`), pas un UUID.
import { beforeEach, describe, expect, it, vi } from "vitest";

const envoi = vi.hoisted(() => vi.fn(async (_e: unknown) => "envoye"));
const DEMANDE = "11111111-2222-4333-8444-555555555555";
const SOUMISSION = "22222222-2222-4333-8444-555555555555";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findUnique: vi.fn(async () => ({
        id: DEMANDE,
        submissionId: SOUMISSION,
        apporteurId: "a",
        regime: "appel_v4",
        appelPrisAt: new Date(),
        appelJusquAt: new Date("2026-12-17T17:00:00Z"),
        repriseAt: null,
        affectation: null,
      })),
    },
    submission: { findUnique: vi.fn(async () => ({ companyName: "Atelier Démo" })) },
    apporteurReseau: {
      findUnique: vi.fn(async () => ({ email: "a@exemple.invalid", prenom: null })),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: envoi }));

import { emettreReponseClient } from "../emetteurs-appel";

beforeEach(() => envoi.mockClear());

describe("emettreReponseClient : identifiant de la réponse", () => {
  it.each(["cmy3n39ll0001irdtg994d2rj", "33333333-2222-4333-8444-555555555555"])(
    "%s : l'e-mail est mis en file, une clé par réponse",
    async (idReponse) => {
      expect(await emettreReponseClient(SOUMISSION, idReponse)).toBe("mis-en-file");
      expect((envoi.mock.calls[0]![0] as { jobId: string }).jobId).toBe(
        `demande-appel-reponse-${idReponse}`,
      );
    },
  );

  it.each(["", "x", "a:b:c:d:e:f:g:h:i:j:k:l:m", "cmy3n39ll0001irdtg994d2rj autre"])(
    "identifiant mal formé « %s » : rien ne part",
    async (idReponse) => {
      expect(await emettreReponseClient(SOUMISSION, idReponse)).toBe("ignore");
      expect(envoi).not.toHaveBeenCalled();
    },
  );
});
