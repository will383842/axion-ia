/** Écrans 2 (coordonnées) et 3 (confirmation) du parcours v2027 : composants SERVEUR. `noindex,follow` (voir `meta-2027.ts`). */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { CeQuiVaSePasser, FilEtapes } from "./composants";
import { CONFIRMATION, FORMULAIRE, PORTES, type Porte } from "./contenu-2027";
import { FEUILLE_APPEL } from "./Corps";
import { FormulaireRdv2027, type PropsFormulaireRdv2027 } from "./FormulaireRdv2027";

export function CorpsReserver2027({
  porte,
  creneau,
  ...formulaire
}: PropsFormulaireRdv2027 & { creneau: string }): ReactNode {
  const p = PORTES[porte];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <div className="rd-etape2">
        <div className="p27-in rd-etape2-in">
          <div className="rd-etape2-form">
            <a className="rd-retour" href={formulaire.retourAuCalendrier}>
              ← {FORMULAIRE.retour}
            </a>
            <FilEtapes courante={2} />
            <Titre niveau={1} texte={p.h1Coordonnees} id="hero-heading" />
            <FormulaireRdv2027 porte={porte} {...formulaire} />
          </div>
          <aside className="rd-etape2-cote" aria-label="Votre créneau">
            <div className="rd-carte-creneau">
              <p className="rd-carte-etiquette">{FORMULAIRE.creneau}</p>
              <p className="rd-carte-creneau-t">{creneau}</p>
              <p className="rd-carte-micro">Heure de Paris · {p.surtitreCoordonnees}</p>
              <p className="rd-carte-micro">{p.carteMicro}</p>
            </div>
            <h2 className="rd-cote-titre">{FORMULAIRE.titreEtapes}</h2>
            <CeQuiVaSePasser porte={porte} />
            <ul className="rd-reperes">
              {FORMULAIRE.reperes.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </aside>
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
      <div className="rd-conf">
        <div className="p27-in rd-conf-in">
          <FilEtapes courante={3} />
          <Titre niveau={1} texte={CONFIRMATION.h1} id="hero-heading" />
          <div className="rd-carte-creneau" data-confirme>
            <p className="rd-carte-etiquette">{CONFIRMATION.creneau}</p>
            <p className="rd-carte-creneau-t">{creneau}</p>
            <p className="rd-carte-micro">
              Heure de Paris{libelleFormat ? ` · ${libelleFormat}` : ""} ·{" "}
              {PORTES[porte].surtitreCoordonnees}
            </p>
            <p className="rd-carte-micro">{PORTES[porte].carteMicro}</p>
            {format === "visio" && lienReunion ? (
              <p>
                <a
                  className="rd-bouton rd-bouton--plein"
                  href={lienReunion}
                  rel="noopener noreferrer"
                >
                  Ouvrir le lien de la visio
                </a>
              </p>
            ) : format === "visio" ? (
              <p className="rd-carte-micro">
                Le lien de la visio est dans l’e-mail de confirmation.
              </p>
            ) : null}
          </div>
          <ul className="rd-conf-liste">
            <li>{CONFIRMATION.email}</li>
            <li>{CONFIRMATION.rappels}</li>
          </ul>
          <p className="rd-information">{CONFIRMATION.gerer}</p>
          <p className="rd-information">{CONFIRMATION.plusieurs}</p>
        </div>
      </div>
    </CadrePage2027>
  );
}
