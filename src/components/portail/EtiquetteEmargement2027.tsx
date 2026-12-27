/**
 * Étiquette d'état de chaque demi-journée, maquette 2027 de l'émargement. AFFICHAGE seulement : l'état vient de la page.
 * Dessinée par la page (serveur) et posée telle quelle par `EmargementForm` : elle ne pèse pas dans le JavaScript.
 * Icônes : sprite du châssis.
 */
import type { CreneauAffiche } from "./EmargementForm";

const ETIQUETTES: Record<CreneauAffiche["etat"], { ton: string; icone: string; libelle: string }> =
  {
    deja_signe: { ton: "ok", icone: "ok", libelle: "Signée" },
    signable: { ton: "att", icone: "clock", libelle: "À signer" },
    clos: { ton: "att", icone: "lock", libelle: "Fermée" },
    pas_encore_commence: { ton: "neu", icone: "info", libelle: "Pas encore commencé" },
  };

export function etiqueter2027(creneau: CreneauAffiche): CreneauAffiche {
  const { ton, icone, libelle } = ETIQUETTES[creneau.etat];
  return {
    ...creneau,
    etiquette: (
      <span className={`tag ${ton}`}>
        <svg className="i" aria-hidden="true" focusable="false">
          <use href={`#i-${icone}`} />
        </svg>
        {libelle}
      </span>
    ),
    ...(creneau.etat === "clos"
      ? {
          precision: (
            <p className="text-sm text-gray-600">
              Cette demi-journée est terminée. Écrivez-nous pour la régulariser.
            </p>
          ),
        }
      : {}),
  };
}
