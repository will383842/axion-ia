// Candidature commerciale — état du wizard, validation par écran, sauvegarde
// localStorage et construction du payload serveur.
//
// L’état du wizard est VOLONTAIREMENT plus lâche que le schéma Zod serveur
// (chaînes vides, booléens null « pas encore répondu ») : c’est ce qui permet
// la reprise à mi-parcours. La conversion stricte se fait dans
// `buildSubmissionPayload`, et le serveur re-valide tout de toute façon.

import type { CommercialApplicationInput } from "@/lib/commercial-application/model";
import { COMMERCIAL_APPLICATION_STORAGE_KEY } from "@/lib/commercial-application/options";

// ── Types d’état ────────────────────────────────────────────────────────────

export interface ExperienceDraft {
  /** Clé React stable (les blocs se suppriment / réordonnent). */
  id: string;
  entreprise: string;
  ville: string;
  poste: string;
  debutMois: string; // "01".."12" ou ""
  debutAnnee: string;
  finMois: string;
  finAnnee: string;
  posteActuel: boolean;
  typesClients: string[];
  /** Bloc déplié (les blocs remplis se replient en accordéon). */
  open: boolean;
}

export interface WizardAnswers {
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  naissanceJour: string;
  naissanceMois: string;
  naissanceAnnee: string;
  nationalite: string;
  ville: string;
  codePostal: string;
  b2bDejaVendu: boolean | null;
  b2bAnnees: string;
  /** Facultatif — meilleur signal du scoring, jamais bloquant (cf. `lib/commercial-application/scoring.ts`). */
  carnetDirigeants: string;
  experiences: ExperienceDraft[];
  iaUtilise: boolean | null;
  iaOutils: string[];
  iaOutilAutre: string;
  iaUsage: string;
  informatiqueUtilise: boolean | null;
  informatiqueUsages: string[];
  informatiqueAutre: string;
  zoneMobile: boolean;
  zones: string[];
  deplacement: string;
  pitch: string;
  messageLibre: string;
  dispoMois: string;
  dispoAnnee: string;
  statut: string;
  linkedin: string;
  sourceConnaissance: string;
  consent: boolean;
}

export function newExperience(open = true): ExperienceDraft {
  return {
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    entreprise: "",
    ville: "",
    poste: "",
    debutMois: "",
    debutAnnee: "",
    finMois: "",
    finAnnee: "",
    posteActuel: false,
    typesClients: [],
    open,
  };
}

export function emptyAnswers(): WizardAnswers {
  return {
    prenom: "",
    nom: "",
    email: "",
    telephone: "",
    naissanceJour: "",
    naissanceMois: "",
    naissanceAnnee: "",
    nationalite: "",
    ville: "",
    codePostal: "",
    b2bDejaVendu: null,
    b2bAnnees: "",
    carnetDirigeants: "",
    experiences: [newExperience()],
    iaUtilise: null,
    iaOutils: [],
    iaOutilAutre: "",
    iaUsage: "",
    informatiqueUtilise: null,
    informatiqueUsages: [],
    informatiqueAutre: "",
    zoneMobile: false,
    zones: [],
    deplacement: "",
    pitch: "",
    messageLibre: "",
    dispoMois: "",
    dispoAnnee: "",
    statut: "",
    linkedin: "",
    sourceConnaissance: "",
    consent: false,
  };
}

// ── Validation par écran ────────────────────────────────────────────────────
//
// Messages explicites (règle du brief : validation à la volée, erreurs
// claires). Clés = identifiants de champ, consommées par les écrans.

export type FieldErrors = Record<string, string>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function mmYYYY(mois: string, annee: string): string {
  return `${annee}-${mois}`;
}

export function validateStep(step: number, a: WizardAnswers): FieldErrors {
  const e: FieldErrors = {};
  switch (step) {
    case 1: {
      // 🔴 2026-09-04 — LE CONSENTEMENT REMONTE ICI, depuis le dernier écran.
      //
      // Il ne s'agit pas d'un déplacement de confort. À partir de cette version,
      // le dossier ENREGISTRE le contact dès la validation de cet écran, pour
      // qu'un abandon à l'écran 5 laisse une personne rappelable au lieu de rien.
      // Prendre des coordonnées ici et demander l'accord huit écrans plus loin
      // serait un traitement sans base — l'accord doit précéder l'écriture, pas
      // la suivre.
      //
      // C'est aussi meilleur pour la personne : on lui dit ce qu'on fait de ses
      // réponses au moment où elle les donne, pas après huit écrans de travail.
      // Le mini formulaire du tunnel procède déjà ainsi.
      //
      // ⛔ Ne pas le redescendre. Verrouillé par
      // `le-consentement-precede-l-ecriture.spec.ts`.
      if (!a.consent) e.consent = "Votre accord est nécessaire pour étudier votre demande.";
      if (!a.prenom.trim()) e.prenom = "Votre prénom est nécessaire.";
      if (!a.nom.trim()) e.nom = "Votre nom est nécessaire.";
      if (!a.email.trim()) e.email = "Votre e-mail est nécessaire.";
      else if (!EMAIL_RE.test(a.email.trim())) e.email = "Cet e-mail ne semble pas valide.";
      if (!a.telephone.trim()) e.telephone = "Votre téléphone est nécessaire.";
      else if (a.telephone.replace(/\D/g, "").length < 6)
        e.telephone = "Ce numéro semble trop court.";
      if (!a.ville.trim()) e.ville = "Votre ville est nécessaire.";
      if (!a.codePostal.trim()) e.codePostal = "Votre code postal est nécessaire.";
      else if (!/^[0-9A-Za-z][0-9A-Za-z -]{2,9}$/.test(a.codePostal.trim()))
        e.codePostal = "Ce code postal ne semble pas valide.";
      // Date de naissance FACULTATIVE — mais si elle est commencée, elle doit
      // être complète et plausible.
      const naissance = [a.naissanceJour, a.naissanceMois, a.naissanceAnnee];
      const remplis = naissance.filter((v) => v.trim() !== "").length;
      if (remplis > 0 && remplis < 3) {
        e.naissance = "Complétez les trois champs, ou laissez-les vides (c’est facultatif).";
      } else if (remplis === 3) {
        const j = Number(a.naissanceJour);
        const m = Number(a.naissanceMois);
        const an = Number(a.naissanceAnnee);
        const now = new Date().getFullYear();
        if (!(j >= 1 && j <= 31 && m >= 1 && m <= 12 && an >= now - 100 && an <= now - 15)) {
          e.naissance = "Cette date ne semble pas plausible.";
        }
      }
      return e;
    }
    case 2: {
      if (a.b2bDejaVendu === null) e.b2bDejaVendu = "Répondez par oui ou par non.";
      if (a.b2bDejaVendu === true && !a.b2bAnnees)
        e.b2bAnnees = "Indiquez depuis combien d’années.";
      return e;
    }
    case 3: {
      if (a.experiences.length === 0) {
        e.experiences = "Ajoutez au moins une expérience.";
        return e;
      }
      a.experiences.forEach((exp, i) => {
        const pre = `exp-${exp.id}`;
        if (!exp.entreprise.trim())
          e[`${pre}-entreprise`] = "Le nom de l’entreprise est nécessaire.";
        if (!exp.ville.trim()) e[`${pre}-ville`] = "La ville ou le département est nécessaire.";
        if (!exp.poste.trim()) e[`${pre}-poste`] = "Le poste occupé est nécessaire.";
        if (!exp.debutMois || !exp.debutAnnee)
          e[`${pre}-debut`] = "Indiquez le mois et l’année de début.";
        if (!exp.posteActuel && (!exp.finMois || !exp.finAnnee))
          e[`${pre}-fin`] = "Indiquez la fin, ou cochez « activité en cours ».";
        if (
          exp.debutMois &&
          exp.debutAnnee &&
          !exp.posteActuel &&
          exp.finMois &&
          exp.finAnnee &&
          mmYYYY(exp.finMois, exp.finAnnee) < mmYYYY(exp.debutMois, exp.debutAnnee)
        ) {
          e[`${pre}-fin`] = "La fin est avant le début.";
        }
        void i;
      });
      return e;
    }
    case 4: {
      if (a.iaUtilise === null) e.iaUtilise = "Répondez par oui ou par non.";
      // OBLIGATOIRE quand la réponse est Oui (retour Will 2026-08-13).
      if (a.iaUtilise === true && !a.iaUsage.trim())
        e.iaUsage = "Expliquez en quelques mots pourquoi, et pour quoi faire.";
      return e;
    }
    case 5: {
      if (a.informatiqueUtilise === null) e.informatiqueUtilise = "Répondez par oui ou par non.";
      return e;
    }
    case 6: {
      if (!a.zoneMobile && a.zones.length === 0)
        e.zones = "Choisissez au moins une zone, ou « Peu importe, je suis mobile ».";
      // Le déplacement chez le client n'est PLUS facultatif (Will 2026-08-18) :
      // c'est un métier de terrain, la réponse conditionne l'exploitabilité de
      // la candidature. Garde miroir côté serveur dans `model.ts`.
      if (!a.deplacement)
        e.deplacement = "Dites-nous si vous pouvez vous déplacer chez les clients.";
      return e;
    }
    case 7: {
      const len = a.pitch.trim().length;
      if (len < 150)
        e.pitch = `Encore ${150 - len} caractère${150 - len > 1 ? "s" : ""} — développez un peu, ça compte.`;
      else if (len > 800) e.pitch = `${len - 800} caractère${len - 800 > 1 ? "s" : ""} de trop.`;
      return e;
    }
    case 8:
      return e;
    case 9: {
      if (!a.dispoMois || !a.dispoAnnee) e.dispo = "Indiquez le mois et l’année.";
      else {
        // Une disponibilité ne peut pas être dans le passé (retour Will
        // 2026-08-13) : le mois courant est accepté, pas avant.
        const now = new Date();
        const courant = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        if (mmYYYY(a.dispoMois.padStart(2, "0"), a.dispoAnnee) < courant)
          e.dispo = "Cette date est déjà passée — indiquez le mois courant ou un mois à venir.";
      }
      if (
        a.linkedin.trim() &&
        !/^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(\/\S*)?$/.test(a.linkedin.trim())
      )
        e.linkedin = "Ce lien ne semble pas valide.";
      return e;
    }
    default:
      return e;
  }
}

// ── Payload serveur ─────────────────────────────────────────────────────────

export function buildSubmissionPayload(a: WizardAnswers): CommercialApplicationInput {
  const naissanceComplete = a.naissanceJour && a.naissanceMois && a.naissanceAnnee;
  return {
    prenom: a.prenom.trim(),
    nom: a.nom.trim(),
    email: a.email.trim(),
    telephone: a.telephone.trim(),
    ...(naissanceComplete
      ? {
          dateNaissance: `${a.naissanceAnnee}-${a.naissanceMois.padStart(2, "0")}-${a.naissanceJour.padStart(2, "0")}`,
        }
      : {}),
    ...(a.nationalite.trim() ? { nationalite: a.nationalite.trim() } : {}),
    ville: a.ville.trim(),
    codePostal: a.codePostal.trim(),
    b2bDejaVendu: a.b2bDejaVendu === true,
    ...(a.b2bDejaVendu === true && a.b2bAnnees ? { b2bAnnees: a.b2bAnnees } : {}),
    ...(a.carnetDirigeants ? { carnetDirigeants: a.carnetDirigeants } : {}),
    experiences: a.experiences.map((exp) => ({
      entreprise: exp.entreprise.trim(),
      ville: exp.ville.trim(),
      poste: exp.poste.trim(),
      debut: mmYYYY(exp.debutMois, exp.debutAnnee),
      ...(exp.posteActuel ? {} : { fin: mmYYYY(exp.finMois, exp.finAnnee) }),
      posteActuel: exp.posteActuel,
      ...(exp.typesClients.length > 0 ? { typesClients: exp.typesClients } : {}),
    })),
    iaUtilise: a.iaUtilise === true,
    ...(a.iaUtilise === true && a.iaOutils.length > 0 ? { iaOutils: a.iaOutils } : {}),
    ...(a.iaUtilise === true && a.iaOutilAutre.trim()
      ? { iaOutilAutre: a.iaOutilAutre.trim() }
      : {}),
    ...(a.iaUtilise === true && a.iaUsage.trim() ? { iaUsage: a.iaUsage.trim() } : {}),
    informatiqueUtilise: a.informatiqueUtilise === true,
    ...(a.informatiqueUtilise === true && a.informatiqueUsages.length > 0
      ? { informatiqueUsages: a.informatiqueUsages }
      : {}),
    ...(a.informatiqueUtilise === true && a.informatiqueAutre.trim()
      ? { informatiqueAutre: a.informatiqueAutre.trim() }
      : {}),
    zoneMobile: a.zoneMobile,
    ...(a.zoneMobile || a.zones.length === 0 ? {} : { zones: a.zones }),
    // OBLIGATOIRE depuis le 2026-08-18 : plus de `...(x ? {} : {})`, le champ
    // part TOUJOURS. Un spread conditionnel sur un champ devenu requis ferait
    // échouer le schéma serveur avec un message générique côté candidat.
    deplacement: a.deplacement,
    pitch: a.pitch.trim(),
    ...(a.messageLibre.trim() ? { messageLibre: a.messageLibre.trim() } : {}),
    disponibilite: mmYYYY(a.dispoMois, a.dispoAnnee),
    ...(a.statut ? { statut: a.statut } : {}),
    ...(a.linkedin.trim() ? { linkedin: a.linkedin.trim() } : {}),
    ...(a.sourceConnaissance ? { sourceConnaissance: a.sourceConnaissance } : {}),
    consent: true,
  };
}

// ── Sauvegarde locale (reprise après fermeture) ─────────────────────────────

interface SavedState {
  v: 1;
  screen: number;
  answers: WizardAnswers;
}

export function saveDraft(screen: number, answers: WizardAnswers): void {
  try {
    const state: SavedState = { v: 1, screen, answers };
    window.localStorage.setItem(COMMERCIAL_APPLICATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Stockage plein / bloqué : la sauvegarde est un confort, jamais bloquante.
  }
}

export function loadDraft(): { screen: number; answers: WizardAnswers } | null {
  try {
    const raw = window.localStorage.getItem(COMMERCIAL_APPLICATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedState> | null;
    if (!parsed || parsed.v !== 1 || typeof parsed.screen !== "number" || !parsed.answers)
      return null;
    // Fusion défensive : un brouillon d’une version antérieure du formulaire
    // ne doit jamais casser le rendu — les champs manquants prennent le défaut.
    //
    // 🔴 Et les champs RETIRÉS sont écartés, pas étalés. Un brouillon commencé
    // avant le 19/09 porte encore l'accord « vivier 2 ans », case supprimée ce
    // jour-là (décision B2 : le dossier apporteur ne part plus au CRM). Étalé
    // tel quel, il survivrait en silence — ré-écrit à chaque sauvegarde — et un
    // accord que la personne n'a pas vu dans CE formulaire voyagerait avec son
    // dossier. Seule occurrence tolérée du nom dans ce dossier (contrôle P2).
    // Double conversion assumee : `WizardAnswers` n'a pas de signature d'index,
    // et `consentVivier` n'y figure PLUS — c'est tout l'objet du retrait. Le
    // brouillon vient de `JSON.parse`, donc sa vraie nature est `unknown` : on le
    // dit au lieu de mentir au compilateur avec une conversion directe, que TS
    // refuse ici (TS2352).
    //
    // 11/11/2026 (Williams) : la question « permis et véhicule » est retirée du
    // formulaire. Même traitement : un brouillon antérieur qui porte encore la
    // réponse ne la renvoie pas avec le dossier.
    const {
      consentVivier: _retire,
      permisVehicule: _retireAussi,
      ...reponses
    } = parsed.answers as unknown as Record<string, unknown>;
    const base = emptyAnswers();
    const answers: WizardAnswers = {
      ...base,
      ...(reponses as Partial<WizardAnswers>),
      experiences:
        Array.isArray(parsed.answers.experiences) && parsed.answers.experiences.length > 0
          ? parsed.answers.experiences.map((exp) => ({ ...newExperience(false), ...exp }))
          : base.experiences,
    };
    const screen = Math.min(Math.max(0, parsed.screen), 9);
    return { screen, answers };
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(COMMERCIAL_APPLICATION_STORAGE_KEY);
  } catch {
    // idem : confort.
  }
}
