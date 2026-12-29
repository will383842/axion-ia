/**
 * « Mes échanges » (V4-09) : ses seules lignes, de la plus récente, sans aucun nombre. Le filtre est un
 * simple lien, appliqué côté serveur ; le détail s'ouvre sans JavaScript. Serveur.
 */

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { Bloc } from "../blocs/Bloc";
import { Chevron } from "../blocs/Chevron";
import { BoiteAuxLettres, Bulles } from "../blocs/dessins";
import { EtatVide } from "../blocs/EtatVide";
import { lireOnglets } from "../entreprises/lire-onglets";
import { OngletsEntreprises } from "../entreprises/OngletsEntreprises";
import { cheminEchanges } from "./demande";
import { dateEchange, lireEchanges, type Echange, type GenreEchange } from "./echanges";
import { TEXTES_CADRE } from "../textes-v10/cadre";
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

const MOIS_PARIS = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const COURT = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "Europe/Paris" });
const JOUR = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "Europe/Paris" });
/** Les blocs de mois, en couleurs qui alternent (maquette B 2). */
const FONDS = ["peche", "pechevif", "jaune"] as const;

/** Un bloc par mois, de la plus récente ; l'ordre des lignes est celui reçu. */
function Fil({ echanges }: { echanges: Echange[] }) {
  const mois = new Map<string, Echange[]>();
  for (const e of echanges) {
    const cle = MOIS_PARIS.format(e.le);
    mois.set(cle, [...(mois.get(cle) ?? []), e]);
  }
  return (
    <div className="space-y-4">
      {[...mois].map(([cle, lignes], i) => (
        <Bloc key={cle} fond={FONDS[i % FONDS.length]!}>
          <h2 className="font-extrabold first-letter:uppercase">{cle}</h2>
          <ol className="space-y-2">
            {lignes.map((e) => (
              <li key={e.cle} data-fond="blanc" className="rounded-2xl [overflow-wrap:anywhere]">
                <details>
                  <summary
                    className={`flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-2 text-[18px] [&::-webkit-details-marker]:hidden ${ANNEAU}`}
                  >
                    <span className="flex w-12 shrink-0 flex-col items-center leading-tight">
                      <span className="text-[22px] font-extrabold">{JOUR.format(e.le)}</span>
                      <span className="text-fg-soft">{COURT.format(e.le)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{dateEchange(e.le)}</span>
                      <span className="text-fg block font-bold">{e.entreprise}</span>
                      <span className="text-fg-soft block">{e.titre}</span>
                    </span>
                    <Chevron />
                  </summary>
                  <p className="text-fg-soft px-3 pb-3 text-[18px]">{e.detail}</p>
                </details>
              </li>
            ))}
          </ol>
        </Bloc>
      ))}
    </div>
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
      bandeau={{ decor: <Bulles className="sb-decor sb-decor-bandeau" /> }}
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
              <EtatVide
                icone="entreprises"
                dessin={<BoiteAuxLettres />}
                phrase={T.vide}
                {...(contexte.mode === "apporteur"
                  ? {
                      action: {
                        href: `${lienOnglet(contexte, "/entreprises")}#declarer`,
                        libelle: TEXTES_CADRE.declarer,
                      },
                    }
                  : {})}
              />
            ) : (
              <Fil echanges={montres} />
            )}
          </>
        )}
      </div>
    </EspaceCadre>
  );
}
