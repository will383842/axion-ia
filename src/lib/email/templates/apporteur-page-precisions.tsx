// E-mail au COLLABORATEUR — « Votre page : quelques précisions possibles » (pages des collaborateurs, B6a, #4).
//
// Gabarit livré au worker AVANT son émetteur (B6b) : rien ne l'envoie encore. Les motifs arrivent DÉJÀ rédigés
// dans la charge (liste fermée `MOTIFS_PRECISIONS_PAGE`). Aucun délai, aucune injonction : « Rien ne presse ».
// Aucun gabarit de repli : un ancien worker ne saurait pas dire « précisions » avec un autre gabarit, et le plus
// proche (`apporteur-lien-espace`) porte un lien à jeton (même motif que `apporteur-photo.tsx`).

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Phrases des motifs, déjà rédigées par l'émetteur (7 au plus, 300 caractères chacune). */
  motifs?: string[];
  /** Mot de Williams (texte libre, rendu échappé). */
  texteLibre?: string;
  /** Phrase du critère de photo, si la photo est aussi à refaire. */
  photoMotif?: string;
  lienEspace?: string;
}

export const COPY_PAGE_PRECISIONS = {
  subject: "Votre page : quelques précisions possibles",
  title: "Quelques précisions possibles",
  preview: "Quelques précisions pourraient compléter votre page.",
  intro:
    "Merci pour votre page. Avant de la mettre en ligne, nous vous proposons quelques précisions :",
  motLabel: "Un mot de Williams : ",
  photo: (m: string) =>
    `Votre photo : ${m}. Vous pouvez en choisir une autre depuis le même écran.`,
  rienNePresse:
    "Rien ne presse. Vous retrouvez votre page dans votre espace, rubrique « Ma page web » : vous pouvez la modifier, puis la renvoyer avec « C'est bon pour moi, envoyer à Axion-IA.com ». Si vous préférez la garder telle qu'elle est, cliquez simplement sur ce même bouton.",
  sansLien:
    "Ouvrez votre espace depuis le dernier e-mail que nous vous avons envoyé, rubrique « Ma page web ».",
  cta: "Ouvrir Ma page web",
} as const;

export const apporteurPagePrecisionsSubject = (): string => COPY_PAGE_PRECISIONS.subject;

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

function texte(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function ApporteurPagePrecisionsEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const c = COPY_PAGE_PRECISIONS;
  const motifs = (Array.isArray(p.motifs) ? p.motifs : [])
    .map((m) => texte(m, 300))
    .filter((m) => m !== "")
    .slice(0, 7);
  const mot = texte(p.texteLibre, 1000);
  const photo = texte(p.photoMotif, 300).replace(/\.$/, "");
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
      {motifs.map((m, i) => (
        <Text key={i} style={emailStyles.paragraphStyle}>{`• ${m}`}</Text>
      ))}
      {mot ? <Text style={emailStyles.paragraphStyle}>{`${c.motLabel}« ${mot} »`}</Text> : null}
      {photo ? <Text style={emailStyles.paragraphStyle}>{c.photo(photo)}</Text> : null}
      <Text style={emailStyles.paragraphStyle}>{c.rienNePresse}</Text>
      {lien ? null : <Text style={emailStyles.paragraphStyle}>{c.sansLien}</Text>}
    </EmailLayout>
  );
}
