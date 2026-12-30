import { STUDY_ATTRIBUTION } from "@/content/observatoire/study";
import { compterMots } from "@/lib/blog/analyse";
import { baserSurObservatoire } from "@/lib/seo/gabarits-articles-jsonld";
import type { Releve } from "@/server/content-gen/blog/charger-releve";
import { preparerAnalyse2027 } from "./analyse";
import type { BlocCorps2027, EntreeGabarit2027, PreparerGabarit2027 } from "./types";

export const FEUILLE_CHIFFRES_2027 = "blog-gabarit-chiffres";

const LIBELLES_CONSTATS: Readonly<Record<string, string>> = {
  competitors_use_ai: "pensent que leurs concurrents utilisent déjà l’IA",
  no_formal_strategy: "n’ont pas de stratégie IA formalisée",
  rgpd_concern: "sont préoccupées par la souveraineté de leurs données",
  investment_intent: "prévoient d’augmenter leur budget IA",
};

const LIBELLES_MATURITE: Readonly<Record<string, string>> = {
  none: "Aucune démarche",
  exploration: "Veille ou exploration",
  poc: "Premiers tests",
  production: "En production",
  scaled: "Déployée à l’échelle",
};
const NIVEAUX = ["none", "exploration", "poc", "production", "scaled"] as const;

const MOTS_MAX = 60;
const MOTS_MIN = 40;
const NBSP = "\u00a0";

const borne = (pct: number) => Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
const pourcent = (pct: number) => `${pct}${NBSP}%`;

/** « 1er octobre 2026 » : UTC, la date du relevé est un jour calendaire. */
function dateLisible(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateIso;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(d)
    .replace(/^1 /, "1er ");
}

const locale = (pageUrl: string) =>
  /^https?:\/\/[^/]+\/([a-z]{2})(?:\/|$)/.exec(pageUrl)?.[1] ?? "fr";

/** Phrase-réponse de 40 à 60 mots, tirée du seul relevé : date, effectif, puis les constats qui tiennent. */
function phraseReponse(r: Releve, lisible: string): string {
  const debut = `Relevé de l’Observatoire Axion-IA.com 2026 arrêté au ${lisible}, sur ${r.total} répondants.`;
  const fin =
    "Ces valeurs décrivent les entreprises françaises ayant répondu à cette date, pas toutes les entreprises : chaque chiffre se lit avec son champ, sa période et son échantillon, détaillés plus bas dans cette page.";
  const constats = r.constats.map((k) => {
    const l = LIBELLES_CONSTATS[k.cle];
    return l ? `${pourcent(k.pct)} ${l}` : null;
  });
  let milieu = "";
  for (const c of constats) {
    if (c === null) continue;
    const essai = `${milieu} ${c}.`;
    if (compterMots(`${debut}${essai} ${fin}`) <= MOTS_MAX) milieu = essai;
  }
  const phrase = `${debut}${milieu} ${fin}`;
  const n = compterMots(phrase);
  return n >= MOTS_MIN && n <= MOTS_MAX ? phrase : `${debut} ${fin}`;
}

function bandeau(r: Releve, lisible: string): string {
  return (
    `<div class="g-band"><span>Données au <strong><time datetime="${r.dateIso}">${lisible}</time></strong></span>` +
    `<a href="/fr/observatoire-ia">Consulter l’Observatoire</a></div>`
  );
}

function essentiel(r: Releve, lisible: string): string {
  const puces = r.constats
    .filter((k) => LIBELLES_CONSTATS[k.cle])
    .map((k) => `<li>${pourcent(k.pct)} ${LIBELLES_CONSTATS[k.cle]}.</li>`)
    .join("");
  return (
    `<section class="g-ess" aria-labelledby="releve-ess"><h2 id="releve-ess">Le relevé en bref</h2>` +
    `<p>${phraseReponse(r, lisible)}</p>${puces ? `<ul>${puces}</ul>` : ""}</section>`
  );
}

function chiffresGeants(r: Releve): string | null {
  const items = r.constats
    .filter((k) => LIBELLES_CONSTATS[k.cle])
    .map(
      (k) =>
        `<li><b>${pourcent(k.pct)}</b><span>${LIBELLES_CONSTATS[k.cle]}</span><small>${STUDY_ATTRIBUTION}</small></li>`,
    )
    .join("");
  if (items === "") return null;
  return (
    `<h2 data-plat class="g-bars-t" id="releve-chiffres">Les chiffres du relevé</h2>` +
    `<ul class="g-big" aria-label="Les chiffres du relevé">${items}</ul>`
  );
}

function barres(r: Releve): string | null {
  const niveaux = r.maturite.filter((m) => (NIVEAUX as ReadonlyArray<string>).includes(m.valeur));
  if (niveaux.length === 0) return null;
  const lignes = niveaux
    .map(
      (m) =>
        `<li><div class="l"><span>${LIBELLES_MATURITE[m.valeur]}</span><span>${pourcent(m.pct)}</span></div>` +
        `<div class="p" aria-hidden="true"><i style="width:${borne(m.pct)}%"></i></div></li>`,
    )
    .join("");
  return (
    `<h2 data-plat class="g-bars-t" id="releve-maturite">Où en sont les entreprises dans l’adoption de l’IA</h2>` +
    `<ul class="g-bars" aria-label="Répartition par niveau d’adoption">${lignes}</ul>` +
    `<p class="g-note">Part des répondants, en pourcentage. Les barres illustrent la valeur, qui est toujours écrite à côté.</p>`
  );
}

function lecture(r: Releve, lisible: string): string {
  return (
    `<section class="g-lire" aria-labelledby="releve-lecture"><h2 id="releve-lecture">Comment lire ces chiffres</h2><dl>` +
    `<div><dt>Champ</dt><dd>Les entreprises françaises ayant répondu à l’Observatoire.</dd></div>` +
    `<div><dt>Période</dt><dd>Relevé arrêté au ${lisible}.</dd></div>` +
    `<div><dt>Échantillon</dt><dd>${r.total} répondants.</dd></div>` +
    `<div><dt>Limites</dt><dd>Ces valeurs décrivent les entreprises françaises ayant répondu à cette date, pas toutes les entreprises.</dd></div></dl></section>`
  );
}

/** Seul un relevé qui porte une vraie `distribution` (adresse de téléchargement) autorise un `Dataset`. */
function datasetDuReleve(r: Releve, pageUrl: string): Record<string, unknown> | null {
  const brut = (r as { distribution?: unknown }).distribution;
  const liste = Array.isArray(brut) ? brut : [];
  const distribution = liste.filter(
    (d): d is { contentUrl: string; encodingFormat?: string } =>
      typeof d === "object" &&
      d !== null &&
      typeof (d as { contentUrl?: unknown }).contentUrl === "string" &&
      (d as { contentUrl: string }).contentUrl !== "",
  );
  if (distribution.length === 0) return null;
  return {
    "@type": "Dataset",
    "@id": `${pageUrl}#releve`,
    name: "Relevé de l’Observatoire Axion-IA.com 2026",
    dateModified: r.dateIso,
    distribution: distribution.map((d) => ({
      "@type": "DataDownload",
      contentUrl: d.contentUrl,
      ...(d.encodingFormat ? { encodingFormat: d.encodingFormat } : {}),
    })),
  };
}

/**
 * Gabarit « Chiffres » : le relevé arrive par l'entrée (`releve`), jamais du texte de l'article.
 * Sans relevé, repli sur Analyse. Aucun chiffre inventé : tout vient du relevé.
 */
export const preparerChiffres2027: PreparerGabarit2027 = (e: EntreeGabarit2027) => {
  const r = e.releve;
  if (!r || !(r.total > 0)) return preparerAnalyse2027(e);
  const base = preparerAnalyse2027(e);
  const lisible = dateLisible(r.dateIso);

  const tete: BlocCorps2027[] = [
    { type: "html", html: essentiel(r, lisible) + bandeau(r, lisible) },
  ];
  const geants = chiffresGeants(r);
  if (geants) tete.push({ type: "html", html: geants });
  const b = barres(r);
  if (b) tete.push({ type: "html", html: b });
  const pointEncart = tete.length; // après le dernier bloc de chiffres
  tete.push({ type: "html", html: lecture(r, lisible) });

  const principal = {
    "@type": "BlogPosting",
    "@id": `${e.pageUrl}#article`,
    citation: STUDY_ATTRIBUTION,
  };
  const [lie] = baserSurObservatoire([principal], e.pageUrl, locale(e.pageUrl));
  const dataset = datasetDuReleve(r, e.pageUrl);

  return {
    blocs: [...tete, ...base.blocs],
    jsonLdEnPlus: [...(lie ? [lie as Record<string, unknown>] : []), ...(dataset ? [dataset] : [])],
    feuille: FEUILLE_CHIFFRES_2027,
    pointEncart,
  };
};
