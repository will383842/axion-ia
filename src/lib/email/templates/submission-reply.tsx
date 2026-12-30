// Email — réponse admin à une Submission (Sprint Notif Infra 2026-05-26).
//
// Branded Axion-IA. Template appelé par l'email-worker via le job
// `"submission-reply"`. Le body est un markdown léger fourni par Will dans
// l'admin, rendu en HTML (paragraphes + bold + italic + liens simples).
//
// Lot L3b : pour un CLIENT, la réponse est une LETTRE PERSONNELLE. Ni bandeau d'avis, ni réseaux
// sociaux, ni lien de suivi : un seul lien d'action (le bouton vers /appel, sans paramètre), et la
// signature de la charte (« Axion-IA.com, entreprise française »). Famille « C » : c'est elle qui ne
// rend pas le logo cliquable, donc le bouton reste le seul lien hors pied légal. Seuls les NOUVEAUX
// envois changent (le HTML des anciens est figé en base). Le gabarit est déjà connu du worker
// (registre `index.tsx`) : aucun nouveau gabarit, aucune charge nouvelle. L'habillage apporteur
// reste celui d'avant (famille « B »).

import { Hr, Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
// 🔑 Le rendu du markdown léger vivait ICI, et une SECONDE copie vivait dans
// `ReplyComposer.tsx` — deux implémentations d'une même grammaire, dont l'une
// rend ce qui part et l'autre ce qu'on voit avant d'envoyer. Le lot 1 du
// chantier recrutement en réclamait une troisième ; c'était le bon moment pour
// n'en garder qu'une.
import { paragraphes, preEnTeteDepuisCorps, rendreParagraphe } from "./_markdown-leger";
import { corpsEnTexte, type CorpsReponse, type EnLigneCorps } from "../corps-reponse";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Sujet pré-rendu (h1 du mail). */
  subject: string;
  /** Body en markdown léger (paragraphes + ** + * + [link](url)). */
  bodyMarkdown?: string;
  /**
   * Corps écrit dans l'éditeur de la console (document validé par `analyserCorps`). Prioritaire
   * sur `bodyMarkdown`, gardé pour les réponses déjà enregistrées.
   */
  corps?: CorpsReponse;
  /** Signature optionnelle (défaut "Williams Jullin"). */
  signature?: string;
  /** Excerpt optionnel du message original du user (style "quote" mail). */
  originalSubmissionExcerpt?: string;
  /**
   * La réponse part à un CANDIDAT APPORTEUR (`estApporteur(submission.details)`, posé par
   * `replyToSubmissionAction`). Habillage apporteur : ni bouton « Réserver un appel » (l'agenda
   * est celui des clients), ni signature de cabinet (celle de la famille apporteur, posée par le
   * châssis), ni bandeau de confiance ; le lien d'opposition du pied s'ajoute (destinataire connu).
   * Absent : réponse à un client, inchangée.
   */
  apporteur?: boolean;
}

/** Rend un fragment du document de l'éditeur : texte échappé par React, marques en balises. */
function rendreEnLigne(n: EnLigneCorps, cle: number): React.ReactNode {
  if (n.type === "hardBreak") return <br key={cle} />;
  let noeud: React.ReactNode = n.text;
  for (const m of n.marks ?? []) {
    if (m.type === "bold") noeud = <strong>{noeud}</strong>;
    else if (m.type === "italic") noeud = <em>{noeud}</em>;
    else
      noeud = (
        <a
          href={m.attrs.href}
          style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
        >
          {noeud}
        </a>
      );
  }
  return <span key={cle}>{noeud}</span>;
}

function CorpsDocument({ corps }: { corps: CorpsReponse }) {
  return (
    <>
      {(corps.content ?? []).map((b, i) =>
        b.type === "paragraph" ? (
          <Text key={i} style={emailStyles.paragraphStyle}>
            {(b.content ?? []).map(rendreEnLigne)}
          </Text>
        ) : (
          <ul key={i} style={{ ...emailStyles.paragraphStyle, paddingLeft: "22px" }}>
            {b.content.map((e, j) => (
              <li key={j} style={{ margin: "0 0 6px 0" }}>
                {e.content.flatMap((p, k) => [
                  ...(k > 0 ? [<br key={`sep-${k}`} />] : []),
                  ...(p.content ?? []).map((n, m) => rendreEnLigne(n, k * 1000 + m)),
                ])}
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  );
}

export const submissionReplySubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string => {
  const p = payload as unknown as Payload;
  return p.subject || "Réponse";
};

export function SubmissionReplyEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  // Signature : « Williams » (JAMAIS « Williams Jullin » — règle de marque).
  const signature = p.signature ?? "Williams\nAxion-IA.com, entreprise française";
  const [sigName, ...sigRest] = signature.split("\n");
  const paragraphs = p.corps ? [] : paragraphes(p.bodyMarkdown ?? "");
  const isEn = locale === "en";
  // Pré-en-tête (§3.5) : l'objet de ce message est SAISI par l'admin, et le
  // pré-en-tête le recopiait à l'identique — Gmail affichait donc deux fois la
  // même phrase, et le 2ᵉ élément d'accroche était perdu.
  //
  // On le dérive du DÉBUT DU MESSAGE : c'est la seule source disponible ici, et
  // c'est exactement ce que le référentiel demande — prolonger l'objet, pas le
  // répéter. La marque Markdown est retirée, sinon le pré-en-tête afficherait
  // des astérisques ; et un repli couvre le corps vide, car un pré-en-tête vide
  // laisse Gmail afficher le début du HTML à la place.
  const preEnTete = preEnTeteDepuisCorps(
    p.corps ? corpsEnTexte(p.corps) : (p.bodyMarkdown ?? ""),
    isEn ? "A reply from Williams." : "Une réponse de Williams.",
  );

  const apporteur = p.apporteur === true;

  return (
    <EmailLayout
      famille={apporteur ? "B" : "C"}
      preview={preEnTete}
      title={p.subject}
      locale={locale}
      eyebrow={isEn ? "A note from Williams" : "Un mot de Williams"}
      sansReseauxSociaux
      {...(apporteur
        ? {}
        : {
            cta: {
              label: isEn ? "Book a call" : "Réserver un appel",
              // Sans paramètre de suivi (ni `depuis`, ni `utm_`) : c'est une lettre.
              href: `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com"}/fr/appel`,
            },
          })}
    >
      {p.corps ? <CorpsDocument corps={p.corps} /> : null}
      {paragraphs.map((para, i) => (
        <Text key={i} style={emailStyles.paragraphStyle}>
          {rendreParagraphe(para)}
        </Text>
      ))}

      {p.originalSubmissionExcerpt && (
        <Text
          style={{
            fontSize: "14px",
            lineHeight: 1.6,
            color: emailStyles.COLORS.textMuted,
            fontStyle: "italic",
            borderLeft: `3px solid ${emailStyles.COLORS.terracotta}`,
            paddingLeft: "14px",
            margin: "24px 0 0 0",
          }}
        >
          {isEn ? "Your original message:" : "Votre message initial :"}
          <br />
          {p.originalSubmissionExcerpt}
        </Text>
      )}

      {apporteur ? null : (
        <>
          <Hr style={{ borderColor: emailStyles.COLORS.border, margin: "28px 0 16px 0" }} />
          {/* Lot 4 : la signature reprend la typographie du bloc signature du
          châssis (14 px, interligne 1,7) — deux implémentations divergeaient. */}
          <Text
            style={{
              ...emailStyles.signatureStyle,
              margin: 0,
              fontWeight: 600,
              fontFamily: emailStyles.POLICE_TEXTE,
            }}
          >
            {sigName}
          </Text>
          {sigRest.length > 0 && (
            <Text
              style={{
                ...emailStyles.signatureStyle,
                margin: "2px 0 0 0",
                color: emailStyles.COLORS.textMuted,
              }}
            >
              {sigRest.join(" · ")}
            </Text>
          )}
        </>
      )}
    </EmailLayout>
  );
}
