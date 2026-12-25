// Bornes de la semaine affichée à l'accueil. Module PUR (aucun import).

/** Lundi et dimanche (« AAAA-MM-JJ ») de la semaine qui contient `jour`. Pur. */
export function bornesSemaine(jour: string): { debut: string; fin: string } {
  const d = new Date(`${jour}T00:00:00.000Z`);
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  const lundi = new Date(d);
  lundi.setUTCDate(d.getUTCDate() - decalage);
  const dimanche = new Date(lundi);
  dimanche.setUTCDate(lundi.getUTCDate() + 6);
  return {
    debut: lundi.toISOString().slice(0, 10),
    fin: dimanche.toISOString().slice(0, 10),
  };
}
