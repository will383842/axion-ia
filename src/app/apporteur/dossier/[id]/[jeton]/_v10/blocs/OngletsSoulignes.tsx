export type OngletSouligne = { href: string; libelle: string; actif?: boolean };

/**
 * Onglets soulignés : de simples liens, sur une ligne, qui défilent horizontalement sur téléphone
 * (ombre de bord), sans JavaScript. Seul l'actif porte `aria-current`. Serveur.
 */
export function OngletsSoulignes({
  onglets,
  etiquette,
}: {
  onglets: OngletSouligne[];
  etiquette: string;
}) {
  return (
    <nav aria-label={etiquette} className="border-border relative border-b">
      <ul className="flex snap-x [scrollbar-width:none] gap-6 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {onglets.map((o) => (
          <li key={o.href} className="shrink-0 snap-start">
            <a
              href={o.href}
              aria-current={o.actif ? "page" : undefined}
              className={`focus-visible:outline-terracotta -mb-px inline-flex min-h-[48px] items-center border-b-[3px] px-1 text-[17px] font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid ${
                o.actif
                  ? "border-terracotta text-terracotta-deep"
                  : "text-fg-soft hover:text-fg border-transparent"
              }`}
            >
              {o.libelle}
            </a>
          </li>
        ))}
      </ul>
      <span
        aria-hidden="true"
        className="from-bg pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l to-transparent md:hidden"
      />
    </nav>
  );
}
