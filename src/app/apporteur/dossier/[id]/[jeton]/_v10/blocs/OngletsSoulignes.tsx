/** `href` nul : l'onglet existe mais n'a pas de page (vue administrateur), rendu sans lien. */
export type OngletSouligne = { href: string | null; libelle: string; actif?: boolean };

/**
 * Les onglets d'une rubrique : de simples liens, sans JavaScript. Des pilules à toute largeur, l'ouverte sur
 * mocha (maquettes B). Seul l'actif porte `aria-current`. Serveur.
 *
 * Au téléphone (audit I9), UNE ligne qui glisse jusqu'au bord de l'écran : l'onglet entamé dit qu'il y a une
 * suite. Sans JavaScript, l'actif est à l'écran à l'arrivée : `scroll-initial-target` y fait glisser la ligne ;
 * un navigateur qui l'ignore le place en tête. Sous 240 px (zoom de 200 %) et à l'ordinateur, ils passent à la
 * ligne.
 */
const BASE =
  "inline-flex min-h-[48px] items-center rounded-full border px-[16px] text-[18px] font-bold whitespace-nowrap max-[767px]:px-[13px] max-[239px]:py-2 max-[239px]:whitespace-normal";
const REPOS = "text-fg bg-sand border-transparent";
const OUVERT = "border-mocha bg-mocha text-white";
/** L'onglet actif au téléphone, à l'arrivée (classes écrites en entier : Tailwind les lit ici). */
const ACTIF_VISIBLE =
  "min-[240px]:max-[767px]:snap-end min-[240px]:max-[767px]:[scroll-initial-target:nearest] min-[240px]:max-[767px]:not-supports-[scroll-initial-target:nearest]:-order-1";

export function OngletsSoulignes({
  onglets,
  etiquette,
}: {
  onglets: OngletSouligne[];
  etiquette: string;
}) {
  return (
    <nav
      aria-label={etiquette}
      data-onglets=""
      // La ligne qui glisse ne compte pas dans la largeur des parents : sinon une grille s'élargit avec elle.
      className="min-[240px]:max-[767px]:w-full min-[240px]:max-[767px]:[contain:inline-size]"
    >
      <ul className="flex flex-wrap gap-2 min-[240px]:max-[767px]:-mx-4 min-[240px]:max-[767px]:scroll-pr-14 min-[240px]:max-[767px]:scroll-pl-4 min-[240px]:max-[767px]:[scrollbar-width:none] min-[240px]:max-[767px]:flex-nowrap min-[240px]:max-[767px]:overflow-x-auto min-[240px]:max-[767px]:px-4 min-[240px]:max-[767px]:py-1">
        {onglets.map((o) => (
          <li
            key={o.libelle}
            className={`max-w-full min-[240px]:max-[767px]:shrink-0 ${o.actif ? ACTIF_VISIBLE : ""}`}
            {...(o.actif ? { "data-actif": "" } : {})}
          >
            {o.href === null ? (
              <span className={`${BASE} ${REPOS} opacity-60`}>{o.libelle}</span>
            ) : (
              <a
                href={o.href}
                aria-current={o.actif ? "page" : undefined}
                className={`${BASE} focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
                  o.actif ? OUVERT : `${REPOS} hover:bg-sand-deep`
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
