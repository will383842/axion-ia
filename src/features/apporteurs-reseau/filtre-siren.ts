// CRM5 : paramètre `?siren=` de la console des entreprises présentées.
// Une valeur unique de 9 chiffres exactement ; tout le reste est ignoré.

export interface FiltrePresentations {
  siren?: string;
}

export function lireSirenFiltre(valeur: unknown): string | undefined {
  return typeof valeur === "string" && /^\d{9}$/.test(valeur) ? valeur : undefined;
}
