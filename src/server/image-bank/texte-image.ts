import transcriptions from "@/content/galerie/textes-des-images.json";
import { forbiddenClaimsFor } from "@/server/image-bank/utils/forbidden-claims";

/**
 * Texte GRAVÉ dans les images de la galerie, lu à l'œil et versionné par slug public
 * (`src/content/galerie/textes-des-images.json`). Lu À L'AFFICHAGE : rien n'est écrit en base.
 * Une image sans texte, ou qui ne porte que le nom de la marque, n'a pas d'entrée : aucun bloc sur sa page.
 */
export interface TranscriptionImage {
  slug: string;
  /** Un bloc de sens par ligne (titre, encadré, étape), dans l'ordre de lecture. */
  lignes: ReadonlyArray<string>;
  /** Le visuel annonce un résultat, un chiffre, un prix ou un délai : la page ne recopie pas son texte. */
  promesse?: boolean;
  /** Texte entièrement en anglais : la page le dit aux lecteurs d'écran (attribut `lang`). */
  langue?: string;
}

export interface TexteImage {
  lignes: ReadonlyArray<string>;
  langue?: string;
}

/** Table par slug. Refuse un slug en double, une entrée sans texte et une ligne vide : une erreur de saisie se voit. */
export function indexer(
  liste: ReadonlyArray<TranscriptionImage>,
): ReadonlyMap<string, TranscriptionImage> {
  const table = new Map<string, TranscriptionImage>();
  for (const e of liste) {
    if (table.has(e.slug)) throw new Error(`transcription en double : ${e.slug}`);
    if (e.lignes.length === 0 || e.lignes.some((l) => l.trim() === ""))
      throw new Error(`transcription vide : ${e.slug}`);
    table.set(e.slug, e);
  }
  return table;
}

const PAR_SLUG = indexer(transcriptions);

/**
 * Pour le texte de la base, que personne n'a relu : en plus de la liste partagée, tout nombre (hors année)
 * et tout mot de promesse l'écartent. Volontairement large : dans le doute, rien n'est recopié.
 */
const PROMESSE_NON_RELUE =
  /(?<!\d)(?!20\d\d(?!\d))\d|(?<!\p{L})(?:ETI(?!\p{L})|ROI(?!\p{L})|z[ée]ro(?!\p{L})|garanti|guarantee|offert|gratuit|gain|gagn|rentab|certifi|qualiopi|diagnostic|international)/iu;

/**
 * Texte de l'image : le fichier versionné d'abord, puis le champ `embeddedText` de la base.
 * `null` s'il n'y a rien, ou si le visuel porte une promesse.
 */
export function texteDeLImage(fiche: {
  slug: string;
  embeddedText?: string | null;
}): TexteImage | null {
  const e = PAR_SLUG.get(fiche.slug);
  if (e) {
    if (e.promesse) return null;
    return { lignes: e.lignes, ...(e.langue ? { langue: e.langue } : {}) };
  }
  const lignes = (fiche.embeddedText ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lignes.length === 0) return null;
  const tout = lignes.join(" ");
  const promesse =
    forbiddenClaimsFor("embeddedText", { slug: fiche.slug }).test(tout) ||
    PROMESSE_NON_RELUE.test(tout);
  return promesse ? null : { lignes };
}

const net = (texte: string) =>
  ` ${texte
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** `null` si les autres textes de la page disent déjà tout : un bloc qui ne fait que répéter la description n'apprend rien. */
export function sansRepetition(
  texte: TexteImage | null,
  dejaDit: ReadonlyArray<string | null | undefined>,
): TexteImage | null {
  if (!texte) return null;
  const page = dejaDit.map((t) => net(t ?? ""));
  const nouveau = texte.lignes.some(
    (l) => !/^Axion-IA(?:\.com)?$/.test(l) && !page.some((t) => t.includes(net(l))),
  );
  return nouveau ? texte : null;
}

/**
 * Fiche dont `embeddedText` (propriété `text` du JSON-LD) dit la même chose que le bloc affiché :
 * vide dès que `texteDeLImage` ne rend rien.
 */
export function avecTexteImage<T extends { slug: string; embeddedText: string | null }>(
  fiche: T,
): T {
  return { ...fiche, embeddedText: texteDeLImage(fiche)?.lignes.join("\n") ?? null };
}
