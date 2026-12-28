/** `href` nul : l'onglet existe mais n'a pas de page (vue administrateur), rendu sans lien. */
export type OngletSouligne = { href: string | null; libelle: string; actif?: boolean };

/**
 * Les onglets d'une rubrique : de simples liens, sans JavaScript. Téléphone : des pilules, toutes visibles, l'ouverte
 * sur mocha ; dès 768 px : soulignés. Ils passent à la ligne à toute largeur, aucun n'est caché. Seul l'actif porte
 * `aria-current`. Serveur.
 */
const BASE =
  "inline-flex min-h-[48px] items-center text-[18px] font-bold whitespace-nowrap max-[767px]:rounded-full max-[767px]:border max-[767px]:px-[13px] max-[239px]:py-2 max-[239px]:whitespace-normal md:-mb-px md:border-b-[3px] md:px-1";
const REPOS =
  "text-fg-soft max-[767px]:border-border-strong max-[767px]:bg-paper md:border-transparent";
const OUVERT =
  "max-[767px]:border-mocha max-[767px]:bg-mocha max-[767px]:text-white md:border-terracotta md:text-terracotta-deep";

export function OngletsSoulignes({
  onglets,
  etiquette,
}: {
  onglets: OngletSouligne[];
  etiquette: string;
}) {
  return (
    <nav aria-label={etiquette} className="border-border relative md:border-b">
      <ul className="flex flex-wrap gap-2 md:gap-x-6 md:gap-y-0">
        {onglets.map((o) => (
          <li key={o.libelle} className="max-w-full">
            {o.href === null ? (
              <span className={`${BASE} ${REPOS} opacity-60`}>{o.libelle}</span>
            ) : (
              <a
                href={o.href}
                aria-current={o.actif ? "page" : undefined}
                className={`${BASE} focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
                  o.actif ? OUVERT : `${REPOS} hover:text-fg`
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
