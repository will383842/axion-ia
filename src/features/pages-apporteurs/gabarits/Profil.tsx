/**
 * Gabarit « Profil » (n° 20, 21, 22, 10, 11) : la personne au milieu de son carnet, puis des sections à deux
 * colonnes (la question à gauche, la réponse à droite) et les quatre gestes le long d'un chemin vertical.
 */
import { Bloc } from "../blocs/Bloc";
import { Challenges } from "../blocs/Challenges";
import { Hero } from "../blocs/Hero";
import { IllustrationHero } from "../illustrations/catalogue";
import { Picto, type NomPicto } from "../illustrations/Pictos";
import { FinDePage, SectionB2 } from "./CadreB2";
import type { ProprietesGabarit } from "./Page";

const GESTES: ReadonlyArray<NomPicto> = ["carnet", "poignee", "dossier", "chiffres"];
const ACQUIS: ReadonlyArray<NomPicto> = ["carnet", "equipe", "poignee", "atelier"];

export default function Profil({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const etapes = page.sections.flatMap((s) => (s.bloc.type === "frise" ? s.bloc.etapes : []));
  return (
    <>
      <Hero
        c={ctx.c}
        page={page}
        entree={entree}
        visuel={
          <IllustrationHero
            famille="profil"
            nom={page.illustration.nom}
            mots={page.illustration.mots ?? []}
            nombre={etapes.length}
          />
        }
      />
      {page.sections.map((s, rang) => (
        <SectionB2
          key={s.id}
          section={s}
          suite={rang === 0 ? <Challenges page={page} /> : null}
          forme={s.bloc.type}
        >
          {s.bloc.type === "coches" ? (
            <ul className="aa-acquis">
              {s.bloc.points.map((p, i) => (
                <li key={p}>
                  <Picto nom={ACQUIS[i % ACQUIS.length]!} />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          ) : s.bloc.type === "frise" ? (
            <ol className="aa-gestes">
              {s.bloc.etapes.map((e, i) => (
                <li key={e.titre}>
                  <span className="aa-gestes-p">
                    <Picto nom={GESTES[i % GESTES.length]!} />
                  </span>
                  <div>
                    <h3 className="aa-h3">{e.titre}</h3>
                    <p>{e.texte}</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <Bloc bloc={s.bloc} ctx={ctx} />
          )}
        </SectionB2>
      ))}
      <FinDePage ctx={ctx} entree={entree} />
    </>
  );
}
