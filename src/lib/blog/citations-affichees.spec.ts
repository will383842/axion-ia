import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nettoyerCitations } from "./citations-affichees";

describe("nettoyerCitations", () => {
  it("retire l'accent grave final, brut ou encodé", () => {
    const [a, b] = nettoyerCitations([
      { url: "https://exemple.fr/rncp/`", name: "https://exemple.fr/rncp/`" },
      { url: "https://exemple.fr/a%60 ", name: "Source" },
    ]);
    expect(a).toEqual({ url: "https://exemple.fr/rncp/", name: "https://exemple.fr/rncp/" });
    expect(b).toEqual({ url: "https://exemple.fr/a", name: "Source" });
  });

  it("laisse intacte une adresse saine et les autres champs", () => {
    const c = { url: "https://exemple.fr/x?q=1", name: "Source", publisher: "P" };
    expect(nettoyerCitations([c])).toEqual([c]);
  });

  it("la page d'un article passe ses citations par ce nettoyage", () => {
    const page = readFileSync(
      join(process.cwd(), "src", "app", "[locale]", "blog", "[slug]", "page.tsx"),
      "utf8",
    );
    expect(page).toContain("nettoyerCitations(");
  });
});
