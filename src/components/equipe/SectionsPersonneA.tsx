import { Fragment } from "react";
import type { ReactNode } from "react";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { nomDepartement } from "@/lib/equipe/departements";
import { SECTIONS_PAGE, titreDeSection, type SectionPageDef } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
import { Ill, ParagraphesPersonne, SectionPersonne } from "./SectionPersonne";

/** Sections rendues par cette brique (GAB-4a). Les autres relèvent de GAB-2, GAB-4b et GAB-5. */
export const SECTIONS_PERSONNE_A = ["presentation", "parcours", "secteurs", "chemin_ia"] as const;
type IdSectionA = (typeof SECTIONS_PERSONNE_A)[number];

export interface PersonneA {
  prenom: string;
  accord: Accord;
  /** Ville choisie par la personne (repli : département). */
  ville?: string | undefined;
  /** Code du département. */
  departement?: string | undefined;
}

/** « Lyon » si la personne l'a choisie, sinon le nom du département (jamais une ville non choisie). */
function lieuDe(p: PersonneA): string | null {
  if (p.ville && p.ville.trim() !== "") return p.ville.trim();
  return nomDepartement(p.departement);
}

/**
 * Sections de la personne (1) : présentation, parcours, secteurs, chemin vers l'IA.
 * Composant serveur. Chaque section est absente si sa réponse l'est ; l'ordre est celui de
 * `SECTIONS_PAGE`, les titres en viennent (aucun titre en dur).
 */
/** Pictogramme d'un secteur d'après son nom (BTP, artisanat, commerce) ; repli : la mesure. */
function illDeSecteur(nom: string, rang: number): string {
  const n = nom.toLowerCase();
  if (/b[aâ]timent|btp|chantier|plaqui|électric|menuis|second/.test(n)) return "ill-btp";
  if (/artisan|atelier|fabric|industri/.test(n)) return "ill-rabot";
  if (/commerce|négoce|boutique|vente|magasin/.test(n)) return "ill-store";
  return ["ill-mesure", "ill-integrer", "ill-coach"][rang % 3] ?? "ill-mesure";
}

const FICHES_K = ["k1", "k2", "k3", "k4", "k5"] as const;

export function SectionsPersonneA({
  personne,
  v2,
  portrait,
  tuiles,
  note = "Le travail est réalisé par Axion-IA.com.",
}: {
  personne: PersonneA;
  v2: ContenuV2;
  /** Portrait rond du bloc « en bref » (photo ou initiales), posé par la page. */
  portrait?: ReactNode;
  /** Page du fondateur : tuiles propres (terme, valeur) à la place de Rôle / Lieu / Langues / Réseaux. */
  tuiles?: ReadonlyArray<{ terme: string; valeur: string }>;
  /** Phrase sous les tuiles. */
  note?: string;
}) {
  const { prenom, accord } = personne;
  const ordre: readonly SectionPageDef[] = SECTIONS_PAGE.filter((s) =>
    (SECTIONS_PERSONNE_A as readonly string[]).includes(s.id),
  );
  const titre = (id: IdSectionA) => titreDeSection(id, prenom, accord);
  const lieu = lieuDe(personne);
  const rendu: Record<IdSectionA, () => ReactNode> = {
    presentation: () => {
      if (!v2.presentation) return null;
      const lignes: Array<[string, string]> = [
        [
          "Rôle",
          v2.affichage?.role ??
            `${accord === "f" ? "Collaboratrice" : "Collaborateur"} du réseau Axion-IA.com`,
        ],
      ];
      if (lieu) lignes.push(["Lieu", lieu]);
      if (v2.langues.length > 0) lignes.push(["Langues", v2.langues.join(", ")]);
      if (v2.reseaux) lignes.push(["Réseaux", v2.reseaux]);
      if (tuiles && tuiles.length > 0) {
        lignes.length = 0;
        for (const t of tuiles.slice(0, 5)) lignes.push([t.terme, t.valeur]);
      }
      return (
        <SectionPersonne id="presentation" titre={titre("presentation")} fond="fond" grille="qg">
          <div>
            <h2 id="presentation-titre">{titre("presentation")}</h2>
            <div className="hist rv">
              <ParagraphesPersonne texte={v2.presentation} ouverture />
            </div>
          </div>
          <aside className="fk" aria-label={`${prenom} en bref`}>
            {portrait ? (
              <div className="med" aria-hidden="true">
                {portrait}
              </div>
            ) : null}
            <h3 className="sr">En bref</h3>
            <dl>
              {lignes.map(([terme, valeur], i) => (
                <div key={terme} className={`k pose ${FICHES_K[i] ?? "k5"}`}>
                  <dt>{terme}</dt>
                  <dd
                    data-origine={
                      terme === "Réseaux" || terme === "Langues" ? "personne" : undefined
                    }
                  >
                    {valeur}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="note">{note}</p>
          </aside>
        </SectionPersonne>
      );
    },
    parcours: () => {
      if (v2.etapes.length === 0 && v2.anneeArrivee === undefined) return null;
      const aEtapes = v2.etapes.length > 0;
      return (
        <SectionPersonne id="parcours" titre={titre("parcours")} fond="tendre">
          <div className={aEtapes && v2.anneeArrivee !== undefined ? "pg" : "pg pg1"}>
            {aEtapes ? (
              <div className="rv">
                <h3>Avant Axion-IA.com</h3>
                <ol className="frise">
                  {v2.etapes.map((e, i) => (
                    <li key={i}>
                      <span data-origine="personne" className="dt">
                        {e.periode}
                      </span>
                      <h4 data-origine="personne">{e.texte}</h4>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {v2.anneeArrivee !== undefined ? (
              <div className="ap inc rv">
                <svg
                  viewBox="0 0 48 48"
                  width="52"
                  height="52"
                  aria-hidden="true"
                  focusable="false"
                >
                  <use href="#i-q" />
                </svg>
                <h3>Dans le réseau Axion-IA.com depuis {v2.anneeArrivee}</h3>
              </div>
            ) : null}
          </div>
        </SectionPersonne>
      );
    },
    secteurs: () =>
      v2.secteurs.length === 0 ? null : (
        <SectionPersonne id="secteurs" titre={titre("secteurs")} fond="sol">
          <ul className="sg">
            {v2.secteurs.map((s, i) => (
              <li key={i} className={`sc c${(i % 3) + 1} hv rv`}>
                <Ill id={illDeSecteur(s.nom, i)} />
                <h3 data-origine="personne">{s.nom}</h3>
                <p data-origine="personne">{s.phrase}</p>
              </li>
            ))}
          </ul>
        </SectionPersonne>
      ),
    chemin_ia: () =>
      v2.cheminIa ? (
        <SectionPersonne id="chemin-ia" titre={titre("chemin_ia")} fond="fond">
          <div className="hist rv">
            <ParagraphesPersonne texte={v2.cheminIa} ouverture />
          </div>
        </SectionPersonne>
      ) : null,
  };
  return (
    <>
      {ordre.map((s) => (
        <Fragment key={s.id}>{rendu[s.id as IdSectionA]()}</Fragment>
      ))}
    </>
  );
}
