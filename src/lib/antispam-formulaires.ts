// Avis clients et demandes de tournage reçus sans vérification anti-spam aboutie : ils sont
// enregistrés, et la marque vit dans la colonne `source` (aucune colonne nouvelle).

const SUFFIXE = "-non-verifie";

export const marquerSource = (source: string, verifie: boolean): string =>
  verifie ? source : `${source}${SUFFIXE}`;

export const estSourceNonVerifiee = (source: string | null | undefined): boolean =>
  source?.endsWith(SUFFIXE) ?? false;

export const sourceSansMarque = (source: string): string =>
  estSourceNonVerifiee(source) ? source.slice(0, -SUFFIXE.length) : source;

/** Ajouté aux notes d'un avis quand la photo n'a pas été gardée. */
export const NOTE_PHOTO_ECARTEE =
  "Photo non enregistrée (envois sans vérification anti-spam) : à redemander.";
