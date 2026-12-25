/**
 * Correctifs B (recette apporteurs, 2026-12-21) : la page « introuvable » de la console porte UN h1
 * (les pages « À traiter » et « À relancer » s'y réduisent quand leur interrupteur est éteint).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import AdminNotFound from "@/app/[locale]/(admin)/[adminPrefix]/not-found";

describe("page introuvable de la console", () => {
  it("porte exactement un h1 et aucun h2 pour le titre", () => {
    const html = renderToStaticMarkup(<AdminNotFound />);
    expect(html.match(/<h1[ >]/g)?.length).toBe(1);
    expect(html).not.toMatch(/<h2/);
    expect(html).toContain("Page introuvable");
  });
});

import { vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  enregistrerBrouillonAction: vi.fn(),
}));

describe("débordement à 390 px (cause : un enfant de grille garde sa largeur minimale intrinsèque)", () => {
  it("le formulaire de challenge laisse ses colonnes rétrécir (min-w-0) et ses listes tenir dans la ligne", async () => {
    const { FormulaireChallenge } =
      await import("@/components/admin/apporteurs/challenges/FormulaireChallenge");
    const html = renderToStaticMarkup(
      <FormulaireChallenge
        initial={{
          titre: "",
          debutLe: "",
          finLe: "",
          paiementJusquAu: "",
          produit: "journee-ia",
          critere: "facturees_dans_la_periode",
          seuil: "",
          primeHt: "",
          reglement: "",
        }}
      />,
    );
    const grilles = html.match(/<div class="grid [^"]*"/g) ?? [];
    expect(grilles.length).toBe(2);
    for (const g of grilles) expect(g).toContain("[&amp;&gt;*]:min-w-0");
    expect(html).toMatch(
      /<select[^>]*aria-label="Point de départ du délai"[^>]*class="[^"]*max-w-full/,
    );
  });
});

describe("page de contact d'un apporteur à 390 px", () => {
  it("le nom « Axion-IA.com » du schéma ne se coupe jamais (white-space: nowrap ciblé)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/[locale]/equipe/[slug]/contact/page.tsx", "utf8");
    expect(src).toContain('<li className="whitespace-nowrap">Axion-IA.com</li>');
  });
});
