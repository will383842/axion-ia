/**
 * Corps v2027 de /fr/accessibilite : mêmes textes que la page actuelle, dans le cadre des pages de texte du socle.
 *
 * RÈGLE D'OR : aucun mot n'est écrit ni modifié ici. Rubriques, référent handicap, catalogue de mesures, circuit,
 * délai et partenaires arrivent tels quels de la page (donc de `mesures-handicap` et `legal-mentions`) ; seule la
 * mise en page change. Les ancres suivent le même algorithme que les pages légales.
 *
 * Serveur seulement, sans JavaScript client.
 */
import type { ReactNode } from "react";

import { ancres } from "../../mentions-legales/_v2027/CorpsLegal";
import type { mesuresHandicapTextes } from "@/content/accessibilite/mesures-handicap";
import { CadreTexte2027, RubriqueTexte } from "./CadreTexte";

type Mesures = ReturnType<typeof mesuresHandicapTextes>;

export interface PropsCorpsAccessibilite {
  isFr: boolean;
  title: string;
  titleEm: string;
  chip: string;
  intro: string;
  /** « Dernière mise à jour : » + date, comme aujourd'hui. */
  libelleMaj: string;
  dateAffichee: string;
  dateIso: string;
  nomFil: string;
  chemin: string;
  sections: ReadonlyArray<{ h: string; p: string }>;
  handicap: { titre: string; intro: string; libelleReferent: string };
  referent: { nom: string; email: string };
  mesures: Mesures;
  partenaires: ReadonlyArray<{ nom: string; url: string; role: string }>;
  voirAussi: ReadonlyArray<{ href: string; label: string }>;
  jsonLd: ReadonlyArray<Record<string, unknown> | null | undefined | false>;
}

export function CorpsAccessibilite2027(p: PropsCorpsAccessibilite): ReactNode {
  const { isFr, mesures } = p;
  const toutes = [...p.sections.map((s) => ({ title: s.h })), { title: p.handicap.titre }];
  const ids = ancres(toutes);
  return (
    <CadreTexte2027
      cle="accessibilite"
      chip={p.chip}
      title={p.title}
      titleEm={p.titleEm}
      intro={p.intro}
      nomFil={p.nomFil}
      chemin={p.chemin}
      maj={
        <>
          {p.libelleMaj}
          <time dateTime={p.dateIso}>{p.dateAffichee}</time>
        </>
      }
      jsonLd={p.jsonLd}
      voirAussi={p.voirAussi}
      libelleVoirAussi={isFr ? "Voir aussi" : "See also"}
      libelleTexte={isFr ? "Texte" : "Text"}
      sommaire={{
        libelle: isFr ? "Sommaire" : "Contents",
        liens: toutes.map((t, i) => ({ id: ids[i]!, titre: t.title })),
      }}
    >
      <div className="l-act" style={{ marginTop: 0, marginBottom: "var(--s-2)" }}>
        <input type="checkbox" id="tout-replier" className="l-replier-c" />
        <label htmlFor="tout-replier" className="l-bt">
          <span className="l-bt-a">{isFr ? "Tout replier" : "Collapse all"}</span>
          <span className="l-bt-b">{isFr ? "Tout déplier" : "Expand all"}</span>
        </label>
      </div>
      <div className="l-secs">
        {p.sections.map((s, i) => (
          <RubriqueTexte key={ids[i]} id={ids[i]!} rang={i + 1} titre={s.h}>
            <p>{s.p}</p>
          </RubriqueTexte>
        ))}

        <RubriqueTexte
          id={ids[p.sections.length]!}
          rang={p.sections.length + 1}
          titre={p.handicap.titre}
        >
          <p>{p.handicap.intro}</p>
          <p>
            {p.handicap.libelleReferent}
            {p.referent.nom ? <strong>{p.referent.nom}</strong> : null}
            {p.referent.nom ? " — " : null}
            <a href={`mailto:${p.referent.email}`}>{p.referent.email}</a>
          </p>

          <h3>{mesures.titreCatalogue}</h3>
          <p>{mesures.introCatalogue}</p>
          <ul className="t-besoins">
            {mesures.besoins.map((b) => (
              <li key={b.besoin}>
                <p>{b.besoin}</p>
                <ul>
                  {b.mesures.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p>{mesures.noteCatalogue}</p>

          <h3>{mesures.titreCircuit}</h3>
          <p>{mesures.introCircuit}</p>
          <ol className="t-etapes">
            {mesures.etapes.map((e) => (
              <li key={e.titre}>
                <strong>{e.titre}</strong> {e.detail}
              </li>
            ))}
          </ol>
          <p>{mesures.delai}</p>

          <h3>{mesures.titreRecours}</h3>
          <p>{mesures.introRecours}</p>
          <ul>
            {p.partenaires.map((x) => (
              <li key={x.nom}>
                <a href={x.url} target="_blank" rel="noopener noreferrer">
                  {x.nom}
                </a>{" "}
                — {x.role}
              </li>
            ))}
          </ul>
        </RubriqueTexte>
      </div>
    </CadreTexte2027>
  );
}
