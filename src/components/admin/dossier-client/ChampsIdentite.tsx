/**
 * Civilité, prénom et nom de famille d'une personne, tous facultatifs : ils servent à la salutation
 * des e-mails. Saisis à part, jamais déduits du nom complet.
 */
export function ChampsIdentite({
  champ,
  etiquette,
}: {
  champ: string;
  etiquette: string;
}): React.ReactElement {
  return (
    <>
      <label className={etiquette}>
        Civilité (facultatif)
        <select name="civilite" defaultValue="" className={champ}>
          <option value="">Non précisée</option>
          <option value="madame">Madame</option>
          <option value="monsieur">Monsieur</option>
        </select>
      </label>
      <label className={etiquette}>
        Prénom (facultatif)
        <input name="prenom" maxLength={80} className={champ} />
      </label>
      <label className={etiquette}>
        Nom de famille (facultatif)
        <input name="nomFamille" maxLength={80} className={champ} />
      </label>
    </>
  );
}
