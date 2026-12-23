/**
 * Erreurs v2027 (404, maintenance) : garde des valeurs interdites, un seul H1, liens sur disque, aucun JS client,
 * feuille propre (sans hex ni rgba, sous `.p27`), interrupteur de la maintenance, aucune durée promise.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { appelsAttendus, liensAppel } from "../../../../../tests/unit/refonte/outils/appels";
import { lienResolu } from "../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REFONTE } from "@/lib/refonte/pages";

import * as contenu from "../contenu-2027";
import { Corps404_2027 } from "../Corps404";
import { CorpsMaintenance2027 } from "../CorpsMaintenance";
import { meta404_2027 } from "../meta-2027";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(__dirname, "../../../../..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(15);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun « use client », aucun prix, aucune durée dans le nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps404.tsx", "CorpsMaintenance.tsx", "meta-2027.ts"]) {
      const brut = lire(f);
      expect(brut, f).not.toMatch(/["']use client["']/);
      const src = sansCommentaires(brut);
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, f).not.toMatch(/\b\d+\s?(?:min(?:utes?)?|heures?|h)\b/i);
      expect(src, f).not.toMatch(/quelques minutes|dans un instant|bient[oô]t de retour/i);
    }
  });
});

describe("404", () => {
  const html = renderToStaticMarkup(<Corps404_2027 />);

  it("un seul H1, « introuvable » dedans, marqueur data-refonte, feuille liée, pas de <main>", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).trim()).toBe("Cette page est introuvable");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="erreur"');
    expect(html).toContain("/refonte/pages/erreur.css");
    expect(html).not.toContain("<main");
  });

  it("recherche en formulaire GET natif vers /fr/recherche, champ q", () => {
    expect(html).toMatch(/<form[^>]*action="\/fr\/recherche"[^>]*method="get"/);
    expect(html).toContain('name="q"');
  });

  it("quatre chemins, un seul lien d'appel (nu, H10), tous résolus sur disque ou en redirection", () => {
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.filter((h) => h.startsWith("/fr/appel"))).toEqual(["/fr/appel"]);
    expect(contenu.CHEMINS_404).toHaveLength(4);
    for (const h of hrefs) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale) || sansLocale === "/", h).toBe(true);
    }
  });

  it("la tuile d'appel est mesurée (erreur-404), et elle seule porte l'événement", () => {
    expect(liensAppel(html)).toEqual(appelsAttendus("erreur-404"));
    expect(html.match(/plausible-event-name=/g)).toHaveLength(1);
  });

  it("aucune lecture de la requête : la 404 est rendue dans des routes statiques", () => {
    for (const f of ["contenu-2027.ts", "Corps404.tsx", "meta-2027.ts"])
      expect(sansCommentaires(lire(f)), f).not.toMatch(
        /next\/headers|next\/navigation|cookies\(|headers\(|searchParams|draftMode/,
      );
  });

  it("le texte rendu ne porte aucune valeur interdite", () => {
    expect(trouverInterdits(texteDe(html))).toEqual([]);
  });

  it("métadonnées : titre simple SANS marque (le gabarit l'ajoute), noindex, pas de canonique", () => {
    const m = meta404_2027();
    expect(m.title).toBe("Page introuvable");
    expect(String(m.title)).not.toMatch(/Axion|not found/i);
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(m.alternates).toEqual({});
    expect(String(m.description).length).toBeLessThanOrEqual(160);
  });
});

describe("maintenance", () => {
  const html = renderToStaticMarkup(<CorpsMaintenance2027 />);

  it("un seul H1, un seul <main>, aucune durée, aucune langue anglaise", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html.match(/<main[\s>]/g)).toHaveLength(1);
    const t = texteDe(html);
    expect(t).toContain("Maintenance en cours");
    expect(t).not.toMatch(/minutes|service unavailable|please come back/i);
    expect(trouverInterdits(t)).toEqual([]);
  });

  it("« Réessayer » est un lien (aucun JavaScript), l'urgence reste contact@axion-ia.com", () => {
    expect(html).toMatch(/<a [^>]*href="\/fr"[^>]*>Réessayer(?:<svg[\s\S]*?<\/svg>)?<\/a>/);
    expect(html).not.toMatch(/onclick|<button/);
    expect(html).toContain("mailto:contact@axion-ia.com");
  });

  it("page.tsx : interrupteur par clé seule, import dynamique, ancien corps conservé, force-static intact", () => {
    const src = sansCommentaires(
      readFileSync(resolve(RACINE, "src/app/maintenance/page.tsx"), "utf8"),
    );
    expect(src).toContain('REFONTE.pages.erreur as ChoixRefonte) === "nouvelle"');
    expect(src).toContain('await import("./_v2027/CorpsMaintenance")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    expect(src).not.toMatch(/draftMode|cookies\(|headers\(|lireApercu|pageNouvelle/);
    expect(src).toContain('export const dynamic = "force-static"');
    expect(src).toContain("Maintenance <span");
  });
});

describe("interrupteur et feuille", () => {
  it("la clé « erreur » vaut « nouvelle » : la page de maintenance v2027 est servie (lot 3)", () => {
    expect(REFONTE.pages.erreur).toBe("nouvelle");
  });

  it("erreur.css : aucun hex, aucun rgba, toutes les règles sous .p27, aucune police sous 1 rem", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/erreur.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const selecteurs = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const s of selecteurs)
      for (const part of s.split(",")) expect(part.trim(), s).toMatch(/^\.p27\b/);
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      const px = m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
      expect(px, m[0]).toBeGreaterThanOrEqual(16);
    }
  });
});
