/**
 * Gabarit « Situation » (n° 19a à 19f) : un bandeau « exemple type, ce n'est pas un témoignage », puis le déroulé en
 * planches dessinées, sans prénom, le dessin et le texte changeant de côté d'une planche à l'autre.
 */
import { Bloc } from "../blocs/Bloc";
import { Trame } from "../blocs/Corps";
import { Hero } from "../blocs/Hero";
import { IllustrationHero } from "../illustrations/catalogue";
import { Scene } from "../illustrations/Scenes";
import { ETIQUETTE_SITUATION } from "../mots-interdits";
import { SectionB2 } from "./CadreB2";
import type { ProprietesGabarit } from "./Page";

export default function Situation({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const scenes = page.sections.flatMap((s) => (s.bloc.type === "situations" ? s.bloc.scenes : []));
  const illustration = (
    <IllustrationHero
      famille="situation"
      nom={page.illustration.nom}
      mots={page.illustration.mots ?? []}
      nombre={scenes.length}
    />
  );
  const rendues = page.sections.map((s, rang) => (
    <SectionB2
      key={s.id}
      section={s}
      visuel={rang === 0 ? illustration : undefined}
      forme={s.bloc.type}
    >
      {s.bloc.type === "situations" ? (
        <ol className="aa-planches">
          {s.bloc.scenes.map((x, i) => (
            <li key={x.titre}>
              <Scene rang={i} dessin={x.dessin} />
              <div>
                <h3 className="aa-h3">{x.titre}</h3>
                <p>{x.texte}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Bloc bloc={s.bloc} ctx={ctx} />
      )}
    </SectionB2>
  ));
  return (
    <>
      <p className="aa-bandeau">{ETIQUETTE_SITUATION}</p>
      <Hero c={ctx.c} page={page} entree={entree} />
      <Trame ctx={ctx} entree={entree} sections={rendues} />
    </>
  );
}
