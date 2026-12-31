/**
 * Audit 2026-12 — pages cibles épinglées. Chaque test rougit sans son correctif.
 */
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductHero } from "@/components/sections/ProductHero";
import { buildBlogPostingEquipeJsonLd } from "@/lib/seo-content-gen-factories";
import { altImagePourLocale } from "@/lib/image-alt-fr";
import { extraireFaqDuCorps } from "@/server/content-gen/shared/faq-from-body";
import { parseFaqItems } from "@/server/content-gen/shared/faq-items";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { GET as sitemapImagesServices } from "@/app/sitemap-images-services.xml/route";

const texteH1 = (html: string): string =>
  (/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "").replace(/<[^>]+>/g, "");

describe("H1 : aucun mot collé", () => {
  it("ProductHero sépare le titre et l'accent par une vraie espace", () => {
    const html = renderToStaticMarkup(
      <ProductHero
        eyebrow="x"
        accent="orange"
        title="Chatbots IA pour"
        titleEm="entreprise"
        answer="réponse"
        cta={null}
      />,
    );
    const h1 = texteH1(html);
    expect(h1).toBe("Chatbots IA pour entreprise");
    expect(h1).not.toContain("pourentreprise");
  });
});

describe("ImageObject de l'article de blog", () => {
  const ld = buildBlogPostingEquipeJsonLd({
    title: "T",
    description: "D",
    slug: "s",
    locale: "fr",
    publishedAt: "2026-01-01",
    updatedAt: "2026-02-01",
    imageUrl: "https://images.unsplash.com/photo-1?w=1080",
    imageAlt: "Illustration : T",
    imageWidth: 1080,
    imageHeight: 720,
    imageCreditText: "Photo : Jane Doe / Unsplash",
    imageLicenseUrl: "https://unsplash.com/license",
    imageAcquireLicensePage: "https://unsplash.com/license",
    imagePhotographe: { name: "Jane Doe" },
  } as never) as { image: Record<string, unknown> };

  it("porte contentUrl, width, height, creditText, license et caption", () => {
    expect(ld.image).toMatchObject({
      "@type": "ImageObject",
      url: "https://images.unsplash.com/photo-1?w=1080",
      contentUrl: "https://images.unsplash.com/photo-1?w=1080",
      width: 1080,
      height: 720,
      creditText: "Photo : Jane Doe / Unsplash",
      license: "https://unsplash.com/license",
      caption: "Illustration : T",
      acquireLicensePage: "https://unsplash.com/license",
      creator: { "@type": "Person", name: "Jane Doe" },
      copyrightHolder: { "@type": "Person", name: "Jane Doe" },
      copyrightNotice: "© Jane Doe",
    });
  });
  it("alt français quand la source est en anglaise, alt conservé sinon", () => {
    expect(altImagePourLocale("a man sitting at a desk with a laptop", "Titre", "fr")).toBe(
      "Illustration : Titre",
    );
    expect(altImagePourLocale("Un plan de travail avec un ordinateur", "Titre", "fr")).toBe(
      "Un plan de travail avec un ordinateur",
    );
    expect(altImagePourLocale(null, "Titre", "fr")).toBe("Illustration : Titre");
  });
});

describe("FAQPage : la FAQ affichée est reconnue", () => {
  const corps = `<h2>Intro</h2><p>x</p><h2 id="faq">Questions fréquentes</h2>
    <h3>Combien coûte un audit IA à Angers ?</h3><p>Entre deux et cinq jours selon la taille de l'équipe.</p>
    <h3>Faut-il des données propres au départ ?</h3><p>Non, l'audit sert justement à les évaluer.</p><h2>Conclusion</h2><p>fin</p>`;
  it("extrait les questions du bloc affiché, sans en inventer", () => {
    const items = extraireFaqDuCorps(corps);
    expect(items.map((i) => i.question)).toEqual([
      "Combien coûte un audit IA à Angers ?",
      "Faut-il des données propres au départ ?",
    ]);
  });
  it("rien sans bloc FAQ", () => {
    expect(extraireFaqDuCorps("<h2>Intro</h2><p>x</p>")).toEqual([]);
  });
  it("faqJson aux formes alternatives est reconnu", () => {
    const out = parseFaqItems({
      items: [
        { name: "Q ?", acceptedAnswer: { text: "R." } },
        { Q: "Q2 ?", A: "R2." },
      ],
    });
    expect(out).toEqual([
      { question: "Q ?", answer: "R." },
      { question: "Q2 ?", answer: "R2." },
    ]);
  });
});

describe("sitemap images : pages cibles présentes", () => {
  // Les autres pages de l'audit 2026-12 ne montrent que des dessins SVG (IMAGES-145).
  const CIBLES = ["/a-propos", "/equipe/williams"];
  it("le manifeste les déclare avec au moins une image", () => {
    for (const c of CIBLES) {
      expect(PAGE_IMAGES_MANIFEST.find((p) => p.path === c)?.images.length, c).toBeGreaterThan(0);
    }
  });
  it("sitemap-images-services.xml les émet", async () => {
    const xml = await sitemapImagesServices().text();
    for (const c of CIBLES) expect(xml, c).toContain(`/fr${c}</loc>`);
  });
});

describe("journée IA : illustrations", () => {
  it("la source commune égale le contenu de la page, et l'alt n'est jamais vide", async () => {
    const { CONTENU, altIllustrationSecteur } = await import("../journee-ia/contenu");
    const { ILLUSTRATIONS_JOURNEE_IA } = await import("@/content/journee-ia-illustrations");
    expect(ILLUSTRATIONS_JOURNEE_IA).toEqual(
      CONTENU.pourQui.exemples.map((e) => ({ secteur: e.secteur, image: e.image })),
    );
    for (const e of CONTENU.pourQui.exemples)
      expect(altIllustrationSecteur(e.secteur).length).toBeGreaterThan(10);
  });
});

describe("FAQ du corps : pas de doublon à l'écran, bornes de section", () => {
  const corps3 = `<h2>Intro</h2><h3>Questions fréquentes</h3>
    <h3>Combien coûte un audit IA à Angers ?</h3><p>Entre deux et cinq jours selon la taille de l'équipe.</p>
    <h3>Faut-il des données propres au départ ?</h3><p>Non, l'audit sert justement à les évaluer.</p><h2>Conclusion</h2><p>fin</p>`;
  it("FAQ en h3 : les questions h3 ne coupent pas la section", () => {
    expect(extraireFaqDuCorps(corps3)).toHaveLength(2);
  });
  it("faqJson qui répète le corps → déjà affichée ; sinon non", async () => {
    const { faqDejaDansLeCorps } = await import("@/server/content-gen/shared/faq-from-body");
    const repete = [
      { question: "Combien coûte un audit IA à Angers ?", answer: "x" },
      { question: "Faut-il des données propres au départ ?", answer: "y" },
    ];
    expect(faqDejaDansLeCorps(repete, corps3)).toBe(true);
    expect(faqDejaDansLeCorps([{ question: "Autre ?", answer: "z" }], corps3)).toBe(false);
    expect(faqDejaDansLeCorps([], corps3)).toBe(false);
    expect(faqDejaDansLeCorps(repete, "<p>rien</p>")).toBe(false);
  });
});
