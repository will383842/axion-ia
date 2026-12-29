// « Mes entreprises en cours » : les trois dernières déclarations (même lecture que l'ancien accueil), la
// façade aux initiales, le nom, l'état en mot (la phrase de l'accueil actuel, jours restants compris). Serveur.
import { Bloc } from "../blocs/Bloc";
import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type EntrepriseEnCours = { id: string; nom: string; etat: string };

export function EntreprisesEnCours({
  entreprises,
  hrefToutes,
  aDejaDeclare = false,
}: {
  entreprises: readonly EntrepriseEnCours[];
  hrefToutes: string;
  /** Des entreprises déclarées, mais plus aucune en cours. */
  aDejaDeclare?: boolean;
}) {
  return (
    <div className="mt-3.5">
      <Bloc fond="blanc">
        <h2 className="font-extrabold">{T.entreprisesTitre}</h2>
        {entreprises.length === 0 ? (
          <p className="leading-relaxed">
            {aDejaDeclare ? T.entreprisesAucuneEnCours : T.entreprisesVide}
          </p>
        ) : (
          <ul className="grid gap-3 min-[1100px]:grid-cols-3">
            {entreprises.map((e) => (
              <li key={e.id} className="bg-sand flex min-w-0 items-start gap-3 rounded-2xl p-3">
                <Facade initiales={initiales(e.nom)} />
                <div className="min-w-0">
                  <p className="font-extrabold break-words">{e.nom}</p>
                  <p>{e.etat}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <a
          href={hrefToutes}
          className="text-terracotta-deep inline-flex min-h-[48px] items-center self-start font-bold underline underline-offset-4"
        >
          {T.voirToutes} →
        </a>
      </Bloc>
    </div>
  );
}
