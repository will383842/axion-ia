import { Link } from "@/i18n/navigation";
import { roleCollaborateur } from "@/lib/equipe/depuis-arrivee";
import { Fragment } from "react";
import type { ReactNode } from "react";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { lienDuSecteur } from "@/lib/equipe/secteurs-liens";
import { nomDepartement } from "@/lib/equipe/departements";
import { SECTIONS_PAGE, titreDeSection, type SectionPageDef } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";
export { illDeSecteur } from "./ill-de-secteur";
import { illDeSecteur } from "./ill-de-secteur";
import { BasculeMobile, Ill, ParagraphesPersonne, SectionPersonne } from "./SectionPersonne";

/**
 * Sections rendues par cette brique : « Qui est X » (qui porte aussi le texte « venue à l'IA » et « sa région »,
 * absents de la maquette en sections propres), parcours, secteurs.
 */
export const SECTIONS_PERSONNE_A = ["presentation", "parcours", "secteurs"] as const;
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
const FICHES_K = ["k1", "k2", "k3", "k4", "k5"] as const;

export function SectionsPersonneA({
  personne,
  v2,
  portrait,
  tuiles,
  note = "Le travail est réalisé par Axion-IA.com.",
  apresPresentation,
}: {
  /** Posé juste après « Qui est X » (et son « En bref »), avant les sections propres à la personne. */
  apresPresentation?: ReactNode;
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
      if (!v2.presentation && !v2.cheminIa && !v2.regionAime) return null;
      const texte = [v2.presentation, v2.cheminIa, v2.regionAime]
        .filter((t): t is string => Boolean(t && t.trim() !== ""))
        .join("\n\n");
      const lignes: Array<[string, string]> = [
        [
          "Rôle",
          v2.affichage?.role ??
            `${accord === "f" ? "Collaboratrice" : "Collaborateur"} Axion-IA.com`,
        ],
      ];
      if (lieu) lignes.push(["Lieu", lieu]);
      if (v2.secteurs.length > 0) {
        lignes.push([
          "Secteurs connus",
          [...v2.secteurs.map((s) => s.nom), ...(v2.autresSecteurs ?? [])].join(", "),
        ]);
      }
      if (v2.langues.length > 0) lignes.push(["Langues", v2.langues.join(", ")]);
      if (v2.reseaux) lignes.push(["Club", v2.reseaux]);
      if (tuiles && tuiles.length > 0) {
        lignes.length = 0;
        for (const t of tuiles.slice(0, 5)) lignes.push([t.terme, t.valeur]);
      }
      return (
        <SectionPersonne
          id="presentation"
          titre={titre("presentation")}
          fond="fond"
          grille="qg"
          classe="rpl"
        >
          <div>
            <h2 id="presentation-titre">{titre("presentation")}</h2>
            <div className="hist rv">
              <ParagraphesPersonne
                texte={texte}
                ouverture
                surligner
                replierApres={1}
                libelleBascule="Lire la suite"
              />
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
                <div
                  key={terme}
                  className={`k pose ${FICHES_K[i] ?? "k5"}${terme === "Secteurs connus" && v2.secteurs.length > 0 ? "\x20dbl" : ""}`}
                >
                  <dt>{terme}</dt>
                  <dd
                    data-origine={
                      terme === "Club" || terme === "Langues" || terme === "Secteurs connus"
                        ? "personne"
                        : undefined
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
      if (v2.etapes.length === 0 && v2.arrivee === undefined) return null;
      const aEtapes = v2.etapes.length > 0;
      return (
        <SectionPersonne id="parcours" titre={titre("parcours")} fond="tendre" classe="rpl">
          <div className={aEtapes && v2.arrivee !== undefined ? "pg" : "pg pg1"}>
            {aEtapes ? (
              <div className="rv">
                <h3>
                  Avant <span className="whitespace-nowrap">Axion-IA.com</span>
                </h3>
                <BasculeMobile libelle="Voir le parcours" />
                <ol className="frise sup">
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
            {v2.arrivee !== undefined ? (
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
                <h3>{`${roleCollaborateur(accord)} depuis ${v2.arrivee.moisAnnee}`}</h3>
              </div>
            ) : null}
          </div>
        </SectionPersonne>
      );
    },
    secteurs: () =>
      v2.secteurs.length === 0 ? null : (
        <SectionPersonne id="secteurs" titre={titre("secteurs")} fond="sol" classe="rpl">
          <ul className="sg">
            {v2.secteurs.map((s, i) => (
              <li key={i} className={`sc c${(i % 3) + 1} hv rv${i >= 3 ? "\x20sup" : ""}`}>
                <Ill id={illDeSecteur(s.nom, i)} />
                <h3 data-origine="personne">{s.nom}</h3>
                {s.phrase ? <p data-origine="personne">{s.phrase}</p> : null}
              </li>
            ))}
          </ul>
          <p className="mt-4 font-semibold" data-origine="commun">
            Axion-IA.com accompagne tous les secteurs.
          </p>
          {v2.secteurs.length > 3 || (v2.autresSecteurs && v2.autresSecteurs.length > 0) ? (
            <BasculeMobile libelle="Voir les autres exemples" />
          ) : null}
          {v2.autresSecteurs && v2.autresSecteurs.length > 0 ? (
            <div className="sup mt-6" data-origine="personne">
              <h3 className="text-base font-semibold">Et aussi</h3>
              <ul className="mt-3 flex list-none flex-wrap gap-2 p-0">
                {v2.autresSecteurs.map((nom) => {
                  const lien = lienDuSecteur(nom);
                  return (
                    <li
                      key={nom}
                      className="max-w-full rounded-full border px-3 py-1 text-sm [overflow-wrap:anywhere]"
                    >
                      {lien ? (
                        <Link href={lien as never} className="underline">
                          {nom}
                        </Link>
                      ) : (
                        nom
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </SectionPersonne>
      ),
  };
  return (
    <>
      {ordre.map((s) => (
        <Fragment key={s.id}>
          {rendu[s.id as IdSectionA]()}
          {s.id === "presentation" ? apresPresentation : null}
        </Fragment>
      ))}
    </>
  );
}
