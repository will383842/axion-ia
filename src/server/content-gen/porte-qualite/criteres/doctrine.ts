/** B01 (doctrine, appelle `interdits-publication.ts`) et B03 (prix hors source unique). */

import { detecterInterditsSurface, raisonInterdit } from "@/lib/contenu/interdits-publication";
import { nettoyer, texteDe } from "../html";
import { findNonSsotPrices } from "../../quality/price-gate";
import type { ContenuPorte, ContextePorte, ResultatBrut } from "../types";

const OK: ResultatBrut = { statut: "ok", raison: null, preuves: [] };

/** Tous les champs du contenu qui peuvent atteindre le public. */
export function surfaceDuContenu(c: ContenuPorte): Record<string, string | undefined> {
  return {
    // Les champs supplémentaires sont préfixés : ils ne peuvent ni écraser un champ propre
    // ni être écrasés par lui (un champ « corps » sale ne doit jamais se perdre).
    ...Object.fromEntries(
      Object.entries(c.champsSupplementaires).map(([k, v]) => [`supp:${k}`, v]),
    ),
    titre: c.titre,
    metaDescription: c.metaDescription ?? undefined,
    directAnswer: c.directAnswer ?? undefined,
    keyTakeaway: c.keyTakeaway ?? undefined,
    corps: c.corpsHtml,
    // Texte visible : un mot coupé par une balise (« Gre<span></span>noble ») ne s'échappe pas.
    corpsTexte: texteDe(
      nettoyer(c.corpsHtml).replace(/<\/?(?:span|b|i|em|strong|a|u|small|mark)\b[^>]*>/gi, ""),
    ),
  };
}

/** B01 : la liste des interdits reste dans `interdits-publication.ts`, la porte l'appelle. */
export function evaluerB01(c: ContenuPorte, x: ContextePorte): ResultatBrut {
  const fautes = detecterInterditsSurface(surfaceDuContenu(c), {
    actualite: c.contentType === "blog_from_rss",
    financementPublicAutorise: x.financementPublicAutorise,
  });
  if (fautes.length === 0) return OK;
  return {
    statut: "echec",
    raison: `Faute de doctrine : ${raisonInterdit(fautes[0]!.code)}`,
    preuves: fautes.map((f) => `${f.champ} : ${f.code} (« ${f.extrait} »)`),
  };
}

/** Une phrase qui parle d'une offre d'Axion-IA (nous, notre, nom d'offre, HT/TTC). */
const PHRASE_OFFRE = /axion|journ[ée]e ia|diagnostic ia|\bnotre\b|\bnos\b|\bnous\b|\bHT\b|\bTTC\b/i;
/** Les mêmes mots sans « HT » ni « TTC » : seuls jugés dans un exemple de calcul étiqueté. */
const PHRASE_OFFRE_HORS_TAXE = /axion|journ[ée]e ia|diagnostic ia|\bnotre\b|\bnos\b|\bnous\b/i;

const BLOC_EXEMPLE = /<!--apport:A-->([\s\S]*?)<!--\/apport-->/g;
const ETIQUETTE_EXEMPLE = /exemple type, non tiré d['’]un client réel/i;
/** Repères internes du début et de la fin d'un exemple étiqueté (absents de tout texte). */
const DEBUT_EXEMPLE = "\uE001";
const FIN_EXEMPLE = "\uE002";

const sansBalisesEnLigne = (h: string): string =>
  h.replace(/<\/?(?:span|b|i|em|strong|a|u|small|mark)\b[^>]*>/gi, "");

/**
 * Entoure de repères les blocs `apport:A` qui portent l'étiquette en texte VISIBLE et aucun autre
 * mot d'offre, nulle part. Un bloc jamais fermé, imbriqué ou fautif n'est pas repéré.
 */
function repererExemples(html: string): string {
  return html.replace(/[\uE001\uE002]/g, "").replace(BLOC_EXEMPLE, (entier, interieur: string) => {
    if (/<!--\s*apport/i.test(interieur)) return entier;
    const visible = texteDe(sansBalisesEnLigne(nettoyer(interieur))).replace(/\s+/g, " ");
    if (!ETIQUETTE_EXEMPLE.test(visible)) return entier;
    if (PHRASE_OFFRE_HORS_TAXE.test(visible) || PHRASE_OFFRE_HORS_TAXE.test(interieur)) {
      return entier;
    }
    return `${DEBUT_EXEMPLE}${entier}${FIN_EXEMPLE}`;
  });
}

/**
 * Chaque phrase avec sa règle : elle n'est « dans l'exemple » que si TOUT son texte y est ; une
 * phrase à cheval sur le bloc reste jugée avec « HT » et « TTC ».
 */
function parleDUneOffre(phrases: ReadonlyArray<string>): string[] {
  let dedans = false;
  const retenues: string[] = [];
  for (const brute of phrases) {
    let entiere = true;
    for (const morceau of brute.split(/([\uE001\uE002])/)) {
      if (morceau === DEBUT_EXEMPLE) dedans = true;
      else if (morceau === FIN_EXEMPLE) dedans = false;
      else if (!dedans && /[^\s.]/.test(morceau)) entiere = false;
    }
    const phrase = brute.replace(/[\uE001\uE002]/g, "");
    if ((entiere ? PHRASE_OFFRE_HORS_TAXE : PHRASE_OFFRE).test(phrase)) retenues.push(phrase);
  }
  return retenues;
}

/**
 * B03 : prix d'une offre d'Axion-IA lus dans `pricing.ts` (via `price-gate`).
 * Le contrôle se fait PHRASE PAR PHRASE : seule une phrase qui parle d'Axion-IA
 * (nous, notre, nom d'offre, HT/TTC) est comparée à la source unique. « Une aide de
 * 5 000 € » ou « l'abonnement ChatGPT coûte 25 € » ne portent pas sur Axion-IA et
 * relèvent de B02 (Q3) : sinon faux positifs massifs (cf. content-gen-worker, contrôle
 * déjà retiré des fautes dures pour cette raison). Chaque phrase est jugée à part :
 * un même montant licite dans une phrase ne couvre pas la phrase suivante.
 * Limite assumée : le prix d'une offre écrit sans aucun de ces mots dans sa phrase
 * n'est pas jugé ici (B02, Q3). Les durées et le programme de la Journée IA arrivent ensuite.
 * Exception bornée : dans un bloc `<!--apport:A-->` étiqueté « Exemple type, non tiré d'un client
 * réel » et sans autre mot d'offre, « HT » ou « TTC » seul ne fait pas une offre maison. Les
 * marqueurs retirés (HTML publié), l'exception ne s'applique plus : la phrase reste jugée.
 */
export function evaluerB03(c: ContenuPorte): ResultatBrut {
  // Chaque champ est lu à part, et chaque fin de bloc (titre, paragraphe, item…)
  // coupe la phrase : un titre « Nos offres » ne contamine pas le paragraphe suivant.
  const phrases = Object.entries(surfaceDuContenu(c))
    .filter(([k, v]) => k !== "corpsTexte" && Boolean(v))
    .flatMap(([, v]) =>
      texteDe(
        nettoyer(repererExemples(v as string)).replace(
          /<\/(?:h[1-6]|p|li|td|th|tr|dd|dt|blockquote|figcaption|div|section)\s*>/gi,
          "$&. ",
        ),
      ).split(/(?<=[.!?])\s+/),
    );
  // Les repères ne traversent pas un champ : chaque bloc repéré est ouvert et fermé dans le sien.
  const ecarts = parleDUneOffre(phrases).flatMap((phrase) => findNonSsotPrices(phrase));
  if (ecarts.length === 0) return OK;
  return {
    statut: "echec",
    raison: "Un prix écrit ne correspond à aucun tarif de la source unique.",
    preuves: ecarts.map((e) => e.amount),
  };
}
