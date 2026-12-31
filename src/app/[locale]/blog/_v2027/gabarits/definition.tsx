import { getGlossaryTermBySlug } from "@/content/glossary-extension";
import { compterMots } from "@/lib/blog/analyse";
import { slugify } from "@/lib/slug";
import { termesDefinis, texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { PreparerGabarit2027 } from "./types";

export const FEUILLE_DEFINITION_2027 = "blog-gabarit-definition";

/** Un sommaire sous 4 entrées n'apporte rien : l'article se lit d'un trait. */
const SOMMAIRE_MIN = 4;
const TERMES_MAX = 6;
const RE_PARAGRAPHE = /<p\b[^>]*>[\s\S]*?<\/p>/;
const RE_LISTE = /<((?:ul|ol)\b[^>]*)>([\s\S]*?)<\/(?:ul|ol)>/;
const RE_H2 = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/;

/** Intertitre qui demande le sens d'une notion : sa première réponse est la définition. */
const RE_H2_SENS = /^qu['’]est[- ]ce qu|^que (?:signifie|veut dire|désigne)\b|c['’]est quoi\b/i;
/** Première phrase de définition : « X est un… », « X désigne… ». Le groupe 1 est le sujet. */
const RE_PHRASE_DEFINITION =
  /^([^.!?:]{2,90}?)(?:\s(?:désigne|signifie|consiste à|correspond à)\s|,?\s(?:c['’]est|est)\s(?:une?)(?![\p{L}]))/iu;
/** Sections où une phrase « X est un… » n'est pas la définition de l'article. */
const RE_SECTION_SANS_DEFINITION =
  /\b(?:conclu\p{L}*|faq|foire aux questions|questions? (?:fréquentes?|réponses?)|cas)(?![\p{L}])/iu;
const MOTS_MAX_SUJET = 5;
/** Encadré : environ 60 mots ; au-delà de cette borne, aucune phrase ne tient. */
const MOTS_ENCADRE = 65;
const MOTS_PHRASE_MAX = 80;

const radicaux = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((m) => (m.length > 3 ? m.replace(/[sx]$/, "") : m));

/** La phrase définit-elle le sujet du titre, placé en tête ? */
function definitLeSujet(phrase: string, titre: string): boolean {
  const sujet = RE_PHRASE_DEFINITION.exec(phrase)?.[1];
  if (!sujet) return false;
  const mots = radicaux(sujet.replace(/^(?:(?:une?|les?|la|des)\s+|l['’]\s*)/i, ""));
  const duTitre = new Set(radicaux(titre));
  return mots.length > 0 && mots.length <= MOTS_MAX_SUJET && mots.every((m) => duTitre.has(m));
}

/** Fins de phrase hors de toute balise : positions où couper sans casser le HTML. */
function finsDePhrase(dans: string): number[] {
  const fins: number[] = [];
  let profondeur = 0;
  let position = 0;
  for (const bout of dans.split(/(<[^>]*>)/)) {
    if (bout.startsWith("<")) {
      if (bout.startsWith("</")) profondeur -= 1;
      else if (!/^<(?:br|img|wbr)\b|\/>$/i.test(bout)) profondeur += 1;
    } else if (profondeur === 0) {
      for (const m of bout.matchAll(/[.!?…]+(?:(?:\s|&nbsp;)*[»”)])?(?=\s+[\p{Lu}«])/gu)) {
        // « M. Dupont », « J. Martin » : ce point ne finit pas une phrase.
        if (/(?:^|[\s(])(?:\p{L}|MM|Mme|cf|ex)$/u.test(bout.slice(0, m.index))) continue;
        fins.push(position + (m.index ?? 0) + m[0].length);
      }
    }
    position += bout.length;
  }
  return fins;
}

/**
 * Coupe un paragraphe à une fin de phrase pour l'encadré ; le reste forme le paragraphe suivant.
 * `null` : pas d'encadré (aucune coupe sûre sous la borne).
 */
function couperDefinition(p: string): { tete: string; suite: string } | null {
  const m = /^(<p\b[^>]*>)([\s\S]*)<\/p>$/.exec(p);
  if (!m || compterMots(m[2] ?? "") <= MOTS_ENCADRE) return { tete: p, suite: "" };
  const dans = m[2] ?? "";
  const fins = finsDePhrase(dans).map((f) => ({ f, n: compterMots(dans.slice(0, f)) }));
  const coupe =
    fins.filter((x) => x.n <= MOTS_ENCADRE).at(-1) ?? fins.find((x) => x.n <= MOTS_PHRASE_MAX);
  if (!coupe) return null;
  return {
    tete: `${m[1]}${dans.slice(0, coupe.f)}</p>`,
    suite: `<p>${dans.slice(coupe.f).trim()}</p>`,
  };
}

const texte = (h: string) =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Terme {
  readonly slug: string;
  readonly term: string;
  readonly fr: string;
}

/**
 * Gabarit « Définition » : la définition passe en tête ; dans « Termes liés », un terme du glossaire
 * devient un lien, les autres restent en liste simple dessous (aucun texte perdu). Le texte du générateur n'est jamais réécrit.
 */
export const preparerDefinition2027: PreparerGabarit2027 = ({
  html,
  titre: titreArticle,
  pageUrl,
}) => {
  const morceaux = abaisserH1(html).split(/(?=<h2\b)/);
  let intro = morceaux[0]?.startsWith("<h2") ? "" : (morceaux.shift() ?? "");
  const sections = morceaux;

  let definition: string | null = null;
  let etiquette = "Définition";
  // Section vidée : son ancre passe au bloc de définition.
  let ancre = "";
  const premier = intro.match(RE_PARAGRAPHE)?.[0];
  const coupeIntro = premier ? couperDefinition(premier) : null;
  if (premier && coupeIntro) {
    definition = coupeIntro.tete;
    intro = intro.replace(premier, () => coupeIntro.suite);
  } else if (!premier) {
    const i = sections.findIndex((s) => /^d[ée]finition/i.test(texte(s.match(RE_H2)?.[2] ?? "")));
    const section = i >= 0 ? (sections[i] ?? "") : "";
    const p = section.match(/<\/h2>[\s\S]*?(<p\b[^>]*>[\s\S]*?<\/p>)/)?.[1];
    const coupe = p ? couperDefinition(p) : null;
    if (p && coupe) {
      definition = coupe.tete;
      const titre = texte(section.match(RE_H2)?.[2] ?? "");
      etiquette = titre || etiquette;
      const reste = section.replace(p, () => coupe.suite);
      // Sans autre contenu, le titre devient l'étiquette de la définition.
      const vide = texte(reste.replace(RE_H2, "")) === "";
      const id = section.match(RE_H2)?.[1]?.match(/\bid="([^"]+)"/)?.[1];
      if (vide && id) ancre = ` id="${id}"`;
      sections[i] = vide ? "" : reste;
    }
  }

  // Ni introduction ni section « Définition » : la réponse de la PREMIÈRE section reste à sa place,
  // encadrée, et seulement si elle définit sans doute possible.
  if (!definition && !premier) {
    const s = sections[0] ?? "";
    const titre = texteLisible(s.match(RE_H2)?.[2] ?? "");
    const p = /<\/h2>\s*(<p\b[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>)/.exec(s)?.[1];
    const coupe = p ? couperDefinition(p) : null;
    if (
      p &&
      coupe &&
      !RE_SECTION_SANS_DEFINITION.test(titre) &&
      (RE_H2_SENS.test(titre) || definitLeSujet(texteLisible(p), titreArticle))
    ) {
      sections[0] = s.replace(
        p,
        () =>
          `<section class="g-def" aria-labelledby="t-def"><small id="t-def">${etiquette}</small>${coupe.tete}</section>${coupe.suite}`,
      );
    }
  }

  const lies: Terme[] = [];
  const sortie = sections.map((s) => {
    const m = s.match(RE_H2);
    if (!m) return s;
    const attrs = m[1] ?? "";
    const titre = texte(m[2] ?? "");
    if (/^(?:les\s+)?termes?\s+li[ée]s?\b/i.test(titre)) {
      const vus = new Set<string>();
      const items: string[] = [];
      // Première liste seulement : chaque terme du glossaire passe en pastille, le reste y demeure.
      const reste = s.replace(m[0], "").replace(RE_LISTE, (tout, ouvre: string, li: string) => {
        const gardes = li.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/g, (item: string, dans: string) => {
          // Un <li> qui porte déjà son lien reste tel quel.
          if (/<a\s/i.test(dans)) return item;
          const nom = texte(dans);
          const t = getGlossaryTermBySlug(slugify(nom));
          if (!t || vus.has(t.slug) || vus.size >= TERMES_MAX) return item;
          vus.add(t.slug);
          lies.push(t);
          items.push(`<li><a href="/fr/glossaire/${t.slug}">${nom}</a></li>`);
          return "";
        });
        const liste = texte(gardes) === "" ? "" : `<${ouvre}>${gardes}</${ouvre.split(" ")[0]}>`;
        return items.length === 0 ? tout : liste;
      });
      if (items.length === 0) return s;
      const id = attrs.match(/\bid="([^"]+)"/)?.[1] ?? "termes-lies";
      return (
        `<nav class="g-lies" aria-label="${echapper(titre)}"><h2 class="g-sect-t" id="${echapper(id)}">${m[2]}</h2>` +
        `<ul>${items.join("")}</ul></nav>${reste}`
      );
    }
    let h = s;
    if (!/\bclass=/.test(attrs)) h = h.replace("<h2", '<h2 class="g-sect-t g-sect"');
    if (/^[àa] ne pas confondre/i.test(titre))
      h = h.replace(/<ul(?![^>]*\bclass=)/, '<ul class="g-conf"');
    return h;
  });

  const tete = definition
    ? `<section class="g-def"${ancre} aria-labelledby="t-def"><small id="t-def">${echapper(etiquette)}</small>${definition}</section>`
    : "";
  const corps = tete + intro + sortie.join("");
  const origine = /^https?:\/\/[^/]+/.exec(pageUrl)?.[0] ?? "https://axion-ia.com";
  // Même @id que le DefinedTermSet du glossaire (`glossaire/page.tsx`). Aucune `description` :
  // la définition du glossaire n'est pas visible sur l'article.
  const jsonLdEnPlus = termesDefinis(pageUrl, "fr", lies).map((n) => ({
    ...n,
    inDefinedTermSet: { "@id": `${origine}/fr/glossaire#glossaire` },
  }));

  return {
    blocs: [{ type: "html", html: corps }],
    jsonLdEnPlus,
    feuille: FEUILLE_DEFINITION_2027,
    ...((corps.match(/<h2\b/g) ?? []).length < SOMMAIRE_MIN ? { sansSommaire: true } : {}),
  };
};
