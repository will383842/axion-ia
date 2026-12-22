/**
 * Le Mémo de l’Isère v2027, reprise de qualité du 22/12/2026 : un seul H1 (en trois lignes fixes), aucune valeur interdite,
 * feuille propre chargée après les feuilles partagées, image du premier écran prioritaire à dimensions réservées,
 * feuille sans couleur en dur, visuel SVG aux seules couleurs de la charte.
 * Propre à la page : les seuls montants sont la commission et le prix de la Journée IA, lus de pricing.ts ;
 * la commission ne s'affiche que si l'interrupteur R7 le permet, toujours « à titre indicatif ».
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

import { COMMISSION_FORMATION_PAR_JOURNEE_EUR, JOURNEE_IA_TIER } from "@/content/pricing";
import { prixJourneeIa } from "@/content/offre";

import { CorpsMemoIsere2027 } from "../../../src/app/[locale]/memo-isere/_v2027/Corps";
import * as memo from "../../../src/app/[locale]/memo-isere/_v2027/contenu-2027";

const RACINE = resolve(__dirname, "../../..");
const FEUILLE = "public/refonte/pages/memo-isere.css";
const VISUEL = "public/refonte/pages/memo-isere/memo-de-poche.svg";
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

const html = renderToStaticMarkup(<CorpsMemoIsere2027 />);
const texte = texteDe(html);

describe("Le Mémo de l’Isère v2027 (reprise de qualité)", () => {
  it("un seul H1, en trois lignes fixes, avec un mot d'accent", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1.match(/class="mi-ligne"/g)).toHaveLength(3);
    expect(h1.match(/class="p27-acc"/g)).toHaveLength(1);
    expect(texteDe(h1).trim()).toBe(
      "Un dirigeant présenté, une commission sur chaque journée payée",
    );
    const mots = texteDe(h1).trim().split(" ").length;
    expect(mots).toBeGreaterThanOrEqual(8);
    expect(mots).toBeLessThanOrEqual(10);
  });

  it("aucune valeur interdite, jamais « Axion-IA » sans « .com », ni les mots écartés le 22/12", () => {
    expect(
      trouverInterdits(
        texte.replace(prixJourneeIa("fr").replace(/[\u00a0\u202f]/g, " "), "le prix"),
      ),
    ).toEqual([]);
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
    expect(texte).not.toMatch(
      /\bETI\b|grands groupes|cas clients|abonnement|interlocuteur unique|Qualiopi|\bCPF\b|recouvrement/i,
    );
  });

  it("la feuille propre est chargée, après les feuilles partagées", () => {
    const partagee = html.indexOf("/refonte/pages/formulaires.css");
    const propre = html.indexOf("/refonte/pages/memo-isere.css");
    expect(partagee).toBeGreaterThan(-1);
    expect(propre).toBeGreaterThan(partagee);
  });

  it("l'image du premier écran est prioritaire, à dimensions réservées, jamais différée", () => {
    const img =
      /<img[^>]*src="\/refonte\/pages\/memo-isere\/memo-de-poche.svg"[^>]*>/.exec(html)?.[0] ?? "";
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

  it("montants : seulement la commission et le prix de la Journée IA, lus de pricing.ts", () => {
    const montants = [...texte.matchAll(/(\d[\d ]*?) ?€/g)].map((m) => m[1]!.replace(/ /g, ""));
    const permis = new Set([
      String(COMMISSION_FORMATION_PAR_JOURNEE_EUR),
      String(JOURNEE_IA_TIER.priceFlat),
    ]);
    for (const m of montants) expect(permis.has(m), m).toBe(true);
    expect(montants.includes(String(COMMISSION_FORMATION_PAR_JOURNEE_EUR))).toBe(
      memo.COMMISSION_VISIBLE,
    );
    expect(texte).toContain("aucun revenu n’est promis");
    if (memo.COMMISSION_VISIBLE) expect(texte).toMatch(/à titre indicatif/i);
  });

  it("ancre publiée #postuler, dossier mesuré, boutons lus par la mesure des clics", () => {
    expect(html).toContain('id="postuler"');
    const boutons = html.match(/<a class="p27-btn btn"[^>]*href="[^"]*depuis=memo-isere"/g) ?? [];
    expect(boutons.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('class="lp-app mi"');
    expect(texte).not.toMatch(/Lyon|carte de France/i);
  });
});
