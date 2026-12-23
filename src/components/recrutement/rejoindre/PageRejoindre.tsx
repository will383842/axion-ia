// Page « Rejoindre l'équipe » (F3), derrière `equipe.page_rejoindre`. Server Components seulement,
// FAQ en <details>. Échelle typographique agrandie (echelle.ts, NOTE-V9), peu de texte. Aucun montant, aucun fait inventé.
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";
import { CarteRegions } from "./CarteRegions";
import { STYLE_TYPO, T_BOUTON, T_CHIFFRE, T_CORPS, T_H1, T_H2, T_H3 } from "./echelle";
import { ETAPES, FAQ_REJOINDRE, LIBERTE, PHRASE_REGIONS, RESERVATION_REJOINDRE } from "./contenu";

const BOUTON = `inline-flex min-h-12 items-center rounded-lg px-6 ${T_BOUTON} font-bold no-underline`;
const BOUTON_PLEIN = `${BOUTON} bg-terracotta text-paper`;
const BOUTON_CONTOUR = `${BOUTON} border-terracotta text-terracotta-deep border-2`;
const CTA = "Je veux devenir apporteur d’affaires";

export function PageRejoindre({ presence }: { presence: ReadonlyArray<PresenceRegion> }) {
  return (
    <div className={`${T_CORPS} leading-[1.6]`} style={STYLE_TYPO} data-page-rejoindre>
      <section className="bg-bg py-10 sm:py-14">
        <Container className="max-w-4xl">
          <h1 className={`text-fg ${T_H1} leading-tight font-semibold tracking-tight`}>
            Devenez apporteur d’affaires
          </h1>
          <p data-answer className="text-fg mt-3 max-w-[68ch]">
            Voyez qui est déjà dans votre région, puis rejoignez-nous.
          </p>
          <p className="mt-5 flex flex-wrap gap-3">
            <Link href={RESERVATION_REJOINDRE as never} className={BOUTON_PLEIN}>
              {CTA}
            </Link>
            <a href="#rejoindre-regions" className={BOUTON_CONTOUR}>
              Voir ma région
            </a>
          </p>
          <p className="text-fg mt-4 font-semibold">{PHRASE_REGIONS}</p>
        </Container>
      </section>

      <section className="bg-sand py-8 sm:py-10">
        <Container className="max-w-4xl">
          <h2 className={`text-fg ${T_H2} font-semibold`}>Comment cela se passe</h2>
          <ol className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-3">
            {ETAPES.map((e, i) => (
              <li
                key={e}
                className="bg-paper border-border text-terracotta-deep flex items-center gap-3 rounded-lg border px-4 py-3 font-bold"
              >
                <span aria-hidden="true" className={T_CHIFFRE}>
                  {i + 1}
                </span>
                {e}
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section
        id="rejoindre-regions"
        className="py-8 sm:py-10"
        aria-labelledby="rejoindre-regions-titre"
      >
        {/* Largeur courante du site : le panneau de la carte y prend la même taille qu'à l'accueil. */}
        <Container>
          <h2 id="rejoindre-regions-titre" className={`text-fg mb-4 ${T_H2} font-semibold`}>
            Qui est dans votre région ?
          </h2>
          <CarteRegions presence={presence} />
        </Container>
      </section>

      <section className="bg-sand py-8 sm:py-10">
        <Container className="max-w-4xl">
          <h2 className={`text-fg ${T_H2} font-semibold`}>Votre liberté, votre statut</h2>
          <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-3">
            {LIBERTE.map((l) => (
              <li key={l.titre} className="bg-paper border-border rounded-lg border p-4">
                <h3 className={`text-fg m-0 ${T_H3} font-semibold`}>{l.titre}</h3>
                <p className={`text-fg-muted m-0 mt-1 ${T_CORPS}`}>{l.texte}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="py-8 sm:py-10" aria-labelledby="rejoindre-faq-titre">
        <Container className="max-w-3xl">
          <h2 id="rejoindre-faq-titre" className={`text-fg mb-2 ${T_H2} font-semibold`}>
            Questions fréquentes
          </h2>
          {FAQ_REJOINDRE.map((f) => (
            <details key={f.question} className="border-border border-b py-3">
              <summary className={`min-h-12 cursor-pointer ${T_CORPS} font-bold`}>
                {f.question}
              </summary>
              <p className={`mt-2 ${T_CORPS}`}>{f.reponse}</p>
            </details>
          ))}
        </Container>
      </section>

      <section className="bg-sand py-8 sm:py-10">
        <Container className="max-w-4xl">
          <h2 className={`text-fg ${T_H2} font-semibold`}>Prêt à nous rejoindre ?</h2>
          <p className="mt-4 flex flex-wrap gap-3">
            <Link href={RESERVATION_REJOINDRE as never} className={BOUTON_PLEIN}>
              {CTA}
            </Link>
            <Link href={"/equipe" as never} className={BOUTON_CONTOUR}>
              Voir l’équipe
            </Link>
          </p>
        </Container>
      </section>
    </div>
  );
}
