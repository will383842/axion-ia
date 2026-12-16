import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { contenuFondateurVide, lireContenuFondateur } from "@/lib/equipe/fondateur/champs";

const lecture = vi.hoisted(() => ({ valeur: null as unknown }));
vi.mock("@/server/equipe/fondateur-serveur", () => ({
  lireContenuFondateurServeur: async () => lecture.valeur,
}));
vi.mock("@/server/actions/equipe/fondateur", () => ({
  enregistrerContenuFondateurAction: vi.fn(),
}));

import { ReglageFondateur } from "../ReglageFondateur";

async function html(peutEcrire: boolean, erreur?: string) {
  return renderToStaticMarkup(await ReglageFondateur({ peutEcrire, erreur }));
}

describe("ReglageFondateur (écran « Page fondateur »)", () => {
  it("vide par défaut : dix zones vides, aucun texte inventé", async () => {
    lecture.valeur = { contenu: contenuFondateurVide(), updatedAt: null };
    const h = await html(true);
    expect(h).toMatch(/<form/);
    expect(h.match(/<textarea/g)?.length).toBe(10);
    expect(h).not.toMatch(/<textarea[^>]*>[^<]+<\/textarea>/);
    expect(h).not.toMatch(/réseau|gratuit|Grenoble/i);
  });

  it("super_admin : formulaire prérempli ; administrateur simple : lecture seule", async () => {
    lecture.valeur = {
      contenu: lireContenuFondateur({ declic: "Un déclic réel." }),
      updatedAt: new Date("2026-12-08T10:00:00Z"),
    };
    const ecriture = await html(true);
    expect(ecriture).toContain("Un déclic réel.");
    expect(ecriture).toContain("2026-12-08");
    const seule = await html(false);
    expect(seule).not.toMatch(/<form|<textarea|<button/);
    expect(seule).not.toContain("Un déclic réel.");
    expect(seule).not.toContain("2026-12-08");
    expect(seule).toContain("Lecture seule");
  });

  it("affiche l'erreur reçue", async () => {
    lecture.valeur = { contenu: contenuFondateurVide(), updatedAt: null };
    expect(await html(true, "Texte refusé.")).toContain("Texte refusé.");
  });
});
