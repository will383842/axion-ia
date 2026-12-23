// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FENETRE_ANTI_BOUCLE_MS,
  estFichierManquant,
  rechargerSiFichierManquant,
} from "../rechargement-fichier-manquant";

const manquant = { name: "ChunkLoadError", message: "Loading chunk 43066 failed." };

describe("rechargement après un fichier manquant", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T20:00:00Z"));
    window.sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reconnaît les messages de fichier manquant, pas les autres erreurs", () => {
    expect(estFichierManquant(manquant)).toBe(true);
    expect(estFichierManquant({ message: "Loading CSS chunk 12 failed." })).toBe(true);
    expect(estFichierManquant({ message: "Importing a module script failed." })).toBe(true);
    expect(estFichierManquant({ name: "TypeError", message: "x is undefined" })).toBe(false);
    expect(estFichierManquant({ message: "Load failed" })).toBe(false);
  });

  it("ne recharge qu'une fois, puis de nouveau après la fenêtre", () => {
    const recharger = vi.fn();
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(true);
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(false);
    expect(recharger).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FENETRE_ANTI_BOUCLE_MS);
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(true);
    expect(recharger).toHaveBeenCalledTimes(2);
  });

  it("ne recharge pas pour une autre erreur, ni si le stockage est refusé", () => {
    const recharger = vi.fn();
    expect(rechargerSiFichierManquant(new Error("autre"), recharger)).toBe(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(false);
    expect(recharger).not.toHaveBeenCalled();
  });

  it("ne recharge pas hors ligne, sans rien écrire dans sessionStorage", () => {
    const enLigne = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    const recharger = vi.fn();
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(false);
    expect(recharger).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
    enLigne.mockReturnValue(true);
    expect(rechargerSiFichierManquant(manquant, recharger)).toBe(true);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it.each(["src/app/[locale]/error.tsx", "src/app/global-error.tsx"])(
    "%s appelle le rechargement",
    (fichier) => {
      expect(readFileSync(fichier, "utf8")).toContain("rechargerSiFichierManquant(error)");
    },
  );
});
