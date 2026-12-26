/**
 * Second contrôle d'affichage des e-mails 2027 (26/12/2026, `docs/refonte/emails-second-controle.md`).
 * Un bloc par famille de défaut :
 *   1. lien bleu : tout lien d'un gabarit porte sa couleur en ligne, même dans une branche que les données
 *      d'exemple n'allument pas (sans couleur, la bibliothèque d'e-mail écrit #067df7, ou le lecteur met son bleu) ;
 *   2. débordement à 320 px : la carte laisse couper une longue adresse, et rien n'y impose une largeur ;
 *   3. lien vide et variable non remplacée : aucun à ce jour, gardé à zéro.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate, type RenderedEmail } from "../../templates";

const DOSSIER = path.resolve(__dirname, "../../templates");
const rendus: { nom: string; rendu: RenderedEmail }[] = [];

beforeAll(async () => {
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    rendus.push({
      nom,
      rendu: await renderEmailTemplate(
        nom,
        "fr",
        { ...PAYLOAD_EXEMPLE },
        { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
      ),
    });
  }
}, 120_000);

const fautifs = (faute: (r: RenderedEmail) => boolean): string[] =>
  rendus.filter(({ rendu }) => faute(rendu)).map(({ nom }) => nom);

/** Le HTML de la carte, sans les commentaires conditionnels d'Outlook (largeurs VML du bouton). */
const carte = (html: string): string =>
  html.slice(html.indexOf('class="ax-card"')).replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, "");

const liens = (html: string): { attributs: string; texte: string }[] =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    attributs: m[1] ?? "",
    texte: (m[2] ?? "").replace(/<(?!img)[^>]+>/g, "").trim(),
  }));

describe("lien bleu", () => {
  it("chaque lien écrit dans un gabarit porte un style, quelle que soit la branche", () => {
    // `_layout.tsx` est l'ancien châssis : ses liens ne sont pas rendus en 2027.
    const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".tsx") && f !== "_layout.tsx");
    let vus = 0;
    const sansStyle: string[] = [];
    for (const f of fichiers.filter((x) => !x.includes(".spec."))) {
      const source = readFileSync(path.join(DOSSIER, f), "utf8");
      for (const m of source.matchAll(/<(?:Link|a)\s[^>]*?href=[^>]*>/g)) {
        vus += 1;
        if (!m[0].includes("style=")) sansStyle.push(`${f} : ${m[0]}`);
      }
    }
    expect(vus).toBeGreaterThan(25);
    expect(sansStyle).toEqual([]);
  });

  it("chaque lien rendu porte sa couleur en ligne", () => {
    expect(
      fautifs(({ html }) => liens(html).some((l) => !/style="[^"]*\bcolor:/.test(l.attributs))),
    ).toEqual([]);
  });
});

describe("débordement à 320 px", () => {
  it("la carte de chaque e-mail laisse couper un mot trop long", () => {
    expect(
      fautifs(
        ({ html }) =>
          !/class="ax-card" style="[^"]*overflow-wrap:anywhere;word-break:break-word/.test(html),
      ),
    ).toEqual([]);
  });

  it("rien dans la carte n'interdit la coupure ni n'impose plus de 270 px", () => {
    expect(
      fautifs(({ html }) => {
        const c = carte(html);
        const largeurs = [...c.matchAll(/(?:\bwidth="|[;"](?:min-)?width:)(\d+)(?:px|")/g)];
        return /white-space:(nowrap|pre)[;"]/.test(c) || largeurs.some((m) => Number(m[1]) > 270);
      }),
    ).toEqual([]);
  });
});

describe("lien vide et variable non remplacée", () => {
  it("chaque lien a une adresse et un texte", () => {
    expect(
      fautifs(({ html }) =>
        liens(html).some(
          (l) => !/href="(https?:\/\/|mailto:.|tel:.)/.test(l.attributs) || l.texte === "",
        ),
      ),
    ).toEqual([]);
  });

  it("aucune variable brute dans l'objet ni le texte", () => {
    expect(
      fautifs(({ subject, text }) =>
        /\bundefined\b|\bnull\b|\bNaN\b|\[object |Invalid Date|\{\{|\}\}|\$\{/.test(
          `${subject}\n${text}`,
        ),
      ),
    ).toEqual([]);
  });
});
