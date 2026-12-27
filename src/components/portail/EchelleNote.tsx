import type { LierErreur } from "./erreur-champ";

/**
 * Ce que montrent les notes de 1 à 5 des avis (`SatisfactionPortailForm`, `SatisfactionV2PortailForm`).
 * Page actuelle : une étoile dessinée (et non le caractère « ★ »). Portail 2027 (`.esp`) : la case chiffrée de la
 * maquette et les deux bouts de l'échelle ; c'est `public/refonte/pages/portail.css` qui échange les deux.
 * Le nom lu par les lecteurs d'écran reste celui du bouton (`aria-label`).
 */
function SigneNote({ valeur }: { valeur: number }): React.ReactElement {
  return (
    <>
      <svg
        className="note-etoile mx-auto h-5 w-5"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z" />
      </svg>
      <span className="note-chiffre hidden" aria-hidden="true">
        {valeur}
      </span>
    </>
  );
}

function BoutsEchelle(): React.ReactElement {
  return (
    <p className="rate-e hidden" data-bouts-echelle="">
      <span>Pas du tout satisfait</span>
      <span>Très satisfait</span>
    </p>
  );
}

/** Les cinq notes, communes aux deux formulaires d'avis. `nom` + « 4 sur 5 » = le nom lu de chaque bouton. */
export function EchelleNote({
  libelle,
  nom,
  valeur,
  onChange,
  desactive,
  erreur,
}: {
  libelle: string;
  nom: string;
  valeur: number | null | undefined;
  onChange: (v: number) => void;
  desactive: boolean;
  /** Attributs du groupe quand il est en faute (`lier` de `useErreurChamp`). */
  erreur?: ReturnType<LierErreur>;
}): React.ReactElement {
  return (
    <>
      <fieldset aria-label={libelle} className="note-r flex gap-1" {...erreur}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            disabled={desactive}
            aria-label={`${nom} ${v} sur 5`}
            aria-pressed={valeur === v}
            className={
              "h-8 w-8 rounded text-xl transition-colors " +
              (valeur && v <= valeur ? "text-amber-500" : "text-border-field hover:text-amber-400")
            }
          >
            <SigneNote valeur={v} />
          </button>
        ))}
      </fieldset>
      <BoutsEchelle />
    </>
  );
}
