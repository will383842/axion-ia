/**
 * Visibilité entreprise v2027, reprise de qualité du 22/12/2026 : un seul H1 (en trois lignes fixes), aucune valeur interdite,
 * feuille propre chargée après les feuilles partagées, image du premier écran prioritaire à dimensions réservées,
 * feuille sans couleur en dur, visuel SVG aux seules couleurs de la charte.
 * Propre à la page : la seule promesse reste la présentation avec un lien, sur accord écrit ; aucune retombée promise.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/components/lp/LandingViewTracker", () => ({ LandingViewTracker: () => null }));
vi.mock("@/components/recrutement/landings/SuiviClicsLanding", () => ({
  SuiviClicsLanding: () => null,
}));

import { CorpsVisibilite2027 } from "../../../src/app/[locale]/visibilite-entreprise/_v2027/Corps";

const RACINE = resolve(__dirname, "../../..");
const FEUILLE = "public/refonte/pages/visibilite-entreprise.css";
const VISUEL = "public/refonte/pages/visibilite-entreprise/devanture.svg";
/** Couleurs de la charte (valeurs de `globals.css`) permises dans un fichier SVG servi comme image. */
const CHARTE = new Set(
  "faf8f3 ffffff f0e9da e6dcc4 e5ddc8 f5e3d8 2a2520 3d362f 14100e b23f16 8c3010 eb8560 f7f3ea b5aa9c 4a4239 ffb000 ff5a1f ffcfb0 ff8a4c ffd27a b0174a 1c5b38 d9ecdf fbeccb d4efb4".split(
    " ",
  ),
);
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

const html = renderToStaticMarkup(<CorpsVisibilite2027 />);
const texte = texteDe(html);

describe("Visibilité entreprise v2027 (reprise de qualité)", () => {
  it("un seul H1, en trois lignes fixes, avec un mot d'accent", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1.match(/class="ve-ligne"/g)).toHaveLength(3);
    expect(h1.match(/class="p27-acc"/g)).toHaveLength(1);
    expect(texteDe(h1).trim()).toBe("Une vitrine de plus pour votre entreprise, sur Axion-IA.com");
    const mots = texteDe(h1).trim().split(" ").length;
    expect(mots).toBeGreaterThanOrEqual(8);
    expect(mots).toBeLessThanOrEqual(10);
  });

  it("aucune valeur interdite, jamais « Axion-IA » sans « .com », ni les mots écartés le 22/12", () => {
    expect(trouverInterdits(texte)).toEqual([]);
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
    expect(texte).not.toMatch(
      /\bETI\b|grands groupes|cas clients|abonnement|interlocuteur unique|Qualiopi|\bCPF\b|recouvrement/i,
    );
  });

  it("la feuille propre est chargée, après les feuilles partagées", () => {
    const partagee = html.indexOf("/refonte/pages/formulaires.css");
    const propre = html.indexOf("/refonte/pages/visibilite-entreprise.css");
    expect(partagee).toBeGreaterThan(-1);
    expect(propre).toBeGreaterThan(partagee);
  });

  it("l'image du premier écran est prioritaire, à dimensions réservées, jamais différée", () => {
    const img =
      /<img[^>]*src="\/refonte\/pages\/visibilite-entreprise\/devanture.svg"[^>]*>/.exec(
        html,
      )?.[0] ?? "";
    expect(img).toMatch(/fetchpriority="high"/i);
    expect(img).toMatch(/width="\d+"/);
    expect(img).toMatch(/height="\d+"/);
    expect(img).not.toMatch(/loading="lazy"/);
    expect(img).toMatch(/alt="[^"]{20,}"/);
  });

  it("feuille : aucune couleur en dur, toutes les règles sous .p27", () => {
    const css = readFileSync(resolve(RACINE, FEUILLE), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    const selecteurs = css.match(/^[^@{}\n][^{}]*(?=\{)/gm) ?? [];
    for (const s of selecteurs) {
      const net = s.trim();
      if (/^(from|to|\d+%)/.test(net)) continue;
      for (const un of net.split(",")) expect(un.trim(), un).toMatch(/^\.p27\b/);
    }
  });

  it("visuel SVG : seulement les couleurs exactes de la charte", () => {
    const svg = readFileSync(resolve(RACINE, VISUEL), "utf8");
    const codes = [...svg.matchAll(/#([0-9a-fA-F]{6})\b/g)].map((m) => m[1]!.toLowerCase());
    expect(codes.length).toBeGreaterThan(5);
    for (const c of codes) expect(CHARTE.has(c), `#${c}`).toBe(true);
    expect(svg).not.toMatch(/rgba?\(|hsla?\(/i);
  });

  it("promesse tenue seulement : présentation, lien, accord écrit ; aucune retombée promise", () => {
    expect(texte).toContain("accord écrit");
    expect(texte).toContain("Exemple de présentation");
    expect(texte).not.toMatch(/backlink|référencement|\bSEO\b|trafic|nouveaux clients|logo/i);
    expect(html).not.toMatch(/aggregateRating/);
  });

  it("liens internes gardés : appel, contact, Journée IA, audit, coaching, mise en place, conditions générales", () => {
    for (const h of [
      "/fr/appel",
      "/fr/contact",
      "/fr/journee-ia",
      "/fr/audit",
      "/fr/un-a-un",
      "/fr/implementation",
      "/fr/conditions-generales",
    ])
      expect(html, h).toContain(`href="${h}"`);
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html.match(/"@type":"FAQPage"/g)).toHaveLength(1);
  });
});
