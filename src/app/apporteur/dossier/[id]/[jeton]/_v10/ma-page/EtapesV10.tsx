import { etapeCourante, type EtatMaPage } from "../../ma-page/EtapesMaPage";
import { TEXTES_MA_PAGE_V2 as T } from "../../ma-page/textes-v2";
import { Icone, type NomIcone } from "../icones";

/** Une icône par étape : photo, quelques lignes, aperçu, envoi. */
const ICONES = ["photo", "fiche", "recherche", "partager"] as const satisfies readonly NomIcone[];

/**
 * Les 4 étapes de « Ma page web » au style B, posées dans un bloc sombre. Mêmes libellés, même état et mêmes repères
 * que `EtapesMaPage` (qui reste celui de l'espace actuel et de la console). Au téléphone, le mot de chaque étape est lu
 * mais non affiché. Serveur.
 */
export function EtapesV10({ etat }: { etat: EtatMaPage }) {
  const courante = etapeCourante(etat);
  return (
    <ol className="grid w-full grid-cols-4 gap-2" data-etapes-ma-page={etat}>
      {T.etapes.map((libelle, i) => {
        const n = i + 1;
        const fait = n < courante;
        const enCours = n === courante;
        return (
          <li
            key={libelle}
            aria-current={enCours ? "step" : undefined}
            data-etape={n}
            data-etape-etat={fait ? "fait" : enCours ? "en-cours" : "a-venir"}
            className="flex min-w-0 flex-col items-center gap-1 text-center text-[18px] font-bold"
          >
            <span
              aria-hidden="true"
              className={`flex h-12 w-full max-w-24 items-center justify-center rounded-2xl ${
                enCours
                  ? "text-ink bg-[var(--color-pep-safran)]"
                  : fait
                    ? "text-ink bg-[var(--color-pep-vert-light)]"
                    : "text-mocha-fg-muted bg-white/10"
              }`}
            >
              <Icone nom={fait ? "coche" : ICONES[i]!} taille={24} />
            </span>
            <span className="max-sm:sr-only">{libelle}</span>
          </li>
        );
      })}
    </ol>
  );
}
