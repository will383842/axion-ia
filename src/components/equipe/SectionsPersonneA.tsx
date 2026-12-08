import { Fragment } from "react";
import { Container } from "@/components/layout/Container";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { nomDepartement } from "@/lib/equipe/departements";
import { SECTIONS_PAGE, titreDeSection, type SectionPageDef } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";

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
export function SectionsPersonneA({ personne, v2 }: { personne: PersonneA; v2: ContenuV2 }) {
  const { prenom, accord } = personne;
  const ordre: readonly SectionPageDef[] = SECTIONS_PAGE.filter((s) =>
    (SECTIONS_PERSONNE_A as readonly string[]).includes(s.id),
  );
  const titre = (id: IdSectionA) => titreDeSection(id, prenom, accord);
  const lieu = lieuDe(personne);
  const rendu: Record<IdSectionA, () => React.ReactNode> = {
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
      return (
        <Section id="presentation" titre={titre("presentation")} fond="bg-bg">
          <Paragraphes texte={v2.presentation} />
          <div className="border-border bg-paper rounded-2xl border p-5">
            <h3 className="text-fg-muted text-xs font-semibold tracking-[0.12em] uppercase">
              En bref
            </h3>
            <dl className="mt-3 space-y-2">
              {lignes.map(([terme, valeur]) => (
                <div key={terme} className="sm:flex sm:gap-3">
                  <dt className="font-semibold">{terme} :</dt>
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
          </div>
          <p className="text-fg-muted text-base">Le travail est réalisé par Axion-IA.com.</p>
        </Section>
      );
    },
    parcours: () => {
      if (v2.etapes.length === 0 && v2.anneeArrivee === undefined) return null;
      return (
        <Section id="parcours" titre={titre("parcours")} fond="bg-sand">
          {v2.etapes.length > 0 ? (
            <>
              <h3 className="font-serif text-2xl">Avant Axion-IA.com</h3>
              <div className="space-y-6">
                {v2.etapes.map((e, i) => (
                  <div key={i}>
                    <h4 data-origine="personne" className="text-xl font-semibold">
                      {e.texte}
                    </h4>
                    <p data-origine="personne" className="text-fg-muted">
                      {e.periode}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          {v2.anneeArrivee !== undefined ? (
            <h3 className="font-serif text-2xl">
              Dans le réseau Axion-IA.com depuis {v2.anneeArrivee}
            </h3>
          ) : null}
        </Section>
      );
    },
    secteurs: () =>
      v2.secteurs.length === 0 ? null : (
        <Section id="secteurs" titre={titre("secteurs")} fond="bg-bg">
          <div className="space-y-6">
            {v2.secteurs.map((s, i) => (
              <div key={i}>
                <h3 data-origine="personne" className="font-serif text-2xl">
                  {s.nom}
                </h3>
                <p data-origine="personne" className="mt-2">
                  {s.phrase}
                </p>
              </div>
            ))}
          </div>
        </Section>
      ),
    chemin_ia: () =>
      v2.cheminIa ? (
        <Section id="chemin-ia" titre={titre("chemin_ia")} fond="bg-sand">
          <Paragraphes texte={v2.cheminIa} />
        </Section>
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
