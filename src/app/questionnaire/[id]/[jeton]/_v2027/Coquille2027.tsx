/**
 * Coquille v2027 du questionnaire client (maquette-questionnaires-clients) : châssis commun (logo, colonne de lecture,
 * pied) et écrans de fin (merci, déjà envoyé, lien invalide). SERVEUR seulement : aucun JavaScript ajouté.
 * Les composants du questionnaire lui-même (une question par écran, brouillon, envoi) ne sont pas touchés.
 */
import type { ReactNode } from "react";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { Icone } from "@/components/espace-ressources/v2027/Icone";

import { ADRESSE_CONTACT, TEXTES } from "../textes";

export function Coquille2027({ children }: { children: ReactNode }) {
  return (
    <Chassis
      cle="questionnaire-client"
      libelle="Questionnaire"
      courrierSeulement={ADRESSE_CONTACT}
      feuillesEnPlus={["ressources-attestation"]}
    >
      <main id="contenu" className="overflow-x-clip">
        {children}
      </main>
    </Chassis>
  );
}

/** Merci (maquette « merci »), déjà envoyé, lien invalide : mêmes textes que l'écran actuel (`TEXTES`). */
export function EcranDeFin2027({ variante }: { variante: "merci" | "deja" | "invalide" }) {
  if (variante === "merci") {
    return (
      <section className="etat ok" role="status" aria-labelledby="fin-titre">
        <span className="ico">
          <Icone nom="ok" />
        </span>
        <h1 id="fin-titre" className="et-t">
          {TEXTES.merciTitre}
        </h1>
        <p className="et-l">{TEXTES.merciLigne}</p>
        <ol className="trio" style={{ textAlign: "left", maxWidth: 300, margin: "20px auto 0" }}>
          <li>
            <span className="tag ok">
              <Icone nom="ok" />
              {TEXTES.merciRecues}
            </span>
            {TEXTES.merciVosReponses}
          </li>
          <li>
            <span className="tag neu">
              <Icone nom="info" />À venir
            </span>
            {TEXTES.merciNotreEmail}
          </li>
          <li>
            <span className="tag neu">
              <Icone nom="info" />À venir
            </span>
            Notre échange
          </li>
        </ol>
        <p className="micro">{TEXTES.merciFermer}</p>
      </section>
    );
  }
  const deja = variante === "deja";
  return (
    <section className={`etat ${deja ? "neu" : "att"}`} aria-labelledby="fin-titre">
      <span className="ico">
        <Icone nom={deja ? "ok" : "link"} />
      </span>
      <h1 id="fin-titre" className="et-t">
        {deja ? TEXTES.dejaTitre : TEXTES.invalideTitre}
      </h1>
      <p className="et-l">{deja ? TEXTES.dejaLigne : TEXTES.invalideLigne}</p>
      <div className="et-a">
        <a className={deja ? "btn s" : "btn"} href={`mailto:${ADRESSE_CONTACT}`}>
          <Icone nom="mail" />
          {TEXTES.nousEcrire}
        </a>
      </div>
    </section>
  );
}
