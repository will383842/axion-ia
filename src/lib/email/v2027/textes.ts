/**
 * Textes fixes du châssis 2027 (lot E0) : COPIE MOT POUR MOT de ceux du châssis actuel
 * (`templates/_layout.tsx`, table `TXT`). Aucun texte n'est réécrit par la refonte visuelle.
 *
 * Pourquoi une copie : `TXT` n'est pas exporté, et `_layout.tsx` ne reçoit qu'un crochet de quelques
 * lignes dans ce lot. `chassis-2027.spec.tsx` rend l'ancien châssis et refuse qu'une phrase d'ici
 * diverge d'une phrase de là-bas : le jour où l'une change sans l'autre, le test le dit.
 *
 * Le pied légal (raison sociale, adresse, SIREN, NDA, mention de non-agrément) est lu dans
 * `legal-footer.ts`, comme l'ancien châssis : jamais recopié.
 *
 * Retirés par rapport à l'ancien châssis (décisions du plan § 5.1, pas des réécritures) : la ligne
 * d'accroche sous le logo (absente de la maquette 00) et les liens Facebook et X du pied (LinkedIn seul).
 */
import { EMAIL_LEGAL, EMAIL_SIGNATURE } from "../legal-footer";

export const TEXTES = {
  fr: {
    reviewsWord: "avis clients",
    ctaFallback: "Le bouton ne fonctionne pas ? Copiez cette adresse :",
    soupape:
      "Une question ? Répondez simplement à cet e-mail : il arrive directement chez nous, et c'est un humain qui lit.",
    reviewTitle: "Votre retour d'expérience",
    reviewText:
      "Deux minutes pour décrire ce que l'intervention a changé chez vous. C'est ce que lisent les dirigeants qui évaluent la même démarche.",
    reviewCta: "Déposer un avis",
    referralTitle: "À transmettre en interne",
    referralText:
      "Si ce document éclaire une décision qui ne vous appartient pas seul, transférez cet e-mail : il se lit aussi bien sans contexte. En B2B, la décision est collective.",
    referralCta: "Partager sur LinkedIn",
    signatureRole: EMAIL_SIGNATURE.roleFr,
    signatureEquipe: "L'équipe Axion-IA.com",
    signaturePositionnement:
      "Vous entendez parler d’IA partout et ne savez plus par où commencer ? On fait le tri, et on s’en occupe pour vous, de bout en bout.",
    signatureServices:
      "Audit IA · Implémentation de systèmes automatisés · Formation · Coaching 1-to-1",
    signatureRdv: "Prendre rendez-vous",
    signatureLinkedin: "LinkedIn",
    legalForm: EMAIL_LEGAL.legalFormFr,
    siren: "SIREN",
    vat: "TVA",
    nda: "NDA",
    contact: "Contact :",
    followBrand: "Axion-IA.com",
    rights: "Tous droits réservés.",
    unsubscribe: "Se désabonner",
    opposition: "Ne plus recevoir de sollicitations commerciales d'Axion-IA.com",
    autoNotice: "Cet e-mail vous a été envoyé automatiquement suite à une action sur votre compte.",
    autoNoticeAsk: "Vous n'êtes pas à l'origine de cette demande ? Écrivez-nous :",
    autoNoticeNeutre: "Cet e-mail vous a été envoyé automatiquement.",
    autoNoticeAskNeutre: "Une question ? Écrivez-nous :",
    ouvrirMonEspace: "Ouvrir mon espace d'apporteur",
    lienPerdu: "Lien perdu ? Retrouvez votre espace :",
  },
  en: {
    reviewsWord: "client reviews",
    ctaFallback: "Button not working? Copy this address:",
    soupape: "A question? Just reply to this email: it reaches us directly, and a human reads it.",
    reviewTitle: "Your feedback",
    reviewText:
      "Two minutes to describe what the engagement changed for you. It is what other leaders read when weighing the same decision.",
    reviewCta: "Leave a review",
    referralTitle: "Worth passing on internally",
    referralText:
      "If this document informs a decision that is not yours alone, forward this email: it reads just as well without context. In B2B, the decision is collective.",
    referralCta: "Share on LinkedIn",
    signatureRole: EMAIL_SIGNATURE.roleEn,
    signatureEquipe: "The Axion-IA.com team",
    signaturePositionnement:
      "Hearing about AI everywhere and no longer sure where to start? We cut through the noise, and handle it for you, end to end.",
    signatureServices: "AI audit · Automated systems implementation · Training · 1-to-1 coaching",
    signatureRdv: "Book a call",
    signatureLinkedin: "LinkedIn",
    legalForm: EMAIL_LEGAL.legalFormEn,
    siren: "Reg. no.",
    vat: "VAT",
    nda: "Training provider reg. no.",
    contact: "Contact:",
    followBrand: "Axion-IA.com",
    rights: "All rights reserved.",
    unsubscribe: "Unsubscribe",
    opposition: "Stop receiving commercial messages from Axion-IA.com",
    autoNotice: "This email was sent automatically following an action on your account.",
    autoNoticeAsk: "Didn't request this? Write to us:",
    autoNoticeNeutre: "This email was sent automatically.",
    autoNoticeAskNeutre: "Any question? Write to us:",
    // L'ancien châssis écrit ces deux phrases en français quelle que soit la langue : copie fidèle.
    ouvrirMonEspace: "Ouvrir mon espace d'apporteur",
    lienPerdu: "Lien perdu ? Retrouvez votre espace :",
  },
} as const;

/** Même forme dans les deux langues (les littéraux diffèrent, les clés non). */
export type TextesChassis = { readonly [K in keyof (typeof TEXTES)["fr"]]: string };
