// E-mail à l'APPORTEUR — « Votre photo est à refaire » (lot 39, PR 6).
//
// Envoyé quand un administrateur refuse la photo d'une page « Équipe » depuis la console (bouton « Photo à
// refaire »). Le motif est tiré d'une liste fermée (`CRITERES_PHOTO`, `page-equipe-regles.ts`) et arrive DÉJÀ
// rédigé dans la charge : jamais de texte libre. Aucun nom de famille, aucun lien dans la charge : le lien
// personnel de l'espace est ajouté par l'émetteur (`envois.ts`), comme pour tous les e-mails de l'apporteur ;
// le bouton le suit de « /ma-page », où la photo se change.
// Aucun gabarit de repli : un ancien worker ne saurait pas dire « photo » avec un autre gabarit.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Phrase du critère non rempli (liste fermée), déjà rédigée par l'émetteur. */
  motif?: string;
  lienEspace?: string;
}

export const COPY_PHOTO = {
  aRefaire: {
    subject: "Votre page : une autre photo, s'il vous plaît",
    title: "Une autre photo, s'il vous plaît",
    preview: "Nous n'avons pas pu mettre cette photo sur votre page.",
    intro:
      "Nous avons relu la photo que vous avez remise pour votre page sur le site. Nous ne pouvons pas la mettre en ligne telle quelle.",
    raison: (m: string) => `Ce que la photo doit respecter : ${m}`,
    gardee: "Votre page est gardée : seule la photo est à refaire. L'ancienne n'est pas affichée.",
    bouton: "Ouvrir Ma page web",
    refaire:
      "Vous pouvez en remettre une nouvelle depuis votre espace. Nous la relirons avant toute mise en ligne.",
  },
} as const;

export const apporteurPhotoARefaireSubject = (): string => COPY_PHOTO.aRefaire.subject;

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

export function ApporteurPhotoARefaireEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_PHOTO.aRefaire;
  // Le lien d'espace posé par `envoyer()` : la photo se change à « Ma page web ».
  const espace = typeof p.lienEspace === "string" ? p.lienEspace.replace(/\/+$/, "") : "";
  const motif = typeof p.motif === "string" ? p.motif.trim().slice(0, 300) : "";
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(espace ? { cta: { label: c.bouton, href: `${espace}/ma-page` }, ctaSecret: true } : {})}
    >
      <Text style={para}>{`${salutation({ prenom: prenomDe(p) }, locale)} ${c.intro}`}</Text>
      {motif ? <Text style={para}>{c.raison(motif)}</Text> : null}
      <Text style={para}>{c.gardee}</Text>
      <Text style={para}>{c.refaire}</Text>
    </EmailLayout>
  );
}
