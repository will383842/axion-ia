/** Centimes → « 1 234,56 € ». Module PUR (client et serveur). */
export function eurosFr(cents: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
}
