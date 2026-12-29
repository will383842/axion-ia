/**
 * B08 (réponse directe) et B11 (complétude). B11 reprend les règles de
 * `data-quality-gate.ts` côté porte seulement : point clé et sources externes,
 * rendus bloquants. Volontairement SANS la règle FAQ (W07, avertissement) et SANS
 * `expertQuote` (une IA qui doit la produire invente un expert : faux témoignage).
 * La réponse directe de data-quality-gate est portée par B08.
 */

import { TYPES_PLANCHER_MOTS } from "../../quality/barrieres-publication";
import { compterMots, estExterne, liens, nettoyer, texteDe, titres } from "../html";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";
import type { ReglagesPorte } from "../reglages";
import { MARQUE_DOCTRINE_TITRE, controlerHabillageDetail } from "./habillage";

const OK: ResultatBrut = { statut: "ok", raison: null, preuves: [] };

export function evaluerB08(c: ContenuPorte, r: ReglagesPorte): ResultatBrut {
  const n = c.directAnswer ? compterMots(c.directAnswer) : 0;
  if (n >= r.motsMinReponseDirecte && n <= r.motsMaxReponseDirecte) return OK;
  return {
    statut: "echec",
    raison:
      n === 0
        ? "Aucune réponse directe en tête."
        : `La réponse directe fait ${n} mots : il en faut de ${r.motsMinReponseDirecte} à ${r.motsMaxReponseDirecte}.`,
    preuves: [`${n} mots`],
  };
}

/**
 * Cause d'une retenue B11 : « fond » = élément manquant (sources, doctrine), « forme » = présentation.
 * `legere` (C46, ordre du 21/12 « seul le fond bloque ») : cause notée, jamais bloquante (longueurs de
 * titre et de méta, nombre de H2, point clé…). Une cause de fond n'est jamais légère.
 */
export interface CauseB11 {
  readonly raison: string;
  readonly nature: "forme" | "fond";
  readonly legere: boolean;
}

/** Préfixe des preuves B11 pour une cause légère (notée, non bloquante). */
export const PREFIXE_CAUSE_LEGERE = "À améliorer (non bloquant) : ";

/**
 * Causes de B11, une par raison, classées. FOND : sources externes insuffisantes et titre qui enfreint
 * la doctrine (jamais dérogeables). FORME : longueur, nombre de H2, point clé, titres, méta-description,
 * réponse directe, Markdown. `evaluerB11` en est la seule lecture : même texte, même ordre qu'avant ;
 * elle n'échoue que s'il reste au moins une cause non légère (C46).
 */
export function causesB11(c: ContenuPorte, x: ContextePorte, r: ReglagesPorte): CauseB11[] {
  const html = nettoyer(c.corpsHtml);
  const mots = compterMots(texteDe(html));
  const causes: CauseB11[] = [];
  const forme = (raison: string, legere: boolean) =>
    causes.push({ raison, nature: "forme", legere });

  const articleLong = TYPES_PLANCHER_MOTS.has(c.contentType);
  const plancher = articleLong ? r.motsMinArticleLong : r.motsMinPageMince;
  if (mots < plancher) {
    forme(
      articleLong
        ? `Article trop court : ${mots} mots, ${plancher} au moins.`
        : `Page trop mince : ${mots} mots, ${plancher} au moins.`,
      false,
    );
  }

  // Le H2 « Sources » est posé d'office en fin d'article (appendSourcesSection) : hors limite.
  // Seul le DERNIER H2 peut en bénéficier : un « Sources » placé ailleurs (ou répété) compte.
  const tousH2 = titres(html).filter((t) => t.niveau === 2);
  const dernier = tousH2[tousH2.length - 1];
  const h2 =
    dernier && dernier.texte.trim().toLowerCase() === "sources" ? tousH2.length - 1 : tousH2.length;
  if (h2 < r.h2Min || h2 > r.h2Max) {
    forme(`Il faut de ${r.h2Min} à ${r.h2Max} titres H2 (il y en a ${h2}).`, true);
  }

  const externes = new Set(
    liens(html)
      .map((l) => l.href)
      .filter((h) => estExterne(h, x.hotesInternes)),
  ).size;
  if (externes < r.citationsMin) {
    const raison = `Sources externes insuffisantes : ${externes} sur ${r.citationsMin}.`;
    // Le dossier de la chaîne n'avait pas de quoi faire mieux : noté, jamais bloquant.
    if (c.sourcesDossier !== undefined && c.sourcesDossier < r.citationsMin) forme(raison, true);
    else causes.push({ raison, nature: "fond", legere: false });
  }

  if (c.contentType !== "blog_from_rss") {
    const kt = c.keyTakeaway ? compterMots(c.keyTakeaway) : 0;
    if (kt < r.motsMinPointCle)
      forme(`Point clé absent ou de moins de ${r.motsMinPointCle} mots.`, true);
  }

  // Liste de contrôle avant publication (audit § 6) : titre, méta, réponse directe, Markdown.
  for (const { raison, legere } of controlerHabillageDetail(c)) {
    const fond = /doctrine/i.test(raison) || raison.includes(MARQUE_DOCTRINE_TITRE);
    causes.push({ raison, nature: fond ? "fond" : "forme", legere: !fond && legere });
  }
  return causes;
}

export function evaluerB11(c: ContenuPorte, x: ContextePorte, r: ReglagesPorte): ResultatBrut {
  const html = nettoyer(c.corpsHtml);
  const mots = compterMots(texteDe(html));
  const tousH2 = titres(html).filter((t) => t.niveau === 2);
  const dernier = tousH2[tousH2.length - 1];
  const h2 =
    dernier && dernier.texte.trim().toLowerCase() === "sources" ? tousH2.length - 1 : tousH2.length;
  const externes = new Set(
    liens(html)
      .map((l) => l.href)
      .filter((h) => estExterne(h, x.hotesInternes)),
  ).size;
  const preuves = [`${mots} mots`, `${h2} H2`, `${externes} source(s) externe(s)`];
  const causes = causesB11(c, x, r);
  // C46 : seules les causes non légères bloquent ; les légères sont notées dans les preuves.
  if (causes.every((k) => k.legere)) {
    return {
      ...OK,
      preuves: [...preuves, ...causes.map((k) => `${PREFIXE_CAUSE_LEGERE}${k.raison}`)],
    };
  }
  return { statut: "echec", raison: causes.map((k) => k.raison).join(" "), preuves };
}
