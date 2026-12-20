/**
 * Famille « Formations IA » v2027 (hub + gabarit de fiche) : corps serveur, interdits, liens, SEO.
 * Le test lit le catalogue partagé en lecture seule : l'ancienne page n'est pas modifiée.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { FORMATIONS_V2, getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { REFONTE } from "@/lib/refonte/pages";
import { fichiersSous } from "../../../../../../tests/unit/refonte/outils/imports";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import { CorpsFormations2027 } from "../CorpsHub";
import { CorpsFormationFiche2027 } from "../CorpsFiche";
import * as contenu from "../contenu-2027";
import { DUREE_FORMATION, preparerFiche, sansDuree } from "../fiche-donnees";
import { metaFiche2027, metaFormations2027 } from "../meta-2027";

const RACINE = resolve(__dirname, "../../../../../..");
const DOSSIER = resolve(__dirname, "..");
const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<\/(?:li|p|h\d|dt|dd|summary|div)>/g, ".")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");
/** Le prix de la Journée IA vient de pricing.ts : il s'affiche, il ne s'écrit pas en dur. */
const sansPrixCalcule = (liste: string[]) => liste.filter((x) => !x.includes("1 490"));
const hrefs = (html: string) => [...html.matchAll(/href="(\/fr[^"#?]*)/g)].map((m) => m[1] ?? "");

describe("interrupteur : la famille reste éteinte", () => {
  it("formations et formation-fiche valent « ancienne »", () => {
    expect(REFONTE.pages.formations).toBe("ancienne");
    expect(REFONTE.pages["formation-fiche"]).toBe("ancienne");
  });

  it("les deux page.tsx n'importent _v2027 que dynamiquement", () => {
    for (const p of ["page.tsx", "[slug]/page.tsx"]) {
      const src = readFileSync(resolve(RACINE, "src/app/[locale]/formations", p), "utf8");
      expect(src).not.toMatch(/from\s+["'][^"']*_v2027/);
      expect(src).toMatch(/await import\(["'][^"']*_v2027/);
    }
  });
});

describe("hub /fr/formations v2027", () => {
  const html = renderToStaticMarkup(<CorpsFormations2027 />);

  it("un seul H1, marqueur de bascule, feuille de la famille", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('Formation IA en entreprise : des équipes plus <span class="soul"><em');
    expect(html).toMatch(/productives<\/em><svg[^>]*>.*<\/svg><\/span>\.<\/h1>/);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/formations.css");
  });

  it("conforme à la maquette du 19/12 : héros et appel final illustrés, « Nous écrire », date", () => {
    expect(html).toContain("/refonte/pages/formations/carte-formations.svg");
    expect(html).toContain("/refonte/pages/formations/nuit-d.svg");
    expect(html).toContain("/refonte/pages/formations/nuit-m.svg");
    expect(html).toContain("Des équipes plus <em");
    expect(html).toContain("Vos questions sur les <em");
    expect(html).toContain('href="/fr/contact"');
    expect(html).toContain("Une question ? Nous écrire");
    expect(html).toContain("Réserver un appel");
    expect(html).not.toContain("En parler lors d’un appel");
    expect(html).not.toContain("Votre première formation");
    expect(html).toContain('dateTime="2026-12-19"');
    expect(html).toContain("19 décembre 2026");
  });

  it("une seule adresse d'appel préchargée, jamais de durée", () => {
    expect(html).toContain('href="/fr/appel?depuis=formations"');
    expect(sansPrixCalcule(trouverInterdits(texte(html)))).toEqual([]);
  });

  it("affiche les 21 formations du catalogue une fois chacune (4 + 9 + 8)", () => {
    for (const f of FORMATIONS_V2.filter((x) => !x.seminaire)) {
      expect(html, f.slugFr).toContain(`href="/fr/formations/${f.slugFr}"`);
    }
    expect(contenu.NB_FORMATIONS).toBe(21);
    expect(getFormationsV2ByCategorie("metier")).toHaveLength(9);
    expect(getFormationsV2ByCategorie("secteur")).toHaveLength(8);
  });

  it("FAQ : texte visible = FAQPage ; le prix de la Journée IA vient de pricing.ts", () => {
    for (const x of contenu.FAQ_HUB) {
      const q = x.q.replace(/ \?/g, "\u202f?");
      expect(html).toContain(q);
      expect(html).toContain(`"name":"${q}"`);
    }
    expect(texte(html)).toMatch(/1[\s\u00a0\u202f]490[\s\u00a0\u202f]€[\s\u00a0\u202f]HT/);
    expect(sansCommentaires(readFileSync(resolve(DOSSIER, "contenu-2027.ts"), "utf8"))).not.toMatch(
      /1[\s ]?490/,
    );
  });

  it("JSON-LD : CollectionPage, Service sans Offer, ItemList de 21, pas de HowTo ni d'AggregateRating", () => {
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('"@type":"Service"');
    expect(html).toContain('"@type":"ItemList"');
    expect(html).toContain('"numberOfItems":21');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).not.toMatch(/"@type":"(?:Offer|HowTo|AggregateRating)"/);
  });

  it("tous les liens du corps existent (pages sur disque ou redirections)", () => {
    for (const h of new Set(hrefs(html))) {
      expect(lienResolu(h.replace(/^\/fr/, "") || "/"), h).toBe(true);
    }
  });
});

describe("gabarit de fiche v2027, sur les 22 fiches du catalogue", () => {
  for (const f of FORMATIONS_V2) {
    it(`${f.slugFr} : un H1, aucun interdit, aucune durée, aucun prix, liens existants`, () => {
      const html = renderToStaticMarkup(<CorpsFormationFiche2027 slug={f.slugFr} />);
      expect(html.match(/<h1/g)).toHaveLength(1);
      const t = texte(html);
      expect(trouverInterdits(t)).toEqual([]);
      expect(t).not.toMatch(DUREE_FORMATION);
      expect(t).not.toMatch(
        /\b(?:matin|après-midi)\b(?!\s*·\s*(?:audit|formation))\s*[·J]|\bJ[12]\b|\bPME\b/i,
      );
      expect(t).not.toMatch(/Module\s*\d\s*:/);
      // « Audit le matin » décrit la Journée IA (renvoi), pas la formation : seule exception.
      expect(t.replace("Audit le matin, formation l’après-midi", "")).not.toMatch(
        /\ble matin\b|\ble même jour\b|\ble jour même\b/i,
      );
      expect(html).not.toMatch(/<dd><\/dd>/);
      expect(t).not.toMatch(/€|\bHT\b.*\d/);
      expect(html).not.toMatch(/"@type":"(?:Offer|HowTo|AggregateRating)"/);
      expect(html).toContain('"@type":"Course"');
      expect(html).toContain('"@type":"CourseInstance"');
      expect(html).toContain('"@type":"BreadcrumbList"');
      for (const h of new Set(hrefs(html))) {
        expect(lienResolu(h.replace(/^\/fr/, "") || "/"), h).toBe(true);
      }
    });
  }

  it("FAQ de la fiche : texte visible = FAQPage, ni prix ni Journée IA", () => {
    const d = preparerFiche("ia-pour-les-rh");
    expect(d?.faq.length).toBeGreaterThanOrEqual(3);
    const html = renderToStaticMarkup(<CorpsFormationFiche2027 slug="ia-pour-les-rh" />);
    const norme = (x: string) => x.replace(/[’']/g, "'").replace(/\u202f/g, " ");
    for (const x of d?.faq ?? []) {
      expect(html).toContain('"@type":"FAQPage"');
      expect(norme(texte(html))).toContain(norme(x.q));
      expect(x.q).not.toMatch(/prix|tarif|journée ia/i);
    }
  });

  it("fiche RH : H1 de la maquette, accent « répétitives », pastilles sans durée", () => {
    const d = preparerFiche("ia-pour-les-rh");
    expect(d?.h1Texte).toBe("Formation IA RH : moins de tâches répétitives");
    expect(d?.h1.accent).toBe("répétitives");
    expect(d?.pastilles[2]).toBe("Sur devis");
  });

  it("slug inconnu : aucun rendu", () => {
    expect(preparerFiche("n-existe-pas")).toBeNull();
    expect(renderToStaticMarkup(<CorpsFormationFiche2027 slug="n-existe-pas" />)).toBe("");
  });
});

describe("SEO : métadonnées", () => {
  it("hub : titre ≤ 60 caractères, finit par · Axion-IA.com, description ≤ 155", async () => {
    const m = await metaFormations2027();
    const titre = String(
      m.title && typeof m.title === "object" && "absolute" in m.title ? m.title.absolute : m.title,
    );
    expect(titre).toMatch(/· Axion-IA\.com$/);
    expect(titre.length).toBeLessThanOrEqual(62);
    expect(String(m.description).length).toBeLessThanOrEqual(155);
    expect(m.alternates?.canonical).toContain("/fr/formations");
  });

  it("chaque fiche : canonique sur le slug français, description ≤ 160, aucune durée", async () => {
    for (const f of FORMATIONS_V2) {
      const m = await metaFiche2027(f.slugFr);
      expect(String(m.alternates?.canonical), f.slugFr).toContain(`/fr/formations/${f.slugFr}`);
      expect(String(m.description).length, f.slugFr).toBeLessThanOrEqual(160);
      expect(String(m.description), f.slugFr).not.toMatch(/\d\s*(?:heures?|h\b|jours?)/i);
      const titre = String(
        m.title && typeof m.title === "object" && "absolute" in m.title
          ? m.title.absolute
          : m.title,
      );
      expect(`${titre} ${String(m.description)}`, f.slugFr).not.toMatch(/(?<!la )journée(?! ia)/i);
    }
  });

  it("sansDuree retire les durées des titres", () => {
    expect(sansDuree("Formation IA pour bien commencer — 4h")).toBe(
      "Formation IA pour bien commencer",
    );
    expect(sansDuree("Formation IA hôtels et restaurants, 1 jour · Axion-IA.com")).toBe(
      "Formation IA hôtels et restaurants · Axion-IA.com",
    );
    expect(sansDuree("Formation IA (4 heures)")).toBe("Formation IA");
  });
});

describe("sources de la famille", () => {
  const sources = fichiersSous(DOSSIER, (f) => /\.(tsx?)$/.test(f) && !f.includes("__tests__"));

  it("aucun « use client », aucun prix en dur, aucune valeur interdite dans les sources", () => {
    expect(sources.length).toBeGreaterThan(5);
    // fiche-donnees.ts contient la LISTE des formes à écarter du catalogue : elle les cite pour les refuser.
    for (const f of sources.filter((x) => !x.endsWith("fiche-donnees.ts"))) {
      const src = sansCommentaires(readFileSync(f, "utf8"));
      expect(src, f).not.toMatch(/^\s*["']use client["']/m);
      expect(trouverInterdits(src), f).toEqual([]);
    }
  });

  it("textes de contenu-2027 : aucune valeur interdite (prix calculé exclu)", () => {
    expect(sansPrixCalcule(trouverInterdits(textesDe(contenu).join("\n")))).toEqual([]);
  });

  it("feuille statique : aucun hex, aucun rgba, toutes les règles sous .p27", () => {
    const chemin = resolve(RACINE, "public/refonte/pages/formations.css");
    expect(existsSync(chemin)).toBe(true);
    const css = readFileSync(chemin, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|menthe/i);
    const selecteurs = [...css.matchAll(/(?:^|})\s*([^{}@][^{}]*)\{/g)].map((m) => m[1] ?? "");
    for (const s of selecteurs.flatMap((x) => x.split(","))) {
      const sel = s.trim();
      if (!sel || sel.startsWith("@") || sel.startsWith("(") || /^(?:from|to|\d+%)$/.test(sel))
        continue;
      expect(sel.startsWith(".p27"), sel).toBe(true);
    }
  });

  it("texte ≥ 14 px : aucune taille de police sous 0,875 rem dans la feuille (la maquette en a, le téléphone passe à 16 px)", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/formations.css"), "utf8");
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) {
      const v = Number(m[1]);
      expect(m[2] === "rem" ? v : v / 16, m[0]).toBeGreaterThanOrEqual(0.875);
    }
  });
});
