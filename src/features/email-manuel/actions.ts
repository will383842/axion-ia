"use server";

/**
 * Actions du composeur d'e-mails écrits à la main. Chaque action :
 *   1. identifie l'administrateur (session) ; sans session, refus ;
 *   2. valide l'entrée par un schéma STRICT : une action serveur reçoit un objet non vérifié, un
 *      champ en trop (`acteur`, par exemple) est refusé ;
 *   3. passe les champs un par un à `server/email-manuel/*`, `acteur` posé en dernier. C'est là que
 *      sont tenus l'acte, l'interrupteur, l'auteur et les règles d'opposition.
 *
 * ⚠️ Fichier « use server » : seules des fonctions asynchrones y sont exportées. Les types vivent
 * dans `./types.ts`, jamais ici.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { rendreLiensInertes } from "@/lib/email/apercu-lecteur";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { CLES_PROVENANCE, PRECISION_MAX } from "@/lib/email-manuel/adresse-libre";
import { prisma } from "@/lib/prisma";
import {
  ecrireAAdresseLibre,
  type ResultatAdresseLibre,
} from "@/server/email-manuel/adresse-libre";
import {
  brouillonMasque,
  modifierBrouillon,
  ouvrirBrouillon,
} from "@/server/email-manuel/brouillon";
import { journaliserGeste, type ActeurBrouillon } from "@/server/email-manuel/commun";
import { envoyerEmailManuel, rejouerEmailManuel } from "@/server/email-manuel/envoyer";
import { gelerBrouillon } from "@/server/email-manuel/geler";
import { piecesDuBrouillon } from "@/server/email-manuel/pieces-envoi";
import {
  finaliserPiecesJointesEmail,
  ouvrirEnvoisPiecesJointesEmail,
} from "@/server/email-manuel/pieces-jointes";
import { retirerPieceJointe } from "@/server/email-manuel/retirer-piece";

import type { ApercuFige, ErreurAction, OuvertureComposeur } from "./types";

const REFUS_SESSION: ErreurAction = { ok: false, message: "Session expirée : reconnectez-vous." };
const REFUS_ENTREE: ErreurAction = { ok: false, message: "Demande invalide : rechargez la page." };

const id = z.string().uuid();

/** Borne anti-abus seulement : la limite réelle et son message sont dans `modifierBrouillon`. */
const CORPS_RECU_MAX = 200_000;

const schemas = {
  ouvrir: z.strictObject({
    entiteType: z.string().max(30),
    entiteId: z.string().max(64),
    cleIdempotence: z.string().max(64),
    projetId: id.optional(),
  }),
  apercu: z.strictObject({
    emailManuelId: id,
    adresseId: id,
    objet: z.string().max(1_000),
    corpsSource: z.string().max(CORPS_RECU_MAX),
  }),
  envoyer: z.strictObject({ emailManuelId: id, empreinte: z.string().max(64) }),
  rejouer: z.strictObject({ emailManuelId: id }),
  annoncer: z.strictObject({
    emailManuelId: id,
    pieces: z.array(z.strictObject({ nom: z.string().max(255), taille: z.number() })).max(10),
  }),
  finaliser: z.strictObject({ emailManuelId: id, jeton: z.string().max(64) }),
  retirer: z.strictObject({ emailManuelId: id, pieceId: id }),
  adresseLibre: z.strictObject({
    adresse: z.string().max(320),
    raisonSociale: z.string().max(200),
    prenom: z.string().max(100),
    nomFamille: z.string().max(100),
    provenance: z.enum(CLES_PROVENANCE),
    precision: z.string().max(PRECISION_MAX),
    demandeExplicite: z.boolean(),
    motif: z.string().max(500),
    cleIdempotence: z.string().max(64),
  }),
};

async function acteurCourant(): Promise<ActeurBrouillon | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const u = session.user as { id: string; role?: string; name?: string | null };
  // Jamais l'adresse de l'administrateur : ce nom s'affiche dans l'historique.
  return { id: u.id, role: u.role, nom: u.name?.trim() || "Administrateur" };
}

/** Session puis entrée ; rend l'acteur et les champs validés, ou le refus à renvoyer. */
async function preparer<T>(
  schema: z.ZodType<T>,
  entree: unknown,
): Promise<{ acteur: ActeurBrouillon; donnees: T } | ErreurAction> {
  const acteur = await acteurCourant();
  if (!acteur) return REFUS_SESSION;
  const lu = schema.safeParse(entree);
  return lu.success ? { acteur, donnees: lu.data } : REFUS_ENTREE;
}

export async function ouvrirComposeurAction(
  entree: unknown,
): Promise<OuvertureComposeur | ErreurAction> {
  const p = await preparer(schemas.ouvrir, entree);
  if (!("acteur" in p)) return p;
  const r = await ouvrirBrouillon({
    entiteType: p.donnees.entiteType,
    entiteId: p.donnees.entiteId,
    cleIdempotence: p.donnees.cleIdempotence,
    projetId: p.donnees.projetId ?? null,
    acteur: p.acteur,
  });
  if (!r.ok) return { ok: false, message: r.message };
  return {
    ok: true,
    // Le rendu figé porte le lien d'opposition du destinataire : il ne part pas au navigateur.
    brouillon: { ...r.brouillon, apercuHtml: null },
    destinataires: r.destinataires,
    // Brouillon masqué : un nom de fichier peut porter le nom de la personne.
    pieces: r.brouillon.masque ? [] : await piecesDuBrouillon(r.brouillon.id),
  };
}

/** Enregistre ce qui est saisi, puis fige et rend l'aperçu EXACT de ce qui partira. */
export async function apercuAction(entree: unknown): Promise<ApercuFige | ErreurAction> {
  const p = await preparer(schemas.apercu, entree);
  if (!("acteur" in p)) return p;
  const m = await modifierBrouillon({
    emailManuelId: p.donnees.emailManuelId,
    adresseId: p.donnees.adresseId,
    objet: p.donnees.objet,
    corpsSource: p.donnees.corpsSource,
    acteur: p.acteur,
  });
  if (!m.ok) return { ok: false, message: m.message };
  const g = await gelerBrouillon({ emailManuelId: p.donnees.emailManuelId, acteur: p.acteur });
  if (!g.ok) return { ok: false, message: g.message };
  // Liens personnels masqués AVANT de quitter le serveur ; l'empreinte reste celle du rendu exact.
  const masque = masquerSecretsEmail({ subject: g.objet, html: g.html, text: "" });
  return { ...g, objet: masque.subject, html: rendreLiensInertes(masque.html) };
}

/** La page de la fiche d'où l'on écrit, hors fiche client. */
const PAGE_DE_LA_FICHE: Readonly<Record<string, string>> = {
  CalendlyEvent: "contacts/appels",
  ApporteurReseau: "apporteurs",
  Trainer: "qualiopi/formateurs",
  Trainee: "qualiopi/stagiaires",
};

async function rafraichirFiche(emailManuelId: string): Promise<void> {
  // La mise en file est faite : un rafraîchissement en échec ne doit pas afficher une erreur.
  try {
    const l = await prisma.emailManuel.findUnique({
      where: { id: emailManuelId },
      select: { clientId: true, projetId: true, entiteType: true, entiteId: true },
    });
    if (!l) return;
    if (l.clientId) revalidatePath(adminPath("fr", `qualiopi/clients/${l.clientId}`));
    if (l.clientId && l.projetId) {
      revalidatePath(adminPath("fr", `qualiopi/clients/${l.clientId}/projets/${l.projetId}`));
    }
    const page = PAGE_DE_LA_FICHE[l.entiteType];
    if (page) revalidatePath(adminPath("fr", `${page}/${l.entiteId}`));
  } catch (e) {
    console.error(
      "[email-manuel] rafraîchissement de la fiche impossible :",
      e instanceof Error ? e.name : "erreur",
    );
  }
}

export async function envoyerAction(
  entree: unknown,
): Promise<{ ok: true; dejaParti: boolean } | ErreurAction> {
  const p = await preparer(schemas.envoyer, entree);
  if (!("acteur" in p)) return p;
  const r = await envoyerEmailManuel({
    emailManuelId: p.donnees.emailManuelId,
    empreinte: p.donnees.empreinte,
    acteur: p.acteur,
  });
  if (!r.ok) return { ok: false, refus: r.refus, message: r.message };
  await rafraichirFiche(p.donnees.emailManuelId);
  return { ok: true, dejaParti: r.dejaParti };
}

export async function rejouerAction(
  entree: unknown,
): Promise<{ ok: true; dejaParti: boolean } | ErreurAction> {
  const p = await preparer(schemas.rejouer, entree);
  if (!("acteur" in p)) return p;
  const r = await rejouerEmailManuel({
    emailManuelId: p.donnees.emailManuelId,
    acteur: p.acteur,
  });
  if (!r.ok) return { ok: false, message: r.message };
  await rafraichirFiche(p.donnees.emailManuelId);
  return { ok: true, dejaParti: r.dejaParti };
}

export async function annoncerPiecesAction(entree: unknown) {
  const p = await preparer(schemas.annoncer, entree);
  if (!("acteur" in p)) return p;
  const r = await ouvrirEnvoisPiecesJointesEmail({
    emailManuelId: p.donnees.emailManuelId,
    pieces: p.donnees.pieces,
    acteur: { id: p.acteur.id, role: p.acteur.role },
  });
  if (!r.ok) return { ok: false as const, message: r.message };
  await journaliserGeste(prisma, "piece_annoncee", p.acteur.id, p.donnees.emailManuelId);
  return r;
}

export async function finaliserPiecesAction(entree: unknown) {
  const p = await preparer(schemas.finaliser, entree);
  if (!("acteur" in p)) return p;
  const r = await finaliserPiecesJointesEmail({
    emailManuelId: p.donnees.emailManuelId,
    jeton: p.donnees.jeton,
    acteur: { id: p.acteur.id, role: p.acteur.role },
  });
  if (!r.ok) return { ok: false as const, message: r.message };
  await journaliserGeste(prisma, "piece_finalisee", p.acteur.id, p.donnees.emailManuelId);
  // Effacement demandé composeur ouvert : aucun nom de fichier ne sort.
  if (await brouillonMasque(p.donnees.emailManuelId)) {
    return { ok: true as const, pieces: [], joignables: [] };
  }
  return {
    ok: true as const,
    pieces: r.pieces,
    joignables: await piecesDuBrouillon(p.donnees.emailManuelId),
  };
}

export async function retirerPieceAction(entree: unknown) {
  const p = await preparer(schemas.retirer, entree);
  if (!("acteur" in p)) return p;
  const r = await retirerPieceJointe({
    emailManuelId: p.donnees.emailManuelId,
    pieceId: p.donnees.pieceId,
    acteur: p.acteur,
  });
  if (!r.ok) return { ok: false as const, refus: r.refus, message: r.message };
  // Effacement demandé composeur ouvert : aucun nom de fichier ne sort.
  const masque = await brouillonMasque(p.donnees.emailManuelId);
  return {
    ok: true as const,
    joignables: masque ? [] : await piecesDuBrouillon(p.donnees.emailManuelId),
  };
}

/** « Écrire à une nouvelle adresse » : les chemins des fiches connues sortent en adresses de console. */
export async function adresseLibreAction(entree: unknown): Promise<ResultatAdresseLibre> {
  const p = await preparer(schemas.adresseLibre, entree);
  if (!("acteur" in p)) return { ok: false, message: p.message };
  const r = await ecrireAAdresseLibre({ ...p.donnees, acteur: p.acteur });
  if (r.ok && r.statut === "cree") return r;
  const propositions = r.propositions?.map((x) => ({ ...x, chemin: adminPath("fr", x.chemin) }));
  return { ...r, ...(propositions ? { propositions } : {}) } as ResultatAdresseLibre;
}
