/**
 * Coquille v2027 du questionnaire client (maquette-questionnaires-clients) : châssis commun (logo, pied sans lien
 * sortant), scène « la fiche de préparation » et écrans de fin (merci, déjà envoyé, lien invalide). SERVEUR seulement :
 * aucun JavaScript ajouté. La logique du questionnaire (une question par écran, brouillon, envoi) n'est pas touchée.
 * Feuille propre à la page : `public/refonte/pages/questionnaire-client.css`.
 */
import type { ReactNode } from "react";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { Icone } from "@/components/espace-ressources/v2027/Icone";

import { ADRESSE_CONTACT, TEXTES } from "../textes";
import { FicheVisuel, type EtatFiche } from "./visuels";

export function Coquille2027({
  children,
  feuilleEnPlus,
}: {
  children: ReactNode;
  /** Feuille d'une page voisine du même châssis (les rappels), chargée après celle du questionnaire. */
  feuilleEnPlus?: string;
}) {
  return (
    <Chassis
      cle="questionnaire-client"
      libelle="Questionnaire"
      courrierSeulement={ADRESSE_CONTACT}
      feuillesEnPlus={[
        "ressources-attestation",
        "questionnaire-client",
        ...(feuilleEnPlus ? [feuilleEnPlus] : []),
      ]}
    >
      <main className="overflow-x-clip">{children}</main>
    </Chassis>
  );
}

/** La scène : la fiche d'un côté, le contenu de l'autre (téléphone : la fiche en bandeau, au-dessus). */
function Scene({
  etat,
  n,
  classe,
  children,
}: {
  etat: EtatFiche;
  n?: number;
  classe: string;
  children: ReactNode;
}) {
  return (
    <div className={`qc ${classe}`}>
      <figure className="qc-fig">
        <FicheVisuel etat={etat} {...(n === undefined ? {} : { n })} />
      </figure>
      <div className="qc-corps">{children}</div>
    </div>
  );
}

/** Questionnaire ouvert : la fiche porte le nombre de questions. */
export function SceneOuverte2027({ n, children }: { n: number; children: ReactNode }) {
  return (
    <Scene etat="ouvert" n={n} classe="qc-ouvert">
      {children}
    </Scene>
  );
}

/** Titre d'un écran de fin : la fin de la phrase (`accent`) passe en italique de couleur, si elle s'y trouve. */
function TitreFin({ texte, accent }: { texte: string; accent: string }) {
  const i = texte.lastIndexOf(accent);
  return (
    <h1 id="fin-titre" className="qf-h">
      {i <= 0 ? (
        texte
      ) : (
        <>
          {texte.slice(0, i)}
          <em>{accent}</em>
          {texte.slice(i + accent.length)}
        </>
      )}
    </h1>
  );
}

/** Merci (maquette « merci »), déjà envoyé, lien invalide : mêmes textes que l'écran actuel (`TEXTES`). */
export function EcranDeFin2027({ variante }: { variante: "merci" | "deja" | "invalide" }) {
  if (variante === "merci") {
    return (
      <Scene etat="merci" classe="qc-fin">
        <section className="qf" role="status" aria-labelledby="fin-titre">
          <TitreFin texte={TEXTES.merciTitre} accent="c'est reçu" />
          <p className="qf-l">{TEXTES.merciLigne}</p>
          <ol className="qf-frise" aria-label="La suite">
            <li className="fait">
              <span className="qf-pt">
                <Icone nom="ok" />
              </span>
              <b>{TEXTES.merciVosReponses}</b>
              <span className="qf-et">{TEXTES.merciRecues}</span>
            </li>
            <li>
              <span className="qf-pt">
                <Icone nom="mail" />
              </span>
              <b>{TEXTES.merciNotreEmail}</b>
              <span className="qf-et">À venir</span>
            </li>
            <li>
              <span className="qf-pt">
                <Icone nom="info" />
              </span>
              <b>Notre échange</b>
              <span className="qf-et">À venir</span>
            </li>
          </ol>
          <p className="qf-micro">{TEXTES.merciFermer}</p>
        </section>
      </Scene>
    );
  }
  const deja = variante === "deja";
  return (
    <Scene etat={deja ? "deja" : "invalide"} classe="qc-fin">
      <section className="qf" aria-labelledby="fin-titre">
        <p className={`qf-tag ${deja ? "ok" : "att"}`}>
          <Icone nom={deja ? "ok" : "link"} />
          {deja ? TEXTES.dejaPastille : TEXTES.invalidePastille}
        </p>
        {deja ? (
          <TitreFin texte={TEXTES.dejaTitre} accent="bien arrivées" />
        ) : (
          <TitreFin texte={TEXTES.invalideTitre} accent="ne fonctionne plus" />
        )}
        <p className="qf-l">{deja ? TEXTES.dejaLigne : TEXTES.invalideLigne}</p>
        <div className="qf-a">
          <a className="btn" href={`mailto:${ADRESSE_CONTACT}`}>
            <Icone nom="mail" />
            {TEXTES.nousEcrire}
          </a>
          <p className="qf-micro">{ADRESSE_CONTACT}</p>
        </div>
      </section>
    </Scene>
  );
}
