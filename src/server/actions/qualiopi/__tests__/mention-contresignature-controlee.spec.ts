/**
 * Contresignature par l'organisme, pièce par pièce et par lot : la version de la mention
 * affichée est comparée à celle que l'on scelle. Absente ou périmée : le service de signature
 * n'est pas appelé, et le registre des entreprises n'est pas relu (il inscrirait une ligne).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signer: vi.fn(),
  apres: vi.fn(),
  journal: vi.fn(),
  registre: vi.fn(),
  role: "admin",
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: {
      findUnique: async () => ({ type: "contrat_sous_traitance", numero: "AXI-1", metadata: {} }),
    },
    documentSignature: { findMany: async () => [{ partie: "sous_traitant" }] },
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("../_guards", () => ({
  requireAdminWrite: async () => ({ userId: "adm-1", role: h.role }),
  logQualiopiActivity: h.journal,
}));
vi.mock("@/server/qualiopi/documents/signature/document-signature-service", () => ({
  signerDocument: h.signer,
}));
vi.mock("@/server/qualiopi/documents/signature/apres-signature", () => ({
  apresSignature: h.apres,
}));
vi.mock("@/server/qualiopi/documents/signature/contexte-requete", () => ({
  contexteRequete: async () => ({ ipHash: null, userAgentSha256: null }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/garde-contresignature-contrat-cadre", () => ({
  objectionContresignatureContratCadre: h.registre,
}));

import { contresignerParLotAction, contresignerPieceAction } from "../piece-signature";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const methode = "confirmation_accessible" as const;
const avec = (v: string | undefined) => (v === undefined ? {} : { mentionVersionAffichee: v });

const GESTES = [
  {
    nom: "une pièce",
    signatures: 1,
    appel: (v?: string) => contresignerPieceAction({ documentGenereId: A, methode, ...avec(v) }),
  },
  {
    nom: "un lot",
    signatures: 2,
    appel: (v?: string) => contresignerParLotAction({ ids: [A, B], methode, ...avec(v) }),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  h.registre.mockResolvedValue(null);
  h.signer.mockResolvedValue({ ok: true, signatureId: "s", statutSignature: "signee" });
});

describe.each(GESTES)("contresigner $nom", ({ appel, signatures }) => {
  it("version à jour : signé", async () => {
    expect(await appel("doc-v4")).toMatchObject({ ok: true });
    expect(h.signer).toHaveBeenCalledTimes(signatures);
    // Le moteur scelle SA version courante : aucune n'est imposée par l'écran.
    expect(h.signer.mock.calls[0]![0]).not.toHaveProperty("mentionVersion");
  });

  it.each([undefined, "", "doc-v3", "devis-v1"])(
    "version affichée %j : refus, rien n'est lu au registre ni écrit",
    async (v) => {
      const r = await appel(v);
      // Le LOT entier est refusé, pas chacune de ses pièces.
      expect(r).toMatchObject({ ok: false, raison: "mention_perimee" });
      expect((r as { message: string }).message).toMatch(/Rechargez.*puis signez/);
      for (const f of [h.registre, h.signer, h.apres, h.journal]) expect(f).not.toHaveBeenCalled();
    },
  );

  it("le contrôle d'accès passe avant la mention", async () => {
    h.role = "editor";
    expect(await appel(undefined)).toMatchObject({ ok: false, raison: "role_insuffisant" });
  });
});
