import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const DEPUIS = new Date("2026-12-07T10:30:00.000Z");
vi.mock("@/lib/prisma", () => ({
  prisma: { adminUser: { findMany: async () => [{ id: "a1", email: "pilote@exemple.test" }] } },
}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => {
  const m = await orig<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...m,
    lireInterrupteursEquipe: async () => ({
      "equipe.rappels": { actif: true, depuis: DEPUIS, modifieLe: DEPUIS, modifiePar: "a1" },
      "equipe.logo_photo": m.ETEINT,
    }),
  };
});

import { EtatInterrupteursEquipe } from "../EtatInterrupteursEquipe";

describe("EtatInterrupteursEquipe", () => {
  it("affiche date et auteur, et « Éteint » sinon", async () => {
    const ui = await EtatInterrupteursEquipe({ cles: ["equipe.rappels", "equipe.logo_photo"] });
    const { container } = render(ui);
    expect(
      screen.getByText(/Allumé depuis le 07\/12\/2026 à 11:30, par pilote@exemple\.test/),
    ).toBeTruthy();
    expect(screen.getByText("Éteint")).toBeTruthy();
    expect(container.querySelector("form, button")).toBeNull();
  });
  it("la source n'a ni form, ni button, ni use client", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/admin/collaborateurs/EtatInterrupteursEquipe.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/<form|<button|use client/i);
  });
});
