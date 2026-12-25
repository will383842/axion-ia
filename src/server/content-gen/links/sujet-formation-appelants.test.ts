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

describe("enforceIntentRequirements — plus de lien externe inventé (C28)", () => {
  // C28 a retiré le remplissage par selectExternalLinks : aucune source non lue n'est ajoutée.
  // `autoriserFinancementFormation` n'a donc plus aucun effet dans ce chemin ; seul
  // injectExternalLinks (ci-dessus) le transmet encore au sélecteur.
  const body = "<h1>Titre</h1><p>Une formation en passant.</p>";
  const cas: Array<[string, string | undefined]> = [
    ["article hors formation", "Automatiser ses devis avec l'IA"],
    ["sans sujet", undefined],
    ["financer une formation IA avec le CPF", "Financer une formation IA avec le CPF"],
  ];
  it.each(cas)("%s : aucun lien ajouté, sélecteur jamais appelé", (_nom, sujet) => {
    const r = enforceIntentRequirements({
      intent: "informational",
      bodyHtml: body,
      citations: [],
      ...(sujet !== undefined ? { sujet } : {}),
    });
    expect(selectMock).not.toHaveBeenCalled();
    expect(r.sourcesInjected).toBe(0);
    expect(r.bodyHtml).toBe(body);
    expect(r.changed).toBe(false);
  });
});
