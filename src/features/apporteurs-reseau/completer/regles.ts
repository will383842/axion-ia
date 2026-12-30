/**
 * « Compléter une entreprise » : la liste FERMÉE de ce qui peut être proposé, et la forme de chaque valeur.
 * Une information sur l'ENTREPRISE, jamais sur une personne : aucun champ de nom, de fonction, d'e-mail ni
 * de texte libre ; une civilité, un « à l'attention de » ou une page personnelle est refusé. Un nom seul
 * écrit dans une ville ou une adresse ne se détecte pas : la validation en console reste le dernier filtre.
 */

import { checkSiretFormat } from "@/lib/siret";

export const TYPES_COMPLEMENT = [
  "telephone",
  "adresse",
  "code_postal",
  "ville",
  "page_linkedin",
] as const;

export type TypeComplement = (typeof TYPES_COMPLEMENT)[number];

export const LIBELLE_TYPE_COMPLEMENT: Record<TypeComplement, string> = {
  telephone: "Téléphone",
  adresse: "Adresse",
  code_postal: "Code postal",
  ville: "Ville",
  page_linkedin: "Page LinkedIn de l'entreprise",
};

/**
 * L'adresse, le code postal, la ville et le téléphone décrivent un ÉTABLISSEMENT : quand la
 * présentation en a un, ils partent avec SON siret (le CRM ne cherche alors que lui), jamais rabattus
 * sur le siren. La page LinkedIn est celle de l'entreprise. `siretPresente` : `undefined` = aucune
 * ligne d'établissement.
 *
 * Rend le siret à joindre ; `undefined` : aucun (siren seul) ; `null` : établissement invalide ou
 * d'une autre entreprise, la ligne reste au site.
 */
export function siretDuComplement(
  type: string,
  siretPresente: string | undefined,
  siren: string,
): string | null | undefined {
  if (type === "page_linkedin" || siretPresente === undefined) return undefined;
  const valide = /^\d{14}$/.test(siretPresente) && checkSiretFormat(siretPresente).ok;
  return valide && siretPresente.startsWith(siren) ? siretPresente : null;
}

/** Seule réponse du CRM qui dit que la valeur est rangée dans une fiche. */
export const estRange = (resultat: string | null): boolean =>
  resultat?.startsWith("entreprise_rapprochee:") ?? false;

/** Longueur maximale de l'adresse de page envoyée au CRM, une fois encodée. */
export const PAGE_LINKEDIN_MAX = 150;

/** « Aucune fiche » mémorisé par le CRM : motif et numéro de l'essai (`motif`, `motif:2`, `motif:3`). */
export function lireSansFiche(
  resultat: string | null,
): { motif: "entreprise_inconnue" | "fiche_a_la_corbeille"; essai: number } | null {
  const m = /^(entreprise_inconnue|fiche_a_la_corbeille)(?::([23]))?$/.exec(resultat ?? "");
  return m
    ? { motif: m[1] as "entreprise_inconnue" | "fiche_a_la_corbeille", essai: Number(m[2] ?? 1) }
    : null;
}

export type Complement =
  { ok: true; type: TypeComplement; valeur: string } | { ok: false; message: string };

const CARACTERE_INTERDIT = /[\p{Cc}\p{Cf}@<>]/u;
/** Une lettre d'un autre alphabet imite une lettre latine et passe sous les filtres. */
const LETTRE_NON_LATINE = /(?!\p{Script=Latin})\p{L}/u;
const DEBUT = "(?:^|[^\\p{L}])";
/** Une apostrophe ne termine pas un titre : « Saint-M'Hervé » est une commune. */
const FIN = "(?![\\p{L}'’])";
/** Titre porté par une personne. Admis seulement dans un nom de voie (« rue du Docteur Roux »). */
const TITRE =
  "(?:mm?|mr|mrs|mmes?|mlles?|messieurs|mesdames|mesdemoiselles|monsieur|madame|mademoiselle|dr|docteur|pr|professeur|me|ma[iî]tre|pr[ée]sident(?:e)?)";
/** Ce qui introduit un destinataire ou une fonction. */
const DESTINATAIRE =
  "(?:c[/ ]o|a[/ ]s|s[/ ]c|chez|att|attn|[àa] l['’ ]?(?:attention|att)|contact|g[ée]rant(?:e)?|directeur|directrice|responsable|dirigeant(?:e)?)";
const TYPE_DE_VOIE =
  "(?:rue|ruelle|avenue|av|boulevard|bd|bld|blvd|chemin|ch|route|rte|place|pl|all[ée]es?|impasse|cours?|quai|square|passage|parvis|esplanade|faubourg|fbg|mont[ée]e|sentier|voie|promenade|rond[- ]point|villa|cit[ée]|porte|pont|lotissement|domaine|ferme|lieu[- ]dit|hameau|le bourg|zone|za|zac|zi|zae|parc|p[ôo]le|technop[ôo]le|r[ée]sidence|immeuble|b[âa]t(?:iment)?|centre|espace|bp|cs|rn|rd)";
const PERSONNE = new RegExp(`${DEBUT}(?:${TITRE}|${DESTINATAIRE})${FIN}`, "iu");
const VOIE = new RegExp(`${DEBUT}${TYPE_DE_VOIE}${FIN}`, "iu");
/** L'adresse commence par un numéro ou par la voie, jamais par un nom ; chaque partie aussi. */
const DEBUT_DE_PARTIE = new RegExp(
  `^(?:\\d|(?:grande?|petite?|ancienne?|vieille|vieux) |${TYPE_DE_VOIE}${FIN}|[ée]tage|[ée]tg|rdc|rez|porte|esc|escalier|entr[ée]e|bureau \\d|local \\d|lot \\d)`,
  "iu",
);
/** Les voies qui portent un nom de personne ; ni « porte », ni « résidence », ni « BP ». */
const VOIE_NOMMEE =
  "(?:rue|ruelle|avenue|av|boulevard|bd|bld|blvd|chemin|ch|route|rte|place|pl|all[ée]es?|impasse|cours|quai|square|passage|esplanade|promenade|rond[- ]point)";
const TITRE_DANS_LA_VOIE = new RegExp(
  `(${DEBUT}${VOIE_NOMMEE}\\.? (?:du |de la |des |de )?)${TITRE}${FIN}`,
  "giu",
);
/** Un numéro de téléphone ou une adresse de page n'a rien à faire dans une adresse postale. */
const TELEPHONE = /(?:0|33)[^\p{L}\d]*[1-9](?:[^\p{L}\d]*\d){8}(?!\d)/u;
/** Abréviations et initiales : le point qui les suit ne sépare rien (« av. Foch », « rue J. Moulin »). */
const ABREGE =
  "(?:\\p{L}|av|bd|bld|blvd|ch|rte|pl|fbg|b[âa]t|bt|st|ste|r[ée]s|imm|esc|[ée]t|apt|imp|all|sq|prom|mte|fg|dr|pr|prof|gal|g[ée]n|mal|mar[ée]chal|cdt|cne|col|cap|lt|sgt|abb[ée]|chan|alex|cl|fr|jos|ph|vict|lieut|mar|mgr|pdt|pr[ée]s|pt|act|art|comm|ind|z[ai]|zac|zae)";
/**
 * Tout ce qui sépare deux parties : ponctuation, barre, parenthèse, puce, « + », un tiret précédé
 * d'une espace, un point suivi d'une espace hors abréviation.
 */
const SEPARATEUR = new RegExp(
  `[,;:/|()+\\\\•·]| [-–—] | [-–—](?=\\p{L})|(?<!(?:^|[^\\p{L}])${ABREGE})\\. `,
  "iu",
);
const LIEN = /https?:|www\.|linkedin|\/in\/|\.(?:com|fr|net|org|eu)(?![\p{L}])/iu;

const adresseSansPersonne = (v: string): boolean =>
  VOIE.test(v) &&
  v
    .split(SEPARATEUR)
    .map((partie) => partie.trim())
    .every((partie) => partie === "" || DEBUT_DE_PARTIE.test(partie)) &&
  !PERSONNE.test(v.replace(TITRE_DANS_LA_VOIE, "$1")) &&
  !TELEPHONE.test(v) &&
  !LIEN.test(v);

/** Le nom de la page dans l'adresse LinkedIn, décodé : ni « / », ni « .. » (retour vers une page personnelle). */
function pageEntreprise(brut: string): string | null {
  try {
    const nom = decodeURIComponent(brut);
    return /^[\p{L}\p{N}][\p{L}\p{N}_&'’.-]{0,99}$/u.test(nom) && !nom.includes("..") ? nom : null;
  } catch {
    return null;
  }
}

const refus = (message: string): Complement => ({ ok: false, message });

export function normaliserComplement(type: string, brut: string): Complement {
  const t = TYPES_COMPLEMENT.find((x) => x === type);
  if (!t) return refus("Ce type d'information n'est pas accepté.");
  const texte = brut.normalize("NFKC").trim();
  if (!texte) return refus("La valeur est vide.");
  if (
    texte.length > (t === "page_linkedin" ? 1000 : 300) ||
    CARACTERE_INTERDIT.test(texte) ||
    LETTRE_NON_LATINE.test(texte)
  )
    return refus("La valeur contient des caractères non acceptés.");
  const valeur = texte.replace(/\s+/g, " ");
  const ok = (v: string): Complement => ({ ok: true, type: t, valeur: v });
  switch (t) {
    case "telephone": {
      const n = valeur.replace(/[ .()-]/g, "").replace(/^(?:\+33|0033)0?/, "0");
      return /^0[1-9]\d{8}$/.test(n)
        ? ok(`+33${n.slice(1)}`)
        : refus("Indiquez un numéro de téléphone français.");
    }
    case "code_postal":
      return /^(?:0[1-9]|[1-8]\d|9[0-8])\d{3}$/.test(valeur)
        ? ok(valeur)
        : refus("Le code postal compte 5 chiffres.");
    case "ville":
      return valeur.length <= 100 &&
        /^\p{L}[\p{L}\p{M} '’.-]*(?: cedex(?: \d{1,2})?)?$/iu.test(valeur) &&
        !PERSONNE.test(valeur)
        ? ok(valeur)
        : refus("Indiquez seulement le nom de la ville.");
    case "adresse":
      return valeur.length <= 200 && adresseSansPersonne(valeur)
        ? ok(valeur)
        : refus("Indiquez seulement l'adresse de l'entreprise (rue, avenue, zone…), sans nom.");
    case "page_linkedin": {
      const m =
        /^https:\/\/(?:www\.|fr\.)?linkedin\.com\/company\/([\p{L}\p{N}_%&'’.-]{1,900})\/?$/iu.exec(
          valeur,
        );
      const page = m ? pageEntreprise(m[1]!) : null;
      // `encodeURIComponent` laisse l'apostrophe telle quelle.
      const url = page
        ? `https://www.linkedin.com/company/${encodeURIComponent(page).replace(/'/g, "%27")}`
        : null;
      if (url && url.length > PAGE_LINKEDIN_MAX)
        return refus(
          `Cette adresse de page est trop longue (${PAGE_LINKEDIN_MAX} signes au plus une fois encodée).`,
        );
      return url
        ? ok(url)
        : refus(
            "Indiquez la page de l'entreprise (https://www.linkedin.com/company/…), pas celle d'une personne.",
          );
    }
  }
}
