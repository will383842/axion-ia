/**
 * Date de mise à jour visible et discrète (audit 2026-12). Composant serveur, aucun JS.
 * La date affichée DOIT être celle du `dateModified` JSON-LD de la même page : le
 * parent lui passe la même valeur ISO.
 */
export function DateMiseAJour({ iso, locale }: { iso: string; locale: string }) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const fr = locale === "fr";
  const texte = d.toLocaleDateString(fr ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <p className="text-fg-muted shrink-0 text-xs">
      {fr ? "Mis à jour le " : "Updated "}
      <time dateTime={d.toISOString().slice(0, 10)}>{texte}</time>
    </p>
  );
}
