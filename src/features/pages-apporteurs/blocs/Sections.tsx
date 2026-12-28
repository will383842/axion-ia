/** Les sections d'une page, dans l'ordre du contenu, sur des fonds alternés. */
import type { ReactNode } from "react";

import { Bloc, type Contexte } from "./Bloc";
import { Tete } from "./Tete";

/** Une liste, pour que la trame y intercale ses blocs. */
export function sectionsDe(ctx: Contexte, visuel?: ReactNode): ReactNode[] {
  return ctx.page.sections.map((s, i) => (
    <section
      key={s.id}
      id={s.id}
      className={`aa-sec aa-sec--${s.fond}`}
      aria-labelledby={`${s.id}-titre`}
    >
      <div className="p27-in">
        <Tete section={s} visuel={i === 0 ? visuel : undefined} />
        <Bloc bloc={s.bloc} ctx={ctx} />
      </div>
    </section>
  ));
}
