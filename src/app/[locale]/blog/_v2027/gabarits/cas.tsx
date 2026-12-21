import { analyserArticleCas, TYPE_CAS } from "@/server/content-gen/quality/controle-cas";
import { completerPrincipal } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { PreparerGabarit2027 } from "./types";

export const FEUILLE_CAS_2027 = "blog-gabarit-cas";

const RE_EN_BREF = /<p\b[^>]*\bdata-en-bref\b[^>]*>[\s\S]*?<\/p>/;
const RE_H2 = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/;
const RE_OL = /<ol\b(?![^>]*\bclass=)[^>]*>([\s\S]*?)<\/ol>/;
const RE_APPRIS = /^ce que l[’']équipe a appris/i;

const texte = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Une frise n'existe que si le HTML porte déjà ses trois temps : Avant, Pendant, Après. */
function frise(h: string): string {
  return h.replace(RE_OL, (m, interieur: string) => {
    const items = [...interieur.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((x) =>
      texte(x[1] ?? ""),
    );
    const ok =
      items.length === 3 &&
      /^avant\b/i.test(items[0] ?? "") &&
      /^pendant\b/i.test(items[1] ?? "") &&
      /^apr[èe]s\b/i.test(items[2] ?? "");
    return ok ? m.replace("<ol", '<ol class="g-frise" aria-label="Avant, pendant, après"') : m;
  });
}

/**
 * Gabarit « Cas » : fiche « Contexte » alimentée par les seules métadonnées connues (la ville
 * d'ancrage, la mention France), frise et « Ce que l'équipe a appris » seulement si le HTML
 * les contient. Aucun avis, aucun témoignage, aucun texte de remplissage.
 */
export const preparerCas2027: PreparerGabarit2027 = ({ html, villeNom, pageUrl }) => {
  const corps0 = abaisserH1(html);
  const ville = (villeNom ?? "").trim();

  const sections = corps0.split(/(?=<h2\b)/).map((s) => {
    const m = s.match(RE_H2);
    if (!m) return s;
    let h = s;
    if (!/\bclass=/.test(m[1] ?? "")) h = h.replace("<h2", '<h2 class="g-sect-t g-sect"');
    if (RE_APPRIS.test(texte(m[2] ?? "")))
      h = h.replace(/<ul(?![^>]*\bclass=)/, '<ul class="g-coches"');
    return h;
  });
  const habille = frise(sections.join(""));

  const lignes = [
    ville ? `<div><dt>Lieu</dt><dd>${echapper(ville)}</dd></div>` : "",
    "<div><dt>Intervention</dt><dd>Partout en France</dd></div>",
  ].join("");
  const note =
    analyserArticleCas(corps0, TYPE_CAS).problemes.length === 0
      ? '<p class="g-note"><strong>À savoir.</strong> Aucun client n’est cité et aucun résultat chiffré n’est donné.</p>'
      : "";
  const fiche =
    '<aside class="g-ctx" aria-labelledby="t-ctx"><span class="g-tampon">Démarche concrète</span>' +
    `<h2 id="t-ctx">Contexte</h2><dl>${lignes}</dl></aside>${note}`;

  const tete = habille.match(RE_EN_BREF)?.[0] ?? "";
  const corps = tete ? habille.replace(tete, () => tete + fiche) : fiche + habille;

  // Lieu : seulement la ville affichée dans la fiche, jamais de lieu par défaut.
  const principal = { "@type": "BlogPosting", "@id": `${pageUrl}#article` };
  const [lie] = ville
    ? completerPrincipal([principal], { contentLocation: { "@type": "Place", name: ville } })
    : [];
  return {
    blocs: [{ type: "html", html: corps }],
    jsonLdEnPlus: lie ? [lie as Record<string, unknown>] : [],
    feuille: FEUILLE_CAS_2027,
  };
};
