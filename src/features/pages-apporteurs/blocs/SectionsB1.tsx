/**
 * Sections des gabarits Guide, Question, Comparatif et Sommaire : l'ordre et les fonds viennent du contenu, la mise en
 * page du bloc peut être remplacée par le gabarit. Sans remplacement, `Bloc` rend le bloc.
 */
import type { ReactNode } from "react";

import type { Bloc as BlocPage, SectionPage } from "../types";
import { Bloc, type Contexte } from "./Bloc";
import { Challenges } from "./Challenges";
import { Titre } from "./Titre";

export interface Mise {
  /** Classe de mise en page de la section (`aa-b1-…`). */
  classe?: string;
  /** Remplace le rendu du bloc. */
  contenu?: ReactNode;
}

type SectionDefinition = SectionPage & { bloc: Extract<BlocPage, { type: "definition" }> };

const estDefinition = (s: SectionPage): s is SectionDefinition => s.bloc.type === "definition";

/** Les définitions qui se suivent sont réunies ; toute autre section reste seule. */
function groupes(sections: ReadonlyArray<SectionPage>): SectionPage[][] {
  return sections.reduce<SectionPage[][]>((acc, s) => {
    const dernier = acc.at(-1);
    if (dernier && estDefinition(s) && estDefinition(dernier[0]!)) dernier.push(s);
    else acc.push([s]);
    return acc;
  }, []);
}

/** Plusieurs définitions à la suite : une grille de fiches, l'intertitre sert de titre à chaque fiche. */
function Lexique({ definitions }: { definitions: ReadonlyArray<SectionDefinition> }) {
  const n = definitions.length;
  const colonnes = n % 2 === 0 && n % 3 !== 0 ? 2 : 3;
  return (
    <div className={`aa-sec aa-sec--${definitions[0]!.fond} aa-b1-lexique`}>
      <div className={`p27-in aa-b1-lexique-g aa-b1-lexique-g--${colonnes}`}>
        {definitions.map((s) => (
          <section key={s.id} id={s.id} className="aa-carte" aria-labelledby={`${s.id}-titre`}>
            <Titre niveau={2} id={`${s.id}-titre`} texte={s.intertitre} accent={s.accent} />
            <p>{s.bloc.definition}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Le bloc des challenges suit toujours la première section montrée. */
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
  const rendues = groupes(sections).flatMap((groupe) => {
    const s = groupe[0]!;
    if (groupe.length > 1)
      return [<Lexique key={s.id} definitions={groupe.filter(estDefinition)} />];
    const m = mise(s.bloc, sections.indexOf(s));
    if (!m) return [];
    return [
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
      </section>,
    ];
  });
  return [
    rendues[0],
    <Challenges key="challenges-et-primes" page={ctx.page} />,
    ...rendues.slice(1),
  ];
}
