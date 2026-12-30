// @vitest-environment node
// REFONTE-494 — guide au dessin 2027 : MÊMES mots que le gabarit d'avant (liste relevée sur son rendu, fixture),
// tout le texte du contenu est écrit, cadre et slogan présents.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";

import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import { lireLivre, textesLivre } from "../contenu-livre";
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
