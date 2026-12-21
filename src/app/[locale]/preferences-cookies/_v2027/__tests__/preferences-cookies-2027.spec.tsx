/**
 * Préférences cookies v2027 : mécanisme de consentement INCHANGÉ (même composant), faits de l'ancienne page conservés,
 * un seul H1, liens sur disque, marque « Axion-IA.com », valeurs interdites, interrupteur allumé.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/components/analytics/CookieConsentControl", () => ({
  CookieConsentControl: () => <div data-controle-consentement />,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...r }: { href: string; children: ReactNode }) => (
    <a href={String(href)} {...r}>
      {children}
    </a>
  ),
}));

import * as contenu from "../contenu-2027";
import { CorpsPreferencesCookies2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const html = renderToStaticMarkup(<CorpsPreferencesCookies2027 />);
const texte = html
  .replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x27;|&#39;/g, "’")
  .replace(/&amp;/g, "&")
  .replace(/[\u00a0\u202f]/g, " ");

describe("préférences cookies v2027", () => {
  it("un seul H1, « Préférences cookies », une réponse en tête (data-en-bref) qui nomme le site", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Préférences <em[^>]*>cookies<\/em><\/h1>/);
    expect(html).toMatch(/data-en-bref[^>]*>Cette page d’Axion-IA\.com/);
  });

  it("le contrôle de consentement est monté (même composant que l'ancienne page, non réécrit)", () => {
    expect(html).toContain("data-controle-consentement");
    const src = lire("Corps.tsx");
    expect(src).toContain('from "@/components/analytics/CookieConsentControl"');
    expect(sansCommentaires(src)).not.toMatch(
      /localStorage|document\.cookie|writeAnalyticsConsent/,
    );
  });

  it("tous les faits de l'ancienne page y sont : cookies, outils, pages, durée, adresse", () => {
    for (const m of [
      "_clck",
      "_clsk",
      "_fbp",
      "_fbc",
      "Plausible",
      "/apporteur-affaires/video",
      "Afficher le calendrier",
      "13 mois",
      "clauses contractuelles types",
      "contact@axion-ia.com",
    ])
      expect(texte, m).toContain(m);
    expect(html).toContain("mailto:contact@axion-ia.com");
  });

  it("aucune promesse inexacte : pas de « 0 cookie publicitaire » (le pixel Meta existe, avec accord)", () => {
    expect(texte).not.toMatch(/0\s+cookie publicitaire/);
    expect(texte).toContain("cookie de suivi tiers par défaut");
  });

  it("marque : « Axion-IA.com » partout dans nos phrases ; aucune valeur interdite", () => {
    expect(texte.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
    expect(trouverInterdits(texte)).toEqual([]);
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(25);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("liens internes sur disque ou en redirection ; titre ≤ 60 et description ≤ 160", () => {
    const hrefs = [...html.matchAll(/href="\/fr([^"#?]*)/g)].map((m) => m[1] || "/");
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/cookies",
        "/politique-confidentialite",
        "/sous-processeurs",
        "/mes-donnees",
      ]),
    );
    for (const h of new Set(hrefs)) expect(lienResolu(h), h).toBe(true);
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(60);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
  });

  it("aucun JavaScript ajouté : pas de « use client », pas de script hors JSON-LD", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "meta-2027.ts"])
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    expect(html).not.toMatch(/<script(?![^>]*application\/ld\+json)/);
  });

  it("interrupteur : allumé (« nouvelle »), et la page garde le mécanisme de consentement", () => {
    expect(REFONTE.pages["preferences-cookies"]).toBe("nouvelle");
    const page = readFileSync(resolve(DOSSIER, "../page.tsx"), "utf8");
    expect(page.match(/pageNouvelle\("preferences-cookies"/g)).toHaveLength(2);
    expect(page).toContain("<CookieConsentControl />");
  });
});
