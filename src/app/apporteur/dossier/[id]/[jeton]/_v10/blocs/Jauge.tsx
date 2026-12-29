/** La jauge ronde (jours restants, avancement) : un anneau et deux mots au centre. Serveur. */
const CIRCONFERENCE = 2 * Math.PI * 44;

export function Jauge({
  valeur,
  max,
  unite,
  libelle,
}: {
  valeur: number;
  max: number;
  /** Le mot sous le nombre (« jours »). */
  unite: string;
  /** La phrase complète lue par un lecteur d'écran. */
  libelle: string;
}) {
  const part = max > 0 ? Math.min(1, Math.max(0, valeur / max)) : 0;
  return (
    <span className="sb-jauge" role="img" aria-label={libelle}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" className="sb-jauge-piste" />
        {part > 0 ? (
          <circle
            cx="50"
            cy="50"
            r="44"
            className="sb-jauge-arc"
            strokeDasharray={`${Math.round(part * CIRCONFERENCE)} ${Math.ceil(CIRCONFERENCE)}`}
          />
        ) : null}
      </svg>
      <span aria-hidden="true">
        <b>{valeur}</b>
        <span>{unite}</span>
      </span>
    </span>
  );
}
