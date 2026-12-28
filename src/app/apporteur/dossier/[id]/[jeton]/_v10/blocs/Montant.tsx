/**
 * Un montant à la taille de l’échelle. Le texte arrive DÉJÀ formaté, avec sa monnaie : aucun second
 * calcul ni format ici, pour que les écrans disent le même montant. Un seul `geant` par écran. Serveur.
 */
export function Montant({
  texte,
  unite,
  taille = "chiffre",
}: {
  texte: string;
  /** « HT » : écrit en petit, à côté. */
  unite?: string;
  taille?: "geant" | "chiffre";
}) {
  return (
    <span className="sb-montant" data-taille={taille}>
      {texte}
      {unite ? <small> {unite}</small> : null}
    </span>
  );
}
