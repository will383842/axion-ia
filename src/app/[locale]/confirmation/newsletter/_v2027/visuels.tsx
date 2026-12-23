/**
 * Visuel de « Confirmation de la lettre » v2027 : l'enveloppe de la lettre d'Axion-IA.com. Ouverte, la lettre dépasse
 * (à confirmer) ; cachetée d'une coche, le guide posé à côté (inscription confirmée) ; cachetée d'une croix (lien
 * invalide ou expiré). SVG en ligne, sans requête réseau ni JavaScript. Aucune couleur écrite ici : classes `cnl-s-*`
 * de `public/refonte/pages/confirmation-newsletter.css`. Décor : masqué aux lecteurs d'écran, le titre dit tout.
 */

export type EtatEnveloppe = "a-confirmer" | "reussi" | "erreur";

export function EnveloppeVisuel({ etat }: { etat: EtatEnveloppe }) {
  const ouverte = etat === "a-confirmer";
  return (
    <svg
      className="cnl-ill"
      viewBox="0 0 480 400"
      width="480"
      height="400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="480" height="400" className="cnl-s-fond" />
      <circle cx="74" cy="92" r="50" className="cnl-s-safran" />
      <path d="M0 330q110-40 230-16t250-26v112H0z" className="cnl-s-peche" />

      {/* Le cachet de la poste. */}
      <circle cx="400" cy="104" r="38" className="cnl-s-cachet" />
      <circle cx="400" cy="104" r="22" className="cnl-s-cachet" />
      <path
        d="M296 88q12-10 24 0t24 0 24 0M296 106q12-10 24 0t24 0 24 0M296 124q12-10 24 0t24 0 24 0"
        className="cnl-s-cachet"
      />

      {/* Le guide, posé derrière l'enveloppe une fois l'inscription confirmée. */}
      {etat === "reussi" ? (
        <g transform="translate(24 -34) rotate(9 372 220)">
          <rect x="318" y="150" width="108" height="146" rx="10" className="cnl-s-mocha" />
          <rect x="332" y="168" width="58" height="12" rx="6" className="cnl-s-safran" />
          <rect x="332" y="190" width="80" height="8" rx="4" className="cnl-s-ligne-claire" />
          <rect x="332" y="206" width="64" height="8" rx="4" className="cnl-s-ligne-claire" />
          <rect x="332" y="250" width="14" height="28" rx="4" className="cnl-s-mandarine" />
          <rect x="352" y="238" width="14" height="40" rx="4" className="cnl-s-blanc" />
          <rect x="372" y="226" width="14" height="52" rx="4" className="cnl-s-safran" />
        </g>
      ) : null}

      <g transform="rotate(-5 240 250)">
        <rect x="104" y="176" width="272" height="172" rx="18" className="cnl-s-ombre" />
        {ouverte ? <path d="M98 172L234 64l136 108z" className="cnl-s-rabat" /> : null}
        <rect x="98" y="166" width="272" height="172" rx="18" className="cnl-s-dos" />
        {ouverte ? (
          <g transform="rotate(3 234 190)">
            <rect x="132" y="84" width="204" height="210" rx="12" className="cnl-s-blanc" />
            <rect x="152" y="106" width="96" height="14" rx="7" className="cnl-s-brique" />
            <rect x="152" y="134" width="164" height="9" rx="4.5" className="cnl-s-ligne" />
            <rect x="152" y="152" width="132" height="9" rx="4.5" className="cnl-s-ligne" />
            <rect x="152" y="196" width="18" height="22" rx="5" className="cnl-s-safran" />
            <rect x="178" y="182" width="18" height="36" rx="5" className="cnl-s-mandarine" />
            <rect x="204" y="170" width="18" height="48" rx="5" className="cnl-s-brique" />
            <rect x="240" y="188" width="76" height="9" rx="4.5" className="cnl-s-ligne" />
            <rect x="240" y="206" width="54" height="9" rx="4.5" className="cnl-s-ligne" />
          </g>
        ) : null}
        <path
          d="M98 214l136 84 136-84v106a18 18 0 0 1-18 18H116a18 18 0 0 1-18-18z"
          className="cnl-s-poche"
        />
        <path d="M100 330l104-66M368 330l-104-66" className="cnl-s-pli" />
        {ouverte ? null : (
          <>
            <path
              d="M98 184a18 18 0 0 1 18-18h236a18 18 0 0 1 18 18L234 276z"
              className="cnl-s-rabat"
            />
            <circle
              cx="234"
              cy="270"
              r="34"
              className={etat === "reussi" ? "cnl-s-vert" : "cnl-s-framboise"}
            />
            {etat === "reussi" ? (
              <path d="M218 270l11 11 21-23" className="cnl-s-trait" />
            ) : (
              <path d="M222 258l24 24M246 258l-24 24" className="cnl-s-trait" />
            )}
          </>
        )}
      </g>
    </svg>
  );
}
