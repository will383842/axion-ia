import { describe, expect, it } from "vitest";
import {
  VERSION_GUIDE,
  FORMAT_VERSION_GUIDE,
  etatGuide,
  versionGuideComplete,
} from "../version-guide";

/**
 * Empreinte FIGÉE du texte du guide. Si ce test rougit, le texte du guide (ou un fait qu'il
 * insère) a changé : monter VERSION_GUIDE dans brand/version-guide.ts, puis recopier ici la
 * nouvelle valeur de versionGuideComplete().
 */
const VERSION_FIGEE = "v2.0-ce5f83b5";

describe("version du guide de conviction", () => {
  it("a le format vX.Y-xxxxxxxx", () => {
    expect(VERSION_GUIDE).toBe("v2.0");
    expect(versionGuideComplete()).toMatch(/^v2\.0-[0-9a-f]{8}$/);
    expect(versionGuideComplete()).toMatch(FORMAT_VERSION_GUIDE);
  });

  it("garde une empreinte figée", () => {
    expect(
      versionGuideComplete(),
      "Le texte du guide a changé. Montez VERSION_GUIDE (brand/version-guide.ts), puis mettez à jour VERSION_FIGEE dans ce test.",
    ).toBe(VERSION_FIGEE);
  });

  it("le mot « true » exact donne ok et la version", () => {
    expect(etatGuide({ CONTENU_GUIDE_CONVICTION_V1: "true" })).toEqual({
      ok: true,
      version: versionGuideComplete(),
    });
  });

  it.each([
    [undefined, "absent"],
    ["false", "eteint"],
    ["TRUE", "valeur_invalide"],
    ["1", "valeur_invalide"],
  ])("réglage %s : refus « %s » avec une phrase", (valeur, motif) => {
    const etat = etatGuide({ CONTENU_GUIDE_CONVICTION_V1: valeur });
    expect(etat).toMatchObject({ ok: false, motif });
    expect(etat.ok === false && etat.phrase.length > 0).toBe(true);
  });
});
