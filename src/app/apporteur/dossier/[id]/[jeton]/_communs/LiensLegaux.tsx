// Les liens légaux de l'espace privé d'un collaborateur : mentions légales, CGV, confidentialité.
// Composant SERVEUR, aucun JavaScript. Le même pour tous les collaborateurs : aucune donnée du dossier.
//
// ⛔ Sans fuite du lien personnel (verrouillé par `liens-legaux-sans-fuite.spec.tsx`) :
//  · les adresses sont FIXES, publiques, en `/fr/…` : jamais l'identifiant ni le jeton de l'espace ;
//  · `rel="noreferrer noopener"` + `referrerPolicy="no-referrer"` : la page légale s'ouvre SANS
//    `Referer`. Sans cela, `Referrer-Policy: same-origin` (posée sur l'espace par `next.config.ts`)
//    enverrait l'adresse complète de l'espace, jeton compris, à une page publique qui charge la
//    mesure d'audience (qui lit `document.referrer`) ;
//  · nouvel onglet : l'espace reste ouvert, et `noopener` coupe `window.opener`.
// Absent de la console d'administration (« voir l'espace ») : ses liens restent tous dans la console.
// Dans la coquille : sur les pages PERSONNELLES (avec un titre) seulement, jamais sur un écran neutre.

/** Les trois pages légales, dans l'ordre du pied de page du site. */
export const LIENS_LEGAUX = [
  { href: "/fr/mentions-legales", libelle: "Mentions légales" },
  { href: "/fr/conditions-generales", libelle: "CGV" },
  { href: "/fr/politique-confidentialite", libelle: "Confidentialité" },
] as const;

export function LiensLegaux({ className = "" }: { className?: string }): React.JSX.Element {
  // Un simple bloc de liens (ni <nav> ni liste) : les menus de l'espace restent les seuls repères de
  // navigation, et leurs gardes (nombre de <nav>, de <li>) ne comptent pas ce pied.
  return (
    <div
      data-liens-legaux=""
      className={`text-fg-soft flex flex-wrap gap-x-5 text-[18px] ${className}`.trim()}
    >
      <span className="sr-only">Informations légales</span>
      {LIENS_LEGAUX.map((l) => (
        <a
          key={l.href}
          href={l.href}
          target="_blank"
          rel="noreferrer noopener"
          referrerPolicy="no-referrer"
          className="inline-flex min-h-[48px] items-center underline underline-offset-4"
        >
          {l.libelle}
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      ))}
    </div>
  );
}
