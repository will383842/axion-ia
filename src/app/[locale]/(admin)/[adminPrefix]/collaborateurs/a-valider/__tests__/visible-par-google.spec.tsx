/**
 * @vitest-environment node
 */
// Page « fiches à valider » : « Cette page sera visible par Google : oui / non, et pourquoi », AVANT le bouton.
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
    apporteurControleRegistre: { findMany: async () => [] },
  },
}));
vi.mock("@/components/admin/collaborateurs/PhotoApporteurDecision", () => ({
  PhotoApporteurDecision: () => null,
}));
vi.mock("@/components/admin/collaborateurs/CollaborateurForm", () => ({
  CollaborateurForm: () => <button type="submit">Valider et mettre en ligne</button>,
}));
vi.mock("@/components/admin/collaborateurs/fiche-initiale", () => ({ ficheInitiale: () => ({}) }));

import AValiderPage from "../page";

const LONG = "x".repeat(300);

const membre = (over: Record<string, unknown>) => ({
  id: "11111111-1111-4111-8111-111111111111",
  slug: "claire-lyon",
  firstName: "Claire",
  category: "developpeur",
  jobTitle: null,
  headline: null,
  bioMd: LONG,
  languages: ["français", "anglais"],
  skills: ["a", "b", "c"],
  categoryAnswers: {},
  linkedinConsentAt: null,
  linkedinUrl: null,
  photoConsentAt: new Date("2026-11-01T10:00:00Z"),
  photoUrl: null,
  questionnaireVersion: null,
  websiteUrl: null,
  publicationConsentAt: null,
  linkedinConsentVersion: null,
  photoConsentVersion: null,
  publicationConsentVersion: null,
  locationLabel: null,
  photoKind: "reelle",
  photoUrl256: "/equipe/p-256.webp",
  photoUrl1024: "/equipe/p-1024.webp",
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

describe("page à valider : visible par Google", () => {
  it("fiche complète : « Cette page sera visible par Google : oui. », avant le bouton", async () => {
    const html = await rendre({});
    expect(html).toContain("Cette page sera visible par Google : oui.");
    expect(html.indexOf("Cette page sera visible par Google")).toBeLessThan(
      html.indexOf("Valider et mettre en ligne"),
    );
    expect(html).toContain('aria-label="Visible par Google"');
  });

  it("photo d'apporteur non validée : non, la raison, et la mise en ligne reste possible", async () => {
    const html = await rendre({ apporteurReseauId: "app-1", photoValideeAt: null });
    expect(html).toContain("la photo n&#x27;est pas encore validée : la page sortirait sans photo");
    expect(html).toContain(
      "Vous pouvez quand même la mettre en ligne : elle sera visible sur le site, mais pas dans Google.",
    );
    expect(html.indexOf("Cette page sera visible par Google")).toBeLessThan(
      html.indexOf("Valider et mettre en ligne"),
    );
  });

  it("éléments propres manquants : « il manque … »", async () => {
    const html = await rendre({ bioMd: null, skills: [] });
    expect(html).toContain("Cette page sera visible par Google : non.");
    expect(html).toContain("il manque ");
  });
});
