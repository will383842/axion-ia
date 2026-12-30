// E-mails d'accès à l'espace client entreprise (ADR 0086, lot L3) : l'invitation et le lien redemandé.
//
// - Rien ne les envoie avant le lot L4 (`espace-client-aucun-emetteur.spec.ts`).
// - Le lien ouvre l'espace : jamais recopié en clair (`ctaSecret`). Absent ou étranger au site, le
//   rendu ÉCHOUE : un e-mail d'accès sans son lien ne sert à rien. Le message d'erreur, journalisé,
//   ne contient jamais l'adresse.
// - Aucun texte libre : le prénom et le nom de l'entreprise sont bornés, et refusés s'ils portent une
//   adresse (une messagerie la rendrait cliquable).
// - La durée vient des constantes, jamais de la charge.

import { Link, Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { salutation } from "../salutation";
import { lienEspaceClientValide } from "../lien-espace-client";
import { SITE_URL } from "@/lib/site-url";
import { HEURES_VALIDITE_LIEN, JOURS_VALIDITE_INVITATION } from "./espace-client-noms";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Nom de l'entreprise dont l'espace s'ouvre (une même adresse peut en avoir plusieurs). */
  entreprise?: string;
  /** `/fr/espace-client/acces/<jeton>` : SECRET, à usage unique. */
  lienEspaceClient: string;
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const LIEN_CONFIDENTIALITE = `${SITE_URL}/fr/politique-confidentialite`;

const LONGUEUR_PRENOM_MAX = 40;
const LONGUEUR_ENTREPRISE_MAX = 80;

function sansAdresse(valeur: unknown, longueurMax: number, adresse: RegExp): string | undefined {
  if (typeof valeur !== "string") return undefined;
  const propre = valeur.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
  if (propre === "" || propre.length > longueurMax || adresse.test(propre)) return undefined;
  return propre;
}

function lire(payload: Record<string, unknown>) {
  const p = payload as unknown as Payload;
  const lien = lienEspaceClientValide(p.lienEspaceClient);
  if (lien === null) {
    throw new Error("e-mail d'accès à l'espace client : lien absent ou refusé, rien n'est rendu");
  }
  // Un prénom n'a ni barre, ni arobase, ni point suivi d'une lettre ; une raison sociale peut
  // s'écrire « Exemple.fr » : n'y sont refusées que les formes d'adresse complètes, dont un domaine
  // suivi d'une barre oblique (« exemple.test/chemin »), qu'une messagerie rendrait cliquable.
  const prenom = sansAdresse(p.prenom, LONGUEUR_PRENOM_MAX, /[/@:]|\.\p{L}/u);
  const entreprise = sansAdresse(
    p.entreprise,
    LONGUEUR_ENTREPRISE_MAX,
    /:\/\/|www\.|@|\.\p{L}[\p{L}\p{N}-]+\.?(?::\d+)?\//iu,
  );
  return {
    lien,
    bonjour: salutation({ prenom }, "fr"),
    espace: entreprise ? (
      <>
        l&apos;espace client de <strong>{entreprise}</strong>
      </>
    ) : (
      <>l&apos;espace client de votre entreprise</>
    ),
  };
}

export const espaceClientInvitationSubject = (locale: Locale): string =>
  locale === "fr" ? "Votre accès à l'espace client Axion-IA.com" : "Your Axion-IA.com client area";

export function EspaceClientInvitationEmail({ locale, payload }: Props) {
  const { lien, bonjour, espace } = lire(payload);
  return (
    <EmailLayout
      famille="A"
      preview={`Lien valable ${JOURS_VALIDITE_INVITATION} jours : suivez vos prestations et vos documents.`}
      title="Votre espace client est ouvert"
      ouverture={
        <>
          {bonjour} vous avez maintenant accès à {espace}. Vous y suivez vos prestations et
          retrouvez les documents prévus pour votre rôle.
        </>
      }
      cta={{ label: "Ouvrir mon espace", href: lien }}
      ctaSecret
      piedNeutre
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>
        Ce lien ouvre l&apos;espace sans mot de passe. Il est personnel, valable{" "}
        {JOURS_VALIDITE_INVITATION} jours et ne sert qu&apos;une fois : ne le transférez pas.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Les responsables de cet espace dans votre entreprise voient qui y a accès et la date de
        dernière connexion de chacun.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Votre adresse nous a été donnée par votre entreprise ou par vous-même. Nous gardons la date
        de vos connexions et les documents que vous ouvrez, pour protéger l&apos;espace. Vos droits
        :{" "}
        <Link
          href={LIEN_CONFIDENTIALITE}
          style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
        >
          axion-ia.com/fr/politique-confidentialite
        </Link>
        .
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Vous n&apos;attendiez pas cette invitation ? N&apos;ouvrez pas le lien et écrivez-nous à
        l&apos;adresse indiquée en bas de ce message.
      </Text>
    </EmailLayout>
  );
}

export const espaceClientLienSubject = (locale: Locale): string =>
  locale === "fr" ? "Votre lien vers l'espace client" : "Your client area link";

export function EspaceClientLienEmail({ locale, payload }: Props) {
  const { lien, bonjour, espace } = lire(payload);
  return (
    <EmailLayout
      famille="A"
      preview={`Personnel, valable ${HEURES_VALIDITE_LIEN} heures, il ne sert qu'une fois.`}
      title="Votre nouveau lien d'accès"
      ouverture={
        <>
          {bonjour} vous avez demandé un nouveau lien pour ouvrir {espace}. Le voici.
        </>
      }
      cta={{ label: "Ouvrir mon espace", href: lien }}
      ctaSecret
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>
        Ce lien est personnel, valable {HEURES_VALIDITE_LIEN} heures et ne sert qu&apos;une fois :
        ne le transférez pas.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Vous n&apos;avez rien demandé ? Ne cliquez pas et ignorez cet e-mail : le lien cessera de
        fonctionner tout seul.
      </Text>
    </EmailLayout>
  );
}
