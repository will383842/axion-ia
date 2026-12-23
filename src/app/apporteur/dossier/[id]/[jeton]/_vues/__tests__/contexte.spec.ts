import { describe, expect, it } from "vitest";
import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "../contexte";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "x".repeat(43),
  base: `/apporteur/dossier/${ID}/${"x".repeat(43)}`,
};
const console_: ContexteEspace = {
  mode: "console",
  id: ID,
  base: `/fr/gestion/apporteurs/${ID}/espace`,
};

describe("contexte de l'espace", () => {
  it("lienDocument vaut null en console, quel que soit le chemin", () => {
    for (const c of ["/contrat?dl=1", "/releves/2026-11", "/charte", "/factures/1"]) {
      expect(lienDocument(console_, c)).toBeNull();
    }
  });
  it("lienDocument garde le lien de l'apporteur en mode apporteur", () => {
    expect(lienDocument(apporteur, "/charte")).toBe(`${apporteur.base}/charte`);
  });
  it("lienOnglet part de la base du contexte", () => {
    expect(lienOnglet(console_, "/entreprises")).toBe(`${console_.base}/entreprises`);
    expect(lienOnglet(apporteur, "/entreprises")).toBe(`${apporteur.base}/entreprises`);
  });
  it("le mode console ne porte aucun jeton et les liens n'en contiennent pas", () => {
    expect(estConsole(console_)).toBe(true);
    expect(estConsole(apporteur)).toBe(false);
    expect("jeton" in console_).toBe(false);
    expect(lienOnglet(console_, "")).not.toContain("/apporteur/dossier/");
  });
});
