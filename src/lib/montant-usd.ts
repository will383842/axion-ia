/** Montant en dollars écrit à la française : « 0,00 $ », jamais « $0.00 ». */
export function montantUsd(montant: number, decimales = 2): string {
  const n = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(montant);
  return `${n}\u00a0$`;
}
