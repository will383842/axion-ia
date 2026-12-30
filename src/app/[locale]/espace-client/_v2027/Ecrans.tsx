/**
 * Écrans d'accès de l'espace client (ADR 0086, lot L4), dans leur châssis en deux moitiés (`ChassisEntree`).
 * Présentation seulement, côté serveur : aucune requête, aucun jeton. Les formulaires viennent des pages.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { INTROUVABLE } from "@/server/espace-client/pieces/introuvable";
import { CHEMIN_DEMANDER, CHEMIN_ESPACE_CLIENT } from "@/server/espace-client/routes";

import { Etat, Ico, LienEcrire } from "../../portail/_v2027/pieces";

import { ChassisEntree } from "./ChassisEntree";

/** Titre d'entrée : un mot en italique d'accent, avec le trait commun (`em.acc`). */
function Titre({ avant, accent, phrase }: { avant: string; accent: string; phrase: ReactNode }) {
  return (
    <header className="pt">
      <h1>
        {avant}
        <em className="acc">{accent}</em>
      </h1>
      <p>{phrase}</p>
    </header>
  );
}

export function Entrer2027({
  personne,
  entreprise,
  formulaire,
}: {
  personne: string;
  entreprise: string;
  formulaire: (bouton: ReactNode) => ReactNode;
}) {
  return (
    <ChassisEntree>
      <Titre
        avant="Entrer dans "
        accent="l’espace client"
        phrase={
          personne ? (
            <>
              Vous entrez en tant que <strong>{personne}</strong>, pour{" "}
              <strong>{entreprise}</strong>.
            </>
          ) : (
            <>
              Vous entrez dans l’espace client de <strong>{entreprise}</strong>.
            </>
          )
        }
      />
      <div className="centre">
        <div className="card">
          {formulaire(
            <button className="btn full" type="submit">
              <Ico n="key" />
              Entrer
            </button>,
          )}
          <p className="micro">
            Ce n’est pas vous ? Fermez cette page et ne transférez pas le lien.
          </p>
        </div>
      </div>
    </ChassisEntree>
  );
}

export function AccesInvalide2027({ patientez }: { patientez: boolean }) {
  return (
    <ChassisEntree>
      <Etat
        ton="att"
        icone="clock"
        titre={patientez ? "Réessayez dans une minute" : "Ce lien ne fonctionne plus"}
        phrase={
          patientez
            ? "L’accès est momentanément limité. Ouvrez de nouveau le lien reçu par e-mail."
            : "Un lien ne sert qu’une fois et expire. Demandez-en un nouveau, il arrive par e-mail."
        }
      >
        <Link className="btn" href={CHEMIN_DEMANDER} prefetch={false}>
          <Ico n="mail" />
          Recevoir un nouveau lien
        </Link>
        <LienEcrire principal={false} />
      </Etat>
    </ChassisEntree>
  );
}

/** Une pièce ou une prestation introuvable. Rien n'est lu : la même page pour tous. */
export function Introuvable2027() {
  return (
    <ChassisEntree>
      <Etat ton="neu" icone="info" titre={INTROUVABLE.titre} phrase={INTROUVABLE.phrase}>
        <a className="btn" href={CHEMIN_ESPACE_CLIENT}>
          <Ico n="home" />
          {INTROUVABLE.retour}
        </a>
      </Etat>
    </ChassisEntree>
  );
}

const MESSAGES = {
  adresse: { ton: "err", icone: "alert", texte: "Cette adresse e-mail n’est pas complète." },
  patientez: {
    ton: "att",
    icone: "clock",
    texte: "Demande non enregistrée. Réessayez dans quelques minutes, ou écrivez-nous.",
  },
  quitte: { ton: "ok", icone: "ok", texte: "Vous avez quitté l’espace client." },
  session: {
    ton: "att",
    icone: "clock",
    texte: "Votre session est fermée. Demandez un nouveau lien pour revenir.",
  },
} as const;

export type EtatDemande = keyof typeof MESSAGES | "envoye" | null;

export function etatDemande(brut: unknown): EtatDemande {
  if (brut === "envoye") return "envoye";
  return typeof brut === "string" && Object.hasOwn(MESSAGES, brut)
    ? (brut as keyof typeof MESSAGES)
    : null;
}

export function DemanderAcces2027({
  etat,
  formulaire,
}: {
  etat: EtatDemande;
  formulaire: (champs: ReactNode) => ReactNode;
}) {
  if (etat === "envoye") {
    return (
      <ChassisEntree>
        <Etat
          ton="ok"
          icone="mail"
          titre="Demande enregistrée"
          phrase="Si cette adresse a un accès, un lien vient de partir. Il est valable 24 heures. Pensez à regarder vos courriers indésirables."
          role="status"
        >
          <LienEcrire principal={false} />
        </Etat>
      </ChassisEntree>
    );
  }
  const message = etat === null ? null : MESSAGES[etat];
  const enErreur = etat === "adresse";
  return (
    <ChassisEntree>
      <Titre
        avant="Recevoir "
        accent="mon lien"
        phrase="Saisissez l’adresse e-mail qui a reçu votre invitation. Vous recevez un lien personnel."
      />
      <div className="centre">
        {message ? (
          <div
            className={`msg ${message.ton}`}
            id="ec-message"
            role={message.ton === "err" ? "alert" : "status"}
          >
            <Ico n={message.icone} />
            {message.texte}
          </div>
        ) : null}
        <div className="card">
          {formulaire(
            <>
              <label htmlFor="ec-email">Votre adresse e-mail</label>
              <input
                id="ec-email"
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                {...(enErreur ? { "aria-invalid": true, "aria-describedby": "ec-message" } : {})}
              />
              <button className="btn full" type="submit">
                <Ico n="mail" />
                Recevoir mon lien
              </button>
            </>,
          )}
        </div>
      </div>
    </ChassisEntree>
  );
}
