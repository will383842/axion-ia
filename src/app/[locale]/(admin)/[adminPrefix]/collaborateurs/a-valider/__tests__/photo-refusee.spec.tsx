/**
 * @vitest-environment node
 */
// Page « fiches à valider » : une photo d'apporteur refusée (photoEtat « a_refaire ») est dite telle quelle.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/components/admin/collaborateurs/forcage-autorise", () => ({
  peutForcerPublication: async () => false,
}));
vi.mock("@/server/actions/equipe/examen", () => ({
  relancerExamenAction: async () => {},
  publierQuandMemeAction: async () => {},
  retenirEtPublierAction: async () => {},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/components/admin/collaborateurs/BlocAmeliorationTextes", async (orig) => {
  const m = await orig<typeof import("@/components/admin/collaborateurs/BlocAmeliorationTextes")>();
  return { ...m, BlocAmeliorationTextes: () => null };
});
vi.mock("@/server/actions/equipe/plafonds", () => ({ enregistrerPlafondsAction: async () => {} }));
vi.mock("@/server/actions/equipe/precisions", () => ({ demanderPrecisionsAction: async () => {} }));
vi.mock("@/server/actions/equipe/modification-page", () => ({
  validerModificationAction: async () => {},
  ecarterModificationAction: async () => {},
}));
vi.mock("@/server/actions/equipe/correction-agents", () => ({
  demanderCorrectionAgentsAction: async () => {},
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: m.findMany },
    teamQuestionnaireSubmission: { findMany: async () => [] },
  },
}));
vi.mock("@/components/admin/collaborateurs/PhotoApporteurDecision", () => ({
  PhotoApporteurDecision: () => null,
}));
vi.mock("@/components/admin/collaborateurs/CollaborateurForm", () => ({
  CollaborateurForm: () => null,
}));

vi.mock("@/components/admin/collaborateurs/fiche-initiale", () => ({ ficheInitiale: () => ({}) }));

import AValiderPage from "../page";

const membre = (over: Record<string, unknown>) => ({
  id: "11111111-1111-4111-8111-111111111111",
  firstName: "Claire",
  category: "apporteur",
  jobTitle: null,
  bioMd: null,
  languages: [],
  skills: [],
  categoryAnswers: {},
  linkedinConsentAt: null,
  linkedinUrl: null,
  photoConsentAt: null,
  photoUrl: null,
  questionnaireVersion: null,
  websiteUrl: null,
  publicationConsentAt: null,
  linkedinConsentVersion: null,
  photoConsentVersion: null,
  publicationConsentVersion: null,
  locationLabel: null,
  photoKind: null,
  photoUrl256: null,
  photoAlt: null,
  photoEtat: null,
  updatedAt: new Date("2026-12-01T10:00:00Z"),
  status: "a_valider",
  photoValideeAt: null,
  apporteurReseauId: null,
  ...over,
});

async function rendre(over: Record<string, unknown>) {
  m.findMany.mockResolvedValue([membre(over)]);
  const el = await AValiderPage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
  });
  return renderToStaticMarkup(el);
}

describe("page à valider : photo refusée", () => {
  it("affiche « Photo refusée » quand photoEtat vaut a_refaire", async () => {
    const html = await rendre({ photoEtat: "a_refaire" });
    expect(html).toContain("Photo refusée");
    expect(html).not.toContain("Aucune photo : l&#x27;avatar");
  });
  it("ne l'affiche pas sinon", async () => {
    const html = await rendre({ photoEtat: null });
    expect(html).not.toContain("Photo refusée");
  });
  it("affiche l'avatar (aperçu de la photo) quand la photo est acceptée", async () => {
    const html = await rendre({
      photoEtat: null,
      photoKind: "reelle",
      photoUrl256: "x/256.webp",
      photoAlt: "Claire de face",
    });
    expect(html).toContain("/api/admin/equipe/photo/11111111-1111-4111-8111-111111111111");
    expect(html).toContain('alt="Claire de face"');
    expect(html).not.toContain("Photo refusée");
    expect(html).not.toContain("Aucune photo");
  });
});
