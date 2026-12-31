/** D4 : un refus à l'enregistrement d'une instruction s'affiche dans le formulaire. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("@/server/actions/content-gen/templates", () => ({ upsertTemplate: upsert }));
vi.mock("@/server/actions/content-gen/enqueue", () => ({}));
vi.mock("@/server/actions/content-gen/template-versions", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { TemplatesEditV2 } from "../templates/[id]/_v2/TemplatesEditV2";

const GABARIT = {
  id: "g1",
  slug: "gabarit",
  name: "Gabarit",
  version: 1,
  contentType: "blog_article" as const,
  variant: null,
  description: null,
  systemPrompt: "Une invite système assez longue pour passer.",
  userPromptTemplate: "Écris {{sujet}}",
  outputSchemaZod: "z.object({})",
  variables: {},
  expansionMode: "manual" as const,
  defaultModel: null,
  defaultTemperature: null,
  defaultMaxTokens: null,
  isActive: true,
  generatedItems: 0,
  publishedItems: 0,
  failedItems: 0,
};

const zone = (id: string) => document.getElementById(id) as HTMLTextAreaElement;

describe("enregistrement d'une instruction IA", () => {
  it.each([
    ["JSON mal formé", "{oups", null, /JSON invalide/],
    ["slug_too_short", "{}", new Error("slug_too_short"), /2 caractères au minimum/],
    ["prompt système", "{}", new Error("system_prompt_too_short"), /30 caractères au minimum/],
    ["modèle utilisateur", "{}", new Error("user_template_too_short"), /5 caractères au minimum/],
    [
      "refus de schéma",
      "{}",
      new ZodError([{ code: "custom", path: ["systemPrompt"], message: "" }]),
      /prompt système/i,
    ],
  ])("%s : message dans le formulaire, saisie gardée", async (_nom, json, erreur, attendu) => {
    upsert.mockReset();
    if (erreur) upsert.mockRejectedValue(erreur);
    render(<TemplatesEditV2 template={GABARIT} adminPrefix="a" />);
    fireEvent.change(zone("systemPrompt"), { target: { value: "Mon long texte retravaillé" } });
    fireEvent.change(zone("variables"), { target: { value: json } });
    fireEvent.submit(zone("systemPrompt").closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toMatch(attendu);
    await new Promise((r) => setTimeout(r, 50));
    expect(zone("systemPrompt").value).toBe("Mon long texte retravaillé");
    expect(zone("variables").value).toBe(json);
  });
});
