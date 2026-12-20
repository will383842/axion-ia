/** Écrans 2 (coordonnées) et 3 (confirmation) du parcours v2027 : composants SERVEUR. `noindex,follow` (voir `meta-2027.ts`). */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import { CarteEquipe, CeQuiVaSePasser, FilEtapes, Ico, Sprite, TitreRdv } from "./composants";
import { CONFIRMATION, FORMULAIRE, PIED_TICKET, PORTES, type Porte } from "./contenu-2027";
import { FEUILLE_APPEL } from "./Corps";
import { FormulaireRdv2027, type PropsFormulaireRdv2027 } from "./FormulaireRdv2027";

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

/** Le ticket « Votre créneau » (maquette) : petit calendrier, jour et heure, mention gratuite. */
function Ticket({
  creneau,
  precision,
  confirme = false,
  enfants,
}: {
  creneau: string;
  precision: string;
  confirme?: boolean;
  enfants?: ReactNode;
}): ReactNode {
  const jm = jourEtMois(creneau);
  return (
    <div className="recap ticket" data-confirme={confirme ? "" : undefined}>
      <p className="k">
        <Ico nom="i-agenda" /> {FORMULAIRE.creneau}
      </p>
      <div className="ligne">
        {jm ? (
          <div className="cal" aria-hidden="true">
            <span>
              {jm.mois}
              <strong>{jm.jour}</strong>
            </span>
          </div>
        ) : null}
        <div>
          <p className="q">{creneau}</p>
          <p className="s">{precision}</p>
        </div>
      </div>
      <p className="pied-t">
        <Ico nom="i-coche" />
        <span>{PIED_TICKET}</span>
      </p>
      {enfants}
    </div>
  );
}

export function CorpsReserver2027({
  porte,
  creneau,
  ...formulaire
}: PropsFormulaireRdv2027 & { creneau: string }): ReactNode {
  const p = PORTES[porte];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <div className="rdm fond2">
        <Sprite />
        <div className="etape2">
          <div className="tete2">
            <div>
              <a className="retour" href={formulaire.retourAuCalendrier}>
                <Ico nom="i-gauche" /> {FORMULAIRE.retour}
              </a>
              <FilEtapes courante={2} />
              <TitreRdv texte={p.h1Coordonnees} id="hero-heading" court />
            </div>
            <div className="tete2-i">
              <Ico nom="scene-form" vue="0 0 320 200" />
            </div>
          </div>
          <div className="mise">
            <div className="formcarte">
              <FormulaireRdv2027 porte={porte} {...formulaire} />
            </div>
            <aside className="cote sticky" aria-label="Votre créneau">
              <Ticket creneau={creneau} precision={`Heure de Paris · ${p.surtitreCoordonnees}`} />
              <div>
                <h2 className="how-t">{FORMULAIRE.titreEtapes}</h2>
                <CeQuiVaSePasser porte={porte} />
              </div>
              <CarteEquipe />
              <ul className="gratuit">
                {FORMULAIRE.reperes.map((g) => (
                  <li key={g}>
                    <Ico nom="i-coche" />
                    {g}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </div>
      </div>
    </CadrePage2027>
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
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <div className="rdm fond2">
        <Sprite />
        <div className="conf">
          <svg className="deco" viewBox="0 0 760 260" aria-hidden="true" focusable="false">
            <use href="#confettis" />
          </svg>
          <FilEtapes courante={3} termine />
          <div className="coche">
            <Ico nom="i-coche" />
          </div>
          <TitreRdv
            texte={{ avant: "Votre échange ", accent: "est réservé", apres: "" }}
            id="hero-heading"
            court
          />
          <Ticket
            confirme
            creneau={creneau}
            precision={`Heure de Paris${libelleFormat ? ` · ${libelleFormat}` : ""} · ${PORTES[porte].surtitreCoordonnees}`}
          />
          {format === "visio" && lienReunion ? (
            <div className="actions">
              <a className="btn-p" href={lienReunion} rel="noopener noreferrer">
                <Ico nom="i-visio" /> Ouvrir le lien de la visio
              </a>
            </div>
          ) : format === "visio" ? (
            <p className="infos info sec">
              <span>Le lien de la visio est dans l’e-mail de confirmation.</span>
            </p>
          ) : null}
          <ul className="suite">
            <li>
              <Ico nom="il-mail" vue={64} />
              <span>{CONFIRMATION.email}</span>
            </li>
            <li>
              <Ico nom="il-cloche" vue={64} />
              <span>{CONFIRMATION.rappels}</span>
            </li>
          </ul>
          <p className="info">
            <span>{CONFIRMATION.gerer}</span>
          </p>
          <p className="info">
            <span>{CONFIRMATION.plusieurs}</span>
          </p>
        </div>
      </div>
    </CadrePage2027>
  );
}
