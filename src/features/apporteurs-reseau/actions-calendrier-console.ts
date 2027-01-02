// Challenges d'apporteurs — le CALENDRIER en console (lot 5-D3) : importer, exporter, dupliquer,
// programmer. Écriture des brouillons : administrateurs (`facturer`). Programmer ou annuler une
// publication : super administrateur (`publier_challenge`). Publier plusieurs brouillons d'un seul
// accord : super administrateur, tout ou rien. Éteint = refus. Aucun e-mail ne part d'ici.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { jourParis } from "./autofacture-donnees";
import { publierPlusieurs } from "./challenge-donnees";
import { dupliquerAnnee, dupliquerChallenge, exporterCalendrier } from "./challenge-duplication";
import {
  importerCalendrier,
  simulerImportCalendrier,
  TAILLE_MAX_CALENDRIER,
  type LigneImport,
} from "./challenge-import";
import { MESSAGES_ERREUR } from "./challenge-messages";
import { regleProprePourChacun } from "./challenge-niveaux";
import { chargerReferences } from "./challenge-periode-personne";
import { citeUneSomme } from "./challenge-public";
import { rafraichirPagePubliqueChallenges } from "./challenge-public-rafraichir";
import { annulerProgrammation, programmerPublication } from "./challenge-publication-programmee";
import { jourAnnonce, periodesSeChevauchent } from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";
import { compterDestinataires } from "./etape-annonce-challenge";
import { challengesAnnonceActifs } from "./interrupteur-challenges-annonce";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesEspaceActifs } from "./interrupteur-challenges-espace";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { publicationProgrammeeActive } from "./interrupteur-challenges-publication-programmee";
import { erreurNeutre } from "./nom-erreur-neutre";

/** Raison du refus de programmer ; `null` avant tout envoi. */
export type EtatProgrammation = { message: string | null };

export type EtatCalendrier =
  | { etat: "initial" }
  | { etat: "erreur"; message: string }
  | { etat: "rapport"; message: string; lignes: LigneImport[] }
  | { etat: "export"; json: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const chemin = () => adminPath("fr", "apporteurs/challenges/calendrier");
const texte = (fd: FormData, k: string): string => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

// Le rôle est regardé AVANT le programme à niveaux : un rôle sans droit n'apprend rien de l'état.
async function session(
  acte: "facturer" | "publier_challenge",
): Promise<
  { ok: true; adminId: string; role: string | undefined } | { ok: false; message: string }
> {
  if (!challengesConsoleActifs()) return { ok: false, message: MESSAGES_ERREUR.eteint };
  const s = await auth();
  if (!s?.user?.id) return { ok: false, message: MESSAGES_ERREUR.session };
  const role = (s.user as { role?: string }).role;
  if (!peutEngager(role, acte)) return { ok: false, message: MESSAGES_ERREUR.role };
  if (!challengesPaliersActifs()) return { ok: false, message: MESSAGES_ERREUR.eteint };
  return { ok: true, adminId: s.user.id, role };
}

async function tracer(action: string, adminId: string, changes: object): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_apporteur",
        // `target_id` est un UUID : le geste porte sur le calendrier entier, donc pas de cible.
        changes,
      },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

function echec(err: unknown, action: string): EtatCalendrier {
  Sentry.captureException(erreurNeutre(err, "apporteurs"), { tags: { action } });
  return { etat: "erreur", message: "Opération impossible. Réessayez." };
}

const crees = (l: readonly LigneImport[]) => l.filter((x) => x.etat === "cree").length;

/** « simuler » n'écrit rien ; « importer » crée des brouillons. */
export async function importerCalendrierAction(
  _prev: EtatCalendrier,
  fd: FormData,
): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  const fichier = fd.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0)
    return { etat: "erreur", message: "Choisissez le fichier du calendrier." };
  if (fichier.size > TAILLE_MAX_CALENDRIER)
    return { etat: "erreur", message: "Fichier trop gros." };
  const pourDeBon = texte(fd, "geste") === "importer";
  try {
    const contenu = await fichier.text();
    const r = pourDeBon
      ? await importerCalendrier(contenu, s.adminId)
      : await simulerImportCalendrier(contenu);
    if (!r.ok) return { etat: "erreur", message: r.erreur };
    if (pourDeBon) {
      await tracer("challenge_apporteur.calendrier_importe", s.adminId, { crees: crees(r.lignes) });
      revalidatePath(chemin());
    }
    return {
      etat: "rapport",
      message: pourDeBon
        ? `${crees(r.lignes)} brouillon(s) créé(s). Rien n'est publié.`
        : "Essai à blanc : rien n'a été écrit.",
      lignes: r.lignes,
    };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-importer");
  }
}

export async function exporterCalendrierAction(): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  try {
    return { etat: "export", json: await exporterCalendrier() };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-exporter");
  }
}

export async function dupliquerCalendrierAction(
  _prev: EtatCalendrier,
  fd: FormData,
): Promise<EtatCalendrier> {
  const s = await session("facturer");
  if (!s.ok) return { etat: "erreur", message: s.message };
  const id = texte(fd, "id");
  try {
    let lignes: LigneImport[] | null;
    if (texte(fd, "geste") === "annee")
      lignes = await dupliquerAnnee(Number(texte(fd, "annee")), s.adminId);
    else
      lignes = UUID.test(id)
        ? await dupliquerChallenge(id, Number(texte(fd, "mois")), s.adminId)
        : null;
    if (lignes === null)
      return { etat: "erreur", message: "Choisissez un challenge et un décalage de 1 à 24 mois." };
    await tracer("challenge_apporteur.calendrier_duplique", s.adminId, { crees: crees(lignes) });
    revalidatePath(chemin());
    return {
      etat: "rapport",
      message: `${crees(lignes)} brouillon(s) créé(s). Relisez chaque règlement : il est regénéré.`,
      lignes,
    };
  } catch (err) {
    return echec(err, "apporteurs-calendrier-dupliquer");
  }
}

/** Un refus rend SA raison, sans quitter la page (la saisie reste) ; un succès redirige. */
export async function programmerPublicationAction(
  _prev: EtatProgrammation,
  fd: FormData,
): Promise<EtatProgrammation> {
  const s = await session("publier_challenge");
  if (!s.ok) return { message: s.message };
  if (!publicationProgrammeeActive()) return { message: MESSAGES_ERREUR.eteint };
  const id = texte(fd, "id");
  if (!UUID.test(id) || texte(fd, "oui") !== "oui")
    return { message: "Cochez la case de l'accord." };
  // « et l'annoncer le 20 » (case décochée par défaut) : mêmes droits que `choisirAnnonceProgrammeeAction`.
  const annoncer = texte(fd, "annoncer") === "oui";
  if (annoncer && !peutEngager(s.role, "decider_annonce"))
    return { message: MESSAGES_ERREUR.role_annonce };
  if (annoncer && !(challengesAnnonceActifs() && challengesEspaceActifs()))
    return { message: MESSAGES_ERREUR.annonce_eteinte };
  try {
    const r = await programmerPublication({
      id,
      jour: texte(fd, "jour"),
      version: texte(fd, "version"),
      empreinte: texte(fd, "empreinte"),
      accord: texte(fd, "accord"),
      auteur: s.adminId,
      aujourdhui: jourParis(new Date()),
      confirmeDejaCommence: texte(fd, "dejaCommence") === "oui",
      confirmeAffiche: texte(fd, "affiche") === "oui",
      annoncer,
    });
    if (!r.ok) return { message: r.message };
  } catch (err) {
    echec(err, "apporteurs-calendrier-programmer");
    return { message: "Opération impossible. Réessayez." };
  }
  revalidatePath(chemin());
  return redirect(`${chemin()}?retour=programme`);
}

export async function annulerProgrammationAction(fd: FormData): Promise<void> {
  const s = await session("publier_challenge");
  const retour = (cle: "erreur" | "retour", m: string): never =>
    redirect(`${chemin()}?${cle}=${m}`);
  const id = texte(fd, "id");
  if (!s.ok) return retour("erreur", s.message === MESSAGES_ERREUR.eteint ? "eteint" : "refus");
  if (!UUID.test(id)) return retour("erreur", "refus");
  let ok = false;
  try {
    ok = (await annulerProgrammation(id, s.adminId)).ok;
  } catch (err) {
    echec(err, "apporteurs-calendrier-annuler");
  }
  if (!ok) return retour("erreur", "programmation");
  revalidatePath(chemin());
  return retour("retour", "annule");
}

// ── Publier plusieurs brouillons d'un seul accord ──────────────────────────────────────────────

export type EtatControle = "oui" | "non" | "inconnu";

export interface ControleDuLot {
  cle: "colonne" | "reference" | "page" | "annonce" | "recouvrement";
  libelle: string;
  etat: EtatControle;
}

export interface ChallengeRelu {
  id: string;
  /** La version lue ici : un brouillon modifié ensuite fait refuser tout le lot. */
  version: string;
  titre: string;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  /** `null` : illisibles. */
  niveaux: { seuil: number; montantHtCents: number }[] | null;
  reserve: boolean;
  /** Faux : règle propre à chacun, ce challenge ne s'annonce pas. */
  annoncable: boolean;
  jourAnnonce: string;
  /** Estimés aujourd'hui ; `null` : illisible. */
  destinataires: number | null;
  reglement: string;
  dejaCommence: boolean;
  cartes: boolean;
}

export type RelectureDuLot =
  | { ok: false; message: string }
  | {
      ok: true;
      controles: ControleDuLot[];
      challenges: ChallengeRelu[];
      annonceDisponible: boolean;
    };

const LOT_MAXIMUM = 50;
const LOT_CHANGE = "Relisez : un challenge a changé.";

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Les cases cochées : des identifiants distincts, ou rien. */
function lotCoche(ids: readonly unknown[]): string[] | null {
  const valides = ids.filter((x): x is string => typeof x === "string" && UUID.test(x));
  const distincts = [...new Set(valides)];
  return distincts.length >= 1 && distincts.length === ids.length && ids.length <= LOT_MAXIMUM
    ? distincts
    : null;
}

const annonceOuverte = (role: string | undefined): boolean =>
  peutEngager(role, "decider_annonce") && challengesAnnonceActifs() && challengesEspaceActifs();

const lireLot = (ids: string[]) =>
  prisma.challengeApporteur.findMany({
    where: { id: { in: ids }, statut: "brouillon" },
    orderBy: [{ debutLe: "asc" }, { id: "asc" }],
  });
type LigneDuLot = Awaited<ReturnType<typeof lireLot>>[number];

/** Une lecture en panne ne vaut jamais « oui ». */
async function controler(
  cle: ControleDuLot["cle"],
  libelle: string,
  lire: () => Promise<boolean>,
): Promise<ControleDuLot> {
  try {
    return { cle, libelle, etat: (await lire()) ? "oui" : "non" };
  } catch {
    return { cle, libelle, etat: "inconnu" };
  }
}

/** Les cinq contrôles, tous lus. `lignes` nulles (illisibles ou incomplètes) : « inconnu ». */
async function controlesDuLot(
  lignes: LigneDuLot[] | null,
  annoncer: boolean,
): Promise<ControleDuLot[]> {
  const lot = () => {
    if (!lignes) throw new Error("lot illisible");
    return lignes;
  };
  const reserves = () => lot().filter((c) => c.reserveApresId);
  return [
    await controler("colonne", "La colonne des réservés se lit en base", async () => {
      try {
        await prisma.challengeApporteur.findFirst({ select: { reserveApresId: true } });
        return true;
      } catch (err) {
        // Colonne absente : un « non » franc. Toute autre panne : « inconnu ».
        if ((err as { code?: string }).code === "P2022") return false;
        throw err;
      }
    }),
    await controler("reference", "Chaque réservé a sa référence publiée et complète", async () => {
      const coches = reserves();
      if (coches.length === 0) return true;
      const lues = await prisma.challengeApporteur.findMany({
        where: { id: { in: coches.map((c) => c.reserveApresId!) } },
        select: {
          id: true,
          statut: true,
          niveau: true,
          publieAt: true,
          reserveApresId: true,
          dureeIndividuelleJours: true,
          departAuPlusTotLe: true,
          entrantsJusquAu: true,
        },
      });
      const completes = new Set(
        lues
          .filter(
            (r) =>
              r.statut === "publie" &&
              r.niveau === "demarrage" &&
              r.publieAt &&
              !r.reserveApresId &&
              r.dureeIndividuelleJours &&
              r.departAuPlusTotLe &&
              r.entrantsJusquAu,
          )
          .map((r) => r.id),
      );
      return coches.every((c) => completes.has(c.reserveApresId!));
    }),
    await controler("page", "La page publique sait dire « réservé »", async () => {
      // Elle écrit « Après vos N premiers jours » : N se lit sur la référence, et le titre doit
      // passer les filtres de la page, sinon elle tait le challenge.
      const lus = await chargerReferences(reserves());
      return lus.every(
        (c) =>
          Boolean(c.reserveApres?.dureeIndividuelleJours) &&
          !citeUneSomme(c.titre) &&
          formulesInterdites(c.titre).length === 0,
      );
    }),
    await controler("annonce", "Chaque challenge coché s’annonce", async () =>
      annoncer ? !lot().some(regleProprePourChacun) : true,
    ),
    await controler("recouvrement", "Les challenges cochés ne se recouvrent pas", async () => {
      const periodes = lot().map((c) => ({ debutLe: enJour(c.debutLe), finLe: enJour(c.finLe) }));
      return periodes.every((a, i) =>
        periodes.slice(i + 1).every((b) => !periodesSeChevauchent(a, b)),
      );
    }),
  ];
}

async function relire(c: LigneDuLot, maintenant: Date): Promise<ChallengeRelu> {
  const annoncable = !regleProprePourChacun(c);
  const niveaux = await prisma.challengePalier
    .findMany({
      where: { challengeId: c.id, versionReglement: c.version ?? 1 },
      orderBy: { rang: "asc" },
    })
    .then((l) =>
      l.length
        ? l.map((p) => ({ seuil: p.seuilJournees, montantHtCents: p.montantHtCents }))
        : [{ seuil: c.seuil, montantHtCents: c.primeHtCents }],
    )
    .catch(() => null);
  const debutLe = enJour(c.debutLe);
  const finLe = enJour(c.finLe);
  return {
    id: c.id,
    version: c.majAt.toISOString(),
    titre: c.titre,
    debutLe,
    finLe,
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
    niveaux,
    reserve: Boolean(c.reserveApresId),
    annoncable,
    jourAnnonce: jourAnnonce({ debutLe, finLe, annonceDecideeAt: maintenant }),
    destinataires: annoncable ? await compterDestinataires(c, maintenant).catch(() => null) : null,
    reglement: c.reglement,
    dejaCommence: debutLe < jourParis(maintenant),
    cartes: Boolean(c.affiche),
  };
}

/** Ce qu'il faut relire avant le seul accord. N'écrit rien : ouvert à qui lit déjà le calendrier. */
export async function lireRelectureAction(ids: string[]): Promise<RelectureDuLot> {
  const s = await session("facturer");
  if (!s.ok) return { ok: false, message: s.message };
  const lot = Array.isArray(ids) ? lotCoche(ids) : null;
  if (!lot) return { ok: false, message: "Cochez au moins un brouillon." };
  const maintenant = new Date();
  const annonceDisponible = annonceOuverte(s.role);
  const lignes = await lireLot(lot).catch(() => null);
  const complet = lignes?.length === lot.length ? lignes : null;
  const challenges: ChallengeRelu[] = [];
  for (const c of lignes ?? []) challenges.push(await relire(c, maintenant));
  return {
    ok: true,
    controles: await controlesDuLot(complet, annonceDisponible),
    challenges,
    annonceDisponible,
  };
}

async function tousPublies(ids: string[]): Promise<boolean> {
  try {
    const n = await prisma.challengeApporteur.count({
      where: { id: { in: ids }, statut: "publie" },
    });
    return n === ids.length;
  } catch {
    return false;
  }
}

/** Le seul accord. Rend la raison d'un refus, ou ce qu'il faut dire au retour sur le calendrier. */
async function publierLeLot(
  fd: FormData,
): Promise<{ message: string } | { retour: "publies" | "deja_publie" }> {
  const s = await session("publier_challenge");
  if (!s.ok) return { message: s.message };
  const ids = lotCoche(fd.getAll("id"));
  if (!ids) return { message: "Cochez au moins un brouillon." };
  const annoncer = texte(fd, "annoncer") === "oui";
  if (annoncer && !peutEngager(s.role, "decider_annonce"))
    return { message: MESSAGES_ERREUR.role_annonce };
  if (annoncer && !annonceOuverte(s.role)) return { message: MESSAGES_ERREUR.annonce_eteinte };
  if (texte(fd, "nombre").trim() !== String(ids.length))
    return { message: `Pour confirmer, tapez le nombre de challenges cochés : ${ids.length}.` };

  const lignes = await lireLot(ids).catch(() => null);
  const change =
    lignes !== null &&
    (lignes.length !== ids.length ||
      lignes.some((c) => c.majAt.toISOString() !== texte(fd, `version-${c.id}`)));
  if (change) return (await tousPublies(ids)) ? { retour: "deja_publie" } : { message: LOT_CHANGE };
  const refuses = (await controlesDuLot(lignes, annoncer)).filter((c) => c.etat !== "oui");
  if (refuses.length || !lignes)
    return {
      message: `Accord refusé : ${refuses.map((c) => `${c.libelle} : ${c.etat}`).join(" ; ")}.`,
    };

  try {
    const r = await publierPlusieurs(
      lignes.map((c) => ({ id: c.id, version: c.majAt.toISOString() })),
      s.adminId,
      {
        aujourdhui: jourParis(new Date()),
        confirmeDejaCommence: texte(fd, "dejaCommence") === "oui",
        confirmeAffiche: texte(fd, "affiche") === "oui",
        annoncer,
      },
    );
    if (!r.ok) {
      if (r.cause) echec(r.cause, "apporteurs-calendrier-publier-plusieurs");
      if (await tousPublies(ids)) return { retour: "deja_publie" };
      if (r.code === "modifie" || r.code === "pas_publiable") return { message: LOT_CHANGE };
      return { message: `${lignes.find((c) => c.id === r.id)!.titre} : ${r.message}` };
    }
  } catch (err) {
    // Deux accords au même instant : l'autre a gagné, rien de celui-ci n'est écrit.
    if (await tousPublies(ids)) return { retour: "deja_publie" };
    echec(err, "apporteurs-calendrier-publier-plusieurs");
    return { message: "Publication impossible. Réessayez." };
  }
  for (const c of lignes) {
    await tracerPublication("challenge_apporteur.publie", s.adminId, c.id, {});
    if (annoncer && !regleProprePourChacun(c))
      await tracerPublication("challenge_apporteur.annonce_decidee", s.adminId, c.id, {
        origine: "publication",
      });
  }
  return { retour: "publies" };
}

/** La même trace qu'une publication seule : une ligne par challenge. */
async function tracerPublication(
  action: string,
  adminId: string,
  targetId: string,
  changes: object,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_apporteur",
        targetId,
        changes,
      },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

/** Publier plusieurs brouillons : un refus reste sur la page de relecture, un succès redirige. */
export async function publierPlusieursAction(
  _prev: EtatProgrammation,
  fd: FormData,
): Promise<EtatProgrammation> {
  const r = await publierLeLot(fd);
  if ("message" in r) return r;
  revalidatePath(chemin());
  revalidatePath(adminPath("fr", "apporteurs/challenges"));
  await rafraichirPagePubliqueChallenges();
  return redirect(`${chemin()}?retour=${r.retour}`);
}
