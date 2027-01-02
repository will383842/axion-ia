/**
 * Catalogue 2027 en ligne (/fr/catalogue), ordre du catalogue v3. Rendu serveur du corps, textes, liens, données
 * structurées, images et feuille.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { getFormationsV2, getSeminairesV2 } from "@/content/formations/catalog-v2";
import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  GARANTIE_PHRASE,
  SEUIL_DEVIS_DEDUCTION_EUR,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { CREDIT_AFFICHES } from "@/content/affiches-credit";
import { DESSINS_CATALOGUE, srcJpegDessin, srcSvgDessin } from "@/content/catalogue-dessins";
import { formatAmount } from "@/content/pricing";
import { HUB } from "../../../formations/_v2027/contenu-2027";
import { resoudre } from "../../../_v2027/contenu-2027";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import * as contenu from "../contenu-2027";
import { CorpsCatalogue2027 } from "../Corps";
import { metaCatalogue2027 } from "../meta-2027";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/lib/refonte/apercu", () => ({ lireApercu: async () => false }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/Cta", () => ({ Cta: () => null }));

const RACINE = resolve(__dirname, "../../../../../..");
const DOSSIER = resolve(__dirname, "..");
const html = renderToStaticMarkup(<CorpsCatalogue2027 />);

const decoder = (t: string) =>
  t
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
const corps = html.replace(/<style[\s\S]*?<\/style>/g, " ");
const blocsJson = [...corps.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map(
  (m) => m[1] ?? "",
);
const sansScripts = corps.replace(/<script[\s\S]*?<\/script>/g, " ");
const visible = decoder(sansScripts.replace(/<[^>]+>/g, " "));
const simple = (t: string) =>
  decoder(t.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

type Noeud = Record<string, unknown>;
const noeuds: Noeud[] = blocsJson.flatMap((b) => {
  const j = JSON.parse(b) as Noeud;
  return (j["@graph"] as Noeud[] | undefined) ?? [j];
});
const deType = (t: string) => noeuds.filter((n) => n["@type"] === t);
const hrefs = [...sansScripts.matchAll(/href="([^"]+)"/g)].map((m) => m[1] ?? "");

describe("titres et métadonnées", () => {
  const titres = [...sansScripts.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({
    niveau: Number(m[1]),
    texte: simple(m[2] ?? ""),
  }));

  it("un seul H1, texte exact", () => {
    const h1 = titres.filter((t) => t.niveau === 1);
    expect(h1).toHaveLength(1);
    expect(h1[0]?.texte).toBe("Catalogue IA 2027 : ce que nous faisons pour vous");
  });

  it("aucun niveau sauté, H2 de 8 mots au plus avec un seul accent", () => {
    let precedent = 0;
    for (const t of titres) {
      expect(t.niveau - precedent, t.texte).toBeLessThanOrEqual(1);
      precedent = t.niveau;
    }
    for (const t of titres.filter((x) => x.niveau === 2)) {
      const mots = t.texte.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m));
      expect(mots.length, t.texte).toBeLessThanOrEqual(8);
    }
    for (const m of sansScripts.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)) {
      expect((m[1] ?? "").match(/<em/g), m[1]).toHaveLength(1);
    }
  });

  it("canonique /fr/catalogue, title et description courts et propres à la page", async () => {
    const meta = await metaCatalogue2027();
    const titre = JSON.stringify(meta.title);
    expect(meta.alternates?.canonical).toMatch(/^(?:https:\/\/axion-ia\.com)?\/fr\/catalogue$/);
    expect(contenu.META.titre.length).toBeLessThanOrEqual(60);
    expect(contenu.META.description.length).toBeLessThanOrEqual(155);
    expect(contenu.META.titre).not.toBe(HUB.titreMeta);
    expect(contenu.META.description).not.toBe(HUB.description);
    expect(titre).toContain(contenu.META.titre);
  });
});

describe("textes et montants", () => {
  it("la règle de remboursement est écrite une seule fois, avec sa condition et l'article 47", () => {
    expect(visible.match(/gains identifiés par an/g)).toHaveLength(1);
    expect(visible).toContain(CONDITION_GARANTIE);
    // Le code fait foi : la phrase officielle, mot pour mot.
    expect(visible).toContain(GARANTIE_PHRASE);
    expect(hrefs).toContain("/fr/conditions-generales#article-47");
    const i = visible.indexOf("gains identifiés par an");
    expect(visible.slice(i - 200, i)).toContain(resoudre("{{SEUIL}}"));
  });

  it("aucun jeton restant ; montants : le prix de La Journée IA, le seuil et ceux de la déduction", () => {
    expect(html).not.toContain("{{");
    const montants = new Set(
      [...visible.matchAll(/\d[\d\s]*€/g)].map((m) => m[0].replace(/\s/g, " ").trim()),
    );
    const seuilDevis = formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true });
    const attendus = [resoudre("{{PRIX}}"), resoudre("{{SEUIL}}"), seuilDevis].map((x) =>
      (/\d[\d\s]*€/.exec(x)?.[0] ?? "").replace(/\s/g, " "),
    );
    expect([...montants].sort()).toEqual(attendus.sort());
    const source = readFileSync(resolve(DOSSIER, "contenu-2027.ts"), "utf8");
    expect(source).not.toMatch(/\d\s?€/);
  });

  it("les avantages de La Journée IA : la déduction officielle et le plan chiffré sur 90 jours", () => {
    expect(visible).toContain(remplacerJetons(DEDUCTION_JOURNEE_IA));
    expect(visible).toContain("Chiffré en euros, sur 90 jours.");
    expect(contenu.JOURNEE.liste).toHaveLength(6);
  });

  it("aucun mot interdit, dans la page comme dans les données structurées", () => {
    // La mention de droits écrite dans les fichiers (et comme pour les affiches) porte un tiret long.
    const tout = `${visible} ${blocsJson.join(" ")}`.replaceAll(CREDIT_AFFICHES.droits, "");
    for (const motif of [
      /qualiopi/i,
      /\bcpf\b/i,
      /\bopco\b/i,
      /certifiant/i,
      /dipl[ôo]me/i,
      /finan[çc]able/i,
      /chez vous/i,
      /aucun gain garanti/i,
      /\bp\.\s?\d/,
      /—/,
      /\b0[1-9](?:[\s.]?\d{2}){4}\b|\+33/,
    ]) {
      expect(tout, String(motif)).not.toMatch(motif);
    }
    expect(visible).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("la mention des situations types et les deux rappels sont présents", () => {
    const t = visible.replace(/\s/g, " ");
    expect(t).toContain("Situations types, pas des paroles de clients.");
    expect(t).toContain("Des dettes que vous ne pouvez plus payer");
    expect(t).toContain("comité social et économique");
  });
});

describe("liens", () => {
  it("le sommaire suit l'ordre du catalogue v3 : les offres, La Journée IA en premier, puis les situations", () => {
    const ancres = [...contenu.ENTREES_OFFRES, ...contenu.ENTREES_SITUATIONS].map((e) => e.ancre);
    expect(ancres).toEqual([
      "journee-ia",
      "formations",
      "automatisations",
      "audit",
      "mise-en-place",
      "dirigeant",
      "argent",
      "travail",
      "travailler-plus",
    ]);
    const blocs = ["sommaire", "pour-qui", ...ancres, "comment", "questions", "appel-final"];
    const positions = blocs.map((a) => sansScripts.search(new RegExp(`<section[^>]*\\sid="${a}"`)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((x, y) => x - y)).toEqual(positions);
  });

  it("chaque ancre interne a sa cible, chaque offre mène à sa page du site", () => {
    for (const h of hrefs.filter((x) => x.startsWith("#"))) {
      expect(sansScripts, h).toContain(`id="${h.slice(1)}"`);
    }
    for (const h of [
      "/fr/journee-ia",
      "/fr/audit",
      "/fr/implementation",
      "/fr/implementation/par-fonction",
      "/fr/formations",
      "/fr/un-a-un",
      "/fr/appel",
    ]) {
      expect(hrefs, h).toContain(h);
    }
  });

  it("le dépliant des formations est fermé et mène à chaque fiche du code", () => {
    const depliant =
      /<details class="cat-deplier">([\s\S]*?)<\/details>/.exec(sansScripts)?.[1] ?? "";
    const toutes = [...getFormationsV2(), ...getSeminairesV2()];
    expect(depliant).toContain("Voir la liste des formations");
    expect(depliant).not.toMatch(/Voir les \d+ formations/);
    const fiches = [...depliant.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(fiches.sort()).toEqual(toutes.map((f) => `/fr/formations/${f.slugFr}`).sort());
  });

  it("tous les liens internes mènent à une page", () => {
    for (const h of new Set(hrefs.filter((x) => x.startsWith("/fr")))) {
      expect(lienResolu(h.split("#")[0]!.replace(/^\/fr/, "") || "/"), h).toBe(true);
    }
  });
});

describe("données structurées", () => {
  it("les six questions visibles sont celles du FAQPage, réponses identiques", () => {
    const faq = deType("FAQPage");
    expect(faq).toHaveLength(1);
    const questions = faq[0]!["mainEntity"] as Array<{
      name: string;
      acceptedAnswer: { text: string };
    }>;
    expect(questions.map((q) => q.name)).toEqual(contenu.QUESTIONS.liste.map((x) => x.q));
    expect(questions).toHaveLength(6);
    for (const q of questions) {
      expect(visible).toContain(q.name);
      expect(visible).toContain(q.acceptedAnswer.text);
    }
  });

  it("types attendus, @id distincts, aucun Offer ni price", () => {
    expect(deType("CollectionPage")).toHaveLength(1);
    expect(deType("BreadcrumbList")).toHaveLength(1);
    expect(deType("ItemList").map((n) => n["numberOfItems"])).toEqual([6]);
    const ids = noeuds.map((n) => n["@id"]).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    const brut = blocsJson.join(" ");
    expect(brut).not.toMatch(/"@type":"(?:Offer|Course|Service)"|"price"/);
  });
});

describe("images, feuille et JavaScript", () => {
  const images = [...sansScripts.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);

  it("dimensions, alt, fichier sur disque, une seule image prioritaire", () => {
    expect(images.length).toBeGreaterThan(10);
    for (const img of images) {
      expect(img).toMatch(/\swidth="\d+"/);
      expect(img).toMatch(/\sheight="\d+"/);
      expect(img).toMatch(/\salt="/);
      const src = /\ssrc="([^"?]+)/.exec(img)?.[1] ?? "";
      expect(existsSync(resolve(RACINE, `public${src}`)), src).toBe(true);
    }
    expect(html).not.toMatch(/\.pdf|Télécharger/i);
    const prioritaires = images.filter((i) => !i.includes('loading="lazy"'));
    // Le bandeau de fin porte son image dans `<picture>` : elle est différée, comme les autres.
    expect(prioritaires).toHaveLength(1);
    expect(prioritaires[0]).toContain(srcJpegDessin(DESSINS_CATALOGUE.couverture));
  });

  it("`display: contents` ne vise que les `<picture>` des dessins, pas celui du bandeau de fin", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/catalogue.css"), "utf8");
    const vises = [...css.matchAll(/([^{}]*)\{[^{}]*display:\s*contents/g)].map((m) =>
      (m[1] ?? "").replace(/\/\*[\s\S]*?\*\//g, "").trim(),
    );
    expect(vises).toContain('.p27[data-page="catalogue"] picture.cat-img');
    expect(vises.filter((s) => /\bpicture(?!\.cat-img)/.test(s))).toEqual([]);
    const pictures = [...sansScripts.matchAll(/<picture\b[^>]*>[\s\S]*?<\/picture>/g)].map(
      (m) => m[0],
    );
    const bandeau = pictures.filter((p) => p.includes("p27-nuit-fen"));
    expect(bandeau).toHaveLength(1);
    expect(bandeau[0]).not.toContain("cat-img");
    for (const p of pictures.filter((p) => p.includes("/refonte/pages/catalogue/"))) {
      expect(p).toContain('<picture class="cat-img">');
    }
  });

  it("aucun « use client » dans _v2027 ; feuille ≤ 20 Ko, sans couleur en dur, cantonnée à la page", () => {
    for (const f of readdirSync(DOSSIER).filter((n) => /\.tsx?$/.test(n))) {
      expect(readFileSync(resolve(DOSSIER, f), "utf8"), f).not.toMatch(/^\s*["']use client["']/m);
    }
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/catalogue.css"), "utf8");
    expect(Buffer.byteLength(css)).toBeLessThanOrEqual(20_480);
    const regles = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(regles).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|--color-primary/);
    const selecteurs = [...regles.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)].flatMap((m) =>
      (m[1] ?? "").split(",").map((s) => s.trim()),
    );
    for (const s of selecteurs) {
      expect(s.startsWith('.p27[data-page="catalogue"]'), s).toBe(true);
    }
  });
});

describe("dessins : Google Images, plan des images et données structurées", () => {
  // L'image de page (`ImageDeLaPage`, fichier de la galerie) n'est pas un dessin : elle a ses propres essais.
  const images = deType("ImageObject").filter((i) => !String(i.contentUrl).includes("/images/"));
  const dessins = Object.values(DESSINS_CATALOGUE);

  it("un ImageObject par dessin porteur d'information, complet et égal à la page", () => {
    expect(images).toHaveLength(dessins.length);
    const texte = visible.replace(/\s+/g, " ");
    for (const d of dessins) {
      const n = images.find((i) => String(i.contentUrl).endsWith(srcJpegDessin(d)))!;
      expect(n, d.fichier).toBeTruthy();
      expect(n.description).toBe(d.alt);
      for (const champ of [
        "name",
        "caption",
        "width",
        "height",
        "creditText",
        "creator",
        "author",
      ]) {
        expect(n[champ], `${d.fichier} ${champ}`).toBeTruthy();
      }
      // Dessin fait avec une IA : ni licence, ni titulaire, ni « © ».
      for (const cle of ["license", "acquireLicensePage", "copyrightHolder", "copyrightNotice"]) {
        expect(n, d.fichier).not.toHaveProperty(cle);
      }
      // La légende est un texte que la page montre.
      expect(texte, d.fichier).toContain(String(n.caption).replace(/\s+/g, " "));
    }
  });

  it("le XMP des JPEG garde le crédit, sans licence, titulaire ni « © »", () => {
    for (const d of dessins) {
      const octets = readFileSync(resolve(RACINE, "public", srcJpegDessin(d).slice(1)));
      const debut = octets.indexOf("<x:xmpmeta");
      const fin = octets.indexOf("</x:xmpmeta>");
      expect(debut, d.fichier).toBeGreaterThan(0);
      const xmp = octets.subarray(debut, fin).toString("utf8");
      expect(xmp, d.fichier).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
      expect(xmp, d.fichier).not.toMatch(
        /©|creativecommons|CC BY|dc:rights|WebStatement|UsageTerms|Licensor|CopyrightOwner/i,
      );
    }
  });

  it("les anciennes adresses courtes des dessins, déjà publiées, existent toujours", () => {
    const anciens = [
      "audit",
      "automatisations",
      "couverture",
      "dirigeant",
      "formations",
      "journee",
      "marges",
      "mise-en-place",
      "organisation",
      "plan",
      "productivite",
      "recrutement",
      "reste",
      "secteurs",
      "tresorerie",
      "ventes",
    ];
    for (const nom of anciens) {
      const chemin = `public/refonte/pages/catalogue/${nom}.svg`;
      expect(existsSync(resolve(RACINE, chemin)), chemin).toBe(true);
    }
  });

  it("le navigateur prend le SVG, `<img src>` porte le JPEG ; le décor reste un SVG seul", () => {
    for (const d of dessins) {
      expect(sansScripts).toContain(`<source type="image/svg+xml" srcSet="${srcSvgDessin(d)}"/>`);
      expect(sansScripts).toContain(`src="${srcJpegDessin(d)}"`);
      expect(d.fichier).toMatch(/^[a-z0-9-]+-axion-ia$/);
      for (const src of [srcSvgDessin(d), srcJpegDessin(d)]) {
        expect(existsSync(resolve(RACINE, "public", src.slice(1))), src).toBe(true);
      }
    }
    expect(images.filter((i) => i.representativeOfPage === true)).toHaveLength(1);
  });
});
