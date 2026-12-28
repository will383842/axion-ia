/** Les sections d'une page, dans l'ordre du contenu, sur des fonds alternés. */
import { Fragment } from "react";

import { Challenges } from "./Challenges";
import { Titre } from "./Titre";
import { Bloc, type Contexte } from "./Bloc";

export function Sections({ ctx }: { ctx: Contexte }) {
  return ctx.page.sections.map((s, i) => (
    <Fragment key={s.id}>
      <section id={s.id} className={`aa-sec aa-sec--${s.fond}`} aria-labelledby={`${s.id}-titre`}>
        <div className="p27-in">
          <div className="aa-tete">
            <Titre niveau={2} id={`${s.id}-titre`} texte={s.intertitre} accent={s.accent} />
            {s.chapo ? <p className="aa-chapo">{s.chapo}</p> : null}
          </div>
          <Bloc bloc={s.bloc} ctx={ctx} />
        </div>
      </section>
      {i === 0 ? <Challenges page={ctx.page} /> : null}
    </Fragment>
  ));
}
