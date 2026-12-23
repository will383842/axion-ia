import type { ContenuV2 } from "@/lib/equipe/contenu";
import { titreDeSection } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
import { BasculeMobile, Ill, SectionPersonne } from "./SectionPersonne";

/**
 * Découpe un texte libre en au plus trois groupes de phrases consécutives (une carte colorée chacun).
 * Trois paragraphes ou plus : un paragraphe par carte ; sinon le texte est coupé en phrases, réparties
 * le plus également possible. La concaténation des groupes redonne les phrases dans l'ordre.
 */
export function decouperEnCartes(texte: string): string[] {
  const paragraphes = texte
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  if (paragraphes.length >= 3) return paragraphes.slice(0, 3);
  const phrases = paragraphes.flatMap((p) =>
    p
      .split(/(?<=[.!?…»])\s+/)
      .map((x) => x.trim())
      .filter((x) => x !== ""),
  );
  const n = Math.min(3, phrases.length);
  if (n <= 1) return phrases.length === 1 ? [phrases[0] as string] : [];
  const cartes: string[] = [];
  let debut = 0;
  for (let i = 0; i < n; i++) {
    const fin = debut + Math.ceil((phrases.length - debut) / (n - i));
    cartes.push(phrases.slice(debut, fin).join(" "));
    debut = fin;
  }
  return cartes;
}

/**
 * Sections de la personne (2) : le terrain, puis « pourquoi Axion-IA.com » (trois cartes colorées de
 * couleurs différentes). Composant serveur. Chaque section est absente si sa réponse l'est ; les
 * titres viennent de `SECTIONS_PAGE`. Ordre de la maquette v4 : zone, terrain, pourquoi.
 */
export type PartieSectionsB = "terrain" | "pourquoi";

export function SectionsPersonneB({
  personne,
  v2,
  partie,
}: {
  personne: { prenom: string; accord: Accord };
  v2: ContenuV2;
  partie: PartieSectionsB;
}) {
  const { prenom, accord } = personne;
  if (partie === "pourquoi") {
    if (!v2.pourquoiAxion) return null;
    const cartes = decouperEnCartes(v2.pourquoiAxion);
    if (cartes.length === 0) return null;
    const ILLS = ["ill-mesure", "ill-integrer", "ill-coach"] as const;
    return (
      <SectionPersonne
        id="pourquoi-axion"
        titre={titreDeSection("pourquoi_axion", prenom, accord)}
        fond="pq"
        classe="rpl"
      >
        <ul className={cartes.length < 3 ? `rg rgx${cartes.length}` : "rg"}>
          {cartes.map((p, i) => (
            <li key={i} className={`rs r${i + 1} rv${i >= 1 ? "\x20sup" : ""}`}>
              <Ill id={ILLS[i] ?? "ill-mesure"} taille={96} />
              <p data-origine="personne">{p}</p>
            </li>
          ))}
        </ul>
        {cartes.length > 1 ? <BasculeMobile libelle="Lire la suite" /> : null}
      </SectionPersonne>
    );
  }
  if (v2.citations.length === 0) return null;
  return (
    <SectionPersonne
      id="terrain"
      titre={titreDeSection("terrain", prenom, accord)}
      fond="noir"
      surligne="entend"
      classe="rpl"
    >
      <div className="tg">
        {v2.citations.slice(0, 3).map((c, i) =>
          i === 0 ? (
            <blockquote key={i} data-origine="personne" className="aff rv">
              <span className="gm" aria-hidden="true" />
              <p>{c}</p>
            </blockquote>
          ) : (
            <blockquote key={i} data-origine="personne" className={`pos p${i} inc rv sup`}>
              <p>{c}</p>
            </blockquote>
          ),
        )}
      </div>
      {v2.citations.length > 1 ? <BasculeMobile libelle="Lire les autres phrases" /> : null}
    </SectionPersonne>
  );
}
