// @vitest-environment node
// REFONTE-494 — guide au dessin 2027 : MÊMES mots que le gabarit d'avant (liste relevée sur son rendu, fixture),
// tout le texte du contenu est écrit, cadre et slogan présents.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { BORNES_LIVRE_V2, lireLivre, textesLivre } from "../contenu-livre";
import { rendreLivrePdfDetail } from "../guide-livre-pdf";

const lire = (nom: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", nom), "utf8"));
const lu = lireLivre(lire("guide-livre-v2.json").contenu);
if (!lu.ok) throw new Error("fixture v2 invalide");
const livre = lu.livre;

const net = (t: string): string =>
  t
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

describe("guide livre au dessin 2027", () => {
  it("écrit les mêmes mots qu'avant, tout le contenu, et le slogan", async () => {
    const r = await rendreLivrePdfDetail(livre, "gde-livre-essai-01");
    const proxy = await getDocumentProxy(new Uint8Array(r.pdf));
    const { text: pages } = await extractText(proxy, { mergePages: false });
    const tout = pages.join("\n");

    const mots = new Set(tout.toLowerCase().match(/\p{L}{2,}/gu));
    const avant = lire("guide-livre-mots-avant.json") as string[];
    // Deux lettres : un artefact de découpe de l'extraction (« tr »), pas un mot.
    expect(avant.filter((m) => m.length > 2 && !mots.has(m))).toEqual([]);

    // Le corps, sans les lignes du cadre (un paragraphe peut passer d'une page à l'autre).
    const corps = net(
      pages
        .map((p) =>
          p
            .split("\n")
            .filter(
              (l) =>
                !/^(Guide pratique ·|AXION IA SAS ·|contact@|Axion-IA\.com ·|Nous transformons)/.test(
                  l,
                ) && l.trim() !== livre.titre,
            )
            .join("\n"),
        )
        .join("\n"),
    );
    // « edition » est l'année de couverture, « conclusion » peut être vide : seuls les vrais textes.
    const absents = textesLivre(livre).filter((t) => net(t) !== "" && !corps.includes(net(t)));
    expect(absents).toEqual([]);

    expect(net(pages[0]!)).toContain(net(SLOGAN_AXION_COURT));
    pages.slice(1, -1).forEach((p, i) => expect(p).toContain(`Page ${i + 2} / ${pages.length}`));
  }, 120_000);
});

describe("glossaire à la borne du schéma", () => {
  it("toutes les définitions sont entières, chacune sur une seule page", async () => {
    const { max } = BORNES_LIVRE_V2.glossaire;
    const phrase = "une suite de mots ordinaires qui remplit la définition sans rien couper ";
    const glossaire = Array.from({ length: max }, (_, i) => ({
      terme: `Terme numéro ${i + 1} ${phrase.repeat(2)}`.slice(0, 80),
      definition: `Début ${i + 1} ${phrase.repeat(8)}`.slice(0, 392) + ` fin ${i + 1}.`,
    }));
    const borne = lireLivre({ ...livre, glossaire });
    if (!borne.ok) throw new Error(borne.erreur);
    const r = await rendreLivrePdfDetail(borne.livre, "gde-livre-essai-01");
    expect(r.pagesPasse1).toBe(r.pagesPasse2);
    const proxy = await getDocumentProxy(new Uint8Array(r.pdf));
    const { text } = await extractText(proxy, { mergePages: false });
    const pages = text.map(net);
    for (const g of glossaire) {
      expect(
        pages.filter((p) => p.includes(net(g.definition))),
        g.terme,
      ).toHaveLength(1);
      expect(
        pages.some((p) => p.includes(net(g.terme))),
        g.terme,
      ).toBe(true);
    }
    // Le texte extrait ne dit rien de la place : on lit les positions. Aucune ligne du glossaire
    // sur une autre, ni sous le bas de la zone de texte (marge basse de 20 mm).
    for (let n = r.numeros["glossaire"]!; n < proxy.numPages; n += 1) {
      const { items } = await (await proxy.getPage(n)).getTextContent();
      const lignes = items.flatMap((i) =>
        "str" in i && i.str.trim() !== ""
          ? [{ str: i.str, x: i.transform[4] as number, y: i.transform[5] as number }]
          : [],
      );
      const definitions = lignes.filter((l) => /ordinaires|remplit|couper|fin \d+\./.test(l.str));
      expect(definitions.filter((l) => l.y < (20 * 72) / 25.4)).toEqual([]);
      const chevauchements = definitions.filter((l) =>
        definitions.some((o) => o !== l && Math.abs(o.x - l.x) < 1 && Math.abs(o.y - l.y) < 9),
      );
      expect(chevauchements).toEqual([]);
    }
  }, 120_000);
});
