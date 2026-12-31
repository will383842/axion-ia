/** Écrans 2 (coordonnées) et 3 (confirmation) du parcours v2027 : composants SERVEUR. `noindex,follow` (voir `meta-2027.ts`). */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

import type { ConfigRendezVous } from "@/server/calendly/types-reservables";

import { CarteEquipe, CeQuiVaSePasser, FilEtapes, Ico, Sprite, TitreRdv } from "./composants";
import { FORMULAIRE, PIED_TICKET, PORTES, PRIVE, type Porte } from "./contenu-2027";
import { FEUILLE_APPEL } from "./Corps";
import { EtapesPrivees } from "./CorpsPrive";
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
  pied = PIED_TICKET,
  confirme = false,
  enfants,
}: {
  creneau: string;
  precision: string;
  pied?: string;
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
        <span>{pied}</span>
      </p>
      {enfants}
    </div>
  );
}

/** Le gabarit de l'écran 2, commun au rendez-vous public et aux rendez-vous privés. */
function GabaritReserver({
  titre,
  retour,
  formulaire,
  ticket,
  etapes,
  equipe,
  reperes,
  tailleFleche,
}: {
  titre: { readonly avant: string; readonly accent: string; readonly apres: string };
  retour: string;
  formulaire: ReactNode;
  ticket: ReactNode;
  etapes: ReactNode;
  /** Rendez-vous privés seulement. */
  equipe?: ReactNode;
  reperes?: readonly string[];
  /** La feuille ne borne pas la flèche du lien de retour : sans taille, elle occupe toute la place. */
  tailleFleche?: number;
}): ReactNode {
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <div className="rdm fond2">
        <Sprite />
        <div className="etape2">
          <div className="tete2">
            <div>
              <a className="retour" href={retour}>
                <Ico nom="i-gauche" {...(tailleFleche ? { taille: tailleFleche } : {})} />{" "}
                {FORMULAIRE.retour}
              </a>
              <FilEtapes courante={2} />
              <TitreRdv texte={titre} id="hero-heading" court />
            </div>
            <div className="tete2-i">
              <Ico nom="scene-form" vue="0 0 320 200" />
            </div>
          </div>
          <div className="mise">
            <div className="formcarte">{formulaire}</div>
            <aside className="cote sticky" aria-label="Votre créneau">
              {ticket}
              <div>
                <h2 className="how-t">{FORMULAIRE.titreEtapes}</h2>
                {etapes}
              </div>
              {equipe}
              {reperes ? (
                <ul className="gratuit">
                  {reperes.map((g) => (
                    <li key={g}>
                      <Ico nom="i-coche" />
                      {g}
                    </li>
                  ))}
                </ul>
              ) : null}
            </aside>
          </div>
        </div>
      </div>
    </CadrePage2027>
  );
}

export function CorpsReserver2027({
  porte,
  creneau,
  ...formulaire
}: PropsFormulaireRdv2027 & { porte: Porte; creneau: string }): ReactNode {
  const p = PORTES[porte];
  return (
    <GabaritReserver
      titre={p.h1Coordonnees}
      retour={formulaire.retourAuCalendrier}
      formulaire={<FormulaireRdv2027 porte={porte} {...formulaire} />}
      ticket={<Ticket creneau={creneau} precision={`Heure de Paris · ${p.surtitreCoordonnees}`} />}
      etapes={<CeQuiVaSePasser porte={porte} />}
    />
  );
}

/**
 * Rendez-vous privés (apporteur, salon, formateur, tour) : même gabarit, libellés du type. « Gratuit » n'y est jamais
 * écrit : seule la promesse du type l'est.
 */
export function CorpsReserverPrive2027({
  config,
  dureeMinutes,
  creneau,
  ...formulaire
}: Omit<PropsFormulaireRdv2027, "porte" | "prive"> & {
  config: ConfigRendezVous;
  /** Lue chez Calendly ; absente si inconnue. */
  dureeMinutes?: number | undefined;
  creneau: string;
  replidUrl: string;
}): ReactNode {
  const { replidUrl, ...champs } = formulaire;
  const lieu = champs.formats.map((f) => PRIVE.lieux[f].texte).join(" ou ");
  return (
    <GabaritReserver
      titre={PORTES["rendez-vous"].h1Coordonnees}
      retour={champs.retourAuCalendrier}
      formulaire={<FormulaireRdv2027 prive={{ replidUrl }} {...champs} />}
      ticket={
        <Ticket
          creneau={creneau}
          precision={["Heure de Paris", dureeMinutes ? `${dureeMinutes} min` : null]
            .filter(Boolean)
            .join(" · ")}
          pied={config.promesse}
        />
      }
      etapes={<EtapesPrivees config={config} />}
      equipe={<CarteEquipe appui={PRIVE.equipe} />}
      reperes={[lieu, PRIVE.confirmation]}
      tailleFleche={22}
    />
  );
}

/** Écran 3 (« Votre échange est réservé ») : il a son fichier et sa feuille (`EcranConfirme.tsx`, `appel-confirme.css`). */
export { CorpsConfirme2027 } from "./EcranConfirme";
