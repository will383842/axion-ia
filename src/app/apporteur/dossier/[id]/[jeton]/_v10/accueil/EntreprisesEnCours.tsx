// « Mes entreprises en cours » : les trois dernières déclarations (même lecture que l'ancien accueil),
// pastille d'initiales, nom, état en mot (« Réservée jusqu'au … », jamais un décompte). Serveur.
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { PastilleInitiales } from "../blocs/PastilleInitiales";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export type EntrepriseEnCours = { id: string; nom: string; etat: string };

export function EntreprisesEnCours({
  entreprises,
  hrefToutes,
  prochainRdv = null,
}: {
  entreprises: readonly EntrepriseEnCours[];
  hrefToutes: string;
  /** « Prochain rendez-vous : [entreprise], le [date] » : la phrase de l'ancien accueil, déjà composée. */
  prochainRdv?: string | null;
}) {
  return (
    <section className="mt-8">
      <EnTeteSection titre={T.entreprisesTitre} />
      {entreprises.length === 0 ? (
        <p className="mt-3 text-[18px] leading-relaxed">{T.entreprisesVide}</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {entreprises.map((e) => (
            <li key={e.id}>
              <Carte className="flex min-w-0 items-center gap-4 p-4! md:p-4!">
                <PastilleInitiales nom={e.nom} />
                <div className="min-w-0">
                  <p className="text-[18px] font-bold break-words">{e.nom}</p>
                  <p className="text-fg-soft text-[18px]">{e.etat}</p>
                </div>
              </Carte>
            </li>
          ))}
        </ul>
      )}
      {prochainRdv ? (
        <p className="mt-3 text-[18px]" data-prochain-rdv="">
          {prochainRdv}
        </p>
      ) : null}
      <a
        href={hrefToutes}
        className="text-terracotta-deep focus-visible:outline-terracotta mt-3 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {T.voirToutes} →
      </a>
    </section>
  );
}
