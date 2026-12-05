// Libellé « Prénom I. » d'un auteur d'avis (fichier PUR, L13).
// L'initiale est stockée AVEC son point (« F. ») ; ajouter un second point donnait « Test5 F.. ».

export function libelleAuteur(
  prenom: string | null | undefined,
  initiale: string | null | undefined,
): string {
  const i = (initiale ?? "").trim().replace(/\.+$/, "");
  const p = (prenom ?? "").trim();
  const fin = i ? `${i}.` : "";
  return [p || "—", fin].filter(Boolean).join(" ");
}
