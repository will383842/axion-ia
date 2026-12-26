/**
 * Modèles d'e-mails MODIFIABLES du réseau d'apporteurs (chantier Kbis, PR 5).
 *
 * Un modèle n'est qu'une SURCHARGE de l'objet et du texte principal d'un gabarit : le défaut reste
 * dans le code (`COPY_DEMARRAGE` / `texteParDefaut`). Stockage : table `Setting`, clé
 * `apporteurs.modele-email.<gabarit>` → `{ objet, texte, majAt }`. Absent = défaut du code ;
 * « Revenir au modèle d'origine » = supprimer la ligne. Aucune migration.
 *
 * 🔒 Module « worker-safe » (chargé par `envois.ts`, donc par le worker tsx) : ni `server-only`,
 * ni Next. Garanties tenues ICI et testées :
 *   · variables admises (selon le gabarit) : `{prenom}`, `{entreprise}`, `{date}`, `{motif}`,
 *     `{personne}`, `{apporteur}`, et `{lien}` (Kbis) ; rien d'autre. Remplies en UNE passe, valeurs
 *     assainies (aucune accolade) ; un modèle ne contient JAMAIS une valeur de `PAYLOAD_EXEMPLE` ;
 *   · `{lien}` = le BOUTON (modèle Kbis seulement, jamais dans l'objet) ; aucune URL, aucun
 *     jeton ne peut entrer dans un modèle, donc ni dans `Setting` ni dans un journal ;
 *   · périmètre fermé : les 7 gabarits déjà modifiables + le Kbis ; JAMAIS les e-mails du compte
 *     bancaire ;
 *   · rien de ce que contient un modèle n'est écrit dans un journal (la trace dit le gabarit, la
 *     clé, l'auteur, l'acte et les empreintes avant et après) ;
 *   · l'enregistrement range l'empreinte du texte d'origine : s'il change dans le code, le texte
 *     d'origine s'applique de nouveau et la version console attend d'être relue. Une ligne sans
 *     empreinte reste appliquée.
 */

import {
  empreinteTexte,
  erreurContenuAjoutee,
  erreurContenuDeBase,
} from "@/lib/email/regles-texte-console";
import {
  GABARITS_TEXTE_MODIFIABLE,
  VARIABLES_DU_GABARIT,
  estTexteModifiable,
  texteParDefautEnVariables,
  valeursModele,
  type GabaritTexteModifiable,
} from "@/lib/email/templates/apporteur-demarrage";
import {
  OBJET_LIBRE_MAX,
  remplirModele,
  validerObjetLibre,
  variablesInconnues,
} from "@/lib/email/templates/objet-libre-reseau";
import { TEXTE_LIBRE_MAX, validerTexteLibre } from "@/lib/email/templates/texte-libre-reseau";
import { prisma } from "@/lib/prisma";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";

export { OBJET_LIBRE_MAX };

/** Les gabarits dont le modèle se modifie en console : 7 existants + Kbis. Jamais le compte bancaire. */
export const GABARITS_MODELES: readonly GabaritTexteModifiable[] = GABARITS_TEXTE_MODIFIABLE;

/** Le gabarit qui porte le bouton `{lien}` dans son texte. */
const GABARIT_AVEC_BOUTON_DANS_LE_TEXTE: GabaritTexteModifiable = "apporteur-kbis-a-deposer";

const PREFIXE_CLE = "apporteurs.modele-email.";

export function cleModele(gabarit: string): string {
  return `${PREFIXE_CLE}${gabarit}`;
}

export function estGabaritDeModele(g: string): g is GabaritTexteModifiable {
  return estTexteModifiable(g) && !g.startsWith("apporteur-compte-");
}

export interface ModeleEmail {
  objet: string;
  texte: string;
  majAt?: string;
}

/** Variables sans lesquelles l'e-mail ne dirait plus l'essentiel : refus à l'enregistrement. */
export const VARIABLES_OBLIGATOIRES: Partial<Record<GabaritTexteModifiable, readonly string[]>> = {
  "apporteur-presentation-refusee": ["{motif}"],
};

export type IssueModele = { ok: true; avertissement?: string } | { ok: false; message: string };

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

// Les valeurs de la charge d'EXEMPLE qui prendraient la place d'une vraie valeur si elles étaient
// écrites en dur dans un modèle (« Société Exemple », « Motif d'exemple… »).
const CLES_EXEMPLE = [
  "entreprise",
  "contactName",
  "motif",
  "motPersonnel",
  "datePresentation",
  "personnePresentee",
  "nomApporteur",
] as const;

function valeurExempleDans(texte: string): string | null {
  const bas = texte.toLowerCase();
  for (const k of CLES_EXEMPLE) {
    const v = PAYLOAD_EXEMPLE[k];
    if (typeof v === "string" && v.length >= 4 && bas.includes(v.toLowerCase())) return v;
  }
  return null;
}

function controlerChamp(
  nom: "objet" | "texte",
  valeur: string,
  gabarit: GabaritTexteModifiable,
): string | null {
  const admises = VARIABLES_DU_GABARIT[gabarit].filter((v) => v !== "{lien}");
  const inconnues = variablesInconnues(valeur, [...admises, "{lien}"]);
  if (inconnues.length > 0) {
    return `Variable inconnue dans ${nom === "objet" ? "l'objet" : "le texte"} : ${inconnues.join(", ")}. Pour cet e-mail : ${admises.join(", ")}.`;
  }
  const exemple = valeurExempleDans(valeur);
  if (exemple) {
    return `« ${exemple} » est une valeur d'exemple : elle partirait dans les vrais e-mails. Écrivez la variable à la place (${admises.join(", ")}).`;
  }
  if (valeur.includes("{lien}")) {
    if (nom === "objet") return "{lien} (le bouton) ne peut pas figurer dans l'objet.";
    if (gabarit !== GABARIT_AVEC_BOUTON_DANS_LE_TEXTE) {
      return "{lien} n'est disponible que dans le modèle « Kbis à déposer » : les autres e-mails portent déjà leur bouton.";
    }
  }
  return erreurContenuDeBase(valeur);
}

/** Le refus « trop long » dit aussi la longueur saisie : on sait combien retirer. */
function refusDeLongueur(nom: string, saisi: unknown, max: number): string | null {
  if (typeof saisi !== "string") return null;
  const longueur = saisi.replace(/\r\n?/g, "\n").trim().length;
  return longueur > max
    ? `${nom} de l'e-mail fait ${longueur} caractères (${max} au plus) : rien n'a été enregistré.`
    : null;
}

/** Les règles d'origine : celles d'une ligne relue en base comme d'une saisie. Pur. */
function validerStructure(
  gabarit: string,
  saisie: { objet: unknown; texte: unknown },
): IssueModele & { modele?: ModeleEmail } {
  if (!estGabaritDeModele(gabarit)) {
    return { ok: false, message: "Cet e-mail n'a pas de modèle modifiable." };
  }
  const o = validerObjetLibre(saisie.objet);
  if (!o.ok) {
    const long = refusDeLongueur("L'objet", saisie.objet, OBJET_LIBRE_MAX);
    return long ? { ok: false, message: long } : o;
  }
  const t = validerTexteLibre(saisie.texte);
  if (!t.ok) {
    const long = refusDeLongueur("Le texte", saisie.texte, TEXTE_LIBRE_MAX);
    return long ? { ok: false, message: long } : t;
  }
  if (o.objet === undefined || t.texte === undefined) {
    return { ok: false, message: "L'objet et le texte sont obligatoires." };
  }
  const erreur =
    controlerChamp("objet", o.objet, gabarit) ?? controlerChamp("texte", t.texte, gabarit);
  if (erreur) return { ok: false, message: erreur };
  // Sans {lien}, le bouton part sous le texte : permis, mais l'enregistrement le dit.
  const avertissement =
    gabarit === GABARIT_AVEC_BOUTON_DANS_LE_TEXTE && !t.texte.includes("{lien}")
      ? "Le texte ne contient pas {lien} : le bouton sera placé sous le texte, pas à l'endroit voulu."
      : undefined;
  return {
    ok: true,
    modele: { objet: o.objet, texte: t.texte },
    ...(avertissement ? { avertissement } : {}),
  };
}

function variablesManquantes(gabarit: GabaritTexteModifiable, texte: string): string[] {
  return (VARIABLES_OBLIGATOIRES[gabarit] ?? []).filter((v) => !texte.includes(v));
}

function erreurAjoutee(gabarit: GabaritTexteModifiable, m: ModeleEmail): string | null {
  const origine = texteParDefautEnVariables(gabarit) ?? "";
  return erreurContenuAjoutee(m.objet, origine) ?? erreurContenuAjoutee(m.texte, origine);
}

/** Valide un modèle saisi dans la console (objet + texte), toutes règles. Pur. */
export function validerModele(
  gabarit: string,
  saisie: { objet: unknown; texte: unknown },
): IssueModele & { modele?: ModeleEmail } {
  const r = validerStructure(gabarit, saisie);
  if (!r.ok || !r.modele || !estGabaritDeModele(gabarit)) return r;
  const manquantes = variablesManquantes(gabarit, r.modele.texte);
  if (manquantes.length > 0) {
    return {
      ok: false,
      message: `Variable obligatoire absente du texte : ${manquantes.join(", ")}.`,
    };
  }
  const erreur = erreurAjoutee(gabarit, r.modele);
  return erreur ? { ok: false, message: erreur } : r;
}

/** Empreinte de ce que l'aperçu a montré : l'enregistrement exige la même. */
export function empreinteApercu(gabarit: string, m: ModeleEmail): string {
  return empreinteTexte(gabarit, m.objet, m.texte);
}

/** Empreinte du texte d'origine ; `null` si l'objet d'origine ne se rend pas. */
async function empreinteOrigine(gabarit: string): Promise<string | null> {
  const objet = await objetParDefaut(gabarit);
  if (objet === "") return null;
  return empreinteTexte(objet, texteParDefautEnVariables(gabarit) ?? "");
}

export interface ModeleEnregistre {
  modele: ModeleEmail;
  /** Le texte d'origine a changé depuis l'enregistrement : la version console ne part plus. */
  aRelire: boolean;
  /** Ce que l'écran doit signaler sur une ligne qui continue de partir. */
  signalements: string[];
}

/** La ligne en base, même « à relire » (pour l'écran). Ne lève jamais. */
export async function lireModeleEnregistre(gabarit: string): Promise<ModeleEnregistre | null> {
  if (!estGabaritDeModele(gabarit) || estStub()) return null;
  try {
    const ligne = await prisma.setting.findUnique({
      where: { key: cleModele(gabarit) },
      select: { value: true },
    });
    const v = (ligne?.value ?? null) as {
      objet?: unknown;
      texte?: unknown;
      majAt?: unknown;
      empreinteOrigine?: unknown;
    } | null;
    if (!v || typeof v.objet !== "string" || typeof v.texte !== "string") return null;
    // Relecture défensive : un modèle devenu invalide (ligne éditée à la main) n'est pas appliqué.
    const r = validerStructure(gabarit, { objet: v.objet, texte: v.texte });
    if (!r.ok || !r.modele) return null;
    const modele = { ...r.modele, ...(typeof v.majAt === "string" ? { majAt: v.majAt } : {}) };
    const signalements: string[] = [];
    let aRelire = false;
    if (typeof v.empreinteOrigine === "string") {
      const actuelle = await empreinteOrigine(gabarit);
      aRelire = actuelle !== null && actuelle !== v.empreinteOrigine;
    } else {
      signalements.push(
        "Enregistré avant le suivi du texte d'origine : relisez-le et enregistrez-le à nouveau.",
      );
    }
    const manquantes = variablesManquantes(gabarit, modele.texte);
    if (manquantes.length > 0) {
      signalements.push(`Variable obligatoire absente du texte : ${manquantes.join(", ")}.`);
    }
    const erreur = erreurAjoutee(gabarit, modele);
    if (erreur) signalements.push(erreur);
    return { modele, aRelire, signalements };
  } catch {
    return null;
  }
}

/** Le modèle à appliquer, ou `null` (= défaut du code). Sans base, l'e-mail part par défaut. */
export async function lireModele(gabarit: string): Promise<ModeleEmail | null> {
  const l = await lireModeleEnregistre(gabarit);
  return l && !l.aRelire ? l.modele : null;
}

type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Verrou de la clé jusqu'à la fin de la transaction : un second enregistrement attend, puis lit la
 * valeur que le premier a posée. Couvre aussi la première création (aucune ligne à verrouiller).
 */
async function verrouiller(tx: Transaction, gabarit: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cleModele(gabarit)}))`;
}

/** Empreinte de la version console en place, lue dans la transaction. Jamais le texte. */
async function empreinteEnBase(tx: Transaction, gabarit: string): Promise<string | null> {
  const ligne = await tx.setting.findUnique({
    where: { key: cleModele(gabarit) },
    select: { value: true },
  });
  const v = (ligne?.value ?? null) as { objet?: unknown; texte?: unknown } | null;
  return v && typeof v.objet === "string" && typeof v.texte === "string"
    ? empreinteTexte(v.objet, v.texte)
    : null;
}

/** La trace, dans la même transaction que l'écriture : si elle échoue, rien n'est enregistré. */
async function tracer(
  tx: Transaction,
  action: "modele_email_modifie" | "modele_email_reinitialise",
  gabarit: string,
  adminId: string,
  empreintes: { avant: string | null; apres: string | null },
): Promise<void> {
  await tx.activityLog.create({
    data: {
      adminUserId: adminId,
      action: `apporteur_reseau.${action}`,
      targetType: "modele_email",
      // Jamais le texte d'un modèle : ses empreintes seulement.
      changes: {
        gabarit,
        cle: cleModele(gabarit),
        empreinteAvant: empreintes.avant,
        empreinteApres: empreintes.apres,
      },
    },
  });
}

/**
 * L'objet par défaut ÉCRIT EN VARIABLES : les clés que les objets lisent reçoivent leur variable,
 * jamais une valeur d'exemple. Vide si le rendu échoue.
 */
export async function objetParDefaut(gabarit: string): Promise<string> {
  try {
    const { renderEmailTemplate } = await import("@/lib/email/templates");
    const r = await renderEmailTemplate(gabarit as never, "fr", {
      ...PAYLOAD_EXEMPLE,
      contactName: "{prenom}",
      entreprise: "{entreprise}",
      datePresentation: "{date}",
      personnePresentee: "{personne}",
      nomApporteur: "{apporteur}",
      motif: undefined,
      relance: undefined,
      rappel: undefined,
    });
    return r.subject;
  } catch {
    return "";
  }
}

export async function enregistrerModele(
  gabarit: string,
  saisie: { objet: unknown; texte: unknown },
  adminId: string,
): Promise<IssueModele> {
  const r = validerModele(gabarit, saisie);
  if (!r.ok || !r.modele) return { ok: false, message: r.ok ? "Modèle invalide." : r.message };
  const defautObjet = await objetParDefaut(gabarit);
  const defautTexte = texteParDefautEnVariables(gabarit);
  if (
    defautObjet !== "" &&
    defautTexte !== null &&
    r.modele.objet === defautObjet &&
    r.modele.texte === defautTexte
  ) {
    return { ok: false, message: "Rien n'a changé : le texte par défaut reste en place." };
  }
  const origine = await empreinteOrigine(gabarit);
  if (origine === null) {
    return { ok: false, message: "Le texte d'origine est illisible : rien n'a été enregistré." };
  }
  const value = {
    objet: r.modele.objet,
    texte: r.modele.texte,
    majAt: new Date().toISOString(),
    empreinteOrigine: origine,
  };
  const apres = empreinteTexte(value.objet, value.texte);
  await prisma.$transaction(async (tx) => {
    await verrouiller(tx, gabarit);
    const avant = await empreinteEnBase(tx, gabarit);
    await tx.setting.upsert({
      where: { key: cleModele(gabarit) },
      create: {
        key: cleModele(gabarit),
        value,
        description: "Modèle d'e-mail modifiable du réseau d'apporteurs (objet et texte).",
        updatedBy: adminId,
      },
      update: { value, updatedBy: adminId },
    });
    await tracer(tx, "modele_email_modifie", gabarit, adminId, { avant, apres });
  });
  return { ok: true, ...(r.avertissement ? { avertissement: r.avertissement } : {}) };
}

/** « Revenir au modèle d'origine » : supprime la ligne, le défaut du code s'applique de nouveau. */
export async function reinitialiserModele(gabarit: string, adminId: string): Promise<IssueModele> {
  if (!estGabaritDeModele(gabarit)) {
    return { ok: false, message: "Cet e-mail n'a pas de modèle modifiable." };
  }
  await prisma.$transaction(async (tx) => {
    await verrouiller(tx, gabarit);
    const avant = await empreinteEnBase(tx, gabarit);
    await tx.setting.deleteMany({ where: { key: cleModele(gabarit) } });
    await tracer(tx, "modele_email_reinitialise", gabarit, adminId, { avant, apres: null });
  });
  return { ok: true };
}

/**
 * Le modèle ne s'applique PAS aux variantes de relance : les rappels 1 et 2 du lien du dossier et
 * la relance du Kbis gardent leur objet et leur texte par défaut.
 */
export function modeleApplicable(gabarit: string, payload: Record<string, unknown>): boolean {
  if (!estGabaritDeModele(gabarit)) return false;
  if (gabarit === "apporteur-dossier-lien" && (payload.rappel === 1 || payload.rappel === 2)) {
    return false;
  }
  if (gabarit === GABARIT_AVEC_BOUTON_DANS_LE_TEXTE && payload.relance === 1) return false;
  // Le texte par défaut de ce gabarit dépend de la règle du contrat : un modèle écrit pour la règle
  // du rendez-vous ne doit pas partir aux signataires de la règle du silence.
  if (gabarit === "apporteur-contrat-signe" && payload.regleRendezVous !== true) return false;
  return true;
}

/** L'objet du modèle, variables remplies avec les valeurs de la charge. */
export function objetDuModele(modele: ModeleEmail, payload: Record<string, unknown>): string {
  return remplirModele(modele.objet, valeursModele(payload));
}

/**
 * Le texte du modèle, variables remplies ; le mot personnel saisi à l'envoi vient TOUJOURS après
 * le texte du modèle (jamais perdu, jamais devant).
 */
export function texteDuModele(modele: ModeleEmail, payload: Record<string, unknown>): string {
  const texte = remplirModele(modele.texte, valeursModele(payload));
  const mot =
    typeof payload.motPersonnel === "string"
      ? payload.motPersonnel.replace(/[{}]/g, "").trim()
      : "";
  return mot === "" ? texte : `${texte}\n\n${mot}`;
}

/**
 * Applique le modèle enregistré à la charge d'un envoi, CHAMP PAR CHAMP : un `texteLibre` ou un
 * `objetLibre` posé à la main l'emporte, l'autre champ vient du modèle. Les variables sont remplies
 * ici ; `{lien}` reste tel quel (le gabarit place le bouton : aucune URL n'entre dans le texte).
 * Sans modèle, hors périmètre, variante de relance, ou erreur de lecture : charge inchangée.
 */
export async function appliquerModele(e: {
  gabarit: string;
  payload: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  if (!modeleApplicable(e.gabarit, e.payload)) return e.payload;
  const aTexte = typeof e.payload.texteLibre === "string" && e.payload.texteLibre !== "";
  const aObjet = typeof e.payload.objetLibre === "string" && e.payload.objetLibre !== "";
  if (aTexte && aObjet) return e.payload;
  const modele = await lireModele(e.gabarit);
  if (!modele) return e.payload;
  return {
    ...e.payload,
    ...(aObjet ? {} : { objetLibre: objetDuModele(modele, e.payload) }),
    ...(aTexte ? {} : { texteLibre: texteDuModele(modele, e.payload) }),
  };
}
