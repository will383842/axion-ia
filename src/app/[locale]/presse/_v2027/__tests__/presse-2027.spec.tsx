/**
 * Presse v2027 (salle de presse + kit média) : garde des valeurs interdites, faits lus des sources, preuves réelles seulement,
 * liens sur disque, un seul H1 par page, interrupteur (page.tsx), aucun JavaScript client, aucun faux chiffre.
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
import { FOUNDER } from "@/lib/brand";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

vi.mock("@/server/press/queries", () => ({
  getPublishedPressReleases: async () => [
    {
      slug: "lancement-plateforme-axion-ia-2026",
      publishedAt: "2026-05-07",
      tag: "launch",
      title: "Axion-IA.com lance sa plateforme axion-ia.com",
      dek: "La start-up française ouvre axion-ia.com.",
      pdfUrl: null,
      region: null,
      departement: null,
      sector: null,
      audience: "GENERAL",
    },
  ],
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-formulaire-presse />,
}));

import * as contenu from "../contenu-2027";
import { jsonLdKit2027, jsonLdPresse2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const PAGE_KIT = resolve(DOSSIER, "../kit-media/page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

async function salle(): Promise<string> {
  const { CorpsPresse2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsPresse2027());
}
describe("Corps : classe du fait clé", () => {
  it("sépare « pr-fait » et « fort » par une espace", async () => {
    const html = await salle();
    expect(html).toContain("pr-fait fort");
    expect(html).not.toContain("pr-faitfort");
  });
});

async function kit(): Promise<string> {
  const { CorpsKitMedia2027 } = await import("../CorpsKit");
  return renderToStaticMarkup(CorpsKitMedia2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ");
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));
const mots = (t: string) => t.trim().split(/\s+/).length;

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(60);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun montant tapé dans les sources du nouveau corps", () => {
    for (const f of [
      "contenu-2027.ts",
      "Corps.tsx",
      "CorpsKit.tsx",
      "jsonld-2027.ts",
      "meta-2027.ts",
    ]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(
        /1[\s\u00a0\u202f]?[46]90|1[\s\u00a0\u202f]?788|10[\s\u00a0\u202f]?000/,
      );
    }
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of [
      "contenu-2027.ts",
      "Corps.tsx",
      "CorpsKit.tsx",
      "Morceaux.tsx",
      "jsonld-2027.ts",
      "meta-2027.ts",
    ]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

const html0 = (t: string) => !t.includes("en " + contenu.NB_MOTS_PITCH + " mots");

describe("salle de presse : maquette (19/12)", () => {
  it("parutions FormaVerse de la maquette, final et communiqué de lancement, sans section pitch", async () => {
    const html = await salle();
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).toContain("Ce que la presse a publié sur Axion-IA.com");
    expect(html).toContain(
      "https://formaverse.fr/article/domaines/data-ia-cybersecurite/ia-et-masse-salariale",
    );
    expect(html).toContain(
      "https://formaverse.fr/article/domaines/data-ia-cybersecurite/ia-et-resultat-des-entreprises",
    );
    expect(t).toContain("Le communiqué de lancement");
    expect(t).toContain("Voir le kit média");
    expect(t).toMatch(/Une question \? Nous écrire \./);
    expect(t).toContain("Williams Jullin répond lui-même aux journalistes.");
    expect(t).toContain("Écrire au porte-parole");
    expect(html).not.toContain('id="pitch"');
    expect(t).not.toMatch(/Grenoble/);
  });
});

describe("salle de presse : rendu", () => {
  it("un seul H1 (fiche SEO), marqueur data-refonte, feuille de la page, aucun « main » imbriqué", async () => {
    const html = await salle();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(
      texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])
        .replace(/\s+/g, " ")
        .replace(/ \./g, "."),
    ).toContain("Salle de presse Axion-IA.com.");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="presse"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/presse.css");
  });

  it("le texte rendu ne porte aucune valeur interdite du registre ni de l'ancien site", async () => {
    const t = texteDe(await salle()).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).not.toMatch(
      /45\s?min|clients? types?|cas (?:concrets|documentés)|Entreprises FR|5 activités|Hetzner|\bUE\b|outre-mer|étranger|Qualiopi|bleu éditorial|24 à 72/i,
    );
  });

  it("le pitch : prix lu, prix lu de pricing.ts, 3e personne, remboursement hors du texte à citer", async () => {
    const t = texteDe(await salle()).replace(/\s+/g, " ");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    expect(t).toContain(prix);
    expect(contenu.NB_MOTS_PITCH).toBe(mots(contenu.PITCH));
    expect(t).toContain("Prix : " + prix + " (conditions : CGV).");
    expect(html0(t)).toBe(true);
    expect(contenu.PITCH).not.toMatch(/rembours|10 000/);
    expect(contenu.PITCH).not.toMatch(/\b(?:nous|notre|nos|vous)\b/i);
  });

  it("ARGENT : seuls le prix de la Journée IA et le seuil de remboursement, lus des sources, avec renvoi aux CGV", async () => {
    const html = await salle();
    const t = texteDe(html).replace(/\s+/g, " ");
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    const montants = [...t.matchAll(/\d[\d ]*\s?€/g)].map((m) => m[0].replace(/\s+/g, " ").trim());
    expect(montants.length).toBeGreaterThan(0);
    for (const m of montants) {
      expect(prix.startsWith(m) || m === "10 000 €", `montant inattendu : ${m}`).toBe(true);
    }
    expect(t).toMatch(
      /Au moins 10 000 € HT de gains identifiés par an\. Sinon, la journée est remboursée intégralement\. Condition : le décideur et les personnes prévues sont présents pendant l’audit\.\s+CGV art\. 47/,
    );
    expect(html).toContain('href="/fr/conditions-generales#article-47"');
    expect(t).not.toMatch(
      /TTC|prix ferme|garanti|tout compris|satisfait ou remboursé|intégralement remboursée/i,
    );
  });

  it("preuves réelles seulement : aucun témoignage, avis, logo client ni chiffre d'équipe ; Williams = fondateur, jamais l'intervenant", async () => {
    const html = await salle();
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(t).not.toMatch(
      /témoignage|ils nous font confiance|nos clients|avis client|\d+\s?(?:personnes|collaborateurs|experts|villes|clients)\b|depuis\s+(?:19|20)\d\d|fondée? en\s+\d{4}|plus de \d+/i,
    );
    expect(html).not.toMatch(
      /itemprop="review"|"@type":"Review"|aggregateRating|FAQPage|NewsroomPage/,
    );
    expect(t).not.toMatch(
      new RegExp(`${FOUNDER.fullName}[^.]{0,40}(?:anime|vient|dirige la journée)`, "i"),
    );
    expect(t).toMatch(/Fondateur & CEO d’\s?Axion-IA\.com/);
  });

  it("communiqués : ceux de la console, datés, liés à /fr/presse/<slug> ; le lien « Ils parlent de nous » n'existe pas encore", async () => {
    const html = await salle();
    expect(html).toContain('href="/fr/presse/lancement-plateforme-axion-ia-2026"');
    expect(texteDe(html)).toMatch(/\b7\b/);
    expect(texteDe(html)).toContain("mai 2026");
    expect(html).not.toContain("ils-parlent-de-nous");
  });

  it("FAQ : quatre questions, première ouverte, accordéon exclusif, réponses de 35 à 65 mots, aucune FAQPage", async () => {
    const html = await salle();
    expect(contenu.FAQ).toHaveLength(4);
    expect([...html.matchAll(/<summary data-faq-q[^>]*>/g)]).toHaveLength(4);
    expect(html.match(/<details name="faq-presse"( open="")?/g)![0]).toContain("open");
    for (const q of contenu.FAQ) {
      const r = q.r.map((m) => (typeof m === "string" ? m : m.texte)).join("");
      expect(mots(r), q.q).toBeGreaterThanOrEqual(35);
      expect(mots(r), q.q).toBeLessThanOrEqual(65);
    }
  });

  it("« En bref » : 40 mots au plus ; titre ≤ 70 caractères ; description ≤ 155", () => {
    expect(mots(contenu.EN_BREF)).toBeLessThanOrEqual(40);
    expect(mots(contenu.EN_BREF_KIT)).toBeLessThanOrEqual(40);
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(70);
    expect(contenu.TITRE_META_KIT.length).toBeLessThanOrEqual(70);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(155);
    expect(contenu.DESCRIPTION_META_KIT.length).toBeLessThanOrEqual(160);
  });

  it("JSON-LD : CollectionPage (Organization et fondateur par @id), un NewsArticle par communiqué réel, ni Person ni Organization recopiées", () => {
    const j = jsonLdPresse2027([
      {
        slug: "x",
        publishedAt: "2026-05-07",
        title: "T",
        dek: "",
        pdfUrl: null,
      },
    ]) as unknown as Record<string, unknown>;
    expect(j["@type"]).toBe("CollectionPage");
    const s = JSON.stringify(j);
    expect(s).toContain("#organization");
    expect(s).toContain("#person");
    expect(s).toContain("NewsArticle");
    expect(s).not.toMatch(/"@type":"(?:Person|Organization|FAQPage)"/);
  });
});

describe("kit média : rendu", () => {
  it("un seul H1 (fiche SEO), vrais fichiers à télécharger, couleurs par classe (aucune couleur en ligne)", async () => {
    const html = await kit();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ")).toContain(
      "Kit média et contact presse Axion-IA.com",
    );
    for (const f of [
      "/images/axion-ia-logo-vectoriel-couleur.svg",
      "/images/axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
      "/images/axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg",
    ]) {
      expect(html, f).toContain(f);
    }
    expect(html).not.toMatch(/style="[^"]*#|<button/);
    expect(html).toContain("data-formulaire-presse");
  });

  it("palette de la charte : six couleurs, jamais de bleu, hex en minuscules affichés", async () => {
    const t = texteDe(await kit());
    expect(contenu.TEINTES).toHaveLength(6);
    for (const c of contenu.TEINTES) expect(t).toContain(c.hex);
    expect(t).toContain("Le bleu n’est pas une couleur de la marque");
    expect(t).not.toMatch(/1a4dd9|sauge|c24a1b/i);
  });

  it("textes à copier : sans prix en dur ni règle de remboursement, avec renvoi aux CGV ; aucune valeur interdite", async () => {
    const t = texteDe(await kit()).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).toContain(
      "Prix : " +
        formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ") +
        " (conditions : CGV).",
    );
    expect(t).not.toMatch(/ressaisie|relances? et devis|45\s?min|Bras droit/i);
  });

  it("JSON-LD : ContactPage et ImageObject du logo sans licence", () => {
    const [page, logo] = jsonLdKit2027() as unknown as Record<string, unknown>[];
    expect(page?.["@type"]).toBe("ContactPage");
    expect(logo?.["@type"]).toBe("ImageObject");
    expect(JSON.stringify(logo)).not.toMatch(/license/);
  });
});

describe("liens finaux", () => {
  it("tous les liens internes des deux corps existent sur disque ou dans les redirections", async () => {
    const hrefs = [...((await salle()) + (await kit())).matchAll(/href="(\/[^"#]*)"/g)]
      .map((m) => m[1]!)
      .filter((h) => !h.startsWith("/api/"))
      .filter((h) => !h.startsWith("/refonte/") && !h.startsWith("/images/") && h !== "/fr");
    expect(hrefs.length).toBeGreaterThan(10);
    for (const h of new Set(hrefs))
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
  });

  it("les liens de la FICHE-SEO sont présents (hors « Ils parlent de nous », page fermée)", async () => {
    const html = (await salle()) + (await kit());
    for (const h of [
      "/fr/presse/kit-media",
      "/fr/presse/lancement-plateforme-axion-ia-2026",
      "/fr/equipe/williams",
      "/fr/conditions-generales#article-47",
      "/fr/mentions-legales",
      "/fr/galerie",
      "/fr/corrections",
      "/fr/charte-editoriale",
      "/fr/transparence",
      "/fr/politique-confidentialite",
      "/fr/presse",
    ]) {
      expect(html, h).toContain(`href="${h}"`);
    }
  });
});

describe("interrupteur et poids", () => {
  it("page.tsx : deux blocs, import dynamique seulement, ancien code conservé", () => {
    const src = readFileSync(PAGE, "utf8");
    expect(src).toContain('pageNouvelle("presse", locale)');
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^import[^;]*_v2027/m);
    expect(src).toContain("PressReleases");
  });

  it("kit-media/page.tsx : 404 tant que la clé est « ancienne » hors aperçu, import dynamique seulement", () => {
    const src = readFileSync(PAGE_KIT, "utf8");
    expect(src).toContain('pageNouvelle("presse", locale)');
    expect(src).toContain("notFound()");
    expect(src).not.toMatch(/^import[^;]*_v2027/m);
  });
});

describe("méta : rien n'annonce une section retirée", () => {
  it("ni « en N mots » ni « communiqués » dans le titre, la description, l'alt OG et le JSON-LD", () => {
    const meta = [contenu.TITRE_META, contenu.DESCRIPTION_META, contenu.OG_IMAGE_ALT].join(" ");
    expect(meta).not.toMatch(/en \d+ mots/);
    expect(meta).not.toMatch(/communiqu/i);
    const ld = JSON.stringify(jsonLdPresse2027([]));
    expect(ld).not.toMatch(/en \d+ mots/);
    expect(ld).not.toMatch(/communiqués datés/);
  });
});
