import { preparerCorpsAnalyse } from "@/lib/blog/analyse";
import { marquerEncadres } from "@/lib/blog/guide";
import { howToDesEtapes, texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { PreparerGabarit2027 } from "./types";

export const FEUILLE_GUIDE_2027 = "blog-gabarit-guide";

/** Le HowTo n'est émis qu'à partir de trois étapes visibles. */
const ETAPES_MIN_HOWTO = 3;

const RE_H2 = /<h2\b((?:\s[^>]*)?)>([\s\S]*?)<\/h2>/gi;
const RE_ETAPE = /^\s*(?:Étape|Step)\s+\d+\b/i;
const RE_A_VERIFIER = /^\s*À\s+vérifier\b/i;
const RE_ID = /\bid\s*=\s*["']([^"']+)["']/i;

interface Titre {
  debut: number;
  fin: number;
  attrs: string;
  inner: string;
  texte: string;
}

const lister = (html: string): Titre[] =>
  [...html.matchAll(RE_H2)].map((m) => ({
    debut: m.index ?? 0,
    fin: (m.index ?? 0) + m[0].length,
    attrs: m[1] ?? "",
    inner: m[2] ?? "",
    texte: texteLisible(m[2] ?? ""),
  }));

interface Etape {
  titre: string;
  corps: string;
}

/**
 * Les `<h2>` « Étape n : … » du générateur deviennent des `<li>` d'une liste ordonnée, chaque
 * titre passant en `<h3 id="etape-n">` ; le texte n'est ni réécrit ni déplacé. Les étapes
 * consécutives forment une seule `<ol>`. La section « À vérifier… » devient un encadré.
 */
function habillerEtapes(html: string): { html: string; etapes: Etape[]; idVerif: string | null } {
  let idVerif: string | null = null;
  const idEtapes = html.includes('id="les-etapes"') ? "les-etapes-2" : "les-etapes";
  const h2s = lister(html);
  const etapes: Etape[] = [];
  let sortie = "";
  let curseur = 0;
  let ouverte = false;
  h2s.forEach((h, i) => {
    const finSection = h2s[i + 1]?.debut ?? html.length;
    const estEtape = RE_ETAPE.test(h.texte);
    if (!estEtape) {
      const ferme = ouverte ? "</ol>" : "";
      ouverte = false;
      if (RE_A_VERIFIER.test(h.texte)) {
        const id = RE_ID.exec(h.attrs)?.[1] ?? `a-verifier-${i + 1}`;
        const attrs = RE_ID.test(h.attrs) ? h.attrs : `${h.attrs} id="${id}"`;
        // L'encadré s'habille APRÈS la découpe en sections (`habillerVerif`) : une `<section>`
        // ouverte ici serait coupée en deux par `preparerCorpsAnalyse`.
        idVerif ??= id;
        sortie += html.slice(curseur, h.debut) + ferme + `<h2${attrs}>${h.inner}</h2>`;
        curseur = h.fin;
      } else if (ferme) {
        sortie += html.slice(curseur, h.debut) + ferme;
        curseur = h.debut;
      }
      return;
    }
    const n = etapes.length + 1;
    const corps = html.slice(h.fin, finSection);
    etapes.push({ titre: h.texte, corps });
    const ancienId = RE_ID.exec(h.attrs)?.[1];
    const ancre = ancienId && ancienId !== `etape-${n}` ? `<span id="${ancienId}"></span>` : "";
    sortie +=
      html.slice(curseur, h.debut) +
      (ouverte
        ? ""
        : `${etapes.length === 1 ? `<h2 id="${idEtapes}">Les étapes</h2>` : ""}<ol class="g-et">`) +
      `<li>${ancre}<h3 id="etape-${n}">${h.inner}</h3>${corps}</li>`;
    ouverte = true;
    curseur = finSection;
  });
  sortie += html.slice(curseur) + (ouverte ? "</ol>" : "");
  return { html: sortie, etapes, idVerif };
}

/** Sections dont la liste numérotée n'est pas une marche à suivre. */
const RE_SECTION_SANS_ETAPES =
  /^\s*(?:à\s+vérifier|sources?\b|références|questions?\s+fr[ée]quentes|foire\s+aux\s+questions|faq\b|questions?\s*(?:\/|-|et)\s*r[ée]ponses?)|\bquestions\b/i;
const RE_BALISE = /<(\/?)(ol|ul|li|table|aside|blockquote|details|nav|h2)\b([^>]*)>/gi;
/** Une liste qui porte sa propre numérotation serait mal recomptée par la feuille. */
const RE_NUMEROTATION = /\s(?:start|reversed|type|value)\b/i;

/**
 * Sans `<h2>` « Étape n », la première liste numérotée d'au moins trois points (de premier niveau,
 * hors FAQ, sources et « À vérifier ») reçoit la classe `g-et`, sur place : texte identique.
 */
function habillerListe(html: string): string {
  const balises = [...html.matchAll(RE_BALISE)];
  let profondeur = 0;
  let horsSection = false;
  let debutH2 = -1;
  let liste: { debut: number; fin: number; attrs: string } | null = null;
  let points = 0;
  let numerotee = false;
  for (const m of balises) {
    const ferme = m[1] === "/";
    const nom = m[2]!.toLowerCase();
    const attrs = m[3] ?? "";
    const debut = m.index ?? 0;
    if (nom === "h2") {
      if (!ferme) debutH2 = debut + m[0].length;
      else if (debutH2 >= 0)
        horsSection = RE_SECTION_SANS_ETAPES.test(texteLisible(html.slice(debutH2, debut)));
      continue;
    }
    if (nom === "li") {
      if (!ferme && liste && profondeur === 1) {
        points += 1;
        numerotee ||= RE_NUMEROTATION.test(attrs);
      }
      continue;
    }
    if (!ferme) {
      if (nom === "ol" && profondeur === 0 && !horsSection) {
        liste = { debut, fin: debut + m[0].length, attrs };
        points = 0;
        numerotee = RE_NUMEROTATION.test(attrs);
      }
      profondeur += 1;
      continue;
    }
    profondeur = Math.max(0, profondeur - 1);
    if (nom !== "ol" || profondeur !== 0 || !liste) continue;
    if (points >= ETAPES_MIN_HOWTO && !numerotee) {
      const classe = /\sclass\s*=\s*(["'])(.*?)\1/i.exec(liste.attrs);
      const attrsNus = classe ? liste.attrs.replace(classe[0], "") : liste.attrs;
      const classes = classe ? `g-et ${classe[2]}` : "g-et";
      return `${html.slice(0, liste.debut)}<ol class="${classes}"${attrsNus}>${html.slice(liste.fin)}`;
    }
    liste = null;
  }
  return html;
}

const RE_FIN_SECTION = /<div class="num-section">|<p class="(?:relance|retour-sommaire)">/;
/** Le numéro qui touche le titre, et lui seul (jamais depuis le premier numéro du bloc). */
const RE_NUM_FIN = /<div class="num-section">(?:(?!<\/div>)[\s\S])*<\/div>$/;

/** Enveloppe « À vérifier » dans UN bloc : du numéro de section au repère suivant (jamais à cheval). */
function habillerVerif(bloc: string, id: string): string {
  const m = new RegExp(
    `<h2\\b[^>]*\\bid="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>[\\s\\S]*?</h2>`,
  ).exec(bloc);
  if (!m) return bloc;
  const debut = RE_NUM_FIN.exec(bloc.slice(0, m.index))?.index ?? m.index;
  const finH2 = m.index + m[0].length;
  const fin = finH2 + (RE_FIN_SECTION.exec(bloc.slice(finH2))?.index ?? bloc.length - finH2);
  const num = bloc.slice(debut, m.index);
  return (
    bloc.slice(0, debut) +
    `<section class="g-ver" aria-labelledby="${id}">${num}${m[0]}${bloc.slice(finH2, fin)}</section>` +
    bloc.slice(fin)
  );
}

/**
 * Gabarit « Guide » : étapes numérotées, encadré « À vérifier », `HowTo` seulement à trois
 * `<h2>` « Étape n » ou plus (jamais pour une liste du corps habillée) (nom, texte, url `#etape-n` ; ni durée ni coût, rien d'inventé).
 */
export const preparerGuide2027: PreparerGabarit2027 = ({ html, titre, pageUrl }) => {
  const { html: avecEtapes, etapes, idVerif } = habillerEtapes(abaisserH1(html));
  const habille = etapes.length === 0 ? habillerListe(avecEtapes) : avecEtapes;
  const coupe = preparerCorpsAnalyse(marquerEncadres(habille), {
    ancreLabel: (t) => `Lien vers la section « ${t} »`,
    relanceLibelle: "Dans la suite :",
    retourLibelle: "Revenir au sommaire",
    ancreSommaire: "sommaire",
  });
  const avant = idVerif ? habillerVerif(coupe.avant, idVerif) : coupe.avant;
  const apres = idVerif ? habillerVerif(coupe.apres, idVerif) : coupe.apres;
  const blocs: { type: "html"; html: string }[] = [{ type: "html", html: avant }];
  if (apres !== "") blocs.push({ type: "html", html: apres });

  const howTo =
    etapes.length >= ETAPES_MIN_HOWTO
      ? howToDesEtapes({
          pageUrl,
          locale: "fr",
          nom: titre,
          etapes: etapes.map((e, i) => ({ ancre: `etape-${i + 1}`, titre: e.titre })),
          sections: etapes.map((e) => e.corps),
        })
      : null;
  return {
    blocs,
    jsonLdEnPlus: howTo ? [howTo] : [],
    feuille: FEUILLE_GUIDE_2027,
    ...(apres === "" ? {} : { pointEncart: 1 }),
  };
};
