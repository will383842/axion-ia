// Mise en page du prénom de l'image de partage : le plus gros possible, lisible en miniature.
/** Corps du prénom : le plus gros possible dans 500 px, jamais sous 72 px ; coupé au tiret s'il est très long. */
export function miseEnPagePrenom(prenom: string): { lignes: string[]; corps: number } {
  const lignes = prenom.length > 11 && prenom.includes("-") ? decouperAuTiret(prenom) : [prenom];
  const plusLongue = Math.max(...lignes.map((l) => l.length), 1);
  const corps = Math.max(72, Math.min(150, Math.floor(500 / (plusLongue * 0.56))));
  return { lignes, corps };
}

function decouperAuTiret(prenom: string): string[] {
  const milieu = prenom.length / 2;
  let coupe = -1;
  prenom.split("").forEach((c, i) => {
    if (c === "-" && (coupe === -1 || Math.abs(i - milieu) < Math.abs(coupe - milieu))) coupe = i;
  });
  return coupe === -1 ? [prenom] : [prenom.slice(0, coupe + 1), prenom.slice(coupe + 1)];
}
