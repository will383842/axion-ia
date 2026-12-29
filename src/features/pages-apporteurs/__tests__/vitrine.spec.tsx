/** Les aperçus dessinés (plan envie-2027, lot B) et le bloc `Vitrine` qui les pose (lot C). */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ApercuCarte } from "../apercus/ApercuCarte";
import { DOSSIER_COMMUN } from "../apercus/Ecrans";
import { Montage } from "../apercus/Montage";
import { ECRANS, MARQUE, MENTION_EXEMPLE, MOTS_DES_APERCUS, motsDesApercus } from "../apercus/mots";
import { Vitrine } from "../blocs/Vitrine";
import { Ambiance } from "../blocs/Ambiance";
import { chiffresPages } from "../chiffres";
import { FLYERS } from "../formules";
import { developper } from "../jetons";
import { REGISTRE } from "../registre";
import { FAMILLES, pageSchema } from "../types";
import { RACINE, contenusPresents } from "./essais";

const lireBrut = (slug: string) => contenusPresents().find((e) => e.slug === slug)!.brut;

/** Les dessins se contrôlent carte allumée ; l'état éteint a son propre fichier (`apercu-carte-eteinte`). */
vi.mock("../apercus/mots", async (original) => ({
  ...(await original<typeof import("../apercus/mots")>()),
  APERCU_CARTE_AFFICHE: true,
}));

/** Le texte lu à l'écran, balises ôtées et entités de l'apostrophe rendues. */
const lu = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const carte = renderToStaticMarkup(<ApercuCarte idLegende="leg-carte" />);

describe("bloc Vitrine", () => {
  it.each(FAMILLES)(
    "famille %s : les écrans, leurs notes et leurs légendes, ni promesse ni délai",
    (f) => {
      const slug = REGISTRE.find((e) => e.famille === f)!.slug;
      const page = developper(pageSchema.parse(lireBrut(slug)), chiffresPages(true));
      const html = renderToStaticMarkup(<Vitrine page={page} depuis="essai" />);
      expect(html.match(/<figcaption id="vitrine-(espace|page)"/g)).toHaveLength(2);
      for (const e of Object.values(ECRANS)) expect(lu(html)).not.toContain(e.alt);
      for (const m of MOTS_DES_APERCUS) expect(html.replace(/&#x27;/g, "'")).toContain(m);
      expect(lu(html)).toContain(MENTION_EXEMPLE);
      expect(lu(html)).not.toMatch(/offert|classement|\d+\s*jours/i);
      expect(html).toContain("?depuis=essai-vitrine");
    },
  );
});

describe("ambiance", () => {
  const page = pageSchema.parse(lireBrut("retraite-apporteur-d-affaires"));
  it("trois textes propres, des personnages cachés aux lecteurs d'écran", () => {
    const html = renderToStaticMarkup(<Ambiance page={page} />);
    expect(html.match(/<svg class="aa-amb-p"[^>]*aria-hidden="true"/g)).toHaveLength(3);
    for (const t of [page.ambiance!.parler, page.ambiance!.avancer, page.ambiance!.simples])
      expect(lu(html)).toContain(t);
  });
  it("sans texte, rien", () => {
    expect(renderToStaticMarkup(<Ambiance page={{ ...page, ambiance: undefined }} />)).toBe("");
  });
});

describe("aperçus", () => {
  it("chaque image commune existe : écrans, détails du téléphone, cinq flyers", () => {
    const noms = [
      ...Object.keys(ECRANS).flatMap((n) => [n, `${n}-telephone`]),
      ...FLYERS.map((f) => f.fichier),
    ];
    expect(noms).toHaveLength(9);
    for (const n of noms)
      expect(existsSync(join(RACINE, "public", DOSSIER_COMMUN, `${n}.webp`)), n).toBe(true);
  });

  it("la carte : nommée par sa légende, mention d'exemple, et des barres seules en compact", () => {
    expect(carte).toContain('aria-labelledby="leg-carte"');
    expect(lu(carte)).toContain(MENTION_EXEMPLE);
    expect(lu(carte)).not.toMatch(/offert|classement|\d+\s*jours|€|%/i);
    const compact = renderToStaticMarkup(<ApercuCarte compact />);
    expect(compact).not.toContain("aa-ap-fictif");
    expect(lu(compact).split(MARQUE).join("").trim()).toBe("");
  });

  it("le montage est caché en entier, trois images qui existent, sans texte de remplacement", () => {
    const html = renderToStaticMarkup(<Montage />);
    expect(html).toMatch(/^(<link[^>]*>)?<div class="aa-montage" aria-hidden="true">/);
    const images = [...html.matchAll(/<img [^>]*src="([^"]+)"[^>]*>/g)];
    expect(images).toHaveLength(3);
    for (const [balise, src] of images) {
      expect(balise).toContain('alt=""');
      expect(existsSync(join(RACINE, "public", src!)), src).toBe(true);
    }
    expect(html).not.toContain("aa-ap-verso");
  });

  it("sans la carte, ses mots sortent de la liste", () => {
    expect(motsDesApercus(false).join(" ")).not.toMatch(/carte|Collaboratrice Axion/);
  });

  it("la feuille des aperçus reste sous 9 ko", () => {
    const css = readFileSync(join(RACINE, "public/refonte/pages/pages-apporteurs-v1.css"));
    expect(css.byteLength).toBeLessThan(9_000);
  });
});
