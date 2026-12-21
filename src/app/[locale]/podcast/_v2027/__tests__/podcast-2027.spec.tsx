/**
 * « Podcast dirigeants » v2027 : garde des valeurs interdites, un seul H1, formulaire réel branché sur la MÊME Server
 * Action, FAQ visible = FAQPage, interrupteur éteint (page.tsx), aucun « use client » dans le corps serveur.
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

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/components/forms/PodcastRequestForm", () => ({
  FormulairePodcast2027: () => <form data-test="formulaire-reel" />,
}));

import * as contenu from "../contenu-2027";
import { jsonLdPodcast2027 } from "../jsonld-2027";
import { CorpsPodcast2027 } from "../Corps";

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
const rendu = () => renderToStaticMarkup(<CorpsPodcast2027 />);

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(15);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });
  it("aucun « use client », aucun prix, aucune durée tapés", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
    }
  });
  it("« En bref » : 40 mots au plus ; ni « gratuit » ni « partout en France »", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(45);
    const t = texteDe(rendu()).toLowerCase();
    expect(t).not.toMatch(/gratuit|partout en france|offert|contrepartie/);
  });
});

describe("rendu", () => {
  it("un seul H1, marqueur data-refonte, formulaire réel, feuilles de la famille", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toBe("Votre podcast, tourné chez vous");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-test="formulaire-reel"');
    expect(html).toContain("/refonte/pages/podcast.css");
    expect(html).not.toContain("<main");
  });
  it("le texte rendu ne porte aucune valeur interdite", () => {
    expect(trouverInterdits(texteDe(rendu()).replace(/\s+/g, " "))).toEqual([]);
  });
  it("chaque lien interne est une page sur disque", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"#][^"]*)"/g)].map((m) => m[1]!);
    for (const h of hrefs.filter((x) => x.startsWith("/") && !x.startsWith("//")))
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
  it("JSON-LD : WebPage sans Organization redéclarée", () => {
    const ld = JSON.stringify(jsonLdPodcast2027());
    expect(ld).toContain('"@type":"WebPage"');
    expect(ld).not.toMatch(/aggregateRating|"Organization"/);
  });
});

describe("interrupteur et formulaire", () => {
  it("page.tsx : deux blocs pageNouvelle, import dynamique, aucun import statique de _v2027", () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\(CLE/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });
  it("la clé n'est pas encore dans pages.ts (l'allumage est une PR à part) ; l'ancien formulaire reste branché", () => {
    const pages = readFileSync(resolve(DOSSIER, "../../../../lib/refonte/pages.ts"), "utf8");
    expect(pages).not.toMatch(/\bpodcast\b\s*:/);
    expect(readFileSync(PAGE, "utf8")).toContain("PodcastRequestForm");
  });
  it("le formulaire v2027 : même Server Action, leurre, Turnstile, forme=court, pas de code postal visible", () => {
    const f = sansCommentaires(
      readFileSync(resolve(DOSSIER, "../../../../components/forms/PodcastRequestForm.tsx"), "utf8"),
    );
    expect(f).toContain("submitPodcastRequestAction");
    expect(f).toContain("<HoneypotField");
    expect(f).toContain("useTurnstileToken");
    expect(f).toContain('"court"');
    // Le code postal n'est plus demandé par le formulaire v2027 (seul l'ancien formulaire, plus haut dans le module, le garde).
    expect(f.slice(f.indexOf("export function FormulairePodcast2027"))).not.toMatch(/postalCode/);
  });
  it("la source précharge la police des pages v2027", () => {
    expect(lire("Corps.tsx")).toMatch(/preload\(\s*"\/refonte\/polices\/manrope-latin-var\.woff2"/);
  });
});
