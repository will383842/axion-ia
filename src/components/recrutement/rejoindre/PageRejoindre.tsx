// Page « Rejoindre l'équipe » (F3), derrière `equipe.page_rejoindre`. Server Components seulement,
// FAQ en <details>. Corps ≤ 17 px, peu de texte (NOTE-V8). Aucun montant, aucun fait inventé.
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";
import { CarteRegions } from "./CarteRegions";
import { ETAPES, FAQ_REJOINDRE, LIBERTE, PHRASE_REGIONS, RESERVATION_REJOINDRE } from "./contenu";

const BOUTON =
  "inline-flex min-h-11 items-center rounded-lg px-5 text-[15px] font-bold no-underline";
const BOUTON_PLEIN = `${BOUTON} bg-terracotta text-paper`;
const BOUTON_CONTOUR = `${BOUTON} border-terracotta text-terracotta-deep border-2`;
const CTA = "Je veux devenir apporteur d’affaires";

export function PageRejoindre({ presence }: { presence: ReadonlyArray<PresenceRegion> }) {
  return (
    <main className="text-[16px] leading-normal" data-page-rejoindre>
      <section className="bg-bg py-10 sm:py-14">
        <Container className="max-w-4xl">
          <h1 className="text-fg text-[clamp(28px,4.2vw,40px)] leading-tight font-semibold tracking-tight">
            Devenez apporteur d’affaires
          </h1>
          <p data-answer className="text-fg mt-3 max-w-[65ch]">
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
          <h2 className="text-fg text-[clamp(20px,2.6vw,26px)] font-semibold">
            Comment cela se passe
          </h2>
          <ol className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-3">
            {ETAPES.map((e, i) => (
              <li
                key={e}
                className="bg-paper border-border text-terracotta-deep flex items-center gap-3 rounded-lg border px-4 py-3 font-bold"
              >
                <span aria-hidden="true" className="text-2xl">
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
        <Container className="max-w-5xl">
          <h2
            id="rejoindre-regions-titre"
            className="text-fg mb-4 text-[clamp(20px,2.6vw,26px)] font-semibold"
          >
            Qui est dans votre région ?
          </h2>
          <CarteRegions presence={presence} />
        </Container>
      </section>

      <section className="bg-sand py-8 sm:py-10">
        <Container className="max-w-4xl">
          <h2 className="text-fg text-[clamp(20px,2.6vw,26px)] font-semibold">
            Votre liberté, votre statut
          </h2>
          <ul className="m-0 mt-4 grid list-none gap-3 p-0 sm:grid-cols-3">
            {LIBERTE.map((l) => (
              <li key={l.titre} className="bg-paper border-border rounded-lg border p-4">
                <h3 className="text-fg m-0 text-[17px] font-semibold">{l.titre}</h3>
                <p className="text-fg-muted m-0 mt-1 text-[15px]">{l.texte}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="py-8 sm:py-10" aria-labelledby="rejoindre-faq-titre">
        <Container className="max-w-3xl">
          <h2
            id="rejoindre-faq-titre"
            className="text-fg mb-2 text-[clamp(20px,2.6vw,26px)] font-semibold"
          >
            Questions fréquentes
          </h2>
          {FAQ_REJOINDRE.map((f) => (
            <details key={f.question} className="border-border border-b py-3">
              <summary className="cursor-pointer text-base font-bold">{f.question}</summary>
              <p className="mt-2 text-[15px]">{f.reponse}</p>
            </details>
          ))}
        </Container>
      </section>

      <section className="bg-sand py-8 sm:py-10">
        <Container className="max-w-4xl">
          <h2 className="text-fg text-[clamp(20px,2.6vw,26px)] font-semibold">
            Prêt à nous rejoindre ?
          </h2>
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
    </main>
  );
}
