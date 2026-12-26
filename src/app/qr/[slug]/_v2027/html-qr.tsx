/**
 * Document HTML complet de la page « QR code inactif » v2027 (la route est un gestionnaire, sans layout).
 * `noindex, nofollow`, polices du système (aucun chargement de police pour une page de secours).
 *
 * Construit en CHAÎNE, sans `react-dom/server` : Next.js refuse cet import dans le graphe d'un gestionnaire de route
 * (erreur de compilation, donc de build, même interrupteur éteint). Même balisage que `PageQrInactif`.
 *
 * Sans layout, ni `globals.css` ni sa remise à zéro ne sont là : `landing-qr.css` pose `box-sizing` et les couleurs de la
 * charte. Sans elle, `width: 100%` + marges intérieures débordaient de l'écran, et le bouton n'avait aucun fond.
 */
import {
  FEUILLE_SOCLE_2027,
  feuillePage2027,
} from "@/components/pages-2027/socle/FeuillePages2027";
import { SITE_URL } from "@/lib/seo";

import {
  AUTRES,
  BOUTONS,
  CLE_PAGE,
  EMAIL,
  H1,
  KICK,
  LOGO,
  PHRASE,
  PIED,
  TITRE,
  TITRE_AUTRES,
} from "./contenu-2027";

const echappe = (t: string): string =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const liens = (l: ReadonlyArray<{ libelle: string; href: string }>): string =>
  l.map((x) => `<li><a href="${echappe(x.href)}">${echappe(x.libelle)}</a></li>`).join("");

/** Adresse de la page elle-même (route racine, sans `/fr`) : canonical et JSON-LD. */
const adresse = (slug: string): string => `${SITE_URL}/qr/${encodeURIComponent(slug)}`;

/** `<` échappé : le JSON ne peut pas fermer la balise `<script>`. */
function jsonLd(slug: string): string {
  const url = adresse(slug);
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: TITRE,
        description: PHRASE,
        inLanguage: "fr-FR",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  }).replace(/</g, "\\u003c");
}

export function htmlQrInactif(slug: string): string {
  const titre =
    typeof H1 === "string"
      ? echappe(H1)
      : `${echappe(H1.avant ?? "")}<em class="p27-acc">${echappe(H1.accent ?? "")}</em>${echappe(H1.apres ?? "")}`;
  const autres = typeof TITRE_AUTRES === "string" ? echappe(TITRE_AUTRES) : "";
  return (
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"/>` +
    `<meta name="robots" content="noindex, nofollow"/><title>${echappe(TITRE)}</title>` +
    `<meta name="description" content="${echappe(PHRASE)}"/>` +
    `<link rel="canonical" href="${echappe(adresse(slug))}"/>` +
    `<link rel="stylesheet" href="${feuillePage2027("landing-qr")}"/>` +
    `<link rel="stylesheet" href="${FEUILLE_SOCLE_2027}"/>` +
    `<link rel="stylesheet" href="${feuillePage2027("landings-portes")}"/>` +
    `<script type="application/ld+json">${jsonLd(slug)}</script></head>` +
    `<body><div class="p27" data-refonte="2027" data-page="${CLE_PAGE}">` +
    `<header class="lp-tete"><div class="p27-in"><a class="lp-logo" href="${echappe(LOGO.href)}">` +
    `<img src="${echappe(LOGO.src)}" alt="${echappe(LOGO.alt)}" width="${LOGO.largeur}" height="${LOGO.hauteur}"/>` +
    `</a></div></header><main>` +
    `<section class="lp-hero" aria-labelledby="lp-h1"><div class="p27-in"><p class="lp-kick">${echappe(KICK)}</p>` +
    `<h1 id="lp-h1" class="p27-h p27-h--1 p27-h--large">${titre}</h1><p class="lp-lead">${echappe(PHRASE)}</p>` +
    `<a class="p27-btn lp-cta" href="${echappe(BOUTONS.principal.href)}">${echappe(BOUTONS.principal.libelle)}</a>` +
    `<p class="lp-aide"><a href="${echappe(BOUTONS.secondaire.href)}">${echappe(BOUTONS.secondaire.libelle)}</a></p>` +
    `</div></section><section id="autres" aria-labelledby="lp-t-autres" class="p27-sec p27-sec--sable">` +
    `<div class="p27-in"><h2 id="lp-t-autres" class="p27-h p27-h--2">${autres}</h2>` +
    `<ul class="lp-liens">${liens(AUTRES)}</ul></div></section></main>` +
    `<footer class="lp-pied"><div class="p27-in"><ul class="lp-liens">${liens(PIED)}` +
    `<li><a href="mailto:${echappe(EMAIL)}">${echappe(EMAIL)}</a></li></ul></div></footer></div></body></html>`
  );
}
