/**
 * Finition v2027 : l'aide et l'erreur sont reliées aux champs (`aria-describedby`), et l'écran d'erreur demande
 * lui-même sa feuille (celle de l'écran précédent est démontée avec lui).
 */
import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../[id]/[jeton]/actions", () => ({ envoyerReponsesAction: vi.fn() }));

import ErreurQuestionnaire from "../[id]/[jeton]/error";
import { QuestionnaireComplet } from "../[id]/[jeton]/QuestionnaireComplet";

const rendu = (erreur: "vide" | "trop" | null) =>
  renderToStaticMarkup(
    <QuestionnaireComplet
      questionnaireId="q"
      jeton="j"
      questions={[{ id: "q1", titre: "Combien ?", aide: null, puces: [] }]}
      erreur={erreur}
    />,
  );

describe("formulaire sans JavaScript", () => {
  it("chaque réponse est décrite par son aide", () => {
    const html = rendu(null);
    expect(html).toContain('id="nojs-aide-q1"');
    expect(html).toMatch(/<textarea[^>]*aria-describedby="nojs-aide-q1"/);
  });
  it("aucune réponse : le message est une alerte reliée aux champs", () => {
    const html = rendu("vide");
    expect(html).toMatch(/<p id="nojs-erreur" role="alert"/);
    expect(html).toMatch(/<textarea[^>]*aria-describedby="nojs-aide-q1 nojs-erreur"/);
  });
  it("trop d'envois : le message ne vise aucun champ", () => {
    expect(rendu("trop")).toMatch(/<textarea[^>]*aria-describedby="nojs-aide-q1"/);
  });
});

it("version pas à pas : la réponse est décrite par son aide", () => {
  const src = readFileSync("src/app/questionnaire/[id]/[jeton]/QuestionnaireEnLigne.tsx", "utf8");
  expect(src).toContain("aria-describedby={`a-${q.id}`}");
  expect(src).toContain("<span id={`a-${q.id}`}>");
});

it("écran d'erreur : il charge une feuille qui existe et qui porte ses classes", () => {
  const html = renderToStaticMarkup(
    <ErreurQuestionnaire error={new Error("x")} retry={() => {}} />,
  );
  const href = /<link rel="stylesheet" href="([^"]+)"/.exec(html)?.[1] ?? "";
  expect(existsSync(`public${href}`)).toBe(true);
  expect(readFileSync(`public${href}`, "utf8")).toMatch(/\.qe-fig/);
  expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
});

it.each([
  ["nouvelle", true],
  ["ancienne", false],
] as const)("écran d'erreur, clé à « %s » : feuille demandée = %s", async (choix, attendue) => {
  vi.resetModules();
  vi.doMock("@/lib/refonte/pages", () => ({
    REFONTE: { pages: { "questionnaire-client": choix } },
  }));
  const { default: Ecran } = await import("../[id]/[jeton]/error");
  const html = renderToStaticMarkup(<Ecran error={new Error("x")} retry={() => {}} />);
  expect(html.includes("/refonte/pages/questionnaire-client.css")).toBe(attendue);
  vi.doUnmock("@/lib/refonte/pages");
  vi.resetModules();
});
