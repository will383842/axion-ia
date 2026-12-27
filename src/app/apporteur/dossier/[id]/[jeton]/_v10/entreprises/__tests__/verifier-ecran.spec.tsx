/** L'écran de « Vérifier une entreprise » : ce que la personne lit, et ce qui est annoncé. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ cookie: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (h.cookie ? { value: h.cookie } : undefined) }),
}));
vi.mock("../../verifier/actions", () => ({ verifierEntrepriseAction: "/verifier" }));

import { VerifierEntreprise } from "../VerifierEntreprise";

const rendu = async (resultat?: string) => {
  const boite = document.createElement("div");
  boite.innerHTML = renderToStaticMarkup(
    await VerifierEntreprise({ id: "d1", jeton: "jj", resultat }),
  );
  return { boite, zone: boite.querySelector('[role="status"]')! };
};

beforeEach(() => {
  h.cookie = "";
});

describe("VerifierEntreprise", () => {
  it("l'attente est annoncée avant l'envoi, et liée au bouton", async () => {
    const { boite } = await rendu();
    const bouton = boite.querySelector('button[type="submit"]')!;
    const id = bouton.getAttribute("aria-describedby")!;
    expect(boite.querySelector(`#${id}`)?.textContent).toContain("quelques secondes");
  });

  it("sans message, la zone d'annonce est déjà là, vide", async () => {
    const { zone } = await rendu();
    expect(zone.textContent).toBe("");
  });

  it("adresse tapée ou rechargée sans vérification : aucune réponse", async () => {
    expect((await rendu("disponible")).zone.textContent).toBe("");
    h.cookie = "non_disponible:12345678200010";
    expect((await rendu("disponible")).zone.textContent).toBe("");
  });

  it("« disponible » dit le numéro et que rien n'est réservé ; la zone prend le focus", async () => {
    h.cookie = "disponible:12345678200010";
    const { zone } = await rendu("disponible");
    expect(zone.textContent).toContain("Rien n'est réservé");
    expect(zone.textContent).toContain("Numéro vérifié : 123 456 782 00010");
    expect(zone.getAttribute("tabindex")).toBe("-1");
    expect(zone.hasAttribute("autofocus")).toBe(true);
  });

  it("« non disponible » donne une piste, la même pour toutes les causes", async () => {
    h.cookie = "non_disponible:12345678200010";
    expect((await rendu("non_disponible")).zone.textContent).toContain("contact@axion-ia.com");
  });
});
