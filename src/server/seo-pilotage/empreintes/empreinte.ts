/**
 * Dates de modification RÉELLES (V2-6 a) : empreinte du TEXTE PRINCIPAL d'une page. PUR.
 *
 * `empreinteTexte(html)` = sha256 du texte de `<main>` (repli `<article>`, puis `<body>`), après retrait de
 * ce qui change sans que le contenu change : scripts, styles, `<noscript>`, `<template>`, commentaires,
 * éléments marqués `data-seo-volatil` (blocs tournants : « à lire aussi », derniers articles, voisins
 * précédent/suivant), attributs (nonces, identifiants de build), « il y a 3 minutes », jetons hexadécimaux.
 * Espaces normalisés, minuscules. Un pied de page (hors `<main>`) ne change jamais l'empreinte.
 */
import { createHash } from "node:crypto";
import { decoderEntites } from "../coherence-plan/analyser";

export const ATTRIBUT_VOLATIL = "data-seo-volatil";

const BLOCS_A_RETIRER = ["script", "style", "noscript", "template", "svg"] as const;
const VIDES = new Set(["img", "br", "hr", "input", "meta", "link", "source", "area", "col", "wbr"]);

/** Contenu (balises comprises) de la première balise `nom` jusqu'à sa fermeture équilibrée. */
function extraireBalise(html: string, nom: string): string | null {
  const ouvrante = new RegExp(`<${nom}(?=[\\s>/])[^>]*>`, "i").exec(html);
  if (!ouvrante) return null;
  const debut = ouvrante.index + ouvrante[0].length;
  const fin = html.toLowerCase().lastIndexOf(`</${nom}>`);
  if (fin < debut) return html.slice(debut);
  return html.slice(debut, fin);
}

/** Retire chaque élément portant `data-seo-volatil`, fermeture équilibrée (même balise imbriquée comprise). */
export function retirerVolatils(html: string): string {
  const re = new RegExp(
    `<([a-z][a-z0-9-]*)\\b[^>]*\\s${ATTRIBUT_VOLATIL}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+))?[^>]*>`,
    "i",
  );
  let sortie = html;
  for (let garde = 0; garde < 500; garde += 1) {
    const m = re.exec(sortie);
    if (!m) return sortie;
    const nom = (m[1] ?? "").toLowerCase();
    const debut = m.index;
    let fin = debut + m[0].length;
    if (!VIDES.has(nom) && !m[0].endsWith("/>")) {
      const suite = new RegExp(`<(/?)${nom}\\b[^>]*>`, "gi");
      suite.lastIndex = fin;
      let profondeur = 1;
      let t: RegExpExecArray | null;
      fin = sortie.length;
      while ((t = suite.exec(sortie))) {
        if (t[0].endsWith("/>")) continue;
        profondeur += t[1] ? -1 : 1;
        if (profondeur === 0) {
          fin = t.index + t[0].length;
          break;
        }
      }
    }
    sortie = sortie.slice(0, debut) + " " + sortie.slice(fin);
  }
  return sortie;
}

/** Texte lisible d'un fragment HTML, tel que l'empreinte le compare. */
export function texteStable(html: string): string {
  let h = html.replace(/<!--[\s\S]*?-->/g, " ");
  for (const b of BLOCS_A_RETIRER)
    h = h.replace(new RegExp(`<${b}\\b[\\s\\S]*?</${b}>`, "gi"), " ");
  h = retirerVolatils(h);
  h = h.replace(/<[^>]*>/g, " ");
  h = decoderEntites(h);
  return h
    .toLowerCase()
    .replace(/\bil y a\s+\d+\s*\+?\s*(?:seconde|minute|heure|jour|semaine|mois|an|année)s?\b/g, " ")
    .replace(/\b\d+\s*(?:second|minute|hour|day|week|month|year)s?\s+ago\b/g, " ")
    .replace(/\b[a-f0-9]{16,}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** sha256 (hex) du texte principal : `<main>`, sinon `<article>`, sinon `<body>`, sinon toute la page. */
export function empreinteTexte(html: string): string {
  const zone =
    extraireBalise(html, "main") ??
    extraireBalise(html, "article") ??
    extraireBalise(html, "body") ??
    html;
  return createHash("sha256").update(texteStable(zone)).digest("hex");
}
