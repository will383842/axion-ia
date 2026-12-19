/**
 * Tableau SEO « ancien / nouveau » de la famille Formations IA (consigne famille § 4), produit par script :
 *   npx tsx scripts/refonte/tableau-seo-formations.tsx > tableau.md
 * « Ancien » = ce que l'ancienne page lit dans le catalogue (`metaTitleFr`, `metaDescriptionFr`, `h1Fr`, `faqs`) et, pour le
 * hub, les chaînes de son `generateMetadata`. « Nouveau » = le rendu serveur du nouveau corps.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { CorpsFormations2027 } from "@/app/[locale]/formations/_v2027/CorpsHub";
import { CorpsFormationFiche2027 } from "@/app/[locale]/formations/_v2027/CorpsFiche";
import { HUB } from "@/app/[locale]/formations/_v2027/contenu-2027";
import { preparerFiche } from "@/app/[locale]/formations/_v2027/fiche-donnees";

const nettoie = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const tous = (html: string, balise: string) =>
  [...html.matchAll(new RegExp(`<${balise}[^>]*>([\\s\\S]*?)</${balise}>`, "g"))].map((m) =>
    nettoie(m[1] ?? ""),
  );
const types = (html: string) =>
  [...new Set([...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]))].sort().join(", ");
const liens = (html: string) =>
  new Set([...html.matchAll(/<a [^>]*href="(\/fr[^"#?]*)/g)].map((m) => m[1])).size;
const mots = (html: string) =>
  nettoie(html.replace(/<script[\s\S]*?<\/script>/g, " "))
    .split(" ")
    .filter(Boolean).length;
const cel = (s: string | number) => String(s).replace(/\|/g, "\\|");

const lignes: string[] = [];
lignes.push("| Route | Champ | Ancien | Nouveau | Justification |", "|---|---|---|---|---|");
const hub = renderToStaticMarkup(<CorpsFormations2027 />);
const ANCIEN_HUB_TITRE = "Formation IA en entreprise, sur vos outils · Axion-IA.com";
const ANCIEN_HUB_DESC =
  "Vos équipes repartent avec des usages concrets de l’IA, travaillés sur leurs tâches et outils. Formations sur site ou à distance, prix par groupe, sur devis.";
lignes.push(
  `| /fr/formations | title | ${cel(ANCIEN_HUB_TITRE)} | ${cel(HUB.titreMeta)} | maquette FICHE-SEO A |`,
  `| /fr/formations | description | ${cel(ANCIEN_HUB_DESC)} | ${cel(HUB.description)} | chiffres 4 / 9 / 8 calculés du catalogue |`,
  `| /fr/formations | H1 | (voir ancienne page) | ${cel(tous(hub, "h1").join(" / "))} | maquette |`,
  `| /fr/formations | H2 | (voir ancienne page) | ${cel(tous(hub, "h2").join(" · "))} | maquette |`,
  `| /fr/formations | mots / liens sortants | — | ${mots(hub)} / ${liens(hub)} | |`,
  `| /fr/formations | JSON-LD | Service, Course ×4, ImageObject, HowTo, FAQPage… | ${types(hub)} | HowTo, Course ×4 et ImageObject non repris : question à PC 3 (FICHE-SEO C) |`,
  `| /fr/formations | FAQ | 9 | ${(hub.match(/<summary data-faq-q/g) ?? []).length} | « garantie », international, 2 100 communes retirés (registre) |`,
);
for (const f of FORMATIONS_V2) {
  const html = renderToStaticMarkup(<CorpsFormationFiche2027 slug={f.slugFr} />);
  const d = preparerFiche(f.slugFr);
  const r = `/fr/formations/${f.slugFr}`;
  const dif = (a: string, b: string) => (a === b ? "identique" : "modifié");
  lignes.push(
    `| ${r} | title | ${cel(f.metaTitleFr)} | ${cel(d?.metaTitre ?? "")} | ${dif(f.metaTitleFr, d?.metaTitre ?? "")}, durée retirée |`,
    `| ${r} | description | ${cel(f.metaDescriptionFr)} | ${cel(d?.metaDescription ?? "")} | ${dif(f.metaDescriptionFr, d?.metaDescription ?? "")} |`,
    `| ${r} | H1 | ${cel(f.h1Fr)} | ${cel(tous(html, "h1").join(" / "))} | ${dif(f.h1Fr, tous(html, "h1").join(" / "))} |`,
    `| ${r} | H2 | (ancienne page) | ${cel(tous(html, "h2").join(" · "))} | gabarit |`,
    `| ${r} | mots / liens sortants | — | ${mots(html)} / ${liens(html)} | |`,
    `| ${r} | JSON-LD | Course, Service, HowTo, ImageObject, FAQPage | ${types(html)} | HowTo, Service et ImageObject non repris (FICHE-SEO C) |`,
    `| ${r} | FAQ | ${f.faqs.length} | ${(html.match(/<summary data-faq-q/g) ?? []).length} | questions prix / Journée IA / durée écartées (plafond de pages par texte) |`,
  );
}
console.log(lignes.join("\n"));
