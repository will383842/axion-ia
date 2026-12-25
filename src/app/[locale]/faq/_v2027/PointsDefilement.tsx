/**
 * Points d'avancement sous une rangée qui défile au téléphone (maquettes 24-faq et 26-aiact), sans JavaScript : un point
 * par carte, le premier marqué. Décoratifs (`aria-hidden`) ; cachés dès 768 px (règle CSS).
 * Écart connu : le point actif ne suit pas le défilement.
 */
export function PointsDefilement({
  n,
  forme = "rond",
}: {
  n: number;
  /** « rond » : points (hub) ; « pilule » : le point actif s'allonge (page AI Act). */
  forme?: "rond" | "pilule";
}) {
  return (
    <div className={forme === "pilule" ? "fq-pts fq-pts--pilule" : "fq-pts"} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i === 0 ? "on" : undefined} />
      ))}
    </div>
  );
}
