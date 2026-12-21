import type { ReactNode } from "react";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { Section } from "@/components/pages-2027/socle/Section";
import { CadreAvis, HeroAvis } from "./commun";

/**
 * Coquille des deux pages à jeton (client, collaborateur) : un seul bloc, pas de lien vers l'extérieur, pas de
 * JSON-LD, pas de fil d'Ariane structuré (le fil serait une donnée de plus à l'adresse). Les formulaires sont
 * ceux des pages actuelles, passés en enfant, INCHANGÉS.
 */
export function CorpsJeton2027({
  etiquette,
  titre,
  intro,
  introTel,
  children,
}: {
  etiquette: string;
  titre: TexteAccent;
  intro: string;
  introTel?: string;
  children?: ReactNode;
}) {
  return (
    <CadreAvis>
      <HeroAvis
        etiquette={etiquette}
        titre={titre}
        intro={intro}
        {...(introTel ? { introTel } : {})}
      />
      {children ? (
        <Section etiquette="av-h1">
          <div className="av-jeton">{children}</div>
        </Section>
      ) : null}
    </CadreAvis>
  );
}
