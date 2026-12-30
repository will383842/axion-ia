/**
 * Espace client : les gestes du Responsable sur les accès de SON entreprise (ADR 0086, lot L10). Chaque
 * geste reçoit le jeton de session, jamais une fiche ni un rôle de l'appelant, et redécide de tout sous le
 * verrou de la fiche. Un refus après une écriture LÈVE une erreur, pour que la transaction soit annulée.
 */
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { autreNom, creerOuRetrouverPersonne } from "@/server/qualiopi/crm/contact-facturation";
import { ROLES_ESPACE_CLIENT } from "@/server/qualiopi/espace-client/acces-membre";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";

import { inviterDansTransaction, type RefusInvitation } from "./inviter";
import { envoyerOuEteindre } from "./liens";
import {
  accesOuvert,
  responsablesUtilisables,
  verrouillerFichePourRetirer,
  verrouillerMembre,
  type MembreComplet,
  type Tx,
} from "./membre";
import {
  adresseDunAutreDomaine,
  refermerSiEffacementDemande,
  renvoyerDansTransaction,
} from "./modifier";
import { aFormeDeJeton, empreinteDeLaListe, estBoitePartagee, sessionVivante } from "./regles";
import { retirerDansTransaction } from "./retirer";
import { lireSession } from "./session";

/** Ce que le client peut lire. Tout le reste est `envoi_impossible`, et sa cause va au journal du serveur. */
export type RefusResponsable =
  | "non_autorise"
  | "saisie_invalide"
  | "trop_d_essais"
  | "quota_atteint"
  | "deja_membre"
  | "deja_envoye"
  | "deja_connecte"
  | "boite_partagee"
  | "envoi_impossible"
  | "introuvable"
  | "dernier_responsable"
  | "liste_changee";

export interface Refuse {
  readonly ok: false;
  readonly refus: RefusResponsable;
}
const non = (refus: RefusResponsable): Refuse => ({ ok: false, refus });

type Geste = "inviter" | "renvoyer" | "retirer" | "confirmer";

class GesteRefuse extends Error {
  constructor(
    readonly refus: RefusResponsable,
    readonly motif: string = refus,
  ) {
    super(refus);
  }
}
const neutre = (cause: string) => new GesteRefuse("envoi_impossible", cause);

/** Ni adresse ni nom : le geste, la cause, l'identifiant du Responsable. */
const noter = (geste: Geste, cause: string, membreId: string): void =>
  console.warn(`[espace-client] ${geste} refusé, membre ${membreId} : ${cause}`);

const JOUR_MS = 86_400_000;
export const ENVOIS_MAX_PAR_FICHE_ET_JOUR = 10;
const ESSAIS_MAX_PAR_FICHE_ET_JOUR = 30;

interface Responsable {
  readonly clientId: string;
  readonly acteur: { readonly type: "membre"; readonly id: string };
}

/** Session, membre, rôle et fiche, relus APRÈS les verrous. */
async function exigerResponsable(
  tx: Tx,
  jeton: string,
  vu: { readonly clientId: string; readonly membreId: string },
): Promise<Responsable> {
  const { clientId, membreId } = vu;
  const membre = await verrouillerMembre(tx, clientId, membreId, verrouillerFichePourRetirer);
  const session = await tx.espaceClientSession.findUnique({
    where: { tokenHash: hacherToken(jeton) },
    select: { membreId: true, creeLe: true, expiresAt: true, revokedAt: true, lastUsedAt: true },
  });
  if (!membre || session?.membreId !== membre.id || !sessionVivante(session, new Date())) {
    throw new GesteRefuse("non_autorise");
  }
  if ((await accesOuvert(membre, tx)) !== "responsable") throw new GesteRefuse("non_autorise");
  return { clientId, acteur: { type: "membre", id: membre.id } };
}

/**
 * La garde commune. La première lecture, hors verrou, dit seulement quelle fiche verrouiller, et évite
 * qu'une session morte ou un autre rôle use les essais de l'entreprise.
 *
 * Les essais ne se comptent que pour les gestes qui ENVOIENT : retirer un accès doit rester possible quand
 * un collègue les a épuisés, ou quand le compteur est en panne.
 */
async function sousSaResponsabilite<T extends object>(
  jeton: unknown,
  geste: Geste,
  faire: (tx: Tx, r: Responsable) => Promise<T>,
): Promise<T | Refuse> {
  if (!aFormeDeJeton(jeton)) return non("non_autorise");
  const vu = await lireSession(jeton);
  if (vu?.role !== "responsable") return non("non_autorise");
  if (geste === "inviter" || geste === "renvoyer") {
    const essai = await checkRateLimit(`espace-client:acces-fiche:${vu.clientId}`, {
      limit: ESSAIS_MAX_PAR_FICHE_ET_JOUR,
      windowSec: JOUR_MS / 1000,
      surPanne: "refuser",
    });
    if (!essai.allowed) {
      noter(geste, essai.panne ? "compteur en panne" : "trop d'essais", vu.membreId);
      return non("trop_d_essais");
    }
  }
  try {
    return await prisma.$transaction(async (tx) =>
      faire(tx, await exigerResponsable(tx, jeton, vu)),
    );
  } catch (erreur) {
    if (!(erreur instanceof GesteRefuse)) throw erreur;
    noter(geste, erreur.motif, vu.membreId);
    return non(erreur.refus);
  }
}

/**
 * Le quota de la FICHE, tous Responsables confondus. Appelé APRÈS l'écriture de la trace `lien_envoye`,
 * qui compte donc : au-delà, tout est annulé. Sous le verrou, deux envois simultanés se voient.
 */
async function exigerQuota(tx: Tx, clientId: string): Promise<void> {
  const envois = await tx.espaceClientJournal.count({
    where: {
      clientId,
      action: "lien_envoye",
      acteurType: "membre",
      creeLe: { gt: new Date(Date.now() - JOUR_MS) },
    },
  });
  if (envois > ENVOIS_MAX_PAR_FICHE_ET_JOUR) throw new GesteRefuse("quota_atteint");
}

/** Après la validation. Un e-mail non parti rend le message neutre ; `remettre` en a noté la cause. */
async function envoyer(e: {
  readonly membre: MembreComplet;
  readonly jeton: string;
  readonly adresse: string;
}): Promise<{ readonly ok: true; readonly membreId: string } | Refuse> {
  const { emailEnFile } = await envoyerOuEteindre(e);
  return emailEnFile ? { ok: true, membreId: e.membre.id } : non("envoi_impossible");
}

// ── Inviter ──────────────────────────────────────────────────────────────────

/** Lettres, accents, espace, apostrophes, tirets, point. « site.fr » a la forme d'un domaine : refusé. */
const NOM = z
  .string()
  .transform((s) => s.trim().normalize("NFC"))
  .pipe(
    z
      .string()
      .min(1)
      .max(80)
      .regex(/^\p{L}[\p{L}\p{M} '’.\-‐‑]*$/u)
      .refine((s) => !/[\p{L}\p{M}]\.[\p{L}\p{M}]{2}/u.test(s)),
  );

const INVITATION = z.object({
  prenom: NOM,
  nom: NOM,
  email: z.string().trim().email().max(254),
  role: z.enum(ROLES_ESPACE_CLIENT),
});
export type ChampInvitation = keyof z.infer<typeof INVITATION>;

export type ResultatInvitationCollegue =
  /** `autreDomaine` : l'adresse ne finit pas comme celles de la fiche. L'invitation est partie. */
  | { readonly ok: true; readonly membreId: string; readonly autreDomaine: boolean }
  | (Refuse & { readonly champs?: readonly ChampInvitation[] });

/**
 * La personne de CETTE fiche à inviter. Une adresse connue sous un autre nom est refusée : le Responsable
 * croirait inviter l'un et donnerait l'accès à l'autre. Un nom enregistré n'est jamais écrasé.
 */
async function personneAInviter(
  tx: Tx,
  e: { clientId: string; prenom: string; nom: string; adresse: string; empreinte: string },
): Promise<string> {
  const nom = `${e.prenom} ${e.nom}`;
  const portee = {
    clientId: e.clientId,
    adresses: { some: { emailHash: e.empreinte, effaceLe: null } },
  };
  const connue = await tx.clientContact.findFirst({
    where: { ...portee, statut: "actif", partiLe: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, nom: true },
  });
  if (connue) {
    if (autreNom(connue.nom, nom)) throw neutre("adresse connue sous un autre nom");
    return connue.id;
  }
  const { personne, cree } = await creerOuRetrouverPersonne(tx, {
    clientId: e.clientId,
    nom,
    prenom: e.prenom,
    nomFamille: e.nom,
    email: e.adresse,
    telephone: null,
    fonction: null,
    origine: "saisie",
    estContactFacturation: false,
    creeParId: null,
  });
  // Retrouvée sans être active : elle a quitté l'entreprise.
  if (!cree) throw neutre("personne partie");
  return personne.id;
}

async function refusDInvitation(
  tx: Tx,
  e: { clientId: string; contactId: string; empreinte: string; refus: RefusInvitation },
): Promise<GesteRefuse> {
  if (e.refus === "boite_generique") return new GesteRefuse("boite_partagee");
  if (e.refus !== "deja_membre") return neutre(e.refus);
  // Dit clairement pour l'adresse invitée elle-même ; une autre adresse de la même personne ne s'apprend pas.
  const { clientId, contactId, empreinte: emailHash } = e;
  const invitee = await tx.espaceClientMembre.count({
    where: { clientId, contactId, emailHash, retireLe: null },
  });
  return invitee > 0 ? new GesteRefuse("deja_membre") : neutre("déjà membre à une autre adresse");
}

export async function inviterCollegue(
  jeton: unknown,
  saisie: Readonly<Record<ChampInvitation, unknown>>,
): Promise<ResultatInvitationCollegue> {
  const lue = INVITATION.safeParse(saisie);
  if (!lue.success) {
    const champs = new Set(lue.error.issues.map((i) => i.path[0] as ChampInvitation));
    return { ...non("saisie_invalide"), champs: [...champs] };
  }
  const { prenom, nom, role } = lue.data;
  const adresse = normalizeEmail(lue.data.email);
  const empreinte = hashEmailForLookup(adresse);
  if (empreinte === null) return { ...non("saisie_invalide"), champs: ["email"] };

  const fait = await sousSaResponsabilite(jeton, "inviter", async (tx, { clientId, acteur }) => {
    // Avant toute recherche : cette réponse ne dépend que de la saisie.
    if (role === "responsable" && estBoitePartagee(adresse)) {
      throw new GesteRefuse("boite_partagee");
    }
    // AVANT d'enregistrer la personne : sa propre adresse ferait toujours la même fin.
    const autreDomaine = await adresseDunAutreDomaine(tx, clientId, adresse);
    const contactId = await personneAInviter(tx, { clientId, prenom, nom, adresse, empreinte });
    const acces = { clientId, contactId, empreinte };
    const cree = await inviterDansTransaction(tx, { ...acces, role, acteur, remplacer: false });
    if (!cree.ok) throw await refusDInvitation(tx, { ...acces, refus: cree.refus });
    await exigerQuota(tx, clientId);
    return { ...cree, contactId, acteurId: acteur.id, autreDomaine };
  });
  if (!fait.ok) return fait;
  // Une demande d'effacement a pu arriver sans voir une adresse qui n'était pas encore validée.
  // Dans le doute, l'e-mail ne part pas.
  const motif = await refermerSiEffacementDemande(fait.membre, fait.contactId).then(
    (refermee) => (refermee ? "effacement demandé pendant l'invitation" : null),
    () => "demande d'effacement illisible : invitation non envoyée",
  );
  if (motif !== null) {
    noter("inviter", motif, fait.acteurId);
    return non("envoi_impossible");
  }
  const envoi = await envoyer(fait);
  return envoi.ok ? { ...envoi, autreDomaine: fait.autreDomaine } : envoi;
}

// ── Renvoyer, retirer ────────────────────────────────────────────────────────

/** En minuscules, comme en base : la comparaison avec soi-même ne se contourne pas par la casse. */
function exigerIdentifiant(membreId: unknown): string {
  const lu = z.string().uuid().safeParse(membreId);
  if (!lu.success) throw new GesteRefuse("introuvable");
  return lu.data.toLowerCase();
}

/** Seulement pour une personne qui n'est jamais entrée : les autres redemandent leur lien elles-mêmes. */
export async function renvoyerInvitation(
  jeton: unknown,
  e: { readonly membreId: unknown },
): Promise<
  { readonly ok: true; readonly membreId: string; readonly autreDomaine: boolean } | Refuse
> {
  const fait = await sousSaResponsabilite(jeton, "renvoyer", async (tx, { clientId, acteur }) => {
    const membreId = exigerIdentifiant(e.membreId);
    const vise = await tx.espaceClientMembre.findFirst({
      where: { id: membreId, clientId, retireLe: null },
      select: { derniereConnexionLe: true },
    });
    if (!vise) throw new GesteRefuse("introuvable");
    if (vise.derniereConnexionLe !== null) throw new GesteRefuse("deja_connecte");
    const cree = await renvoyerDansTransaction(tx, { clientId, membreId, acteur });
    if (!cree.ok) {
      throw cree.refus === "lien_recent" ? new GesteRefuse("deja_envoye") : neutre(cree.refus);
    }
    await exigerQuota(tx, clientId);
    return { ...cree, autreDomaine: await adresseDunAutreDomaine(tx, clientId, cree.adresse) };
  });
  if (!fait.ok) return fait;
  const envoi = await envoyer(fait);
  return envoi.ok ? { ...envoi, autreDomaine: fait.autreDomaine } : envoi;
}

/** Partir n'est permis que si un AUTRE Responsable, capable d'entrer, est déjà venu. */
async function exigerUnSuccesseur(tx: Tx, r: Responsable): Promise<void> {
  const autres = (await responsablesUtilisables(tx, r.clientId)).filter((id) => id !== r.acteur.id);
  const venus = await tx.espaceClientMembre.count({
    where: { id: { in: autres }, derniereConnexionLe: { not: null } },
  });
  if (venus === 0) throw new GesteRefuse("dernier_responsable");
}

/** `soiMeme` : la session de l'appelant vient de se fermer, la route ôte son cookie. */
export async function retirerCollegue(
  jeton: unknown,
  e: { readonly membreId: unknown },
): Promise<{ readonly ok: true; readonly soiMeme: boolean } | Refuse> {
  return sousSaResponsabilite(jeton, "retirer", async (tx, r) => {
    const membreId = exigerIdentifiant(e.membreId);
    const soiMeme = membreId === r.acteur.id;
    if (soiMeme) await exigerUnSuccesseur(tx, r);
    const fait = await retirerDansTransaction(tx, { ...r, membreId });
    if (fait !== "retire") throw new GesteRefuse(fait);
    return { ok: true, soiMeme } as const;
  });
}

// ── Confirmer la liste ───────────────────────────────────────────────────────

/** La revue annuelle. `vue` : l'empreinte de la liste affichée ; on ne confirme pas ce qu'on n'a pas vu. */
export async function confirmerListe(
  jeton: unknown,
  e: { readonly vue: unknown },
): Promise<{ readonly ok: true } | Refuse> {
  return sousSaResponsabilite(jeton, "confirmer", async (tx, { clientId, acteur }) => {
    const membres = await tx.espaceClientMembre.findMany({
      where: { clientId, retireLe: null },
      select: { id: true, role: true },
    });
    if (e.vue !== empreinteDeLaListe(membres)) throw new GesteRefuse("liste_changee");
    await tx.espaceClientMembre.update({
      where: { id: acteur.id },
      data: { listeConfirmeeLe: new Date() },
      select: { id: true },
    });
    return { ok: true } as const;
  });
}
