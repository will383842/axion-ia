/** D3 : le refus de création d'une connaissance est en français et désigne le champ. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/knowledge/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u1", role: "admin" }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { createEntryAction } from "@/server/actions/knowledge/create-entry";

const fr = { locale: "fr", title: "Un titre", slug: "ma-fiche", body: "" };
const base = { type: "article", domain: "editorial", slug: "ma-fiche", translations: [fr] };

describe("createEntryAction : refus de validation", () => {
  it.each([
    [
      { translations: [{ ...fr, slug: "Mauvais Slug" }] },
      "slug_fr",
      /^Slug FR : seules les lettres/,
    ],
    [
      { translations: [{ ...fr, title: "a" }] },
      "title_fr",
      /^Titre \(FR\) : au moins 2 caractères/,
    ],
    [{ slug: "A B" }, "slug", /^Identifiant commun aux deux langues : seules les lettres/],
  ])("%o", async (ecart, champ, message) => {
    const r = await createEntryAction({ ...base, ...ecart } as never);
    expect(r).toMatchObject({ ok: false, error: "validation", champ });
    expect(r.message).toMatch(message);
  });
});
