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
import { reglementDitCumul } from "./challenge-encart";
import { jourParis } from "./autofacture-donnees";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import {
  archiverChallenge,
  creerBrouillon,
  depublierChallenge,
  estLisible,
  modifierBrouillon,
  modifierChallengeAVenir,
  publierChallenge,
  remplacerChallenge,
  type ChangementChallenge,
  type ResultatGeste,
} from "./challenge-donnees";
import { MESSAGES_GESTE } from "./challenge-etat";
import {
  reprendreChallenge,
  suspendreChallenge,
  type ResultatSuspension,
  lireEtatConsoleChallenge,
} from "./challenge-suspension";
import { rafraichirPagePubliqueChallenges } from "./challenge-public-rafraichir";
import { CARTES_PROPRES } from "./challenge-affiche-cartes";
import { periodesSeChevauchent, validerSaisie } from "./challenge-regles";
import {
  CLES_PROPRES,
  CLES_TEXTE,
  validerDefinition,
  type ChallengePaliersSaisi,
  type MarcheBrute,
  type TextesSaisis,
} from "./challenge-reglement-genere";
import {
  colonnesPropres,
  ecrireReglement,
  erreursDesReglesPropres,
  erreursDuReglement,
  refusDuReserve,
  type RegleComplete,
} from "./challenge-regles-propres";
import { lireReglagesChallenges } from "./challenge-reglages";
import { demarragePublie, reservationDe, type Reservation } from "./challenge-periode-personne";
import { empreinteProgrammee } from "./challenge-publication-programmee";
import { publicationProgrammeeActive } from "./interrupteur-challenges-publication-programmee";
import { prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import { regleProprePourChacun } from "./challenge-niveaux";
import { niveauDe } from "./challenge-paliers";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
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

const PRIX_CONSOLE_DIFFERENT =
  "Le prix minimum réglé dans la console n'est pas celui du serveur : faites-les accorder d'abord.";
const PRIX_NON_REGLE = "Le prix minimum d'une Journée n'est pas réglé : réglez-le d'abord.";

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
      const r = await modifierBrouillon(id, saisie.valeur, s.adminId);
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
  const retour = id && (await programmationPerdue(id)) ? "programmation_a_refaire" : "brouillon";
  redirect(`${liste()}/${cible}?retour=${retour}`);
}

/** Lecture de secours après un refus : en panne, on garde le refus. */
async function estDejaPublie(id: string): Promise<boolean> {
  try {
    const c = await prisma.challengeApporteur.findUnique({
      where: { id },
      select: { statut: true },
    });
    return c?.statut === "publie";
  } catch {
    return false;
  }
}

/** Une modification enregistrée d'un brouillon programmé : sa publication n'aura plus lieu. */
async function programmationPerdue(id: string): Promise<boolean> {
  if (!publicationProgrammeeActive()) return false;
  try {
    const c = await prisma.challengeApporteur.findUnique({
      where: { id },
    });
    // Même question que le passage du jour dit : enregistré sans rien changer, elle a toujours lieu.
    return (
      c?.statut === "brouillon" &&
      !!c.publicationProgrammeeLe &&
      (await empreinteProgrammee(c)) !== c.programmeeEmpreinte
    );
  } catch {
    return false;
  }
}

/** Une règle propre à chacun ne s'annonce pas : l'écran ne propose rien, la case n'est pas exigée. */
async function sansAnnonce(id: string): Promise<boolean> {
  if (!challengesPaliersActifs()) return false;
  const c = await prisma.challengeApporteur
    .findUnique({ where: { id }, select: { niveau: true } })
    .catch(() => null);
  return c !== null && regleProprePourChacun(c);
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
    challengesAnnonceActifs() &&
    challengesEspaceActifs() &&
    peutEngager(s.role, "decider_annonce") &&
    !(await sansAnnonce(id));
  if (annonceAutorisee && texte(fd, "case6") !== "oui") return retourne("cases");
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
  // Deux personnes, ou un double clic : le geste est fait, ne pas l'afficher comme raté.
  if (
    (code === "publication" || code === "pas_publiable" || code === "modifie") &&
    (await estDejaPublie(id))
  )
    redirect(`${liste()}/${id}?retour=deja_publie`);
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
    const r = await archiverChallenge(id, s.adminId);
    if (r.ok) {
      await tracer("challenge_apporteur.archive", id, s.adminId, {});
    } else code = r.code;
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
  // Les niveaux de la version en cours : une modification garde les anciens.
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: { version: true },
  });
  return prisma.challengePalier.count({
    where: { challengeId, versionReglement: c?.version ?? 1 },
  });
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
  const textes = Object.fromEntries(
    [...CLES_TEXTE, ...CLES_PROPRES, "reserve" as const].map((k) => [k, texte(fd, k)]),
  ) as TextesSaisis;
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

const PAS_DE_DEMARRAGE =
  "Impossible de réserver ce challenge : il faut exactement un challenge « Premiers pas » publié et complet.";

/**
 * La réservation de la saisie. Un challenge existant garde la sienne ; un nouveau la prend sur la case, qui
 * désigne le seul démarrage publié.
 */
async function reservationSaisie(
  coche: boolean,
  id: string,
): Promise<{ ok: true; valeur: Reservation | null } | { ok: false; message: string }> {
  const existant = UUID.test(id)
    ? await prisma.challengeApporteur.findUnique({
        where: { id },
        select: { reserveApresId: true },
      })
    : null;
  if (existant?.reserveApresId) {
    const r = await reservationDe(existant.reserveApresId);
    return r
      ? { ok: true, valeur: r }
      : { ok: false, message: MESSAGES_ERREUR.reserve_reference_absente };
  }
  if (!coche) return { ok: true, valeur: null };
  const r = await demarragePublie();
  return r ? { ok: true, valeur: r } : { ok: false, message: PAS_DE_DEMARRAGE };
}

/** La saisie et les réglages copiés : ce que le règlement doit dire. */
function regleSaisie(
  v: ChallengePaliersSaisi,
  prixNetMinimumCents: number | null,
  carenceJours: number | null,
): RegleComplete & Pick<ChallengePaliersSaisi, "marches"> {
  return {
    niveau: v.niveau,
    debutLe: v.debutLe,
    finLe: v.finLe,
    paiementJusquAu: v.paiementJusquAu,
    marches: v.marches,
    prixNetMinimumCents,
    carenceJours,
    propres: v.propres,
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
    const def = validerDefinition(
      textes,
      marches,
      nombre(reglages.marches_max.valeur) ?? 1,
      challengesCooptationActifs(),
    );
    if (!def.ok) return reste(def.erreurs.join(" "));
    const v = def.valeur;
    const prixMinimum = nombre(reglages.prix_net_minimum_cents.valeur);
    const carence = nombre(reglages.carence_jours.valeur);
    // Le calcul lit le réglage du SERVEUR : un autre montant en console rendrait le texte impubliable.
    if (prixMinimum !== prixMinimumJourneeCents()) return reste(PRIX_CONSOLE_DIFFERENT);

    // Sans prix minimum, le texte généré n'en parlerait pas et les Journées bradées compteraient.
    if (prixMinimum === null) return reste(PRIX_NON_REGLE);

    const reservation = await reservationSaisie(textes.reserve === "oui", texte(fd, "id"));
    if (!reservation.ok) return reste(reservation.message);
    const reserve = reservation.valeur;
    const regle = { ...regleSaisie(v, prixMinimum, carence), reserve };
    if (texte(fd, "geste") === "generer") {
      const manques = erreursDesReglesPropres(regle);
      if (manques.length) return reste(manques.join(" "));
      textes.reglement = ecrireReglement(regle);
      return reste(null);
    }

    if (texte(fd, "geste") !== "enregistrer") return reste("Geste inconnu.");
    const reglement = textes.reglement.trim();
    const erreurs = erreursDuReglement(v.titre, reglement, regle);
    if (erreurs.length) return reste(erreurs.join(" "));
    const refusReserve = refusDuReserve(
      { niveau: v.niveau, reglement, reserveApresId: reserve?.apresId ?? null },
      reserve?.reference,
    );
    if (refusReserve) return reste(MESSAGES_ERREUR[refusReserve]);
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
          cumulMention: reglementDitCumul(reglement),
          statut: "brouillon",
          creePar: s.adminId,
          niveau: v.niveau,
          ...(reserve ? { reserveApresId: reserve.apresId } : {}),
          version: 1,
          ...colonnesPropres(v.niveau, v.propres),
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

/* ── Modifier, dépublier, remplacer un challenge à venir (fiche CH-17) ───────────────────────── */

export type EtatGesteChallenge = { etat: "initial" } | { etat: "erreur"; message: string };

const CONFIRMEZ = "Cochez la case pour confirmer.";

const erreurGeste = (message: string): EtatGesteChallenge => ({ etat: "erreur", message });

/** Les deux réglages (console et niveaux) et le rôle qui publie. */
async function gardeGeste(
  fd: FormData,
): Promise<{ ok: true; id: string; adminId: string } | { ok: false; message: string }> {
  if (!challengesPaliersActifs()) return { ok: false, message: MESSAGES_GESTE.eteint };
  const s = await sessionArgent("publier_challenge");
  if (!s.ok) return { ok: false, message: s.message };
  const id = texte(fd, "id");
  if (!UUID.test(id)) return { ok: false, message: MESSAGES_GESTE.inconnu };
  return { ok: true, id, adminId: s.adminId };
}

async function executerGeste(
  action: string,
  id: string,
  adminId: string,
  geste: () => Promise<ResultatGeste>,
): Promise<{ ok: true; cible: string } | { ok: false; message: string }> {
  let r: ResultatGeste;
  try {
    r = await geste();
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: `apporteurs-challenge-${action}` },
    });
    return { ok: false, message: MESSAGES_GESTE.echec };
  }
  if (!r.ok) return { ok: false, message: r.message };
  await tracer(`challenge_apporteur.${action}`, id, adminId, {});
  revalidatePath(liste());
  await rafraichirPagePubliqueChallenges();
  return { ok: true, cible: r.nouveauId ?? id };
}

/** La saisie, à niveaux (`marche_seuil` présent) ou à un seul seuil. */
async function lireChangement(
  fd: FormData,
): Promise<{ ok: true; valeur: ChangementChallenge } | { ok: false; message: string }> {
  if (!fd.has("marche_seuil")) {
    const v = validerSaisie(valeursDe(fd));
    if (!v.ok) return { ok: false, message: v.erreurs.join(" ") };
    const s = v.valeur;
    return {
      ok: true,
      valeur: {
        titre: s.titre,
        debutLe: s.debutLe,
        finLe: s.finLe,
        paiementJusquAu: s.paiementJusquAu,
        reglement: s.reglement,
        affiche: s.affiche ?? null,
        marches: [
          {
            seuil: s.seuil,
            montantHtCents: s.primeHtCents,
            typeRecompense: "argent",
            libelleRecompense: null,
          },
        ],
      },
    };
  }
  const { textes, marches } = lireSaisiePaliers(fd);
  const reglages = await lireReglagesChallenges();
  const nombre = (v: number | string | null): number | null => (typeof v === "number" ? v : null);
  const def = validerDefinition(
    textes,
    marches,
    nombre(reglages.marches_max.valeur) ?? 1,
    challengesCooptationActifs(),
  );
  if (!def.ok) return { ok: false, message: def.erreurs.join(" ") };
  const v = def.valeur;
  // Mêmes refus que la création : le calcul lit le réglage du SERVEUR.
  const prixMinimum = nombre(reglages.prix_net_minimum_cents.valeur);
  if (prixMinimum !== prixMinimumJourneeCents())
    return { ok: false, message: PRIX_CONSOLE_DIFFERENT };
  if (prixMinimum === null) return { ok: false, message: PRIX_NON_REGLE };
  const reglement = textes.reglement.trim();
  const erreurs = erreursDuReglement(
    v.titre,
    reglement,
    regleSaisie(v, prixMinimum, nombre(reglages.carence_jours.valeur)),
  );
  if (erreurs.length) return { ok: false, message: erreurs.join(" ") };
  // La case ne se change pas ici : un challenge réservé le reste, et son règlement doit le dire.
  const reservation = await reservationSaisie(false, texte(fd, "id"));
  if (!reservation.ok) return reservation;
  const refusReserve = refusDuReserve(
    { niveau: v.niveau, reglement, reserveApresId: reservation.valeur?.apresId ?? null },
    reservation.valeur?.reference,
  );
  if (refusReserve) return { ok: false, message: MESSAGES_ERREUR[refusReserve] };
  return {
    ok: true,
    valeur: {
      titre: v.titre,
      debutLe: v.debutLe,
      finLe: v.finLe,
      paiementJusquAu: v.paiementJusquAu,
      reglement,
      marches: v.marches,
      presentation: {
        niveau: v.niveau,
        theme: v.theme,
        saison: v.saison,
        couleurFamille: v.couleurFamille,
        accrocheEmail: v.accrocheEmail,
      },
      propres: v.propres,
    },
  };
}

/** Modifie un challenge que personne n'a vu : brouillon à niveaux, ou publié non annoncé. */
export async function modifierChallengePublieAction(
  _prev: EtatGesteChallenge,
  fd: FormData,
): Promise<EtatGesteChallenge> {
  const g = await gardeGeste(fd);
  if (!g.ok) return erreurGeste(g.message);
  if (texte(fd, "confirmer") !== "oui") return erreurGeste(CONFIRMEZ);
  let saisie: Awaited<ReturnType<typeof lireChangement>>;
  try {
    saisie = await lireChangement(fd);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-challenge-modifier" },
    });
    return erreurGeste(MESSAGES_GESTE.echec);
  }
  if (!saisie.ok) return erreurGeste(saisie.message);
  const changement = saisie.valeur;
  const r = await executerGeste("modifie", g.id, g.adminId, () =>
    modifierChallengeAVenir(g.id, g.adminId, texte(fd, "version"), changement, {
      confirmeVisibleAussitot: texte(fd, "case4") === "oui",
      confirmeAffiche: texte(fd, "case5") === "oui",
    }),
  );
  if (!r.ok) return erreurGeste(r.message);
  const retour = (await programmationPerdue(r.cible)) ? "programmation_a_refaire" : "modifie";
  redirect(`${liste()}/${r.cible}?retour=${retour}`);
}

export async function depublierChallengeAction(
  _prev: EtatGesteChallenge,
  fd: FormData,
): Promise<EtatGesteChallenge> {
  const g = await gardeGeste(fd);
  if (!g.ok) return erreurGeste(g.message);
  if (texte(fd, "confirmer") !== "oui") return erreurGeste(CONFIRMEZ);
  const r = await executerGeste("depublie", g.id, g.adminId, () =>
    depublierChallenge(g.id, g.adminId, texte(fd, "version")),
  );
  if (!r.ok) return erreurGeste(r.message);
  redirect(`${liste()}/${r.cible}?retour=depublie`);
}

export async function remplacerChallengeAction(
  _prev: EtatGesteChallenge,
  fd: FormData,
): Promise<EtatGesteChallenge> {
  const g = await gardeGeste(fd);
  if (!g.ok) return erreurGeste(g.message);
  if (texte(fd, "confirmer") !== "oui") return erreurGeste(CONFIRMEZ);
  const r = await executerGeste("remplace", g.id, g.adminId, () =>
    remplacerChallenge(g.id, g.adminId, texte(fd, "version")),
  );
  if (!r.ok) return erreurGeste(r.message);
  redirect(`${liste()}/${r.cible}?retour=remplace`);
}

/* ── Suspendre et reprendre un challenge annoncé (fiche CH-03) ───────────────────────────────── */

async function gesteSuspension(
  fd: FormData,
  action: "suspendu" | "repris",
  geste: (id: string, adminId: string) => Promise<ResultatSuspension>,
): Promise<EtatGesteChallenge> {
  const g = await gardeGeste(fd);
  if (!g.ok) return erreurGeste(g.message);
  if (texte(fd, "confirmer") !== "oui") return erreurGeste(CONFIRMEZ);
  const r = await executerGeste(action, g.id, g.adminId, async () => {
    const s = await geste(g.id, g.adminId);
    return s.ok ? s : { ok: false, code: "echec", message: s.message };
  });
  if (!r.ok) {
    // Une autre demande vient de faire le même geste : il est fait.
    const etat = await lireEtatConsoleChallenge(g.id).catch(() => null);
    if (etat && !!etat.suspendu === (action === "suspendu"))
      redirect(`${liste()}/${g.id}?retour=deja_${action}`);
    return erreurGeste(r.message);
  }
  redirect(`${liste()}/${g.id}?retour=${action}`);
}

export async function suspendreChallengeAction(
  _prev: EtatGesteChallenge,
  fd: FormData,
): Promise<EtatGesteChallenge> {
  return gesteSuspension(fd, "suspendu", (id, adminId) =>
    suspendreChallenge(id, adminId, texte(fd, "version"), texte(fd, "raison")),
  );
}

export async function reprendreChallengeAction(
  _prev: EtatGesteChallenge,
  fd: FormData,
): Promise<EtatGesteChallenge> {
  return gesteSuspension(fd, "repris", (id, adminId) =>
    reprendreChallenge(id, adminId, texte(fd, "version")),
  );
}
