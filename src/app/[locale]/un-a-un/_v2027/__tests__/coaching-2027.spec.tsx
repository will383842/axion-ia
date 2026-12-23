/**
 * Le Coaching IA v2027 : garde des valeurs interdites, prix lu de la source, liens sur disque, un seul H1,
 * FAQ visible = FAQPage, interrupteur (page.tsx), aucun JavaScript client, interdits propres (registre ligne rouge 15).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { sansLibelleSiege } from "../../../../../../tests/unit/refonte/outils/carte";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import * as contenu from "../contenu-2027";
import { jsonLdCoaching2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

async function rendu(): Promise<string> {
  const { CorpsCoaching2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsCoaching2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");
/** Le prix écrit EST lu dans pricing.ts : l'interdit « 1 490 en dur » ne vise que les sources. */
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));
/** Interdits propres à la page (registre, ligne rouge 15) + durées et délais. */
const INTERDITS_PROPRES =
  /accompagnement individuel|\bsuivi\b|\b\d+\s?jours?\b|sous 7|45\s?min|7 à 8\s?h|2 à 4\s?h|prompts?\b|\bcoach\b|williams|jullin|paris et île|2 ?100 communes|international/i;

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(40);
    for (const c of chaines) {
      expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
      expect(c, c).not.toMatch(INTERDITS_PROPRES);
    }
  });

  it("aucun prix tapé dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/1[\s\u00a0\u202f]?[46]90|\d[\s\u00a0\u202f]?€/);
    }
  });

  it("ne lit pas l'ancienne page, ne retape pas le premier contact", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/from\s+["']\.\.\/page["']/);
      expect(src, f).not.toMatch(/en visio ou par téléphone, gratuit/);
    }
  });
});

describe("rendu du corps", () => {
  it("un seul H1, mot-clé de la fiche, marqueur data-refonte, aucun « main » imbriqué", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ");
    // Le point final suit le mot souligné (un <span> les sépare : le texte extrait y glisse une espace).
    expect(h1.replace(/\s+/g, " ").replace(/\s+\./g, ".").trim()).toBe(
      contenu.H1_TEXTE.replace(/\s+/g, " "),
    );
    expect(html).toContain("Coaching IA\u00a0: en une");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="coaching"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/coaching.css");
  });

  it("le texte rendu ne porte aucune valeur interdite du registre ni interdit propre", async () => {
    const html = await rendu();
    // TOUTE la page, carte comprise : seul le libellé du siège, dans la légende, est admis.
    const t = texteDe(sansLibelleSiege(html)).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).not.toMatch(/Grenoble/);
    expect(t).not.toMatch(INTERDITS_PROPRES);
    expect(t).not.toMatch(/outre-mer|étranger|Guadeloupe|Martinique|Guyane|La Réunion|Mayotte/i);
    expect(await rendu()).toContain("cch-cm cch-ici-c");
  });

  it("le coaching est sur devis : aucun prix de coaching ; seul prix = celui de la Journée IA, lu de pricing.ts", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    expect(t).toContain(prix);
    const montants = t.match(/\d[\d\s\u00a0\u202f]*€/g) ?? [];
    for (const m of montants) expect(prix).toContain(m.replace(/\s+/g, " ").trim());
    expect(t).toContain("Sur devis");
  });

  it("premier échange : micro-ligne lue de PREMIER_CONTACT, jamais une durée", async () => {
    const t = texteDe(await rendu())
      .replace(/\s+/g, " ")
      .toLowerCase();
    expect(t).toContain(PREMIER_CONTACT.slice(0, 30).toLowerCase());
  });

  it("deux boutons d'appel (héros, fin), vers /fr/appel avec l'origine", async () => {
    const html = await rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    // H10 : lien nu ; l'origine part dans l'événement Plausible « Appel clic » (classe du lien).
    for (const depuis of ["coaching-heros", "coaching-fin"]) {
      expect(html.split(`plausible-event-depuis=${depuis}"`), depuis).toHaveLength(2);
    }
    expect(appels.length).toBeGreaterThanOrEqual(2);
    for (const a of appels) expect(a).toBe("/fr/appel");
  });

  it("chaque lien interne est une page sur disque ou une redirection ; les régions de l'ancienne page restent liées", async () => {
    const html = await rendu();
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(8);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
    for (const h of [
      "/fr/appel",
      "/fr/contact",
      "/fr/journee-ia",
      "/fr/formations",
      "/fr/interventions/coaching-decouverte",
      "/fr/implantations",
      "/fr/implantations/",
    ]) {
      expect(
        internes.some((i) => i.startsWith(h)),
        h,
      ).toBe(true);
    }
    expect(hrefs.filter((h) => /^https?:/.test(h))).toEqual([]);
  });

  it("la FAQ visible est exactement le FAQPage (8 questions, même texte)", async () => {
    const html = await rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(8);
    const faq = jsonLdCoaching2027()[2] as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const sansEspaces = (x: string) => x.replace(/\s+/g, "");
    expect(faq.mainEntity.map((q) => sansEspaces(q.name))).toEqual(visibles.map(sansEspaces));
    const reponses = [
      ...html.matchAll(/<div class="cch-rep" data-faq-a="[^"]*">([\s\S]*?)<\/div>/g),
    ].map((m) => texteDe(m[1]!));
    expect(reponses.map(sansEspaces)).toEqual(
      faq.mainEntity.map((q) => sansEspaces(q.acceptedAnswer.text)),
    );
  });

  it("JSON-LD dans le HTML : un seul Service sans prix, WebPage, FAQPage, fil d'Ariane ; aucune Organization", async () => {
    const html = await rendu();
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const tout = blocs.join(" ");
    for (const t of ["Service", "WebPage", "FAQPage", "BreadcrumbList"]) {
      expect(tout, t).toContain(`"@type":"${t}"`);
    }
    expect(tout.match(/"@type":"Service"/g)).toHaveLength(1);
    expect(tout).not.toContain('"@type":"Organization"');
    expect(tout).not.toContain('"@type":"Offer"');
    expect(tout).not.toContain('"@type":"HowTo"');
    expect(tout).toContain("[data-en-bref]");
  });

  it("« En bref » : citable (≤ 40 mots), dans le DOM", async () => {
    const html = await rendu();
    expect(html).toContain("data-en-bref");
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });

  it("image du héros : illustration de la maquette, dimensions réservées, décorative", async () => {
    const html = await rendu();
    const img = [...html.matchAll(/<img [^>]*>/g)]
      .map((m) => m[0])
      .find((i) => i.includes("carte-coaching-ia"));
    expect(img).toBeDefined();
    expect(img).toMatch(/width="480"/);
    expect(img).toMatch(/height="320"/);
    expect(img).toMatch(/alt=""/);
    expect(html).toMatch(/<figure class="cch-vis" aria-hidden="true">/);
  });

  it("carte : celle de l'accueil, une seule, toujours affichée, même sans fiche publiée", async () => {
    const html = await rendu();
    expect(html.match(/data-carte-france-unique/g)).toHaveLength(1);
    expect(html).toContain("data-carte-reference");
    expect(html).not.toContain('aria-label="Outre-mer"');
    const src = lire("Corps.tsx");
    expect(src).toContain('usage="collaborateurs"');
    // Avec ou sans fiche publiée : les deux cartes de la page sont sans outre-mer.
    expect(src.match(/<CarteFranceUnique\b/g)).toHaveLength(2);
    expect(src.match(/^\s+sansOutreMer$|\ssansOutreMer \/>/gm)).toHaveLength(2);
    // La vignette du hub mesurait 0 × 0 px à 1440 px : elle ne revient pas ici.
    expect(src).not.toContain("CarteHub");
    // Lien nu vers la prise de rendez-vous (H10) : plus de paramètre « depuis ».
    expect(src).not.toMatch(/\/appel\?depuis=/);
  });
});

describe("feuille de style", () => {
  it("sans hex ni rgba, toutes les règles sous .p27, aucune « menthe »", () => {
    const css = sansCommentaires(
      readFileSync(
        resolve(__dirname, "../../../../../../public/refonte/pages/coaching.css"),
        "utf8",
      ),
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|menthe/);
    const selecteurs = [...css.matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2]!.trim());
    for (const s of selecteurs) {
      for (const part of s.split(",")) expect(part.trim(), part).toMatch(/^\.p27\b/);
    }
  });
});

describe("métadonnées et interrupteur", () => {
  it("titre rendu (avec la marque du gabarit) = fiche, description 120 à 160, mot-clé en tête", () => {
    expect(`${contenu.TITRE_META}${contenu.MARQUE_TITRE}`).toBe(
      "Coaching IA individuel : dirigeants, cadres · Axion-IA.com",
    );
    // Refonte GEO lot 3 : « individuel », mot-clé de l'ancienne page, dans le title (60 au plus) et sous le H1.
    expect(`${contenu.TITRE_META}${contenu.MARQUE_TITRE}`.length).toBeLessThanOrEqual(60);
    expect(contenu.EN_BREF.startsWith("Le Coaching IA individuel d’Axion-IA.com")).toBe(true);
    expect(contenu.TITRE_META.startsWith("Coaching IA")).toBe(true);
    expect(contenu.DESCRIPTION_META.length).toBeGreaterThanOrEqual(120);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
  });

  it('page.tsx : deux blocs pageNouvelle("coaching"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("coaching"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});
