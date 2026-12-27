// Challenges d'apporteurs (invitation libre) — actions de la console.
//
// Écrire un brouillon : même garde que la facturation (`peutEngager(role, "facturer")`, super-admin
// et admin). PUBLIER et ARCHIVER engagent une prime : acte `publier_challenge`, super-admin seul.
// Écran éteint (interrupteur) = refus.
// Chaque geste est tracé au journal d'audit (qui, quand, quoi), sans jamais bloquer le geste.
// Aucun e-mail, aucun message à un apporteur ne part d'ici : la publication DÉCIDE de l'annonce
// (colonne `annonce_decision`), le worker l'envoie.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { jourParis } from "./autofacture-donnees";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import {
  archiverChallenge,
  creerBrouillon,
  modifierBrouillon,
  publierChallenge,
} from "./challenge-donnees";
import { rafraichirPagePubliqueChallenges } from "./challenge-public-rafraichir";
import { CARTES_PROPRES } from "./challenge-affiche-cartes";
import { validerSaisie } from "./challenge-regles";
import { MESSAGES_ERREUR, type CodeErreur } from "./challenge-messages";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { erreurNeutre } from "./nom-erreur-neutre";

export type EtatFormulaireChallenge =
  { etat: "initial" } | { etat: "erreur"; message: string; valeurs: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAMPS_CHALLENGE = [
  "titre",
  "debutLe",
  "finLe",
  "paiementJusquAu",
  "produit",
  "critere",
  "seuil",
  "primeHt",
  "reglement",
  "virementJours",
  "virementRepere",
  ...Object.keys(CARTES_PROPRES).map((k) => `carte_${k}`),
] as const;

type Session =
  { ok: true; adminId: string; role: string } | { ok: false; code: CodeErreur; message: string };

async function sessionArgent(
  acte: "facturer" | "publier_challenge" = "facturer",
): Promise<Session> {
  if (!challengesConsoleActifs())
    return { ok: false, code: "eteint", message: MESSAGES_ERREUR.eteint };
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: "session", message: MESSAGES_ERREUR.session };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, acte)) return { ok: false, code: "role", message: MESSAGES_ERREUR.role };
  return { ok: true, adminId: session.user.id, role: role as string };
}

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v : "";
}

function valeursDe(fd: FormData): Record<string, string> {
  return Object.fromEntries(CHAMPS_CHALLENGE.map((k) => [k, texte(fd, k)]));
}

async function tracer(
  action: string,
  id: string,
  adminId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_apporteur",
        targetId: id,
        changes: changes as object,
      },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

const liste = () => adminPath("fr", "apporteurs/challenges");

/** Création (sans `id`) ou modification d'un brouillon (avec `id`). Rien n'est publié ici. */
export async function enregistrerBrouillonAction(
  _prev: EtatFormulaireChallenge,
  fd: FormData,
): Promise<EtatFormulaireChallenge> {
  const valeurs = valeursDe(fd);
  const s = await sessionArgent();
  if (!s.ok) return { etat: "erreur", message: s.message, valeurs };
  const id = texte(fd, "id");
  if (id && !UUID.test(id)) return { etat: "erreur", message: "Challenge inconnu.", valeurs };
  const saisie = validerSaisie(valeurs);
  if (!saisie.ok) return { etat: "erreur", message: saisie.erreurs.join(" "), valeurs };
  let cible: string;
  try {
    if (id) {
      const r = await modifierBrouillon(id, saisie.valeur);
      if (!r.ok) return { etat: "erreur", message: r.message, valeurs };
      cible = id;
      await tracer("challenge_apporteur.modifie", id, s.adminId, { titre: saisie.valeur.titre });
    } else {
      cible = await creerBrouillon(saisie.valeur, s.adminId);
      await tracer("challenge_apporteur.cree", cible, s.adminId, { titre: saisie.valeur.titre });
    }
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-enregistrer" },
    });
    return { etat: "erreur", message: "Enregistrement impossible. Réessayez.", valeurs };
  }
  revalidatePath(liste());
  redirect(`${liste()}/${cible}?retour=brouillon`);
}

/** Publication : trois cases obligatoires, vérifiées ICI (jamais seulement par le navigateur). */
export async function publierChallengeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const retourne = (code: CodeErreur): never =>
    redirect(`${liste()}/${UUID.test(id) ? id : ""}?erreur=${code}`);
  const s = await sessionArgent("publier_challenge");
  if (!s.ok) return retourne(s.code);
  if (!UUID.test(id)) return redirect(`${liste()}?erreur=inconnu`);
  if (!["case1", "case2", "case3"].every((k) => texte(fd, k) === "oui")) return retourne("cases");
  // L'annonce par e-mail est décidée ICI, côté serveur (jamais d'après le navigateur) : les deux
  // interrupteurs allumés ET la case cochée. Un interrupteur éteint : publié, décision vide.
  // La décision d'annoncer n'est prise que si le rôle détient l'acte `decider_annonce` ; sinon la
  // case est ignorée et rien n'est annoncé.
  const annonceAutorisee =
    challengesAnnonceActifs() && challengesEspaceActifs() && peutEngager(s.role, "decider_annonce");
  if (annonceAutorisee && texte(fd, "case5") !== "oui") return retourne("cases");
  // Le `redirect` lève une exception : il reste HORS du `try`, sinon le `catch` l'avalerait.
  let code: CodeErreur | null = null;
  try {
    const r = await publierChallenge(id, s.adminId, texte(fd, "version"), {
      aujourdhui: jourParis(new Date()),
      confirmeDejaCommence: texte(fd, "case4") === "oui",
      annoncer: annonceAutorisee,
      confirmeAffiche: texte(fd, "case5") === "oui",
    });
    if (r.ok) {
      await tracer("challenge_apporteur.publie", id, s.adminId, {});
      if (annonceAutorisee)
        await tracer("challenge_apporteur.annonce_decidee", id, s.adminId, {
          origine: "publication",
        });
    } else code = r.code;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-publier" },
    });
    code = "publication";
  }
  if (code) return retourne(code);
  revalidatePath(liste());
  await rafraichirPagePubliqueChallenges();
  redirect(`${liste()}/${id}?retour=publie`);
}

export async function archiverChallengeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const vers = (cle: "erreur" | "retour", code: string, avecId = false): never =>
    redirect(`${liste()}${avecId ? `/${id}` : ""}?${cle}=${code}`);
  const s = await sessionArgent("publier_challenge");
  if (!s.ok) return vers("erreur", s.code);
  if (!UUID.test(id) || texte(fd, "confirmer") !== "oui")
    return vers("erreur", "confirmer_archivage");
  let code: CodeErreur | null = null;
  try {
    const r = await archiverChallenge(id);
    if (r.ok) await tracer("challenge_apporteur.archive", id, s.adminId, {});
    else code = r.code;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-archiver" },
    });
    code = "archivage";
  }
  if (code) return vers("erreur", code, true);
  revalidatePath(liste());
  await rafraichirPagePubliqueChallenges();
  return vers("retour", "archive");
}
