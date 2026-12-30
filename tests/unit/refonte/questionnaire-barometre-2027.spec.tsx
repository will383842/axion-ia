/**
 * Questionnaire du Baromètre v2027, reprise de qualité du 22/12/2026 : un seul H1 (en trois lignes fixes), aucune valeur interdite,
 * feuille propre chargée après les feuilles partagées, image du premier écran prioritaire à dimensions réservées,
 * feuille sans couleur en dur, visuel SVG aux seules couleurs de la charte.
 * Propre à la page : aucun lien ne fait quitter le questionnaire (ancres seulement), aucun résultat chiffré inventé.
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

import { CorpsQuestionnaire2027 } from "../../../src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/Corps";

const RACINE = resolve(__dirname, "../../..");
const FEUILLE = "public/refonte/pages/questionnaire-barometre.css";
const VISUEL = "public/refonte/pages/questionnaire-barometre/barometre.svg";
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

const html = renderToStaticMarkup(
  <CorpsQuestionnaire2027
    formulaire={<form data-test="formulaire-reel-barometre" />}
    ferme={null}
    retrait={<form data-test="retrait-reel" />}
  />,
);
const texte = texteDe(html);

describe("Questionnaire du Baromètre v2027 (reprise de qualité)", () => {
  it("un seul H1, en trois lignes fixes, avec un mot d'accent", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1.match(/class="qb-ligne"/g)).toHaveLength(3);
    expect(h1.match(/class="p27-acc"/g)).toHaveLength(1);
    expect(texteDe(h1).trim()).toBe("Cinq minutes pour dire où en est l’IA dans votre entreprise");
    const mots = texteDe(h1).trim().split(" ").length;
    expect(mots).toBeGreaterThanOrEqual(8);
    expect(mots).toBeLessThanOrEqual(10);
  });

  it("aucune valeur interdite, jamais « Axion-IA » sans « .com », ni les mots écartés le 22/12", () => {
    expect(
      trouverInterdits(
        texte
          .replace(/TPE et PME/g, "entreprises")
          .replace(/à partir de \d+ réponses/g, "dès un seuil"),
      ),
    ).toEqual([]);
    expect(texte).not.toMatch(/Axion-IA(?!\.com)/);
    expect(texte).not.toMatch(
      /\bETI\b|grands groupes|cas clients|abonnement|interlocuteur unique|Qualiopi|\bCPF\b|recouvrement/i,
    );
  });

  it("la feuille propre est chargée, après les feuilles partagées", () => {
    const partagee = html.indexOf("/refonte/pages/formulaires.css");
    const propre = html.indexOf("/refonte/pages/questionnaire-barometre.css");
    expect(partagee).toBeGreaterThan(-1);
    expect(propre).toBeGreaterThan(partagee);
  });

  it("l'image du premier écran est prioritaire, à dimensions réservées, jamais différée", () => {
    const img =
      /<img[^>]*src="\/refonte\/pages\/questionnaire-barometre\/barometre.svg"[^>]*>/.exec(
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

  it("aucun lien ne fait quitter le questionnaire : ancres de la page seulement", () => {
    const hrefs = [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1] ?? "");
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h, h).toMatch(/^#/);
    expect(html).toContain('id="questions"');
    expect(html).toContain('id="mention"');
    expect(html).toContain('id="retrait"');
    expect(html).toContain('data-test="formulaire-reel-barometre"');
  });

  it("aucun résultat inventé : ni pourcentage, ni note, seulement la durée et le compte des questions", () => {
    const avantFormulaire = texteDe(html.slice(0, html.indexOf('id="questions"')));
    const sansMention = avantFormulaire.replace(/Mention d’information \(RGPD\).*$/, "");
    expect(sansMention).not.toMatch(/\d\s?%|\/\s?10\b|\d+\s?(?:dirigeants|entreprises|répondants)/);
    expect(sansMention).toContain("Relevé en cours");
  });
});
