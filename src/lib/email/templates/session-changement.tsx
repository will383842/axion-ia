// E-mails « la session a changé » (L5d, temps 1) : un fichier, deux noms —
// `session-changement-stagiaire` et `session-changement-entreprise`.
// Émis par le seul bouton « Prévenir les inscrits » (`session-prevenir-inscrits.ts`), à valider.
//
// 🔴 `cas` absent ou inconnu : le rendu ÉCHOUE. Annoncer une annulation pour un report (ou
// l'inverse) est pire que ne rien envoyer. Même règle pour une modification sans changement connu.
//
// ⛔ Jamais le motif saisi (texte libre, peut nommer quelqu'un) : la charge n'a aucun champ pour
// lui. Jamais de lien de visio, ni de promesse sur un remboursement. Seule la variante entreprise
// cite des stagiaires : ceux de la charge, que l'émetteur limite à cette entreprise.

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import { ouvertureSaluee } from "../salutation";
import { objetCompose } from "../objet-email";
import type { Locale } from "../../../../prisma/generated/client";

export type CasChangementSession = "annulation" | "report" | "modification";
export type ChangementSession = "dates" | "lieu" | "formateur";

interface Payload {
  cas?: CasChangementSession;
  /** Lu pour `modification` seulement. */
  changements?: ChangementSession[];
  titreFormation?: string;
  /** Les dates d'aujourd'hui (pour un report : les nouvelles), déjà formatées. */
  dateDebut?: string;
  dateFin?: string;
  /** Les dates annoncées avant le changement. */
  ancienneDateDebut?: string;
  ancienneDateFin?: string;
  lieu?: string;
  formateurNom?: string;
  /** Variante entreprise : les stagiaires de CETTE entreprise. */
  stagiaires?: string[];
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
  // Lus par le filet du départ (`relecture-au-depart.ts`), jamais affichés.
  sessionId?: string;
  inscriptions?: string[];
  entrepriseId?: string;
  etat?: string;
}

const CHANGEMENTS: readonly string[] = ["dates", "lieu", "formateur"];

const OBJETS: Readonly<Record<CasChangementSession, string>> = {
  annulation: "Formation annulée —",
  report: "Formation reportée —",
  modification: "Formation modifiée —",
};

const TITRES: Readonly<Record<CasChangementSession, string>> = {
  annulation: "La formation est annulée",
  report: "La formation est reportée",
  modification: "La formation a changé",
};

const APERCUS: Readonly<Record<CasChangementSession, string>> = {
  annulation: "Votre session n'aura pas lieu.",
  report: "Votre session change de dates.",
  modification: "Des informations sur votre session ont été mises à jour.",
};

function casDe(p: Payload): CasChangementSession {
  if (p.cas !== "annulation" && p.cas !== "report" && p.cas !== "modification") {
    throw new Error("e-mail de changement de session : « cas » absent ou inconnu");
  }
  return p.cas;
}

function changementsDe(p: Payload): ReadonlySet<ChangementSession> {
  const liste = Array.isArray(p.changements) ? p.changements : [];
  if (liste.length === 0 || liste.some((c) => !CHANGEMENTS.includes(c))) {
    throw new Error("e-mail de changement de session : « changements » absent ou inconnu");
  }
  return new Set(liste);
}

/** « le 3 » ou « du 3 au 4 » ; `null` sans date de début. */
function periode(debut: string | undefined, fin: string | undefined): string | null {
  if (!debut) return null;
  return !fin || fin === debut ? `le ${debut}` : `du ${debut} au ${fin}`;
}

/** Schéma, `www.`, ou nom de domaine suivi d'un chemin (« meet.google.com/abc »). */
const ADRESSE_WEB = /:\/\/|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\//i;

const memesDates = (periodeActuelle: string): string =>
  `Les journées ou les horaires ont changé. Elle a toujours lieu ${periodeActuelle}.`;

function phrases(p: Payload, cas: CasChangementSession): string[] {
  const nouvelle = periode(p.dateDebut, p.dateFin);
  const ancienne = periode(p.ancienneDateDebut, p.ancienneDateFin);
  if (cas === "annulation") {
    const prevue = ancienne ?? nouvelle;
    return prevue ? [`Elle était prévue ${prevue}.`] : [];
  }
  if (cas === "report") {
    // Un report crée toujours une session datée : sans date, la charge est fausse.
    if (nouvelle === null) {
      throw new Error("e-mail de changement de session : « dateDebut » absent d'un report");
    }
    if (ancienne === nouvelle) return [memesDates(nouvelle)];
    return [...(ancienne ? [`Elle était prévue ${ancienne}.`] : []), `Elle aura lieu ${nouvelle}.`];
  }
  const changements = changementsDe(p);
  const lignes: string[] = [];
  if (changements.has("dates")) {
    if (ancienne !== null && ancienne === nouvelle) {
      lignes.push(memesDates(ancienne));
    } else {
      lignes.push(nouvelle ? `Elle aura lieu ${nouvelle}.` : "Les dates ont changé.");
      if (ancienne) lignes.push(`Elle était prévue ${ancienne}.`);
    }
  }
  if (changements.has("lieu")) {
    // Une adresse web ici serait un lien de visio : on dit seulement que le lieu a changé.
    const saisi = p.lieu?.trim();
    const lieu = saisi && !ADRESSE_WEB.test(saisi) ? saisi : null;
    lignes.push(lieu ? `Nouveau lieu : ${lieu}.` : "Le lieu a changé.");
  }
  if (changements.has("formateur")) {
    const nom = p.formateurNom?.trim();
    lignes.push(nom ? `Elle sera animée par ${nom}.` : "La formation change de formateur.");
  }
  return lignes;
}

const enumerer = (noms: readonly string[]): string =>
  noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : (noms[0] ?? "");

export const sessionChangementSubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string => {
  const p = payload as Payload;
  return objetCompose(OBJETS[casDe(p)], p.titreFormation ?? "votre session");
};

function SessionChangementEmail({
  locale,
  payload,
  entreprise,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
  entreprise: boolean;
}) {
  const p = payload as Payload;
  const cas = casDe(p);
  const formation = p.titreFormation ? `La formation « ${p.titreFormation} »` : "Votre formation";
  const etat = {
    annulation: "est annulée",
    report: "est reportée",
    modification: "a changé",
  }[cas];
  const stagiaires = entreprise ? (p.stagiaires ?? []) : [];
  return (
    <EmailLayout
      famille="B"
      preview={APERCUS[cas]}
      title={TITRES[cas]}
      ouverture={ouvertureSaluee(
        { civilite: p.civilite, prenom: p.prenom, nomFamille: p.nomFamille },
        `${formation} ${etat}.`,
      )}
      locale={locale}
    >
      {phrases(p, cas).map((phrase) => (
        <Text key={phrase} style={emailStyles.paragraphStyle}>
          {phrase}
        </Text>
      ))}
      {stagiaires.length > 0 ? (
        <Text style={emailStyles.paragraphStyle}>
          {stagiaires.length > 1 ? "Participants concernés" : "Participant concerné"} :{" "}
          {enumerer(stagiaires)}.
        </Text>
      ) : null}
    </EmailLayout>
  );
}

export function SessionChangementStagiaireEmail(props: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  return <SessionChangementEmail {...props} entreprise={false} />;
}

export function SessionChangementEntrepriseEmail(props: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  return <SessionChangementEmail {...props} entreprise />;
}
