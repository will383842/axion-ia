/**
 * Communiqué de presse v2027 (`/fr/presse/[slug]`) : texte de la source jamais réécrit, communiqués retirés introuvables,
 * titre ≤ 60, un seul H1, liens sur disque, aucun JavaScript client, interrupteur éteint, valeurs interdites.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { PRESS_RELEASES, type PressReleaseTag } from "@/content/press";
import { SITE_URL } from "@/lib/seo";
import { REFONTE } from "@/lib/refonte/pages";
import type { PressReleaseFull } from "@/server/press/queries";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

import * as contenu from "../communique-2027";
import { CorpsCommunique2027, jsonLdCommunique2027 } from "../CorpsCommunique";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

function fixture(slug: string): PressReleaseFull {
  const r = PRESS_RELEASES.find((x) => x.slug === slug)!;
  return {
    slug: r.slug,
    publishedAt: r.publishedAt,
    tag: r.tag as PressReleaseTag,
    title: r.fr.title,
    dek: r.fr.dek,
    body: r.fr.body,
    pdfUrl: null,
  };
}
const LANCEMENT = fixture("lancement-plateforme-axion-ia-2026");

const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ");

describe("communiqué v2027 : rendu", () => {
  const html = renderToStaticMarkup(<CorpsCommunique2027 release={LANCEMENT} />);

  it("un seul H1 : le titre du communiqué, tel qu'il est dans la source", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]!;
    expect(texteDe(h1).trim()).toBe(LANCEMENT.title.replace(/'/g, "’").replace(/’/g, "’"));
  });

  it("le chapô et chaque paragraphe du corps viennent de la source (aucun mot réécrit)", () => {
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).toContain(LANCEMENT.dek.slice(0, 60).replace(/'/g, "’"));
    // Le corps entier, mot pour mot (la source écrit des apostrophes droites, le rendu les courbes).
    expect(t).toContain(LANCEMENT.body.replace(/'/g, "’"));
  });

  it("date en <time>, contact presse en mailto, entité dans l'« En bref » (data-en-bref)", () => {
    expect(html).toContain('<time dateTime="2026-05-07">');
    expect(html).toContain("mailto:presse@axion-ia.com");
    expect(html).toMatch(/data-en-bref[^>]*>Axion-IA\.com met l’IA au travail/);
  });

  it("aucune valeur interdite dans le texte rendu, aucun « Axion-IA » sans « .com » dans nos phrases", () => {
    const t = texteDe(html);
    expect(trouverInterdits(t)).toEqual([]);
    for (const c of textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    )) {
      expect(c.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
      expect(trouverInterdits(c), c).toEqual([]);
    }
  });

  it("premier écran : un visuel propre (feuille et porte-voix), un seul bouton plein, la date de la source au tampon", () => {
    const hero = html.slice(
      html.indexOf('<section class="cm-hero"'),
      html.indexOf('class="p27-sec cm-corps"'),
    );
    expect(hero).toContain('<svg class="cm-svg"');
    expect(hero.match(/class="p27-btn/g)).toHaveLength(1);
    expect(hero).toContain('href="#texte-communique"');
    expect(hero).toMatch(/class="cm-tampon"><b>7 mai 2026<\/b>/);
    expect(html).toContain('id="texte-communique"');
    expect(html).not.toContain("pdf-communique");
  });

  it("aucun « Autres communiqués », aucun bouton « Copier » (zéro JavaScript ajouté)", () => {
    expect(html).not.toMatch(/Autres communiqués|Copier le texte|<button/);
    expect(html).not.toMatch(
      /<script(?![^>]*application\/ld\+json)(?![^>]*>addEventListener\("submit")/,
    );
  });

  it("tous les liens internes existent sur disque ou en redirection", () => {
    const hrefs = [...html.matchAll(/href="(\/fr[^"#?]*)/g)].map(
      (m) => m[1]!.replace(/^\/fr/, "") || "/",
    );
    expect(hrefs.length).toBeGreaterThan(3);
    for (const h of new Set(hrefs))
      if (h !== "/presse/lancement-plateforme-axion-ia-2026") expect(lienResolu(h), h).toBe(true);
  });

  it("communiqué PDF : carte courte et téléchargement, jamais de lecteur intégré, corps texte absent", () => {
    const pdf = renderToStaticMarkup(
      <CorpsCommunique2027 release={{ ...LANCEMENT, body: "", pdfUrl: "/api/presse/x.pdf" }} />,
    );
    // `object-src 'none'` (csp.ts) bloque tout lecteur intégré : il ne montrait qu'un cadre vide.
    expect(pdf).not.toMatch(/<(?:object|embed|iframe)\b/);
    expect(pdf).toContain("Le texte complet est dans le PDF à télécharger");
    expect(pdf).not.toContain("Le texte complet est sur cette page");
    expect(pdf).toContain('href="/api/presse/x.pdf"');
    expect(pdf).toContain("Télécharger le PDF");
    // Le lien « lire » du premier écran mène au bloc du PDF, pas au texte (absent ici).
    expect(pdf).toMatch(/<a class="cm-lien" href="#pdf-communique">/);
    expect(pdf).toContain('<div class="cm-pdf" id="pdf-communique">');
    expect(pdf).not.toContain('href="#texte-communique"');
  });

  it("JSON-LD : NewsArticle daté de la source, auteur et éditeur par @id, pas de Person recopiée", () => {
    const [page, article] = jsonLdCommunique2027(LANCEMENT, "corps") as Array<
      Record<string, unknown>
    >;
    expect(page!["@type"]).toBe("WebPage");
    expect(article!["@type"]).toBe("NewsArticle");
    expect(article!["datePublished"]).toBe("2026-05-07");
    expect(article!["author"]).toEqual({ "@id": `${SITE_URL}/#organization` });
    expect(JSON.stringify(article)).not.toContain('"Person"');
  });
});

describe("communiqués retirés et titre", () => {
  it("les deux communiqués de la décision du 16/12 sont retirés, le lancement ne l'est pas", () => {
    expect(contenu.communiqueRetire(fixture("methode-axionia-quatre-etapes"))).toBe(true);
    expect(contenu.communiqueRetire(fixture("souverainete-ue-hebergement-axionia"))).toBe(true);
    expect(contenu.communiqueRetire(LANCEMENT)).toBe(false);
  });

  it("un communiqué saisi en console avec une forme interdite est retiré quel que soit son slug", () => {
    const base = { slug: "autre", title: "Titre", dek: "Chapô", body: "Texte" };
    expect(contenu.communiqueRetire({ ...base, body: "Un Diagnostic IA gratuit" })).toBe(true);
    expect(contenu.communiqueRetire({ ...base, dek: "durée de 45 minutes" })).toBe(true);
    expect(contenu.communiqueRetire(base)).toBe(false);
  });

  it("titre ≤ 60 caractères, coupé à un mot entier, suffixe « · Communiqué »", () => {
    expect(contenu.titreMeta("Axion-IA.com lance sa plateforme")).toBe(
      "Axion-IA.com lance sa plateforme · Communiqué",
    );
    const long = contenu.titreMeta(
      "Un titre de communiqué très long qui dépasse largement la limite de soixante caractères",
    );
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith(" · Communiqué")).toBe(true);
  });

  it("description ≤ 150 caractères, à la dernière phrase entière", () => {
    const d = contenu.descriptionMeta(`${"Une phrase. ".repeat(30)}`);
    expect(d.length).toBeLessThanOrEqual(150);
    expect(d.endsWith(".")).toBe(true);
  });

  it("description : une première phrase trop courte ne reste pas seule, on coupe au mot", () => {
    const d = contenu.descriptionMeta(`Un partenariat. ${"mot ".repeat(60)}`);
    expect(d.length).toBeGreaterThan(100);
    expect(d.length).toBeLessThanOrEqual(150);
    expect(d.endsWith("mot")).toBe(true);
  });

  it("titre affiché : « : » collé au mot qui précède ; le JSON-LD garde le titre de la source", () => {
    const release = { ...LANCEMENT, title: "Souveraineté IA : les données en Europe" };
    const html = renderToStaticMarkup(<CorpsCommunique2027 release={release} />);
    expect(html.match(/Souveraineté IA\u00a0: les données/g)).toHaveLength(2);
    expect(html).toContain('"headline":"Souveraineté IA : les données en Europe"');
  });

  it("« En bref » : jamais « ci-dessous » (le texte est à côté sur ordinateur, ou en PDF)", () => {
    expect(contenu.enBref("7 mai 2026")).not.toContain("ci-dessous");
  });

  it("communiqué en texte : « En bref » dit que le texte est sur la page", () => {
    expect(contenu.enBref("7 mai 2026")).toContain("Le texte complet est sur cette page");
  });
});

describe("branchement et interrupteur", () => {
  const page = readFileSync(resolve(DOSSIER, "../[slug]/page.tsx"), "utf8");

  it("la clé « presse-communique » est allumée (lot 8)", () => {
    expect(REFONTE.pages["presse-communique"]).toBe("nouvelle");
  });

  it("la page lit l'interrupteur pour les métadonnées ET le corps, et garde l'ancien rendu", () => {
    expect(page.match(/pageNouvelle\("presse-communique"/g)).toHaveLength(2);
    expect(page).toContain("PressImageBank");
    expect(page).toContain("notFound()");
  });

  it("aucun « use client » dans les nouveaux fichiers", () => {
    for (const f of ["communique-2027.ts", "CorpsCommunique.tsx", "meta-communique-2027.ts"])
      expect(sansCommentaires(lire(f)), f).not.toMatch(/["']use client["']/);
  });
});
