import { describe, expect, it } from "vitest";
import { fautesFormulesRefusees } from "../doctrine-surface";
import { controlerSurfacePublication, resumerViolations } from "../barrieres-publication";

const base = { title: "Marge et trésorerie", metaTitle: "", metaDescription: "", bodyHtml: "" };

describe("formules refusées : faute dure dans titre, metaTitle, méta, intertitres", () => {
  it("bloque une formule refusée dans le titre", () => {
    const f = fautesFormulesRefusees({ ...base, title: "Le patron et son bilan" });
    expect(f.map((x) => `${x.code}@${x.champ}`)).toEqual(["formule-refusee:patron@titre"]);
  });
  it("bloque dans metaTitle, méta-description et intertitre", () => {
    const f = fautesFormulesRefusees({
      title: "Titre sain",
      metaTitle: "Mesurer, tester, trancher l'IA",
      metaDescription: "Rien n’engage la suite.",
      bodyHtml: "<h2>Du <em>temps perdu en tâches administratives</em> ?</h2><p>texte</p>",
    });
    expect(f.map((x) => x.champ)).toEqual(["metaTitre", "metaDescription", "intertitre[0]"]);
  });
  it("« chez vous » est refusé dans un titre, pas dans la méta ni le corps", () => {
    expect(fautesFormulesRefusees({ ...base, title: "L'IA chez vous" })).toHaveLength(1);
    expect(
      fautesFormulesRefusees({ ...base, bodyHtml: "<h3>Chez vous, vraiment</h3>" }),
    ).toHaveLength(1);
    expect(
      fautesFormulesRefusees({
        ...base,
        metaDescription: "Une équipe qui vient chez vous.",
        bodyHtml: "<p>On intervient chez vous le matin.</p>",
      }),
    ).toEqual([]);
  });
  it("aucun faux positif : patronat, corps libre, titre propre", () => {
    expect(
      fautesFormulesRefusees({
        ...base,
        title: "Le patronat face à l'IA",
        bodyHtml: "<h2>Marge</h2><p>Le patron cité par la source parle de temps perdu.</p>",
      }),
    ).toEqual([]);
  });
  it("la publication retient la fiche (code et champ dans le résumé)", () => {
    const f = controlerSurfacePublication(
      {
        title: "Chez vous, l'IA",
        metaTitle: "x",
        slug: "x",
        bodyHtml: "<p>ok</p>",
        bodyText: "ok",
      },
      { actualite: false, financementPublicAutorise: false },
    );
    expect(resumerViolations(f)).toContain("formule-refusee:chez vous@titre");
  });
});
