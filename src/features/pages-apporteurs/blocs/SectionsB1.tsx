/**
 * Sections des gabarits Guide, Question, Comparatif et Sommaire : l'ordre et les fonds viennent du contenu, la mise en
 * page du bloc peut être remplacée par le gabarit. Sans remplacement, `Bloc` rend le bloc.
 */
import type { ReactNode } from "react";

import type { Bloc as BlocPage, SectionPage } from "../types";
import { Bloc, type Contexte } from "./Bloc";
import { Tete } from "./Tete";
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
function Lexique({
  definitions,
  visuel,
}: {
  definitions: ReadonlyArray<SectionDefinition>;
  visuel?: ReactNode;
}) {
  const n = definitions.length;
  const colonnes = n % 2 === 0 && n % 3 !== 0 ? 2 : 3;
  return (
    <div className={`aa-sec aa-sec--${definitions[0]!.fond} aa-b1-lexique`}>
      {visuel ? <div className="p27-in aa-sec-visuel">{visuel}</div> : null}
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

/** Une liste, pour que la trame y intercale ses blocs. La première reçoit l'illustration de la page. */
export function sectionsB1({
  ctx,
  sections = ctx.page.sections,
  mise,
  visuel,
}: {
  ctx: Contexte;
  sections?: ReadonlyArray<SectionPage>;
  /** `null` : la section entière est absente (rien à montrer). */
  mise: (bloc: BlocPage, rang: number) => Mise | null;
  visuel?: ReactNode;
}): ReactNode[] {
  let premiere = true;
  return groupes(sections).flatMap((groupe) => {
    const s = groupe[0]!;
    const m = groupe.length > 1 ? {} : mise(s.bloc, sections.indexOf(s));
    if (!m) return [];
    const dessin = premiere ? visuel : undefined;
    premiere = false;
    if (groupe.length > 1) {
      return [<Lexique key={s.id} definitions={groupe.filter(estDefinition)} visuel={dessin} />];
    }
    return [
      <section
        key={s.id}
        id={s.id}
        className={`aa-sec aa-sec--${s.fond}${m.classe ? ` ${m.classe}` : ""}`}
        aria-labelledby={`${s.id}-titre`}
      >
        <div className="p27-in">
          <Tete section={s} visuel={dessin} />
          {m.contenu ?? <Bloc bloc={s.bloc} ctx={ctx} />}
        </div>
      </section>,
    ];
  });
}
