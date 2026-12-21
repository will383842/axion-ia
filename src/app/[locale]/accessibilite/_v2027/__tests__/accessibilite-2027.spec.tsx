/**
 * /fr/accessibilite v2027 : AUCUN mot changé (chaque texte de l'ancienne page se retrouve à l'identique), un seul H1,
 * même JSON-LD WebPage, liens résolus, feuille propre, aucun JS client. La clé est allumée ICI, par un mock, jamais dans `pages.ts`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

const { referent, nouvelle } = vi.hoisted(() => ({ referent: vi.fn(), nouvelle: { actif: true } }));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/server/qualiopi/config/referent-handicap-public", () => ({
  getReferentHandicapPublicStrict: referent,
}));
vi.mock("@/lib/refonte/choix", async (orig) => ({
  ...(await orig<typeof import("@/lib/refonte/choix")>()),
  pageNouvelle: async () => nouvelle.actif,
}));

import AccessibilityPage, { generateMetadata } from "../../page";
import { mesuresHandicapTextes } from "@/content/accessibilite/mesures-handicap";
import { HANDICAP_PARTENAIRES } from "@/server/qualiopi/legal/legal-mentions";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(__dirname, "../../../../../..");
const norm = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ").trim();
const texteDe = (html: string) =>
  norm(
    html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<\/(p|h1|h2|h3|li|summary)>/g, "$& ")
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&"),
  );

async function rendre(): Promise<string> {
  referent.mockReset().mockResolvedValue({ nom: "Camille Exemple", email: "camille@example.com" });
  return renderToStaticMarkup(
    await AccessibilityPage({ params: Promise.resolve({ locale: "fr" }) }),
  );
}

describe("/fr/accessibilite v2027", () => {
  it("rend le cadre du socle, un seul H1, tout le texte actuel à l'identique", async () => {
    const html = await rendre();
    expect(html).toContain('data-refonte="2027"');
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    const t = texteDe(html);
    const m = mesuresHandicapTextes("fr");
    for (const x of [
      "Déclaration d'accessibilité",
      "WCAG 2.2 AA, RGAA 4.1, European Accessibility Act.",
      "Dernière mise à jour : 6 mai 2026",
      "Engagement",
      "Axion-IA.com s'engage à rendre son site axion-ia.com accessible conformément aux Web Content Accessibility Guidelines 2.2 niveau AA",
      "Contenus non accessibles connus",
      "Voies de recours",
      "Technologies utilisées",
      "Cette déclaration a été établie le 6 mai 2026.",
      "Accessibilité des formations & situation de handicap",
      "Référent handicap : Camille Exemple — camille@example.com",
      m.titreCatalogue,
      m.introCatalogue,
      m.noteCatalogue,
      m.titreCircuit,
      m.introCircuit,
      m.delai,
      m.titreRecours,
      m.introRecours,
    ])
      expect(t, x).toContain(norm(x));
    for (const b of m.besoins) {
      expect(t).toContain(norm(b.besoin));
      for (const x of b.mesures) expect(t).toContain(norm(x));
    }
    for (const e of m.etapes) expect(t).toContain(norm(`${e.titre} ${e.detail}`));
    for (const p of HANDICAP_PARTENAIRES) expect(t).toContain(norm(`${p.nom} — ${p.role}`));
    expect(html).toContain('href="mailto:camille@example.com"');
  });

  it("le JSON-LD WebPage garde son @id historique ; le fil d'Ariane liste Accueil puis la page", async () => {
    const html = await rendre();
    expect(html).toMatch(/"@id":"[^"]*\/fr\/accessibilite","url"/);
    expect(html).toContain('"@type":"WebPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
  });

  it("les liens internes (/fr/…) sont résolus", async () => {
    const html = await rendre();
    for (const m of html.matchAll(/href="(\/fr[^"#]*)"/g)) {
      const href = m[1]!.replace(/^\/fr/, "") || "/";
      expect(lienResolu(href) || href === "/", m[1]).toBe(true);
    }
  });

  it("métadonnées : mêmes titre et description ; noindex seulement en aperçu (clé encore « ancienne »)", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(JSON.stringify(meta.title)).toContain("Déclaration d'accessibilité");
    expect(meta.description).toBe(
      "Déclaration d'accessibilité d'Axion-IA.com : objectif WCAG 2.2 AA et RGAA 4.1, audit de conformité à venir, contenus connus et voies de recours.",
    );
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it("clé éteinte : ancien rendu, sans marqueur 2027", async () => {
    nouvelle.actif = false;
    const html = await rendre();
    nouvelle.actif = true;
    expect(html).not.toContain('data-refonte="2027"');
  });

  it("l'interrupteur reste éteint dans pages.ts", () => {
    expect(REFONTE.pages.accessibilite).toBe("ancienne");
  });
});

describe("sources", () => {
  it("aucun « use client », aucune valeur interdite dans les nouveaux fichiers", () => {
    for (const f of ["CadreTexte.tsx", "CorpsAccessibilite.tsx"]) {
      const src = readFileSync(resolve(DOSSIER, f), "utf8");
      expect(src).not.toMatch(/["']use client["']/);
      expect(trouverInterdits(sansCommentaires(src).replace(/<[^>]+>/g, " ")), f).toEqual([]);
    }
  });

  it("texte.css : tout sous .p27, aucun hex, aucun rgba, aucun bleu", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/texte.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/primary|blue|bleu/i);
    const selecteurs = [...css.matchAll(/(?:^|})\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const lot of selecteurs)
      for (const s of lot.split(",")) expect(s.trim().startsWith(".p27"), s).toBe(true);
  });
});
