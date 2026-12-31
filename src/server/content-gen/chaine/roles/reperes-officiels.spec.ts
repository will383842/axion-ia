/**
 * Relecture du train 11 : un article qui cite les repères de droit n'est plus retenu pour « lien
 * hors catalogue » ; ces adresses n'entrent pas pour autant dans les sources proposées d'office.
 */
import { describe, expect, it } from "vitest";
import { detectHallucinations } from "@/data/external-links/helpers";
import { selectExternalLinksPure } from "@/data/external-links/helpers-server-safe";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { reperesPour } from "./reperes-droit";

const ADRESSES = reperesPour(["AI Act et ISO 9001"]).map((f) => f.url);

describe("repères officiels au catalogue", () => {
  it("les trois adresses sont connues", () => {
    expect(ADRESSES).toEqual([
      "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
      "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
      "https://www.iso.org/standard/9001",
    ]);
    const html = ADRESSES.map((u) => `<a href="${u}">texte</a>`).join(" ");
    expect(detectHallucinations(html).hallucinated).toEqual([]);
  });

  it("elles ne sont pas proposées à des articles sans rapport", () => {
    const choisies = selectExternalLinksPure(ALL_EXTERNAL_LINKS, {
      count: ALL_EXTERNAL_LINKS.length,
    }).map((l) => l.url);
    for (const u of ADRESSES) expect(choisies).not.toContain(u);
  });
});
