/**
 * « VOIR EN TANT QUE » : la session d'emprunt de l'espace d'un apporteur par un administrateur
 * (demande de Will, 2026-12-11).
 *
 * L'administrateur ouvre les VRAIS écrans de l'espace, à l'adresse
 *
 *     /apporteur/dossier/<apporteurId>/voir-en-tant-que[/…]
 *
 * Le segment `voir-en-tant-que` prend la place du jeton personnel : il n'a ni la longueur ni la
 * forme d'un jeton (43 caractères base64url), il ne peut donc JAMAIS en être un, et l'adresse
 * peut se partager sans rien révéler. Ce qui ouvre l'espace est un COOKIE :
 *
 *   · httpOnly, Secure en production, SameSite=Strict ;
 *   · limité au chemin `/apporteur/dossier/<apporteurId>/voir-en-tant-que` : le navigateur ne
 *     l'envoie que pour CET apporteur (et plusieurs onglets sur des apporteurs différents
 *     coexistent) ;
 *   · signé (HMAC dérivé d'`AUTH_SECRET`, domaine propre), à échéance de 30 minutes, et lié au
 *     compte admin ET à l'apporteur : `<adminId>.<apporteurId>.<mode>.<échéance>.<signature>`.
 *
 * Le jeton réel de l'apporteur n'est ni fabriqué, ni lu, ni révélé, ni invalidé : `versionLien`
 * ne bouge jamais ici, aucun e-mail ne part.
 *
 * Module PUR (`node:crypto` via la fabrique) : ni Prisma, ni `next/headers`.
 */

import { fabriqueLienSigne } from "@/lib/security/lien-signe";
import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";

/** Le segment qui remplace le jeton dans l'adresse. Jamais un jeton valide (pas 43 caractères). */
export const JETON_EMPRUNT = "voir-en-tant-que";

/** Le nom du cookie. Son chemin le limite à UN apporteur (`cheminCookieEmprunt`). */
export const COOKIE_EMPRUNT = "axion_emprunt_espace";

/** Durée d'une session d'emprunt : 30 minutes, renouvelable depuis le bandeau. */
export const DUREE_EMPRUNT_S = 30 * 60;

/**
 * `consultation` : navigation, aperçus et téléchargements ; toute action qui écrit est refusée
 * (apporteur réel). `action` : « Agir comme lui » confirmé, chaque action est journalisée.
 */
export type ModeEmprunt = "consultation" | "action";

export interface SessionEmprunt {
  adminId: string;
  apporteurId: string;
  mode: ModeEmprunt;
  /** Échéance, secondes epoch. */
  expireA: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE_MODE: Readonly<Record<ModeEmprunt, string>> = { consultation: "c", action: "a" };
const VALEUR = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.([ca])\.(\d{1,15}\.[A-Za-z0-9_-]{43})$/;

const SIGNATURE = fabriqueLienSigne({
  domaine: "apporteur-emprunt",
  version: 1,
  cle: "axion-apporteur-emprunt",
});

/** Le chemin auquel le cookie est limité : l'espace de CET apporteur, en emprunt seulement. */
export function cheminCookieEmprunt(apporteurId: string): string {
  return `/apporteur/dossier/${apporteurId.toLowerCase()}/${JETON_EMPRUNT}`;
}

/** L'adresse de l'espace emprunté, avec un sous-chemin facultatif (`supports`, `ma-page`…). */
export function adresseEspaceEmprunte(apporteurId: string, sousChemin = ""): string {
  const s = sousChemin.replace(/^\/+|\/+$/g, "");
  return s ? `${cheminCookieEmprunt(apporteurId)}/${s}` : cheminCookieEmprunt(apporteurId);
}

/** La valeur signée du cookie, ou `null` (identifiants mal formés, pas de secret en production). */
export function signerEmprunt(s: SessionEmprunt): string | null {
  const adminId = s.adminId.toLowerCase();
  const apporteurId = s.apporteurId.toLowerCase();
  if (!UUID.test(adminId) || !UUID.test(apporteurId)) return null;
  const code = CODE_MODE[s.mode];
  const signe = SIGNATURE.signer(`${adminId}:${apporteurId}:${code}`, { expireA: s.expireA });
  return signe === null ? null : `${adminId}.${apporteurId}.${code}.${signe}`;
}

/**
 * La session portée par la valeur du cookie, si elle est intacte, non expirée et faite pour
 * `apporteurId`. Toute autre valeur rend `null` (signature fausse, autre apporteur, expirée).
 */
export function lireEmprunt(
  valeur: string | null | undefined,
  apporteurId: string,
  maintenantS: number = Math.floor(Date.now() / 1000),
): SessionEmprunt | null {
  if (typeof valeur !== "string" || valeur.length > 200) return null;
  const m = VALEUR.exec(valeur);
  if (!m) return null;
  const [, adminId, cible, code, signe] = m as unknown as [string, string, string, string, string];
  if (!UUID.test(adminId) || !UUID.test(cible)) return null;
  if (cible !== apporteurId.toLowerCase()) return null;
  if (!SIGNATURE.verifier(`${adminId}:${cible}:${code}`, signe, { maintenant: maintenantS })) {
    return null;
  }
  return {
    adminId,
    apporteurId: cible,
    mode: code === "a" ? "action" : "consultation",
    expireA: Number(signe.split(".")[0]),
  };
}

/**
 * Qui peut « voir en tant que » : administrateurs seulement. SOURCE UNIQUE dans la matrice des
 * habilitations (`peutVoirEspaceApporteur`).
 */
export function peutEmprunterEspace(role: string | null | undefined): boolean {
  return peutVoirEspaceApporteur(role);
}

/**
 * La requête est-elle une ÉCRITURE ? Fondé sur la MÉTHODE HTTP attestée par le proxy
 * (`methode-requete.ts`, B1 de l'audit du 2026-12-11), jamais sur un en-tête que le client choisit :
 *
 *   · `next-action` présent : écriture (appel JavaScript d'une Server Action) ;
 *   · méthode attestée `GET` ou `HEAD` : lecture (pages, téléchargements, et le GET que Next fait
 *     après une action qui redirige : il repasse par le proxy, qui le ré-atteste) ;
 *   · tout le reste — `POST` (avec ou sans `next-action`, avec ou sans `rsc`), autre méthode, ou
 *     attestation ABSENTE, forgée ou expirée (`null`) — : écriture.
 *
 * Dans le doute, « écriture » : le pire cas est un refus, jamais une écriture laissée passer sans trace.
 */
export function estRequeteEcriture(
  entetes: Pick<Headers, "get">,
  methodeAttestee: string | null,
): boolean {
  if (entetes.get("next-action") !== null) return true;
  return methodeAttestee !== "GET" && methodeAttestee !== "HEAD";
}
