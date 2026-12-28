// E-mail — INVITATION à un échange de 15 minutes, envoyée par Will depuis la
// console à une personne intéressée par le réseau d'apporteurs d'affaires
// (2026-09-19).
//
// ── Pourquoi un envoi MANUEL ──────────────────────────────────────────────
// Le lien de réservation n'est pas distribué automatiquement : envoyé à chaque
// personne qui laisse son adresse, il saturerait l'agenda de Will. Il part
// donc, un par un, aux personnes qu'il choisit — depuis la fiche du contact
// (Contacts › Commercial) ou au moment d'une saisie manuelle.
//
// Contenu : l'invitation (CTA = le créneau Calendly), le kit apporteur
// (document de présentation + catalogue), et — si la personne n'a pas encore
// envoyé son dossier — le lien pour le compléter.
//
// ── D'où vient l'adresse (art. 14 RGPD), 2026-09-19 ──────────────────────
// Une personne saisie à la main porte une `provenance` :
//   · `directe` (e-mail, appel, salon, réponse à notre annonce) : elle nous a
//     donné son adresse ; le message le lui rappelle en une phrase ;
//   · `indirecte` (recommandation, autre) : elle n'a JAMAIS écrit à Axion-IA.
//     Le premier message doit lui dire d'où vient son adresse, qui traite ses
//     données, pourquoi, combien de temps, et ses droits — dont la réclamation
//     auprès de la CNIL. Il ne la remercie donc pas d'un « intérêt » qu'elle
//     n'a pas exprimé.
// Sans `provenance` (personne venue d'un formulaire du site, ou job enfilé
// avant ce changement) : texte STRICTEMENT inchangé — un instantané le garde.
//
// ── Variante `offre` (2026-09-28, Will) ──────────────────────────────────
// La personne a postulé à une OFFRE D'EMPLOI salariée (commercial terrain,
// directeur commercial…), et Will lui propose AUSSI le réseau. Elle n'a jamais
// candidaté au réseau : « votre candidature apporteur est retenue » serait faux.
// Le message le dit honnêtement — c'est une autre proposition, différente du
// poste, et la candidature au poste suit son cours — et porte l'information de
// l'art. 14 (l'adresse a été donnée pour un recrutement, pas pour le réseau).
// Prioritaire sur `candidature` et sur `provenance`.
// « poste » y est admis UNIQUEMENT pour l'offre salariée à laquelle la personne
// a postulé (c'est la vérité), jamais pour l'activité d'apporteur.
//
// Vocabulaire (anti-requalification, `docs/partners/ANTI-REQUALIFICATION.md`) :
// « échange », « faire connaissance », « recommander » ; jamais « entretien »,
// « poste », « recrutement », « commercial », « vendre ». Et « aucun
// engagement » : la personne décide après.

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { BlocKitApporteur } from "./_kit-apporteur";
import { IDENTITE_LEGALE, adresseSiegeSansComplement } from "@/lib/identite-legale-ssot";
import { SITE_URL } from "@/lib/site-url";
import { lienDeReservationDuSite } from "@/lib/calendly/lien-du-site";
import type { Locale } from "../../../../prisma/generated/client";
// 🔑 `import type`, et rien d'autre : le type est celui que la console FABRIQUE
// (`invitation-apporteur.ts`), le gabarit ne fait que le lire. L'import est
// effacé à la compilation — aucun module serveur n'entre dans le graphe du
// worker, que `email-worker.opposition.graphe-worker.spec.ts` surveille. Deux
// déclarations jumelles auraient fini par diverger en silence : ce gabarit rend
// un texte dont le sens dépend du `mode`.
import type { Provenance } from "@/features/commercial-application/invitation-apporteur";

interface Payload {
  contactName?: string;
  /** Lien de réservation Calendly (validé à l'envoi : https, calendly.com). */
  calendlyUrl: string;
  /**
   * Vrai pour l'aperçu RECONSTITUÉ d'une invitation partie avant le 2026-10-05 :
   * le bouton garde le lien Calendly brut, comme dans le message réellement envoyé.
   */
  lienBrut?: boolean;
  /** Présent seulement si le dossier complet n'est pas encore arrivé. */
  dossierUrl?: string;
  /** Saisie manuelle seulement. Absent : texte d'origine (jobs anciens compris). */
  provenance?: Provenance;
  /**
   * La personne a CANDIDATÉ (formulaire du site, annonce Indeed importée) —
   * posé par la console pour toute fiche qui n'est pas une saisie manuelle
   * (2026-09-27). L'objet et l'ouverture disent alors « votre candidature ».
   * Absent (saisie manuelle, job ancien) : texte d'origine.
   */
  candidature?: boolean;
  /**
   * Titre de l'OFFRE D'EMPLOI à laquelle la personne a postulé (2026-09-28) —
   * posé par la console pour une fiche née d'une candidature à une offre.
   * Présent (même vide) : variante « une autre proposition », prioritaire sur
   * `candidature` et `provenance`. Vide : « l'une de nos offres d'emploi ».
   */
  offreEmploi?: string;
  /** Réseau proposé après « poste pourvu » (2026-09-29) : texte qui ne le contredit pas. */
  postePourvu?: boolean;
  /** Candidature spontanée (2026-09-29) : « votre candidature spontanée », pas « notre offre ». */
  spontanee?: boolean;
  /** Numéro de l'objet parmi `sujetsCandidature`, stable par fiche (2026-09-27). */
  variante?: number;
  /**
   * Réservé à l'APERÇU RECONSTITUÉ de la console (2026-09-27) — jamais posé par
   * un envoi. Les invitations parties avant l'ajout de la signature (le 27/09,
   * avant 18:15 UTC) n'en portaient pas : les reconstituer avec la signature
   * ferait mentir l'aperçu. Cf. `reconstitution-invitation.ts`.
   */
  sansSignature?: boolean;
}

/** Ancre de la section apporteurs dans la politique (titre → slug, cf. `LegalPageTemplate`). */
const ANCRE_POLITIQUE = "reseau-d-apporteurs-d-affaires";
const ANCRE_POLITIQUE_EN = "business-introducer-network";

const COPY = {
  fr: {
    title: "Et si on en parlait 15 minutes ?",
    preview: "Choisissez le moment qui vous arrange : 15 minutes en visio pour faire connaissance.",
    // 2026-09-27 (Will) : la personne a POSTULÉ, et c'est nous qui retenons sa
    // candidature — le message ne se place pas en demandeur. Quatre objets en
    // rotation : un envoi groupé aux objets identiques ressemble à une campagne.
    // Vocabulaire tenu : « étape suivante », « échange » — jamais « entretien ».
    sujetsCandidature: [
      "Votre candidature apporteur d'affaires chez Axion-IA.com est retenue",
      "Axion-IA.com : votre candidature d'apporteur d'affaires passe à l'étape suivante",
      "Votre candidature apporteur d'affaires Axion-IA.com : réservez votre échange en visio",
      "Suite à votre candidature apporteur d'affaires chez Axion-IA.com : l'étape suivante",
    ],
    titleCandidature: "Votre candidature est retenue",
    previewCandidature:
      "Votre candidature au réseau d'apporteurs d'affaires d'Axion-IA.com est retenue pour l'étape suivante : un échange de 15 minutes en visio.",
    bodyCandidature:
      "Nous avons étudié votre candidature au réseau d'apporteurs d'affaires d'Axion-IA.com : elle est retenue pour l'étape suivante, un échange de 15 minutes en visio avec nous.",
    bodyCandidatureSuite:
      "Nous y faisons connaissance, nous vous présentons concrètement le fonctionnement du réseau et nous répondons à vos questions. Sans engagement : à l'issue, chacun décide librement de la suite.",
    kitCandidature: "Pour préparer l'échange :",
    dossierCandidature:
      "Il nous manque encore votre candidature complète : complétez-la avant l'échange (trois minutes, sans CV). Vos coordonnées sont déjà remplies : ",
    creneauCandidature: "Réservez votre créneau dès maintenant avec le bouton ci-dessous.",
    ctaCandidature: "Réserver mon créneau",
    // 2026-09-28 (Will) — variante `offre` : texte validé par Will, passé au
    // vouvoiement le 2026-09-29 (Will : « on reste sur le vouvoiement »).
    // ≤ 45 caractères (§3.4) : au vouvoiement, « Axion-IA » (déjà l'expéditeur) cède.
    sujetOffre: "Votre candidature : une autre proposition",
    titleOffre: "Une autre proposition",
    previewOffre:
      "En parallèle de votre candidature, une proposition différente : notre réseau d'apporteurs d'affaires indépendants.",
    merciOffre: (o: string) =>
      o
        ? `Merci pour votre candidature à notre offre « ${o} ».`
        : "Merci pour votre candidature à l'une de nos offres d'emploi.",
    bodyOffre:
      "En parallèle de nos recrutements, nous développons un réseau d'apporteurs d'affaires indépendants partout en France, et votre profil commercial nous a donné envie de vous le proposer. C'est différent du poste auquel vous avez postulé : un statut indépendant, rémunéré à la commission, que vous pouvez exercer à côté d'une autre activité. Votre candidature au poste, elle, suit son cours normalement.",
    // 2026-09-29 — réseau proposé automatiquement AVEC « poste pourvu » : la
    // personne vient de lire que le poste est pourvu (texte à relire par Will).
    provenanceSpontanee:
      "Vous nous avez communiqué votre adresse en nous envoyant une candidature spontanée.",
    merciSpontanee: (o: string) =>
      o
        ? `Merci pour votre candidature spontanée au poste de ${o}.`
        : "Merci pour votre candidature spontanée.",
    bodyOffrePourvu:
      "Comme annoncé dans notre message précédent, nous n'avons pas de besoin immédiat sur ce poste. En parallèle de nos recrutements, nous développons un réseau d'apporteurs d'affaires indépendants partout en France, et nous souhaitions vous le proposer : un statut indépendant, rémunéré à la commission, que vous pouvez exercer à côté d'une autre activité.",
    bodyOffreSuite:
      "Nous vous proposons un échange de 15 minutes en visio pour vous présenter le fonctionnement et répondre à vos questions. Sans engagement : à l'issue, chacun décide librement de la suite.",
    provenanceOffre: (o: string) =>
      o
        ? `Vous nous avez communiqué votre adresse en postulant à notre offre « ${o} ».`
        : "Vous nous avez communiqué votre adresse en postulant à l'une de nos offres d'emploi.",
    creneauOffre:
      "Si la proposition vous intéresse, choisissez le moment qui vous arrange avec le bouton ci-dessous.",
    intro: (n: string) => (n ? `Bonjour ${n},` : "Bonjour,"),
    body: "Merci pour votre intérêt pour le réseau d'apporteurs d'affaires d'Axion-IA.com. Nous vous proposons un échange de 15 minutes en visio : faire connaissance, vous expliquer simplement comment ça marche et répondre à vos questions. Aucun engagement : vous décidez après.",
    provenanceDirecte: (l: string) => `Vous nous avez communiqué votre adresse ${l}.`,
    provenanceIndirecte: (l: string) => `Nous avons votre adresse ${l}.`,
    bodyIndirecte:
      "Nous vous proposons un échange de 15 minutes en visio sur le réseau d'apporteurs d'affaires d'Axion-IA.com : faire connaissance, vous expliquer simplement comment ça marche et répondre à vos questions. Aucun engagement : vous décidez après.",
    info: (responsable: string, adresse: string) =>
      `Qui traite votre adresse : ${responsable}, ${adresse}. ` +
      "Pourquoi : vous proposer un échange sur le réseau d'apporteurs d'affaires. " +
      // Conservation (2026-10-07, décision Will) : aucun dossier n'est supprimé
      // automatiquement — même phrase que la politique de confidentialité,
      // section « Réseau d'apporteurs d'affaires ».
      "Combien de temps : votre dossier est conservé pour garder la trace de nos échanges ; il n'est pas supprimé automatiquement, sauf si vous nous demandez de le retirer. " +
      "Vos droits : accès, rectification, effacement, opposition, et réclamation auprès de la CNIL. " +
      "Tout est détaillé dans notre ",
    infoLien: "politique de confidentialité",
    desinscription:
      "Si vous ne souhaitez plus recevoir de message de notre part, un clic suffit : le lien est en bas de ce message.",
    creneau:
      "Choisissez vous-même le moment qui vous arrange, en un clic, avec le bouton ci-dessous.",
    dossier:
      "Si vous ne l'avez pas encore fait, vous pouvez aussi compléter votre candidature (trois minutes, sans CV). Vos coordonnées sont déjà remplies : ",
    dossierLien: "compléter ma candidature",
    cta: "Choisir mon créneau",
  },
  en: {
    title: "How about a 15-minute chat?",
    preview: "Pick the time that suits you: 15 minutes on video to get acquainted.",
    sujetsCandidature: [
      "Your business introducer application at Axion-IA.com has been selected",
      "Axion-IA.com: your business introducer application moves to the next step",
      "Your Axion-IA.com business introducer application: book your video call",
      "Following your business introducer application at Axion-IA.com: the next step",
    ],
    titleCandidature: "Your application has been selected",
    previewCandidature:
      "Your application to Axion-IA.com's business introducer network has been selected for the next step: a 15-minute video call.",
    bodyCandidature:
      "We have reviewed your application to Axion-IA.com's network of business introducers: it has been selected for the next step, a 15-minute video call with us.",
    bodyCandidatureSuite:
      "We get acquainted, show you concretely how the network works and answer your questions. No commitment: afterwards, each side freely decides what comes next.",
    kitCandidature: "To prepare for the call:",
    dossierCandidature:
      "We are still missing your file: please complete it before the call (three minutes, no resume). Your details are already filled in: ",
    creneauCandidature: "Book yours now with the button below.",
    ctaCandidature: "Book my slot",
    sujetOffre: "Your application at Axion-IA.com: another proposal",
    titleOffre: "Another proposal",
    previewOffre:
      "Alongside your application, a different proposal: our network of independent business introducers.",
    merciOffre: (o: string) =>
      o
        ? `Thank you for applying to our “${o}” opening.`
        : "Thank you for applying to one of our job openings.",
    bodyOffre:
      "Alongside our hiring, we are building a network of independent business introducers across France, and your sales background made us want to offer it to you. It is different from the position you applied for: an independent status, paid on commission, which you can pursue alongside another activity. Your application for the position continues as normal.",
    provenanceSpontanee: "You gave us your address when sending an unsolicited application.",
    merciSpontanee: (o: string) =>
      o
        ? `Thank you for your unsolicited application for ${o}.`
        : "Thank you for your unsolicited application.",
    bodyOffrePourvu:
      "As mentioned in our previous message, this position has now been filled. Alongside our hiring, we are building a network of independent business introducers across France, and we wanted to offer it to you: an independent status, paid on commission, which you can pursue alongside another activity.",
    bodyOffreSuite:
      "We suggest a 15-minute video call to explain how it works and answer your questions. No commitment: afterwards, each side freely decides what comes next.",
    provenanceOffre: (o: string) =>
      o
        ? `You gave us your address when applying to our “${o}” opening.`
        : "You gave us your address when applying to one of our job openings.",
    creneauOffre:
      "If the proposal interests you, pick the time that suits you with the button below.",
    intro: (n: string) => (n ? `Hello ${n},` : "Hello,"),
    body: "Thank you for your interest in Axion-IA.com's network of business introducers. We suggest a 15-minute video call: get acquainted, explain simply how it works and answer your questions. No commitment: you decide afterwards.",
    provenanceDirecte: (l: string) => `You gave us your address ${l}.`,
    provenanceIndirecte: (l: string) => `We have your address ${l}.`,
    bodyIndirecte:
      "We suggest a 15-minute video call about Axion-IA.com's network of business introducers: get acquainted, explain simply how it works and answer your questions. No commitment: you decide afterwards.",
    info: (responsable: string, adresse: string) =>
      `Who processes your address: ${responsable}, ${adresse}. ` +
      "Why: to offer you a call about the business introducer network. " +
      "How long: your file is kept to preserve a record of our exchanges; it is not deleted automatically. " +
      "Your rights: access, rectification, erasure, objection, and a complaint to the CNIL (French data protection authority). " +
      "Everything is detailed in our ",
    infoLien: "privacy policy",
    desinscription:
      "If you no longer wish to hear from us, one click is enough: the link is at the bottom of this message.",
    creneau: "Pick the time that suits you, in one click, with the button below.",
    dossier:
      "If you have not done it yet, you can also complete your file (three minutes, no resume). Your details are already filled in: ",
    dossierLien: "complete my application",
    cta: "Pick my slot",
  },
} as const;

/**
 * Le titre de l'offre d'emploi si la fiche vient d'une candidature à une offre
 * (lecture défensive) ; `null` sinon. Une chaîne vide reste une variante `offre`.
 */
function lireOffre(p: Record<string, unknown>): string | null {
  const o = p["offreEmploi"];
  return typeof o === "string" ? o.trim() : null;
}

/** Vrai si la console a marqué la fiche comme une candidature (lecture défensive). */
function estCandidature(p: Record<string, unknown>): boolean {
  return p["candidature"] === true;
}

/** L'objet d'une candidature, choisi par `variante` — un nombre inattendu retombe sur le premier. */
function sujetCandidature(locale: Locale, variante: unknown): string {
  const sujets = COPY[locale === "fr" ? "fr" : "en"].sujetsCandidature;
  const n =
    typeof variante === "number" && Number.isInteger(variante) && variante >= 0 ? variante : 0;
  return sujets[n % sujets.length] ?? sujets[0];
}

export const apporteurInvitationAppelSubject = (
  locale: Locale,
  p: Record<string, unknown>,
): string =>
  lireOffre(p) !== null
    ? COPY[locale === "fr" ? "fr" : "en"].sujetOffre
    : estCandidature(p)
      ? sujetCandidature(locale, p["variante"])
      : COPY[locale === "fr" ? "fr" : "en"].title;

/** Provenance lue défensivement : un payload ancien ou malformé rend le texte d'origine. */
function lireProvenance(v: unknown): Provenance | null {
  if (!v || typeof v !== "object") return null;
  const p = v as { mode?: unknown; libelle?: unknown };
  if ((p.mode !== "directe" && p.mode !== "indirecte") || typeof p.libelle !== "string") {
    return null;
  }
  const libelle = p.libelle.trim();
  return libelle ? { mode: p.mode, libelle } : null;
}

export function ApporteurInvitationAppelEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const t = COPY[locale];
  const prenom = (p.contactName ?? "").trim().split(/\s+/)[0] ?? "";
  const dossierUrl =
    typeof p.dossierUrl === "string" && p.dossierUrl.length > 0 ? p.dossierUrl : null;
  // 2026-10-05 : le bouton mène à NOTRE page de réservation (`/fr/appel/apporteur`)
  // quand l'adresse reçue est celle de l'échange apporteur ; toute autre adresse
  // (lien saisi à la main) reste telle quelle. La charge utile garde l'adresse
  // Calendly : voir `@/lib/calendly/lien-du-site`.
  const lienReservation =
    p.lienBrut === true
      ? p.calendlyUrl
      : lienDeReservationDuSite(p.calendlyUrl, { depuis: "email-invitation-apporteur" });
  // 2026-09-28 — la variante `offre` l'emporte sur tout le reste : elle porte
  // sa propre provenance (art. 14) et son propre récit.
  const offre = lireOffre(payload);
  const provenance = offre === null ? lireProvenance(p.provenance) : null;
  // Une candidature n'a jamais de `provenance` (celle-ci ne naît que d'une
  // saisie manuelle) : les deux ne se croisent pas.
  const candidature = offre === null && !provenance && estCandidature(payload);
  const lienPolitique =
    locale === "fr"
      ? `${SITE_URL}/fr/politique-confidentialite#${ANCRE_POLITIQUE}`
      : `${SITE_URL}/en/privacy-policy#${ANCRE_POLITIQUE_EN}`;
  if (offre !== null) {
    return (
      <EmailLayout
        famille="B"
        preview={t.previewOffre}
        title={t.titleOffre}
        cta={{ label: t.ctaCandidature, href: lienReservation }}
        locale={locale}
        sansReseauxSociaux
        {...(p.sansSignature !== true ? { signature: "fondateur-court" as const } : {})}
      >
        <Text style={emailStyles.paragraphStyle}>{t.intro(prenom)}</Text>
        <Text style={emailStyles.paragraphStyle}>
          {p.spontanee === true ? t.merciSpontanee(offre) : t.merciOffre(offre)}
        </Text>
        <Text style={emailStyles.paragraphStyle}>
          {p.postePourvu === true ? t.bodyOffrePourvu : t.bodyOffre}
        </Text>
        <Text style={emailStyles.paragraphStyle}>{t.bodyOffreSuite}</Text>
        <BlocKitApporteur locale={locale} intro={t.kitCandidature} />
        {/* Information de l'art. 14 RGPD : l'adresse a été donnée pour un
            recrutement, pas pour le réseau — d'où elle vient, qui la traite,
            pourquoi, combien de temps, et les droits. Pas de lien « dossier » :
            la personne n'a pas candidaté au réseau. */}
        <Text style={emailStyles.paragraphStyle}>
          {p.spontanee === true ? t.provenanceSpontanee : t.provenanceOffre(offre)}
        </Text>
        <Text style={emailStyles.paragraphStyle}>
          {t.info(IDENTITE_LEGALE.legalName, adresseSiegeSansComplement())}
          <a href={lienPolitique} style={{ color: emailStyles.COLORS.terracotta }}>
            {t.infoLien}
          </a>
          .
        </Text>
        <Text style={emailStyles.paragraphStyle}>{t.desinscription}</Text>
        {/* Juste au-dessus du bouton, qui porte le lien de réservation. */}
        <Text style={emailStyles.paragraphStyle}>{t.creneauOffre}</Text>
      </EmailLayout>
    );
  }
  return (
    <EmailLayout
      famille="B"
      preview={candidature ? t.previewCandidature : t.preview}
      title={candidature ? t.titleCandidature : t.title}
      cta={{ label: candidature ? t.ctaCandidature : t.cta, href: lienReservation }}
      locale={locale}
      sansReseauxSociaux
      // 2026-09-27 (Will) : l'invitation d'un CANDIDAT ouvre un vrai dialogue
      // avec Will, qui mène l'échange — elle porte sa signature (§6.1, sans
      // téléphone). Hors candidature, rendu inchangé (instantané des jobs anciens).
      {...(candidature && p.sansSignature !== true
        ? { signature: "fondateur-court" as const }
        : {})}
    >
      <Text style={emailStyles.paragraphStyle}>{t.intro(prenom)}</Text>
      {provenance?.mode === "indirecte" ? (
        <>
          <Text style={emailStyles.paragraphStyle}>
            {t.provenanceIndirecte(provenance.libelle)}
          </Text>
          {/* Information de l'art. 14 RGPD, D'ABORD : la personne n'a rien
              demandé, elle doit savoir qui lui écrit avant qu'on lui propose
              quoi que ce soit. */}
          <Text style={emailStyles.paragraphStyle}>
            {t.info(IDENTITE_LEGALE.legalName, adresseSiegeSansComplement())}
            <a href={lienPolitique} style={{ color: emailStyles.COLORS.terracotta }}>
              {t.infoLien}
            </a>
            .
          </Text>
          <Text style={emailStyles.paragraphStyle}>{t.desinscription}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.bodyIndirecte}</Text>
        </>
      ) : provenance?.mode === "directe" ? (
        <>
          <Text style={emailStyles.paragraphStyle}>{t.provenanceDirecte(provenance.libelle)}</Text>
          <Text style={emailStyles.paragraphStyle}>{t.body}</Text>
        </>
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>{candidature ? t.bodyCandidature : t.body}</Text>
          {candidature ? (
            <Text style={emailStyles.paragraphStyle}>{t.bodyCandidatureSuite}</Text>
          ) : null}
        </>
      )}
      <BlocKitApporteur locale={locale} {...(candidature ? { intro: t.kitCandidature } : {})} />
      {dossierUrl ? (
        <Text style={emailStyles.paragraphStyle}>
          {candidature ? t.dossierCandidature : t.dossier}
          <a href={dossierUrl} style={{ color: emailStyles.COLORS.terracotta }}>
            {t.dossierLien}
          </a>
          .
        </Text>
      ) : null}
      {/* Juste au-dessus du bouton, qui porte le lien de réservation. */}
      <Text style={emailStyles.paragraphStyle}>
        {candidature ? t.creneauCandidature : t.creneau}
      </Text>
    </EmailLayout>
  );
}
