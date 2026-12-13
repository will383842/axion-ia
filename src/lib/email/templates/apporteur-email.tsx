// E-mails à l'APPORTEUR : changement de son adresse e-mail (plan 2026-12-12, lot 1).
//
// ⛔ Livré SANS ÉMETTEUR : aucun code n'enfile ces cinq gabarits avant le lot 2 (même méthode que
// `apporteur-compte.tsx` pour le compte bancaire : le worker les connaît AVANT l'application qui les émet).
//
// Règles (même famille que les e-mails de sécurité du compte, `apporteur-compte.tsx`) :
//  - jamais l'adresse en clair de « l'autre » boîte : la charge porte une version MASQUÉE (`n***@exemple.fr`),
//    reprise telle quelle ; le gabarit la masque une seconde fois par sécurité (`masquerAdresse`) ;
//  - aucun lien personnel de l'espace : les liens pointent vers `/apporteur/dossier/email/<idDemande>/<signature>`
//    (liste blanche ci-dessous) et le lien personnel est coupé dès le rendu (`GABARITS_SANS_LIEN_ESPACE`, index.tsx) ;
//  - un gabarit qui porte un lien lève une erreur si le lien manque ou n'est pas de la bonne forme : l'e-mail ne
//    part pas (le worker échoue franchement) plutôt que de partir sans bouton ;
//  - aucun gabarit de repli, voulu : un repli neutre dirait faux.

import { Text } from "@react-email/components";

import { SITE_URL } from "@/lib/site-url";
import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import { masquerAdresse } from "./apporteur-coordonnees";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** `apporteur-email-demande-bloquee` : « nouvelle-adresse » = message neutre vers la nouvelle adresse (retour en arrière). */
  cas?: string;
  /** `apporteur-email-change` seulement : « ancienne » (adresse quittée) ou « nouvelle » (adresse désormais enregistrée). */
  pourAdresse?: string;
  /** La NOUVELLE adresse, déjà masquée (`n***@exemple.fr`). */
  nouveauMasque?: string;
  /** L'ANCIENNE adresse, déjà masquée. */
  ancienMasque?: string;
  /**
   * `apporteur-email-a-confirmer` : lien signé « Je confirme cette adresse ». Nom distinct de `lienConfirmer`
   * (changement de compte bancaire, `apporteur-compte.tsx`) : les deux chemins n'ont pas la même liste blanche
   * et les charges d'essai partagées des tests portent déjà un `lienConfirmer` de la forme du compte.
   */
  lienConfirmerEmail?: string;
  /** `apporteur-email-alerte-ancienne` et `apporteur-email-change` (version ancienne) : lien signé « Ce n'est pas moi ». */
  lienOpposerEmail?: string;
}

/** Chemin exact d'un lien de demande : `/apporteur/dossier/email/<idDemande>/<signature>`. */
const CHEMIN_DEMANDE = /^\/apporteur\/dossier\/email\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/;

export const COPY_EMAIL = {
  aConfirmer: {
    subject: "Confirmez votre nouvelle adresse e-mail",
    title: "Confirmez votre nouvelle adresse e-mail",
    preview: "Confirmez cette adresse pour recevoir vos messages ici.",
    demande:
      "Vous avez demandé à recevoir les messages d'Axion-IA.com sur cette adresse. Cliquez pour la confirmer.",
    duree: "Le lien marche une seule fois, pendant 24 heures.",
    confirmer: "Je confirme cette adresse",
    pasVous: "Vous n'avez rien demandé ? Ignorez ce message : rien ne changera.",
  },
  alerteAncienne: {
    subject: "Demande de changement de votre adresse e-mail",
    title: "Demande de changement de votre adresse e-mail",
    preview: "Une demande de changement d'adresse a été faite depuis votre espace.",
    demande: (nouvelle: string) =>
      `Une demande a été faite depuis votre espace pour remplacer cette adresse par ${nouvelle}. Rien ne change tant que la nouvelle adresse n'est pas confirmée.`,
    opposer: "Ce n'est pas moi : annuler",
    cestVous: "C'est bien vous ? Vous n'avez rien à faire.",
  },
  dejaUtilisee: {
    subject: "Votre adresse e-mail chez Axion-IA.com",
    title: "Votre adresse e-mail chez Axion-IA.com",
    preview: "Cette adresse est déjà reliée à un autre espace.",
    dit: "Une demande a été faite pour relier cette adresse à un espace apporteur d'Axion-IA.com.",
    prise: "Cette adresse est déjà reliée à un autre espace : elle ne peut pas l'être deux fois.",
    repondez: "Si c'est vous, répondez à ce message, nous regarderons ensemble.",
  },
  change: {
    subject: "Votre adresse e-mail a été changée",
    title: "Votre adresse e-mail a été changée",
    preview: "L'adresse de votre espace a changé.",
    ancienne: (nouvelle: string) =>
      `L'adresse de votre espace Axion-IA.com est maintenant ${nouvelle}. Nous ne vous écrirons plus ici.`,
    pasVousAncienne:
      "Ce n'est pas vous ? Cliquez dans les 7 jours : nous remettrons cette adresse et nous couperons l'accès.",
    opposer: "Ce n'est pas moi",
    nouvelle:
      "C'est fait : cette adresse est maintenant celle de votre espace Axion-IA.com. Votre lien d'accès ne change pas.",
  },
  bloquee: {
    subject: "Changement d'adresse annulé",
    title: "Changement d'adresse annulé",
    preview: "Votre adresse reste celle-ci.",
    dit: "C'est noté : votre adresse reste celle-ci.",
    lien: "Par sécurité, votre ancien lien d'accès ne marche plus. Un nouveau lien vous arrive dans un message séparé.",
    appel: "Nous allons vous appeler pour vérifier.",
    // Vers la NOUVELLE adresse, après un retour en arrière : neutre, sans prénom, sans lien.
    nouvelle: {
      preview: "Cette adresse ne sera pas utilisée.",
      dit: "Une demande de changement d'adresse e-mail pour un espace apporteur d'Axion-IA.com, qui visait cette adresse, a été annulée.",
      suite:
        "Cette adresse ne recevra plus de messages de cet espace. Si c'est vous, répondez à ce message, nous regarderons ensemble.",
    },
  },
} as const;

export const apporteurEmailAConfirmerSubject = (): string => COPY_EMAIL.aConfirmer.subject;
export const apporteurEmailAlerteAncienneSubject = (): string => COPY_EMAIL.alerteAncienne.subject;
export const apporteurEmailDejaUtiliseeSubject = (): string => COPY_EMAIL.dejaUtilisee.subject;
export const apporteurEmailChangeSubject = (): string => COPY_EMAIL.change.subject;
export const apporteurEmailDemandeBloqueeSubject = (): string => COPY_EMAIL.bloquee.subject;

/**
 * Un lien n'est rendu que s'il est en `https://`, sur l'origine du site, au chemin exact d'une demande
 * d'adresse (liste blanche : le lien personnel de l'espace est donc refusé d'office).
 */
function lienSur(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    const ok =
      u.protocol === "https:" &&
      u.host === new URL(SITE_URL).host &&
      u.username === "" &&
      u.password === "" &&
      u.search === "" &&
      u.hash === "" &&
      CHEMIN_DEMANDE.test(u.pathname);
    return ok ? u.href : null;
  } catch {
    return null;
  }
}

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

/** L'autre adresse, TOUJOURS masquée (même si une adresse entière arrive par erreur dans la charge). */
function masque(v: unknown, gabarit: string): string {
  // Pas de repli « *** » : un message qui dit « remplacer cette adresse par *** » dirait faux et ne servirait à rien.
  if (typeof v !== "string" || !v.includes("@")) {
    throw new Error(`${gabarit} : nouveauMasque (adresse masquée) requis`);
  }
  return masquerAdresse(v);
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

/** Nouvelle adresse : « Je confirme cette adresse ». */
export function ApporteurEmailAConfirmerEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_EMAIL.aConfirmer;
  const confirmer = lienSur(p.lienConfirmerEmail);
  if (!confirmer) {
    throw new Error("apporteur-email-a-confirmer : lienConfirmerEmail valide requis");
  }
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      cta={{ label: c.confirmer, href: confirmer }}
      ctaSecret
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{`${salutation({ prenom: prenomDe(p) }, locale)} ${c.demande}`}</Text>
      <Text style={para}>{c.duree}</Text>
      <Text style={para}>{c.pasVous}</Text>
    </EmailLayout>
  );
}

/** Ancienne adresse : « Ce n'est pas moi : annuler ». */
export function ApporteurEmailAlerteAncienneEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_EMAIL.alerteAncienne;
  const opposer = lienSur(p.lienOpposerEmail);
  if (!opposer) {
    throw new Error("apporteur-email-alerte-ancienne : lienOpposerEmail valide requis");
  }
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      cta={{ label: c.opposer, href: opposer }}
      ctaSecret
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text
        style={para}
      >{`${salutation({ prenom: prenomDe(p) }, locale)} ${c.demande(masque(p.nouveauMasque, "apporteur-email-alerte-ancienne"))}`}</Text>
      <Text style={para}>{c.cestVous}</Text>
    </EmailLayout>
  );
}

/** Adresse déjà reliée à un autre espace : sans prénom, sans lien. */
export function ApporteurEmailDejaUtiliseeEmail({ locale }: Props) {
  const c = COPY_EMAIL.dejaUtilisee;
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{`${salutation({}, locale)} ${c.dit} ${c.prise}`}</Text>
      <Text style={para}>{c.repondez}</Text>
    </EmailLayout>
  );
}

/** Adresse changée : une version pour l'ancienne boîte (avec « Ce n'est pas moi »), une pour la nouvelle. */
export function ApporteurEmailChangeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_EMAIL.change;
  const bonjour = salutation({ prenom: prenomDe(p) }, locale);
  if (p.pourAdresse === "ancienne") {
    const opposer = lienSur(p.lienOpposerEmail);
    if (!opposer) {
      throw new Error("apporteur-email-change (ancienne) : lienOpposerEmail valide requis");
    }
    return (
      <EmailLayout
        famille="B"
        preview={c.preview}
        title={c.title}
        locale={locale === "fr" ? "fr" : "en"}
        cta={{ label: c.opposer, href: opposer }}
        ctaSecret
        sansReseauxSociaux
        signature="fondateur-court"
      >
        <Text
          style={para}
        >{`${bonjour} ${c.ancienne(masque(p.nouveauMasque, "apporteur-email-change (ancienne)"))}`}</Text>
        <Text style={para}>{c.pasVousAncienne}</Text>
      </EmailLayout>
    );
  }
  if (p.pourAdresse === "nouvelle") {
    return (
      <EmailLayout
        famille="B"
        preview={c.preview}
        title={c.title}
        locale={locale === "fr" ? "fr" : "en"}
        sansReseauxSociaux
        signature="fondateur-court"
      >
        <Text style={para}>{`${bonjour} ${c.nouvelle}`}</Text>
      </EmailLayout>
    );
  }
  // Ni « ancienne » ni « nouvelle » : un repli dirait faux (l'adresse quittée n'a pas le même message).
  throw new Error('apporteur-email-change : pourAdresse doit valoir "ancienne" ou "nouvelle"');
}

/** « Ce n'est pas moi » : adresse remise ou conservée, ancien lien coupé. */
export function ApporteurEmailDemandeBloqueeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_EMAIL.bloquee;
  if (p.cas === "nouvelle-adresse") {
    // Vers la nouvelle adresse après un retour en arrière : jamais de prénom, jamais de lien.
    return (
      <EmailLayout
        famille="B"
        preview={c.nouvelle.preview}
        title={c.title}
        locale={locale === "fr" ? "fr" : "en"}
        sansReseauxSociaux
        signature="fondateur-court"
      >
        <Text style={para}>{c.nouvelle.dit}</Text>
        <Text style={para}>{c.nouvelle.suite}</Text>
      </EmailLayout>
    );
  }
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{`${salutation({ prenom: prenomDe(p) }, locale)} ${c.dit}`}</Text>
      <Text style={para}>{c.lien}</Text>
      <Text style={para}>{c.appel}</Text>
    </EmailLayout>
  );
}
