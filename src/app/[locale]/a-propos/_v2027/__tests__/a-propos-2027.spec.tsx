/**
 * À propos v2027 : garde des valeurs interdites, aucun faux témoignage ni chiffre inventé, faits lus des sources,
 * liens sur disque, un seul H1, FAQ visible = FAQPage, interrupteur (page.tsx), aucun JavaScript client.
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
import { horsCarte, sansLibelleSiege } from "../../../../../../tests/unit/refonte/outils/carte";
import { FOUNDER } from "@/lib/brand";
import { CATEGORIES } from "@/lib/equipe/categories";
import { NUMERO_DECLARATION_ACTIVITE } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import * as contenu from "../contenu-2027";
import { jsonLdAPropos2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

async function rendu(): Promise<string> {
  const { CorpsAPropos2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsAPropos2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ");
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(60);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun montant tapé dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(
        /1[\s\u00a0\u202f]?[46]90|1[\s\u00a0\u202f]?788|10[\s\u00a0\u202f]?000/,
      );
    }
  });
});

describe("rendu du corps", () => {
  it("un seul H1, marqueur data-refonte, feuille de la page, aucun « main » imbriqué", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ");
    expect(h1).toContain("Axion-IA.com, start-up française de l’IA en entreprise");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="a-propos"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/a-propos.css");
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", async () => {
    const html = await rendu();
    const complet = texteDe(sansLibelleSiege(html)).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(complet))).toEqual([]);
    const t = texteDe(horsCarte(html)).replace(/\s+/g, " ");
    expect(t).not.toMatch(/Grenoble/);
    expect(t).not.toMatch(
      /outre-mer|étranger|Qualiopi|Guadeloupe|Martinique|Réunion|Mayotte|Guyane/i,
    );
  });

  it("aucun faux témoignage, avis, logo client, ancienneté ni chiffre d'équipe", async () => {
    const html = await rendu();
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).not.toMatch(
      /témoignage|ils nous font confiance|nos clients|avis client|\d+\s?(?:personnes|collaborateurs|experts|villes|clients)\b|depuis\s+(?:19|20)\d\d|fondée? en\s+\d{4}|plus de \d+/i,
    );
    expect(html).not.toMatch(/<blockquote|itemprop="review"|"@type":"Review"|aggregateRating/);
  });

  it("le fondateur : nom lu de brand.ts, cité dans « Qui dirige » et une seule réponse de FAQ, jamais dans « En bref »", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(contenu.EN_BREF).not.toContain(FOUNDER.fullName);
    const occurrences = t.split(FOUNDER.fullName).length - 1;
    expect(occurrences).toBeLessThanOrEqual(3);
    expect(t).toContain(`${FOUNDER.fullName}, fondateur et CEO.`);
    expect(t).not.toMatch(/williams[^.]{0,40}(?:anime|vient)/i);
  });

  it("les cinq équipes portent les libellés de CATEGORIES", async () => {
    const t = texteDe(await rendu());
    for (const c of Object.values(CATEGORIES)) expect(t).toContain(c.libellePluriel);
    expect(contenu.EQUIPES).toHaveLength(5);
  });

  it("ARGENT : seul le prix de la Journée IA est affiché, lu de pricing.ts ; les autres offres « sur devis »", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    expect(t).toContain(prix);
    const montants = [...t.matchAll(/\d[\d ]*\s?€/g)].map((m) => m[0].replace(/\s+/g, " ").trim());
    expect(montants.length).toBeGreaterThan(0);
    for (const m of montants) expect(prix.startsWith(m), `montant inattendu : ${m}`).toBe(true);
    expect(t).not.toMatch(/TTC|prix ferme|garanti|tout compris/i);
  });

  it("société et enregistrement : numéro lu du code, avec « ne vaut pas agrément de l’État »", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(t).toContain(NUMERO_DECLARATION_ACTIVITE);
    expect(t).toContain("Cet enregistrement ne vaut pas agrément de l’État.");
  });

  it("FAQ : huit questions en haut, trois remises en bas, toutes dans le JSON-LD, mêmes textes", async () => {
    const html = await rendu();
    expect(contenu.FAQ).toHaveLength(8);
    expect([...html.matchAll(/<summary data-faq-q[^>]*>/g)]).toHaveLength(11);
    // Les trois dernières sont dans le bloc replié du bas de page (refonte GEO lot 3).
    const bas = html.slice(html.indexOf("data-faq-retrouvee"));
    expect([...bas.matchAll(/<summary data-faq-q[^>]*>/g)]).toHaveLength(3);
    for (const q of ["Où intervient Axion-IA.com", "Comment contacter Axion-IA.com"])
      expect(bas).toContain(q);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const faq = blocs.join("");
    for (const q of contenu.FAQ) {
      expect(faq).toContain(JSON.stringify(q.q).slice(1, -1).replace(/’/g, "’"));
    }
  });

  it("JSON-LD : AboutPage (Organization par @id), Person et LocalBusiness (pays seul, aucune adresse)", () => {
    const [page, personne, entreprise] = jsonLdAPropos2027() as unknown as Record<
      string,
      unknown
    >[];
    expect(page?.["@type"]).toBe("AboutPage");
    expect(JSON.stringify(page)).toContain("#organization");
    expect(personne?.["@type"]).toBe("Person");
    const adresse = JSON.stringify(entreprise);
    expect(adresse).not.toMatch(/streetAddress|postalCode|addressLocality/);
  });

  it("« En bref » : 40 mots au plus", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });

  it("la carte n'est jamais rendue vide ni avec une personne écrite ici (source de l'équipe vide ⇒ carte de référence)", async () => {
    const html = await rendu();
    expect(html.match(/data-carte-france-unique/g)).toHaveLength(1);
    expect(html).toContain("data-carte-reference");
    expect(html).not.toContain("data-point=");
    expect(html).not.toContain("carte-a-propos");
  });
});

describe("liens finaux", () => {
  it("tous les liens internes du corps existent sur disque ou dans les redirections", async () => {
    const hrefs = [...(await rendu()).matchAll(/href="(\/[^"#]*)"/g)]
      .map((m) => m[1]!)
      .filter((h) => !h.startsWith("/refonte/") && h !== "/fr");
    expect(hrefs.length).toBeGreaterThan(10);
    for (const h of new Set(hrefs))
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
  });

  it("les liens de la FICHE-SEO sont tous présents", async () => {
    const html = await rendu();
    for (const h of [
      "/fr/equipe",
      "/fr/equipe/williams",
      "/fr/implantations",
      "/fr/journee-ia",
      "/fr/audit",
      "/fr/formations",
      "/fr/implementation",
      "/fr/un-a-un",
      "/fr/sites-web-augmentes",
      "/fr/devenir-commercial-ia",
      "/fr/carrieres",
      "/fr/mentions-legales",
      "/fr/politique-confidentialite",
      "/fr/sous-processeurs",
      "/fr/contact",
    ]) {
      expect(html, h).toContain(`href="${h}"`);
    }
    expect(html).toContain('href="/fr/appel"');
    expect(html).not.toMatch(/\/appel\?depuis=/);
    expect(html).toContain("plausible-event-name=Appel+clic plausible-event-depuis=a-propos-hero");
  });
});

describe("interrupteur et poids", () => {
  it("page.tsx : deux blocs, import dynamique seulement, ancien code conservé", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain('pageNouvelle("a-propos", locale)');
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^import[^;]*_v2027/m);
    expect(src).toContain("export const revalidate = 86400");
    expect(src).toContain("buildLocalBusinessJsonLd");
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});
