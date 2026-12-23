import type { ReactNode } from "react";
import { EnteteQuestion } from "./EnteteQuestion";

/**
 * Fond de section de la fiche (gabarit v4, maquettes validées du 05/12/2026) : des aplats colorés
 * (`.fv4` : ivoire, sable, mocha à halo, couleur d'appoint de la palette), chaque section
 * recouvrant la précédente par un bord en arche (`.arc`). Les halos viennent de `fiche-v4-css.ts`.
 */
export const HALO_TERRACOTTA = undefined;

export type TonSection =
  "ivoire" | "creme" | "papier" | "fonce" | "terracotta" | "noir" | "solaire" | "pq" | "vif";

const FOND: Record<
  TonSection,
  { classes: string; data: "clair" | "fonce" | "terracotta"; entete: "clair" | "fonce" }
> = {
  ivoire: { classes: "fond", data: "clair", entete: "clair" },
  creme: { classes: "tendre", data: "clair", entete: "clair" },
  papier: { classes: "fond", data: "clair", entete: "clair" },
  fonce: { classes: "nuit", data: "fonce", entete: "fonce" },
  terracotta: { classes: "grad ctc", data: "terracotta", entete: "fonce" },
  noir: { classes: "noir", data: "fonce", entete: "fonce" },
  solaire: { classes: "sol", data: "clair", entete: "clair" },
  pq: { classes: "pq", data: "clair", entete: "clair" },
  vif: { classes: "vif v2", data: "fonce", entete: "fonce" },
};

/**
 * Section de la fiche : fond, espacement, `data-fond` (lu par le test d'enchaînement des fonds)
 * et, si fournie, l'en-tête en question. Sans en-tête, `aria-labelledby` n'est pas posé.
 */
export function SectionFiche({
  id,
  ton = "ivoire",
  entete,
  className,
  children,
}: {
  id: string;
  ton?: TonSection;
  entete?: { surTitre: string; question: string; reponse?: string };
  className?: string;
  children: ReactNode;
}) {
  const fond = FOND[ton];
  return (
    <section
      id={id}
      aria-labelledby={entete ? `${id}-titre` : undefined}
      data-fond={fond.data}
      className={`s ${fond.classes} arc${className ? ` ${className}` : ""}`}
    >
      <div className="w">
        {entete ? (
          <EnteteQuestion
            id={id}
            surTitre={entete.surTitre}
            question={entete.question}
            {...(entete.reponse ? { reponse: entete.reponse } : {})}
            ton={fond.entete}
          />
        ) : null}
        {children}
      </div>
    </section>
  );
}
