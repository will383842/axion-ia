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
 *   · variables admises `{prenom}` et `{lien}`, rien d'autre ;
 *   · `{lien}` = le BOUTON (modèle Kbis seulement, jamais dans l'objet) ; aucune URL, aucun
 *     jeton ne peut entrer dans un modèle, donc ni dans `Setting` ni dans un journal ;
 *   · périmètre fermé : les 7 gabarits déjà modifiables + le Kbis ; JAMAIS les e-mails du compte
 *     bancaire ;
 *   · rien de ce que contient un modèle n'est écrit dans un journal (la trace ne dit que le
 *     gabarit, l'auteur et l'acte).
 */

import {
  GABARITS_TEXTE_MODIFIABLE,
  estTexteModifiable,
  type GabaritTexteModifiable,
} from "@/lib/email/templates/apporteur-demarrage";
import {
  OBJET_LIBRE_MAX,
  remplirModele,
  validerObjetLibre,
  variablesInconnues,
} from "@/lib/email/templates/objet-libre-reseau";
import { validerTexteLibre } from "@/lib/email/templates/texte-libre-reseau";
import { prisma } from "@/lib/prisma";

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

export type IssueModele = { ok: true } | { ok: false; message: string };

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

// Ce qu'un modèle ne doit jamais contenir (décisions de Will) : adresse, montant, mentions interdites.
const ADRESSE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:fr|com|net|org|io|eu)\/)/i;
const MONTANT = /€|\b\d[\d\s.,]*\s?(?:euros?|eur)\b/i;
const INTERDITS: ReadonlyArray<[RegExp, string]> = [
  [/grenoble/i, "Grenoble"],
  [/OÜ/, "OÜ"],
  [/estonie/i, "Estonie"],
  [
    /(?:g[ée]n[ée]r[ée]e?s?\s+par\s+(?:l['’]\s?)?(?:ia|intelligence artificielle))/i,
    "« généré par IA »",
  ],
];

function controlerChamp(
  nom: "objet" | "texte",
  valeur: string,
  gabarit: GabaritTexteModifiable,
): string | null {
  const inconnues = variablesInconnues(valeur);
  if (inconnues.length > 0) {
    return `Variable inconnue dans ${nom === "objet" ? "l'objet" : "le texte"} : ${inconnues.join(", ")}. Seules {prenom} et {lien} existent.`;
  }
  if (valeur.includes("{lien}")) {
    if (nom === "objet") return "{lien} (le bouton) ne peut pas figurer dans l'objet.";
    if (gabarit !== GABARIT_AVEC_BOUTON_DANS_LE_TEXTE) {
      return "{lien} n'est disponible que dans le modèle « Kbis à déposer » : les autres e-mails portent déjà leur bouton.";
    }
  }
  if (ADRESSE.test(valeur)) {
    return "Aucune adresse web dans un modèle : le lien personnel se place avec {lien}, il ne s'écrit jamais dans le texte.";
  }
  if (MONTANT.test(valeur)) return "Aucun prix ni montant dans un modèle d'e-mail.";
  for (const [re, nomInterdit] of INTERDITS) {
    if (re.test(valeur)) return `Mention interdite dans un modèle : ${nomInterdit}.`;
  }
  return null;
}

/** Valide un modèle saisi dans la console (objet + texte). Pur. */
export function validerModele(
  gabarit: string,
  saisie: { objet: unknown; texte: unknown },
): IssueModele & { modele?: ModeleEmail } {
  if (!estGabaritDeModele(gabarit)) {
    return { ok: false, message: "Cet e-mail n'a pas de modèle modifiable." };
  }
  const o = validerObjetLibre(saisie.objet);
  if (!o.ok) return o;
  const t = validerTexteLibre(saisie.texte);
  if (!t.ok) return t;
  if (o.objet === undefined || t.texte === undefined) {
    return { ok: false, message: "L'objet et le texte sont obligatoires." };
  }
  const erreur =
    controlerChamp("objet", o.objet, gabarit) ?? controlerChamp("texte", t.texte, gabarit);
  if (erreur) return { ok: false, message: erreur };
  return { ok: true, modele: { objet: o.objet, texte: t.texte } };
}

/** Le modèle enregistré, ou `null` (= défaut du code). Ne lève jamais : sans base, l'e-mail part par défaut. */
export async function lireModele(gabarit: string): Promise<ModeleEmail | null> {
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
    } | null;
    if (!v || typeof v.objet !== "string" || typeof v.texte !== "string") return null;
    // Relecture défensive : un modèle devenu invalide (ligne éditée à la main) n'est pas appliqué.
    const r = validerModele(gabarit, { objet: v.objet, texte: v.texte });
    if (!r.ok || !r.modele) return null;
    return { ...r.modele, ...(typeof v.majAt === "string" ? { majAt: v.majAt } : {}) };
  } catch {
    return null;
  }
}

async function tracer(
  action: "modele_email_modifie" | "modele_email_reinitialise",
  gabarit: string,
  adminId: string,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action: `apporteur_reseau.${action}`,
        targetType: "modele_email",
        // Le gabarit et l'acte seulement : le texte d'un modèle ne va dans aucun journal.
        changes: { gabarit },
      },
    });
  } catch {
    // La trace ne fait jamais échouer l'enregistrement.
  }
}

export async function enregistrerModele(
  gabarit: string,
  saisie: { objet: unknown; texte: unknown },
  adminId: string,
): Promise<IssueModele> {
  const r = validerModele(gabarit, saisie);
  if (!r.ok || !r.modele) return { ok: false, message: r.ok ? "Modèle invalide." : r.message };
  const value = { objet: r.modele.objet, texte: r.modele.texte, majAt: new Date().toISOString() };
  await prisma.setting.upsert({
    where: { key: cleModele(gabarit) },
    create: {
      key: cleModele(gabarit),
      value,
      description: "Modèle d'e-mail modifiable du réseau d'apporteurs (objet et texte).",
      updatedBy: adminId,
    },
    update: { value, updatedBy: adminId },
  });
  await tracer("modele_email_modifie", gabarit, adminId);
  return { ok: true };
}

/** « Revenir au modèle d'origine » : supprime la ligne, le défaut du code s'applique de nouveau. */
export async function reinitialiserModele(gabarit: string, adminId: string): Promise<IssueModele> {
  if (!estGabaritDeModele(gabarit)) {
    return { ok: false, message: "Cet e-mail n'a pas de modèle modifiable." };
  }
  await prisma.setting.deleteMany({ where: { key: cleModele(gabarit) } });
  await tracer("modele_email_reinitialise", gabarit, adminId);
  return { ok: true };
}

const prenomDe = (payload: Record<string, unknown>): string =>
  typeof payload.contactName === "string" ? payload.contactName : "";

/**
 * Applique le modèle enregistré à la charge d'un envoi, CHAMP PAR CHAMP : un `texteLibre` ou un
 * `objetLibre` posé à la main l'emporte, l'autre champ vient du modèle. `{prenom}` est rempli ici ;
 * `{lien}` reste tel quel (le gabarit place le bouton : aucune URL n'entre dans le texte).
 * Sans modèle, hors périmètre, ou en cas d'erreur de lecture : la charge est rendue inchangée.
 */
export async function appliquerModele(e: {
  gabarit: string;
  payload: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  if (!estGabaritDeModele(e.gabarit)) return e.payload;
  const aTexte = typeof e.payload.texteLibre === "string" && e.payload.texteLibre !== "";
  const aObjet = typeof e.payload.objetLibre === "string" && e.payload.objetLibre !== "";
  if (aTexte && aObjet) return e.payload;
  const modele = await lireModele(e.gabarit);
  if (!modele) return e.payload;
  const prenom = prenomDe(e.payload);
  return {
    ...e.payload,
    ...(aObjet ? {} : { objetLibre: remplirModele(modele.objet, { prenom }) }),
    ...(aTexte ? {} : { texteLibre: remplirModele(modele.texte, { prenom }) }),
  };
}
