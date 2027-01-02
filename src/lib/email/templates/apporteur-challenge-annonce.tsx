// E-mail à l'APPORTEUR sous contrat — « Annonce d'un challenge ». Plan
// apporteurs-challenge-annonce-et-affiche, § 5 (texte relu mot pour mot) ; fiche A2.
//
// INFORMATION SEULE : un challenge est une invitation libre. Aucun objectif, aucun classement, aucun décompte,
// aucune échéance mise en avant, aucun point d'exclamation, aucune relance (il n'y en aura pas, et le texte le dit).
// Le texte n'est PAS modifiable depuis la console : le gabarit ne lit ni `texteLibre` ni `objetLibre`.
//
// La règle citée (`regle`) est la phrase de l'encart de l'espace, produite par la même fonction
// (`phrasesDeLEncart`) : l'e-mail et l'encart ne peuvent pas se contredire. Titre, règle et rassurance repassent par le filtre
// de formules avant de rendre ; une formule refusée : le gabarit rend la version SANS règle.
//
// Aucun délai écrit en dur (« sous 30 jours » dépend du challenge). Aucun montant dans le corps hors `regle`.
// Famille B, signature habituelle du châssis. Les e-mails aux apporteurs partent en français pour les deux langues.
// Aucun module serveur importé : le gabarit est atteint par le worker.

import { Text } from "@react-email/components";

import { formulesInterdites } from "../../../features/apporteurs-reseau/challenge-textes-interdits";
import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Titre du challenge, par exemple « Challenge de janvier 2027 ». */
  titre?: string;
  /** L'accroche saisie en console, écrite sous le titre ; absente : rien. */
  accroche?: string;
  /** « Il s'ouvre pour vous le … » : absent si c'est le premier jour du challenge. */
  periode?: string;
  /** « Il est réservé aux apporteurs qui ont fini Premiers pas. » : challenge réservé seulement. */
  reserve?: string;
  /** La phrase de l'encart (`phrasesDeLEncart(c).principale`), mot pour mot. */
  regle?: string;
  /** La phrase de rassurance de l'encart (`phrasesDeLEncart(c).rassurance`). */
  rassurance?: string;
  /** Le règlement demande un accord avant le versement. */
  accordDemande?: boolean;
  /** Lien personnel de l'espace, posé par l'émetteur (`envoyer()`), jamais par l'appelant. */
  lienEspace?: string;
}

export const COPY_CHALLENGE_ANNONCE = {
  subject: "Annonce d'un challenge",
  preview: "La règle et le règlement sont dans votre espace.",
  titreParDefaut: "Challenge",
  annonce: (titre: string) => `Axion-IA.com annonce un challenge : ${titre}.`,
  annonceSansTitre: "Axion-IA.com annonce un challenge.",
  rassurance:
    "Rien n'est attendu de vous : ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.",
  sansInscription: "Aucune inscription n'est demandée.",
  rassuranceAccord:
    "Participer reste libre : ne pas obtenir la prime ne change rien à votre contrat ni à vos commissions.",
  accordDemande: "Avant tout versement, votre accord du règlement est demandé, dans votre espace.",
  reglement:
    "Le règlement complet est dans votre espace, à l'onglet « Challenge ». Seul le règlement fait foi.",
  reglementDansEspace: "Le règlement est dans votre espace.",
  unSeulMessage:
    "Ce message est le seul que vous recevrez au sujet de ce challenge. Il n'y aura ni rappel ni relance.",
  cta: "Lire le règlement dans mon espace",
} as const;

export const apporteurChallengeAnnonceSubject = (): string => COPY_CHALLENGE_ANNONCE.subject;

const prenomDe = (p: Payload): string =>
  typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
const texte = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const para = emailStyles.paragraphStyle;

export function ApporteurChallengeAnnonceEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const c = COPY_CHALLENGE_ANNONCE;
  const titre = texte(p.titre, 120);
  const regle = texte(p.regle, 2000);
  // Une formule refusée dans le titre OU la règle : version sans règle (l'étape qui envoie n'enverra pas, mais le
  // gabarit se défend seul).
  const rassurance = texte(p.rassurance, 300);
  const accroche = texte(p.accroche, 200);
  const periode = texte(p.periode, 200);
  const reserve = texte(p.reserve, 200);
  const refuse =
    formulesInterdites([titre, regle, rassurance, accroche, periode, reserve].join("\n")).length >
    0;
  const avecRegle = !refuse && regle !== "";
  const titreSur = refuse ? "" : titre;
  const lienEspace = texte(p.lienEspace, 600);
  const cta = lienEspace ? { label: c.cta, href: `${lienEspace}/challenge` } : null;

  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={titreSur || c.titreParDefaut}
      locale={locale === "fr" ? "fr" : "en"}
      {...(cta ? { cta, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      {!refuse && accroche ? <Text style={para}>{accroche}</Text> : null}
      <Text style={para}>
        {`${salutation({ prenom: prenomDe(p) }, locale)} ${titreSur ? c.annonce(titreSur) : c.annonceSansTitre}`}
      </Text>
      {avecRegle ? (
        <>
          {periode || reserve ? (
            <Text style={para}>{[periode, reserve].filter(Boolean).join(" ")}</Text>
          ) : null}
          <Text style={para}>{regle}</Text>
          <Text style={para}>
            {p.accordDemande === true
              ? `${c.rassuranceAccord} ${c.accordDemande}`
              : `${rassurance || c.rassurance} ${c.sansInscription}`}
          </Text>
          <Text style={para}>{c.reglement}</Text>
          <Text style={para}>{c.unSeulMessage}</Text>
        </>
      ) : (
        <Text style={para}>{c.reglementDansEspace}</Text>
      )}
    </EmailLayout>
  );
}
