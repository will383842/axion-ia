// E-mails de l'ÉQUIPE (pages des collaborateurs), fiche A5a : « questionnaire par lien » et
// « page en ligne ». Textes repris mot pour mot de l'envoi direct (`inviter.ts`, `retrait.ts`),
// avec « Axion-IA.com ». Gabarits livrés au worker AVANT leurs émetteurs (A5b) : aucun gabarit de
// repli, aucun ancien gabarit ne dit vrai.
//
// Les liens de ces deux e-mails sont des SECRETS (jeton personnel) : `ctaSecret`, jamais de repli
// en clair dans le corps.

import { Link, Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export const COPY_EQUIPE = {
  invitation: {
    subject: "Votre page web sur Axion-IA.com : quelques questions",
    title: "Quelques questions pour votre page web",
    preview: "Une dizaine de minutes, avec votre accord, pour préparer votre page.",
    intro:
      "Nous préparons la page qui vous présentera sur le site d'Axion-IA.com, avec votre accord. Pour cela, nous avons besoin de quelques réponses simples, qui prennent une dizaine de minutes.",
    bouton: "Répondre au questionnaire",
    exemple: "Pour voir à quoi ressemble une page avant de vous lancer : ",
    exempleLien: "Voir un exemple de page",
    validite: (date: string) =>
      `Ce lien est personnel, valable jusqu'au ${date}, et ne sert qu'une fois. Vous pourrez relire votre page avant sa mise en ligne, et la retirer quand vous voulez.`,
    // Date illisible ou absente : jamais de phrase trouée.
    validiteSansDate:
      "Ce lien est personnel et ne sert qu'une fois. Vous pourrez relire votre page avant sa mise en ligne, et la retirer quand vous voulez.",
    // Fiche à l'accord v3 : aucune relecture promise ; Axion-IA.com vérifie, puis écrit à la mise en ligne.
    validiteV3: (date: string) =>
      `Ce lien est personnel, valable jusqu'au ${date}, et ne sert qu'une fois. Nos agents IA rédigent votre page, nous la vérifions avant sa mise en ligne, et vous pourrez demander une modification ou la retirer quand vous voulez.`,
    validiteSansDateV3:
      "Ce lien est personnel et ne sert qu'une fois. Nos agents IA rédigent votre page, nous la vérifions avant sa mise en ligne, et vous pourrez demander une modification ou la retirer quand vous voulez.",
    merci: "Merci d'avance, et à très vite.",
    signature: "L'équipe Axion-IA.com",
  },
  enLigne: {
    subject: "Votre page web sur Axion-IA.com est en ligne",
    title: "Votre page web est en ligne",
    preview: "Vous pouvez la retirer, en tout ou en partie, quand vous voulez.",
    avecLien:
      "Votre page est maintenant en ligne sur le site d'Axion-IA.com. Vous pouvez la retirer, ou ne retirer que votre photo ou votre lien LinkedIn, quand vous voulez, en un clic. Ce lien est personnel : ne le partagez pas.",
    sansLien: "Votre page est maintenant en ligne sur le site d'Axion-IA.com.",
    sansLienRetrait:
      "Pour la retirer, ou pour toute question, répondez à cet e-mail ou écrivez-nous depuis le site.",
    bouton: "Retirer ma page web ou une partie",
    signature: "L'équipe Axion-IA.com",
  },
} as const;

export const equipeQuestionnaireInvitationSubject = (): string => COPY_EQUIPE.invitation.subject;
export const equipePageEnLigneSubject = (): string => COPY_EQUIPE.enLigne.subject;

interface Payload {
  prenom?: string;
  lien?: string;
  lienExemple?: string;
  expireLe?: string;
  inviteId?: string;
  memberId?: string;
  jetonHash?: string;
  /** Fiche à l'accord v3 : aucune relecture promise. */
  accordV3?: boolean;
}

function texte(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function formaterDate(iso: unknown): string {
  const d = new Date(typeof iso === "string" ? iso : "");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

export function EquipeQuestionnaireInvitationEmail({ locale, payload }: Props) {
  const c = COPY_EQUIPE.invitation;
  const p = payload as Payload;
  const prenom = texte(p.prenom);
  const lien = texte(p.lien);
  const lienExemple = texte(p.lienExemple);
  const date = formaterDate(p.expireLe);
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(lien ? { cta: { label: c.bouton, href: lien } } : {})}
      ctaSecret
    >
      <Text style={para}>{salutation({ prenom }, locale)}</Text>
      <Text style={para}>{c.intro}</Text>
      {lienExemple ? (
        <Text style={para}>
          {c.exemple}
          <Link href={lienExemple}>{c.exempleLien}</Link>
        </Text>
      ) : null}
      <Text style={para}>
        {p.accordV3 === true
          ? date
            ? c.validiteV3(date)
            : c.validiteSansDateV3
          : date
            ? c.validite(date)
            : c.validiteSansDate}
      </Text>
      <Text style={para}>{c.merci}</Text>
      <Text style={para}>{c.signature}</Text>
    </EmailLayout>
  );
}

export function EquipePageEnLigneEmail({ locale, payload }: Props) {
  const c = COPY_EQUIPE.enLigne;
  const p = payload as Payload;
  const prenom = texte(p.prenom);
  const lien = texte(p.lien);
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(lien ? { cta: { label: c.bouton, href: lien } } : {})}
      ctaSecret
    >
      <Text style={para}>{salutation({ prenom }, locale)}</Text>
      <Text style={para}>{lien ? c.avecLien : c.sansLien}</Text>
      {lien ? null : <Text style={para}>{c.sansLienRetrait}</Text>}
      <Text style={para}>{c.signature}</Text>
    </EmailLayout>
  );
}
