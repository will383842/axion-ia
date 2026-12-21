/**
 * Score IA TPE-PME v2027 : composants existants réutilisés (aucun envoi), garde des valeurs interdites (nom du produit
 * excepté), sorties sans « Diagnostic IA », méthode/formule/retrait/FAQ dans le HTML, JSON-LD, interrupteur.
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
vi.mock("@/server/observatoire/score-snapshot", () => ({ lireSnapshotScore: async () => null }));
vi.mock("@/lib/legal-identity", () => ({
  LEGAL_IDENTITY_DEFAULTS: { legalName: "Axion-IA", contactEmail: "contact@axion-ia.com" },
  resolveLegalIdentity: async () => ({
    legalName: "Axion-IA",
    contactEmail: "contact@axion-ia.com",
  }),
}));
vi.mock("@/server/actions/score-ia-pme/ajouter-a-l-observatoire", () => ({
  ajouterALObservatoire: vi.fn(),
}));
vi.mock("@/server/actions/score-ia-pme/retirer", () => ({ retirerReponsesScore: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/score-ia-pme/AjoutObservatoire", () => ({ AjoutObservatoire: () => null }));

import { FAQ } from "@/content/score-ia-pme/textes";
import * as contenu from "../contenu-2027";
import { jsonLdDiagnostic2027 } from "../jsonld-2027";
import { metaDiagnostic2027 } from "../meta-2027";
import { CorpsDiagnostic2027 } from "../Corps";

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
/** Le nom du produit contient « TPE-PME », motif interdit ailleurs : il est retiré avant la garde. */
const sansNomProduit = (t: string) => t.replace(/Score IA TPE-PME/g, "Score");
const rendu = async () => renderToStaticMarkup(await CorpsDiagnostic2027());

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(15);
    for (const c of chaines) expect(trouverInterdits(sansNomProduit(c)), c).toEqual([]);
  });
  it("aucun « use client », aucun prix ni durée tapés", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/\d[\s\u00a0\u202f]?(?:€|euros?)\b/);
    }
  });
  it("« En bref » : 40 mots au plus", () => {
    expect(contenu.EN_BREF.split(/\s+/).length).toBeLessThanOrEqual(40);
  });
});

describe("rendu", () => {
  it("un seul H1 (nom du produit dans le H1), marqueur, feuilles", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
      .replace(/\s+/g, " ")
      .trim();
    expect(h1).toContain("Score IA TPE-PME");
    expect(h1).toContain("Où en est votre entreprise avec l’ IA ?");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/diagnostic.css");
    expect(html).not.toContain("<main");
  });
  it("texte rendu : aucune valeur interdite, aucun « Diagnostic IA », aucune durée du premier échange", async () => {
    const t = sansNomProduit(texteDe(await rendu()).replace(/\s+/g, " "));
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/Qualiopi|certifi/i);
  });
  it("méthode, formule, niveaux, retrait et sources sont dans le HTML (repliés, jamais supprimés)", async () => {
    const html = await rendu();
    expect(html).toContain('id="methode"');
    expect(html).toContain('id="retrait"');
    expect(html).toContain("<table");
    expect(html).toContain("insee.fr");
    expect(html).toContain("eurostat");
    expect(html).toContain("Découverte");
  });
  it("chaque lien interne est une page sur disque", async () => {
    const hrefs = [...(await rendu()).matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes).toEqual(expect.arrayContaining(["/fr/appel", "/fr/contact"]));
    for (const h of internes)
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "").replace(/#.*/, "") || "/"), h).toBe(true);
  });
  it("la FAQ visible est exactement le FAQPage", async () => {
    const html = await rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toEqual(FAQ.map((f) => f.q));
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1]!)
      .join(" ");
    expect(ld.match(/"@type":"FAQPage"/g)).toHaveLength(1);
    expect(ld).toContain('"@type":"WebApplication"');
    expect(ld).toContain('"@type":"BreadcrumbList"');
  });
});

describe("réutilisation, sans envoi", () => {
  it("Corps réutilise ScoreFlow et RetraitBloc, sans appel réseau ni Server Action propres", () => {
    const corps = sansCommentaires(lire("Corps.tsx"));
    expect(corps).toContain('from "@/components/score-ia-pme/ScoreFlow"');
    expect(corps).toContain('from "@/components/score-ia-pme/RetraitBloc"');
    expect(corps).not.toMatch(/fetch\(|features\/|action=/);
  });
  it("les sorties du résultat n'ont ni « Diagnostic IA » ni durée", () => {
    const t = JSON.stringify(contenu.SORTIES);
    expect(t).not.toMatch(/Diagnostic IA|45/);
  });
});

describe("métadonnées", () => {
  it("titre absolu avec la marque, indexable, canonique /fr/diagnostic", () => {
    const m = metaDiagnostic2027();
    expect(m.title).toEqual({ absolute: "Score IA TPE-PME : test de maturité IA · Axion-IA.com" });
    expect(m.robots).toEqual({ index: true, follow: true });
    expect(m.alternates?.canonical).toBe("/fr/diagnostic");
    expect(JSON.stringify(jsonLdDiagnostic2027())).toContain("WebApplication");
  });
});

describe("interrupteur", () => {
  it("page.tsx : deux blocs pageNouvelle(CLE), import dynamique, aucun import statique de _v2027", () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\(CLE/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });
});
