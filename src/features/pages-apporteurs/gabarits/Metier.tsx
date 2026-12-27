/**
 * Gabarit « Métier » (n° 45, 47) : le lieu de travail en grand, les cas concrets en dossiers numérotés, les mots qui
 * parlent au dirigeant en bulles décalées, et le fait propre au métier. Sans cas publié, la section des cas n'est pas
 * rendue ; l'ouverture reste bloquée par `publication.ts` tant qu'il n'y en a pas trois.
 */
import { Bloc } from "../blocs/Bloc";
import { Challenges } from "../blocs/Challenges";
import { Hero } from "../blocs/Hero";
import { IllustrationHero } from "../illustrations/catalogue";
import { Picto } from "../illustrations/Pictos";
import { FinDePage, SectionB2 } from "./CadreB2";
import type { ProprietesGabarit } from "./Page";

export default function Metier({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  const sections = page.sections.filter(
    (s) => s.bloc.type !== "cas-concrets" || ctx.cas.length > 0,
  );
  return (
    <>
      <Hero
        c={ctx.c}
        page={page}
        entree={entree}
        visuel={
          <IllustrationHero
            famille="metier"
            nom={page.illustration.nom}
            mots={page.illustration.mots ?? []}
            nombre={ctx.cas.length}
          />
        }
      />
      {page.faitMetier ? (
        <aside className="aa-fait">
          <div className="p27-in">
            <Picto nom="carnet" />
            <p>{page.faitMetier.texte}</p>
          </div>
        </aside>
      ) : null}
      {sections.map((s, rang) => (
        <SectionB2
          key={s.id}
          section={s}
          suite={rang === 0 ? <Challenges page={page} /> : null}
          forme={s.bloc.type}
        >
          {s.bloc.type === "cas-concrets" ? (
            <>
              <p className="aa-intro">{s.bloc.intro}</p>
              <ol className="aa-dossiers">
                {ctx.cas.map((x) => (
                  <li key={x.id}>
                    <Picto nom="dossier" />
                    <a href={x.href}>{x.titre}</a>
                  </li>
                ))}
              </ol>
            </>
          ) : s.bloc.type === "bulles" ? (
            <ul className="aa-echange">
              {s.bloc.bulles.map((b) => (
                <li key={b.question} className="aa-bulle">
                  {b.question}
                </li>
              ))}
            </ul>
          ) : (
            <Bloc bloc={s.bloc} ctx={ctx} />
          )}
        </SectionB2>
      ))}
      <FinDePage ctx={ctx} entree={entree} />
    </>
  );
}
