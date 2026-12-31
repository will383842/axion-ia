/**
 * Écrans à jeton du portail v2027 (accès, présence, enquête, émargement) : présentation seulement.
 * Chaque composant reçoit les MÊMES données que la page d'origine ; aucune requête, aucun jeton, aucune action ici.
 * Serveur seulement, aucun JavaScript client (les formulaires existants sont passés en `children`).
 */
import type { ReactNode } from "react";
import Link from "next/link";

import { SceneUsage, type NomSceneUsage } from "@/components/pages-2027/usage/ScenesUsage";
import { numerosInsecables } from "@/components/portail/numeros-insecables";

import { ChassisJeton, EnTete, Etat, Ico, LienEcrire } from "./pieces";

/* ───────────── Accès ───────────── */

export function AccesInvalide2027() {
  return (
    <ChassisJeton etiquette="stagiaire" scene="expire">
      <Etat
        ton="att"
        icone="clock"
        titre="Ce lien ne fonctionne plus"
        phrase="Ce lien n’est plus valide : il expire au bout de 90 jours. Demandez-en un nouveau, ou contactez Axion-IA.com."
      >
        <Link className="btn" href="/fr/portail/demander-acces" prefetch={false}>
          <Ico n="mail" />
          Recevoir un nouveau lien
        </Link>
        <LienEcrire principal={false} />
      </Etat>
    </ChassisJeton>
  );
}

/** « Accéder à mon espace » : le formulaire existant (`DemanderAccesForm`) est posé dans la carte. */
export function DemanderAcces2027({ children }: { children: ReactNode }) {
  return (
    <ChassisJeton etiquette="stagiaire" scene="acces">
      <EnTete
        titre={{ avant: "Accéder à ", accent: "mon espace" }}
        phrase="Saisissez l’adresse e-mail utilisée pour votre formation. Vous recevez un lien personnel."
      />
      <div className="centre">
        <div className="card reprise">{children}</div>
        <p className="micro">Vos attestations et vos questionnaires vous y attendent.</p>
      </div>
    </ChassisJeton>
  );
}

/* ───────────── Émargement ───────────── */

export type MotifLienEmargement = "expire" | "revoque" | "invalide" | "sans-inscription";

export function LienEmargement2027({
  motif,
  detail,
}: {
  motif: MotifLienEmargement;
  detail: string;
}) {
  const expire = motif === "expire";
  const titres: Record<MotifLienEmargement, string> = {
    expire: "Ce lien a expiré",
    revoque: "Ce lien a été désactivé",
    invalide: "Ce lien ne permet pas d’accéder à la feuille",
    "sans-inscription": "Ce lien ne permet pas d’accéder à la feuille",
  };
  return (
    <ChassisJeton scene="emargement">
      <Etat
        ton={expire || motif === "revoque" ? "att" : "err"}
        icone={expire || motif === "revoque" ? "clock" : "link"}
        titre={titres[motif]}
        phrase={detail}
        role={expire || motif === "revoque" ? "status" : "alert"}
      >
        <LienEcrire />
      </Etat>
    </ChassisJeton>
  );
}

/** Carte des formulaires longs (émargement, signature) : la scène de la page en vignette, le formulaire dessous. */
function Feuille({ scene, children }: { scene: NomSceneUsage; children: ReactNode }) {
  return (
    <div className="card reprise feuille">
      <SceneUsage nom={scene} classe="us-scene feuille-vis" />
      {children}
    </div>
  );
}

/** Feuille d'émargement : le formulaire existant (`EmargementForm`, signature tracée) est posé tel quel. */
export function FeuilleEmargement2027({ children }: { children: ReactNode }) {
  return (
    <ChassisJeton>
      <Feuille scene="emargement">{children}</Feuille>
    </ChassisJeton>
  );
}

/* ───────────── Présence ───────────── */

export type EtatPresence2027 =
  | { type: "refus"; titre: string; detail: string }
  | {
      type: "question";
      titreFormation: string;
      dateDebut: string;
      tropDeTentatives: boolean;
      derniereReponse: "oui" | "non" | null;
    };

export function Presence2027({
  etat,
  formulaire,
}: {
  etat: EtatPresence2027;
  /** `<form action={repondrePresenceAction}>` et ses deux boutons : posés par la page, inchangés. */
  formulaire?: (classes: { conteneur: string; principal: string; secondaire: string }) => ReactNode;
}) {
  if (etat.type === "refus") {
    return (
      <ChassisJeton scene="presence">
        <Etat ton="err" icone="link" titre={etat.titre} phrase={etat.detail} role="alert">
          <LienEcrire />
        </Etat>
      </ChassisJeton>
    );
  }
  return (
    <ChassisJeton scene="presence">
      <EnTete
        surt="Confirmer ma présence"
        titre={{ avant: "Serez-vous ", accent: "présent(e)", apres: " ?" }}
        phrase={`${etat.titreFormation} · début le ${etat.dateDebut}`}
      />
      {etat.tropDeTentatives ? (
        <div className="msg err" role="alert">
          <Ico n="alert" />
          Trop de tentatives. Patientez une minute avant de réessayer.
        </div>
      ) : null}
      {etat.derniereReponse !== null ? (
        <div className="msg ok" role="status">
          <Ico n="ok" />
          {etat.derniereReponse === "oui"
            ? "Votre réponse : vous serez présent(e). Vous pouvez la modifier ci-dessous."
            : "Votre réponse : vous ne pourrez pas venir. Vous pouvez la modifier ci-dessous."}
        </div>
      ) : null}
      {formulaire
        ? formulaire({ conteneur: "btns2", principal: "btn full", secondaire: "btn s full" })
        : null}
    </ChassisJeton>
  );
}

/* ───────────── Enquête entreprise ───────────── */

export function EnqueteNonReconnue2027() {
  return (
    <ChassisJeton scene="enquete">
      <Etat
        ton="err"
        icone="link"
        titre="Ce lien n’est plus valide"
        phrase="Si vous avez reçu plusieurs messages au sujet de cette enquête, seul le plus récent contient un lien actif : une relance remplace le lien précédent. Sinon, répondez simplement à l’e-mail reçu : nous vous renverrons un lien."
        role="alert"
      >
        <LienEcrire />
      </Etat>
    </ChassisJeton>
  );
}

export function Enquete2027({
  titreSession,
  client,
  dateFin,
  dejaRepondu,
  children,
}: {
  titreSession: string;
  client: string | null;
  dateFin: string;
  dejaRepondu: boolean;
  /** Le formulaire existant (`EnqueteEntrepriseForm`), rendu seulement si l'enquête n'a pas de réponse. */
  children: ReactNode;
}) {
  return (
    <ChassisJeton scene="enquete">
      <EnTete
        surt="Démarche qualité · Axion-IA.com"
        titre={{ avant: "Votre avis d’", accent: "entreprise cliente" }}
        phrase={`Formation ${titreSession}${client ? `, pour ${client}` : ""}, achevée le ${dateFin}.`}
      />
      {dejaRepondu ? (
        <Etat
          ton="ok"
          icone="ok"
          niveau={2}
          titre="Déjà renseignée, merci !"
          phrase="Cette enquête a déjà reçu une réponse. Si vous souhaitez la compléter, écrivez-nous."
        >
          <LienEcrire />
        </Etat>
      ) : (
        <div className="card reprise">
          {children}
          <p className="micro manque manque-note">
            Pour envoyer votre avis, choisissez d’abord une note de 1 à 5.
          </p>
        </div>
      )}
    </ChassisJeton>
  );
}

/* ───────────── Signer (devis et pièces) ───────────── */

/** Écran de fin ou de refus de la signature : titre, phrase, PDF éventuel, contact éventuel (liens construits par la page). */
export function MessageSigner2027({
  titre,
  detail,
  pdf,
  contact,
  devis = true,
}: {
  titre: string;
  detail: string;
  /** `false` pour une pièce qui n'est pas un devis : illustration sans le mot « Devis ». */
  devis?: boolean;
  /** Lien « Revoir le document » : déjà gardé par le jeton, calculé par la page. */
  pdf?: ReactNode;
  contact?: ReactNode;
}) {
  return (
    <ChassisJeton scene={devis ? "devis" : "document"}>
      <Etat ton="att" icone="info" titre={titre} phrase={numerosInsecables(detail)}>
        {pdf}
        {contact}
        {contact ? null : <LienEcrire principal={false} />}
      </Etat>
    </ChassisJeton>
  );
}

/** Formulaire de signature existant (`PieceSignatureForm`) posé tel quel dans le châssis. */
export function PieceASigner2027({
  children,
  devis = true,
}: {
  children: ReactNode;
  devis?: boolean;
}) {
  return (
    <ChassisJeton>
      <Feuille scene={devis ? "devis" : "document"}>{children}</Feuille>
    </ChassisJeton>
  );
}
