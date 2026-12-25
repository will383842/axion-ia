import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { METAS_FICHES_2027 } from "@/content/contenu-2027/glossaire-ressources";
import {
  getGlossaryTermBySlug,
  glossaryMetaDescription,
  glossaryMetaTitle,
  isGlossaryTermIndexable,
} from "@/content/glossary-extension";

const propre = (t: string): string => t.replace(/'/g, "’");
const phrases = (t: string): string[] =>
  propre(t)
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-ÝÉÈ«“"(])/)
    .filter(Boolean);
const MOTS_OUTILS = new Set(
  "de du des la le les un une et ou que qui à au aux en par pour sur dans avec comme ses son sa leur plus ne pas est d l sans entre".split(
    " ",
  ),
);

function repli(libelle: string): string {
  const lab = libelle.length > 40 ? libelle.replace(/\s*\(.*\)\s*$/, "") : libelle;
  for (const fin of [
    " Le glossaire de l’IA en entreprise d’Axion-IA.com.",
    " Le glossaire IA d’Axion-IA.com.",
    "",
  ]) {
    const r = `${lab} : définition simple, exemple en entreprise et limites à connaître.${fin}`;
    if (r.length >= 120 && r.length <= 155) return r;
  }
  return `${lab} : définition simple, exemple en entreprise et limites à connaître, sans jargon.`;
}

/**
 * Fiches dont la description calculée restait sous 130 caractères, ou perdait la fin de sa phrase (audit du
 * 25/12/2026) : une description écrite depuis SA définition (`glossary-extension`), 130 à 155 caractères.
 */
const DESCRIPTIONS_ECRITES_2027: Readonly<Record<string, string>> = {
  nlp: "Le traitement du langage naturel (TAL, ou NLP en anglais) apprend aux machines à lire, comprendre et produire le langage humain, à l’écrit comme à l’oral.",
  prompt:
    "Un prompt est la consigne écrite que l’on donne à une IA générative : une question, une demande de texte, un contexte, des exemples ou des contraintes.",
  inference:
    "L’inférence est le moment où un modèle d’IA déjà entraîné répond à une demande : chaque question posée à un assistant déclenche une inférence.",
  streaming:
    "Le streaming affiche la réponse d’un modèle de langage mot après mot, au fil de sa production, au lieu de la livrer d’un bloc à la fin.",
  "llama-model":
    "Llama est une famille de modèles de langage publiée par Meta : ses poids se téléchargent, pour la faire fonctionner sur ses propres machines, sous licence.",
  batching:
    "Le traitement par lots (batching) regroupe de nombreuses demandes d’IA pour les traiter ensemble, en différé, plutôt que de les envoyer une à une.",
  "semantic-search":
    "La recherche sémantique retrouve des contenus à partir de leur sens et non des seuls mots tapés, même si la réponse est formulée autrement.",
  "re-ranking":
    "Le reclassement (re-ranking) réordonne les résultats d’une première recherche pour placer en tête les extraits qui répondent le mieux à la question.",
  "base-de-connaissances":
    "Une base de connaissances réunit les documents de référence d’une entreprise (procédures, fiches produits, contrats) pour les équipes ou un assistant IA.",
  agent:
    "Un agent IA s’appuie sur un modèle de langage pour poursuivre un objectif : il planifie des étapes, utilise des outils et vérifie le résultat.",
  "tool-use":
    "L’utilisation d’outils (tool use) permet à un modèle de langage de demander une recherche, un calcul ou la lecture d’un agenda, puis de s’en servir.",
  "function-calling":
    "L’appel de fonctions (function calling) : au lieu d’un texte libre, le modèle de langage produit une demande structurée destinée à un logiciel.",
  api: "Une API (interface de programmation) est une porte d’entrée normalisée : un logiciel envoie une demande à un autre et reçoit la réponse, sans écran.",
  webhook:
    "Un webhook prévient automatiquement un autre logiciel dès qu’un événement se produit : un paiement reçu, un formulaire rempli, sans qu’il le demande.",
  "donnee-personnelle":
    "Une donnée personnelle se rapporte à une personne physique identifiée ou identifiable : un nom, un numéro de client, un e-mail, une photographie.",
  "shadow-ai":
    "L’IA fantôme (shadow AI) : des salariés utilisent des outils d’IA sans que leur entreprise le sache, par exemple avec un compte personnel en ligne.",
  biais:
    "Un biais de l’IA est une déformation systématique des résultats d’un modèle, qui favorise ou défavorise certains groupes, situations ou idées.",
  copilote:
    "Un copilote IA est un assistant intégré à un logiciel du quotidien (traitement de texte, tableur, messagerie), sans quitter son application.",
  ocr: "L’OCR (reconnaissance optique de caractères) lit le texte d’une image ou d’un document scanné, comme une facture, et le rend utilisable par un logiciel.",
  "ia-et-seo":
    "L’IA en référencement naturel (SEO) : son usage pour améliorer les contenus d’un site, et l’effet de ses réponses sur la façon de trouver une entreprise.",
};

/**
 * Méta d'une fiche (maquette 29, `FICHE-SEO.md` N6) : des phrases ENTIÈRES du texte (120 à 155 caractères), jamais de
 * coupe par « … » ; à défaut, la forme de repli. Retourne `undefined` si le terme est introuvable.
 */
export function descriptionFiche2027(term: {
  slug?: string;
  term: string;
  definition: string;
  fonctionnement: string;
}): string {
  const ecrite = term.slug ? DESCRIPTIONS_ECRITES_2027[term.slug] : undefined;
  if (ecrite) return ecrite;
  const pool = [...phrases(term.definition), ...phrases(term.fonctionnement)];
  let r = "";
  for (const p of pool) {
    const cand = `${r} ${p}`.trim();
    if (cand.length > 155) {
      if (r && r.length >= 120) break;
      if (!r) break;
      continue;
    }
    r = cand;
    if (r.length >= 120) break;
  }
  if (r.length >= 120 && r.length <= 155) return r;
  const p = phrases(term.definition)[0] ?? "";
  for (const sep of [" : ", " ; ", " — "]) {
    const k = p.indexOf(sep);
    if (k >= 70) {
      let cand = `${p.slice(0, k).replace(/[ ,;:—]+$/, "")}.`;
      for (const add of [
        " Définition simple et exemple.",
        " Définition simple.",
        " Exemple et limites.",
      ]) {
        if (cand.length >= 120) break;
        if (cand.length + add.length <= 155) cand += add;
      }
      if (cand.length >= 120 && cand.length <= 155) return cand;
    }
  }
  const fen = p.slice(0, 155);
  for (const m of [...fen.matchAll(/, /g)].reverse()) {
    const pre = fen.slice(0, m.index);
    const dernier = (pre.split(/[\s’']+/).pop() ?? "").toLowerCase();
    if (
      pre.length >= 118 &&
      !MOTS_OUTILS.has(dernier) &&
      !/\b(comme|par exemple|notamment)\s+\S+(\s+\S+)?$/.test(pre)
    ) {
      return `${pre.replace(/[ ,;:—]+$/, "")}.`;
    }
  }
  return repli(propre(term.term));
}

/** Title d'une fiche : celui de l'ancienne page ; un sigle seul (« GEO », « AEO ») reçoit la forme longue. */
export function titreMetaFiche2027(terme: string): string {
  const base = glossaryMetaTitle(terme);
  return base.length >= 45
    ? base
    : base.replace(/ : définition · /, " : définition simple, exemple et limites · ");
}

/** Métadonnées d'une fiche : title ci-dessus ; méta écrite à la main (surcouche) sinon méta actuelle. */
export async function metaFiche2027(slug: string): Promise<Metadata> {
  const term = getGlossaryTermBySlug(slug);
  if (!term) return {};
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/glossaire/${slug}`,
    title: titreMetaFiche2027(term.term),
    description:
      METAS_FICHES_2027[slug] ??
      descriptionFiche2027(term) ??
      glossaryMetaDescription(slug, term.definition),
    alternates: { fr: `/glossaire/${slug}`, en: `/glossary/${slug}` },
  });
  if (!isGlossaryTermIndexable(slug)) {
    return {
      ...meta,
      robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    };
  }
  return meta;
}
