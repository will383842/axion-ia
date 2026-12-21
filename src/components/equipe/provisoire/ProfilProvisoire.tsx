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
import { Cta } from "@/components/marketing/Cta";
import { BlocAxionProvisoire } from "./BlocAxionProvisoire";
import type { GabaritProvisoire } from "@/features/apporteurs-reseau/page-provisoire-regles";

export function ProfilProvisoire({
  slug,
  prenom,
  initiales,
  gabarit,
  contactPage = true,
}: {
  slug: string;
  prenom: string;
  initiales: string;
  gabarit: GabaritProvisoire;
  /** `equipe.contact_page` : éteinte, la sous-page répond 404, donc aucun bouton. */
  contactPage?: boolean;
}) {
  return (
    <Container className="max-w-2xl py-10 sm:py-14">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className="bg-paper block h-24 w-24 shrink-0 overflow-hidden rounded-t-[999px] rounded-b-2xl">
          <AvatarInitiales initiales={initiales} nom={prenom} categorie="apporteur" decoratif />
        </span>
        <h1
          className="text-fg max-w-full min-w-0 text-3xl leading-tight font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {gabarit.h1}
        </h1>
      </div>
      <p className="text-fg-soft mt-4 text-base">{gabarit.role}</p>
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
      <BlocAxionProvisoire />
      {contactPage ? (
        <p className="mt-10">
          <Cta href={`/equipe/${slug}/contact`} size="lg" variant="terracotta">
            Écrire à {prenom}
          </Cta>
        </p>
      ) : null}
    </Container>
  );
}
