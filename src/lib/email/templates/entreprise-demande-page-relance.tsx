// E-mail à l'ENTREPRISE — relance après une demande faite depuis la page d'un collaborateur
// (pages des collaborateurs, bloc e, E7a : livré au worker avant son émetteur E7b).
//
// Deux relances, pas plus, et la seconde le dit : `j2` (2 jours ouvrés après la demande) puis `j7`
// (la dernière). Elles partent au nom d'Axion-IA.com : le collaborateur n'est JAMAIS nommé, ni
// mentionné (aucun champ de la charge n'en porte un). Famille B : pied complet avec le lien
// d'opposition (« sollicitation » : `GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION`).
//
// Aucun `gabaritRepli` (AGENTS.md, lot S3) : aucun gabarit ancien ne dit « votre demande depuis
// une page ». L'émetteur (E7b) n'est fusionné qu'une fois le worker en ligne sur un commit qui
// contient ce gabarit ; sinon un worker antérieur reporte le job 9 fois puis échoue.

import { Text } from "@react-email/components";

import { SITE_URL } from "@/lib/site-url";
import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export type EtapeRelancePage = "j2" | "j7";

interface Payload {
  etape?: string;
  submissionId?: string;
  /** Déjà formaté en heure de Paris : « 3 décembre 2026 ». */
  recueLe?: string;
  prenom?: string;
  civilite?: string;
  nomFamille?: string;
}

export const COPY_RELANCE_PAGE = {
  j2: {
    subject: "Votre demande à Axion-IA.com : on en parle ?",
    title: "Votre demande à Axion-IA.com",
    preview: "Un créneau suffit pour en parler.",
    texte: (quand: string) =>
      `Vous avez écrit à Axion-IA.com${quand ? ` le ${quand}` : ""}. Nous serions heureux d'en parler avec vous.`,
    suite:
      "Le plus simple : choisissez un créneau pour un Diagnostic IA, en visio ou par téléphone.",
    depuis: "email-relance-page-1",
  },
  j7: {
    subject: "Souhaitez-vous que nous clôturions votre demande ?",
    title: "Faut-il clôturer votre demande ?",
    preview: "Ce message est le dernier à ce sujet.",
    texte: (quand: string) =>
      `Vous avez écrit à Axion-IA.com${quand ? ` le ${quand}` : ""}. Sans nouvelles de votre part, nous clôturerons votre demande. Ce message est le dernier à ce sujet.`,
    suite:
      "Si votre projet est toujours d'actualité, répondez simplement à cet e-mail ou choisissez un créneau :",
    depuis: "email-relance-page-2",
  },
  cta: "Réserver un appel (45 min, gratuit)",
  question: "Une simple question ? Répondez à cet e-mail.",
  reference: (id: string) => `Référence : ${id}`,
} as const;

function etapeDe(p: Payload): EtapeRelancePage {
  return p.etape === "j7" ? "j7" : "j2";
}

export const entrepriseDemandePageRelanceSubject = (
  _locale: Locale,
  payload: Record<string, unknown> = {},
): string => COPY_RELANCE_PAGE[etapeDe(payload as Payload)].subject;

function txt(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

export function EntrepriseDemandePageRelanceEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_RELANCE_PAGE;
  const e = c[etapeDe(p)];
  const quand = txt(p.recueLe, 80);
  const id = txt(p.submissionId, 80);
  const salut = salutation(
    { civilite: p.civilite, prenom: p.prenom, nomFamille: p.nomFamille },
    locale,
  );
  return (
    <EmailLayout
      famille="B"
      signature="equipe"
      preview={e.preview}
      title={e.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      cta={{
        label: c.cta,
        href: `${SITE_URL.replace(/\/+$/, "")}/fr/appel?depuis=${e.depuis}`,
      }}
    >
      <Text style={emailStyles.paragraphStyle}>{`${salut} ${e.texte(quand)}`}</Text>
      <Text style={emailStyles.paragraphStyle}>{e.suite}</Text>
      {etapeDe(p) === "j2" ? (
        <Text style={emailStyles.paragraphStyle}>{c.question}</Text>
      ) : null}
      {id ? (
        <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
          {c.reference(id)}
        </Text>
      ) : null}
    </EmailLayout>
  );
}
