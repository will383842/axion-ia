import { Link } from "@/i18n/navigation";
import { NOMBRE_VILLES_PHARES } from "@/lib/equipe/villes-phares";
import { Container } from "@/components/layout/Container";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";

/**
 * Bloc « Partout en France » (GEO local). Composant serveur, props typées localement.
 * Formulation : « nous intervenons à … », jamais de bureau ni d'agence.
 */
export interface VillePartout {
  slug: string;
  nom: string;
  href: string;
  point?: { x: number; y: number } | null;
}

export interface PartoutEnFranceProps {
  id?: string;
  surTitre: string;
  question: string;
  /** Réponse directe de 40 à 60 mots. */
  reponse: string;
  regions: ReadonlyArray<string>;
  /** 12 villes au plus, déjà triées. */
  villes: ReadonlyArray<VillePartout>;
  /** Phrase propre à un collaborateur (département connu), sinon absente. */
  phraseLieu?: string | undefined;
  titreVilles?: string;
  lienIndex?: { href: string; libelle: string };
}

export function PartoutEnFrance({
  id = "partout-en-france",
  surTitre,
  question,
  reponse,
  regions,
  villes,
  phraseLieu,
  titreVilles = "Quelques villes où nous intervenons",
  lienIndex,
}: PartoutEnFranceProps) {
  if (villes.length === 0 && regions.length === 0) return null;
  const liste = villes.slice(0, NOMBRE_VILLES_PHARES);
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      data-fond="creme"
      className="bg-sand py-16 lg:py-24"
    >
      <Container>
        <p className="text-terracotta text-xs font-semibold tracking-[0.14em] uppercase">
          {surTitre}
        </p>
        <h2
          id={`${id}-titre`}
          className="text-fg mt-2 max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight"
        >
          {question}
        </h2>
        <p
          data-reponse-section=""
          className="text-fg-soft mt-4 max-w-3xl text-lg leading-relaxed sm:text-xl"
        >
          {reponse}
        </p>
        {phraseLieu ? (
          <p className="text-fg mt-3 max-w-3xl text-base font-medium">{phraseLieu}</p>
        ) : null}
        {/* La carte de référence, visible à toutes les largeurs ; villes et régions suivent en toutes lettres. */}
        <div className="mt-10 lg:mt-14">
          <CarteFranceUnique
            titre="Carte de France : les villes où Axion-IA.com intervient"
            sansListes
            reperes={liste.flatMap((v, i) =>
              v.point
                ? [
                    {
                      id: v.slug,
                      x: v.point.x,
                      y: v.point.y,
                      libelle: v.nom,
                      infobulle: false,
                      nom: v.nom,
                      poids: Math.max(1, liste.length - i),
                      taille: 26,
                    },
                  ]
                : [],
            )}
            compteurs={[
              { libelle: liste.length > 1 ? "villes" : "ville", valeur: liste.length },
              { libelle: regions.length > 1 ? "régions" : "région", valeur: regions.length },
            ].filter((c) => c.valeur > 0)}
          />
        </div>
        <div className="mt-10">
          {regions.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {regions.map((r) => (
                <li
                  key={r}
                  className="border-border-strong bg-paper text-fg rounded-full border px-3 py-1.5 text-sm font-medium"
                >
                  {r}
                </li>
              ))}
            </ul>
          ) : null}
          {liste.length > 0 ? (
            <>
              <h3 className="text-fg mt-8 font-serif text-xl">{titreVilles}</h3>
              <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {liste.map((v) => (
                  <li key={v.slug}>
                    <Link
                      href={v.href as never}
                      className="text-fg focus-visible:outline-terracotta hover:text-terracotta-deep inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      {`Nous intervenons à ${v.nom}`}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {lienIndex ? (
            <p className="mt-4">
              <Link
                href={lienIndex.href as never}
                className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {lienIndex.libelle}
              </Link>
            </p>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
