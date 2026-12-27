// @vitest-environment jsdom
// « Publier quand même » sur la page « À relire » : écran (super_admin) et enveloppe de formulaire.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const action = vi.fn(async (..._a: unknown[]) => ({ ok: true as const }));
const poser = vi.fn();
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: vi.fn(),
  approveReviewEnForcant: (...a: unknown[]) => action(...a),
  rejectReview: vi.fn(),
  requestEdits: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "super_admin" } }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: poser }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => null }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));

import { ApprouverQuandMeme } from "../ApprouverQuandMeme";
import { approuverEnForcantDepuisConsole } from "../actions";
import { ficheDepuisLigne, type LigneBrute } from "../donnees";
import { enPhrases, problemesAvantPublication } from "../points-en-doute";

const ligne = {
  id: "job1",
  createdAt: new Date("2026-12-20T09:00:00Z"),
  completedAt: null,
  contentType: "blog_from_title",
  anchorVilleSlug: null,
  qualityScore: 30,
  outputJsonRaw: { title: "T", bodyHtml: "<p>Nous sommes un organisme certifié.</p>" },
  campaign: null,
  reviewQueue: { id: "r1", status: "pending" },
} as LigneBrute;

const avecProblemes = (l: LigneBrute, seuil: number) => ({
  ...ficheDepuisLigne(l),
  problemes: enPhrases(
    problemesAvantPublication(l.contentType, l.outputJsonRaw, null, {
      note: l.qualityScore,
      seuil,
    }),
  ),
});

const formulaire = (champs: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: "r1", motifForcage: "Motif assez long", ...champs })) {
    f.set(k, v);
  }
  return f;
};

beforeEach(() => vi.clearAllMocks());

describe("écran", () => {
  it("super_admin : la liste, puis le motif, puis la case, puis le bouton", () => {
    const html = renderToStaticMarkup(
      <ApprouverQuandMeme fiche={avecProblemes(ligne, 60)} superAdmin />,
    );
    const rang = [
      "Certification",
      "Note qualité 30/100",
      'name="motifForcage"',
      'type="checkbox"',
      "Publier quand même</button>",
    ].map((t) => html.indexOf(t));
    expect(rang.every((r) => r >= 0)).toBe(true);
    expect([...rang].sort((a, b) => a - b)).toEqual(rang);
    expect(html).not.toContain("restent bloquants");
  });

  it("autres rôles : l'écran d'avant, sans case", () => {
    const html = renderToStaticMarkup(<ApprouverQuandMeme fiche={avecProblemes(ligne, 60)} />);
    expect(html).toContain("Approuver quand même");
    expect(html).toContain("restent bloquants");
    expect(html).not.toContain("checkbox");
  });
});

describe("formulaire", () => {
  it("case non cochée : refusée, l'action n'est pas appelée", async () => {
    await approuverEnForcantDepuisConsole(formulaire({ derogation: "oui" }));
    expect(action).not.toHaveBeenCalled();
    expect(JSON.stringify(poser.mock.calls)).toContain("Cochez la case");
  });

  it("case cochée : dérogation demandée ; sans le champ, l'appel d'avant", async () => {
    await approuverEnForcantDepuisConsole(formulaire({ derogation: "oui", confirme: "oui" }));
    expect(action).toHaveBeenLastCalledWith("r1", "Motif assez long", undefined, true);
    await approuverEnForcantDepuisConsole(formulaire({}));
    expect(action).toHaveBeenLastCalledWith("r1", "Motif assez long", undefined);
  });
});

describe("retour visible après « Publier quand même »", () => {
  it("le message posé hors du formulaire dit que l'article part en publication", async () => {
    await approuverEnForcantDepuisConsole(formulaire({ derogation: "oui", confirme: "oui" }));
    expect(JSON.stringify(poser.mock.calls)).toContain("L'article part en publication.");
  });
});
