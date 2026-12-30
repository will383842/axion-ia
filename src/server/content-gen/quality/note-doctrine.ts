import {
  phrasesDe,
  pointsNonForcables,
  sansAccents,
  type PointNonForcable,
} from "@/server/content-gen/quality/refus-non-forcables";
import type {
  DoctrineCheckResult,
  DoctrineViolation,
} from "@/server/content-gen/quality/doctrine-check";
import {
  estMontantAffichable,
  estSeuilGarantieJourneeIA,
} from "@/server/content-gen/quality/price-gate";

/** Offres qu'Axion-IA.com vend : un prix annoncé pour l'une d'elles se lit comme le sien. */
const OFFRE_IA =
  /\b(?:audits?|formations?|coachings?)\b|\b(?:accompagnements?|ateliers?|interventions?|diagnostics?|journees?|missions?|prestations?|offres?|forfaits?|automatisations?|conferences?|seminaires?|programmes?)\b.*\b(?:ia|intelligence artificielle)\b/;
/** Offres de la maison citées sans « IA » : le mot de prix, « HT » ou l'article les désigne. */
const OFFRE_SANS_IA =
  /\b(?:accompagnements?|automatisations?|mises? en place)\b[^,;]*?\b(?:coute(?:nt)?|(?:est|sont) facture(?:e|s|es)?|demarre\w*|a partir de|ht|ttc|tarifs?)\b/;
const OFFRE_COURANTE =
  /\b(?:ateliers?|interventions?|forfaits?|missions?|prestations?|programmes?|conferences?|diagnostics?|seminaires?|offres?)\b/;
const OFFRE_COURANTE_DESIGNEE =
  /\b(?:notre|nos)\s+(?:ateliers?|interventions?|forfaits?)\b|\bl'(?:atelier|intervention)\s+(?:coute|demarre|est (?:facture|propose|a)e?)\b/;
/** Une phrase qui continue la précédente : « Il coûte… », « Le prix est de… », « Comptez… ». */
const SUITE =
  /^(?:comptez|a partir de|(?:ils?|elles?|cela|ca|celui-ci|celle-ci|le tout)\s+(?:vous\s+)?(?:coute(?:nt)?|revient|demarre\w*|commence\w*|(?:est|sont) (?:facture|propose|a)(?:e|s|es)?)|(?:(?:le|les|son|leur)\s+)?(?:prix|tarifs?|couts?)\s*(?:est|sont|demarre\w*|commence\w*|:))(?!\w)/;
/** « Tarif : 3 500 € HT », « Prix : 3 500 € HT » : un prix affiché sans dire de quoi. */
const PRIX_NU = /^(?:tarifs?|prix)\s*(?:[:;=]|a partir de|des\b)/;
/** « Budget : 3 500 € HT », « Dès 900 € HT par mois » : même chose, si « HT » le confirme. */
const PRIX_NU_HT = /^(?:(?:investissement|budget)\s*[:;=]|(?:a partir de|des)\s+\d).*\bht\b/;
/** « 3 500 € HT pour deux jours. » : un montant nu se lit avec l'intertitre qui nomme l'offre. */
const MONTANT_EN_TETE =
  /^(?:(?:environ|entre|de)\s+)?\d[\d\s.,]*k?\s*(?:(?:€\s*)?(?:a|et|-|–)\s*\d[\d\s.,]*k?\s*)?(?:€|euros?\b|eur\b)(?!\s*(?:de\s|d'))/;
/** Après une question, ces sujets-là parlent encore du prix demandé. */
const SUJET_DE_REPONSE =
  /^une?\s+(?:budget|enveloppe|journee|demi-journee|seance|session|investissement|forfait|tarif|prix)\b/;
/** « Contrairement aux agences, », « sous le marché » : le tiers sert à comparer, le prix est le nôtre. */
const COMPARAISON =
  /\b(?:contrairement a(?:ux?)?|a la difference d(?:es?|u)|par rapport a(?:ux?)?|face a(?:ux?)?|moins (?:cher(?:e|s|es)? )?qu[e']|(?:en )?dessous d(?:es?|u)|sous|sans)(?:\s|(?<='))[^,;:.]*/g;
/** Le prix est celui d'un autre, ou d'un exemple annoncé comme tel. */
const TIERS =
  /\b(?:prestataires?|cabinets?|consultants?|agences?|concurrents?|confreres?|fournisseurs?|editeurs?|organismes?|marches?|exemples?|imagin(?:ons|ez)|suppos(?:ons|ez))\b|\b(?:logiciels?|outils?|abonnements?|licences?)\s+(?:[\w-]+\s+)?(?:d'|de\s+)/;
/** Gain, perte, sanction : un montant, pas un prix, sauf si un mot de prix l'accompagne. */
const PAS_UN_PRIX =
  /\b(?:economi|gagn|gain|recuper|rapport(?:e|er|ent)\b|perd|perte|amende|sanction|chiffres? d'affaires|subvention|salaire|marge)/;
const MOT_DE_PRIX =
  /\b(?:ht|ttc|prix|tarifs?|cout\w*|comptez|devis|factur(?:e|ons|ee|ees)|a partir de|demarre\w*)\b/;
const MONTANT = /(\d[\d\s.]{0,14}(?:,\d{1,2})?)\s*(k)?\s*(?:€|euros?\b|eur\b)/g;

/** Un montant hors grille est-il écrit ici ? Les chiffres collés (« 3500 € ») comptent aussi. */
function citeUnMontantHorsGrille(phrase: string): boolean {
  return [...phrase.matchAll(MONTANT)].some((trouve) => {
    const [ecrit, nombre = "", milliers] = trouve;
    if (estSeuilGarantieJourneeIA(phrase, trouve.index, ecrit)) return false;
    const valeur = Number(
      nombre
        .replace(/\s/g, "")
        .replace(/\.(?=\d{3})/g, "")
        .replace(",", "."),
    );
    return !estMontantAffichable(milliers ? valeur * 1000 : valeur);
  });
}

function nommeUneOffre(t: string): boolean {
  return (
    OFFRE_IA.test(t) ||
    OFFRE_SANS_IA.test(t) ||
    (OFFRE_COURANTE.test(t) && /\bht\b/.test(t)) ||
    OFFRE_COURANTE_DESIGNEE.test(t)
  );
}

function prixDUneOffre(phrase: string, precedente: string): boolean {
  if (!citeUnMontantHorsGrille(phrase)) return false;
  // « Combien coûte un audit ? » « 3 500 €. » : la réponse se lit avec sa question.
  // « Nous réalisons un audit IA. Il coûte 3 500 €. » : le prix se lit avec l'offre nommée avant.
  const suite =
    (SUITE.test(phrase) || MONTANT_EN_TETE.test(phrase)) &&
    !nommeUneOffre(phrase) &&
    nommeUneOffre(`${precedente} ${phrase}`);
  // « Un artisan facture 80 €. » après une question : une phrase qui a son propre sujet.
  const reponse =
    precedente.endsWith("?") &&
    (!/^une?\s/.test(phrase) || /\bht\b/.test(phrase) || SUJET_DE_REPONSE.test(phrase));
  const t = reponse || suite ? `${precedente} ${phrase}` : phrase;
  if (TIERS.test(t.replace(COMPARAISON, " "))) return false;
  if (PAS_UN_PRIX.test(t) && !MOT_DE_PRIX.test(t)) return false;
  return nommeUneOffre(t) || PRIX_NU.test(phrase) || PRIX_NU_HT.test(phrase);
}

/** Tous les textes de la sortie, dans l'ordre (corps, FAQ, encadrés…). */
function textes(valeur: unknown): string[] {
  if (typeof valeur === "string") return [valeur];
  if (valeur === null || typeof valeur !== "object") return [];
  const { bodyText, ...reste } = valeur as Record<string, unknown>;
  // `bodyText` recopie le corps en collant l'intertitre à la phrase suivante : le HTML suffit.
  const corpsHtml = typeof reste.bodyHtml === "string" && reste.bodyHtml.trim() !== "";
  return Object.values(corpsHtml ? reste : { ...reste, bodyText }).flatMap(textes);
}

/** Une ligne de tableau se lit d'un bloc, avec la ligne d'en-tête si elle ne nomme pas l'offre. */
function lignesDeTableaux(html: string): string[] {
  return [...html.matchAll(/<table\b[\s\S]*?<\/table\s*>/gi)].flatMap(([table]) => {
    const lignes = [...table.matchAll(/<tr\b[\s\S]*?<\/tr\s*>/gi)].map(([ligne]) =>
      phrasesDe(ligne.replace(/<\/t[dh]\s*>/gi, " ; ")).join(" "),
    );
    return lignes.flatMap((l, i) => (i === 0 ? [l] : [l, `${lignes[0]} ${l}`]));
  });
}

function annonceLePrixDUneOffre(sortie: unknown): boolean {
  const tous = textes(sortie);
  const phrases = tous.flatMap(phrasesDe).map(sansAccents);
  return (
    phrases.some((p, i) => prixDUneOffre(p, phrases[i - 1] ?? "")) ||
    tous.flatMap(lignesDeTableaux).some((l) => prixDUneOffre(sansAccents(l), ""))
  );
}

/** « 3500 € » → « 3 500 € » : la recherche des prix de la maison ne lit pas quatre chiffres collés. */
function espacerMontants(valeur: unknown): unknown {
  if (typeof valeur === "string") {
    return valeur.replace(
      /(?<![\d.,])(\d{1,3})(\d{3})(?=(?:,\d{1,2})?\s*(?:€|euros?\b|eur\b))/gi,
      "$1 $2",
    );
  }
  if (Array.isArray(valeur)) return valeur.map(espacerMontants);
  if (valeur === null || typeof valeur !== "object") return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, espacerMontants(v)]));
}

/** Pourquoi la note perd ses 30 points : une seule cause par appel, dans l'ordre des contrôles. */
export type CausePerteDoctrine =
  | { readonly genre: "sans-detail" }
  | { readonly genre: "regles"; readonly violations: ReadonlyArray<DoctrineViolation> }
  | { readonly genre: "prix-offre"; readonly violations: ReadonlyArray<DoctrineViolation> }
  | { readonly genre: "point-non-forcable"; readonly points: ReadonlyArray<PointNonForcable> };

/** `null` = la note n'est pas pénalisée. Sert aussi à dire la cause au dépôt (affichage). */
export function causePerteDoctrine(
  contentType: string,
  sortie: unknown,
  doctrine: Pick<DoctrineCheckResult, "passed" | "blockingViolations">,
): CausePerteDoctrine | null {
  if (doctrine.passed) return null;
  const violations = doctrine.blockingViolations;
  if (violations.length === 0) return { genre: "sans-detail" };
  const regles = violations.filter((v) => !v.pattern.startsWith("prix-non-SSOT:"));
  if (regles.length > 0) return { genre: "regles", violations: regles };
  if (annonceLePrixDUneOffre(sortie)) return { genre: "prix-offre", violations };
  const points = pointsNonForcables(contentType, espacerMontants(sortie));
  return points.length === 0 ? null : { genre: "point-non-forcable", points };
}

/**
 * La doctrine est-elle respectée, pour la NOTE de qualité ?
 *
 * `checkDoctrine` signale tout montant en euros hors grille, y compris celui d'un exemple
 * (« un plat vendu 9,80 € »). Compté tel quel, il retire 30 points et sort l'article de Google.
 * Ici, un montant ne pénalise que s'il est présenté comme un prix de la maison, ou comme celui
 * d'une offre qu'elle vend sans qu'un tiers soit nommé. Toute autre violation bloquante
 * (financement, SIREN, phrase interdite…) pénalise toujours.
 *
 * Plus sévère que `pointsNonForcables` exprès : là-bas on demande « un humain peut-il passer
 * outre ? », ici « le prix a-t-il l'air d'être le nôtre ? ». Un doute ne coûte que la note.
 */
export function doctrinePasseePourLaNote(
  contentType: string,
  sortie: unknown,
  doctrine: Pick<DoctrineCheckResult, "passed" | "blockingViolations">,
): boolean {
  return causePerteDoctrine(contentType, sortie, doctrine) === null;
}
