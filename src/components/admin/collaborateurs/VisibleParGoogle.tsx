/** Bloc « Visible par Google ? » (PUB-2), juste au-dessus du bouton de mise en ligne. Composant serveur. */
import type { VisibiliteGoogle } from "@/lib/equipe/donnees/visibilite-google";

export function VisibleParGoogle({ visibilite }: { visibilite: VisibiliteGoogle }) {
  return (
    <section aria-label="Visible par Google" className="space-y-1">
      <h3 className="font-semibold">Visible par Google ?</h3>
      {visibilite.visible ? (
        <p>Cette page sera visible par Google : oui.</p>
      ) : (
        <>
          <p>Cette page sera visible par Google : non. Pourquoi :</p>
          <ul className="list-disc pl-5">
            {visibilite.raisons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p>
            Vous pouvez quand même la mettre en ligne : elle sera visible sur le site, mais pas dans
            Google.
          </p>
        </>
      )}
    </section>
  );
}
