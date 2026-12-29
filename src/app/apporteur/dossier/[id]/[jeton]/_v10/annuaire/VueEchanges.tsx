/**
 * « Mes échanges » (V4-09) : ses seules lignes, de la plus récente, sans aucun nombre. Le filtre est un
 * simple lien, appliqué côté serveur ; le détail s'ouvre sans JavaScript. Serveur.
 */

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import type { ContexteEspace } from "../../_vues/contexte";
import { Carte } from "../blocs/Carte";
import { EtatVide } from "../blocs/EtatVide";
import { lireOnglets } from "../entreprises/lire-onglets";
import { OngletsEntreprises } from "../entreprises/OngletsEntreprises";
import { cheminEchanges } from "./demande";
import { dateEchange, lireEchanges, type Echange, type GenreEchange } from "./echanges";
import { TEXTES_ECHANGES as T } from "./textes-echanges";

const ANNEAU =
  "focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Toute autre valeur que les deux genres ne filtre rien. */
const genreDepuis = (brut: string | undefined): GenreEchange | null =>
  brut === "declarations" || brut === "informations" ? brut : null;

function Filtre({ chemin, actif }: { chemin: string; actif: GenreEchange | null }) {
  return (
    <nav aria-label={T.etiquetteFiltre}>
      <ul className="flex flex-wrap gap-2">
        {([null, "declarations", "informations"] as const).map((g) => (
          <li key={g ?? "tout"}>
            <a
              href={g ? `${chemin}?afficher=${g}` : chemin}
              aria-current={g === actif ? "true" : undefined}
              className={`inline-flex min-h-[48px] items-center rounded-full border-2 px-5 text-[18px] font-bold ${ANNEAU} ${
                g === actif
                  ? "bg-terracotta-deep border-terracotta-deep text-paper"
                  : "border-border-strong bg-paper text-fg"
              }`}
            >
              {T.filtres[g ?? "tout"]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Fil({ echanges }: { echanges: Echange[] }) {
  return (
    <ol className="space-y-3">
      {echanges.map((e) => (
        <li key={e.cle}>
          <Carte className="[overflow-wrap:anywhere]">
            <details>
              <summary className={`min-h-[48px] cursor-pointer rounded-xl text-[18px] ${ANNEAU}`}>
                <span className="inline-block max-w-[calc(100%-1.75rem)] align-top">
                  <span className="text-fg-soft block">{dateEchange(e.le)}</span>
                  <span className="text-fg block font-bold">{e.titre}</span>
                  <span className="text-fg block">{e.entreprise}</span>
                </span>
              </summary>
              <p className="text-fg-soft mt-2 text-[18px]">{e.detail}</p>
            </details>
          </Carte>
        </li>
      ))}
    </ol>
  );
}

export async function VueEchanges({
  dossier,
  contexte,
  jeton,
  afficher,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  jeton: string;
  /** `?afficher=` brut. */
  afficher?: string | undefined;
}): Promise<React.JSX.Element> {
  const genre = genreDepuis(afficher);
  const onglets = await lireOnglets(dossier, contexte);
  const chemin = cheminEchanges(dossier.id, jeton);
  // Une panne de lecture ne casse pas la page ; rien de la personne ne part au journal.
  const tous = await lireEchanges(dossier.id).catch(() => null);
  const montres = tous?.filter((e) => !genre || e.genre === genre);
  return (
    <EspaceCadre
      actif="entreprises"
      base={contexte.base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={T.titre}
      sousTitre={T.sousTitre}
    >
      <div className="mt-4 space-y-4" data-vue-b="">
        <OngletsEntreprises contexte={contexte} actif="echanges" {...onglets} />
        {!montres ? (
          <p role="alert" className="bg-sand text-fg rounded-2xl px-4 py-3 text-[18px] font-bold">
            {T.panne}
          </p>
        ) : (
          <>
            <Filtre chemin={chemin} actif={genre} />
            {montres.length === 0 ? (
              <EtatVide icone="entreprises" phrase={T.vide} />
            ) : (
              <Fil echanges={montres} />
            )}
          </>
        )}
      </div>
    </EspaceCadre>
  );
}
