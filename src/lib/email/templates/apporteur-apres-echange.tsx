// E-mail — « APRÈS NOTRE ÉCHANGE » (chantier e-mail après l'échange, 2026-12-08).
//
// Envoyé À LA MAIN par Williams depuis la fiche d'un candidat apporteur, après la visio, quel
// que soit le statut de la fiche : il remet de quoi y voir clair (pièces jointes) et un bouton
// « Je souhaite devenir apporteur d'affaires – recevoir mon contrat ». Le clic n'envoie AUCUN
// contrat : il prévient Williams, qui l'envoie depuis la console (« Contrat à envoyer »).
//
// Un seul gabarit, trois variantes :
//   · premier envoi (`rappel` absent)  — avec les pièces réellement jointes ;
//   · rappel 1 (`rappel: 1`, J+3)      — sans pièce jointe ;
//   · rappel 2 (`rappel: 2`, J+5)      — sans pièce jointe, le dernier message.
//
// Même châssis que l'issue de l'échange : famille B (lien d'opposition dans le pied de page),
// vouvoiement, sans rangée sociale, signature du fondateur. Le bouton porte un lien SIGNÉ
// (`features/commercial-application/jeton-demande-contrat.ts`) : l'URL est un secret
// (`ctaSecret`). Sans URL valide : PAS de bouton.
//
// ── Vocabulaire (anti-requalification) ────────────────────────────────────
// « échange », « rejoindre le réseau », « apporteur d'affaires », « commission ». JAMAIS
// « entretien », « poste », « embauche », « recrutement », « objectifs », « horaires »,
// « salaire », « mission ». Aucun montant ici : ils vivent dans les pièces jointes.

import { Text } from "@react-email/components";
import type { ReactElement } from "react";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Nom tel que saisi dans la fiche : seul le premier mot est dit. */
  contactName?: string;
  /** Lien signé du bouton (`lienDemandeContrat`). Absent ou invalide : pas de bouton. */
  demandeUrl?: string;
  /** `1` (J+3) ou `2` (J+5). Absent : le premier envoi. */
  rappel?: number;
  /** Quelques mots de Williams, en haut du message. Facultatif. */
  motPersonnel?: string;
  /** Rappel 1 : vrai si aucune pièce jointe au premier envoi n'est connue. Facultatif. */
  premierSansPieces?: boolean;
  /** Pièces RÉELLEMENT jointes (identifiants). La phrase ne promet que celles-là. */
  piecesJointes?: string[];
}

/** Libellés des lignes de pièces jointes, dans l'ordre d'affichage. */
export const LIGNES_PIECES_APRES_ECHANGE: ReadonlyArray<{ id: string; libelle: string }> = [
  {
    id: "rejoindre-le-reseau",
    libelle: "Devenir apporteur d'affaires Axion-IA.com et comment ça se passe",
  },
  { id: "fiche-commissions", libelle: "La fiche des commissions" },
  { id: "fiche-loi-ia", libelle: "La fiche Loi IA" },
  { id: "affiche-challenge", libelle: "Les challenges du mois en cours" },
];

export const COPY_APRES_ECHANGE = {
  fr: {
    premier: {
      subject: "Merci pour notre échange : tout pour la suite, à votre rythme",
      title: "Merci pour notre échange",
      preview: "Quelques documents utiles, en pièces jointes.",
      previewSansPieces: "Le principe en une phrase, et un clic pour recevoir votre contrat.",
      // Collés à la salutation (« Bonjour Camille, merci… ») : jamais de salutation seule sur sa ligne.
      merci:
        "merci pour notre échange. J'ai pris plaisir à faire votre connaissance et à vous présenter Axion-IA.com.",
      intro: "Comme promis, voici de quoi y voir clair, à tête reposée :",
      principe:
        "Le principe tient en une phrase : vous ne vendez rien, vous recommandez. Nous faisons tout le reste.",
      clic: "Si l'aventure vous tente, un clic suffit : vous recevrez votre contrat, à lire et à signer en ligne.",
      engagement:
        "Ce clic ne vous engage à rien : vous signerez seulement si le contrat vous convient.",
    },
    rappel1: {
      subject: "Rappel : votre contrat d'apporteur d'affaires, quand vous le souhaitez",
      title: "Votre contrat, quand vous le souhaitez",
      preview: "Un clic suffit pour recevoir votre contrat, à signer en ligne.",
      corps:
        "je reviens vers vous après notre échange. Avez-vous pu parcourir les documents joints à mon premier e-mail ? Si vous souhaitez rejoindre le réseau Axion-IA.com, cliquez ci-dessous : votre contrat vous sera envoyé, à signer en ligne.",
      // Le premier e-mail est parti sans pièce jointe (`premierSansPieces`).
      corpsSansPieces:
        "je reviens vers vous après notre échange. Si vous souhaitez rejoindre le réseau Axion-IA.com, cliquez ci-dessous : votre contrat vous sera envoyé, à signer en ligne.",
      question:
        "Une question avant de vous décider ? Répondez à cet e-mail, je vous réponds personnellement.",
    },
    rappel2: {
      subject: "Dernier rappel : votre contrat d'apporteur d'affaires Axion-IA.com",
      title: "Dernier rappel",
      preview: "Notre dernier message à ce sujet : le bouton reste valable.",
      corps:
        "c'est mon dernier message à ce sujet : je ne veux pas encombrer votre boîte. Si vous souhaitez rejoindre le réseau, le bouton ci-dessous fonctionne toujours. Vous recevrez votre contrat, à lire et à signer en ligne.",
      sinon: "Si ce n'est pas le bon moment, aucun souci : notre porte reste ouverte.",
    },
    cta: "Je souhaite devenir apporteur d'affaires – recevoir mon contrat",
  },
} as const;

type Variante = "premier" | "rappel1" | "rappel2";

function varianteDe(p: Payload): Variante {
  return p.rappel === 2 ? "rappel2" : p.rappel === 1 ? "rappel1" : "premier";
}

function texteOuNull(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return s === "" ? null : s;
}

function prenomDe(p: Payload): string {
  return (typeof p.contactName === "string" ? p.contactName : "").trim().split(/\s+/)[0] ?? "";
}

/** Une URL https absolue, sinon `null` : un bouton sans lien valable ne s'affiche pas. */
function urlValide(v: unknown): string | null {
  const s = texteOuNull(v);
  if (!s) return null;
  try {
    return new URL(s).protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

/** Les lignes de pièces réellement jointes, dans l'ordre de `LIGNES_PIECES_APRES_ECHANGE`. */
function lignesJointes(p: Payload): string[] {
  const ids = Array.isArray(p.piecesJointes) ? p.piecesJointes : [];
  return LIGNES_PIECES_APRES_ECHANGE.filter((l) => ids.includes(l.id)).map((l) => l.libelle);
}

const puce: React.CSSProperties = { ...emailStyles.paragraphStyle, margin: "0 0 6px" };

/**
 * Ouverture : « Bonjour Camille, » est TOUJOURS collée au premier texte, puis l'habillage commun de
 * la famille apporteur la sépare seul (`extraireSalutation`, `_layout.tsx`). Avec un mot personnel
 * de Williams : « Bonjour Camille, <son mot> », puis la phrase d'ouverture.
 *
 * ⚠️ Fonction ordinaire, PAS un composant : l'habillage lit le premier texte du corps et ne descend
 * pas dans un composant (ses `props.children` sont vides).
 */
function ouverture(p: Payload, suite: string): ReactElement {
  const salut = salutation({ prenom: prenomDe(p) }, "fr");
  const mot = texteOuNull(p.motPersonnel);
  if (!mot) return <Text style={emailStyles.paragraphStyle}>{`${salut} ${suite}`}</Text>;
  return (
    <>
      <Text
        style={{ ...emailStyles.paragraphStyle, whiteSpace: "pre-line" }}
      >{`${salut} ${mot}`}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {suite.charAt(0).toUpperCase() + suite.slice(1)}
      </Text>
    </>
  );
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

export const apporteurApresEchangeSubject = (locale: Locale, payload?: Record<string, unknown>) => {
  void locale;
  const v = varianteDe((payload ?? {}) as Payload);
  return COPY_APRES_ECHANGE.fr[v].subject;
};

export function ApporteurApresEchangeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const t = COPY_APRES_ECHANGE.fr;
  const v = varianteDe(p);
  const demandeUrl = urlValide(p.demandeUrl);
  const jointes = v === "premier" ? lignesJointes(p) : [];
  const preview =
    v === "premier"
      ? jointes.length > 0
        ? t.premier.preview
        : t.premier.previewSansPieces
      : t[v].preview;
  const title = t[v].title;
  return (
    <EmailLayout
      famille="B"
      preview={preview}
      title={title}
      locale={locale}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(demandeUrl ? { cta: { label: t.cta, href: demandeUrl }, ctaSecret: true } : {})}
    >
      {ouverture(
        p,
        v === "premier"
          ? t.premier.merci
          : v === "rappel1" && p.premierSansPieces === true
            ? t.rappel1.corpsSansPieces
            : t[v].corps,
      )}
      {v === "premier" ? (
        <>
          {jointes.length > 0 ? (
            <>
              <Text style={emailStyles.paragraphStyle}>{t.premier.intro}</Text>
              {jointes.map((l) => (
                <Text key={l} style={puce}>
                  • {l}
                </Text>
              ))}
            </>
          ) : null}
          <Text style={emailStyles.paragraphStyle}>{t.premier.principe}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.premier.clic}</Text>
          {demandeUrl ? (
            <Text style={emailStyles.paragraphStyle}>{t.premier.engagement}</Text>
          ) : null}
        </>
      ) : v === "rappel1" ? (
        <>
          <Text style={emailStyles.paragraphStyle}>{t.rappel1.question}</Text>
        </>
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>{t.rappel2.sinon}</Text>
        </>
      )}
    </EmailLayout>
  );
}
