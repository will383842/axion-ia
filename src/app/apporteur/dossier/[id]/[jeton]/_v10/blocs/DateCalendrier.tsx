/** Une date en feuille de calendrier. Lue dans l'ordre : « au plus tard 10 janvier 2027 ». Serveur. */
export function DateCalendrier({
  entete,
  jour,
  mois,
  ton = "brique",
  petite = false,
}: {
  entete: string;
  jour: string | number;
  mois: string;
  ton?: "brique" | "vert" | "safran";
  petite?: boolean;
}) {
  return (
    <span className="sb-date" data-ton={ton} data-petite={petite || undefined}>
      <span className="sb-date-entete">{entete}</span> <span className="sb-date-jour">{jour}</span>{" "}
      <span className="sb-date-mois">{mois}</span>
    </span>
  );
}
