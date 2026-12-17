import { describe, expect, it } from "vitest";
import {
  PAGES_REELLES_MAX,
  normaliserLienInterne,
  pagesProchesDuTitre,
  retirerLiensHorsListe,
} from "./pages-reelles";

describe("pages réelles (lot 6)", () => {
  it("normalise les liens : origine, requête et barre finale retirées ; hors /fr = null", () => {
    expect(normaliserLienInterne("https://axion-ia.com/fr/x/?a=1#b")).toBe("/fr/x");
    expect(normaliserLienInterne("/en/x")).toBeNull();
    expect(normaliserLienInterne("https://autre.com/blog")).toBeNull();
  });

  it("les pages proches du titre : recoupement de mots, /appel et /en écartés, 40 au plus", () => {
    const carte = new Map<string, string>([
      ["notes de frais automatiser", "https://axion-ia.com/fr/notes-de-frais"],
      ["automatiser comptabilite", "https://axion-ia.com/fr/compta"],
      ["notes frais appel", "https://axion-ia.com/appel"],
      ["notes frais anglais", "https://axion-ia.com/en/expenses"],
      ["recette gateau", "https://axion-ia.com/fr/gateau"],
    ]);
    expect(pagesProchesDuTitre(carte, "Automatiser les notes de frais")).toEqual([
      "/fr/notes-de-frais",
      "/fr/compta",
    ]);
    const grosse = new Map<string, string>();
    for (let i = 0; i < 100; i += 1) grosse.set(`budget ${i}`, `https://axion-ia.com/fr/p${i}`);
    expect(pagesProchesDuTitre(grosse, "Budget IA")).toHaveLength(PAGES_REELLES_MAX);
  });

  it("retire tout lien hors liste", () => {
    expect(retirerLiensHorsListe(["/fr/a", "/fr/b/", "/x"], ["/fr/b", "/fr/c"])).toEqual(["/fr/b"]);
  });

  it("URL absolue du site : gardée sous forme /fr/… ; autre domaine : retiré", () => {
    expect(
      retirerLiensHorsListe(
        [
          "https://axion-ia.com/fr/b/?x=1",
          "https://autre.com/fr/b",
          "https://evil.axion-ia.com.fr/fr/b",
        ],
        ["/fr/b"],
      ),
    ).toEqual(["/fr/b"]);
  });

  it("dédoublonne : « /fr/a » et l'URL absolue « https://axion-ia.com/fr/a/ » ne donnent qu'un lien", () => {
    expect(
      retirerLiensHorsListe(["/fr/a", "https://axion-ia.com/fr/a/", "/fr/a/"], ["/fr/a"]),
    ).toEqual(["/fr/a"]);
  });

  it("pertinence : mots distincts, mots vides ignorés, jamais la somme", () => {
    const carte = new Map<string, string>();
    for (let i = 0; i < 8; i += 1) {
      carte.set(`comment faire pour avec ${i} votre entreprise`, "https://axion-ia.com/fr/bruit");
    }
    carte.set("notes de frais automatiser", "https://axion-ia.com/fr/notes-de-frais");
    carte.set("pme notes frais", "https://axion-ia.com/fr/notes-de-frais");
    expect(
      pagesProchesDuTitre(carte, "Comment automatiser les notes de frais pour une PME")[0],
    ).toBe("/fr/notes-de-frais");
    expect(pagesProchesDuTitre(carte, "Comment faire pour votre entreprise")).toEqual([]);
  });
});
