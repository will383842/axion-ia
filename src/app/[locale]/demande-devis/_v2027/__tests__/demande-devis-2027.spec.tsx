/**
 * « Demande de devis » v2027 : formulaire court réglé pour le devis (MÊME action serveur), garde des valeurs interdites,
 * aucun prix ni « Williams » tapés, JSON-LD sans OrderAction, liens sur disque, FAQ visible = FAQPage, interrupteur.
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
import { PREMIER_CONTACT, prixJourneeIa } from "@/content/offre";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/components/forms/FormulaireContactCourt", () => ({
  FormulaireContactCourt: (p: Record<string, unknown>) => (
    <form data-test="formulaire-reel" data-type={String(p["typeParDefaut"])} />
  ),
}));

import * as contenu from "../contenu-2027";
import { jsonLdDemandeDevis2027 } from "../jsonld-2027";
import { CorpsDemandeDevis2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
const sansPrix = (t: string) => t.replace(/1\s?490[^.]*?HT/g, "{{PRIX}}");
const rendu = () => renderToStaticMarkup(<CorpsDemandeDevis2027 />);

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(20);
    // Le prix est LU de pricing.ts : la garde « 1 490 en dur » ne vise que le texte tapé.
    for (const c of chaines) expect(trouverInterdits(sansPrix(c)), c).toEqual([]);
  });
  it("aucun « use client », aucun prix ni « Williams » tapés", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, f).not.toMatch(/Williams|IA Custom|packs? annuels?|OrderAction/);
    }
  });
  it("« En bref » : 60 mots au plus (maquette)", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(60);
  });
});

describe("rendu", () => {
  it("un seul H1, marqueur data-refonte, formulaire réel réglé sur le devis, feuille de la famille", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-test="formulaire-reel"');
    expect(html).toContain('data-type="devis"');
    expect(html).toContain("/refonte/pages/contact-recherche.css");
    expect(html).not.toContain("<main");
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Votre projet sur mesure , chiffré pour vous");
  });
  it("le formulaire est celui de /contact (même Server Action), réglé par props", () => {
    const corps = sansCommentaires(lire("Corps.tsx"));
    expect(corps).toContain('typeParDefaut="devis"');
    expect(corps).toContain('sourceFixe="/demande-devis"');
    expect(corps).toContain('sousTypeParam="intervention"');
    expect(corps).not.toMatch(/features\/unified-contact|action=|siteweb/i);
  });
  it("le texte rendu ne porte aucune valeur interdite ; le prix vient d'offre.ts", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(trouverInterdits(sansPrix(t))).toEqual([]);
    expect(t.toLowerCase()).toContain(PREMIER_CONTACT.toLowerCase());
    expect(t.replace(/\s+/g, "")).toContain(prixJourneeIa("fr").replace(/\s+/g, ""));
  });
  it("chaque lien interne est une page sur disque ou une redirection", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes).toEqual(
      expect.arrayContaining(["/fr/journee-ia", "/fr/appel", "/fr/implementation", "/fr/contact"]),
    );
    for (const h of internes)
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
  });
  it("la FAQ visible est exactement le FAQPage", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toEqual(contenu.FAQ.map((f) => f.q));
    expect(html.match(/"@type":"FAQPage"/g)).toHaveLength(1);
  });
  it("JSON-LD : WebPage, sans OrderAction ni Order", () => {
    const ld = JSON.stringify(jsonLdDemandeDevis2027());
    expect(ld).toContain('"@type":"WebPage"');
    expect(ld).not.toMatch(/OrderAction|"Order"|orderStatus/);
  });
});

describe("interrupteur", () => {
  it("page.tsx : deux blocs pageNouvelle(CLE…), import dynamique, ancien formulaire conservé, aucun import statique de _v2027", () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\(CLE/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    expect(src).toContain(
      'import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm"',
    );
  });
  it("la clé n'est PAS encore dans pages.ts (allumage = PR à part)", () => {
    const pages = readFileSync(resolve(DOSSIER, "../../../../lib/refonte/pages.ts"), "utf8");
    expect(pages).not.toContain("demande-devis");
  });
});
