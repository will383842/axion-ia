import { Container } from "@/components/layout/Container";

/**
 * Les trois étapes de la mise en relation (texte commun FIXE). Aucun délai, aucune méthode
 * personnelle, rien n'est dit de ce que la personne sait ou fait.
 * La variante `contact-page` (sous-page de contact) reçoit son texte d'E1a : non écrite ici.
 */
export type VarianteMiseEnRelation = "v1a" | "contact-page";

const ETAPES_V1A: ReadonlyArray<{ titre: string; texte: string }> = [
  {
    titre: "1. Vous écrivez à Axion-IA.com",
    texte: "Depuis cette page, avec le bouton « Écrire à Axion-IA.com », ou en réservant un appel.",
  },
  {
    titre: "2. Axion-IA.com vous répond",
    texte: "Axion-IA.com prend contact avec vous et organise un premier échange.",
  },
  {
    titre: "3. Axion-IA.com réalise l'accompagnement",
    texte: "L'offre et le travail sont ceux d'Axion-IA.com.",
  },
];

export function MiseEnRelation({ variante = "v1a" }: { variante?: VarianteMiseEnRelation }) {
  // `contact-page` : texte fourni par E1a, pas encore écrit ici.
  if (variante !== "v1a") return null;
  return (
    <section
      id="mise-en-relation"
      aria-labelledby="mise-en-relation-titre"
      data-fond="clair"
      className="bg-sand text-fg py-16 sm:py-20 lg:py-24"
    >
      <Container>
        <h2
          id="mise-en-relation-titre"
          className="max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight"
        >
          Comment se passe la mise en relation
        </h2>
        <div className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-3">
          {ETAPES_V1A.map((e) => (
            <div key={e.titre} className="border-border bg-paper rounded-2xl border p-5">
              <h3 className="font-serif text-2xl">{e.titre}</h3>
              <p className="mt-2 text-lg leading-relaxed">{e.texte}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
