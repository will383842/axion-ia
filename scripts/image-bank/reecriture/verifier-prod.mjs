// G9-11, plan §11 : vérification des pages EN LIGNE après application. Lecture
// seule des pages publiques.
//   tsx scripts/image-bank/reecriture/verifier-prod.mjs --dossier verification

import { join } from "node:path";

import { trouverJargon } from "../../../src/server/image-bank/reecriture/jargon.ts";
import {
  estFicheGrenoble,
  forbiddenClaimsFor,
} from "../../../src/server/image-bank/utils/forbidden-claims.ts";
import { FORBIDDEN_PRODUCTION_MENTION } from "../../../src/server/image-bank/utils/production-mention.ts";

import { ORIGINE_SITE, ecrireJson, enParallele, estLance, lireArguments } from "./commun.mjs";
import {
  SITEMAP_IMAGES_FR,
  analyserPage,
  faqVisible,
  noeudImage,
  noeudsJsonLd,
  slugsDuSitemap,
  telecharger,
  texteSeul,
} from "./pages-publiques.mjs";
import { depuisPage, mesurer } from "./unicite.mjs";

const REGLES = [
  ["cabinet", /(?<![\p{L}])cabinets?(?![\p{L}])/iu],
  ["OÜ ou Estonie", /(?<![\p{L}])(?:oü|estonie)(?![\p{L}])/iu],
  ["frais de déplacement", /frais\s+de\s+d[ée]placement/i],
  ["procédé de création", FORBIDDEN_PRODUCTION_MENTION],
];

/** Le contenu principal, sans le menu ni les images voisines (leurs textes ne sont pas les siens). */
export function contenuPrincipal(html) {
  const main = /<main[\s>][\s\S]*<\/main>/.exec(html)?.[0] ?? "";
  const voisines = main.search(/<h2[^>]*>\s*Images similaires/);
  return voisines < 0 ? main : main.slice(0, voisines);
}

export function verifierPage(slug, html) {
  const ecarts = [];
  const main = contenuPrincipal(html);
  if (!main) return ["contenu principal introuvable"];
  const page = analyserPage(slug, html);
  let noeuds = [];
  try {
    noeuds = noeudsJsonLd(html);
  } catch {
    ecarts.push("JSON-LD illisible");
  }
  const grenoble = estFicheGrenoble({ slug, ville: page.villeSlug });
  const duJsonLd = noeuds.filter((n) => ["ImageObject", "FAQPage", "WebPage"].includes(n["@type"]));
  // Le texte lu dans l'image est montré tel quel : il n'est pas jugé ici.
  const sansTexteImage = main.replace(/<details[\s\S]*?<\/details>/g, " ");
  const textes = [
    texteSeul(sansTexteImage),
    JSON.stringify(duJsonLd, (cle, v) =>
      cle === "text" && typeof v === "string" && v === page.texteImage ? "" : v,
    ),
  ];
  for (const texte of textes) {
    const interdit = forbiddenClaimsFor("description", { slug, ville: page.villeSlug }).exec(texte);
    if (interdit) ecarts.push(`interdit de la galerie : ${interdit[0]}`);
    for (const [nom, motif] of REGLES) {
      if (motif.test(texte)) ecarts.push(nom);
    }
    if (!grenoble && /grenobl/i.test(texte)) ecarts.push("Grenoble hors de sa fiche");
  }
  const courts = ["title", "alt", "caption", "aiSummary", "metaTitle", "metaDescription"];
  for (const champ of courts) {
    for (const o of trouverJargon(page.actuel[champ]))
      ecarts.push(`jargon (${champ}) : ${o.terme}`);
  }

  const h1 = (main.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) ecarts.push(`${h1} titres H1`);
  let niveau = 1;
  for (const [, n] of main.matchAll(/<h([1-6])[\s>]/g)) {
    if (Number(n) > niveau + 1) ecarts.push(`saut de titre vers H${n}`);
    niveau = Number(n);
  }
  const longueur = page.actuel.metaDescription.length;
  if (longueur < 140 || longueur > 160) ecarts.push(`méta de ${longueur} caractères`);
  const canonique = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
  if (canonique !== `${ORIGINE_SITE}/fr/galerie/${slug}`) ecarts.push(`canonical : ${canonique}`);

  const image = noeudImage(noeuds);
  for (const cle of ["license", "creditText", "creator", "contentUrl"]) {
    if (!image?.[cle]) ecarts.push(`ImageObject sans ${cle}`);
  }
  if (!noeuds.some((n) => n["@type"] === "BreadcrumbList")) ecarts.push("BreadcrumbList absent");
  const faq = noeuds.find((n) => n["@type"] === "FAQPage");
  const declarees = (faq?.mainEntity ?? []).map((q) => `${q.name}|${q.acceptedAnswer?.text}`);
  const visibles = faqVisible(main).map((q) => `${q.question}|${q.reponse}`);
  const compact = (l) => l.map((v) => v.replace(/\s+/g, " ").trim()).join("\n");
  if (!faq || compact(declarees) !== compact(visibles))
    ecarts.push("FAQPage différente de la FAQ visible");
  return [...new Set(ecarts)];
}

if (estLance(import.meta.url)) {
  const dossier = lireArguments().dossier ?? "verification";
  const index = await (await telecharger("/sitemap-index.xml", { accept: "text/xml" })).text();
  if (!index.includes(SITEMAP_IMAGES_FR))
    throw new Error("Plan du site d'images absent de l'index");
  const slugs = slugsDuSitemap(await (await telecharger(SITEMAP_IMAGES_FR)).text());
  const pages = [];
  const rapport = [];
  await enParallele(slugs, 4, async (slug) => {
    try {
      const html = await (await telecharger(`/fr/galerie/${slug}`)).text();
      pages.push(analyserPage(slug, html));
      const ecarts = verifierPage(slug, html);
      if (ecarts.length) rapport.push({ slug, ecarts });
    } catch (erreur) {
      rapport.push({ slug, ecarts: [String(erreur.message ?? erreur)] });
    }
  });
  rapport.sort((a, b) => a.slug.localeCompare(b.slug));
  const unicite = mesurer(pages.map(depuisPage));
  const date = new Date().toISOString().slice(0, 10);
  ecrireJson(join(dossier, `verification-${date}.json`), {
    date,
    fiches: slugs.length,
    en_ecart: rapport.length,
    ecarts: rapport,
    unicite,
  });
  console.log(
    `${slugs.length} fiches vérifiées : ${rapport.length} avec un écart, ${unicite.en_echec} au-dessus des seuils d'unicité.`,
  );
}
