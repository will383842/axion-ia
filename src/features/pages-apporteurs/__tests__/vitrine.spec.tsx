/** Les aperçus dessinés (plan envie-2027, lot B). Le bloc `Vitrine` qui les pose arrive avec la trame (lot C). */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ApercuCarte } from "../apercus/ApercuCarte";
import { ApercuEspace } from "../apercus/ApercuEspace";
import { ApercuPageWeb } from "../apercus/ApercuPageWeb";
import { Montage } from "../apercus/Montage";
import { MARQUE, MENTION_EXEMPLE, MOTS_DES_APERCUS, motsDesApercus } from "../apercus/mots";
import { RACINE } from "./essais";

/** Les dessins se contrôlent carte allumée ; l'état éteint a son propre fichier (`apercu-carte-eteinte`). */
vi.mock("../apercus/mots", async (original) => ({
  ...(await original<typeof import("../apercus/mots")>()),
  APERCU_CARTE_AFFICHE: true,
}));

const APERCUS = [
  ["espace", ApercuEspace],
  ["page", ApercuPageWeb],
  ["carte", ApercuCarte],
] as const;

/** Le texte lu à l'écran, balises ôtées et entités de l'apostrophe rendues. */
const lu = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const tous = renderToStaticMarkup(
  <>
    {APERCUS.map(([nom, Apercu]) => (
      <div key={nom}>
        <Apercu idLegende={`leg-${nom}`} />
        <p id={`leg-${nom}`}>Légende</p>
      </div>
    ))}
  </>,
);

describe("aperçus", () => {
  it("trois images nommées par une légende présente, au dessin caché", () => {
    expect(tous.match(/<figure [^>]*role="img"/g)).toHaveLength(3);
    for (const [nom] of APERCUS) {
      expect(tous).toContain(`aria-labelledby="leg-${nom}"`);
      expect(tous).toContain(`id="leg-${nom}"`);
    }
    expect(tous.match(/class="aa-ap-cadre" aria-hidden="true"/g)).toHaveLength(3);
  });

  it("portent tous les mots déclarés au contrôle, et la mention d'exemple", () => {
    for (const m of [...MOTS_DES_APERCUS, MENTION_EXEMPLE]) expect(lu(tous)).toContain(m);
    expect(lu(tous)).not.toMatch(/offert|classement|\d+\s*jours|€|%/i);
  });

  it("chacun porte la mention d'exemple sous le dessin, sauf en compact", () => {
    for (const [, Apercu] of APERCUS) {
      expect(renderToStaticMarkup(<Apercu idLegende="x" />)).toContain(
        `<p class="aa-ap-fictif">${MENTION_EXEMPLE}</p></div></figure>`,
      );
      expect(renderToStaticMarkup(<Apercu compact />)).not.toContain("aa-ap-fictif");
    }
  });

  it("en compact : des barres, la marque pour seul mot, aucune image nommée", () => {
    for (const [, Apercu] of APERCUS) {
      const html = renderToStaticMarkup(<Apercu compact />);
      expect(html).not.toContain('role="img"');
      expect(html).toMatch(/class="aa-ap aa-ap--(espace|page|carte) aa-ap--compact"/);
      expect(lu(html).split(MARQUE).join("").trim()).toBe("");
    }
  });

  it("le montage est caché en entier, avec une miniature qui existe et sans texte de remplacement", () => {
    const html = renderToStaticMarkup(<Montage />);
    expect(html).toMatch(/^(<link[^>]*>)?<div class="aa-montage" aria-hidden="true">/);
    const src = html.match(/<img [^>]*src="([^"]+)"/)![1]!;
    expect(existsSync(join(RACINE, "public", src))).toBe(true);
    expect(html).toContain('alt=""');
    expect(html).not.toContain("aa-ap-verso");
  });

  it("sans la carte, ses mots sortent de la liste", () => {
    expect(motsDesApercus(false).join(" ")).not.toMatch(/carte|Collaboratrice Axion|Exemple/);
  });

  it("la feuille des aperçus reste sous 9 ko", () => {
    const css = readFileSync(join(RACINE, "public/refonte/pages/pages-apporteurs-v1.css"));
    expect(css.byteLength).toBeLessThan(9_000);
  });
});
