// RETIRE les DOSSIERS D'APPORTEUR D'ESSAI de la recette en production du 10/12/2026 (ceux de
// marquer-dossiers-essai.ts : nom ESSAI, adresse <persona>+essai@…). À lancer DANS LE CONTENEUR WORKER :
//
//   node_modules/.bin/tsx scripts/e2e-prod/retirer-dossiers-essai.ts --id <uuid> --id <uuid> ...   # essai à blanc
//   ... --appliquer                                                                                  # écrit
//   node_modules/.bin/tsx scripts/e2e-prod/retirer-dossiers-essai.ts --lister                        # relit
//
// GARDES (refus dur, et UN SEUL id refusé = RIEN n'est touché pour aucun) : uuid valide, dossier existant, nom
// déchiffré = « ESSAI » ET adresse déchiffrée de la forme <persona>+essai@domaine. Aucune requête d'écriture ou de
// lecture de données liées ne part sans ce filtre par identifiant ET ces gardes.
//
// Pour chaque dossier :
//  1. page d'équipe publique : retirée par la fonction du domaine (`retirerPageEquipeDeLApporteur`, la même que le
//     retrait du réseau : dépubliée, hors carte, hors plan du site et liste via la revalidation, redirection notée,
//     moteurs prévenus), puis la fiche est SUPPRIMÉE si le schéma le permet (sinon laissée dépubliée) ;
//  2. fichiers de la photo (variantes publiques sous /var/data/reviews-media/equipe, original privé) : listés, puis
//     supprimés, seulement ceux de CETTE fiche (jetons lus dans la fiche, jamais un balayage du dossier) ;
//  3. dossier apporteur et lignes liées : supprimés en UNE transaction tout ou rien. Si un déclencheur (relevé non
//     « prepare », changement d'IBAN, challenge/prime…) ou une clé étrangère refuse, la transaction est annulée
//     SANS RIEN CONTOURNER et le dossier est ARCHIVÉ (classé « retiré du réseau », lien révoqué, note interne) ;
//  4. demandes de contact d'essai liées (nom ESSAI, adresse +essai) : même règle (supprimées, sinon archivées) ;
//  5. rapport texte : par dossier, ce qui est supprimé, archivé ou laissé, et pourquoi.
// L'essai à blanc exécute les mêmes transactions puis les ANNULE : il prédit donc les refus des déclencheurs.
import { createHash } from "node:crypto";
import { readdir, rmdir, stat, unlink } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

import { retirerPageEquipeDeLApporteur } from "@/features/apporteurs-reseau/page-equipe-retrait";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import {
  jetonDeUrl,
  purgerVariantesDuJeton,
  tousLesNomsDisque,
} from "@/server/equipe/photo-variantes";

import { ADRESSE, lireIds, NOM_ESSAI, NOTE_ESSAI } from "./marquer-dossiers-essai";

export const NOTE_RETIRE = "ESSAI recette 10/12 retiré";
const ACTEUR = "script-essai";
/** « ESSAI » seul, ou un prénom suivi de ESSAI (le nom d'une demande de contact est le nom complet). */
const NOM_DEMANDE = /^(?:\S+\s+)*ESSAI$/;

/* ───────────────────────── Gardes (pures, testées) ───────────────────────── */

export interface IdentiteLue {
  readonly nom: string | null;
  readonly email: string | null;
}

/** `null` si le dossier est un dossier d'essai ; sinon la phrase du refus. */
export function refusGarde(id: string, a: IdentiteLue | null): string | null {
  if (!a) return `${id} : dossier introuvable.`;
  if (a.nom !== NOM_ESSAI || !ADRESSE.test(a.email ?? "")) {
    return `${id} : ce n'est PAS un dossier d'essai (nom ESSAI et adresse +essai@ exigés).`;
  }
  return null;
}

/** Une demande de contact n'est touchée que si elle porte le nom ESSAI ET une adresse +essai@. */
export function demandeEstEssai(nom: string | null, email: string | null): boolean {
  return NOM_DEMANDE.test((nom ?? "").trim()) && ADRESSE.test(email ?? "");
}

/**
 * Refus GLOBAL : lève si un seul identifiant échoue (tous les refus listés), avant toute écriture.
 * `lire` ne reçoit que des identifiants valides.
 */
export async function verifierTous(
  ids: readonly string[],
  lire: (id: string) => Promise<IdentiteLue | null>,
): Promise<string[]> {
  if (ids.length === 0) throw new Error("Aucun --id fourni.");
  const uniques = [...new Set(ids)];
  const refus: string[] = [];
  for (const id of uniques) {
    const r = refusGarde(id, await lire(id));
    if (r) refus.push(r);
  }
  if (refus.length > 0) {
    throw new Error(`REFUS : rien n'est touché.\n${refus.join("\n")}`);
  }
  return uniques;
}

/* ───────────────────────── Fichiers ───────────────────────── */

function racinePublique(): string {
  const avis =
    process.env.NODE_ENV === "production"
      ? (process.env.REVIEW_MEDIA_PATH ?? "/var/data/reviews-media")
      : join(process.cwd(), ".reviews-media");
  return resolve(process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(avis, "equipe"));
}

function racinePrivee(): string {
  const cv =
    process.env.NODE_ENV === "production"
      ? (process.env.CV_STORAGE_PATH ?? "/var/data/cv")
      : (process.env.CV_STORAGE_PATH ?? ".cv-storage");
  return resolve(process.env["TEAM_PHOTO_PRIVATE_PATH"] ?? join(cv, "equipe-photos"));
}

const sousRacine = (racine: string, chemin: string): boolean =>
  resolve(chemin).startsWith(racine + sep);

async function existe(chemin: string): Promise<boolean> {
  try {
    await stat(chemin);
    return true;
  } catch {
    return false;
  }
}

interface FichiersFiche {
  readonly jetons: string[];
  readonly publics: string[];
  readonly prives: string[];
}

async function listerFichiers(m: {
  photoUrl256: string | null;
  photoUrl1024: string | null;
  photoStoragePath: string | null;
  soumissions: string[];
}): Promise<FichiersFiche> {
  const jetons = [
    ...new Set(
      [m.photoUrl256, m.photoUrl1024].map(jetonDeUrl).filter((j): j is string => j !== null),
    ),
  ];
  const publics: string[] = [];
  for (const j of jetons) {
    for (const nom of tousLesNomsDisque(j)) {
      const c = join(racinePublique(), nom);
      if (await existe(c)) publics.push(c);
    }
  }
  const prives: string[] = [];
  for (const p of [m.photoStoragePath, ...m.soumissions]) {
    if (p && sousRacine(racinePrivee(), p) && (await existe(p))) prives.push(p);
  }
  return { jetons, publics, prives };
}

/** Supprime ce qui a été listé (jamais autre chose). Rend les chemins qui résistent. */
async function supprimerFichiers(f: FichiersFiche): Promise<string[]> {
  const restants: string[] = [];
  for (const j of f.jetons) restants.push(...(await purgerVariantesDuJeton(racinePublique(), j)));
  for (const p of f.prives) {
    try {
      await unlink(p);
    } catch (e) {
      if ((e as { code?: string }).code !== "ENOENT") restants.push(p);
    }
    try {
      if ((await readdir(dirname(p))).length === 0) await rmdir(dirname(p));
    } catch {
      // dossier absent ou non vide : sans effet
    }
  }
  return restants;
}

/* ───────────────────────── Transactions annulables ───────────────────────── */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

class Annule extends Error {}
class EtapeRefusee extends Error {
  constructor(
    readonly etape: string,
    readonly cause2: unknown,
  ) {
    super(etape);
  }
}

/** Dernière ligne utile du message (message du déclencheur ou contrainte), sans donnée de personne. */
function motifBref(e: unknown): string {
  if (e instanceof EtapeRefusee) return `${e.etape} : ${motifBref(e.cause2)}`;
  const meta = (e as { meta?: { message?: unknown } } | null)?.meta?.message;
  const brut = typeof meta === "string" ? meta : e instanceof Error ? e.message : String(e);
  const ligne =
    brut
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .pop() ?? "refus";
  return ligne.slice(0, 220);
}

type Essai<T> =
  { readonly ok: true; readonly val: T } | { readonly ok: false; readonly motif: string };

/** Exécute `fn` dans une transaction ; en essai à blanc, l'annule toujours (les déclencheurs ont parlé). */
async function transaction<T>(appliquer: boolean, fn: (tx: Tx) => Promise<T>): Promise<Essai<T>> {
  let val: T | undefined;
  try {
    await prisma.$transaction(
      async (tx) => {
        val = await fn(tx);
        if (!appliquer) throw new Annule();
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } catch (e) {
    if (!(e instanceof Annule)) return { ok: false, motif: motifBref(e) };
  }
  return { ok: true, val: val as T };
}

async function etape(nom: string, op: () => Promise<{ count: number }>): Promise<[string, number]> {
  try {
    return [nom, (await op()).count];
  } catch (e) {
    throw new EtapeRefusee(nom, e);
  }
}

/* ───────────────────────── 1-2. Page d'équipe ───────────────────────── */

const cleInvitation = (inviteId: string): string =>
  createHash("sha256").update(`team-invite:${inviteId}`).digest("hex");

/** Supprime la fiche et ce qui ne vit que par elle (reprend l'effacement réel de la console, sans le verrou). */
async function supprimerFiche(
  tx: Tx,
  m: { id: string; contactEmailHash: string | null; publishedAt: Date | null; slug: string },
): Promise<[string, number][]> {
  if (m.contactEmailHash) {
    const autre = await tx.teamMember.findFirst({
      where: { contactEmailHash: m.contactEmailHash, id: { not: m.id } },
      select: { id: true },
    });
    if (autre) throw new Error("une autre fiche porte la même adresse e-mail");
  }
  const invites = await tx.teamQuestionnaireInvite.findMany({
    where: { memberId: m.id },
    select: { id: true, emailHash: true },
  });
  const cles = new Set<string>(m.contactEmailHash ? [m.contactEmailHash] : []);
  for (const i of invites) {
    cles.add(cleInvitation(i.id));
    if (i.emailHash) cles.add(i.emailHash);
  }
  const sortie: [string, number][] = [];
  sortie.push(
    await etape("consent_events (team-profile-*)", () =>
      tx.consentEvent.deleteMany({
        where: { personKey: { in: [...cles] }, formRef: { startsWith: "team-profile-" } },
      }),
    ),
    await etape("team_questionnaire_submissions", () =>
      tx.teamQuestionnaireSubmission.deleteMany({ where: { memberId: m.id } }),
    ),
    await etape("team_questionnaire_invites", () =>
      tx.teamQuestionnaireInvite.deleteMany({ where: { memberId: m.id } }),
    ),
    await etape("team_member_events", () =>
      tx.teamMemberEvent.deleteMany({ where: { memberId: m.id } }),
    ),
  );
  sortie.push(
    await etape("team_members", async () => {
      await tx.teamMember.delete({ where: { id: m.id } });
      return { count: 1 };
    }),
  );
  await tx.teamMemberEvent.create({
    data: {
      memberId: null,
      action: "effacement",
      actor: ACTEUR,
      details: { traiteLe: new Date().toISOString(), motif: "dossier d'essai de la recette" },
    },
  });
  return sortie;
}

async function traiterPage(id: string, appliquer: boolean, sortie: string[]): Promise<void> {
  const m = await prisma.teamMember.findUnique({ where: { apporteurReseauId: id } });
  if (!m) {
    sortie.push("  page d'équipe : aucune fiche liée, rien à faire.");
    return;
  }
  const soumissions = (
    await prisma.teamQuestionnaireSubmission.findMany({
      where: { memberId: m.id },
      select: { photoStoragePath: true },
    })
  )
    .map((s) => s.photoStoragePath)
    .filter((p): p is string => !!p);
  const fichiers = await listerFichiers({ ...m, soumissions });
  sortie.push(
    `  page d'équipe : fiche ${m.id}, état « ${m.status} », publiée au moins une fois : ${m.publishedAt ? "oui" : "non"}.`,
    `  fichiers listés : ${fichiers.publics.length} public(s) sous ${racinePublique()}, ${fichiers.prives.length} privé(s).`,
  );
  for (const c of [...fichiers.publics, ...fichiers.prives]) sortie.push(`    - ${c}`);

  if (!appliquer) {
    const essai = await transaction(false, (tx) => supprimerFiche(tx, m));
    sortie.push(
      "  [essai à blanc] la page SERAIT dépubliée (hors carte, plan du site, liste ; cache revalidé).",
      essai.ok
        ? "  [essai à blanc] la fiche SERAIT supprimée (transaction testée puis annulée), fichiers listés supprimés."
        : `  [essai à blanc] la fiche NE POURRAIT PAS être supprimée (${essai.motif}) : elle resterait dépubliée.`,
    );
    return;
  }

  const r = await retirerPageEquipeDeLApporteur(id, "retrait_reseau");
  if (r.etat !== "retiree") {
    sortie.push(
      `  page d'équipe : retrait « ${r.etat} » : fiche LAISSÉE en l'état, ni fiche ni fichiers supprimés.`,
    );
    return;
  }
  sortie.push(
    `  page d'équipe : DÉPUBLIÉE (hors carte), cache ${r.revalidee ? "revalidé" : "à revalider (reprise au passage quotidien)"}.`,
  );
  const sup = await transaction(true, (tx) => supprimerFiche(tx, m));
  if (!sup.ok) {
    sortie.push(
      `  fiche : NON supprimée, LAISSÉE DÉPUBLIÉE (${sup.motif}) ; fichiers privés gardés.`,
    );
    return;
  }
  sortie.push(`  fiche SUPPRIMÉE : ${sup.val.map(([t, n]) => `${t}=${n}`).join(", ")}.`);
  const restants = await supprimerFichiers(fichiers);
  sortie.push(
    restants.length === 0
      ? `  fichiers SUPPRIMÉS : ${fichiers.publics.length + fichiers.prives.length}.`
      : `  fichiers : ${restants.length} résistent (à supprimer à la main) : ${restants.join(", ")}`,
  );
}

/* ───────────────────────── 3. Dossier apporteur ───────────────────────── */

async function supprimerDossier(tx: Tx, id: string): Promise<[string, number][]> {
  const a = { apporteurId: id };
  const demandes = (
    await tx.apporteurChangementIban.findMany({ where: a, select: { id: true } })
  ).map((d) => d.id);
  const commissions = { commission: { apporteurId: id } };
  const parrain = await tx.apporteurReseau.count({ where: { parrainId: id } });
  if (parrain > 0) throw new Error("le dossier est le parrain d'autres dossiers");
  const t: [string, () => Promise<{ count: number }>][] = [
    ["challenges_primes", () => tx.challengePrime.deleteMany({ where: a })],
    ["challenges_annonces", () => tx.challengeAnnonce.deleteMany({ where: a })],
    ["commissions_motif_nul", () => tx.commissionMotifNul.deleteMany({ where: commissions })],
    ["commissions_apporteur", () => tx.commissionApporteur.deleteMany({ where: a })],
    ["pieces_autofacture_apporteur", () => tx.pieceAutofactureApporteur.deleteMany({ where: a })],
    ["releves_mensuels_apporteur", () => tx.releveMensuelApporteur.deleteMany({ where: a })],
    ["declarations_en_attente", () => tx.declarationEnAttente.deleteMany({ where: a })],
    [
      "apporteur_affectations_forcees",
      () => tx.apporteurAffectationForcee.deleteMany({ where: a }),
    ],
    ["presentations_entreprise", () => tx.presentationEntreprise.deleteMany({ where: a })],
    [
      "pieces_apporteur_contenus",
      () => tx.pieceApporteurContenu.deleteMany({ where: { piece: a } }),
    ],
    ["pieces_apporteur", () => tx.pieceApporteur.deleteMany({ where: a })],
    [
      "apporteur_changements_iban_rib",
      () => tx.apporteurChangementIbanRib.deleteMany({ where: { demandeId: { in: demandes } } }),
    ],
    ["apporteur_changements_iban", () => tx.apporteurChangementIban.deleteMany({ where: a })],
    ["apporteur_iban_historique", () => tx.apporteurIbanHistorique.deleteMany({ where: a })],
    ["apporteur_virements_compte", () => tx.apporteurVirementCompte.deleteMany({ where: a })],
    ["apporteur_numeros_reserves", () => tx.apporteurNumeroReserve.deleteMany({ where: a })],
    ["apporteur_documents_remis", () => tx.apporteurDocumentRemis.deleteMany({ where: a })],
    ["documents_envoyes_remis", () => tx.documentEnvoyeRemis.deleteMany({ where: a })],
    [
      "apporteur_regime_tva_changements",
      () => tx.apporteurRegimeTvaChangement.deleteMany({ where: a }),
    ],
    ["apporteur_avenants", () => tx.apporteurAvenant.deleteMany({ where: a })],
    ["apporteur_resiliation", () => tx.apporteurResiliation.deleteMany({ where: a })],
    ["apporteur_reseau_retrait", () => tx.apporteurReseauRetrait.deleteMany({ where: a })],
    ["apporteur_reseau_siret", () => tx.apporteurReseauSiret.deleteMany({ where: a })],
    ["apporteur_controles_registre", () => tx.apporteurControleRegistre.deleteMany({ where: a })],
    ["apporteur_connexions", () => tx.apporteurConnexion.deleteMany({ where: a })],
    ["apporteur_messages_recus", () => tx.apporteurMessageRecu.deleteMany({ where: a })],
    ["apporteur_appels", () => tx.apporteurAppel.deleteMany({ where: a })],
    ["apporteur_carte_codes", () => tx.apporteurCarteCode.deleteMany({ where: a })],
    ["team_page_brouillons", () => tx.teamPageBrouillon.deleteMany({ where: a })],
    ["team_page_refus", () => tx.teamPageRefus.deleteMany({ where: a })],
    ["team_page_invitations", () => tx.teamPageInvitation.deleteMany({ where: a })],
    ["team_page_avenants", () => tx.teamPageAvenant.deleteMany({ where: a })],
    ["team_member_demandes", () => tx.teamMemberDemande.deleteMany({ where: a })],
    ["apporteur_purges_rgpd", () => tx.apporteurPurgeRgpd.deleteMany({ where: a })],
    [
      "apporteurs_reseau",
      async () => {
        await tx.apporteurReseau.delete({ where: { id } });
        return { count: 1 };
      },
    ],
  ];
  const sortie: [string, number][] = [];
  for (const [nom, op] of t) sortie.push(await etape(nom, op));
  return sortie;
}

/** Archive : classé « retiré du réseau », lien personnel révoqué, note interne. Aucune suppression. */
async function archiverDossier(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const maintenant = new Date();
    await tx.apporteurReseauRetrait.upsert({
      where: { apporteurId: id },
      create: { apporteurId: id, retirePar: ACTEUR, motif: NOTE_RETIRE },
      update: {
        retireAt: maintenant,
        retirePar: ACTEUR,
        motif: NOTE_RETIRE,
        remisLe: null,
        remisPar: null,
      },
    });
    await tx.apporteurReseau.update({
      where: { id },
      data: { noteInterne: NOTE_RETIRE, versionLien: { increment: 1 } },
      select: { id: true },
    });
  });
}

const tableaux = (l: readonly [string, number][]): string =>
  l
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${t}=${n}`)
    .join(", ") || "(aucune ligne)";

async function traiterDossier(id: string, appliquer: boolean, sortie: string[]): Promise<void> {
  const essai = await transaction(appliquer, (tx) => supprimerDossier(tx, id));
  if (essai.ok) {
    sortie.push(
      appliquer
        ? `  dossier SUPPRIMÉ (une transaction) : ${tableaux(essai.val)}.`
        : `  [essai à blanc] le dossier SERAIT supprimé (transaction testée puis annulée) : ${tableaux(essai.val)}.`,
    );
    return;
  }
  if (!appliquer) {
    sortie.push(
      `  [essai à blanc] suppression REFUSÉE (${essai.motif}) : le dossier serait ARCHIVÉ (retiré du réseau, lien révoqué, note « ${NOTE_RETIRE} »).`,
    );
    return;
  }
  await archiverDossier(id);
  sortie.push(
    `  dossier NON supprimé (refus : ${essai.motif}, aucun déclencheur contourné) : ARCHIVÉ (retiré du réseau, lien révoqué, note « ${NOTE_RETIRE} »).`,
  );
}

/* ───────────────────────── 4. Demandes de contact ───────────────────────── */

async function traiterDemandes(
  a: { submissionId: string | null; emailHash: string },
  appliquer: boolean,
  sortie: string[],
): Promise<void> {
  const liees = await prisma.submission.findMany({
    where: {
      OR: [...(a.submissionId ? [{ id: a.submissionId }] : []), { contactEmailHash: a.emailHash }],
    },
    select: {
      id: true,
      contactName: true,
      contactEmail: true,
      ficheClientId: true,
      deletedAt: true,
      _count: { select: { piecesJointes: true } },
    },
  });
  if (liees.length === 0) {
    sortie.push("  demandes de contact : aucune liée.");
    return;
  }
  for (const s of liees) {
    if (!demandeEstEssai(decryptPii(s.contactName), decryptPii(s.contactEmail))) {
      sortie.push(
        `  demande ${s.id} : LAISSÉE (ne porte pas le nom ESSAI et une adresse +essai@).`,
      );
      continue;
    }
    // Pièces jointes (fichiers du compartiment privé) ou fiche prospect : jamais supprimées d'ici → archivée.
    if (s._count.piecesJointes > 0 || s.ficheClientId) {
      await archiverDemande(s.id, appliquer, sortie, "pièces jointes ou fiche prospect liée");
      continue;
    }
    const r = await transaction(appliquer, async (tx) => {
      const n = await etape("submissions", () => tx.submission.deleteMany({ where: { id: s.id } }));
      return n;
    });
    if (r.ok) {
      sortie.push(
        appliquer
          ? `  demande ${s.id} : SUPPRIMÉE.`
          : `  [essai à blanc] demande ${s.id} : SERAIT supprimée.`,
      );
    } else {
      await archiverDemande(s.id, appliquer, sortie, `suppression refusée : ${r.motif}`);
    }
  }
}

async function archiverDemande(
  id: string,
  appliquer: boolean,
  sortie: string[],
  pourquoi: string,
): Promise<void> {
  if (appliquer) {
    const maintenant = new Date();
    await prisma.submission.updateMany({
      where: { id },
      data: {
        status: "archived",
        archivedAt: maintenant,
        deletedAt: maintenant,
        needsAttention: false,
        internalNotes: NOTE_RETIRE,
      },
    });
  }
  sortie.push(
    `  demande ${id} : ${appliquer ? "ARCHIVÉE (corbeille, hors attention)" : "[essai à blanc] SERAIT archivée"} (${pourquoi}).`,
  );
}

/* ───────────────────────── Orchestration ───────────────────────── */

async function lireIdentite(id: string): Promise<IdentiteLue | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: { nom: true, email: true },
  });
  return a ? { nom: decryptPii(a.nom), email: decryptPii(a.email) } : null;
}

async function lister(): Promise<void> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { noteInterne: { in: [NOTE_ESSAI, NOTE_RETIRE] } },
    select: { id: true, prenom: true, statut: true },
    orderBy: { creeAt: "asc" },
  });
  for (const a of lignes) process.stdout.write(`${decryptPii(a.prenom)}\t${a.statut}\t${a.id}\n`);
  process.stdout.write(`${lignes.length} dossier(s) d'essai restant(s).\n`);
}

async function retirer(argIds: readonly string[], appliquer: boolean): Promise<void> {
  const ids = await verifierTous(argIds, lireIdentite);
  process.stdout.write(
    appliquer
      ? `${ids.length} dossier(s) d'essai : APPLICATION.\n`
      : `${ids.length} dossier(s) d'essai : essai à blanc (rien n'est écrit).\n`,
  );
  let echecs = 0;
  for (const id of ids) {
    const sortie = [`Dossier ${id}`];
    try {
      const a = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id },
        select: { submissionId: true, emailHash: true },
      });
      await traiterPage(id, appliquer, sortie);
      await traiterDemandes(a, appliquer, sortie);
      await traiterDossier(id, appliquer, sortie);
    } catch (e) {
      echecs += 1;
      sortie.push(`  ÉCHEC : ${motifBref(e)} (ce dossier est laissé tel quel pour la suite).`);
    }
    process.stdout.write(`${sortie.join("\n")}\n`);
  }
  if (!appliquer) process.stdout.write("Essai à blanc : rien n'est écrit. Ajouter --appliquer.\n");
  if (echecs > 0) throw new Error(`${echecs} dossier(s) en échec.`);
}

if (
  process.argv[1] &&
  /retirer-dossiers-essai\.ts$/.test(process.argv[1]) &&
  !process.env["VITEST"]
) {
  const argv = process.argv.slice(2);
  const travail = argv.includes("--lister")
    ? lister()
    : retirer(lireIds(argv), argv.includes("--appliquer"));
  travail
    .then(() => prisma.$disconnect())
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : "Échec.");
      process.exit(1);
    });
}
