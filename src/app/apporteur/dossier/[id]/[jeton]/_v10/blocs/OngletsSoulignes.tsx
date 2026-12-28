/** `href` nul : l'onglet existe mais n'a pas de page (vue administrateur), rendu sans lien. */
export type OngletSouligne = { href: string | null; libelle: string; actif?: boolean };

/**
 * Onglets soulignés : de simples liens, sans JavaScript. Sur téléphone ils passent à la ligne (l'onglet
 * ouvert reste à l'écran) ; à partir de 768 px, une seule ligne. Seul l'actif porte `aria-current`. Serveur.
 */
export function OngletsSoulignes({
  onglets,
  etiquette,
  passeALaLigne = false,
}: {
  onglets: OngletSouligne[];
  etiquette: string;
  /** Trop d'onglets pour une ligne : ils passent à la ligne à toute largeur, sans élargir la page. */
  passeALaLigne?: boolean;
}) {
  return (
    <nav aria-label={etiquette} className="border-border relative border-b">
      <ul
        className={
          passeALaLigne
            ? "flex flex-wrap gap-x-6"
            : "flex snap-x [scrollbar-width:none] flex-wrap gap-x-6 md:flex-nowrap md:gap-6 md:overflow-x-auto [&::-webkit-scrollbar]:hidden"
        }
      >
        {onglets.map((o) => (
          <li key={o.libelle} className="shrink-0 snap-start">
            {o.href === null ? (
              <span className="text-fg-soft inline-flex min-h-[48px] items-center px-1 text-[19px] font-bold whitespace-nowrap opacity-60">
                {o.libelle}
              </span>
            ) : (
              <a
                href={o.href}
                aria-current={o.actif ? "page" : undefined}
                className={`focus-visible:outline-terracotta -mb-px inline-flex min-h-[48px] items-center border-b-[3px] px-1 text-[19px] font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
                  o.actif
                    ? "border-terracotta text-terracotta-deep"
                    : "text-fg-soft hover:text-fg border-transparent"
                }`}
              >
                {o.libelle}
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
