import type { ContenuV2 } from "@/lib/equipe/contenu";
import { titreDeSection } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
import { MiseEnRelation, type VarianteMiseEnRelation } from "./MiseEnRelation";
import { Ill, ParagraphesPersonne, SectionPersonne } from "./SectionPersonne";

/**
 * Sections de la personne (2) : pourquoi Axion-IA.com, sa région, le terrain, puis la mise en
 * relation. Composant serveur. Chaque section est absente si sa réponse l'est ; les titres
 * viennent de `SECTIONS_PAGE`. `zone` (GAB-5) se place entre `pourquoi_axion` et `region_aime` :
 * la page pose donc cette brique en deux temps.
 */
export type PartieSectionsB = "avant-zone" | "apres-zone";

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
    if (!v2.pourquoiAxion) return null;
    const paragraphes = v2.pourquoiAxion
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter((p) => p !== "");
    const ILLS = ["ill-mesure", "ill-integrer", "ill-coach"] as const;
    return (
      <SectionPersonne
        id="pourquoi-axion"
        titre={titreDeSection("pourquoi_axion", prenom, accord)}
        fond="pq"
      >
        <ul className={`rg${paragraphes.length < 3 ? ` rg${paragraphes.length}` : ""}`}>
          {paragraphes.slice(0, 3).map((p, i) => (
            <li key={i} className={`rs r${i + 1} rv`}>
              <Ill id={ILLS[i] ?? "ill-mesure"} taille={96} />
              <p data-origine="personne">{p}</p>
            </li>
          ))}
        </ul>
      </SectionPersonne>
    );
  }
  return (
    <>
      {v2.regionAime ? (
        <SectionPersonne
          id="region-aime"
          titre={titreDeSection("region_aime", prenom, accord)}
          fond="tendre"
        >
          <div className="hist rv hist-large">
            <ParagraphesPersonne texte={v2.regionAime} ouverture />
          </div>
        </SectionPersonne>
      ) : null}
      {v2.citations.length > 0 ? (
        <SectionPersonne id="terrain" titre={titreDeSection("terrain", prenom, accord)} fond="noir">
          <div className="tg">
            {v2.citations.slice(0, 3).map((c, i) =>
              i === 0 ? (
                <blockquote key={i} data-origine="personne" className="aff rv">
                  <span className="gm" aria-hidden="true" />
                  <p>{c}</p>
                </blockquote>
              ) : (
                <blockquote key={i} data-origine="personne" className={`pos p${i} inc rv`}>
                  <p>{c}</p>
                </blockquote>
              ),
            )}
          </div>
        </SectionPersonne>
      ) : null}
      <MiseEnRelation variante={variante} />
    </>
  );
}
