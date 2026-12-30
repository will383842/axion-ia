/** `href` nul : l'onglet existe mais n'a pas de page (vue administrateur), rendu sans lien. */
export type OngletSouligne = { href: string | null; libelle: string; actif?: boolean };

/**
 * Les onglets d'une rubrique : de simples liens, sans JavaScript. Des pilules à toute largeur, l'ouverte sur
 * mocha (maquettes B). Ils passent à la ligne, aucun n'est caché. Seul l'actif porte `aria-current`. Serveur.
 */
const BASE =
  "inline-flex min-h-[48px] items-center rounded-full border px-[16px] text-[18px] font-bold whitespace-nowrap max-[767px]:px-[13px] max-[239px]:py-2 max-[239px]:whitespace-normal";
const REPOS = "text-fg-soft border-border-strong bg-paper";
const OUVERT = "border-mocha bg-mocha text-white";

export function OngletsSoulignes({
  onglets,
  etiquette,
}: {
  onglets: OngletSouligne[];
  etiquette: string;
}) {
  return (
    <nav aria-label={etiquette} data-onglets="">
      <ul className="flex flex-wrap gap-2">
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
