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
  sansColonnesCitees,
  type TableauLu,
} from "./lecture-tableau";
import { naturesSensibles, porteUnPrixMaison } from "./natures-sensibles";
import { marquerBlocsHypotheses, nombresDe, nombresSitues, type NombreTrouve } from "./nombres";
import { estPhraseStricte, sansMarques } from "./phrase-stricte-tableau";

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
  /(?<![\p{L}])(?:vous|votre|vos|nous|notre|nos|clients?|chez|garant\p{L}*|promet\p{L}*|promess\p{L}*|assur\p{L}*|certain\p{L}*|à coup sûr|toujours|forcément|(?:un|une|cet|cette) (?:atelier|entreprise|pme|tpe|artisan|dirigeante?|usineur)|\p{L}+(?:ra|ront|rez|rons))(?![\p{L}])/iu;
/** Mot à majuscule ailleurs qu'en tête de phrase : un nom propre possible. */
const NOM_PROPRE = /[^.!?…\s]\s+\p{Lu}\p{Ll}/u;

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
/** La phrase lit le tableau : d'où vient l'écart, ou ce qu'il reste à faire. */
const LECTURE =
  /(?<![\p{L}])(?:écarts?|différence|vient|viennent|provient|proviennent|s['’]explique|reste (?:à|encore)|restent (?:à|encore))(?![\p{L}])/iu;
/** Hors des libellés cités : « Reste à encaisser » nomme une ligne, ce n'est pas une lecture. */
const estUneLecture = (texte: string): boolean => LECTURE.test(texte.replace(/«[^«»]*»/gu, "« »"));
/** La phrase nomme un cas : une série, un lot, une quantité. */
const CAS = /(?<![\p{L}])(?:séries?|lots?|quantités?)(?![\p{L}])/iu;

/**
 * La phrase sans les libellés du tableau recopiés entre « » : « saisie préparée par l'IA » y est le
 * nom d'une colonne, ni un nom propre ni un résultat prêté à l'outil.
 */
function sansLibellesCites(texte: string, tableau: TableauLu | null): string {
  // Seulement dans une phrase de lecture : la forme stricte reste tenue mot pour mot.
  if (tableau === null || !estUneLecture(texte)) return texte;
  const libelles = new Set(
    [...tableau.colonnes, ...tableau.lignes.map((l) => l.nom)].map((l) => l.toLowerCase()),
  );
  return texte.replace(/«\s*([^«»]*?)\s*»/gu, (cite, libelle: string) =>
    libelles.has(libelle.toLowerCase()) ? "« »" : cite,
  );
}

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
      const sansCites = sansLibellesCites(phrase, tableau);
      const sujet =
        tableau !== null && lecture === "juste"
          ? sansColonnesCitees(sansCites, tableau)
          : sansCites;
      return (
        lecture !== "faux" &&
        !GENERALITE.test(phrase) &&
        !SUJET_OUTIL.test(sujet) &&
        !NOM_D_OFFRE.test(phrase) &&
        (phrase.match(PERIODICITE) ?? []).every((p) => lu.includes(p.toLowerCase())) &&
        (lecture === "juste" ||
          (!VERBE_DE_GAIN.test(phrase) &&
            (CAS.test(phrase) ||
              estUneLecture(phrase) ||
              nombresComptes(phrase).some((n) => n.unite === "" && quantites.includes(n.nombre)))))
      );
    });
}

type Compte = ReturnType<typeof nombresComptes>[number];

const pareil = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** `a / b`, arrondi à la précision à laquelle `x` est écrit. */
function estLeQuotient(x: number, a: number, b: number): boolean {
  if (b === 0) return false;
  const pas = 10 ** (String(x).split(".")[1]?.length ?? 0);
  return pareil(Math.round((a / b) * pas) / pas, x);
}

/**
 * Le nombre vient-il de l'exemple : la même valeur, ou la somme, la différence, le produit ou le
 * quotient arrondi de deux de ses nombres. Une quantité nue (cellule) vaut la même quantité suivie d'un nom que l'exemple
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
      if (i === j) return false;
      if (meme(a) && meme(b) && pareil(a.nombre + b.nombre, x.nombre)) return true;
      if (meme(a) && meme(b) && pareil(Math.abs(a.nombre - b.nombre), x.nombre)) return true;
      // Quotient : un montant par une quantité, ou deux nombres de même unité (un décompte).
      const divisible =
        x.unite === "" ? b.unite === a.unite : a.unite === x.unite && b.unite === "";
      if (divisible && estLeQuotient(x.nombre, a.nombre, b.nombre)) return true;
      if (!meme(a)) return false;
      // Produit : un montant par une quantité, ou deux quantités.
      return (x.unite === "" ? meme(b) : b.unite === "") && pareil(a.nombre * b.nombre, x.nombre);
    }),
  );
}

/** Le segment `k` est-il le commentaire du tableau qui le précède : tiré de l'exemple, ou strict ? */
function commenteLeTableau(
  segments: ReadonlyArray<string>,
  hypotheses: ReadonlyArray<boolean>,
  k: number,
  editeurs: ReadonlyArray<string | null | undefined>,
): boolean {
  const segment = sansMarques(segments[k] ?? "");
  const paragraphe = /^\s*<p(?:\s[^>]*)?>[\s\S]*?<\/p>/i.exec(segment)?.[0];
  if (!hypotheses[k - 1] || paragraphe === undefined) return false;
  // Rien d'écrit entre la fin du tableau et ce paragraphe, ni après lui dans le même segment.
  const avant = sansMarques(segments[k - 1] ?? "");
  const finDuTableau = avant.toLowerCase().lastIndexOf("</table>");
  if (finDuTableau < 0 || texteDe(avant.slice(finDuTableau)) !== "") return false;
  if (texteDe(segment.slice(paragraphe.length)) !== "") return false;
  // Tout autre commentaire, autour du paragraphe ou dedans, reste du texte caché.
  if (avant.slice(finDuTableau).includes("<!--") || segment.includes("<!--")) return false;
  let debut = k - 1;
  while (debut > 0 && hypotheses[debut - 1]) debut -= 1;
  const bloc = segments.slice(debut, k);
  return (
    commentaireTireDeLExemple(bloc, paragraphe, editeurs) ||
    phraseStricteAdmise(bloc.join(""), paragraphe, editeurs)
  );
}

/** « Chiffre d'affaires » qui nomme la LIGNE citée ; sa parenthèse finale reste contrôlée. */
const LIGNE_CHIFFRE_D_AFFAIRES =
  /(?<=(?<!\p{L})la ligne\s*[«"]\s*)chiffre d['’‘]affaires(?: annuel| mensuel|, première année|, années suivantes)?(?=\s*(?:\([^()«»"]*\)\s*)?[»"])/giu;

/**
 * La phrase stricte : mêmes gardes sur le paragraphe entier, sauf « indique », verbe permis, et
 * « Chiffre d'affaires » en libellé de ligne cité, qui n'est pas un résultat annoncé.
 */
function phraseStricteAdmise(
  html: string,
  paragraphe: string,
  editeurs: ReadonlyArray<string | null | undefined>,
): boolean {
  if (!estPhraseStricte(paragraphe, html)) return false;
  const garde = paragraphe.replace(
    /(?<!\p{L})indique(?=(?:\s|&nbsp;|<\/?[a-z]+>)*[+\-−–]?\d)/giu,
    "donne",
  );
  const texte = texteDe(garde).normalize("NFKC");
  return (
    !refuseLAdmission(garde, editeurs) &&
    !HORS_CALCUL.test(texte) &&
    !ATTRIBUE.test(texte) &&
    !naturesSensibles(texte.replace(LIGNE_CHIFFRE_D_AFFAIRES, "")).some((n) => n !== "chiffre")
  );
}

/** Le contrôle d'un commentaire libre : chacun de ses nombres vient de l'exemple. */
function commentaireTireDeLExemple(
  bloc: ReadonlyArray<string>,
  paragraphe: string,
  editeurs: ReadonlyArray<string | null | undefined>,
): boolean {
  const texte = texteDe(paragraphe).normalize("NFKC");
  if (
    refuseLAdmission(paragraphe, editeurs) ||
    HORS_CALCUL.test(texte) ||
    NOM_PROPRE.test(sansLibellesCites(texte, lireTableau(bloc.join("")))) ||
    ATTRIBUE.test(texte) ||
    naturesSensibles(texte).some((n) => n !== "chiffre") ||
    nombresDe(texte).some((n) => n.annee)
  ) {
    return false;
  }
  const sources = bloc
    .filter((s) => !refuseLAdmission(s, editeurs))
    .map((s) => texteDe(s).normalize("NFKC"));
  const exemple = sources.flatMap((s) => nombresComptes(s));
  const ecrit = sources.join(" ");
  const html = bloc.join("");
  if (!parleDesCas(texte, ecrit, quantitesDuTableau(html), lireTableau(html))) return false;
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
