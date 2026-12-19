/**
 * Document HTML complet de la page « QR code inactif » v2027 (la route est un gestionnaire, sans layout).
 * `noindex, nofollow`, polices du système (aucun chargement de police pour une page de secours).
 *
 * Construit en CHAÎNE, sans `react-dom/server` : Next.js refuse cet import dans le graphe d'un gestionnaire de route
 * (erreur de compilation, donc de build, même interrupteur éteint). Même balisage que `PageQrInactif`.
 */
import {
  FEUILLE_SOCLE_2027,
  feuillePage2027,
} from "@/components/pages-2027/socle/FeuillePages2027";

import {
  AUTRES,
  BOUTONS,
  CLE_PAGE,
  EMAIL,
  H1,
  KICK,
  PHRASE,
  PIED,
  TITRE,
  TITRE_AUTRES,
} from "./contenu-2027";

const echappe = (t: string): string =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const liens = (l: ReadonlyArray<{ libelle: string; href: string }>): string =>
  l.map((x) => `<li><a href="${echappe(x.href)}">${echappe(x.libelle)}</a></li>`).join("");

export function htmlQrInactif(): string {
  const titre =
    typeof H1 === "string"
      ? echappe(H1)
      : `${echappe(H1.avant ?? "")}<em class="p27-acc">${echappe(H1.accent ?? "")}</em>${echappe(H1.apres ?? "")}`;
  const autres = typeof TITRE_AUTRES === "string" ? echappe(TITRE_AUTRES) : "";
  return (
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>` +
    `<meta name="viewport" content="width=device-width, initial-scale=1"/>` +
    `<meta name="robots" content="noindex, nofollow"/><title>${echappe(TITRE)}</title>` +
    `<link rel="stylesheet" href="${FEUILLE_SOCLE_2027}"/>` +
    `<link rel="stylesheet" href="${feuillePage2027("landings-portes")}"/></head>` +
    `<body style="margin:0"><div class="p27" data-refonte="2027" data-page="${CLE_PAGE}"><main>` +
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
