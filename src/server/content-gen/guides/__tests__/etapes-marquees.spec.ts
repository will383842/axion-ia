import { describe, expect, it } from "vitest";
import { buildToc } from "@/lib/knowledge/article-enrich";
import { etapesMarquees } from "../etapes-marquees";

const h2 = (n: number, titre: string) =>
  `<h2 id="etape-${n}" data-section="etape-guide">${titre}</h2>`;

const CORPS = [
  "<p>Introduction.</p>",
  h2(1, "Étape 1 : Cadrer"),
  "<p>Lister les <strong>besoins</strong>.</p><p>Suite.</p>",
  h2(2, "Étape 2 : Tester"),
  "<ul><li>Un essai</li><li>puis deux</li></ul>",
  h2(3, "Étape 3 : Déployer"),
  '<p></p><p>Former l’équipe.</p><section id="sources-axion"><h2>Sources</h2><p>Liste</p></section>',
].join("\n");

describe("etapesMarquees", () => {
  it("lit les étapes marquées dans l'ordre, avec nom, ancre et premier paragraphe", () => {
    expect(etapesMarquees(CORPS)).toEqual([
      {
        nom: "Étape 1 : Cadrer",
        ancre: "etape-1",
        ancreSommaire: "etape-1-cadrer",
        texte: "Lister les besoins.",
      },
      {
        nom: "Étape 2 : Tester",
        ancre: "etape-2",
        ancreSommaire: "etape-2-tester",
        texte: "Un essai puis deux",
      },
      {
        nom: "Étape 3 : Déployer",
        ancre: "etape-3",
        ancreSommaire: "etape-3-deployer",
        texte: "Former l’équipe.",
      },
    ]);
  });

  it("donne les ancres réellement posées par le sommaire de la page", () => {
    const rendu = buildToc(CORPS).html;
    for (const e of etapesMarquees(CORPS)) expect(rendu).toContain(`id="${e.ancreSommaire}"`);
  });

  it("rend une liste vide sans marqueur", () => {
    expect(etapesMarquees(CORPS.replace(/ data-section="etape-guide"/g, ""))).toEqual([]);
    expect(etapesMarquees("")).toEqual([]);
  });

  it("ne prend ni un autre h2, ni un faux marqueur écrit dans une valeur", () => {
    const html = [
      "<h2 title='data-section=\"etape-guide\"'>Faux</h2><p>x</p>",
      '<h2 data-section="etape-guide-bis">Faux aussi</h2><p>x</p>',
      h2(1, "Vraie"),
      "<p>Texte.</p>",
      "<h2>Conclusion</h2><p>Hors étape.</p>",
    ].join("");
    expect(etapesMarquees(html).map((e) => [e.nom, e.texte])).toEqual([["Vraie", "Texte."]]);
  });

  it("tient le HTML hostile : attributs en plus, majuscules, entités, « > » dans une valeur", () => {
    const html =
      `<H2 class="a" title="a > b" DATA-SECTION='etape-guide' ID='x1'>L&#39;essai&nbsp;: <em>A &amp; B</em></H2>` +
      `<P class="b">Coût &lt; budget &amp; délai.</P>`;
    expect(etapesMarquees(html)).toMatchObject([
      { nom: "L'essai : A & B", ancre: "x1", texte: "Coût < budget & délai." },
    ]);
  });
});
