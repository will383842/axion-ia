// « Mes entreprises en cours » : les trois dernières déclarations (même lecture que l'ancien accueil), la
// façade aux initiales, le nom, l'état en mot (la phrase de l'accueil actuel, jours restants compris). Serveur.
import { ETAPES_VENTE, type EtapeVente } from "@/features/apporteurs-reseau/etape-vente";

import { Bloc } from "../blocs/Bloc";
import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_ENTREPRISES as TE } from "../textes-v10/entreprises";

/** Le chemin d'une vente : des points, pleins jusqu'à l'étape atteinte ; l'étape est aussi écrite (lecteur d'écran). */
function Chemin({ etape }: { etape: EtapeVente }) {
  const ici = ETAPES_VENTE.indexOf(etape);
  return (
    <div data-chemin={etape} className="flex items-center gap-1">
      <span className="sr-only">{TE.etapes[etape]}</span>
      {ETAPES_VENTE.map((e, i) => (
        <span
          key={e}
          aria-hidden="true"
          className={`h-3 flex-1 rounded-full ${i < ici ? "bg-[var(--color-pep-vert)]" : i === ici ? "bg-[var(--color-pep-safran)]" : "bg-paper"}`}
        />
      ))}
    </div>
  );
}

export type EntrepriseEnCours = {
  id: string;
  nom: string;
  etat: string;
  /** L'étape atteinte, lue du serveur : le chemin de la vente. */
  etape?: EtapeVente | null | undefined;
  /** Jours restants pour le rendez-vous, lus du serveur. */
  jours?: number | null | undefined;
};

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
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
            {entreprises.map((e) => (
              <li key={e.id} className="bg-sand grid min-w-0 content-start gap-2 rounded-2xl p-3">
                <Facade initiales={initiales(e.nom)} />
                <p className="font-extrabold break-words">{e.nom}</p>
                {e.jours != null && e.jours > 0 ? (
                  <span aria-hidden="true" data-jours="" className="sb-jours">
                    <b>{e.jours}</b>
                    {TE.jours(e.jours)}
                  </span>
                ) : null}
                <p>{e.etat}</p>
                {e.etape ? <Chemin etape={e.etape} /> : null}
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
