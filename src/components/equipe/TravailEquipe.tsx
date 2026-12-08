import { Container } from "@/components/layout/Container";
import { HUB_TRAVAIL_ETAPES, HUB_TRAVAIL_INTRO, HUB_TRAVAIL_TITRE } from "@/content/equipe/hub";

/** Section « Comment l'équipe travaille avec vous » : partagée par le hub `/fr/equipe` et les hubs par type. */
export function TravailEquipe() {
  return (
    <section className="py-8 sm:py-10">
      <Container className="max-w-3xl">
        <h2 className="text-fg text-2xl font-semibold tracking-tight">{HUB_TRAVAIL_TITRE}</h2>
        <p className="text-fg-soft mt-4 leading-relaxed">{HUB_TRAVAIL_INTRO}</p>
        <ol className="mt-4 grid list-none gap-3 p-0">
          {HUB_TRAVAIL_ETAPES.map((etape, i) => (
            <li
              key={etape.titre}
              className="bg-paper border-border text-fg-soft flex items-start gap-4 rounded-2xl border p-4 leading-relaxed"
            >
              <span
                aria-hidden="true"
                className="bg-terracotta text-paper flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold"
              >
                {i + 1}
              </span>
              <span>
                <strong className="text-fg">{etape.titre}</strong> : {etape.texte}
              </span>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
