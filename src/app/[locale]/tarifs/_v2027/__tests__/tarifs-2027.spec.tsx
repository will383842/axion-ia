/**
 * Tarifs v2027 : garde des valeurs interdites, argent lu des sources (un seul prix public), six cartes à égalité,
 * liens sur disque, un seul H1, FAQ visible = FAQPage, interrupteur (page.tsx), aucun JavaScript client.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import {
  CONDITION_GARANTIE,
  REGLE_REMBOURSEMENT,
  SEUIL_REMBOURSEMENT_EUR,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice, libelleSurDevis } from "@/content/pricing";

import * as contenu from "../contenu-2027";
import { jsonLdTarifs2027 } from "../jsonld-2027";
import { CorpsTarifs2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

const rendu = () => renderToStaticMarkup(<CorpsTarifs2027 />);
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ");
/** Le prix écrit EST lu dans pricing.ts : l'interdit « 1 490 en dur » ne vise que les sources. */
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

describe("Bras droit IA sur Tarifs", () => {
  it("bloc dans la première moitié, après les six cartes, texte de la source unique, sans fonction ni délai", () => {
    const html = rendu();
    const bloc = html.indexOf('id="bras-droit"');
    expect(bloc).toBeGreaterThan(html.indexOf('id="hero-heading"'));
    expect(bloc).toBeGreaterThan(html.indexOf('id="prestations"'));
    expect(bloc).toBeLessThan(html.indexOf('id="devis-etapes"'));
    const t = texteDe(html.slice(bloc, html.indexOf('id="devis-etapes"'))).replace(/\s+/g, " ");
    expect(t).toContain("Le Bras droit IA, votre assistant intelligent");
    expect(t).toContain("pour vous faire gagner des heures chaque semaine");
    expect(t).toContain("Objectif : plus de productivité, plus de rentabilité");
    expect(t).toContain("de nouveaux outils au fil du temps");
    expect(t).not.toMatch(
      /gratuit|payant|offert|garanti|qualiopi|certifi|devis|relance|compte rendu|\d+\s?(?:jours?|heures? de|semaines? de)/i,
    );
  });
});

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(40);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun montant tapé : ni 1 490, ni 1 690, ni 1 788, ni le seuil, dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(
        /1[\s\u00a0\u202f]?[46]90|1[\s\u00a0\u202f]?788|10[\s\u00a0\u202f]?000|5[\s\u00a0\u202f]?000/,
      );
    }
  });

  it("ne lit pas l'ancienne page et ne retape pas le premier contact", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/from\s+["']\.\.\/page["']/);
      expect(src, f).not.toMatch(/en visio ou par téléphone, gratuit/);
    }
  });
});

describe("rendu du corps", () => {
  it("un seul H1, marqueur data-refonte, feuille de la page, aucun « main » imbriqué", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ");
    expect(h1).toContain("Tarifs IA entreprise");
    expect(h1).toContain("des gains concrets");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="tarifs"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/tarifs.css");
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).not.toMatch(/1[\s]?690|1[\s]?788|TTC|outre-mer|étranger|\d\s?€ HT par personne/i);
  });

  it("ARGENT : le prix de la Journée IA est lu de pricing.ts ; aucun autre montant que lui et la règle", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    expect(t).toContain(prix);
    const seuil = formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }).replace(
      /\s+/g,
      " ",
    );
    // Tout montant en euros du texte est soit le prix, soit le seuil de la règle.
    const montants = [...t.matchAll(/\d[\d ]*\s?€/g)].map((m) => m[0].replace(/\s+/g, " ").trim());
    const permis = new Set([prix.replace(/ HT$/, ""), seuil.replace(/ HT$/, "")]);
    for (const m of montants) expect(permis.has(m), `montant inattendu : ${m}`).toBe(true);
  });

  it("six cartes à égalité : même balisage, un seul prix affiché, cinq « Sur devis » (libellé du code)", () => {
    const html = rendu();
    const cartes = html.match(/<li id="c-[^"]+" class="p-c">/g) ?? [];
    expect(cartes).toHaveLength(6);
    const prix = [...html.matchAll(/<span class="px[^"]*">([^<]*)<\/span>/g)].map((m) =>
      (m[1] ?? "").replace(/[\u00a0\u202f]/g, " "),
    );
    expect(prix).toHaveLength(6);
    expect(prix.filter((p) => p === libelleSurDevis("fr"))).toHaveLength(5);
    expect(prix.filter((p) => /€/.test(p))).toEqual([
      formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/[\u00a0\u202f]/g, " "),
    ]);
    // Aucune carte n'est mise en avant : une seule classe de carte, aucune variante « vedette ».
    expect(html).not.toMatch(/p-c--|p-vedette|p-phare/);
  });

  it("la règle de remboursement et sa condition sont lues des sources, avec le renvoi aux CGV", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(t).toContain(REGLE_REMBOURSEMENT.phrase.replace(/\s+/g, " "));
    expect(t).toContain(CONDITION_GARANTIE);
    expect(t).toMatch(/CGV, article 47\.10/);
    expect(t).not.toMatch(/prix ferme|garanti|tout compris|sans remise/i);
  });

  it("aucun délai de devis, aucune durée du premier échange", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(t).not.toMatch(/48\s?h|sous \d+ (?:jours|heures)(?! ouvrés)|\d\s?min\b|minutes/i);
    expect(t).not.toMatch(/semaines/i);
  });

  it("aucune section ne dit « sur devis » sans prix voisin : le devis est HT, la TVA est dite en mots", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(t).toContain("Prix hors taxes.");
    expect(t).toContain("la TVA au taux en vigueur s’ajoute sur les factures");
  });

  it("FAQ : huit questions visibles = huit dans le JSON-LD, mêmes textes", () => {
    const html = rendu();
    expect(contenu.FAQ).toHaveLength(8);
    const visibles = [...html.matchAll(/<span data-faq-q[^>]*>/g)];
    expect(visibles).toHaveLength(8);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown);
    const faq = JSON.stringify(blocs);
    for (const q of contenu.FAQ) {
      expect(faq).toContain(JSON.stringify(q.q).slice(1, -1));
      expect(faq).toContain(JSON.stringify(q.r).slice(1, -1));
    }
  });

  it("JSON-LD : CollectionPage + ItemList de six prestations, aucun prix dans l'ItemList", () => {
    const [page, liste] = jsonLdTarifs2027() as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    expect(page["@type"]).toBe("CollectionPage");
    expect(liste["@type"]).toBe("ItemList");
    expect(liste["numberOfItems"]).toBe(6);
    expect(JSON.stringify(liste)).not.toMatch(/price|€|offers/i);
  });

  it("la FAQ sur le remboursement cite la règle ET sa condition, mot pour mot (elle part seule dans le JSON-LD)", () => {
    const r = contenu.FAQ.at(-1)!.r;
    expect(r).toContain(REGLE_REMBOURSEMENT.phrase);
    expect(r).toContain(CONDITION_GARANTIE);
  });

  it("« En bref » : 40 mots au plus, commence par « Les tarifs d’Axion-IA.com »", () => {
    expect(contenu.EN_BREF.startsWith("Les tarifs d’Axion-IA.com")).toBe(true);
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("liens finaux", () => {
  it("tous les liens internes du corps existent sur disque ou dans les redirections", () => {
    const hrefs = [...rendu().matchAll(/href="(\/[^"#]*)"/g)]
      .map((m) => m[1]!)
      .filter((h) => !h.startsWith("/refonte/") && h !== "/fr");
    expect(hrefs.length).toBeGreaterThan(8);
    for (const h of new Set(hrefs))
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
  });

  it("les six prestations de la FICHE-SEO sont liées, et chaque lien d'appel porte son origine", () => {
    const html = rendu();
    for (const h of [
      "/fr/journee-ia",
      "/fr/formations",
      "/fr/audit",
      "/fr/un-a-un",
      "/fr/implementation",
      "/fr/sites-web-augmentes",
      "/fr/contact",
      "/fr/conditions-generales#article-47",
    ]) {
      expect(html, h).toContain(`href="${h}"`);
    }
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    // H10 : lien nu ; l'emplacement part dans l'événement Plausible « Appel clic ».
    expect(appels).toEqual(["/fr/appel", "/fr/appel"]);
    for (const depuis of ["tarifs-hero", "tarifs-fin"]) {
      expect(html, depuis).toContain(
        `plausible-event-name=Appel+clic plausible-event-depuis=${depuis}"`,
      );
    }
  });
});

describe("interrupteur et poids", () => {
  it("page.tsx : deux blocs, import dynamique seulement, ancien code conservé", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain('pageNouvelle("tarifs", locale)');
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^import[^;]*_v2027/m);
    expect(src).toContain("buildCollectionPageJsonLd");
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("fidélité à la maquette (décision de Will, 19/12/2026)", () => {
  it("balisage de la maquette : héros, six tuiles, cartes, feuille d'étapes, FAQ à signature, appel final de nuit", () => {
    const html = rendu();
    for (const c of ["hero c-hero t-hero", "t-six", "p-l", "papier", "b12-g", "nuit fin-c t-fin"])
      expect(html).toContain(c);
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).toContain("Six prestations, dont la Journée IA à");
    expect(t).toContain("Du premier échange à la mise en route");
    expect(t).toContain("Vos questions sur les tarifs");
    expect(t).toContain("Williams Jullin");
    expect(t).toContain("fondateur d’Axion-IA.com. Mise à jour le");
    expect(t).toContain("gratuit et sans engagement");
  });

  it("pas de second bandeau d'appel dans le corps, aucun JavaScript, aucune classe de l'ancien port", () => {
    const html = rendu();
    expect(html).not.toMatch(/tar-[a-z]/);
    expect(html.match(/id="appel-final"/g)).toHaveLength(1);
    expect(lire("Corps.tsx")).not.toMatch(/^["']use client/m);
  });

  it("la feuille masque le bandeau d'appel du pied sur cette page seulement", () => {
    const css = readFileSync(
      resolve(DOSSIER, "../../../../../public/refonte/pages/tarifs.css"),
      "utf8",
    );
    expect(css).toContain('body:has(.p27[data-page="tarifs"]) .pd-appel');
  });
});
