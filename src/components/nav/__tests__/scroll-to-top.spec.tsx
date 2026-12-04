/**
 * ScrollToTop — la nouvelle page s'ouvre tout en haut.
 *
 * ## Ce que ces tests verrouillent
 *
 * Mesuré en production : un clic sur « Écrire à Axion-IA » en bas de
 * /fr/equipe/williams (scrollY=9049) ouvrait /fr/contact à scrollY=81 (haut
 * de page caché sous l'en-tête collant) ; sur téléphone la page ne remontait
 * pas du tout. `html { scroll-behavior: smooth }` transformait la remontée
 * en animation interrompue par le chargement.
 *
 * Le contrat :
 *   - changement de pathname → window.scrollTo(0, 0) en « instant » ;
 *   - adresse avec ancre (#…) → pas d'appel (le navigateur va à l'ancre) ;
 *   - bouton Précédent/Suivant (popstate) → pas d'appel (restauration native).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render } from "@testing-library/react";

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn<() => string>(),
}));

vi.mock("next/navigation", () => ({
  usePathname: usePathnameMock,
}));

import { ScrollToTop } from "../ScrollToTop";

describe("ScrollToTop", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/fr/equipe/williams");
    usePathnameMock.mockReturnValue("/fr/equipe/williams");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
  });

  it("changement de pathname → window.scrollTo(0, 0) instantané", () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<ScrollToTop />);
    expect(scrollToSpy).not.toHaveBeenCalled();

    usePathnameMock.mockReturnValue("/fr/contact");
    rerender(<ScrollToTop />);

    expect(scrollToSpy).toHaveBeenCalledTimes(1);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
  });

  it("adresse avec ancre (#…) → scrollTo non appelé, le navigateur va à l'ancre", () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<ScrollToTop />);

    window.history.replaceState(null, "", "/fr/faq#tarifs");
    usePathnameMock.mockReturnValue("/fr/faq");
    rerender(<ScrollToTop />);

    expect(scrollToSpy).not.toHaveBeenCalled();
  });

  it("bouton Précédent (popstate) → scrollTo non appelé, position restaurée par le navigateur", () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<ScrollToTop />);

    window.dispatchEvent(new PopStateEvent("popstate"));
    usePathnameMock.mockReturnValue("/fr/equipe");
    rerender(<ScrollToTop />);

    expect(scrollToSpy).not.toHaveBeenCalled();
  });

  it("popstate SANS changement de pathname, puis clic normal → la remontée a bien lieu", () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<ScrollToTop />);

    // Retour entre deux ancres de la même page : popstate, pathname inchangé.
    window.dispatchEvent(new PopStateEvent("popstate"));
    rerender(<ScrollToTop />);
    expect(scrollToSpy).not.toHaveBeenCalled();

    // Clic normal sur un lien vers une autre page.
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    usePathnameMock.mockReturnValue("/fr/contact");
    rerender(<ScrollToTop />);

    expect(scrollToSpy).toHaveBeenCalledTimes(1);
  });

  it("nouveau rendu sur le même pathname (mode strict, query string) → scrollTo non appelé", () => {
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const { rerender } = render(<ScrollToTop />);
    rerender(<ScrollToTop />);
    rerender(<ScrollToTop />);
    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
