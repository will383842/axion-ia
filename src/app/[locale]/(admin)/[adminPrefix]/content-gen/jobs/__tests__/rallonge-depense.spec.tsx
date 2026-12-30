// La « dépense déjà faite » du bouton de rallonge compte les mêmes lignes que le plafond.
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ inputPayload: {} as Record<string, unknown> }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "admin" } }) }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("@/server/actions/content-gen/jobs", () => ({
  getJob: async () => ({
    status: "needs_review",
    errorMessage: "Budget de l'article atteint. Aucune nouvelle dépense sans votre accord.",
    inputPayload: h.inputPayload,
  }),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => 2,
  coutHorsVerificationWebJobUsd: async () => 1.5,
}));
vi.mock("@/server/actions/content-gen/chaine-editoriale", () => ({
  getPanneauChaineJob: async () => null,
}));
vi.mock("../[id]/_v2/JobDetailV2", () => ({ JobDetailV2: () => null }));
vi.mock("../[id]/_v2/PanneauChaine", () => ({ PanneauChaine: () => null }));

import Page from "../[id]/page";

async function depense(inputPayload: Record<string, unknown>): Promise<number> {
  h.inputPayload = inputPayload;
  const page = (await Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "p", id: "j1" }),
    searchParams: Promise.resolve({}),
  })) as ReactElement<{ children: Array<ReactElement<{ depenseUsd?: number }>> }>;
  return page.props.children[0]!.props.depenseUsd!;
}

describe("dépense annoncée avec la rallonge", () => {
  it("plafond posé sur le job : toutes les lignes, vérification comprise", async () => {
    expect(await depense({ plafondJobUsd: 3 })).toBe(2);
  });
  it("sans plafond sur le job : hors vérification web", async () => {
    expect(await depense({})).toBe(1.5);
  });
});
