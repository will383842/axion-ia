import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";

const source = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");

describe("E12 · « Juste une question ? Écrivez-nous » sous le titre de /appel", () => {
  it("la page porte le texte et le lien vers le formulaire de contact", () => {
    expect(source).toContain("Juste une question ?");
    expect(source).toContain("Écrivez-nous");
    expect(source).toContain('depuis: "appel"');
    expect(source).toContain("ROUTES.contact");
  });

  it("la version anglaise existe", () => {
    expect(source).toContain("Just a question?");
    expect(source).toContain("Write to us");
  });

  it("le lien est rendu côté serveur (aucun use client)", () => {
    expect(source).not.toMatch(/^["']use client["']/m);
  });

  it("l'emplacement « appel » est lu tel quel", () => {
    expect(lireDepuis("appel")).toBe("appel");
  });
});
