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
  /** Le visuel annonce un résultat, un chiffre, un prix ou un délai : la page le cite, sans le prendre à son compte. */
  promesse?: boolean;
  /** Texte entièrement en anglais : la page le dit aux lecteurs d'écran (attribut `lang`). */
  langue?: string;
}

export interface TexteImage {
  lignes: ReadonlyArray<string>;
  promesse: boolean;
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

/** Texte de l'image : le fichier versionné d'abord, puis le champ `embeddedText` de la base ; `null` si rien. */
export function texteDeLImage(fiche: {
  slug: string;
  embeddedText?: string | null;
}): TexteImage | null {
  const e = PAR_SLUG.get(fiche.slug);
  if (e)
    return {
      lignes: e.lignes,
      promesse: e.promesse === true,
      ...(e.langue ? { langue: e.langue } : {}),
    };
  const lignes = (fiche.embeddedText ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lignes.length === 0) return null;
  return { lignes, promesse: aUnePromesse(fiche.slug, lignes.join(" ")) };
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

function aUnePromesse(slug: string, texte: string): boolean {
  return forbiddenClaimsFor("embeddedText", { slug }).test(texte);
}

/**
 * Fiche dont `embeddedText` (propriété `text` du JSON-LD) dit la même chose que le bloc affiché. Un visuel qui promet un
 * résultat n'y entre pas : les données structurées ne savent pas dire « cité du visuel ». Son texte reste dans la page.
 */
export function avecTexteImage<T extends { slug: string; embeddedText: string | null }>(
  fiche: T,
): T {
  const e = PAR_SLUG.get(fiche.slug);
  if (!e) return fiche;
  return { ...fiche, embeddedText: e.promesse ? null : e.lignes.join("\n") };
}
