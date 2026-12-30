/**
 * Page /blog/[slug] en français (rendu 2027) : il reçoit la FAQ
 * dédoublonnée, l'alt d'image localisé et le FAQPage du corps ; un seul FAQPage au rendu.
 * La page complète n'est pas montable en test unitaire (cf. gabarits-aiguillage-page.spec.ts) :
 * on vérifie la branche sur le source et le comportement sur les briques qu'elle assemble.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { ArticleFaq } from "@/components/content-gen/ArticleFaq";
import {
  extraireFaqDuCorps,
  faqDejaDansLeCorps,
  questionsAbsentesDuCorps,
} from "@/server/content-gen/shared/faq-from-body";
import { getPageImages, PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { CorpsAPropos2027 } from "@/app/[locale]/a-propos/_v2027/Corps";
import { DIRIGE } from "@/app/[locale]/a-propos/_v2027/contenu-2027";
import { CorpsSecteur2027 } from "@/app/[locale]/secteurs/_v2027/CorpsSecteur";
import { CLIENT_SECTORS } from "@/content/sectors";
import { FOUNDER } from "@/lib/brand";
import { dateRoute } from "@/lib/seo/fraicheur";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

const src = readFileSync("src/app/[locale]/blog/[slug]/page.tsx", "utf8");
const branche = src.slice(
  src.indexOf("if (gabaritsV2Actifs())"),
  src.indexOf("return (\n    <>\n      {/* Refonte templates 2026-06-22"),
);

const corps = `<h2>Intro</h2><h2>Questions fréquentes</h2>
<h3>Combien coûte un audit IA à Angers ?</h3><p>Entre deux et cinq jours selon la taille de l'équipe.</p>
<h3>Faut-il des données propres au départ ?</h3><p>Non, l'audit sert justement à les évaluer.</p>`;
const repete = [
  { question: "Combien coûte un audit IA à Angers ?", answer: "Entre deux et cinq jours." },
  { question: "Faut-il des données propres au départ ?", answer: "Non, on les évalue." },
];
const nbFaqPage = (html: string) => (html.match(/"@type":"FAQPage"/g) ?? []).length;

describe("rendu 2027", () => {
  it("transmet la FAQ dédoublonnée, l'alt localisé et le FAQPage du corps", () => {
    expect(branche).toContain("faqItems={itemsPourJsonLd(faqItemsAffiches)}");
    expect(branche).toContain("photo={photoArticle2027(view, loc)}");
    expect(readFileSync("src/app/[locale]/blog/_v2027/rendu-commun.ts", "utf8")).toContain(
      "altImageArticle(view.featuredImageAlt",
    );
    expect(branche).toContain(
      "jsonLd={[articleJsonLd, ...(faqCorpsJsonLd ? [faqCorpsJsonLd] : [])]}",
    );
    expect(branche).not.toContain("personJsonLd");
  });

  it("faqJson qui répète le corps : aucune ArticleFaq, un seul FAQPage (celui du corps)", () => {
    expect(faqDejaDansLeCorps(repete, corps)).toBe(true);
    const affichees = questionsAbsentesDuCorps(repete, corps);
    expect(affichees).toHaveLength(0);
    expect(renderToStaticMarkup(<ArticleFaq items={affichees} locale="fr" variante="v2" />)).toBe(
      "",
    );
    expect(extraireFaqDuCorps(corps)).toHaveLength(2);
  });

  it("recouvrement partiel : seules les questions absentes du corps sont affichées, un seul FAQPage", () => {
    const items = [...repete, { question: "Et la formation ?", answer: "Oui, en option." }];
    expect(faqDejaDansLeCorps(items, corps)).toBe(true);
    const affichees = questionsAbsentesDuCorps(items, corps);
    expect(affichees.map((i) => i.question)).toEqual(["Et la formation ?"]);
    const html = renderToStaticMarkup(<ArticleFaq items={affichees} locale="fr" variante="v2" />);
    expect(nbFaqPage(html)).toBe(1);
    expect(html).not.toContain("Combien coûte");
  });
});

describe("alts du manifeste d'images", () => {
  it("a-propos : les alts du manifeste sont ceux de la page", async () => {
    const images = PAGE_IMAGES_MANIFEST.find((e) => e.path === "/a-propos")!.images;
    expect(images.length).toBeGreaterThan(0);
    // FR : la page telle qu'elle est rendue (`_v2027/Corps.tsx`, alt `DIRIGE.alt`).
    const html = renderToStaticMarkup(await CorpsAPropos2027());
    const balises = html.match(/<img\b[^>]*>/g) ?? [];
    // EN : la seule source anglaise de ce portrait est l'ancien corps de la page.
    const ancienne = readFileSync("src/app/[locale]/a-propos/page.tsx", "utf8").replaceAll(
      "${FOUNDER.fullName}",
      FOUNDER.fullName,
    );
    for (const im of images) {
      expect(im.altFr).toBe(DIRIGE.alt);
      const balise = balises.filter((b) => b.includes(encodeURIComponent(im.src)));
      expect(balise).toHaveLength(1);
      expect(balise[0]).toContain(`alt="${im.altFr}"`);
      expect(ancienne).toContain(`\`${im.altEn.replace(/\.$/, "")}\``);
      // Les dimensions du manifeste sont celles du fichier.
      const { width, height } = await sharp(`public${im.src}`).metadata();
      expect([im.width, im.height]).toEqual([width, height]);
    }
  });

  it("portrait des secteurs : jamais le fondateur présenté seul", () => {
    const portraits = PAGE_IMAGES_MANIFEST.flatMap((e) =>
      e.images.filter((i) => i.slot === "portrait"),
    );
    expect(portraits.length).toBeGreaterThan(0);
    for (const p of portraits) {
      expect(p.altFr).not.toMatch(/\bIl accompagne\b/);
    }
  });

  it("aucun portrait déclaré sur une page secteur qui ne l'affiche pas", async () => {
    expect(CLIENT_SECTORS.length).toBeGreaterThan(0);
    for (const s of CLIENT_SECTORS) {
      const html = renderToStaticMarkup(<CorpsSecteur2027 slug={s.slug} />);
      expect(html).toContain("<h1");
      for (const p of getPageImages(`/secteurs/${s.slug}`).filter((i) => i.slot === "portrait")) {
        expect(html).toContain(encodeURIComponent(p.src));
      }
    }
  });
});

describe("/roi : date affichée = lastmod du sitemap", () => {
  it('la page lit dateRoute("/roi"), comme le sitemap', () => {
    const page = readFileSync("src/app/[locale]/roi/page.tsx", "utf8");
    expect(page).toContain("const MODEL_REVISED_AT = dateRoute(PATH);");
    expect(page).toContain('const PATH = "/roi";');
    expect(Number.isNaN(Date.parse(dateRoute("/roi")))).toBe(false);
  });
});
