import { getGlossaryTermBySlug } from "@/content/glossary-extension";
import { slugify } from "@/lib/slug";
import { termesDefinis } from "@/lib/seo/gabarits-articles-jsonld";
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
/** Première phrase de définition : « X est un… », « X désigne… ». */
const RE_PHRASE_DEFINITION =
  /^[^.!?:]{2,90}?(?:\s(?:désigne|signifie|consiste à|correspond à)\s|,?\s(?:c['’]est|est)\s(?:une?|la|le|l['’]|des)(?![\p{L}]))/iu;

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
export const preparerDefinition2027: PreparerGabarit2027 = ({ html, pageUrl }) => {
  const morceaux = abaisserH1(html).split(/(?=<h2\b)/);
  let intro = morceaux[0]?.startsWith("<h2") ? "" : (morceaux.shift() ?? "");
  const sections = morceaux;

  let definition = intro.match(RE_PARAGRAPHE)?.[0] ?? null;
  let etiquette = "Définition";
  // Section vidée : son ancre passe au bloc de définition.
  let ancre = "";
  if (definition) {
    intro = intro.replace(definition, "");
  } else {
    const i = sections.findIndex((s) => /^d[ée]finition/i.test(texte(s.match(RE_H2)?.[2] ?? "")));
    const section = i >= 0 ? (sections[i] ?? "") : "";
    definition = section.match(/<\/h2>[\s\S]*?(<p\b[^>]*>[\s\S]*?<\/p>)/)?.[1] ?? null;
    if (i >= 0 && definition) {
      const titre = texte(section.match(RE_H2)?.[2] ?? "");
      etiquette = titre || etiquette;
      const reste = section.replace(definition, "");
      // Sans autre contenu, le titre devient l'étiquette de la définition.
      const vide = texte(reste.replace(RE_H2, "")) === "";
      const id = section.match(RE_H2)?.[1]?.match(/\bid="([^"]+)"/)?.[1];
      if (vide && id) ancre = ` id="${id}"`;
      sections[i] = vide ? "" : reste;
    }
  }

  // Ni introduction ni section « Définition » : la réponse de définition reste à sa place, encadrée.
  if (!definition) {
    for (const [i, s] of sections.entries()) {
      const titre = texte(s.match(RE_H2)?.[2] ?? "").replace(/&rsquo;|&#39;/g, "’");
      const p = /<\/h2>\s*(<p\b[^>]*>(?:(?!<\/p>)[\s\S])*<\/p>)/.exec(s)?.[1];
      if (!p || !(RE_H2_SENS.test(titre) || RE_PHRASE_DEFINITION.test(texte(p)))) continue;
      sections[i] = s.replace(
        p,
        () =>
          `<section class="g-def" aria-labelledby="t-def"><small id="t-def">${etiquette}</small>${p}</section>`,
      );
      break;
    }
  }

  const lies: Terme[] = [];
  const sortie = sections.map((s) => {
    const m = s.match(RE_H2);
    if (!m) return s;
    const attrs = m[1] ?? "";
    const titre = texte(m[2] ?? "");
    if (/^termes?\s+li[ée]s?\b/i.test(titre)) {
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
