// E-mail au COLLABORATEUR — « Une entreprise a écrit depuis votre page » (pages des collaborateurs,
// bloc c, E4a : livré au worker avant son émetteur E4b).
//
// Deux variantes, un seul gabarit :
//   · `avecCoordonnees: true`  — l'entreprise est identifiée et disponible à la déclaration : le
//     message transmet sa demande et ses coordonnées, pour information ;
//   · `avecCoordonnees: false` — aucune coordonnée n'est transmise. Ni l'entreprise, ni la raison
//     précise ne sont révélées : AUCUN champ de coordonnées n'est rendu, même présent dans la charge.
//
// Aucun `gabaritRepli` (AGENTS.md, lot S3) : aucun gabarit ancien n'est vrai pour une demande reçue
// par la page d'un collaborateur. L'émetteur (E4b) n'est fusionné qu'une fois le worker en ligne sur
// un commit qui contient ce gabarit ; sinon un worker antérieur reporte le job 9 fois puis échoue.
//
// Le bouton « Déclarer cette entreprise » mène au lien d'espace que `envoyer()` pose dans la charge
// (`lienEspace`) : la charge ne porte pas de lien, et sans lien d'espace il n'y a pas de bouton. Ce
// lien est SIMPLE tant que l'écran des demandes (E9c) n'existe pas ; `demandeId` est déjà dans la charge
// pour l'ancre `…/demandes#<demandeId>` que E9c ajoutera. Le jeton ne sort jamais de son `href` exact
// (garde `famille-apporteur-habillage-commun.spec.tsx`).

import { Text } from "@react-email/components";

import { decryptPii } from "@/lib/pii-crypto";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  avecCoordonnees?: boolean;
  /** Déjà formaté en heure de Paris : « 5 décembre 2026 à 14 h 10 ». */
  recueLe?: string;
  demandeId?: string;
  rappelSouhaite?: boolean;
  entreprise?: string;
  siret?: string;
  contactNom?: string;
  contactTelephone?: string;
  contactEmail?: string;
  ville?: string;
  message?: string;
  /** « 15/12 » ; absent = pas d'avenant. */
  fenetreFin?: string;
  /**
   * DEM-1d, facultatif : fin de la fenêtre de rappel, déjà formatée heure de Paris
   * (« aujourd'hui à 14 h 05 », « demain à 11 h 30 », « lundi 14 décembre à 12 h 30 »).
   * Présent, la phrase de fenêtre remplace « Axion-IA.com lui répond et la rappelle. » ; absent,
   * texte inchangé. Un worker antérieur ignore le champ : rien de faux. Aucun émetteur à ce jour.
   */
  fenetreRappelFin?: string;
  lienEspace?: string;
  /**
   * Régime garde (lot L3), facultatif : heure limite déjà formatée (« 18 h 00 »). Présent, le texte annonce la garde
   * (sans clic à cette heure, Axion-IA.com appelle l'entreprise, sans commission) et remplace la fenêtre de 4 heures ;
   * les champs de coordonnées sont alors CHIFFRÉS dans la charge (jamais en clair dans Redis) et déchiffrés ici.
   */
  gardeJusqu?: string;
  /**
   * Régime garde, facultatif : la demande est déjà reprise par Axion-IA.com (entreprise bloquée, apporteur absent, ou
   * doublon). « Informé sans boutons » : ni heure limite, ni fenêtre de 4 h. Coordonnées chiffrées comme pour `gardeJusqu`.
   */
  repriseGarde?: boolean;
  /**
   * Régime garde, facultatif : pourquoi la demande est « informée sans boutons ». « doublon » = la même entreprise a de
   * nouveau écrit (déjà offerte ou réservée pour cet apporteur) ; « occupee » (ou absent) = l'entreprise est occupée par
   * un autre. Aucun des deux textes ne parle de prise en charge par la Société.
   */
  repriseMotif?: "doublon" | "occupee";
}

/**
 * Texte de l'e-mail n° 1 de l'offre de priorité (`demandes-garde/emails.md`, version du 17/12/2026, corrigée par le
 * verdict final G2 et G4) : AUCUNE coordonnée du client avant l'acceptation, et la caducité est la prise en charge
 * ordinaire de l'article 3.5, « pas une pénalité ».
 */
const COPY_DEMANDE_VIA_PAGE_GARDE = {
  intro: (entreprise: string, ville: string, quand: string) =>
    `${entreprise || "Une entreprise"}${ville ? ` (${ville})` : ""} a écrit à Axion-IA.com depuis votre page${quand ? `, le ${quand}` : ""}.`,
  rappelOui: "Cette entreprise a accepté d'être rappelée.",
  rappelNon: "Cette entreprise n'a pas demandé à être rappelée par téléphone.",
  offre: () =>
    `Vous pouvez prendre cette demande avant qu'Axion-IA.com ne la reprenne. Si vous ne la prenez pas, Axion-IA.com s'en occupe ; ce n'est pas une pénalité.`,
  bouton: "Ouvrir la demande",
  repriseDoublon:
    "Cette entreprise vous a de nouveau écrit depuis votre page. C'est la même offre que la précédente : elle est déjà offerte ou réservée pour vous, vous n'avez rien de plus à faire.",
  repriseOccupee:
    "Cette entreprise n'est pas disponible pour vous. Cela n'a aucune conséquence pour vous et ne touche pas vos autres entreprises.",
} as const;

/** Chiffré (`enc:v1:`) ou, pour une charge d'avant, en clair : jamais d'erreur au rendu. */
function lire(v: unknown): string {
  if (typeof v !== "string") return "";
  try {
    return decryptPii(v) ?? "";
  } catch {
    return "";
  }
}

/** Jamais d'heure dans le texte : « aujourd'hui à 14 h 05 » devient « aujourd'hui » ; « lundi 14 décembre à 12 h 30 », « le lundi 14 décembre ». */
function jourSansHeure(fin: string): string {
  const jour = fin.replace(/ à \d{1,2} h( \d{2})?$/, "").trim();
  if (!jour) return "dès maintenant";
  return /^(aujourd'hui|demain)$/i.test(jour) ? `d'ici ${jour}` : `d'ici le ${jour}`;
}

/** Phrase de la fenêtre de rappel (DEM-1d) : une offre, jamais une obligation. */
const COPY_DEMANDE_VIA_PAGE_FENETRE = {
  phrase: (fin: string) =>
    `Si vous le souhaitez, vous pouvez rappeler ce client vous-même ${jourSansHeure(fin)}, puis l'indiquer d'un clic dans votre espace (« J'ai rappelé le client »). Ensuite, Axion-IA.com le rappelle.`,
} as const;

export const COPY_DEMANDE_VIA_PAGE = {
  subject: "Une entreprise a écrit depuis votre page",
  title: "Une entreprise a écrit depuis votre page",
  preview: "Cette information ne vous demande rien.",
  avec: {
    intro: (entreprise: string, quand: string, rappelFin = "") =>
      `${entreprise || "Une entreprise"} a écrit à Axion-IA.com depuis votre page${quand ? `, le ${quand}` : ""}. ${
        rappelFin
          ? COPY_DEMANDE_VIA_PAGE_FENETRE.phrase(rappelFin)
          : "Axion-IA.com lui répond et la rappelle."
      } Cette information ne vous demande rien.`,
    titreDemande: "Sa demande",
    entreprise: (e: string, siret: string) =>
      `Entreprise : ${e}${siret ? ` (SIRET ${siret})` : ""}`,
    contact: (v: string) => `Contact : ${v}`,
    telephone: (v: string) => `Téléphone : ${v}`,
    email: (v: string) => `E-mail : ${v}`,
    ville: (v: string) => `Ville : ${v}`,
    rappel: "Souhaite, si possible, être rappelé par vous : oui",
    message: (v: string) => `Message : « ${v} »`,
    avecAvenant: (fin: string) =>
      `Si vous joignez cette entreprise, vous pouvez la déclarer depuis votre espace jusqu'au ${fin} : une visio fixée pendant ce délai et tenue après votre déclaration comptera alors pour vous.`,
    sansAvenant:
      "Si vous joignez cette entreprise, vous pouvez la déclarer depuis votre espace ; les règles habituelles de votre contrat s'appliquent.",
    bouton: "Déclarer cette entreprise (facultatif)",
    libre:
      "Vous êtes libre d'y donner suite. Axion-IA.com rappelle l'entreprise. L'offre, les prix et les délais se discutent avec Axion-IA.com.",
    fins: "Ces coordonnées vous sont transmises pour les seules fins de votre contrat (article 7.7) ; elles sont à effacer à la fin de celui-ci.",
  },
  sans: {
    intro: (quand: string) =>
      `Une demande est arrivée depuis votre page${quand ? `, le ${quand}` : ""}. Axion-IA.com s'en occupe. Cette information ne vous demande rien.`,
    explication:
      "Les coordonnées ne sont transmises que pour une entreprise identifiée par son numéro SIRET et disponible à la déclaration. Ce n'est pas le cas de cette demande : elle ne vous est donc pas transmise en détail.",
  },
} as const;

export const apporteurDemandeViaPageSubject = (): string => COPY_DEMANDE_VIA_PAGE.subject;

function txt(v: unknown, max = 300): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

const texteReprise = (p: Payload): string =>
  p.repriseMotif === "doublon"
    ? COPY_DEMANDE_VIA_PAGE_GARDE.repriseDoublon
    : COPY_DEMANDE_VIA_PAGE_GARDE.repriseOccupee;

export function ApporteurDemandeViaPageEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_DEMANDE_VIA_PAGE;
  const quand = txt(p.recueLe, 80);
  const salut = salutation({ prenom: txt(p.prenom, 80).split(/\s+/)[0] ?? "" }, locale);
  const avec = p.avecCoordonnees === true;

  if (!avec) {
    return (
      <EmailLayout
        famille="B"
        preview={c.preview}
        title={c.title}
        locale={locale === "fr" ? "fr" : "en"}
        sansReseauxSociaux
        signature="fondateur-court"
      >
        <Text style={para}>{salut}</Text>
        <Text style={para}>{c.sans.intro(quand)}</Text>
        <Text style={para}>{p.repriseGarde === true ? texteReprise(p) : c.sans.explication}</Text>
      </EmailLayout>
    );
  }

  const entreprise = txt(p.entreprise);
  const siret = txt(p.siret, 40);
  const garde = txt(p.gardeJusqu, 80);
  const repris = p.repriseGarde === true && !garde;
  // Sous l'offre de priorité (garde ou reprise), aucune coordonnée n'est rendue, même présente dans une charge
  // ancienne : elles ne viennent qu'après l'acceptation.
  const sousOffre = Boolean(garde) || repris;
  const contact = sousOffre ? "" : txt(lire(p.contactNom));
  const telephone = sousOffre ? "" : txt(lire(p.contactTelephone), 40);
  const email = sousOffre ? "" : txt(lire(p.contactEmail));
  const ville = txt(p.ville);
  const message = sousOffre ? "" : txt(lire(p.message), 2000);
  const fin = txt(p.fenetreFin, 20);
  const rappelFin = txt(p.fenetreRappelFin, 80);
  const href = txt(p.lienEspace, 600);

  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href && !repris
        ? {
            cta: { label: garde ? COPY_DEMANDE_VIA_PAGE_GARDE.bouton : c.avec.bouton, href },
            ctaSecret: true,
          }
        : {})}
    >
      <Text style={para}>
        {garde || repris
          ? `${salut} ${COPY_DEMANDE_VIA_PAGE_GARDE.intro(entreprise, ville, quand)}`
          : `${salut} ${c.avec.intro(entreprise, quand, rappelFin)}`}
      </Text>
      {sousOffre ? null : (
        <>
          <Text style={{ ...para, fontWeight: 600 }}>{c.avec.titreDemande}</Text>
          {entreprise ? <Text style={para}>{c.avec.entreprise(entreprise, siret)}</Text> : null}
          {contact ? <Text style={para}>{c.avec.contact(contact)}</Text> : null}
          {telephone ? <Text style={para}>{c.avec.telephone(telephone)}</Text> : null}
          {email ? <Text style={para}>{c.avec.email(email)}</Text> : null}
          {ville ? <Text style={para}>{c.avec.ville(ville)}</Text> : null}
          {p.rappelSouhaite === true ? <Text style={para}>{c.avec.rappel}</Text> : null}
          {message ? <Text style={para}>{c.avec.message(message)}</Text> : null}
        </>
      )}
      {garde ? (
        <>
          <Text style={para}>
            {p.rappelSouhaite === true
              ? COPY_DEMANDE_VIA_PAGE_GARDE.rappelOui
              : COPY_DEMANDE_VIA_PAGE_GARDE.rappelNon}
          </Text>
          <Text style={para}>{COPY_DEMANDE_VIA_PAGE_GARDE.offre()}</Text>
        </>
      ) : repris ? (
        <Text style={para}>{texteReprise(p)}</Text>
      ) : (
        <Text style={para}>{fin ? c.avec.avecAvenant(fin) : c.avec.sansAvenant}</Text>
      )}
      {sousOffre ? null : (
        <>
          <Text style={para}>{c.avec.libre}</Text>
          <Text style={para}>{c.avec.fins}</Text>
        </>
      )}
    </EmailLayout>
  );
}
