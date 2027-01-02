// E-mail à l'APPORTEUR — sa prime de challenge est validée (recette des e-mails du 29/12, défaut 1).
// Envoi derrière `APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED` (éteint par défaut) : voir `prime-validee-annonce.ts`.
//
// Deux variantes, selon qui établit la facture : la personne (`surFacture`) ou Axion-IA.com. La date et les
// règles viennent de l'émetteur, jamais d'un délai supposé ici. Aucun module serveur : atteint par le worker.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export interface PayloadPrimeValidee {
  contactName?: string;
  /** Titre du challenge. */
  titre?: string;
  /** Un niveau plus haut atteint après un premier versement. */
  complement?: boolean;
  /** Montant hors taxes, déjà mis en forme. */
  montant?: string;
  /** La prime d'un challenge du mois comprise : son mois (« mars 2031 ») et le total des deux challenges. */
  primeComprise?: { mois?: string; total?: string };
  /** La personne établit la facture. */
  surFacture?: boolean;
  /** Des pièces manquent encore : aucune date n'est alors dite. */
  piecesAttendues?: boolean;
  /** Sans facture à écrire : le versement, au plus tard ce jour (en clair). Absent : illisible, aucune date dite. */
  versementLe?: string;
  /** Avec facture : la payer au plus tard `datePromise` si elle arrive au plus tard `recevoirAvant`. */
  datePromise?: string;
  recevoirAvant?: string;
  /** La prime reste due même sans avoir accepté l'avenant. */
  sansAvenant?: boolean;
  /** Contrat 2.13 : la facture est payée le 10 du mois qui suit sa réception. Absent : 30 jours. */
  auDix?: boolean;
  /** La personne peut donner son accord dans son espace au lieu d'écrire sa facture. */
  accordPossible?: boolean;
  /** Les lignes à écrire sur la facture. Vide : la personne nous écrit avant de l'établir. */
  aEcrire?: string[];
  /** Adresse où envoyer la facture. */
  adresse?: string;
}

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export const COPY_PRIME_VALIDEE = {
  title: "Votre prime est validée",
  subject: (surFacture: boolean, piecesAttendues = false, accordPossible = false) =>
    surFacture
      ? accordPossible
        ? "Prime validée : votre accord ou votre facture"
        : "Prime validée : envoyez-nous votre facture"
      : piecesAttendues
        ? "Prime validée : il nous manque des pièces"
        : "Prime validée : vous n'avez rien à faire",
  preview: (surFacture: boolean) =>
    surFacture ? "Il reste une étape : votre facture." : "Nous établissons la facture pour vous.",
  annonce: (titre: string, montant: string) =>
    `Votre prime du challenge « ${titre} » est validée : ${montant} hors taxes.`,
  annonceComplement: (titre: string, montant: string) =>
    `Vous avez atteint un niveau plus élevé du challenge « ${titre} ». Complément de prime validé : ${montant} hors taxes, en plus de ce qui vous a déjà été accordé.`,
  totalComprise: (total: string, mois: string) =>
    `Votre total pour ces deux challenges est de ${total} hors taxes, prime ${/^[ao]/.test(mois) ? "d'" : "de "}${mois} comprise.`,
  envoyez: (adresse: string) =>
    `Il reste une étape : envoyez-nous votre facture en PDF à ${adresse}.`,
  delaiAvecDate: (recevoirAvant: string, datePromise: string) =>
    `Nous la payons dans les 30 jours qui suivent sa réception, et au plus tard le ${datePromise} si nous la recevons au plus tard le ${recevoirAvant}.`,
  delai: "Nous la payons dans les 30 jours qui suivent sa réception.",
  delaiAuDixAvecDate: (recevoirAvant: string, datePromise: string) =>
    `Nous la payons au plus tard le 10 du mois qui suit sa réception, et au plus tard le ${datePromise} si nous la recevons au plus tard le ${recevoirAvant}.`,
  delaiAuDix: "Nous la payons au plus tard le 10 du mois qui suit sa réception.",
  accord:
    "Vous préférez ne pas écrire de facture ? Donnez votre accord dans votre espace, page « Mes commissions » : nous l'établissons pour vous.",
  delaiPieces:
    "Des pièces nous manquent encore : envoyez votre facture dès maintenant, le virement se fera quand nous les aurons reçues et vérifiées.",
  aEcrireTitre: "À écrire sur votre facture :",
  tvaInconnue:
    "La mention de TVA dépend de votre régime : répondez à cet e-mail avant d'établir votre facture, nous vous dirons quoi écrire.",
  sansAvenant: "Cette prime reste due même si vous n'avez pas accepté l'avenant à votre contrat.",
  rien: "Vous n'avez rien à faire : nous établissons la facture pour vous et vous la recevrez par e-mail.",
  versement: (le: string) => `Elle vous est versée au plus tard le ${le}.`,
  versementSansDate: "Le virement se fait au plus tard à la date écrite sur cette facture.",
  versementPieces:
    "Des pièces nous manquent encore : quand nous les aurons reçues et vérifiées, nous établirons la facture pour vous, puis nous ferons le virement.",
  manque:
    "S'il manque une information pour vous payer, le versement l'attend, et nous vous le disons.",
} as const;

export const apporteurPrimeValideeSubject = (
  _locale: Locale,
  payload: Record<string, unknown> = {},
): string => {
  const p = payload as PayloadPrimeValidee;
  return COPY_PRIME_VALIDEE.subject(
    p.surFacture === true,
    p.piecesAttendues === true,
    p.accordPossible === true,
  );
};

const para = emailStyles.paragraphStyle;

export function ApporteurPrimeValideeEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as PayloadPrimeValidee;
  const c = COPY_PRIME_VALIDEE;
  const surFacture = p.surFacture === true;
  const prenom = texte(p.contactName).split(/\s+/)[0] ?? "";
  const titre = texte(p.titre);
  const montant = texte(p.montant);
  const datePromise = texte(p.datePromise);
  const recevoirAvant = texte(p.recevoirAvant);
  const versementLe = texte(p.versementLe);
  const aEcrire = Array.isArray(p.aEcrire) ? p.aEcrire.map(texte).filter(Boolean) : [];
  const annonce = p.complement === true ? c.annonceComplement : c.annonce;
  const totalDesDeux = texte(p.primeComprise?.total);
  const moisCompris = texte(p.primeComprise?.mois);
  return (
    <EmailLayout
      famille="B"
      preview={c.preview(surFacture)}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{`${salutation({ prenom }, locale)} ${annonce(titre, montant)}`}</Text>
      {totalDesDeux && moisCompris ? (
        <Text style={para}>{c.totalComprise(totalDesDeux, moisCompris)}</Text>
      ) : null}
      {surFacture ? (
        <>
          <Text style={para}>{c.envoyez(texte(p.adresse))}</Text>
          <Text style={para}>
            {p.piecesAttendues === true
              ? c.delaiPieces
              : datePromise && recevoirAvant
                ? (p.auDix === true ? c.delaiAuDixAvecDate : c.delaiAvecDate)(
                    recevoirAvant,
                    datePromise,
                  )
                : p.auDix === true
                  ? c.delaiAuDix
                  : c.delai}
          </Text>
          {p.accordPossible === true ? <Text style={para}>{c.accord}</Text> : null}
          {aEcrire.length > 0 ? (
            <>
              <Text style={para}>{c.aEcrireTitre}</Text>
              {aEcrire.map((l, i) => (
                <Text key={i} style={{ ...para, margin: "0 0 6px", overflowWrap: "anywhere" }}>
                  • {l}
                </Text>
              ))}
            </>
          ) : (
            <Text style={para}>{c.tvaInconnue}</Text>
          )}
          {p.sansAvenant === true ? <Text style={para}>{c.sansAvenant}</Text> : null}
        </>
      ) : (
        <>
          {p.piecesAttendues === true ? null : <Text style={para}>{c.rien}</Text>}
          <Text style={para}>
            {p.piecesAttendues === true
              ? c.versementPieces
              : versementLe
                ? c.versement(versementLe)
                : c.versementSansDate}
          </Text>
          <Text style={para}>{c.manque}</Text>
        </>
      )}
    </EmailLayout>
  );
}
