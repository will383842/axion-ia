// Les 8 e-mails du régime « garde » des demandes (lot L5, textes validés : axion-plans-prive, demandes-garde/emails.md).
//
//   Côté collaborateur (6) : garde-collaborateur-arrivee, -rappel, -reprise, -creneau, -derogation, -annulee.
//   Côté client (2)        : garde-client-temoin, garde-client-message.
//
// Règles tenues ici, et verrouillées par `__tests__/demande-garde.spec.tsx` :
//   · vouvoiement, 3 à 5 lignes, UN SEUL bouton, aucun point d'exclamation ni formule de pression ;
//   · « Axion-IA.com » en entier ;
//   · côté client : jamais « apporteur », « réseau », « mise en relation », « garde » ; toujours
//     « collaborateur » ou « collaboratrice Axion-IA.com » ; jamais un mot qui dise qu'on vérifie la personne ;
//   · les boutons ouvrent la demande dans l'espace (apporteur) ou la page signée (client) : aucun clic
//     d'e-mail n'écrit quoi que ce soit.
//
// Aucun `gabaritRepli` (AGENTS.md, lot S3) : aucun gabarit ancien n'est vrai pour ces messages, et une charge
// incompatible rendrait des champs vides. Même choix que `apporteur-demande-via-page`. Les émetteurs
// (`src/server/equipe/demandes/emails-garde.ts`) sont derrière `equipe.garde_demandes` et
// `equipe.garde_temoin_client`, éteints : le worker doit être en ligne sur un commit qui contient ces gabarits
// AVANT l'allumage.
//
// Les valeurs (heures, dates, prénoms) arrivent DÉJÀ mises en forme par l'émetteur ; le gabarit les borne et ne
// calcule rien.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

const para = emailStyles.paragraphStyle;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Payload {
  prenom?: string;
  /** Accord du destinataire (client) : « f » = appelée, « m » = appelé, absent = appelé(e). */
  accord?: "f" | "m" | undefined;
  /** Accord du collaborateur cité côté client. */
  accordCollaborateur?: "f" | "m" | undefined;
  demandeId?: string;
  entreprise?: string;
  contact?: string;
  fonction?: string;
  metier?: string;
  villeEntreprise?: string;
  telephone?: string;
  message?: string;
  /** « 18 h 00 » ou « jeudi 11 h 00 ». */
  limite?: string;
  /** « 17 h 00 ». */
  rappelA?: string;
  /** « 14 février 2027 » : sort du même calcul que la réservation. */
  dateFin?: string;
  /** « jeudi matin » (objet) et « jeudi matin (17 décembre) » (corps). */
  creneauCourt?: string;
  creneauLong?: string;
  /** Prénom seul du collaborateur, vu du client. */
  collaborateur?: string;
  /** « aujourd'hui à 14 h 20 » (déjà en heure de Paris). */
  appelLe?: string;
  /** Numéro d'article de l'avenant (fixé par l'avocat). Absent : la phrase est omise. */
  article?: string;
  /** Lien de l'espace (posé par `envoyer`, jamais lu de la charge d'origine). */
  lienEspace?: string;
  /** Lien signé de la page client. */
  lien?: string;
}

/** Texte borné : une charge n'est jamais crue. */
function t(v: unknown, max = 200): string {
  return typeof v === "string"
    ? v
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, max)
    : "";
}

/** « d'Atelier » / « de Maison » : l'élision se décide ici, pas dans la charge. */
function de(nom: string): string {
  return /^[aeiouyhàâäéèêëîïôöùûüœ]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

/** « 18 h 00 » → « à 18 h 00 » ; « jeudi 11 h 00 » → « jeudi à 11 h 00 ». */
function aHeure(limite: string): string {
  const m = /^(\p{L}+) (\d.*)$/u.exec(limite);
  return m ? `${m[1]} à ${m[2]}` : `à ${limite}`;
}

/** Le bouton de l'apporteur : son espace, ancré sur la demande. L'adresse n'est jamais recomposée. */
function lienDemande(p: Payload): string {
  const base = t(p.lienEspace, 600);
  if (!base || !/^https:\/\//.test(base)) return "";
  const id = t(p.demandeId, 64);
  return UUID.test(id) ? `${base}#demande-${id}` : base;
}

/** Le bouton du client : une adresse du site, page `/fr/demande/…`, jamais un autre hôte. */
function lienClient(p: Payload): string {
  const l = t(p.lien, 600);
  const base = process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com";
  return l.startsWith(`${base}/fr/demande/`) || l.startsWith("https://axion-ia.com/fr/demande/")
    ? l
    : "";
}

export const COPY_GARDE = {
  arrivee: {
    objet: (e: string, l: string) =>
      l ? `${e} vous a écrit · gardée pour vous jusqu'à ${l}` : `${e} vous a écrit`,
    titre: "Une entreprise vous a écrit",
    contact: (
      c: string,
      fonction: string,
      e: string,
      metier: string,
      ville: string,
      tel: string,
    ) => {
      const lieu = [metier, ville].filter(Boolean).join(", ");
      const entreprise = e || "Une entreprise";
      const qui = c
        ? fonction && e
          ? `${c}, ${fonction} ${de(e)}`
          : `${c}, ${entreprise}`
        : entreprise;
      return `${qui}${lieu ? ` (${lieu})` : ""}${tel ? ` : ${tel}` : ""}.`;
    },
    garde: (l: string, rappel: string) =>
      l
        ? `L'entreprise est gardée pour vous jusqu'à ${l}.${rappel ? ` Un rappel part à ${rappel}.` : ""}`
        : "",
    sansClic: (l: string) =>
      l
        ? `Sans clic ${aHeure(l)}, Axion-IA.com appelle l'entreprise, sans commission pour vous sur elle.`
        : "Sans clic, Axion-IA.com appelle l'entreprise, sans commission pour vous sur elle.",
    bouton: "Ouvrir la demande",
    regle: "La règle en une page",
  },
  rappel: {
    objet: (e: string, l: string) =>
      l ? `${e} : gardée pour vous jusqu'à ${l}` : `${e} : gardée pour vous`,
    titre: "Une entreprise gardée pour vous",
    question: (c: string) =>
      c
        ? `Vous avez appelé ${c} ? Un clic suffit pour la réserver.`
        : "Un clic suffit pour la réserver.",
    garde: (l: string) => (l ? `Gardée pour vous jusqu'à ${l}.` : ""),
    bouton: "Ouvrir la demande",
  },
  reprise: {
    objet: (e: string) => `${e} : Axion-IA.com prend le relais`,
    titre: "Axion-IA.com prend le relais",
    pasDeClic: (l: string, e: string) =>
      `Pas de clic${l ? ` avant ${l}` : ""} : Axion-IA.com appelle ${e || "l'entreprise"}.`,
    commission: (d: string) =>
      d
        ? `Pas de commission sur cette entreprise, et elle n'est pas déclarable avant le ${d}.`
        : "Pas de commission sur cette entreprise.",
    probleme:
      "Un problème de notre côté vous a empêché de cliquer ? Répondez à cet e-mail aujourd'hui.",
    bouton: "Voir la demande",
  },
  creneau: {
    objet: (e: string, c: string) => (c ? `${e} : rappel souhaité ${c}` : `${e} : rappel souhaité`),
    titre: "Votre client a choisi un moment",
    prefere: (c: string, accord: "f" | "m" | undefined, quand: string) =>
      `${c || "Votre client"} préfère être ${accord === "f" ? "rappelée" : accord === "m" ? "rappelé" : "rappelé(e)"}${quand ? ` ${quand}` : ""}.`,
    reste: "L'entreprise reste réservée pour vous.",
    action:
      "Une fois le client rappelé, ou si personne ne répond, dites-le-nous dans votre espace.",
    bouton: "Ouvrir la demande",
  },
  derogation: {
    objet: (e: string) => `${e} vous est de nouveau réservée`,
    titre: "Entreprise de nouveau réservée",
    bonne: (e: string, d: string) =>
      `Bonne nouvelle : ${e || "l'entreprise"} vous est de nouveau réservée${d ? ` jusqu'au ${d}` : ""}.`,
    annulee: "La reprise de la demande est annulée. Vous pouvez la suivre dans votre espace.",
    bouton: "Ouvrir la demande",
  },
  annulee: {
    objet: (e: string) => `${e} : réservation annulée`,
    titre: "Réservation annulée",
    corps: (e: string) =>
      `La réservation ${e ? de(e) : "de l'entreprise"} est annulée : l'entreprise nous a indiqué ne pas avoir été contactée.`,
    article: (a: string) => `Cette décision s'appuie sur l'article ${a} de votre avenant.`,
    version: "Vous pouvez nous répondre à cet e-mail pour nous donner votre version.",
    bouton: "Voir la demande",
  },
  temoin: {
    objet: "Votre demande à Axion-IA.com",
    titre: "Votre demande à Axion-IA.com",
    note: (
      c: string,
      acc: "f" | "m" | undefined,
      accClient: "f" | "m" | undefined,
      quand: string,
    ) =>
      `${c ? `${c}, ${acc === "f" ? "collaboratrice" : "collaborateur"} Axion-IA.com,` : "Un collaborateur Axion-IA.com"} a noté vous avoir ${accClient === "f" ? "appelée" : accClient === "m" ? "appelé" : "appelé(e)"}${quand ? ` ${quand}` : ""}.`,
    rien: "Rien reçu ? Dites-le-nous, nous vous rappelons.",
    bouton: (accClient: "f" | "m" | undefined) =>
      `Je n'ai pas été ${accClient === "f" ? "appelée" : accClient === "m" ? "appelé" : "appelé(e)"}`,
  },
  message: {
    objet: (c: string) => `${c} a essayé de vous joindre`,
    titre: "On a essayé de vous joindre",
    essai: (c: string, acc: "f" | "m" | undefined) =>
      `${c ? `${c}, ${acc === "f" ? "collaboratrice" : "collaborateur"} Axion-IA.com,` : "Un collaborateur Axion-IA.com"} a essayé de vous joindre et vous a laissé un message.`,
    quand: (accClient: "f" | "m" | undefined) =>
      `Quand préférez-vous être ${accClient === "f" ? "rappelée" : accClient === "m" ? "rappelé" : "rappelé(e)"} ? Choisissez un moment, il suffit d'un clic.`,
    aucun: "Aucun message reçu ? Vous le dites depuis la même page.",
    bouton: "Choisir un moment",
  },
} as const;

/** « Bonjour Camille, » : sur la MÊME ligne que la première information (résumés de boîte de réception). */
function bonjour(p: Payload, locale: Locale): string {
  return salutation({ prenom: t(p.prenom, 80).split(/\s+/)[0] ?? "" }, locale);
}

type Props = { locale: Locale; payload: Record<string, unknown> };

const loc = (l: Locale) => (l === "fr" ? "fr" : "en");

function lirePayload(payload: Record<string, unknown>): Payload {
  const p = payload as Payload;
  const acc = (v: unknown): "f" | "m" | undefined => (v === "f" || v === "m" ? v : undefined);
  return { ...p, accord: acc(p.accord), accordCollaborateur: acc(p.accordCollaborateur) };
}

// ── 1. À l'arrivée de la demande ───────────────────────────────────────────────────────────────────────────────

export const apporteurGardeArriveeSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.arrivee.objet(
    t(payload["entreprise"], 120) || "Une entreprise",
    t(payload["limite"], 30),
  );

export function ApporteurGardeArriveeEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.arrivee;
  const href = lienDemande(p);
  const message = t(p.message, 300);
  return (
    <EmailLayout
      famille="B"
      preview={c.garde(t(p.limite, 30), t(p.rappelA, 30)) || c.sansClic("")}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>
        {c.contact(
          t(p.contact, 120),
          t(p.fonction, 60),
          t(p.entreprise, 120),
          t(p.metier, 60),
          t(p.villeEntreprise, 60),
          t(p.telephone, 40),
        )}
      </Text>
      {message ? <Text style={para}>{`« ${message} »`}</Text> : null}
      {c.garde(t(p.limite, 30), t(p.rappelA, 30)) ? (
        <Text style={para}>{c.garde(t(p.limite, 30), t(p.rappelA, 30))}</Text>
      ) : null}
      <Text style={para}>{c.sansClic(t(p.limite, 30))}</Text>
    </EmailLayout>
  );
}

// ── 2. Une heure avant ─────────────────────────────────────────────────────────────────────────────────────────

export const apporteurGardeRappelSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.rappel.objet(
    t(payload["entreprise"], 120) || "Une entreprise",
    t(payload["limite"], 30),
  );

export function ApporteurGardeRappelEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.rappel;
  const href = lienDemande(p);
  return (
    <EmailLayout
      famille="B"
      preview={c.garde(t(p.limite, 30)) || c.question("")}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>{c.question(t(p.contact, 120))}</Text>
      {c.garde(t(p.limite, 30)) ? <Text style={para}>{c.garde(t(p.limite, 30))}</Text> : null}
    </EmailLayout>
  );
}

// ── 3. Heure passée, sans clic ─────────────────────────────────────────────────────────────────────────────────

export const apporteurGardeRepriseSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.reprise.objet(t(payload["entreprise"], 120) || "Une entreprise");

export function ApporteurGardeRepriseEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.reprise;
  const href = lienDemande(p);
  const e = t(p.entreprise, 120);
  return (
    <EmailLayout
      famille="B"
      preview={c.commission(t(p.dateFin, 40))}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>{c.pasDeClic(t(p.limite, 30), e)}</Text>
      <Text style={para}>{c.commission(t(p.dateFin, 40))}</Text>
      <Text style={para}>{c.probleme}</Text>
    </EmailLayout>
  );
}

// ── 4. Le client a choisi un moment de rappel ─────────────────────────────────────────────────────────────────

export const apporteurGardeCreneauSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.creneau.objet(
    t(payload["entreprise"], 120) || "Une entreprise",
    t(payload["creneauCourt"], 60),
  );

export function ApporteurGardeCreneauEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.creneau;
  const href = lienDemande(p);
  return (
    <EmailLayout
      famille="B"
      preview={c.reste}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>{c.prefere(t(p.contact, 120), p.accord, t(p.creneauLong, 80))}</Text>
      <Text style={para}>{c.reste}</Text>
      <Text style={para}>{c.action}</Text>
    </EmailLayout>
  );
}

// ── 5. Dérogation de la Société ────────────────────────────────────────────────────────────────────────────────

export const apporteurGardeDerogationSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.derogation.objet(t(payload["entreprise"], 120) || "Une entreprise");

export function ApporteurGardeDerogationEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.derogation;
  const href = lienDemande(p);
  return (
    <EmailLayout
      famille="B"
      preview={c.annulee}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>{c.bonne(t(p.entreprise, 120), t(p.dateFin, 40))}</Text>
      <Text style={para}>{c.annulee}</Text>
    </EmailLayout>
  );
}

// ── 6. Réservation annulée (déclaration inexacte), ton neutre ─────────────────────────────────────────────────

export const apporteurGardeAnnuleeSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.annulee.objet(t(payload["entreprise"], 120) || "Une entreprise");

export function ApporteurGardeAnnuleeEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.annulee;
  const href = lienDemande(p);
  const article = t(p.article, 20);
  return (
    <EmailLayout
      famille="B"
      preview={c.version}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>{c.corps(t(p.entreprise, 120))}</Text>
      {article ? <Text style={para}>{c.article(article)}</Text> : null}
      <Text style={para}>{c.version}</Text>
    </EmailLayout>
  );
}

// ── 7. Client : le témoin, après « Je l'ai eu » ────────────────────────────────────────────────────────────────

export const clientGardeTemoinSubject = (): string => COPY_GARDE.temoin.objet;

export function ClientGardeTemoinEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.temoin;
  const href = lienClient(p);
  return (
    <EmailLayout
      famille="B"
      preview={c.rien}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="equipe"
      {...(href ? { cta: { label: c.bouton(p.accord), href }, ctaSecret: true } : {})}
    >
      <Text style={para}>
        {`${bonjour(p, locale)} ${c.note(t(p.collaborateur, 80), p.accordCollaborateur, p.accord, t(p.appelLe, 60))}`}
      </Text>
      <Text style={para}>{c.rien}</Text>
    </EmailLayout>
  );
}

// ── 8. Client : après « Pas de réponse, j'ai laissé un message » ───────────────────────────────────────────────

export const clientGardeMessageSubject = (_l: Locale, payload: Record<string, unknown>) =>
  COPY_GARDE.message.objet(t(payload["collaborateur"], 80) || "Votre collaborateur");

export function ClientGardeMessageEmail({ locale, payload }: Props) {
  const p = lirePayload(payload);
  const c = COPY_GARDE.message;
  const href = lienClient(p);
  return (
    <EmailLayout
      famille="B"
      preview={c.aucun}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="equipe"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      <Text style={para}>
        {`${bonjour(p, locale)} ${c.essai(t(p.collaborateur, 80), p.accordCollaborateur)}`}
      </Text>
      <Text style={para}>{c.quand(p.accord)}</Text>
      <Text style={para}>{c.aucun}</Text>
    </EmailLayout>
  );
}
