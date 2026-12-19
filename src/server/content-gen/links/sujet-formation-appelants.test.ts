/**
 * Les deux appelants du sélecteur transmettent `autoriserFinancementFormation`
 * seulement quand le SUJET (titre / mot-clé) porte sur la formation.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const selectMock = vi.hoisted(() => vi.fn(() => []));
vi.mock("@/data/external-links/helpers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/data/external-links/helpers")>()),
  selectExternalLinks: selectMock,
}));

import { injectExternalLinks } from "./external-links-injector";
import { enforceIntentRequirements } from "../quality/intent-enforcement";
import type { GeneratorBaseInput } from "../generators/types";

const entree = (primaryKeyword: string) =>
  ({
    jobId: "j",
    contentType: "blog_article",
    targetSearchIntent: "informational",
    primaryKeyword,
  }) as GeneratorBaseInput;

const lastOpts = () => (selectMock.mock.calls.at(-1) as unknown as [Record<string, unknown>])[0];

beforeEach(() => selectMock.mockClear());

describe("injectExternalLinks — financement de formation", () => {
  it("article hors formation : option absente (liens écartés)", () => {
    injectExternalLinks(entree("automatiser ses devis"));
    expect(lastOpts()["autoriserFinancementFormation"]).toBeUndefined();
  });
  it("« financer une formation IA avec le CPF » : option vraie", () => {
    injectExternalLinks(entree("financer une formation IA avec le CPF"));
    expect(lastOpts()["autoriserFinancementFormation"]).toBe(true);
  });
});

describe("enforceIntentRequirements — financement de formation", () => {
  const body = "<h1>Titre</h1><p>Une formation en passant.</p>";
  it("article hors formation : option absente", () => {
    enforceIntentRequirements({
      intent: "informational",
      bodyHtml: body,
      citations: [],
      sujet: "Automatiser ses devis avec l'IA",
    });
    expect(lastOpts()["autoriserFinancementFormation"]).toBeUndefined();
  });
  it("sans sujet, le mot formation dans le corps ne suffit pas", () => {
    enforceIntentRequirements({ intent: "informational", bodyHtml: body, citations: [] });
    expect(lastOpts()["autoriserFinancementFormation"]).toBeUndefined();
  });
  it("« financer une formation IA avec le CPF » : option vraie", () => {
    enforceIntentRequirements({
      intent: "informational",
      bodyHtml: body,
      citations: [],
      sujet: "Financer une formation IA avec le CPF",
    });
    expect(lastOpts()["autoriserFinancementFormation"]).toBe(true);
  });
});
