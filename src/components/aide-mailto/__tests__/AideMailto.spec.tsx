import { readFileSync } from "node:fs";
import path from "node:path";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AideMailto } from "../AideMailto";

vi.mock("next/navigation", () => ({ usePathname: () => "/fr/mes-donnees" }));

const HREF = "mailto:contact@axion-ia.com?subject=Objet&body=Corps";

function lien(href = HREF): HTMLAnchorElement {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = "Écrire";
  document.body.append(a);
  return a;
}
const panneau = () => document.querySelector<HTMLElement>('[role="dialog"]');
const bouton = (nom: string) =>
  [...panneau()!.querySelectorAll("button, a")].find((e) => e.textContent === nom) as HTMLElement;

/** Clique et laisse l'import dynamique se résoudre. */
async function cliquer(a: HTMLElement) {
  // La page ne doit pas avoir empêché le lien ; on l'arrête ensuite (jsdom ne sait pas naviguer).
  let suivi = false;
  const retenir = (e: Event) => {
    suivi = !e.defaultPrevented;
    e.preventDefault();
  };
  window.addEventListener("click", retenir);
  fireEvent.click(a);
  window.removeEventListener("click", retenir);
  await import("../panneau");
  await act(async () => {});
  return suivi;
}

function pressePapiers(writeText: (t: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

beforeEach(() => {
  window.history.replaceState(null, "", "/fr/mes-donnees");
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("AideMailto", () => {
  it("ouvre le panneau sans empêcher le lien, et lui donne le focus", async () => {
    render(<AideMailto />);
    expect(await cliquer(lien())).toBe(true); // pas de preventDefault
    expect(panneau()?.textContent).toContain("contact@axion-ia.com");
    expect(document.activeElement).toBe(panneau());
  });

  it.each([
    ["Ouvrir dans Gmail", "to=contact%40axion-ia.com&su=Objet&body=Corps"],
    ["Ouvrir dans Outlook", "to=contact%40axion-ia.com&subject=Objet&body=Corps"],
  ])("%s : un bouton qui ouvre la messagerie, sans aucun href", async (nom, attendu) => {
    const ouvrir = vi.spyOn(window, "open").mockReturnValue(null);
    render(<AideMailto />);
    await cliquer(lien());
    expect(panneau()!.querySelectorAll("a, [href]")).toHaveLength(0);
    const b = bouton(nom) as HTMLButtonElement;
    expect(b.tagName).toBe("BUTTON");
    expect(b.type).toBe("button");
    fireEvent.click(b);
    expect(ouvrir).toHaveBeenCalledOnce();
    expect(ouvrir).toHaveBeenCalledWith(
      expect.stringContaining(attendu),
      "_blank",
      "noopener,noreferrer",
    );
    ouvrir.mockRestore();
  });

  it("le clic sur Gmail ne remonte pas jusqu'à la mesure d'audience", async () => {
    render(<AideMailto />);
    await cliquer(lien());
    const ouvrir = vi.spyOn(window, "open").mockReturnValue(null);
    const espion = vi.fn();
    document.addEventListener("click", espion);
    fireEvent.click(bouton("Ouvrir dans Gmail"));
    ouvrir.mockRestore();
    document.removeEventListener("click", espion);
    expect(espion).not.toHaveBeenCalled();
  });

  it("copie l'adresse et l'annonce", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    pressePapiers(writeText);
    render(<AideMailto />);
    await cliquer(lien());
    await act(async () => void fireEvent.click(bouton("Copier l’adresse")));
    expect(writeText).toHaveBeenCalledWith("contact@axion-ia.com");
    expect(panneau()!.querySelector("[aria-live]")!.textContent).toBe("Adresse copiée");
  });

  it("copie refusée : sélectionne l'adresse et le dit", async () => {
    pressePapiers(() => Promise.reject(new Error("refus")));
    render(<AideMailto />);
    await cliquer(lien());
    await act(async () => void fireEvent.click(bouton("Copier l’adresse")));
    expect(window.getSelection()!.toString()).toBe("contact@axion-ia.com");
    expect(panneau()!.querySelector("[aria-live]")!.textContent).toContain("Copie impossible");
  });

  it.each(["Échap", "Fermer"])("%s ferme et rend le focus au lien", async (geste) => {
    render(<AideMailto />);
    const a = lien();
    await cliquer(a);
    if (geste === "Échap") fireEvent.keyDown(document, { key: "Escape" });
    else {
      bouton("Fermer").focus();
      fireEvent.click(bouton("Fermer"));
    }
    expect(panneau()).toBeNull();
    expect(document.activeElement).toBe(a);
  });

  it("un seul panneau à la fois", async () => {
    render(<AideMailto />);
    await cliquer(lien());
    await cliquer(lien("mailto:presse@axion-ia.com"));
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(panneau()!.textContent).toContain("presse@axion-ia.com");
  });

  it.each(["mailto:?subject=Article&body=x", "mailto:pas%20une%20adresse"])(
    "ignore %s",
    async (href) => {
      render(<AideMailto />);
      await cliquer(lien(href));
      expect(panneau()).toBeNull();
    },
  );

  it("rien dans la console, même si le préfixe ne contient pas « admin »", async () => {
    render(<AideMailto />);
    const coquille = document.createElement("div");
    coquille.className = "admin-layout-v2";
    document.body.append(coquille);
    await cliquer(lien());
    expect(panneau()).toBeNull();
  });
});

describe("seconde protection de la console", () => {
  it("rien pour un lien dans `.cc-app`, même sur un chemin public", async () => {
    render(<AideMailto />);
    const coquille = document.createElement("div");
    coquille.className = "cc-app";
    const a = lien();
    coquille.append(a);
    document.body.append(coquille);
    await cliquer(a);
    expect(panneau()).toBeNull();
  });
});

describe("montage", () => {
  const lire = (f: string) => readFileSync(path.resolve(process.cwd(), f), "utf8");

  it.each(["[locale]", "apporteur", "formateur", "maintenance", "questionnaire", "tour-france-ia"])(
    "la racine publique %s porte la pièce",
    (racine) => {
      expect(lire(`src/app/${racine}/layout.tsx`)).toContain("<AideMailto />");
    },
  );

  it.each([
    "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx",
    "src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/layout.tsx",
  ])("la console ne la monte pas : %s", (f) => {
    expect(lire(f)).not.toContain("AideMailto");
  });
});
