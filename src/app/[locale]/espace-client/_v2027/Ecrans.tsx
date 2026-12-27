/**
 * Écrans d'accès de l'espace client (ADR 0086, lot L4), dans le châssis de l'espace stagiaire.
 * Présentation seulement, côté serveur : aucune requête, aucun jeton. Les formulaires viennent des pages.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CHEMIN_DEMANDER } from "@/server/espace-client/routes";

import { ChassisJeton, EnTete, Etat, Ico, LienEcrire } from "../../portail/_v2027/pieces";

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
    <ChassisJeton etiquette="client" scene="acces">
      <EnTete
        titre={{ avant: "Entrer dans ", accent: "l’espace client" }}
        phrase={
          <>
            Vous entrez en tant que <strong>{personne}</strong>, pour <strong>{entreprise}</strong>.
          </>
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
    </ChassisJeton>
  );
}

export function AccesInvalide2027({ patientez }: { patientez: boolean }) {
  return (
    <ChassisJeton etiquette="client" scene="connexion">
      <Etat
        ton="att"
        icone="clock"
        titre={patientez ? "Réessayez dans une minute" : "Ce lien ne fonctionne plus"}
        phrase={
          patientez
            ? "L’accès est momentanément limité. Attendez une minute, puis ouvrez de nouveau le lien reçu par e-mail."
            : "Un lien ne sert qu’une fois et expire. Demandez-en un nouveau, il arrive par e-mail."
        }
      >
        <Link className="btn" href={CHEMIN_DEMANDER} prefetch={false}>
          <Ico n="mail" />
          Recevoir un nouveau lien
        </Link>
        <LienEcrire principal={false} />
      </Etat>
    </ChassisJeton>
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
      <ChassisJeton etiquette="client" scene="acces">
        <Etat
          ton="ok"
          icone="mail"
          titre="Demande enregistrée"
          phrase="Si cette adresse a un accès, un lien vient de partir. Il est valable 24 heures. Pensez à regarder vos courriers indésirables."
          role="status"
        >
          <LienEcrire principal={false} />
        </Etat>
      </ChassisJeton>
    );
  }
  const message = etat === null ? null : MESSAGES[etat];
  const enErreur = etat === "adresse";
  return (
    <ChassisJeton etiquette="client" scene="acces">
      <EnTete
        titre={{ avant: "Recevoir ", accent: "mon lien" }}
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
    </ChassisJeton>
  );
}

/** Accueil provisoire : prestations et documents arrivent au lot L7. */
export function Accueil2027({
  personne,
  entreprise,
  role,
  sortie,
}: {
  personne: string;
  entreprise: string;
  role: string;
  sortie: (bouton: ReactNode) => ReactNode;
}) {
  return (
    <ChassisJeton etiquette="client" scene="compte">
      <Etat
        ton="ok"
        icone="ok"
        titre={`Bonjour ${personne}`}
        phrase={
          <>
            Voici l’espace client de <strong>{entreprise}</strong>. Votre rôle : {role}.
          </>
        }
      >
        {sortie(
          <button className="btn s" type="submit">
            <Ico n="out" />
            Me déconnecter
          </button>,
        )}
        <LienEcrire principal={false} />
      </Etat>
    </ChassisJeton>
  );
}
