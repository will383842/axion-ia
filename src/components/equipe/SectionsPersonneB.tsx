import { Container } from "@/components/layout/Container";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { titreDeSection } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
import { MiseEnRelation, type VarianteMiseEnRelation } from "./MiseEnRelation";

/**
 * Sections de la personne (2) : pourquoi Axion-IA.com, sa région, le terrain, puis la mise en
 * relation. Composant serveur. Chaque section est absente si sa réponse l'est ; les titres
 * viennent de `SECTIONS_PAGE`. `zone` (GAB-5) se place entre `pourquoi_axion` et `region_aime` :
 * la page pose donc cette brique en deux temps.
 */
export type PartieSectionsB = "avant-zone" | "apres-zone";

function Section({
  id,
  titre,
  fond,
  children,
}: {
  id: string;
  titre: string;
  fond: "bg-bg" | "bg-sand";
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      data-fond="clair"
      className={`${fond} text-fg py-16 sm:py-20 lg:py-24`}
    >
      <Container>
        <h2
          id={`${id}-titre`}
          className="max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight"
        >
          {titre}
        </h2>
        <div className="mt-8 max-w-3xl space-y-4 text-lg leading-relaxed lg:mt-10">{children}</div>
      </Container>
    </section>
  );
}

function Paragraphes({ texte }: { texte: string }) {
  return (
    <>
      {texte
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p !== "")
        .map((p, i) => (
          <p key={i} data-origine="personne">
            {p}
          </p>
        ))}
    </>
  );
}

export function SectionsPersonneB({
  personne,
  v2,
  partie,
  variante = "v1a",
}: {
  personne: { prenom: string; accord: Accord };
  v2: ContenuV2;
  partie: PartieSectionsB;
  variante?: VarianteMiseEnRelation;
}) {
  const { prenom, accord } = personne;
  if (partie === "avant-zone") {
    return v2.pourquoiAxion ? (
      <Section
        id="pourquoi-axion"
        titre={titreDeSection("pourquoi_axion", prenom, accord)}
        fond="bg-sand"
      >
        <Paragraphes texte={v2.pourquoiAxion} />
      </Section>
    ) : null;
  }
  return (
    <>
      {v2.regionAime ? (
        <Section
          id="region-aime"
          titre={titreDeSection("region_aime", prenom, accord)}
          fond="bg-sand"
        >
          <Paragraphes texte={v2.regionAime} />
        </Section>
      ) : null}
      {v2.citations.length > 0 ? (
        <Section id="terrain" titre={titreDeSection("terrain", prenom, accord)} fond="bg-bg">
          <div className="space-y-6">
            {v2.citations.slice(0, 3).map((c, i) => (
              <blockquote
                key={i}
                data-origine="personne"
                className="border-terracotta-deep border-l-4 pl-5 font-serif text-xl leading-relaxed italic"
              >
                {c}
              </blockquote>
            ))}
          </div>
        </Section>
      ) : null}
      <MiseEnRelation variante={variante} />
    </>
  );
}
