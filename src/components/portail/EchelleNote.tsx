/**
 * Ce que montrent les notes de 1 à 5 des avis (`SatisfactionPortailForm`, `SatisfactionV2PortailForm`).
 * Page actuelle : une étoile dessinée (et non le caractère « ★ »). Portail 2027 (`.esp`) : la case chiffrée de la
 * maquette et les deux bouts de l'échelle ; c'est `public/refonte/pages/portail.css` qui échange les deux.
 * Le nom lu par les lecteurs d'écran reste celui du bouton (`aria-label`).
 */
export function SigneNote({ valeur }: { valeur: number }): React.ReactElement {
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

export function BoutsEchelle(): React.ReactElement {
  return (
    <p className="rate-e hidden" data-bouts-echelle="">
      <span>Pas du tout satisfait</span>
      <span>Très satisfait</span>
    </p>
  );
}
