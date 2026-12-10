/**
 * @vitest-environment node
 */
// RED-4h : le bloc « Examen avant mise en ligne » vient avant « Visible par Google ? », avant le bouton.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn() }));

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

const ex = vi.hoisted(() => ({ etat: "a_refaire" as string, forcer: false }));
vi.mock("@/components/admin/collaborateurs/examen-donnees", async (orig) => {
  const m = await orig<typeof import("@/components/admin/collaborateurs/examen-donnees")>();
  return {
    ...m,
    lireExamenConsole: async () => ({
      etat: ex.etat,
      raisons: [{ code: "siren", phrase: "Un numéro SIREN ou SIRET apparaît dans la page." }],
      examen: {
        etat: "termine",
        verdict: ex.etat,
        motif: null,
        tours: 1,
        reprises: 0,
        coutUsd: 0.1,
        creeLe: new Date("2026-12-07T09:00:00Z"),
        termineLe: new Date("2026-12-07T09:01:00Z"),
        empreinteDossier: null,
        codesGardes: null,
        raisons: null,
        propositions: null,
        precisionArbitre: null,
      },
    }),
  };
});
vi.mock("@/components/admin/collaborateurs/forcage-autorise", () => ({
  peutForcerPublication: async () => ex.forcer,
}));
vi.mock("@/server/actions/equipe/examen", () => ({
  relancerExamenAction: async () => {},
  publierQuandMemeAction: async () => {},
  retenirEtPublierAction: async () => {},
}));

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

async function rendre(over: Record<string, unknown> = {}, sp: Record<string, string> = {}) {
  m.findMany.mockResolvedValue([membre(over)]);
  const el = await AValiderPage({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }),
    searchParams: Promise.resolve(sp),
  });
  return renderToStaticMarkup(el);
}

describe("page à valider : examen avant mise en ligne", () => {
  it("l'ordre du document : examen, puis « Visible par Google ? », puis le bouton", async () => {
    ex.etat = "a_refaire";
    const html = await rendre();
    const e = html.indexOf('aria-label="Examen avant mise en ligne"');
    const g = html.indexOf('aria-label="Visible par Google"');
    const b = html.indexOf("Valider et mettre en ligne");
    expect(e).toBeGreaterThan(-1);
    expect(e).toBeLessThan(g);
    expect(g).toBeLessThan(b);
  });
  it("un admin non autorisé ne voit aucun formulaire de forçage", async () => {
    ex.etat = "a_refaire";
    ex.forcer = false;
    const html = await rendre();
    expect(html).toContain("Seul le dirigeant peut mettre en ligne");
    expect(html).not.toContain("Publier quand même");
  });
  it("la bannière d'une action s'affiche", async () => {
    ex.etat = "prete";
    expect(await rendre({}, { examen: "lance" })).toContain("Examen lancé.");
  });
});
