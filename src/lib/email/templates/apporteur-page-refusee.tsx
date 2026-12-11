// E-mail au COLLABORATEUR — « Votre page : elle n'a pas été retenue en l'état » (refus d'une page d'apporteur
// depuis la console, « À valider » → « Refuser cette fiche »).
//
// Le mot de l'administrateur arrive dans la charge (`note`, texte libre rendu échappé). Aucune injonction, aucun
// délai : la personne peut modifier sa page et la renvoyer. Le lien vers « Ma page web » est `lienEspace`, ajouté par
// `avecLienEspace` ; sans lui, la phrase `sansLien` renvoie au dernier e-mail reçu.
// Repli (`gabaritRepli`) : `apporteur-page-precisions`, qui rend le mot dans `texteLibre` — vrai pour un worker
// qui ne connaîtrait pas encore ce gabarit.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Mot de l'administrateur (texte libre, rendu échappé). */
  note?: string;
  lienEspace?: string;
}

export const COPY_PAGE_REFUSEE = {
  subject: "Votre page : elle n'a pas été retenue en l'état",
  title: "Votre page n'a pas été retenue en l'état",
  preview: "Vous pouvez la modifier et la renvoyer.",
  intro: "Merci pour votre page. Elle n'a pas été retenue en l'état.",
  motLabel: "Le mot d'Axion-IA.com : ",
  suite:
    "Rien ne presse. Vous pouvez la modifier depuis votre espace, rubrique « Ma page web », puis la renvoyer.",
  sansLien:
    "Ouvrez votre espace depuis le dernier e-mail que nous vous avons envoyé, rubrique « Ma page web ».",
  cta: "Modifier ma page web",
} as const;

export const apporteurPageRefuseeSubject = (): string => COPY_PAGE_REFUSEE.subject;

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

function texte(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function ApporteurPageRefuseeEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const c = COPY_PAGE_REFUSEE;
  const mot = texte(p.note, 2000);
  const base = typeof p.lienEspace === "string" ? p.lienEspace.trim().replace(/\/+$/, "") : "";
  const lien = base ? `${base}/ma-page` : null;
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(lien ? { cta: { label: c.cta, href: lien }, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text
        style={emailStyles.paragraphStyle}
      >{`${salutation({ prenom: prenomDe(p) }, locale)} ${c.intro}`}</Text>
      {mot ? <Text style={emailStyles.paragraphStyle}>{`${c.motLabel}« ${mot} »`}</Text> : null}
      <Text style={emailStyles.paragraphStyle}>{c.suite}</Text>
      {lien ? null : <Text style={emailStyles.paragraphStyle}>{c.sansLien}</Text>}
    </EmailLayout>
  );
}
