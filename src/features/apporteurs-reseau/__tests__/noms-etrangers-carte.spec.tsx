// @vitest-environment node
// Carte de visite : le nom écrit est celui saisi, quelle que soit son écriture. Noms inventés.
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";

import { modeleCarte } from "../carte-visite";
import { rendreCartePdf } from "../carte-visite-pdf";

async function lignes(prenom: string, nom: string): Promise<string[]> {
  const modele = modeleCarte(
    { prenom, nom, telephone: "0600000000", email: "a@exemple.test" },
    { palette: "collaborateur", accord: "m", pageEnLigne: true, urlQr: "https://exemple.test/c/a" },
  );
  const pdf = await rendreCartePdf(modele, "recto");
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
    mergePages: true,
  });
  return text.split("\n").map((l) => l.trim());
}

describe("carte de visite : noms étrangers", () => {
  it.each([
    ["Łukasz", "Żółć-Şahin", "Łukasz", "Żółć-Şahin"],
    ["Ștefan", "Đặng", "Ștefan", "Đặng"],
    ["Анна", "Петрова", "Анна", "Петрова"],
    ["Jose\u0301", "Martin", "José", "Martin"],
    ["Camille", "Martin \u{1F600}", "Camille", "Martin"],
    ["Camille", "Martin", "Camille", "Martin"],
  ])(
    "« %s %s »",
    async (prenom, nom, p, n) => {
      const lus = await lignes(prenom, nom);
      expect(lus.join("\n")).toContain(`${p}\n${n}`);
    },
    60_000,
  );

  it("écriture non couverte : ni nom ni initiale", async () => {
    const lus = await lignes("小明", "王");
    expect(lus.filter(Boolean)[0]).toMatch(/^Collaborateur/);
  }, 60_000);
});
