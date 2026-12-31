// Les onze e-mails de la règle « appel réel » (lot S3, chantier e-mails). Émis par
// `server/equipe/demandes/emetteurs-appel.ts` ; A2, A10a et A10b sont derrière `equipe.e_mails_demande_appel` (éteint par
// défaut), A8 derrière `equipe.e_mail_reponse_client` (éteint par défaut), et aucun écran n'appelle encore A10a.
//
//   À l'apporteur (10) : A1 offre ouverte, A2 fin d'offre, A3 coordonnées, A5 rappeler, A6 délai fini,
//                        A7 réservée, A8 réponse du client, A9 attribuée, A10a question, A10b décision.
//   Au client (1)      : C2 « nous avons essayé de vous joindre ».
//
// Règles tenues ici, verrouillées par `__tests__/demande-appel.spec.tsx` :
//   · textes de la fiche, corrigés le 24/12/2026 ; « Axion-IA.com » toujours en entier ; vouvoiement ;
//   · AUCUNE coordonnée du client dans A1 à A9 (la charge n'en porte aucune et le gabarit n'en lit aucune) ;
//   · l'apporteur : « Bonjour Prénom, » (habillage commun, `famille-apporteur.ts`) ; chez le client, son prénom seul ;
//   · champs facultatifs absents : omis proprement (jamais « undefined », parenthèses vides ni double espace) ;
//   · valeurs saisies : bornées, sans saut de ligne ; l'échappement HTML est celui de React ;
//   · charge inconnue ou ancienne (pas de `v: 1`, entreprise ou heure limite absente) : le rendu ÉCHOUE franchement.
//     Aucun `gabaritRepli` (AGENTS.md, lot S3) : aucun gabarit ancien n'est vrai pour ces messages. Le worker S3
//     doit être en ligne AVANT le premier émetteur ; un worker antérieur reporte le job 9 fois puis échoue.
//
// Les heures arrivent DÉJÀ en heure de Paris, écrites en clair par l'émetteur (« jeudi 17 décembre à 18 h 00 ») ;
// le gabarit ne calcule rien.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import {
  NOM_APPEL_CLIENT_ESSAI,
  NOM_APPEL_DECISION_DECLARATION,
  NOM_APPEL_QUESTION_DECLARATION,
  NOMS_APPEL_APPORTEUR,
  VERSION_CHARGE_APPEL,
} from "./demande-appel-noms";
import type { Locale } from "../../../../prisma/generated/client";

const para = emailStyles.paragraphStyle;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Texte borné, sur une ligne : une charge n'est jamais crue. */
export function borne(v: unknown, max = 200): string {
  return typeof v === "string"
    ? v
        .replace(/[\r\n\t]+/g, " ")
        .replace(/ {2,}/g, " ")
        .trim()
        .slice(0, max)
    : "";
}

/** « d'Atelier » / « de Maison » : l'élision se décide ici, pas dans la charge. */
export function de(nom: string): string {
  return /^[aeiouyhàâäéèêëîïôöùûüœ]/i.test(nom) ? `d'${nom}` : `de ${nom}`;
}

/** Ajoute le point final d'une phrase, sans doubler une ponctuation déjà là. */
function finPhrase(s: string): string {
  return /[.!?…]$/.test(s) ? s : `${s}.`;
}

/** Ce que l'émetteur écrit quand la demande ne porte aucun nom d'entreprise (`emetteurs-appel.ts`). */
const SANS_NOM = "Une entreprise";

/** Au milieu d'une phrase : jamais « L'offre pour Une entreprise ». */
function nommee(e: string): string {
  return e === SANS_NOM ? "cette entreprise" : e;
}

/** En tête de phrase ou d'objet. */
function sujet(e: string): string {
  return e === SANS_NOM ? "Cette entreprise" : e;
}

function echec(gabarit: string, motif: string): never {
  throw new Error(`gabarit « ${gabarit} » : charge inconnue ou ancienne (${motif})`);
}

/** La charge doit porter la version que ce gabarit sait lire. Sinon : échec franc, pas de repli. */
function verifierVersion(gabarit: string, payload: Record<string, unknown>): void {
  if (payload["v"] !== VERSION_CHARGE_APPEL) echec(gabarit, "version absente ou différente");
}

function requis(gabarit: string, payload: Record<string, unknown>, cle: string, max = 200): string {
  const v = borne(payload[cle], max);
  if (!v) echec(gabarit, `champ « ${cle} » absent`);
  return v;
}

/** Libellé du bouton des e-mails qui renvoient à une demande sans avoir de libellé propre. */
const BOUTON_DEMANDE = "Ouvrir la demande";

/** Le bouton facultatif : rien sans lien (charge ancienne). */
function boutonDemande(payload: Record<string, unknown>): { label: string; href: string } | null {
  const href = lienDemande(payload);
  return href ? { label: BOUTON_DEMANDE, href } : null;
}

/** Le bouton : la page « Demandes reçues » de l'espace, ancrée sur la demande. Jamais un autre hôte qu'https. */
function lienDemande(payload: Record<string, unknown>): string {
  const base = borne(payload["lienEspace"], 600);
  if (!/^https:\/\//.test(base)) return "";
  const id = borne(payload["demandeId"], 64);
  const page = `${base.replace(/\/+$/, "")}/demandes`;
  return UUID.test(id) ? `${page}#demande-${id}` : page;
}

const loc = (l: Locale) => (l === "fr" ? "fr" : "en");

type Props = { locale: Locale; payload: Record<string, unknown> };

/** Le pied commun à tous les e-mails de l'apporteur. */
export const PIED_APPORTEUR =
  "Vous retrouvez vos demandes dans votre espace, à la page « Demandes reçues ».";

export const COPY_APPEL = {
  offre: {
    objet: (e: string, l: string) => `${e} a écrit : vous pouvez prendre cette demande d'ici ${l}`,
    titre: "Une entreprise a écrit",
    preview: "Sans suite de votre part, Axion-IA.com s'en occupe ; ce n'est pas une sanction.",
    accepte: (e: string, lieu: string) =>
      `${e}${lieu ? ` (${lieu})` : ""} a accepté d'être rappelée.`,
    // Sans accord de rappel (case non cochée, ou charge sans le champ) : jamais « a accepté ».
    sansAccord: (e: string, lieu: string) =>
      `${e}${lieu ? ` (${lieu})` : ""} n'a pas demandé à être rappelée par téléphone.`,
    jusqua: (l: string) => `Vous pouvez prendre cette demande d'ici ${l}.`,
    sinon: "Si vous ne la prenez pas, Axion-IA.com s'en occupe ; ce n'est pas une sanction.",
    bouton: "Ouvrir la demande",
  },
  rappelOffre: {
    objet: (e: string, l: string) => `L'offre pour ${nommee(e)} se termine ${l}`,
    titre: "Une offre se termine",
    preview: "Vous pouvez la prendre ou la laisser passer.",
    corps: (e: string, l: string) =>
      `Vous avez choisi de recevoir un rappel. L'offre pour ${nommee(e)} se termine ${l}. Vous pouvez la prendre ou la laisser passer.`,
  },
  coordonnees: {
    objet: (e: string) => `Coordonnées ${de(nommee(e))}`,
    titre: "Coordonnées de l'entreprise",
    preview: "Ses coordonnées vous attendent dans votre espace.",
    corps: (e: string, l: string) =>
      `Vous avez pris la demande ${de(nommee(e))}. Ses coordonnées sont dans votre espace. Vous pouvez l'appeler d'ici ${l}, puis noter ce qui s'est dit. L'entreprise vous est réservée quand vous déclarez lui avoir parlé.`,
    bouton: "Voir les coordonnées",
  },
  rappeler: {
    objet: (e: string, l: string) => `${sujet(e)} : vous pouvez rappeler d'ici ${l}`,
    titre: "Vous pouvez rappeler",
    preview: "Ensuite, Axion-IA.com s'en occupe ; ce n'est pas une sanction.",
    corps: (e: string, l: string) =>
      `Vous avez noté un essai sans réponse. Vous pouvez rappeler ${nommee(e)} d'ici ${l}. Ensuite, Axion-IA.com s'en occupe ; ce n'est pas une sanction.`,
  },
  delaiFini: {
    objet: (e: string) => `Axion-IA.com s'occupe ${de(nommee(e))}`,
    titre: "Axion-IA.com s'occupe de la demande",
    preview: "Ce n'est pas une sanction ; vos autres entreprises ne sont pas touchées.",
    corps: (e: string) =>
      `Le délai pour ${nommee(e)} est terminé. Axion-IA.com s'occupe de la demande. Ce n'est pas une sanction, et vos autres entreprises ne sont pas touchées. Vous aviez parlé au client à temps ? Répondez à cet e-mail.`,
  },
  reservee: {
    objet: (e: string, d: string) => `${sujet(e)} vous est réservée jusqu'au ${d}`,
    titre: "Entreprise réservée",
    preview: "Votre appel est noté ; l'entreprise vous est réservée.",
    appel: (quand: string) => `Votre appel du ${quand} est noté.`,
    corps: (e: string, d: string) => `${sujet(e)} vous est réservée jusqu'au ${d}.`,
  },
  reponse: {
    objet: (e: string) => `${sujet(e)} vous a répondu`,
    titre: "L'entreprise a répondu",
    preview: "Sa réponse vous attend dans votre espace.",
    corps: (e: string) =>
      `${sujet(e)} a répondu à notre message. Lisez la réponse dans votre espace.`,
  },
  attribuee: {
    objet: (e: string) => `${sujet(e)} vous est attribuée`,
    titre: "Entreprise attribuée",
    preview: "Axion-IA.com vous a confié cette demande : elle est dans votre espace.",
    corps: (e: string) =>
      `Axion-IA.com vous a attribué ${nommee(e)}. Retrouvez-la dans votre espace.`,
  },
  question: {
    objet: "Une question sur l'appel que vous avez noté",
    titre: "Une question sur l'appel que vous avez noté",
    preview: "Répondez à cet e-mail.",
    corps: (date: string, q: string) =>
      `Nous avons une question sur l'appel que vous avez noté${date ? ` le ${date}` : ""} : ${finPhrase(q)} Répondez à cet e-mail.`,
  },
  decision: {
    objet: "Notre réponse sur l'appel que vous avez noté",
    titre: "Notre réponse sur l'appel que vous avez noté",
    preview: "Pas d'accord ? Écrivez-nous ; réponse sous 30 jours.",
    corps: (decision: string, motif: string) =>
      `Notre réponse : ${finPhrase(decision)} Pourquoi : ${finPhrase(motif)} Vous n'êtes pas d'accord ? Écrivez-nous en répondant à cet e-mail ; nous vous répondons sous 30 jours.`,
  },
  client: {
    objet: "Nous avons essayé de vous joindre",
    titre: "Nous avons essayé de vous joindre",
    preview: "Répondez à cet e-mail avec le moment qui vous convient.",
    bonjour: "Bonjour,",
    essai: (prenom: string) =>
      `au sujet de votre demande, ${prenom ? `${prenom}, de l'équipe Axion-IA.com,` : "un membre de l'équipe Axion-IA.com"} a essayé de vous joindre.`,
    reponse: "Répondez à cet e-mail avec le moment qui vous convient.",
  },
} as const;

/** Le cadre commun des e-mails de l'apporteur : salutation, un seul bouton facultatif, le pied commun. */
function CadreApporteur(props: {
  locale: Locale;
  preview: string;
  titre: string;
  /** La charge : seul `prenom` (facultatif) est lu ici. */
  payload: Record<string, unknown>;
  /** La première phrase : la salutation y est collée, l'habillage apporteur la sépare. */
  premier: string;
  bouton?: { label: string; href: string } | null;
  children?: React.ReactNode;
}) {
  const { bouton } = props;
  return (
    <EmailLayout
      famille="B"
      preview={props.preview}
      title={props.titre}
      locale={loc(props.locale)}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(bouton ? { cta: { label: bouton.label, href: bouton.href }, ctaSecret: true } : {})}
    >
      <Text style={para}>
        {`${salutation({ prenom: borne(props.payload["prenom"], 80) }, props.locale)} ${props.premier}`}
      </Text>
      {props.children}
      <Text style={para}>{PIED_APPORTEUR}</Text>
    </EmailLayout>
  );
}

// ── A1 — l'offre s'ouvre ──────────────────────────────────────────────────────────────────────────────────────

export const demandeAppelOffreSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.offre;
  verifierVersion(g, p);
  return COPY_APPEL.offre.objet(requis(g, p, "entreprise", 120), requis(g, p, "limite", 60));
};

export function DemandeAppelOffreEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.offre;
  verifierVersion(g, payload);
  const c = COPY_APPEL.offre;
  const e = requis(g, payload, "entreprise", 120);
  const limite = requis(g, payload, "limite", 60);
  const lieu = [borne(payload["secteur"], 80), borne(payload["departement"], 60)]
    .filter(Boolean)
    .join(", ");
  // Le besoin libre du client n'est JAMAIS repris ici : il part avant la prise de la demande et peut porter un
  // numéro ou une adresse. Un éventuel champ `besoin` dans une charge est ignoré.
  const href = lienDemande(payload);
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      premier={payload["rappelSouhaite"] === true ? c.accepte(e, lieu) : c.sansAccord(e, lieu)}
      bouton={href ? { label: c.bouton, href } : null}
    >
      <Text style={para}>{c.jusqua(limite)}</Text>
      <Text style={para}>{c.sinon}</Text>
    </CadreApporteur>
  );
}

// ── A2 — l'offre se termine ───────────────────────────────────────────────────────────────────────────────────

export const demandeAppelRappelOffreSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.rappelOffre;
  verifierVersion(g, p);
  return COPY_APPEL.rappelOffre.objet(requis(g, p, "entreprise", 120), requis(g, p, "limite", 60));
};

export function DemandeAppelRappelOffreEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.rappelOffre;
  verifierVersion(g, payload);
  const c = COPY_APPEL.rappelOffre;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "entreprise", 120), requis(g, payload, "limite", 60))}
    />
  );
}

// ── A3 — les coordonnées sont dans l'espace ───────────────────────────────────────────────────────────────────

export const demandeAppelCoordonneesSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.coordonnees;
  verifierVersion(g, p);
  return COPY_APPEL.coordonnees.objet(requis(g, p, "entreprise", 120));
};

export function DemandeAppelCoordonneesEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.coordonnees;
  verifierVersion(g, payload);
  const c = COPY_APPEL.coordonnees;
  const href = lienDemande(payload);
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      premier={c.corps(requis(g, payload, "entreprise", 120), requis(g, payload, "limite", 60))}
      bouton={href ? { label: c.bouton, href } : null}
    />
  );
}

// ── A5 — on peut rappeler ─────────────────────────────────────────────────────────────────────────────────────

export const demandeAppelRappelerSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.rappeler;
  verifierVersion(g, p);
  return COPY_APPEL.rappeler.objet(requis(g, p, "entreprise", 120), requis(g, p, "limite", 60));
};

export function DemandeAppelRappelerEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.rappeler;
  verifierVersion(g, payload);
  const c = COPY_APPEL.rappeler;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "entreprise", 120), requis(g, payload, "limite", 60))}
    />
  );
}

// ── A6 — le délai est fini ────────────────────────────────────────────────────────────────────────────────────

export const demandeAppelDelaiFiniSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.delaiFini;
  verifierVersion(g, p);
  return COPY_APPEL.delaiFini.objet(requis(g, p, "entreprise", 120));
};

export function DemandeAppelDelaiFiniEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.delaiFini;
  verifierVersion(g, payload);
  const c = COPY_APPEL.delaiFini;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "entreprise", 120))}
    />
  );
}

// ── A7 — l'entreprise est réservée ────────────────────────────────────────────────────────────────────────────

export const demandeAppelReserveeSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.reservee;
  verifierVersion(g, p);
  return COPY_APPEL.reservee.objet(requis(g, p, "entreprise", 120), requis(g, p, "dateFin", 60));
};

export function DemandeAppelReserveeEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.reservee;
  verifierVersion(g, payload);
  const c = COPY_APPEL.reservee;
  const appelLe = borne(payload["appelLe"], 80);
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={`${appelLe ? `${c.appel(appelLe)} ` : ""}${c.corps(requis(g, payload, "entreprise", 120), requis(g, payload, "dateFin", 60))}`}
    />
  );
}

// ── A8 — le client a répondu (`equipe.e_mail_reponse_client`) ─────────────────────────────────────────────────────────────────────────────────

export const demandeAppelReponseSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.reponse;
  verifierVersion(g, p);
  return COPY_APPEL.reponse.objet(requis(g, p, "entreprise", 120));
};

export function DemandeAppelReponseEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.reponse;
  verifierVersion(g, payload);
  const c = COPY_APPEL.reponse;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "entreprise", 120))}
    />
  );
}

// ── A9 — Axion-IA.com attribue l'entreprise ───────────────────────────────────────────────────────────────────

export const demandeAppelAttribueeSubject = (_l: Locale, p: Record<string, unknown>): string => {
  const g = NOMS_APPEL_APPORTEUR.attribuee;
  verifierVersion(g, p);
  return COPY_APPEL.attribuee.objet(requis(g, p, "entreprise", 120));
};

export function DemandeAppelAttribueeEmail({ locale, payload }: Props) {
  const g = NOMS_APPEL_APPORTEUR.attribuee;
  verifierVersion(g, payload);
  const c = COPY_APPEL.attribuee;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "entreprise", 120))}
    />
  );
}

// ── A10a — une question sur la déclaration ────────────────────────────────────────────────────────────────────

export const demandeAppelQuestionDeclarationSubject = (): string => COPY_APPEL.question.objet;

export function DemandeAppelQuestionDeclarationEmail({ locale, payload }: Props) {
  const g = NOM_APPEL_QUESTION_DECLARATION;
  verifierVersion(g, payload);
  const c = COPY_APPEL.question;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(borne(payload["dateDeclaration"], 60), requis(g, payload, "question", 500))}
    />
  );
}

// ── A10b — la décision sur la déclaration ─────────────────────────────────────────────────────────────────────

export const demandeAppelDecisionDeclarationSubject = (): string => COPY_APPEL.decision.objet;

export function DemandeAppelDecisionDeclarationEmail({ locale, payload }: Props) {
  const g = NOM_APPEL_DECISION_DECLARATION;
  verifierVersion(g, payload);
  const c = COPY_APPEL.decision;
  return (
    <CadreApporteur
      locale={locale}
      payload={payload}
      preview={c.preview}
      titre={c.titre}
      bouton={boutonDemande(payload)}
      premier={c.corps(requis(g, payload, "decision", 300), requis(g, payload, "motif", 500))}
    />
  );
}

// ── C2 — au client : « nous avons essayé de vous joindre » ────────────────────────────────────────────────────

export const demandeAppelClientEssaiSubject = (): string => COPY_APPEL.client.objet;

export function DemandeAppelClientEssaiEmail({ locale, payload }: Props) {
  verifierVersion(NOM_APPEL_CLIENT_ESSAI, payload);
  const c = COPY_APPEL.client;
  // Famille B : le pied porte le lien d'opposition. Aucune adresse, aucun numéro, aucun nom d'entreprise.
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.titre}
      locale={loc(locale)}
      sansReseauxSociaux
      signature="equipe"
    >
      <Text style={para}>{`${c.bonjour} ${c.essai(borne(payload["collaborateur"], 80))}`}</Text>
      <Text style={para}>{c.reponse}</Text>
    </EmailLayout>
  );
}
