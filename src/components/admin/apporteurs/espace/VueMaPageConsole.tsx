// « Ma page web » en LECTURE SEULE, pour la console : l'état de la page (étapes et pastille), la photo si elle est
// validée, et l'aperçu complet de la page (console « Collaborateurs », pleine largeur), ou la page publique si elle
// est en ligne. Aucun jeton, aucune action.

import { SITE_URL } from "@/lib/site-url";
import {
  lirePageEquipeDeLApporteur,
  type PageEquipeDeLApporteur,
} from "@/features/apporteurs-reseau/page-equipe-console";

import {
  EtapesMaPage,
  type EtatMaPage,
} from "@/app/apporteur/dossier/[id]/[jeton]/ma-page/EtapesMaPage";

const LIEN =
  "bg-terracotta-deep inline-flex min-h-[48px] items-center rounded-xl px-5 text-[17px] font-bold text-white";

/** L'état de la fiche (console) ramené aux états affichés à l'apporteur. */
export function etatConsoleVersAffiche(etat: PageEquipeDeLApporteur["etat"]): EtatMaPage {
  switch (etat) {
    case "en_ligne":
      return "en-ligne";
    case "en_relecture":
      return "relecture";
    case "apercu_personne":
      return "apercu";
    default:
      return "a-faire";
  }
}

export async function VueMaPageConsole({
  dossierId,
  base,
}: {
  dossierId: string;
  /** `/fr/<adminPrefix>/apporteurs/<id>/espace`. */
  base: string;
}): Promise<React.JSX.Element> {
  const page = await lirePageEquipeDeLApporteur(dossierId).catch(() => null);
  const etat = etatConsoleVersAffiche(page?.etat ?? "aucune");
  const consoleRacine = base.replace(/\/apporteurs\/[^/]+\/espace$/, "");
  const apercu = page?.membreId ? `${consoleRacine}/collaborateurs/${page.membreId}/apercu` : null;
  const publique =
    page?.etat === "en_ligne" && page.slug
      ? `${SITE_URL.replace(/\/+$/, "")}/fr/equipe/${page.slug}`
      : null;
  return (
    <div data-ma-page-console={etat}>
      <EtapesMaPage etat={etat} />
      {apercu ? (
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={apercu} className={LIEN} data-apercu-console="">
            Voir l&apos;aperçu de la page
          </a>
          {publique ? (
            <a
              href={publique}
              className="border-terracotta text-terracotta-deep inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[17px] font-bold"
              target="_blank"
              rel="noopener"
            >
              Voir la page en ligne
            </a>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-[17px]">Pas encore de page : rien à montrer pour le moment.</p>
      )}
      {page?.photo === "a_refaire" && page.motifPhoto ? (
        <p className="bg-sand mt-4 rounded-xl p-3 text-[17px]">
          Photo à refaire : {page.motifPhoto}
        </p>
      ) : null}
    </div>
  );
}
