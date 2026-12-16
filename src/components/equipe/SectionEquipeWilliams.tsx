import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import {
  ID_SECTION_EQUIPE,
  TITRE_SECTION_EQUIPE,
  elementsSectionEquipe,
  jsonLdListeEquipe,
  type ElementSectionEquipe,
} from "@/lib/equipe/section-williams";

/** Lit les personnes publiées ; une lecture en échec ou une liste vide donne `[]` (la section disparaît). */
export async function chargerSectionEquipe(): Promise<ElementSectionEquipe[]> {
  try {
    return elementsSectionEquipe(await listPublishedMembers());
  } catch {
    return [];
  }
}

/**
 * « L'équipe d'Axion-IA.com » : prénom, ville et lien vers la fiche, sans photo. Composant SERVEUR, aucun JS client.
 * Aucune personne publiée : rien (ni titre vide, ni JSON-LD).
 */
export function SectionEquipeWilliams({
  elements,
}: {
  elements: ReadonlyArray<ElementSectionEquipe>;
}) {
  if (elements.length === 0) return null;
  return (
    <section
      id={ID_SECTION_EQUIPE}
      aria-labelledby="equipe-williams-titre"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <JsonLd data={jsonLdListeEquipe(elements)} />
      <h2 id="equipe-williams-titre" className="text-fg text-2xl font-semibold">
        {TITRE_SECTION_EQUIPE}
      </h2>
      <p className="text-fg-soft mt-2 max-w-3xl text-base">
        Les collaboratrices et collaborateurs qui présentent Axion-IA.com aux dirigeants.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {elements.map((e) => (
          <li key={e.slug} className="border-border bg-paper min-w-0 rounded-2xl border p-4">
            <p className="text-fg text-lg font-semibold [overflow-wrap:anywhere]">
              <Link
                href={{ pathname: "/equipe/[slug]", params: { slug: e.slug } }}
                className="underline-offset-2 hover:underline"
              >
                {e.prenom}
              </Link>
            </p>
            {e.ville ? (
              <p className="text-fg-soft text-base [overflow-wrap:anywhere]">{e.ville}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
