/**
 * Les blocs d'un exemple chiffré (module pur). LA règle, écrite une fois, pour le rédacteur, la
 * réparation, le vérificateur, le contrôle des chiffres dans les extraits et B03 : le bloc
 * d'hypothèses, plus le SEUL paragraphe qui suit immédiatement son tableau, si chacun de ses nombres
 * vient de l'exemple (`marquerBlocsExemple`).
 */

import { motifsAutorite } from "./autorites-sans-source";
import {
  lirePhraseDansTableau,
  lireTableau,
  masquerLibellesCites,
  sansColonnesCitees,
  sansParenthesesCitees,
  type TableauLu,
} from "./lecture-tableau";
import { naturesSensibles, porteUnPrixMaison } from "./natures-sensibles";
import { marquerBlocsHypotheses, nombresDe, nombresSitues, type NombreTrouve } from "./nombres";

/** Résultat attribué à quelqu'un : tout passé composé, ou « grâce à ». */
export const ATTRIBUE =
  /(?<![\p{L}])(?:grâce (?:à|au|aux)|(?:a|ont|avait|avaient)\s+(?:\p{L}+\s+){0,2}?\p{L}+(?:é|ée|és|ées|i|is|it|u|us|ert))(?![\p{L}])/iu;

const SOURCE_INVOQUEE =
  /(?<![\p{L}])(?:selon|d['’]après|études?|enquêtes?|sondages?|baromètres?|rapports? (?:de|du|des|d['’])|publié\p{L}* par|observ\p{L}*|observatoires?|instituts?|cabinets?|chercheu(?:rs?|ses?)|expert(?:e|es|s)?|sources?|estim\p{L}*|révèl\p{L}*|indiqu\p{L}*|soulign\p{L}*|constat\p{L}*|recommand\p{L}*|affirm\p{L}*|montrent|en moyenne|\d\s*% des)(?![\p{L}])/iu;
/** Sigle d'organisme (INSEE, CNIL, OCDE…), hors sigles courants des comptes. */
const SIGLE = /(?<![\p{L}\p{N}-])(?!TPE|PME|ETI|FAQ|RGPD|TTC|TVA)\p{Lu}{3,}(?![\p{L}\p{N}-])/u;

const texteDe = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Le bloc (HTML ou texte) interdit-il toute admission : source invoquée, lien externe, prix maison. */
export function refuseLAdmission(
  bloc: string,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): boolean {
  const texte = texteDe(bloc);
  const bas = texte.toLowerCase();
  return (
    /href=["']?https?:/i.test(bloc) ||
    porteUnPrixMaison(texte) ||
    SOURCE_INVOQUEE.test(texte) ||
    SIGLE.test(texte) ||
    motifsAutorite(texte).length > 0 ||
    editeurs.some((e) => e && bas.includes(e.toLowerCase()))
  );
}

/** Valeur et unité : « 65,00 € » et « 65 € » sont le même nombre, « 50 » et « 50 % » non. */
export const cleAdmise = (n: NombreTrouve): string =>
  n.cle.startsWith("txt:") ? n.cle : `${n.valeur}|${n.cle.replace(/^[\d.]+/, "")}`;

/** Mots-outils : après un nombre, ils ne disent pas ce qu'il compte. */
const MOT_OUTIL =
  /^(?:à|au|aux|et|ou|en|pour|sur|dans|contre|plus|moins|soit|chacun|chacune|le|la|les|un|une|ce|que|qui|où|est|sont|avec|sans)$/u;
const NOMBRE_EN_TETE =
  /^\d+(?:[ \u00a0\u202f.]\d{3})*(?:,\d+)?(?:\s?(?:%|€|k€|m€|millions?|milliards?))?/iu;
/** « lot de 10 », « en série de 10 ou de 50 » : des pièces. */
const LOT_DE = /(?<![\p{L}])(?:lots?|séries?) de (?:\d+ ou (?:de )?)?$/iu;

/**
 * Chaque nombre avec le MOT QU'IL COMPTE (« 50|pièce »). Un montant ou un pourcentage seul reste
 * admissible ; un nombre nu dont on ignore ce qu'il compte ne l'est pas (`cle` : `null`).
 */
export function nombresComptes(texte: string) {
  const t = texte.normalize("NFKC").replace(/\s+/g, " ");
  return nombresSitues(t)
    .filter((n) => !n.annee)
    .map((n) => {
      const valeur = cleAdmise(n);
      const unite = n.cle.replace(/^[\d.]+/, "");
      const brut = { nombre: n.valeur, unite, notable: n.notable };
      if (n.cle.startsWith("txt:")) return { ...brut, valeur, cle: valeur, lot: false, mot: "" };
      const apres = t.slice(n.position).replace(NOMBRE_EN_TETE, "");
      const suivant = /^ ?(?:(?:de|des|par) |d['’])?(?:(?:la|le|les) |l['’])?(\p{L}+)/u
        .exec(apres)?.[1]
        ?.toLowerCase();
      const nomme = suivant !== undefined && !MOT_OUTIL.test(suivant);
      const lot = !nomme && LOT_DE.test(t.slice(0, n.position));
      const mot = nomme ? suivant.replace(/(?<=..)[sx]$/u, "") : lot ? "pièce" : "";
      const admissible = mot !== "" || /[%€]|milli/u.test(n.cle);
      return { ...brut, valeur, cle: admissible ? `${valeur}|${mot}` : null, lot, mot };
    });
}

/** Client, lecteur, promesse, garantie : la phrase n'est plus un commentaire de calcul. */
const HORS_CALCUL =
  /(?<![\p{L}])(?:vous|votre|vos|nous|notre|nos|clients?|chez|garant\p{L}*|promet\p{L}*|promess\p{L}*|assur\p{L}*|certain\p{L}*|à coup sûr|toujours|forcément|acquise?s?|(?:un|une|cet|cette) (?:atelier|entreprise|pme|tpe|artisan|dirigeante?|usineur)|\p{L}+(?:ra|ront|rez|rons))(?![\p{L}])/iu;
/** Mot à majuscule ailleurs qu'en tête de phrase (même après « l' » ou « ( ») : un nom possible. */
const NOM_PROPRE = /[^.!?…\s](?:\s+|(?<=['’(«"“]))\p{Lu}\p{Ll}/u;
/** Mots qui ouvrent couramment une phrase de lecture d'un tableau. */
const OUVERTURE =
  /^(?:à|ainsi|après|au|aux|avec|avant|car|ce|cela|celle|celles|celui|ces|cet|cette|ceux|chaque|colonne|côté|dans|de|dès|deux|donc|elle|elles|en|enfin|entre|et|ici|il|ils|la|le|les|leur|leurs|ligne|lorsque|mais|même|or|par|pour|puis|quand|quant|sa|sans|ses|si|soit|son|sous|sur|total|un|une|autrement|bilan|concrètement|finalement|l|on|seul|seule)$/iu;

/**
 * La phrase ouvre sur un mot (avec ou sans majuscule) qui n'est ni un mot d'ouverture ni un mot de
 * l'exemple : un nom d'entreprise en tête de phrase.
 */
function ouvreSurUnNom(phrase: string, exemple: string): boolean {
  const mot = /^[«"“(\s]*(\p{L}+)/u.exec(phrase)?.[1];
  if (mot === undefined || OUVERTURE.test(mot)) return false;
  return !exemple.split(/[^\p{L}]+/u).includes(mot.toLowerCase());
}

/*
 * Bornes du commentaire : chaque phrase chiffrée parle d'un CAS du tableau. Motifs volontairement
 * larges : un commentaire refusé à tort reste contrôlé comme tout paragraphe.
 */
/** Généralité : un constat sur les autres, pas la lecture du tableau. */
const GENERALITE =
  /(?<![\p{L}])(?:la plupart|beaucoup|souvent|g[ée]n[ée]ralement|en g[ée]n[ée]ral|habituellement|en moyenne|ateliers|entreprises|pme|tpe|dirigeants|artisans|usineurs|industriels)(?![\p{L}])/iu;
const VERBE_DE_GAIN =
  /(?<![\p{L}])(?:[ée]conomis\p{L}*|rapport(?:e|ent|era|eront)|gagn\p{L}*|gains?|permet\p{L}*|rentabilis\p{L}*|augment\p{L}*|am[ée]lior\p{L}*|multipli\p{L}*|r[ée]dui\p{L}*|[ée]vit\p{L}*)(?![\p{L}])/iu;
const SUJET_OUTIL =
  /(?<![\p{L}])(?:IA|intelligence artificielle|logiciels?|automatis\p{L}*|algorithmes?|robots?|ERP|GPAO|solutions?)(?![\p{L}])/iu;
const NOM_D_OFFRE =
  /(?<![\p{L}])(?:audits?|formations?|coachings?|accompagnements?|mises?[ -]en[ -]place|interventions?|prestations?|abonnements?|journ[ée]es?[ -]ia|diagnostics?)(?![\p{L}])/iu;
const PERIODICITE =
  /(?<![\p{L}])(?:(?:par|chaque) (?:mois|an|année|semaine|jour|trimestre)|mensuel\p{L}*|annuel\p{L}*|hebdomadaires?|quotidien\p{L}*)(?![\p{L}])/giu;
/** La phrase nomme un cas : une série, un lot, une quantité. */
const CAS = /(?<![\p{L}])(?:séries?|lots?|quantités?)(?![\p{L}])/iu;

/** Quantités des cellules du tableau : des nombres nus (« 50 », « 200 pièces »). */
const quantitesDuTableau = (html: string): number[] =>
  [...html.matchAll(/<td(?:\s[^>]*)?>([\s\S]*?)<\/td>/gi)]
    .map((m) => texteDe(m[1] ?? "").normalize("NFKC"))
    .map((t) => /^(\d[\d ]*?)(?: pièces?)?$/u.exec(t)?.[1])
    .filter((n): n is string => n !== undefined)
    .map((n) => Number(n.replace(/ /g, "")));

/**
 * Toutes les phrases chiffrées de `texte` parlent-elles d'un cas du tableau, et de rien d'autre ?
 * Une phrase lue dans le tableau (ligne et colonne) n'a pas à nommer une série, et peut dire « gain » ;
 * une phrase qui contredit le tableau est refusée.
 */
function parleDesCas(
  texte: string,
  exemple: string,
  quantites: ReadonlyArray<number>,
  tableau: TableauLu | null,
): boolean {
  const lu = exemple.toLowerCase();
  return texte
    .split(/(?<=[.!?…])\s+/u)
    .filter((phrase) => nombresComptes(phrase).some((n) => n.notable))
    .every((phrase) => {
      const lecture = tableau === null ? "autre" : lirePhraseDansTableau(phrase, tableau);
      // Une lecture juste : « avec l'IA » est le nom d'une colonne, pas un résultat prêté à l'outil.
      const sujet =
        tableau !== null && lecture === "juste" ? sansColonnesCitees(phrase, tableau) : phrase;
      const offre =
        tableau !== null && lecture === "juste" ? sansParenthesesCitees(phrase, tableau) : phrase;
      return (
        lecture !== "faux" &&
        // Lue dans le tableau, la phrase ne commence pas non plus par un nom (« Durand : … »).
        !(lecture === "juste" && ouvreSurUnNom(phrase, lu)) &&
        !GENERALITE.test(phrase) &&
        !SUJET_OUTIL.test(sujet) &&
        !NOM_D_OFFRE.test(offre) &&
        (phrase.match(PERIODICITE) ?? []).every((p) => lu.includes(p.toLowerCase())) &&
        (lecture === "juste" ||
          (!VERBE_DE_GAIN.test(phrase) &&
            (CAS.test(phrase) ||
              nombresComptes(phrase).some((n) => n.unite === "" && quantites.includes(n.nombre)))))
      );
    });
}

type Compte = ReturnType<typeof nombresComptes>[number];

const pareil = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/**
 * Le nombre vient-il de l'exemple : la même valeur, ou la somme, la différence ou le produit de deux
 * de ses nombres. Une quantité nue (cellule) vaut la même quantité suivie d'un nom que l'exemple
 * compte. Un pourcentage ne se calcule pas : il doit être écrit dans l'exemple.
 */
function vientDeLExemple(x: Compte, exemple: ReadonlyArray<Compte>, texte: string): boolean {
  const nomme =
    x.mot === "" || new RegExp(`(?<![\\p{L}])${x.mot}[sx]?(?![\\p{L}])`, "iu").test(texte);
  if (x.unite === "" && !nomme) return false;
  /** `a` est de la même sorte que `x` : même unité ; sans unité, même nom ou quantité nue. */
  const meme = (a: Compte) =>
    a.unite === x.unite && (x.unite !== "" || x.mot === "" || a.mot === "" || a.mot === x.mot);
  if (exemple.some((a) => meme(a) && pareil(a.nombre, x.nombre))) return true;
  if (x.unite === "%") return false;
  return exemple.some((a, i) =>
    exemple.some((b, j) => {
      if (i === j || !meme(a)) return false;
      if (meme(b) && pareil(a.nombre + b.nombre, x.nombre)) return true;
      if (meme(b) && pareil(Math.abs(a.nombre - b.nombre), x.nombre)) return true;
      // Produit : un montant par une quantité, ou deux quantités.
      return (x.unite === "" ? meme(b) : b.unite === "") && pareil(a.nombre * b.nombre, x.nombre);
    }),
  );
}

/** Le segment `k` est-il le commentaire, tout entier tiré de l'exemple, du tableau qui le précède ? */
function commenteLeTableau(
  segments: ReadonlyArray<string>,
  hypotheses: ReadonlyArray<boolean>,
  k: number,
  editeurs: ReadonlyArray<string | null | undefined>,
): boolean {
  const segment = segments[k] ?? "";
  const paragraphe = /^\s*<p(?:\s[^>]*)?>[\s\S]*?<\/p>/i.exec(segment)?.[0];
  if (!hypotheses[k - 1] || paragraphe === undefined) return false;
  // Rien d'écrit entre la fin du tableau et ce paragraphe, ni après lui dans le même segment.
  const avant = segments[k - 1] ?? "";
  const finDuTableau = avant.toLowerCase().lastIndexOf("</table>");
  if (finDuTableau < 0 || texteDe(avant.slice(finDuTableau)) !== "") return false;
  if (texteDe(segment.slice(paragraphe.length)) !== "") return false;
  const texte = texteDe(paragraphe).normalize("NFKC");
  let debut = k - 1;
  while (debut > 0 && hypotheses[debut - 1]) debut -= 1;
  const html = segments.slice(debut, k).join("");
  const tableau = lireTableau(html);
  if (
    refuseLAdmission(paragraphe, editeurs) ||
    HORS_CALCUL.test(texte) ||
    NOM_PROPRE.test(tableau === null ? texte : masquerLibellesCites(texte, tableau)) ||
    ATTRIBUE.test(texte) ||
    naturesSensibles(texte).some((n) => n !== "chiffre") ||
    nombresDe(texte).some((n) => n.annee)
  ) {
    return false;
  }
  const sources = segments
    .slice(debut, k)
    .filter((s) => !refuseLAdmission(s, editeurs))
    .map((s) => texteDe(s).normalize("NFKC"));
  const exemple = sources.flatMap((s) => nombresComptes(s));
  const ecrit = sources.join(" ");
  if (!parleDesCas(texte, ecrit, quantitesDuTableau(html), tableau)) return false;
  const nombres = nombresComptes(texte).filter((n) => n.notable);
  return (
    nombres.length > 0 &&
    nombres.every((n) =>
      n.valeur.startsWith("txt:")
        ? exemple.some((a) => a.valeur === n.valeur)
        : vientDeLExemple(n, exemple, ecrit),
    )
  );
}

/**
 * Les montants de `texte` écrits dans une cellule du tableau d'exemple de cette section : les seuls
 * qu'une phrase lue dans le tableau peut redire.
 */
export function calculesDeLExemple(segments: ReadonlyArray<string>, texte: string): Set<string> {
  const bloc = marquerBlocsHypotheses(segments).flatMap((h, k) => (h ? [segments[k]!] : []));
  const tableau = lireTableau(bloc.join(""));
  if (tableau === null) return new Set();
  const cellules = new Set(
    tableau.lignes.flatMap((l) =>
      l.cellules.flatMap((c) =>
        c !== null && c.unite.includes("€") ? [`${Math.abs(c.valeur)}|${c.unite}`] : [],
      ),
    ),
  );
  return new Set(
    nombresComptes(texte)
      .map((n) => n.valeur)
      .filter((v) => cellules.has(v)),
  );
}

/**
 * LA règle des blocs d'exemple, partagée par le rédacteur, la réparation, le vérificateur, le
 * contrôle des chiffres dans les extraits et B03 : le bloc d'hypothèses, plus le seul paragraphe
 * qui commente son tableau.
 */
export function marquerBlocsExemple(
  segments: ReadonlyArray<string>,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): boolean[] {
  const hypotheses = marquerBlocsHypotheses(segments);
  return hypotheses.map((h, k) => h || commenteLeTableau(segments, hypotheses, k, editeurs));
}
