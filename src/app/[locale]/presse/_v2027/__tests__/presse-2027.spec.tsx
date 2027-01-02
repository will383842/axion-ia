/**
 * Presse v2027 (salle de presse + kit média) : garde des valeurs interdites, faits lus des sources, preuves réelles seulement,
 * liens sur disque, un seul H1 par page, interrupteur (page.tsx), aucun JavaScript client, aucun faux chiffre.
 */
import { readFileSync } from "node:fs";
import { getPageImages } from "@/lib/seo/page-images";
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

const m = vi.hoisted(() => ({
  vide: false,
  dossier: null as null | Record<string, unknown>,
  plus: [] as Record<string, unknown>[],
}));
vi.mock("@/server/press/queries", () => ({
  getPressGalleryImages: async () => [],
  getPublishedPressMedia: async () => [],
  getPublishedPressDossier: async () => m.dossier,
  getPublishedPressReleases: async () =>
    m.vide
      ? []
      : [
          ...m.plus,
          {
            slug: "lancement-plateforme-axion-ia-2026",
            publishedAt: "2026-05-07",
            tag: "launch",
            title: "Axion-IA.com lance sa plateforme axion-ia.com",
            dek: "L’entreprise française ouvre axion-ia.com.",
            pdfUrl: null,
            region: null,
            departement: null,
            sector: null,
            audience: "GENERAL",
          },
        ],
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (cle: string) =>
    ({
      "press.sectionTitle": "Les statistiques de l'IA dans les entreprises",
      "press.seeAll": "Voir tous les résultats",
      "press.downloadData": "Télécharger les données (CSV)",
      "press.sampleLabel": "réponses",
    })[cle] ?? cle,
}));
vi.mock("@/lib/legal-identity", () => ({
  resolveLegalIdentity: async () => ({
    legalName: "AXION IA SAS",
    rcsVille: "",
    siren: "",
    addressCity: "",
  }),
}));
vi.mock("@/server/observatoire/snapshot", () => ({ readLatestSnapshot: async () => null }));
vi.mock("@/server/press/media-coverage-queries", () => ({
  getPublishedMediaCoverage: async () => [],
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
  return renderToStaticMarkup(await CorpsKitMedia2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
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
  it("aucune parution FormaVerse, final et communiqués, sans section pitch", async () => {
    const html = await salle();
    const t = texteDe(html).replace(/\s+/g, " ");
    expect(html).not.toMatch(/formaverse/i);
    expect(html).not.toContain('id="parutions"');
    expect(html).not.toContain("#parutions");
    expect(html).not.toMatch(/parutions/i);
    expect(t).not.toContain("Ce que la presse a publié");
    expect(t).toContain("Les communiqués");
    expect(t).not.toContain("Le communiqué de lancement");
    expect(t).toContain("Voir le kit média");
    expect(t).toMatch(/Une question\s\? Nous écrire \./);
    expect(t).toContain("Williams Jullin répond lui-même aux journalistes.");
    expect(t).toContain("Écrire au porte-parole");
    expect(html).not.toContain('id="pitch"');
    expect(t).not.toMatch(/Grenoble/);
  });

  it("section parutions : absente quand la liste est vide, rendue dès la première entrée", async () => {
    const { Parutions } = await import("../Corps");
    expect(contenu.PARUTIONS).toEqual([]);
    expect(renderToStaticMarkup(<Parutions />)).toBe("");
    // Entrée fictive, pour ce test seulement.
    const fictive = {
      sujet: "Sujet fictif",
      href: "https://exemple.invalid/article",
      libelle: "Lire l’article",
      aria: "Lire l’article fictif",
    };
    const html = renderToStaticMarkup(<Parutions liste={[fictive]} />);
    expect(html).toContain('id="parutions"');
    expect(texteDe(html).replace(/\s+/g, " ")).toContain(
      "Ce que la presse a publié sur Axion-IA.com",
    );
    expect(html).toContain(`href="${fictive.href}"`);
    expect(html).toContain(fictive.sujet);
  });
});

describe("salle de presse : rendu", () => {
  it("un seul H1 (fiche SEO), marqueur data-refonte, feuille de la page, aucun « main » imbriqué", async () => {
    const html = await salle();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ")).toContain(
      "Espace presse Axion-IA.com.",
    );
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
    expect(t).toContain("Fondateur et dirigeant d’Axion-IA.com");
  });

  it("communiqués : ceux de la console, datés, liés à /fr/presse/<slug> ; le lien « Ils parlent de nous » n'existe pas encore", async () => {
    const html = await salle();
    expect(html).toContain('href="/fr/presse/lancement-plateforme-axion-ia-2026"');
    expect(texteDe(html)).toMatch(/\b7\b/);
    expect(texteDe(html)).toContain("mai 2026");
    expect(html).not.toContain("ils-parlent-de-nous");
  });

  it("FAQ : cinq questions, première ouverte, accordéon exclusif, réponses de 35 à 65 mots, aucune FAQPage", async () => {
    const html = await salle();
    expect(contenu.FAQ).toHaveLength(5);
    expect([...html.matchAll(/<summary data-faq-q[^>]*>/g)]).toHaveLength(5);
    expect(html.match(/<details name="faq-presse"( open="")?/g)![0]).toContain("open");
    for (const q of contenu.FAQ) {
      const r = q.r.map((m) => (typeof m === "string" ? m : m.texte)).join("");
      expect(mots(r), q.q).toBeGreaterThanOrEqual(35);
      // 66 : phrase imposée sur les images faites par IA (24/12), ajoutée à la réponse sur les visuels.
      expect(mots(r), q.q).toBeLessThanOrEqual(q.q.includes("reprendre vos visuels") ? 66 : 65);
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
      "Kit média et contact presse.",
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

  it("palette de la charte : huit couleurs, jamais de bleu, hex en minuscules affichés", async () => {
    const t = texteDe(await kit());
    expect(contenu.TEINTES).toHaveLength(8);
    for (const c of contenu.TEINTES) expect(t).toContain(c.hex);
    expect(t).toContain("Le bleu n’est pas une couleur de la marque");
    expect(t).not.toMatch(/1a4dd9|sauge|c24a1b/i);
  });

  it("textes à copier : sans prix en dur ni règle de remboursement, avec renvoi aux CGV ; aucune valeur interdite", async () => {
    const t = texteDe(await kit()).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).toMatch(
      /La règle de remboursement a des conditions : voir les conditions générales ?\./,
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
      "/fr/conditions-generales",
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

describe("allumage : tout ce que montrait l'ancienne salle est dans la nouvelle", () => {
  it("portraits au kit média, portrait officiel, bio, LinkedIn, mention", async () => {
    const { PHOTOS_PRESSE_FONDATEUR } = await import("@/content/presse-photos-fondateur");
    for (const html of [await kit()]) {
      for (const ph of PHOTOS_PRESSE_FONDATEUR) {
        expect(html).toContain(`href="${ph.telechargement}"`);
        expect(html).toContain(encodeURIComponent(ph.src));
      }
    }
    const h = await salle();
    expect(h).toContain(`href="${contenu.PORTE_PAROLE_PLUS.portraitFichier}"`);
    expect(h).toContain(contenu.PORTE_PAROLE_PLUS.linkedinUrl);
    expect(h).toContain("Après plus de trente ans");
  });

  it("formulaire de demande presse (provenance presse), ancre #presse-form, e-mail visible, filtres des communiqués", async () => {
    const h = await salle();
    expect(h).toContain("data-formulaire-presse");
    expect(h).toContain('id="presse-form"');
    expect(h).toContain("presse@axion-ia.com");
    expect(h).toContain('name="region"');
    expect(h).toContain('name="sector"');
    expect(h).toContain('name="audience"');
    expect(h).toContain('action="/fr/presse#communiques"');
  });

  it("étude, banque d'images, identité légale ; aucun délai de réponse ; jamais « Axion-IA » sans .com", async () => {
    const h = await salle();
    const t = texteDe(h).replace(/\s+/g, " ");
    expect(h).toContain('id="observatoire"');
    expect(h).toContain('id="banque-images"');
    expect(t).toContain("Raison sociale");
    expect(t).not.toMatch(/sous \d+\s?(h|heures?|jours?)|24\s?h|48\s?h|72\s?h|délai de réponse/i);
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    expect(h).toContain("application/ld+json");
  });
});

describe("finitions vues à l'écran (23/12)", () => {
  const FEUILLES = resolve(DOSSIER, "../../../../../public/refonte");
  const feuille = (f: string) => readFileSync(resolve(FEUILLES, f), "utf8");

  it("une seule flèche par bouton : le socle la pose en CSS, aucun `p27-btn` n'en ajoute une", async () => {
    // Le socle dessine la flèche après chaque bouton plein, sauf `btn-p`.
    expect(feuille("socle-2027.css")).toMatch(/\.p27-btn:not\(\.btn-p\)::after\s*\{\s*content: ""/);
    for (const html of [await salle(), await kit()]) {
      const boutons = [
        ...html.matchAll(/<(a|button)\b[^>]*class="p27-btn"[^>]*>([\s\S]*?)<\/\1>/g),
      ];
      expect(boutons.length).toBeGreaterThanOrEqual(5);
      for (const [, , dedans] of boutons) expect(dedans).not.toMatch(/<svg|→/);
    }
  });

  it("kit média : le retour à l’espace presse est secondaire (un seul bouton plein par écran)", async () => {
    expect(await kit()).toMatch(/<a class="pr-btn2" href="\/fr\/presse">Retour à l’espace presse/);
  });

  it("le prix s'écrit « 1 490 € HT » avec une espace fine insécable, dans l'introduction et la carte", async () => {
    const html = await salle();
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
    expect(prix).toMatch(/^\d\u202f\d{3} € HT$/);
    expect(html).toMatch(new RegExp(`id="press-pitch"[^>]*>[^<]*Prix\\s: ${prix}`));
    expect(html).toContain(`<b>${prix}</b>`);
    expect(html).not.toMatch(/\b\d{4} € HT/);
  });

  it("tuiles du premier écran : étiquette et titre séparés, empilés, titre sur deux lignes au plus", async () => {
    const html = await salle();
    const p = contenu.PREUVES.communique;
    expect(html).toContain(
      `<span class="pv-k">${p.cle}</span> <b>Axion-IA.com lance sa plateforme axion-ia.com</b>`,
    );
    const css = feuille("pages/presse.css");
    // Doit peser autant que `.pr-preuves .pv { display: block }`, sinon les deux textes se recollent.
    expect(css).toMatch(/\.p27 \.pr-preuves \.pv-com \{ display: flex; flex-direction: column;/);
    expect(css).toMatch(/\.pv-com b \{[^}]*-webkit-line-clamp: 2/);
  });

  it("banque d'images : la mention de licence n'est jamais sous 12 px", async () => {
    const { PressImageCarousel } = await import("@/components/sections/PressImageCarousel");
    const image = {
      id: "i1",
      filePath: "/images/x.webp",
      lqipDataUri: null,
      translations: [{ slug: "x", alt: "x", title: "x" }],
    };
    const html = renderToStaticMarkup(<PressImageCarousel images={[image] as never} locale="fr" />);
    expect(html).toMatch(/class="[^"]*\btext-(?:xs|sm|base)\b[^"]*">CC BY 4\.0/);
    expect(html).not.toMatch(/text-\[(?:\d|1[01])px\]/);
  });
});

describe("salle de presse sans communiqué publié", () => {
  it("ni tuile « Lancement », ni titre « de lancement », ni filtres ; la phrase d'attente reste", async () => {
    m.vide = true;
    const vide = await salle();
    m.vide = false;
    expect(vide).not.toContain('class="pv pv-com"');
    expect(texteDe(vide)).not.toContain("Le communiqué de lancement");
    expect(vide).not.toContain('class="pr-filtres"');
    expect(vide).toContain(contenu.COMMUNIQUES_VIDE);
    // Témoin : avec un communiqué, les trois sont là.
    const plein = await salle();
    expect(plein).toContain('class="pv pv-com"');
    expect(plein).toContain('class="pr-filtres"');
  });

  it("« Ses photos dans la galerie » : absente de la salle de presse, gardée au kit média", async () => {
    // Sans la feuille `presse.css` intégrée à la page : le kit média s'en sert encore.
    const h = (await salle()).replace(/<style[\s\S]*?<\/style>/g, "");
    expect(h).not.toMatch(/photos-galerie|fiches-photos-williams|pr-fiches|pr-vig/);
    expect(texteDe(h).replace(/\s+/g, " ")).not.toMatch(/Ses photos dans la/i);
    expect(h).not.toMatch(/href="\/fr\/galerie\/[^"]*williams/);
    // Témoin : le kit média la montre toujours, avec le titre du socle 2027.
    expect(await kit()).toMatch(/<h2 id="fiches-photos-williams" class="p27-h p27-h--2"/);
  });
});

describe("demande du 29/12 : « Espace presse », moins de portraits", () => {
  it("/fr/presse : ni « Autres portraits du fondateur », ni ces photos, ni « salle de presse »", async () => {
    const { PHOTOS_PRESSE_FONDATEUR } = await import("@/content/presse-photos-fondateur");
    const h = await salle();
    expect(texteDe(h).replace(/\s+/g, " ")).not.toMatch(/Autres portraits du fondateur/i);
    expect(h).not.toMatch(/salle\s+de\s+presse/i);
    expect(h).not.toContain("photos-fondateur");
    // Ni à l'écran, ni dans les données structurées (tout est dans le même rendu).
    for (const ph of PHOTOS_PRESSE_FONDATEUR) {
      expect(h).not.toContain(ph.src);
      expect(h).not.toContain(encodeURIComponent(ph.src));
      expect(h).not.toContain(ph.telechargement);
    }
    expect(getPageImages("/presse")).toEqual([]);
  });

  it("le kit média garde les photos et ne dit plus « salle de presse »", async () => {
    const { PHOTOS_PRESSE_FONDATEUR } = await import("@/content/presse-photos-fondateur");
    const h = await kit();
    expect(h).toContain('id="photos-fondateur"');
    for (const ph of PHOTOS_PRESSE_FONDATEUR) expect(h).toContain(`href="${ph.telechargement}"`);
    // Déclarées au plan du site des images et aux données structurées de CETTE page.
    expect(getPageImages("/presse/kit-media").map((i) => i.src)).toEqual(
      PHOTOS_PRESSE_FONDATEUR.map((ph) => ph.src),
    );
    for (const ph of PHOTOS_PRESSE_FONDATEUR) expect(h).toContain(`${ph.src}#image`);
    expect(h).not.toMatch(/salle\s+de\s+presse/i);
  });
});

describe("REFONTE-584 : dossier de presse en tête", () => {
  const dossier = {
    id: "d1",
    title: "Dossier de presse fictif 2027",
    date: "2027-01-02",
    pageCount: 12,
    fileSize: 2_516_582,
    fileUrl: "/api/presse/media/d1",
    coverUrl: "/api/presse/media/d1/couverture",
  };
  const plat = (html: string) => texteDe(html).replace(/\s+/g, " ");

  it("aucun dossier publié : ni bloc, ni titre", async () => {
    m.dossier = null;
    const html = await salle();
    expect(html).not.toContain('id="dossier"');
    expect(plat(html)).not.toMatch(/dossier de presse|Télécharger le dossier/i);
  });

  it("dossier publié : juste après l’ouverture, avec couverture, titre, date, pages, poids et bouton", async () => {
    m.dossier = dossier;
    const html = await salle();
    m.dossier = null;
    const t = plat(html);
    expect(html.indexOf('id="dossier"')).toBeGreaterThan(html.indexOf('id="hero-heading"'));
    expect(html.indexOf('id="dossier"')).toBeLessThan(html.indexOf('id="faits"'));
    expect(html).toContain(`src="${dossier.coverUrl}"`);
    expect(t).toContain(dossier.title);
    expect(t).toContain("2 janvier 2027");
    expect(t).toContain("12 pages");
    expect(t).toContain("2,4 Mo");
    expect(html).toMatch(/class="p27-btn" href="\/api\/presse\/media\/d1" download/);
    expect(t).toContain("Télécharger le dossier");
  });

  it("sans couverture, pages ni poids connus : rien n’est écrit à leur place", async () => {
    m.dossier = { ...dossier, coverUrl: null, pageCount: null, fileSize: null };
    const html = await salle();
    m.dossier = null;
    const bloc = html.slice(html.indexOf('id="dossier"'), html.indexOf('id="faits"'));
    expect(bloc).toContain("Télécharger le dossier");
    expect(bloc).not.toContain("<img");
    expect(plat(bloc)).not.toMatch(/\bpages?\b|\b(?:Mo|Ko)\b|null|undefined/);
  });
});

describe("REFONTE-584 : vignette d’ouverture", () => {
  const vignette = (html: string) => /<a class="pv pv-com"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";

  it("montre le titre du communiqué le plus récent, quel que soit l’ordre reçu", async () => {
    m.plus = [
      {
        slug: "ancien",
        publishedAt: "2026-01-01",
        tag: "study",
        title: "Titre ancien",
        dek: "",
        pdfUrl: null,
      },
      {
        slug: "recent",
        publishedAt: "2027-01-01",
        tag: "study",
        title: "Titre le plus récent",
        dek: "",
        pdfUrl: null,
      },
    ];
    const v = texteDe(vignette(await salle()));
    m.plus = [];
    expect(v).toContain("Titre le plus récent");
    expect(v).not.toMatch(/Lancement|Titre ancien/);
  });

  it("aucun communiqué : pas de vignette", async () => {
    m.vide = true;
    const html = await salle();
    m.vide = false;
    expect(vignette(html)).toBe("");
    expect(html).not.toContain('class="pv pv-com"');
    expect(texteDe(html).replace(/\s+/g, " ")).toContain("Les communiqués");
  });
});
