/**
 * Corps de l'article 2027 : assemble la sortie d'un gabarit (`SortieGabarit2027`) en morceaux affichables.
 *
 * - Un bloc HTML est rangé en sections de la maquette (`details.a-sec`), le texte n'est jamais réécrit ;
 *   un bloc complet qui porte son propre titre (« Contexte », « Termes liés ») n'est jamais coupé en deux.
 * - Un bloc React (tableau, duel, questions) garde sa place entre les sections.
 * - Le sommaire est tiré de ce qui est VRAIMENT affiché : une ancre du sommaire existe toujours.
 * - Les encarts partenaires suivent les règles de `placement.ts`, `pointEncart` et `systemeInterdit` compris.
 *
 * Serveur seulement, aucun JavaScript client. Lu par la page publique, l'aperçu de la console et
 * l'aperçu des gabarits, toujours à travers `CorpsArticle2027`.
 */
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { inversionInsecableHtml } from "@/components/typo/inversion-insecable";
import { retirerReperes } from "@/lib/blog/analyse";
import {
  morceauxDuCorps,
  placerDansSegments,
  type PlacementEncarts,
} from "@/lib/partenaires/placement";
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import { extraireFaqDuCorps } from "@/server/content-gen/shared/faq-from-body";
import type { BlocCorps2027 } from "./gabarits/types";

export interface EntreeSommaire2027 {
  readonly anchor: string;
  readonly title: string;
}

interface Unite {
  readonly cle: string;
  /** Rendu final d'un morceau HTML ; `null` pour un bloc React. */
  readonly html: string | null;
  readonly noeud: ReactNode;
  /** HTML d'origine (ou équivalent d'un bloc React) : hauteur et titre. */
  readonly source: string;
  readonly titre: boolean;
  readonly coupable: boolean;
}

export interface CorpsPrepare2027 {
  readonly unites: ReadonlyArray<Unite>;
  readonly sommaire: ReadonlyArray<EntreeSommaire2027>;
  readonly placement: PlacementEncarts;
}

const RE_H2 = /<h2\b([^>]*)>([\s\S]*?)<\/h2>/i;
const RE_ID = /(?:^|\s)id\s*=\s*["']([^"']+)["']/i;
const RE_A_VERIFIER = /^\s*À vérifier/i;
/** Blocs ajoutés par un gabarit, ou encadrés : visibles, mais pas dans le sommaire. */
const RE_HORS_SOMMAIRE = /^\s*<\w+[^>]*\bclass="[^"]*\b(?:g-ver|g-ctx|g-ess|g-qs|a-ver)\b/;
/** Mise en page propre à un gabarit : la section qui la porte s'ouvre d'elle-même au téléphone. */
const RE_BLOC_DISTINCTIF = /\bclass="(?:g-et|g-trio|g-frise|g-coches|g-conf)"/;
const COCHE = '<svg aria-hidden="true" focusable="false"><use href="#bg-i-check"/></svg>';

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Équivalent HTML d'un bloc React simple (balises, texte, HTML injecté) : sert à mesurer, jamais affiché. */
function sourceDuNoeud(noeud: ReactNode): string {
  if (typeof noeud === "string" || typeof noeud === "number") return echapper(String(noeud));
  if (Array.isArray(noeud)) return Children.toArray(noeud).map(sourceDuNoeud).join("");
  if (!isValidElement(noeud)) return "";
  const p = noeud.props as {
    id?: string;
    className?: string;
    children?: ReactNode;
    dangerouslySetInnerHTML?: { __html: string };
  };
  const dedans = p.dangerouslySetInnerHTML?.__html ?? sourceDuNoeud(p.children);
  if (typeof noeud.type !== "string") return dedans;
  const attrs =
    (p.id ? ` id="${p.id}"` : "") + (p.className ? ` class="${echapper(p.className)}"` : "");
  return `<${noeud.type}${attrs}>${dedans}</${noeud.type}>`;
}

const citations = (html: string) =>
  html
    .replace(/<blockquote\b([^>]*)>/gi, (_m, attrs: string) => {
      const cit = /\bclass="[^"]*\bbl-cit\b/.test(attrs) ? " bl-cit" : "";
      return `<aside class="a-cit${cit}" aria-label="À retenir">`;
    })
    .replace(/<\/blockquote>/gi, "</aside>");

const estVide = (html: string) =>
  !/<(?:img|table|video|iframe|svg|hr)\b/i.test(html) && texteLisible(html) === "";

/** « À vérifier » : encadré à coches, jamais replié. L'ancre d'origine du titre est gardée. */
function encadreVerifier(attrs: string, titre: string, reste: string, rang: number): string {
  const id = RE_ID.exec(attrs)?.[1] ?? (rang === 0 ? "t-ver" : `t-ver-${rang + 1}`);
  const liste = reste.replace(
    /<li([^>]*)>([\s\S]*?)<\/li>/gi,
    `<li$1>${COCHE}<span>$2</span></li>`,
  );
  return `<section class="a-ver" aria-labelledby="${id}"><h2 id="${id}">${titre}</h2>${liste}</section>`;
}

/**
 * Les questions du champ FAQ que le corps n'a pas rejoignent la FAQ déjà visible dans le corps :
 * une seule FAQ à l'écran. Si l'ajout n'est pas relu à l'identique, rien ne change
 * (`restantes` garde alors les questions, affichées dans leur section).
 */
export function uneSeuleFaq2027(
  html: string,
  items: ReadonlyArray<{ question: string; answer: string }>,
): { html: string; restantes: ReadonlyArray<{ question: string; answer: string }> } {
  const intact = { html, restantes: items };
  const duCorps = extraireFaqDuCorps(html);
  if (items.length === 0 || duCorps.length === 0) return intact;
  const titre = TITRE_FAQ.exec(html);
  if (!titre) return intact;
  const debut = titre.index + titre[0].length;
  const suite = html.slice(debut).search(/<h2\b/i);
  const fin = suite < 0 ? html.length : debut + suite;
  const balise = /<h([34])\b/i.exec(html.slice(debut, fin))?.[1] ?? "3";
  const ajout = items
    .map((x) => `<h${balise}>${echapper(x.question)}</h${balise}><p>${echapper(x.answer)}</p>`)
    .join("");
  const complet = html.slice(0, fin) + ajout + html.slice(fin);
  return extraireFaqDuCorps(complet).length === duCorps.length + items.length
    ? { html: complet, restantes: [] }
    : intact;
}
// Même motif que `extraireFaqDuCorps`.
const TITRE_FAQ =
  /<h([23])\b[^>]*>\s*(?:<[^>]+>\s*)*(?:faq|questions?\s+fr[ée]quentes?|foire\s+aux\s+questions|questions?\s*(?:\/|-|et)\s*r[ée]ponses?)[^<]*(?:<(?!\/h\1)[^>]+>[^<]*)*<\/h\1>/i;

/**
 * « L'essentiel » reprend souvent, mot pour mot, le premier paragraphe du corps. Le texte n'est montré
 * qu'une fois : `true` si le paragraphe d'ouverture (sans lien ni mise en forme) est identique.
 */
export function ouvertureIdentique2027(html: string, essentiel: string | null): string | null {
  if (!essentiel) return null;
  const m = /^\s*(<p\b[^>]*>([^<]*)<\/p>)/i.exec(html);
  const net = (s: string) => texteLisible(s).replace(/\s+/g, " ").trim();
  return m && net(m[2] ?? "") !== "" && net(m[2] ?? "") === net(echapper(essentiel))
    ? (m[1] ?? null)
    : null;
}

export function preparerCorps2027(p: {
  blocs: ReadonlyArray<BlocCorps2027>;
  gabarit: GabaritArticle | undefined;
  pointEncart?: number | undefined;
  systemeInterdit?: boolean | undefined;
  /** Titres en texte brut déjà calculés par la page, repris quand l'ancre est la même. */
  titres: ReadonlyArray<EntreeSommaire2027>;
}): CorpsPrepare2027 {
  const unites: Unite[] = [];
  const sommaire: EntreeSommaire2027[] = [];
  const connus = new Map(p.titres.map((t) => [t.anchor, t.title]));
  const debutDeBloc: number[] = [];
  let premiere = true;
  let verifier = 0;
  let numero = 0;
  let option = 0;

  const inscrire = (attrs: string, titre: string): number => {
    const anchor = RE_ID.exec(attrs)?.[1];
    if (anchor) sommaire.push({ anchor, title: connus.get(anchor) ?? texteLisible(titre) });
    numero += 1;
    return numero;
  };

  p.blocs.forEach((bloc, b) => {
    debutDeBloc.push(unites.length);
    if (bloc.type === "noeud") {
      const source = sourceDuNoeud(bloc.noeud);
      const h2 = RE_H2.exec(source);
      const auSommaire = h2 !== null && !RE_HORS_SOMMAIRE.test(source);
      if (h2 && auSommaire) inscrire(h2[1] ?? "", h2[2] ?? "");
      unites.push({
        cle: bloc.cle,
        html: null,
        noeud: bloc.noeud,
        source,
        titre: auSommaire,
        coupable: true,
      });
      return;
    }
    morceauxDuCorps(retirerReperes(bloc.html)).forEach((m, k) => {
      const cle = `b${b}-${k}`;
      const pousser = (html: string, titre: boolean, coupable = true) =>
        unites.push({ cle, html: citations(html), noeud: null, source: m.html, titre, coupable });
      const h2 = m.type === "flux" ? null : RE_H2.exec(m.html);
      if (!h2) {
        pousser(`<div class="a-txt a-flux">${m.html}</div>`, false);
        return;
      }
      const attrs = h2[1] ?? "";
      const titre = h2[2] ?? "";
      const reste = m.html.slice(h2.index + h2[0].length);
      if (m.type === "encadre") {
        if (/^\s*<section\b[^>]*\bclass="g-ver"/.test(m.html)) {
          const dedans = reste.replace(/<\/section>\s*$/i, "");
          pousser(encadreVerifier(attrs, titre, dedans, verifier++), true);
          return;
        }
        const auSommaire = !RE_HORS_SOMMAIRE.test(m.html);
        if (auSommaire) inscrire(attrs, titre);
        pousser(`<div class="a-hors">${m.html}</div>`, auSommaire);
        return;
      }
      if (RE_A_VERIFIER.test(titre)) {
        pousser(encadreVerifier(attrs, titre, reste, verifier++), true);
        return;
      }
      const rang = inscrire(attrs, titre);
      const id = RE_ID.exec(attrs)?.[1];
      const vide = estVide(reste);
      // Titre simple : demandé par le gabarit, ou rien à déplier dessous.
      if (/\bdata-plat\b/.test(attrs) || vide) {
        const texte = vide ? "" : `<div class="a-txt a-flux">${reste}</div>`;
        pousser(
          `<div class="a-hors"><h2${id ? ` id="${id}"` : ""}>${titre}</h2>${texte}</div>`,
          true,
          !vide,
        );
        return;
      }
      const sur = /\bdata-option="auto"/.test(attrs)
        ? /\bdata-sur="([^"]*)"/.exec(attrs)?.[1]
        : undefined;
      const enOption = /\bdata-option=/.test(attrs);
      if (sur !== undefined) option += 1;
      const pastille =
        sur !== undefined
          ? `<span class="a-n g-opt-n" aria-hidden="true">${option}</span>`
          : p.gabarit === "selection"
            ? ""
            : `<span class="a-n" aria-hidden="true">${rang}</span>`;
      const ouvert = premiere ? " open data-first" : RE_BLOC_DISTINCTIF.test(reste) ? " open" : "";
      premiere = false;
      pousser(
        `<details class="a-sec${enOption ? " g-opt" : ""}" data-m${id ? ` id="${id}"` : ""}${ouvert}>` +
          `<summary>${pastille}<h2>${titre}</h2>${sur !== undefined ? `<small>${option} ${sur}</small>` : ""}</summary>` +
          `<div class="a-txt">${reste}</div></details>`,
        true,
      );
    });
  });

  // L'introduction (avant la première section) est le morceau 0, même vide : « juste après L'essentiel ».
  const decale = unites.length > 0 && unites[0]!.html !== null && !unites[0]!.titre ? 0 : 1;
  if (decale === 1)
    unites.unshift({
      cle: "intro",
      html: "",
      noeud: null,
      source: "",
      titre: false,
      coupable: true,
    });

  // `pointEncart` compte des BLOCS : l'encart suit le dernier morceau du bloc qui précède.
  let pointImpose: number | undefined;
  if (p.pointEncart !== undefined) {
    const debut = debutDeBloc[p.pointEncart];
    pointImpose = (debut === undefined ? unites.length : debut + decale) - 1;
  }
  // Systeme.io reste AVANT la FAQ : jamais entre sa dernière question et la fin de l'article.
  const faq = unites.findIndex((u) => u.cle.startsWith("faq-") || TITRE_FAQ.test(u.source));
  const placement = placerDansSegments({
    segments: unites.map((u) => ({ html: u.source, titre: u.titre, coupable: u.coupable })),
    gabarit: p.gabarit ?? "analyse",
    ...(pointImpose === undefined ? {} : { pointImpose }),
    systemeInterdit: p.systemeInterdit === true,
    ...(faq < 0 ? {} : { systemeAvant: faq }),
  });
  // Rien ne suit l'encart du milieu : il toucherait la carte de fin, qui dit la même chose.
  const colle = pointImpose !== undefined && placement.finomApres === unites.length - 1;
  return {
    unites,
    sommaire,
    placement: colle ? { ...placement, finomApres: null, finCible: true } : placement,
  };
}

/** Le corps, avec les encarts à leur place (`placement: null` = parrainage éteint, aucun encart). */
export function CorpsGabarit2027({
  corps,
  finom,
  systeme,
  avecEncarts,
}: {
  corps: CorpsPrepare2027;
  finom: ReactNode;
  systeme: ReactNode;
  avecEncarts: boolean;
}) {
  const { finomApres, systemeApres } = corps.placement;
  const sortie: ReactNode[] = [];
  let html = "";
  let premier = true;
  const conteneur = (cle: string, contenu: { html: string } | { noeud: ReactNode }) => {
    const props = {
      className: "bl-prose",
      style: { display: "contents" },
      ...(premier ? { id: "corps-article" } : {}),
    };
    premier = false;
    sortie.push(
      "html" in contenu ? (
        <div
          key={cle}
          {...props}
          dangerouslySetInnerHTML={{ __html: inversionInsecableHtml(contenu.html) }}
        />
      ) : (
        <div key={cle} {...props}>
          {contenu.noeud}
        </div>
      ),
    );
  };
  const vider = (cle: string) => {
    if (html === "" && !premier) return;
    conteneur(`html-${cle}`, { html });
    html = "";
  };
  corps.unites.forEach((u, i) => {
    if (u.html !== null) html += u.html;
    else {
      vider(u.cle);
      conteneur(u.cle, { noeud: u.noeud });
    }
    if (!avecEncarts || (finomApres !== i && systemeApres !== i)) return;
    vider(`apres-${u.cle}`);
    if (finomApres === i) sortie.push(<Fragment key="finom">{finom}</Fragment>);
    if (systemeApres === i) sortie.push(<Fragment key="systeme">{systeme}</Fragment>);
  });
  vider("fin");
  return <>{sortie}</>;
}
