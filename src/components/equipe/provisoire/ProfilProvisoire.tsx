/**
 * Page d'un collaborateur AVANT la validation de « Ma page » (conception « page provisoire », PR 5).
 *
 * Une page simple : un avatar à initiales (jamais de photo), le prénom, le lieu choisi (département par défaut,
 * ville seulement si la personne l'a choisie), des FAITS tirés des données réelles (date d'arrivée, lien vers les
 * pages du département, collaborateurs proches) et « Écrire à Prénom ». Aucun texte inventé sur la personne, aucun mot
 * « provisoire » (D6), aucun vocabulaire d'indépendance (`garde-independance`). Composant serveur : zéro JS client.
 */
import { AvatarInitiales } from "@/components/equipe/AvatarInitiales";
import { Container } from "@/components/layout/Container";
import { Link } from "@/i18n/navigation";
import type { GabaritProvisoire } from "@/features/apporteurs-reseau/page-provisoire-regles";

export function ProfilProvisoire({
  slug,
  prenom,
  initiales,
  gabarit,
}: {
  slug: string;
  prenom: string;
  initiales: string;
  gabarit: GabaritProvisoire;
}) {
  return (
    <Container className="max-w-2xl py-10 sm:py-14">
      <div className="flex items-center gap-5">
        <span className="bg-paper block h-24 w-24 shrink-0 overflow-hidden rounded-t-[999px] rounded-b-2xl">
          <AvatarInitiales initiales={initiales} nom={prenom} categorie="apporteur" decoratif />
        </span>
        <h1
          className="text-fg text-3xl leading-tight font-medium tracking-tight sm:text-4xl"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {gabarit.h1}
        </h1>
      </div>
      <ul className="text-fg-soft mt-8 grid gap-3 text-base leading-relaxed">
        {gabarit.blocs.map((b) => (
          <li key={b.id}>
            {b.lien ? (
              <Link
                href={b.lien as never}
                className="text-terracotta-deep underline underline-offset-2"
              >
                {b.texte}
              </Link>
            ) : (
              b.texte
            )}
          </li>
        ))}
      </ul>
      <p className="mt-10">
        <Link
          href={`/equipe/${slug}/contact` as never}
          className="bg-terracotta text-bg inline-flex min-h-[48px] items-center rounded-full px-6 text-base font-semibold"
        >
          Écrire à {prenom}
        </Link>
      </p>
    </Container>
  );
}
