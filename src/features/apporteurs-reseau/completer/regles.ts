/**
 * « Compléter une entreprise » : la liste FERMÉE de ce qui peut être proposé, et la forme de chaque valeur.
 * Une information sur l'ENTREPRISE, jamais sur une personne : aucun champ de nom, de fonction, d'e-mail ni
 * de texte libre ; une civilité, un « à l'attention de » ou une page personnelle est refusé. Un nom seul
 * écrit dans une ville ou une adresse ne se détecte pas : la validation en console reste le dernier filtre.
 */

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

export type Complement =
  { ok: true; type: TypeComplement; valeur: string } | { ok: false; message: string };

const CARACTERE_INTERDIT = /[\p{Cc}\p{Cf}@<>]/u;
/** Ce qui désigne une personne : civilité, destinataire, « chez M. ». */
const PERSONNE =
  /(^|[^\p{L}])(m\.|mr|mme|mlle|monsieur|madame|mademoiselle|dr|docteur|ma[iî]tre|c\/o|[àa] l['’]attention|attn)(?![\p{L}])/iu;
const VOIE =
  /(^|[^\p{L}])(rue|avenue|av\.|boulevard|bd|chemin|route|place|all[ée]e|impasse|cours|quai|square|passage|parvis|esplanade|faubourg|mont[ée]e|sentier|voie|lieu[- ]dit|hameau|zone|za|zac|zi|parc|p[ôo]le|r[ée]sidence|immeuble|b[âa]timent|centre|bp|cs|rn|rd)(?![\p{L}])/iu;

const refus = (message: string): Complement => ({ ok: false, message });

export function normaliserComplement(type: string, brut: string): Complement {
  const t = TYPES_COMPLEMENT.find((x) => x === type);
  if (!t) return refus("Ce type d'information n'est pas accepté.");
  const texte = brut.normalize("NFC").trim();
  if (!texte) return refus("La valeur est vide.");
  if (texte.length > 300 || CARACTERE_INTERDIT.test(texte))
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
      return /^\d{5}$/.test(valeur) ? ok(valeur) : refus("Le code postal compte 5 chiffres.");
    case "ville":
      return valeur.length <= 100 &&
        /^\p{L}[\p{L}\p{M} '’.-]*(?: cedex(?: \d{1,2})?)?$/iu.test(valeur) &&
        !PERSONNE.test(valeur)
        ? ok(valeur)
        : refus("Indiquez seulement le nom de la ville.");
    case "adresse":
      return valeur.length <= 200 && VOIE.test(valeur) && !PERSONNE.test(valeur)
        ? ok(valeur)
        : refus("Indiquez seulement l'adresse de l'entreprise (rue, avenue, zone…), sans nom.");
    case "page_linkedin": {
      const m =
        /^https:\/\/(?:www\.|fr\.)?linkedin\.com\/company\/([\p{L}\p{N}_%.-]{1,100})\/?$/iu.exec(
          valeur,
        );
      return m
        ? ok(`https://www.linkedin.com/company/${m[1]}`)
        : refus(
            "Indiquez la page de l'entreprise (https://www.linkedin.com/company/…), pas celle d'une personne.",
          );
    }
  }
}
