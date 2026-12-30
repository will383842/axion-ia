/**
 * Lot E1 — les quatre gestes de la page Publications demandent une confirmation
 * avant de partir, et leur refus s'affiche dans le formulaire.
 */
// @vitest-environment jsdom

import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

const h = vi.hoisted(() => ({
  statut: { value: "published" as "published" | "archived" },
  action: vi.fn(async () => ({ ok: true as const })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: {
      count: async () => 1,
      findMany: async () => [
        {
          id: "art-1",
          status: h.statut.value,
          indexationTier: "tier_1_indexable",
          isNews: false,
          templateVariant: null,
          publishedAt: new Date("2026-12-01T10:00:00Z"),
          qualityScore: 80,
          seoScore: 70,
          translations: [{ title: "Un titre", slug: "un-titre" }],
        },
      ],
    },
  },
}));
vi.mock("@/server/actions/content-gen/article", () => ({
  demoteArticle: h.action,
  archiveArticle: h.action,
  unarchiveArticle: h.action,
  rollbackArticle: h.action,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { PublicationsV2 } from "../PublicationsV2";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function afficher(statut: "published" | "archived") {
  h.statut.value = statut;
  render(await PublicationsV2({ adminPrefix: "console", searchParams: { status: statut } }));
}

const CAS: ReadonlyArray<readonly [string, "published" | "archived", string]> = [
  [
    "Retirer de Google",
    "published",
    "Retirer cet article de Google ? Il restera lisible sur le site.",
  ],
  ["Archiver", "published", "Archiver cet article ? Il ne sera plus visible sur le site."],
  [
    "Dépublier",
    "published",
    "Dépublier cet article ? Il repassera en brouillon et quittera le site.",
  ],
  ["Restaurer", "archived", "Remettre cet article en ligne ? Il sera de nouveau visible par tous."],
];

describe("PublicationsV2 — confirmations", () => {
  it.each(CAS)(
    "« %s » demande confirmation et s'arrête si on refuse",
    async (nom, statut, message) => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
      await afficher(statut);
      const continuer = fireEvent.click(screen.getByRole("button", { name: nom }));
      expect(confirm).toHaveBeenCalledWith(message);
      expect(continuer).toBe(false); // soumission empêchée
    },
  );

  it.each(CAS)("« %s » part si on accepte", async (nom, statut) => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await afficher(statut);
    expect(fireEvent.click(screen.getByRole("button", { name: nom }))).toBe(true);
  });
});

describe("PublicationsV2 — compte sans droit d'agir", () => {
  it("aucun bouton d'action (le serveur les refuserait)", async () => {
    h.statut.value = "published";
    render(await PublicationsV2({ adminPrefix: "console", searchParams: {}, peutAgir: false }));
    for (const [nom] of CAS) expect(screen.queryByRole("button", { name: nom })).toBeNull();
    expect(screen.getByRole("link", { name: "Un titre" })).toBeTruthy();
  });
});
