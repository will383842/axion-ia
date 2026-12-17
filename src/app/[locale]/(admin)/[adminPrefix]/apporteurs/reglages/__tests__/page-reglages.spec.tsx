// IMP-21 : écran Réglages en lecture seule. Aucun formulaire, aucune action, les cinq clés sont listées.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("@/server/equipe/interrupteurs", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...reel,
    lireInterrupteursEquipe: async (cles: string[]) =>
      Object.fromEntries(
        cles.map((c) => [
          c,
          {
            actif: c === "equipe.provisoire_sur_carte",
            depuis: c === "equipe.provisoire_sur_carte" ? new Date("2026-12-01T10:00:00Z") : null,
            modifieLe: null,
            modifiePar: null,
          },
        ]),
      ),
  };
});

import Page from "../page";

describe("Réglages apporteurs (lecture seule)", () => {
  it("liste les cinq interrupteurs et leur état, sans formulaire", async () => {
    const html = renderToStaticMarkup(
      (await Page({ params: Promise.resolve({ adminPrefix: "x" }) })) as ReactElement,
    );
    for (const cle of [
      "equipe.garde_demandes",
      "equipe.garde_temoin_client",
      "equipe.nouvel_arrivant",
      "equipe.provisoire_sur_carte",
      "equipe.accord_provisoire_signature",
    ]) {
      expect(html).toContain(cle);
    }
    expect(html).toContain("Allumé");
    expect(html).toContain("Éteint");
    expect(html).toContain("Chaque jour ouvré");
    expect(html).not.toMatch(/<form|<button|<input/);
    expect(html).not.toContain("Grenoble");
  });

  it("aucun fichier de l'écran n'écrit ni n'utilise d'action serveur", () => {
    const base = join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/reglages");
    const lecture = join(
      process.cwd(),
      "src/features/apporteurs-reseau/console/reglages-lecture.ts",
    );
    for (const f of [join(base, "page.tsx"), lecture]) {
      const t = readFileSync(f, "utf8");
      expect(t).not.toMatch(/"use server"|siteSetting\.(upsert|update|create)|ecrireInterrupteur/);
    }
  });
});
