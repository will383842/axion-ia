/**
 * Annuaire des entreprises — la lecture côté serveur (V4-05). Pour l'écran « Trouver » (V4-06/07).
 *
 * L'appelant fournit `apporteurId` tiré du lien VÉRIFIÉ côté serveur, jamais d'un champ envoyé par le
 * navigateur. Le CRM ne reçoit ni apporteur ni disponibilité : la disponibilité est calculée ici.
 *
 * Éteint : rien n'est lu (ni base, ni mémoire, ni réseau). CRM muet, mal réglé ou hors contrat :
 * « indisponible », sans détail. Aucun SIRET, critère ni adresse au journal.
 */

import "server-only";

import { createHash } from "node:crypto";

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { annuaireActif } from "../interrupteur-annuaire";
import { enregistrerFicheOuverte } from "../verifications-enregistrees";
import {
  aDureeFixe,
  DUREE_REPONSE_MS,
  verifierDisponibilite,
  type Disponibilite,
} from "../verifier-disponibilite";
import {
  CHEMIN_FICHE,
  CHEMIN_RECHERCHE,
  configAnnuaire,
  corpsFiche,
  corpsRecherche,
  entetesSignes,
  lireReponseFiche,
  lireReponseRecherche,
  type EntrepriseAnnuaire,
  type FicheAnnuaire,
  type PageAnnuaire,
} from "./format";
import { annuaireOuvertPour } from "./ouverture";
import { preparerDemande, type DemandeAvecFiltres } from "./filtres/appliquer";
import { compterFiches, debitDemandes, figerDisponibilites } from "./plafonds";

export const MEMOIRE_MS = 10 * 60_000;
const MEMOIRE_MAX = 200;
const ATTENTE_CRM_MS = 4000;
const DISPONIBILITES_DE_FRONT = 4;

export type Refus =
  | "eteint"
  | "indisponible"
  | "plafond"
  | "trop_vite"
  | "critere_requis"
  | "demande_invalide"
  | "introuvable";

/** `null` : le CRM ne connaît pas l'établissement ; rien n'est alors affirmé. */
type AvecDisponibilite<T> = T & { disponibilite: Disponibilite | null };

export type ResultatRecherche =
  | {
      etat: "ok";
      entreprises: AvecDisponibilite<EntrepriseAnnuaire>[];
      suite: boolean;
      tropLarge: boolean;
    }
  | { etat: Refus };

export type ResultatFiche =
  { etat: "ok"; fiche: AvecDisponibilite<FicheAnnuaire> } | { etat: Refus };

/**
 * Réponses du CRM gardées 10 minutes dans le processus. Elles ne dépendent d'aucun apporteur ; la
 * disponibilité et les plafonds sont recalculés à chaque demande.
 */
const memoire = new Map<string, { expire: number; brut: string }>();

export function viderMemoireAnnuaire(): void {
  memoire.clear();
}

function garder(cle: string, brut: string, maintenant: number): void {
  // Pleine : on repart de zéro, plus simple qu'un tri et sans conséquence.
  if (memoire.size >= MEMOIRE_MAX) memoire.clear();
  memoire.set(cle, { expire: maintenant + MEMOIRE_MS, brut });
}

type ReponseCrm = { statut: 200; brut: string } | { statut: 400 } | { statut: 404 } | null;

async function demanderCrm<T>(
  chemin: string,
  corps: string,
  lire: (brut: string) => T | null,
): Promise<T | "introuvable" | "demande_invalide" | null> {
  const config = configAnnuaire();
  if (!config) {
    signaler("réglage absent ou refusé");
    return null;
  }
  const maintenant = Date.now();
  const cle = createHash("sha256").update(`${config.origine}${chemin}\n${corps}`).digest("hex");
  const gardee = memoire.get(cle);
  if (gardee && gardee.expire > maintenant) return lire(gardee.brut);

  const reponse = await appeler(
    config.origine,
    chemin,
    corps,
    entetesSignes(config, chemin, corps),
  );
  if (!reponse) return null;
  if (reponse.statut === 404) return "introuvable";
  if (reponse.statut === 400) return "demande_invalide";
  const lue = lire(reponse.brut);
  if (lue === null) {
    signaler("réponse hors contrat");
    return null;
  }
  garder(cle, reponse.brut, maintenant);
  return lue;
}

async function appeler(
  origine: string,
  chemin: string,
  corps: string,
  entetes: Record<string, string>,
): Promise<ReponseCrm> {
  try {
    const r = await fetch(`${origine}${chemin}`, {
      method: "POST",
      headers: entetes,
      body: corps,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(ATTENTE_CRM_MS),
    });
    // Le CRM marque ses vraies réponses de `X-Request-Id` : sans lui, un 404 vient du canal lui-même
    // (éteint, ou signature refusée) et ne dit rien de l'entreprise.
    if (r.status === 404 && r.headers.get("X-Request-Id")) return { statut: 404 };
    if (r.status === 400) return { statut: 400 };
    if (r.status !== 200) {
      signaler(`statut ${r.status}`);
      return null;
    }
    const brut = await lireCorpsPlafonne(r);
    return brut === null ? null : { statut: 200, brut };
  } catch (e) {
    signaler(e instanceof Error ? e.name : "inconnue");
    return null;
  }
}

/** Une page pleine pèse moins de 20 Ko. */
const POIDS_MAX_OCTETS = 64 * 1024;

/** `null` dès que le plafond est dépassé : on arrête de lire. */
async function lireCorpsPlafonne(r: Response): Promise<string | null> {
  if (!r.body) return "";
  const lecteur = r.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > POIDS_MAX_OCTETS) {
      await lecteur.cancel().catch(() => {});
      return null;
    }
    morceaux.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(morceaux));
}

function signaler(motif: string): void {
  Sentry.captureException(new Error(`apporteur-annuaire : ${motif}`), {
    tags: { service: "apporteur-annuaire" },
  });
}

/** Dossier signé, et contrat en vigueur qui ouvre l'annuaire. */
async function apporteurAdmis(apporteurId: string): Promise<boolean> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true },
  });
  return a?.statut === "signe" && (await annuaireOuvertPour(apporteurId));
}

async function disponibilites<T extends EntrepriseAnnuaire>(
  apporteurId: string,
  entreprises: T[],
): Promise<AvecDisponibilite<T>[]> {
  const rendues: AvecDisponibilite<T>[] = [];
  for (let i = 0; i < entreprises.length; i += DISPONIBILITES_DE_FRONT) {
    const lot = entreprises.slice(i, i + DISPONIBILITES_DE_FRONT).map(async (e) => ({
      ...e,
      disponibilite: e.siret ? await verifierDisponibilite(apporteurId, e.siret) : null,
    }));
    rendues.push(...(await Promise.all(lot)));
  }
  const calculees = new Map<string, Disponibilite>();
  for (const e of rendues) if (e.siret && e.disponibilite) calculees.set(e.siret, e.disponibilite);
  const figees = await figerDisponibilites(apporteurId, calculees);
  return rendues.map((e) => ({
    ...e,
    disponibilite: (e.siret && figees.get(e.siret)) || e.disponibilite,
  }));
}

/**
 * Toute erreur de lecture rend « indisponible » : jamais « disponible » sur une panne. La réponse ne
 * part pas avant la durée commune à « Vérifier » : une recherche d'une seule entreprise ne dit pas,
 * par sa durée, pourquoi elle est prise.
 */
async function proteger<R extends { etat: string }>(
  travail: () => Promise<R>,
): Promise<R | { etat: "indisponible" }> {
  return aDureeFixe(DUREE_REPONSE_MS, async () => {
    try {
      return await travail();
    } catch (e) {
      signaler(e instanceof Error ? e.name : "inconnue");
      return { etat: "indisponible" as const };
    }
  });
}

export async function rechercherEntreprises(
  apporteurId: string,
  demande: DemandeAvecFiltres,
): Promise<ResultatRecherche> {
  if (!annuaireActif()) return { etat: "eteint" };
  return proteger(async (): Promise<ResultatRecherche> => {
    if (!(await apporteurAdmis(apporteurId))) return { etat: "indisponible" };
    const prete = preparerDemande(demande);
    if (!prete) return { etat: "demande_invalide" };
    const corps = corpsRecherche(prete);
    if (!corps.ok) return { etat: corps.motif };
    const debit = await debitDemandes(apporteurId);
    if (debit !== "ok") return { etat: debit };
    const lue = await demanderCrm<PageAnnuaire>(CHEMIN_RECHERCHE, corps.corps, (brut) =>
      lireReponseRecherche(brut, corps.page),
    );
    // Un 404 sur la recherche : canal fermé ou signature refusée.
    if (lue === null || lue === "introuvable") return { etat: "indisponible" };
    if (lue === "demande_invalide") return { etat: lue };
    const compte = await compterFiches(
      apporteurId,
      lue.entreprises.map((e) => e.siren),
    );
    if (compte !== "ok") return { etat: compte };
    return {
      etat: "ok",
      entreprises: await disponibilites(apporteurId, lue.entreprises),
      suite: lue.suite,
      tropLarge: lue.tropLarge,
    };
  });
}

/** Le SIRET vient d'un champ de formulaire ou d'un cookie, jamais de l'adresse de la page. */
export async function lireFicheEntreprise(
  apporteurId: string,
  siretSaisi: string,
): Promise<ResultatFiche> {
  if (!annuaireActif()) return { etat: "eteint" };
  return proteger(async (): Promise<ResultatFiche> => {
    if (!(await apporteurAdmis(apporteurId))) return { etat: "indisponible" };
    const demande = corpsFiche(siretSaisi);
    if (!demande) return { etat: "demande_invalide" };
    const debit = await debitDemandes(apporteurId);
    if (debit !== "ok") return { etat: debit };
    const lue = await demanderCrm<FicheAnnuaire>(CHEMIN_FICHE, demande.corps, (brut) =>
      lireReponseFiche(brut, demande.siret),
    );
    if (lue === null) return { etat: "indisponible" };
    if (lue === "introuvable" || lue === "demande_invalide") return { etat: lue };
    const compte = await compterFiches(apporteurId, [lue.siren]);
    if (compte !== "ok") return { etat: compte };
    const [fiche] = await disponibilites(apporteurId, [lue]);
    // Article 3.5 : la fiche OUVERTE vaut vérification, jamais la liste. Écriture en échec : elle lève,
    // la fiche n'est pas montrée.
    if (fiche!.siret && fiche!.disponibilite === "disponible")
      await enregistrerFicheOuverte(apporteurId, fiche!.siret);
    return { etat: "ok", fiche: fiche! };
  });
}
