/** Bloc « Visible par Google ? » (PUB-2), juste au-dessus du bouton de mise en ligne. Composant serveur. */
import type { VisibiliteGoogle } from "@/lib/equipe/donnees/visibilite-google";

export function VisibleParGoogle({ visibilite }: { visibilite: VisibiliteGoogle }) {
  return (
    <section aria-label="Visible par Google" className="space-y-1">
      <h3 className="font-semibold">Visible par Google ?</h3>
      {visibilite.visible ? (
        <>
          <p>Cette page sera visible par Google : oui.</p>
          {visibilite.raisons.length > 0 ? (
            <>
              <p>À compléter (sans effet sur la visibilité) :</p>
              <ul className="list-disc pl-5">
                {visibilite.raisons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : (
        <>
          <p>
            {visibilite.sansPhoto
              ? "Publication impossible sans photo. Pourquoi :"
              : "Cette page sera visible par Google : non. Pourquoi :"}
          </p>
          <ul className="list-disc pl-5">
            {visibilite.raisons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
