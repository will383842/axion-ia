// E-mail au COLLABORATEUR dont le contrat vient d'être contresigné : demande d'avis (chantier « Avis »,
// lot L8). Envoi AUTOMATIQUE (aucune corbeille de validation) : c'est une invitation facultative,
// jamais une obligation, et elle n'a aucun effet sur le contrat ni sur les commissions.
//
// Deux étapes (champ `etape`) :
//   · `demande` — au moment de la contresignature ;
//   · `relance` — UNE SEULE, 60 jours plus tard, seulement si aucun avis n'a été donné (C6) :
//     « votre expérience réelle », nouveau lien, mêmes garanties.
//
// Vocabulaire public : « collaborateur » (jamais l'ancien terme commercial). Famille B, signature du
// fondateur (bloc court), comme `apporteur-contrat-signe`. Le lien porte son jeton : il passe par la
// prop `cta` (bouton robuste) sans recopie en clair (`ctaSecret`).
//
// Le nom commence par `apporteur-` : l'habillage de la famille apporteur (`famille-apporteur.ts`)
// pose la salutation, la signature et la mention « Ce lien vous est personnel » SANS rien ajouter ici.

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export type EtapeDemandeAvis = "demande" | "relance";

interface Payload {
  prenom?: string;
  /** Le lien d'avis à jeton (`lienInvitation("collaborateur", …)`). */
  lien?: string;
  etape?: EtapeDemandeAvis;
}

export const COPY_DEMANDE_AVIS_COLLABORATEUR = {
  demande: {
    subject: "Votre avis sur la collaboration ?",
    preview: "Facultatif, deux minutes, sans effet sur votre contrat.",
    title: "Votre avis nous intéresse",
    intro:
      "Votre contrat de collaboration avec Axion-IA est signé des deux côtés. Merci de votre confiance.",
    corps:
      "Si vous le souhaitez, vous pouvez dire en quelques lignes pourquoi vous nous avez rejoints et comment la collaboration se présente. Cela prend deux minutes.",
  },
  relance: {
    subject: "Votre expérience de collaboration ?",
    preview: "Une seule relance, facultative, sans effet sur votre contrat.",
    title: "Votre expérience réelle",
    intro:
      "Il y a deux mois, nous vous avons proposé de donner votre avis sur la collaboration. Vous n'avez peut-être pas eu le temps.",
    corps:
      "Si vous le souhaitez, racontez votre expérience réelle, telle que vous l'avez vécue depuis. Ce message est le seul rappel que nous vous enverrons.",
  },
  garanties:
    "Votre avis est libre : aucune contrepartie, aucun effet sur votre contrat ni sur vos commissions. Il est relu avant toute publication et ne paraît jamais parmi les avis de nos clients. Vous pouvez ignorer ce message sans aucune conséquence.",
  cta: "Donner mon avis",
  // Pas de « Bonjour » : l'habillage de la famille apporteur isolerait la salutation sur sa ligne
  // (règle des résumés de boîte de réception). Le prénom ouvre la première phrase.
  tete: (n: string, phrase: string) =>
    n ? n.concat(", ", phrase.charAt(0).toLowerCase(), phrase.slice(1)) : phrase,
} as const;

export const apporteurDemandeAvisSubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string =>
  payload["etape"] === "relance"
    ? COPY_DEMANDE_AVIS_COLLABORATEUR.relance.subject
    : COPY_DEMANDE_AVIS_COLLABORATEUR.demande.subject;

export function ApporteurDemandeAvisEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const t = COPY_DEMANDE_AVIS_COLLABORATEUR;
  const etape = p.etape === "relance" ? t.relance : t.demande;
  const prenom = typeof p.prenom === "string" ? p.prenom.trim() : "";
  const lien = typeof p.lien === "string" && p.lien ? p.lien : null;
  return (
    <EmailLayout
      famille="B"
      preview={etape.preview}
      title={etape.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(lien ? { cta: { label: t.cta, href: lien }, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{t.tete(prenom, etape.intro)}</Text>
      <Text style={emailStyles.paragraphStyle}>{etape.corps}</Text>
      <Text
        style={{
          ...emailStyles.paragraphStyle,
          fontSize: "13px",
          color: emailStyles.COLORS.textMuted,
        }}
      >
        {t.garanties}
      </Text>
    </EmailLayout>
  );
}
