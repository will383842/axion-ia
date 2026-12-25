/**
 * « Nous écrire » v2027 : formulaire court à 3 champs, MÊME action serveur que l'ancienne page (le formulaire complet reste
 * intact pour ses autres usages), garde des valeurs interdites, aucune phrase d'hébergement non prouvée, JSON-LD sans horaires/anglais/UE, liens sur disque, FAQ visible = FAQPage,
 * interrupteur, aucun JS client nouveau.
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
import { PREMIER_CONTACT } from "@/content/offre";

// `@/env` refuse tout accès serveur sous jsdom : pas de numéro public dans ce test.
vi.mock("@/env", () => ({ env: {} }));

vi.mock("@/components/forms/FormulaireContactCourt", () => ({
  FormulaireContactCourt: () => <form data-test="formulaire-reel" />,
}));

import * as contenu from "../contenu-2027";
import { jsonLdContact2027 } from "../jsonld-2027";
import { CorpsContact2027 } from "../Corps";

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
const rendu = () => renderToStaticMarkup(<CorpsContact2027 />);

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(20);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });
  it("aucun « use client », aucun prix, aucune durée tapés", () => {
    for (const f of [
      "Corps.tsx",
      "contenu-2027.ts",
      "jsonld-2027.ts",
      "meta-2027.ts",
      "icones.tsx",
    ]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
      expect(src, f).not.toMatch(/\b\d+\s?(?:min(?:utes?)?|mois)\b/i);
    }
  });
  it("« En bref » : 40 mots au plus", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
  it("données personnelles : aucune promesse d'hébergement en UE non prouvée, nulle part", () => {
    const tout = [rendu(), JSON.stringify(jsonLdContact2027()), contenu.DESCRIPTION_META].join(" ");
    expect(tout).not.toMatch(/Union européenne|hébergé|stock[ée]es? en UE|"EU"/i);
  });
});

describe("rendu", () => {
  it("un seul H1, marqueur data-refonte, formulaire RÉEL réutilisé, feuille de la famille", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Écrivez à l’ équipe Axion-IA.com");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="contact"');
    expect(html).toContain('data-test="formulaire-reel"');
    expect(html).toContain("/refonte/pages/contact-recherche.css");
    expect(html).not.toContain("<main");
  });
  it("le formulaire court réutilise la MÊME Server Action ; l'ancien formulaire reste branché sur ses autres pages", () => {
    const corps = sansCommentaires(lire("Corps.tsx"));
    expect(corps).toContain(
      'import { FormulaireContactCourt } from "@/components/forms/FormulaireContactCourt"',
    );
    expect(corps).not.toMatch(/features\/unified-contact|action=|honeypot|siteweb/i);
    const court = sansCommentaires(
      readFileSync(
        resolve(DOSSIER, "../../../../components/forms/FormulaireContactCourt.tsx"),
        "utf8",
      ),
    );
    expect(court).toContain("submitUnifiedContactAction");
    expect(court).toContain("<HoneypotField");
    expect(court).toContain("useTurnstileToken");
    // L'ancienne page garde son formulaire complet.
    expect(readFileSync(PAGE, "utf8")).toContain(
      'import { ContactFormDepuis } from "@/components/forms/ContactFormDepuis"',
    );
  });
  it("le texte rendu ne porte aucune valeur interdite ; le premier échange est celui d'offre.ts", () => {
    const t = texteDe(rendu()).replace(/\s+/g, " ");
    expect(trouverInterdits(t)).toEqual([]);
    expect(t.toLowerCase()).toContain(PREMIER_CONTACT.toLowerCase());
  });
  it("chaque lien interne est une page sur disque ou une redirection", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes).toEqual(
      expect.arrayContaining([
        "/fr/appel",
        "/fr/journee-ia",
        "/fr/politique-confidentialite",
        "/fr/sous-processeurs",
      ]),
    );
    for (const h of internes)
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
    expect(hrefs).toContain("mailto:contact@axion-ia.com");
  });
  it("la FAQ visible est exactement le FAQPage (5 questions, même texte)", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toEqual(contenu.FAQ.map((f) => f.q));
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1]!)
      .join(" ");
    for (const f of contenu.FAQ) expect(ld).toContain(JSON.stringify(f.q).slice(1, -1));
    expect(ld.match(/"@type":"FAQPage"/g)).toHaveLength(1);
  });
  it("JSON-LD : ContactPage + ContactPoint e-mail, sans horaires, anglais ni UE", () => {
    const ld = JSON.stringify(jsonLdContact2027());
    expect(ld).toContain('"@type":"ContactPage"');
    expect(ld).toContain('"@type":"ContactPoint"');
    expect(ld).not.toMatch(
      /hoursAvailable|OpeningHours|English|"EU"|aggregateRating|"Organization"/,
    );
  });
});

describe("interrupteur", () => {
  it('page.tsx : deux blocs pageNouvelle("contact"…), import dynamique, aucun import statique de _v2027', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("contact"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });
});

describe("police de la page : pas de glissement du texte au changement de police", () => {
  it("la source précharge la police des pages v2027 (arrivée par #formulaire : CLS = 0)", () => {
    const source = readFileSync(resolve(DOSSIER, "Corps.tsx"), "utf8");
    expect(source).toMatch(/preload\(\s*"\/refonte\/polices\/manrope-latin-var\.woff2"/);
    expect(source).toContain('as: "font"');
    expect(source).toContain('crossOrigin: "anonymous"');
  });
});
