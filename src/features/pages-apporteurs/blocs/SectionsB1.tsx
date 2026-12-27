/**
 * Sections des gabarits Guide, Question, Comparatif et Sommaire : l'ordre et les fonds viennent du contenu, la mise en
 * page du bloc peut être remplacée par le gabarit. Sans remplacement, `Bloc` rend le bloc.
 */
import type { ReactNode } from "react";

import type { Bloc as BlocPage, SectionPage } from "../types";
import { Bloc, type Contexte } from "./Bloc";
import { Titre } from "./Titre";

export interface Mise {
  /** Classe de mise en page de la section (`aa-b1-…`). */
  classe?: string;
  /** Remplace le rendu du bloc. */
  contenu?: ReactNode;
}

export function SectionsB1({
  ctx,
  sections = ctx.page.sections,
  mise,
}: {
  ctx: Contexte;
  sections?: ReadonlyArray<SectionPage>;
  /** `null` : la section entière est absente (rien à montrer). */
  mise: (bloc: BlocPage, rang: number) => Mise | null;
}) {
  return sections.map((s, rang) => {
    const m = mise(s.bloc, rang);
    if (!m) return null;
    return (
      <section
        key={s.id}
        id={s.id}
        className={`aa-sec aa-sec--${s.fond}${m.classe ? ` ${m.classe}` : ""}`}
        aria-labelledby={`${s.id}-titre`}
      >
        <div className="p27-in">
          <div className="aa-tete">
            <Titre niveau={2} id={`${s.id}-titre`} texte={s.intertitre} accent={s.accent} />
            {s.chapo ? <p className="aa-chapo">{s.chapo}</p> : null}
          </div>
          {m.contenu ?? <Bloc bloc={s.bloc} ctx={ctx} />}
        </div>
      </section>
    );
  });
}
