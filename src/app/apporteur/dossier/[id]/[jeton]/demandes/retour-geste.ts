// Un geste sur les demandes ne doit jamais échouer sans le dire. Les actions reviennent à la page avec
// `?geste=<code>` (liste FERMÉE, jamais un texte libre) et, pour un geste sur une demande, `?demande=<uuid>`.

export const CODES_GESTE = [
  "geste_refuse",
  "essai_refuse",
  "geste_indisponible",
  "geste_emprunt",
  "rappel_enregistre",
  "rappel_echec",
] as const;
export type CodeGeste = (typeof CODES_GESTE)[number];

export const estCodeGeste = (v: string): v is CodeGeste =>
  (CODES_GESTE as readonly string[]).includes(v);

const SEGMENT = /^[A-Za-z0-9_-]{1,100}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ancre du message de la case de rappel, près de la case. */
export const ANCRE_RETOUR_RAPPEL = "retour-rappel";

/**
 * Après une réussite : la page SANS `?geste=`, pour qu'un ancien message d'échec ne reste pas à côté du geste
 * enregistré. `null` si le lien reçu n'a pas la forme d'un lien.
 */
export function adresseApresReussite(id: string, jeton: string, demandeId: string): string | null {
  if (!SEGMENT.test(id) || !SEGMENT.test(jeton)) return null;
  const ancre = UUID.test(demandeId) ? `#demande-${demandeId}` : "";
  return `/apporteur/dossier/${id}/${jeton}/demandes${ancre}`;
}

/** Adresse de retour sur la page des demandes ; `null` si le lien reçu n'a pas la forme d'un lien. */
export function adresseRetourDemandes(
  id: string,
  jeton: string,
  geste: { code: CodeGeste; demandeId?: string },
): string | null {
  if (!SEGMENT.test(id) || !SEGMENT.test(jeton)) return null;
  const demandeId = geste.demandeId && UUID.test(geste.demandeId) ? geste.demandeId : null;
  const demande = demandeId ? `&demande=${demandeId}` : "";
  const ancre = demandeId ? `demande-${demandeId}` : ANCRE_RETOUR_RAPPEL;
  return `/apporteur/dossier/${id}/${jeton}/demandes?geste=${geste.code}${demande}#${ancre}`;
}
