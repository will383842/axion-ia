/**
 * @vitest-environment node
 *
 * « Publier quand même » (RED-4i) : la trace du forçage s'écrit DANS la transaction de mise en ligne.
 * Une page forcée dont la trace n'a pas pu être écrite ne doit jamais rester en ligne sans trace.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tx: {
    teamMember: { findUnique: vi.fn(), updateMany: vi.fn() },
    teamMemberEvent: { create: vi.fn() },
    teamPageExamen: { update: vi.fn() },
    activityLog: { create: vi.fn() },
  },
  hors: { create: vi.fn() },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: (...a: unknown[]) => m.tx.teamMember.findUnique(...a) },
    teamMemberEvent: m.hors,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(m.tx),
  },
}));
vi.mock("@/lib/equipe/revalider", () => ({
  revaliderFicheEquipe: async () => ({
    cheminsRevalides: ["/a"],
    urlsPurgees: [],
    edgeConfigure: true,
    urlsEcartees: 0,
  }),
}));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { signalementMoteurs: "s", examenPages: "e" },
  interrupteurEquipeActif: async () => false,
  lireAutorisesForcage: async () => [],
}));
vi.mock("@/server/equipe/examen/refus", () => ({
  lireEtatExamen: async () => ({ interrupteurActif: true, examen: null, empreinteActuelle: null }),
  avisExamen: () => [],
  refusProtection: async () => null,
  codesConseils: () => [],
  verifierForcage: async (e: { examenId: string }) => ({ ok: true, examenId: e.examenId }),
}));

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { publierFicheEquipe } from "../publier";

const ID = "11111111-1111-4111-8111-111111111111";
const EX = "22222222-2222-4222-8222-222222222222";
const MOTIF = "  Page relue par Will, la raison est notée ici.  ";
const ACTEUR = { type: "admin", userId: "admin-1", force: { examenId: EX, motif: MOTIF } } as const;

const fiche = () => ({
  id: ID,
  slug: "camille-lyon",
  status: "a_valider",
  apporteurReseauId: null,
  departmentCode: "69",
  citySlug: "lyon",
  afficherVille: true,
  showOnMap: false,
  publicationConsentAt: new Date("2026-12-01T10:00:00Z"),
  publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
  consentSource: "questionnaire",
  consentNote: null,
  erasureRequestedAt: null,
  withdrawnAt: null,
  publishedAt: null,
  updatedAt: new Date("2026-12-05T10:00:00Z"),
  photoKind: "reelle",
  photoUrl256: "https://x/256.avif",
  photoEtat: "validee",
  photoConsentAt: new Date("2026-12-01T10:00:00Z"),
  photoValideeAt: new Date("2026-12-02T10:00:00Z"),
});

beforeEach(() => {
  vi.resetAllMocks();
  m.tx.teamMember.findUnique.mockResolvedValue(fiche());
  m.tx.teamMember.updateMany.mockResolvedValue({ count: 1 });
  m.tx.teamMemberEvent.create.mockResolvedValue({});
  m.tx.teamPageExamen.update.mockResolvedValue({});
  m.tx.activityLog.create.mockResolvedValue({});
  m.hors.create.mockResolvedValue({});
});

describe("publierFicheEquipe avec forçage : la trace est dans la transaction", () => {
  it("écrit les colonnes force_*, un événement sans le motif et le journal d'activité", async () => {
    const r = await publierFicheEquipe(ID, ACTEUR, new Date("2026-12-07T10:00:00Z"));
    expect(r.ok).toBe(true);
    expect(m.tx.teamPageExamen.update).toHaveBeenCalledWith({
      where: { id: EX },
      data: {
        forceLe: new Date("2026-12-07T10:00:00Z"),
        forcePar: "admin-1",
        forceMotif: MOTIF.trim(),
      },
    });
    const evenement = m.tx.teamMemberEvent.create.mock.calls
      .map((c) => c[0].data)
      .find((d) => d.action === "publication_forcee");
    expect(evenement).toBeDefined();
    expect(JSON.stringify(evenement)).not.toContain("Page relue");
    expect(m.tx.activityLog.create).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(m.tx.activityLog.create.mock.calls)).not.toContain("Page relue");
  });

  it("si la trace ne peut pas s'écrire, la mise en ligne n'a pas lieu (l'erreur remonte)", async () => {
    m.tx.activityLog.create.mockRejectedValue(new Error("base indisponible"));
    await expect(publierFicheEquipe(ID, ACTEUR)).rejects.toThrow("base indisponible");
  });
});
