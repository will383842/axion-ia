import { afterEach, describe, expect, it, vi } from "vitest";
import { installerGardeNavigation, masquerProvenanceInterne } from "../garde-navigation";

type Fenetre = { clarity?: unknown; fbq?: unknown; _linkedin_partner_id?: unknown };
const w = window as unknown as Fenetre;
let retirer: () => void = () => {};

afterEach(() => {
  retirer();
  delete w.clarity;
  delete w.fbq;
  delete w._linkedin_partner_id;
  Reflect.deleteProperty(document, "referrer");
  window.history.replaceState(null, "", "/fr");
});

function installer() {
  const effets = { aller: vi.fn(), remplacer: vi.fn(), recharger: vi.fn() };
  retirer = installerGardeNavigation(effets);
  return effets;
}

describe("traceurs tiers déjà chargés", () => {
  it.each(["clarity", "fbq", "_linkedin_partner_id"] as const)(
    "%s : vers une page privée, chargement complet et l'adresse ne change pas ici",
    (nom) => {
      window.history.replaceState(null, "", "/fr");
      w[nom] = vi.fn();
      const effets = installer();
      window.history.pushState(null, "", "/fr/portail/acces/secret");
      expect(effets.aller).toHaveBeenCalledWith(
        `${window.location.origin}/fr/portail/acces/secret`,
      );
      expect(window.location.pathname).toBe("/fr");
      window.history.replaceState(null, "", "/fr/kx7-admin");
      expect(effets.remplacer).toHaveBeenCalledOnce();
    },
  );

  it("arrête l'enregistrement de Clarity avant de partir", () => {
    const clarity = vi.fn();
    w.clarity = clarity;
    installer();
    window.history.pushState(null, "", "/fr/portail");
    expect(clarity).toHaveBeenCalledWith("stop");
  });

  it("retour arrière vers une page privée : rechargement, aucun autre écouteur", () => {
    w.fbq = vi.fn();
    const effets = installer();
    const autre = vi.fn();
    window.addEventListener("popstate", autre);
    History.prototype.replaceState.call(window.history, null, "", "/fr/portail/x");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.removeEventListener("popstate", autre);
    expect(effets.recharger).toHaveBeenCalledOnce();
    expect(autre).not.toHaveBeenCalled();
  });

  it("vers une adresse dont un paramètre est un jeton : chargement complet, une seule fois", () => {
    w.fbq = vi.fn();
    const effets = installer();
    window.history.pushState(null, "", "/fr/apporteur-affaires/video/merci?j=secret");
    expect(effets.aller).toHaveBeenCalledWith(
      `${window.location.origin}/fr/apporteur-affaires/video/merci?j=secret`,
    );
    expect(window.location.search).toBe("");
    // Même chemin, seul le jeton s'ajoute.
    window.history.replaceState(null, "", "/fr?token=secret");
    expect(effets.remplacer).toHaveBeenCalledOnce();
  });

  it("page à jeton affichée, même adresse réécrite par le routeur : pas de rechargement", () => {
    History.prototype.replaceState.call(window.history, null, "", "/fr/appel/apporteur?j=secret");
    w.fbq = vi.fn();
    const effets = installer();
    window.history.replaceState({ a: 1 }, "", "/fr/appel/apporteur?j=secret");
    window.history.replaceState({ a: 1 }, "", "/fr/appel/apporteur?j=secret#haut");
    expect(effets.remplacer).not.toHaveBeenCalled();
  });

  it("paramètres publics changés : navigation ordinaire", () => {
    w.fbq = vi.fn();
    const effets = installer();
    window.history.pushState(null, "", "/fr/blog?page=2&utm_source=x");
    window.history.pushState(null, "", "/fr/videos/demo?t=42");
    expect(effets.aller).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?t=42");
  });

  it("sans traceur, ou vers une page publique : navigation ordinaire", () => {
    const effets = installer();
    window.history.pushState(null, "", "/fr/portail");
    expect(window.location.pathname).toBe("/fr/portail");
    w.fbq = vi.fn();
    window.history.pushState(null, "", "/fr/formations");
    expect(window.location.pathname).toBe("/fr/formations");
    expect(effets.aller).not.toHaveBeenCalled();
  });
});

describe("adresse de provenance", () => {
  const poser = (valeur: string) =>
    Object.defineProperty(document, "referrer", { configurable: true, get: () => valeur });

  it("de notre site : réduite à l'origine", () => {
    const espion = vi.spyOn(Document.prototype, "referrer", "get");
    espion.mockReturnValue(`${window.location.origin}/fr/portail/acces/secret`);
    masquerProvenanceInterne();
    expect(document.referrer).toBe(`${window.location.origin}/`);
    espion.mockRestore();
  });

  it("d'un autre site : inchangée", () => {
    const espion = vi.spyOn(Document.prototype, "referrer", "get");
    espion.mockReturnValue("https://www.google.com/");
    masquerProvenanceInterne();
    expect(document.referrer).toBe("https://www.google.com/");
    espion.mockRestore();
    poser("");
  });
});
