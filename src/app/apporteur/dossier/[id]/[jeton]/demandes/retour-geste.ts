// Un geste sur les demandes ne doit jamais échouer sans le dire. Les actions reviennent à la page avec
// `?geste=<code>` (liste FERMÉE, jamais un texte libre) et, pour un geste sur une demande, `?demande=<uuid>`.

export const CODES_GESTE = [
  "geste_refuse",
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

/** Ancre du message de la case de rappel, en haut de la liste. */
export const ANCRE_RETOUR_RAPPEL = "retour-rappel";

/** Adresse de retour sur la page des demandes ; `null` si le lien reçu n'a pas la forme d'un lien. */
export function adresseRetourDemandes(
  id: string,
  jeton: string,
  geste: { code: CodeGeste | null; demandeId?: string },
): string | null {
  if (!SEGMENT.test(id) || !SEGMENT.test(jeton)) return null;
  const demandeId = geste.demandeId && UUID.test(geste.demandeId) ? geste.demandeId : null;
  const params = [
    geste.code ? `geste=${geste.code}` : null,
    geste.code && demandeId ? `demande=${demandeId}` : null,
  ].filter(Boolean);
  const ancre = demandeId ? `#demande-${demandeId}` : geste.code ? `#${ANCRE_RETOUR_RAPPEL}` : "";
  return `/apporteur/dossier/${id}/${jeton}/demandes${params.length ? `?${params.join("&")}` : ""}${ancre}`;
}
