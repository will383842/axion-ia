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
  estLisible,
  modifierBrouillon,
  publierChallenge,
} from "./challenge-donnees";
import { rafraichirPagePubliqueChallenges } from "./challenge-public-rafraichir";
import { CARTES_PROPRES } from "./challenge-affiche-cartes";
import { periodesSeChevauchent, validerSaisie } from "./challenge-regles";
import {
  CLES_TEXTE,
  genererReglement,
  validerDefinition,
  validerReglementPaliers,
  type ChallengePaliersSaisi,
  type MarcheBrute,
  type TextesSaisis,
} from "./challenge-reglement-genere";
import { lireReglagesChallenges } from "./challenge-reglages";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { niveauDe } from "./challenge-paliers";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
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
      if ((await nombreDeNiveaux(id)) > 0)
        return {
          etat: "erreur",
          message:
            "Ce challenge a des niveaux : reprenez-le depuis « Nouveau challenge » (les niveaux ne se modifient pas ici).",
          valeurs,
        };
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

/**
 * Nombre de niveaux enregistrés pour un challenge (0 : challenge à un seuil). Une lecture en échec
 * lève : l'enregistrement est refusé plutôt que de traiter un challenge à niveaux comme un autre.
 */
async function nombreDeNiveaux(challengeId: string): Promise<number> {
  return prisma.challengePalier.count({ where: { challengeId } });
}

export type EtatFormulairePaliers =
  | { etat: "initial" }
  | {
      etat: "saisie";
      /** Change à chaque retour : le formulaire se redessine avec les valeurs rendues. */
      tour: number;
      message: string | null;
      textes: TextesSaisis;
      marches: MarcheBrute[];
    };

function lireSaisiePaliers(fd: FormData): { textes: TextesSaisis; marches: MarcheBrute[] } {
  const textes = Object.fromEntries(CLES_TEXTE.map((k) => [k, texte(fd, k)])) as TextesSaisis;
  const tous = (cle: string) => fd.getAll(cle).map((v) => (typeof v === "string" ? v : ""));
  const seuils = tous("marche_seuil").slice(0, 20);
  const montants = tous("marche_montant");
  const types = tous("marche_type");
  const libelles = tous("marche_libelle");
  return {
    textes,
    marches: seuils.map((seuil, i) => ({
      seuil,
      montant: montants[i] ?? "",
      type: types[i] ?? "",
      libelle: libelles[i] ?? "",
    })),
  };
}

/** Un challenge publié (ou arrêté après son début) de même niveau couvre-t-il la période ? */
async function chevaucheMemeNiveau(s: ChallengePaliersSaisi): Promise<boolean> {
  const publies = await prisma.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
    select: {
      niveau: true,
      debutLe: true,
      finLe: true,
      statut: true,
      publieAt: true,
      archiveAt: true,
    },
  });
  // Un niveau vide vaut « mensuel » : on compare ici, jamais par un filtre sur la colonne.
  return publies.some(
    (p) =>
      estLisible(p) &&
      niveauDe(p) === s.niveau &&
      periodesSeChevauchent(
        { debutLe: s.debutLe, finLe: s.finLe },
        {
          debutLe: p.debutLe.toISOString().slice(0, 10),
          finLe: p.finLe.toISOString().slice(0, 10),
        },
      ),
  );
}

/**
 * Challenge à plusieurs niveaux : « générer » écrit le règlement sans rien enregistrer ;
 * « enregistrer » crée un BROUILLON (challenge et niveaux dans la même transaction).
 */
export async function creerChallengePaliersAction(
  prev: EtatFormulairePaliers,
  fd: FormData,
): Promise<EtatFormulairePaliers> {
  const { textes, marches } = lireSaisiePaliers(fd);
  const reste = (message: string | null): EtatFormulairePaliers => ({
    etat: "saisie",
    tour: prev.etat === "saisie" ? prev.tour + 1 : 1,
    message,
    textes,
    marches,
  });
  // Le rôle d'abord : un compte sans droit n'apprend pas si le programme est allumé.
  const s = await sessionArgent();
  if (!s.ok) return reste(s.message);
  if (!challengesPaliersActifs()) return reste(MESSAGES_ERREUR.eteint);

  let cible: string;
  try {
    const reglages = await lireReglagesChallenges();
    const nombre = (v: number | string | null): number | null => (typeof v === "number" ? v : null);
    const def = validerDefinition(textes, marches, nombre(reglages.marches_max.valeur) ?? 1);
    if (!def.ok) return reste(def.erreurs.join(" "));
    const v = def.valeur;
    const prixMinimum = nombre(reglages.prix_net_minimum_cents.valeur);
    const carence = nombre(reglages.carence_jours.valeur);
    // Le calcul lit le réglage du SERVEUR : un autre montant en console rendrait le texte impubliable.
    if (prixMinimum !== prixMinimumJourneeCents())
      return reste(
        "Le prix minimum réglé dans la console n'est pas celui du serveur : faites-les accorder d'abord.",
      );

    // Sans prix minimum, le texte généré n'en parlerait pas et les Journées bradées compteraient.
    if (prixMinimum === null)
      return reste("Le prix minimum d'une Journée n'est pas réglé : réglez-le d'abord.");

    if (texte(fd, "geste") === "generer") {
      textes.reglement = genererReglement({
        debutLe: v.debutLe,
        finLe: v.finLe,
        paiementJusquAu: v.paiementJusquAu,
        marches: v.marches,
        prixNetMinimumCents: prixMinimum,
        carenceJours: carence,
      });
      return reste(null);
    }

    if (texte(fd, "geste") !== "enregistrer") return reste("Geste inconnu.");
    const reglement = textes.reglement.trim();
    const erreurs = validerReglementPaliers(v.titre, reglement, {
      ...v,
      prixNetMinimumCents: prixMinimum,
      carenceJours: carence,
    });
    if (erreurs.length) return reste(erreurs.join(" "));
    if (await chevaucheMemeNiveau(v))
      return reste("Un challenge publié de même type couvre déjà une partie de cette période.");

    const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
    const premiere = v.marches[0]!;
    cible = await prisma.$transaction(async (tx) => {
      const c = await tx.challengeApporteur.create({
        data: {
          titre: v.titre,
          debutLe: jour(v.debutLe),
          finLe: jour(v.finLe),
          paiementJusquAu: jour(v.paiementJusquAu),
          produit: "journee-ia",
          critere: "facturees_dans_la_periode",
          // La première marche : c'est elle que lisent les écrans à un seul seuil.
          seuil: premiere.seuil,
          primeHtCents: premiere.montantHtCents,
          reglement,
          statut: "brouillon",
          creePar: s.adminId,
          niveau: v.niveau,
          version: 1,
          typeLigne: "marches",
          produitsEligibles: ["journee-ia"],
          // Réglages COPIÉS : un changement global ne touchera plus ce challenge.
          prixNetMinimumCents: prixMinimum,
          carenceJours: carence,
          theme: v.theme,
          saison: v.saison,
          couleurFamille: v.couleurFamille,
          accrocheEmail: v.accrocheEmail,
        },
        select: { id: true },
      });
      await tx.challengePalier.createMany({
        data: v.marches.map((m, i) => ({
          challengeId: c.id,
          versionReglement: 1,
          rang: i + 1,
          seuilJournees: m.seuil,
          montantHtCents: m.montantHtCents,
          libelle: `Niveau ${i + 1}`,
          typeRecompense: m.typeRecompense,
          libelleRecompense: m.libelleRecompense,
        })),
      });
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: c.id,
          apres: {
            statut: "brouillon",
            niveaux: v.marches.length,
            ...(UUID.test(texte(fd, "depuis")) ? { reprisDe: texte(fd, "depuis") } : {}),
          },
          auteur: s.adminId,
          motif: "création",
        },
      });
      return c.id;
    });
    await tracer("challenge_apporteur.cree", cible, s.adminId, { titre: v.titre });
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-paliers-creer" },
    });
    return reste("Enregistrement impossible. Réessayez.");
  }
  revalidatePath(liste());
  redirect(`${liste()}/nouveau?vu=${cible}`);
}

/**
 * Met un brouillon à l'écart (statut « archivé », jamais une suppression). Un brouillon n'ayant
 * jamais été publié, il reste invisible des apporteurs.
 */
export async function ecarterBrouillonAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const page = `${liste()}/nouveau`;
  const s = await sessionArgent();
  if (!s.ok) redirect(`${liste()}?erreur=${s.code}`);
  if (!challengesPaliersActifs()) redirect(liste());
  if (!UUID.test(id) || texte(fd, "confirmer") !== "oui") redirect(`${page}?ecart=non`);
  let ok = false;
  try {
    // Le geste et sa trace dans la même transaction : jamais l'un sans l'autre.
    ok = await prisma.$transaction(async (tx) => {
      const r = await tx.challengeApporteur.updateMany({
        where: { id, statut: "brouillon", publieAt: null },
        data: { statut: "archive", archiveAt: new Date() },
      });
      if (r.count !== 1) return false;
      await tx.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: id,
          avant: { statut: "brouillon" },
          apres: { statut: "archive" },
          auteur: s.adminId,
          motif: "brouillon mis à l'écart",
        },
      });
      return true;
    });
    if (ok) await tracer("challenge_apporteur.ecarte", id, s.adminId, {});
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-ecarter" },
    });
  }
  revalidatePath(liste());
  redirect(`${page}?ecart=${ok ? "oui" : "non"}`);
}
