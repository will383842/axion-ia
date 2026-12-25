/**
 * `/fr/appel/confirme` v2027, état « confirmé » (événement relu chez Calendly : jamais d'heure inventée).
 * Idée visuelle : un BILLET de rendez-vous détachable (le créneau en haut, le talon tamponné « Confirmé » en bas),
 * posé de travers sur un aplat pêche. Écran de service : le premier écran dit ce qui est réservé, quand et avec qui ;
 * la bande suivante dit ce qui arrive, quoi préparer et comment déplacer.
 * Composant SERVEUR, sans JavaScript, sans le sprite de la page mère : ses classes `cf-*` sont dans SA feuille
 * (`public/refonte/pages/appel-confirme.css`), ses pictogrammes suivent la couleur du texte.
 * `noindex,follow` (voir `meta-2027.ts`). Les états incertain, à vérifier et sans détail gardent l'écran actuel.
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import {
  CONFIRMATION,
  ETAPES_FIL,
  FORMULAIRE,
  PIED_TICKET,
  PORTES,
  SIGNATURE_EQUIPE,
  type Porte,
} from "./contenu-2027";

export const FEUILLE_CONFIRME = "appel-confirme";

/** « Quoi préparer » : propre à cet écran (les autres phrases viennent de `contenu-2027.ts`, inchangé). */
export const A_PREPARER = {
  titre: "À préparer : presque rien",
  texte: "Notez une ou deux tâches qui pèsent sur vos marges. Nous partons de là.",
} as const;

const MOIS_COURTS: Readonly<Record<string, string>> = {
  janvier: "janv.",
  février: "févr.",
  mars: "mars",
  avril: "avr.",
  mai: "mai",
  juin: "juin",
  juillet: "juil.",
  août: "août",
  septembre: "sept.",
  octobre: "oct.",
  novembre: "nov.",
  décembre: "déc.",
};

/** « Jeudi 17 décembre, 10 h » : le numéro et le mois abrégé du petit calendrier. `null` si le texte n'a pas cette forme. */
function jourEtMois(creneau: string): { jour: string; mois: string } | null {
  const m = creneau.match(/(\d{1,2})\s+(\p{L}+)/u);
  const mois = m?.[2] ? MOIS_COURTS[m[2].toLowerCase()] : undefined;
  return m?.[1] && mois ? { jour: m[1], mois } : null;
}

const MARQUE = "Axion-IA.com";

/** Le nom de la marque ne se coupe jamais à son trait d'union. */
function sansCoupure(texte: string): ReactNode {
  const [avant, apres] = texte.split(MARQUE);
  if (apres === undefined) return texte;
  return (
    <>
      {avant}
      <span className="cf-nb">{MARQUE}</span>
      {apres}
    </>
  );
}

const SVG = { viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false" } as const;

function Coche() {
  return (
    <svg {...SVG}>
      <path
        d="M5 12.500l4.500 4.500L19 7.500"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Camera() {
  return (
    <svg {...SVG}>
      <rect
        x="3"
        y="6"
        width="12"
        height="12"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M15 10.500l6-3v9l-6-3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Le billet : le créneau (vrai texte), la perforation, puis le talon (avec qui, gratuit, tampon). */
function Billet({ creneau, precision }: { creneau: string; precision: string }): ReactNode {
  const jm = jourEtMois(creneau);
  return (
    <div className="cf-billet">
      <div className="cf-b-haut">
        <p className="cf-b-k">{FORMULAIRE.creneau}</p>
        <div className="cf-b-l">
          {jm ? (
            <div className="cf-cal" aria-hidden="true">
              <span>{jm.mois}</span>
              <strong>{jm.jour}</strong>
            </div>
          ) : null}
          <div>
            <p className="cf-b-q">{creneau}</p>
            <p className="cf-b-s">{precision}</p>
          </div>
        </div>
      </div>
      <div className="cf-b-perf" aria-hidden="true" />
      <div className="cf-b-talon">
        <p className="cf-b-qui">{sansCoupure(SIGNATURE_EQUIPE)}</p>
        <p className="cf-b-g">
          <Coche />
          <span>{PIED_TICKET}</span>
        </p>
        <span className="cf-tampon" aria-hidden="true">
          {ETAPES_FIL[2]}
        </span>
      </div>
    </div>
  );
}

/** « Votre échange est réservé » : seulement quand l'événement a été relu chez Calendly (jamais d'heure inventée). */
export function CorpsConfirme2027({
  creneau,
  format,
  lienReunion,
  porte = "rendez-vous",
}: {
  creneau: string;
  format: "visio" | "telephone" | "sur_place" | "autre";
  lienReunion: string | null;
  porte?: Porte;
}): ReactNode {
  const libelleFormat =
    format === "visio"
      ? "En visio"
      : format === "telephone"
        ? "Par téléphone"
        : format === "sur_place"
          ? "Sur place"
          : "";
  const suite = [
    { titre: CONFIRMATION.email, texte: null },
    { titre: CONFIRMATION.rappels, texte: null },
    { titre: A_PREPARER.titre, texte: A_PREPARER.texte },
  ];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_CONFIRME} />
      <div className="cf">
        <section className="cf-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <div className="cf-g">
              <div className="cf-z-tete">
                <ol className="cf-fil" aria-label="Avancement : terminé">
                  {ETAPES_FIL.map((nom) => (
                    <li key={nom}>
                      <Coche />
                      <span>{nom}</span>
                    </li>
                  ))}
                </ol>
                <h1 className="p27-h cf-h1" id="hero-heading" data-focus tabIndex={-1}>
                  Votre échange{" "}
                  <span className="cf-soul">
                    <em className="p27-acc">est réservé</em>
                    <svg viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
                      <path
                        d="M2 8 C 40 1, 70 12, 110 6 S 190 2, 230 8 S 280 4, 298 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h1>
              </div>
              <div className="cf-z-visuel">
                <Billet
                  creneau={creneau}
                  precision={`Heure de Paris${libelleFormat ? ` · ${libelleFormat}` : ""} · ${PORTES[porte].surtitreCoordonnees}`}
                />
              </div>
              <div className="cf-z-corps">
                {format === "visio" && lienReunion ? (
                  <a className="p27-btn btn-p cf-btn" href={lienReunion} rel="noopener noreferrer">
                    <Camera /> Ouvrir le lien de la visio
                  </a>
                ) : format === "visio" ? (
                  <p className="cf-lien">Le lien de la visio est dans l’e-mail de confirmation.</p>
                ) : null}
                <p className="cf-gerer">{CONFIRMATION.gerer}</p>
              </div>
            </div>
          </div>
        </section>
        <section className="cf-suite" aria-labelledby="cf-suite-t">
          <div className="p27-in">
            <h2 className="p27-h p27-h--3" id="cf-suite-t">
              {FORMULAIRE.titreEtapes}
            </h2>
            <ol className="cf-etapes">
              {suite.map((e, i) => (
                <li key={e.titre}>
                  <span className="cf-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>
                    <b>{e.titre}</b>
                    {e.texte ? <span className="cf-t">{e.texte}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
            <p className="cf-plus">{CONFIRMATION.plusieurs}</p>
          </div>
        </section>
      </div>
    </CadrePage2027>
  );
}
