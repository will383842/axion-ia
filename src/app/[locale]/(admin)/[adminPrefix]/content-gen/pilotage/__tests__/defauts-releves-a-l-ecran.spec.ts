// Défauts relevés en ouvrant la console « Visibilité » dans un navigateur (TEST-UI-CONSOLE).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (nom: string): string => readFileSync(resolve(__dirname, "../_v2", nom), "utf8");

describe("Visibilité : défauts relevés à l'écran", () => {
  it.each(["SanteFeux.tsx", "Aujourdhui.tsx", "ObjectifsTendance.tsx"])(
    "%s : les liens sur fond teinté prennent l'accent renforcé (4,18:1 sinon, sous AA)",
    (nom) => {
      const source = lire(nom);
      expect(source).toContain("underline text-[color:var(--color-admin-accent-strong)]");
      expect(source).not.toContain("underline text-[color:var(--color-admin-accent)]");
    },
  );

  it("lecture mensuelle : la date se choisit, et le refus dit qu'elle peut être en cause", () => {
    expect(lire("FormulaireLecture.tsx")).toMatch(/name="lueLe"\s+type="date"/);
    expect(lire("FormulaireLecture.tsx")).toContain(
      "Lecture refusée, rien n'a été écrit : vérifier la date",
    );
  });

  it("« Prospects par page d'arrivée » : titre de niveau 2, pas de saut depuis le titre de page", () => {
    const source = lire("ProspectsObjectifs.tsx");
    expect(source).not.toMatch(/<h3[^>]*>\{titre\}<\/h3>/);
    expect(source).toMatch(/<h2[^>]*>\{titre\}<\/h2>/);
  });

  it("redirection créée : le délai annoncé compte l'ancien 404 gardé une heure par Cloudflare", () => {
    expect(lire("PilotageV2.tsx")).toMatch(/redirection_creee:\s+"[^"]*sous une heure/);
  });
});
