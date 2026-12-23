/**
 * Demande d'audit IA v2027 : le formulaire est le composant EXISTANT (aucun champ ni action recréés), garde des valeurs
 * interdites, liens sur disque, un seul H1, FAQ visible = FAQPage, interrupteur dans page.tsx.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-formulaire-existant="unified" />,
}));

import { DEMANDE } from "../../../_v2027/contenu-2027";
import { jsonLdAuditDemande2027 } from "../jsonld-2027";
import { CorpsAuditDemande2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const rendu = () => renderToStaticMarkup(<>{CorpsAuditDemande2027()}</>);
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("demande d'audit v2027", () => {
  it("un seul H1 avec le mot-clé, marqueur, pas de main imbriqué, feuille de la famille", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toContain("Votre audit IA");
    expect(html).toContain('data-page="audit-demande"');
    expect(html).toContain('data-refonte="2027"');
    expect(html).not.toContain("<" + "main");
    expect(html).toContain("/refonte/pages/audit.css");
  });

  it("le formulaire est le composant existant : aucun champ ni action recréés, un seul <form>", () => {
    const html = rendu();
    expect(html).toContain('data-formulaire-existant="unified"');
    expect(html.match(/<form[\s>]/g)).toHaveLength(1);
    const src = sansCommentaires(lire("Corps.tsx"));
    expect(src).toContain("UnifiedContactForm");
    expect(src).toMatch(/defaultType="audit"/);
    expect(src).not.toMatch(/action=|useActionState|<input|<select|<textarea/);
  });

  it("aucune valeur interdite, aucune durée ni délai, aucun montant", () => {
    const t = texteDe(rendu());
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/\d+\s?h\b|\d\s?min\b|48 h|24-48|France & international|\bPME\b/i);
    expect(t).not.toMatch(/€/);
  });

  it("liens : pages sur disque, appels vers /fr/appel nu (H10), aucun lien externe", () => {
    const html = rendu();
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(4);
    for (const h of hrefs) {
      expect(h.startsWith("/"), h).toBe(true);
      expect(lienResolu(h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/"), h).toBe(true);
    }
    for (const h of hrefs.filter((x) => x.startsWith("/fr/appel"))) expect(h).toBe("/fr/appel");
    expect(html).toContain("plausible-event-name=Appel+clic plausible-event-depuis=audit-demande-");
  });

  it("FAQ visible (4) = FAQPage ; JSON-LD ContactPage, BreadcrumbList, aucune Organization", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toHaveLength(4);
    const noeuds = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => JSON.parse(m[1]!))
      .flatMap(
        (j) => (j["@graph"] ?? [j]) as { "@type": string; mainEntity?: { name: string }[] }[],
      );
    const sans = (x: string) => x.replace(/\s+/g, "");
    const faq = noeuds.find((n) => n["@type"] === "FAQPage");
    expect(faq?.mainEntity?.map((q) => sans(q.name))).toEqual(visibles.map(sans));
    const types = noeuds.map((n) => n["@type"]);
    expect(types).toContain("ContactPage");
    expect(types).toContain("BreadcrumbList");
    expect(types).not.toContain("Organization");
    expect(jsonLdAuditDemande2027()).toHaveLength(1);
  });

  it("métadonnées et interrupteur de page.tsx", () => {
    expect(DEMANDE.titreMeta.length).toBeLessThanOrEqual(48);
    expect(DEMANDE.descriptionMeta.length).toBeLessThanOrEqual(160);
    const src = sansCommentaires(readFileSync(resolve(DOSSIER, "../page.tsx"), "utf8"));
    expect(src.match(/pageNouvelle\("audit-demande"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    for (const f of ["Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"])
      expect(lire(f), f).not.toMatch(/["']use client["']/);
  });

  it("appel final illustré, « Nous écrire », formule de la maquette ; rien de « consultant senior »", () => {
    const html = rendu();
    expect(html).toContain("/refonte/pages/audit/nuit-d.svg");
    const t = texteDe(html);
    expect(t).toContain("Savoir où l’IA vous fait gagner");
    expect(t).toContain("Nous écrire");
    expect(t).toContain("Rien à payer en ligne");
    expect(t).toContain("19 décembre 2026");
  });
});
