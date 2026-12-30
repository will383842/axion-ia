/**
 * Réseau d'apporteurs (démarrage manuel) — les LECTURES de la console : liste des
 * apporteurs et fiche détaillée. Noms déchiffrés ici, jamais côté client.
 */

import "server-only";

import { idsSansLigne } from "./rapprochement-rendez-vous";
import { finReservation } from "./regle-attribution";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import type { ApporteurReseauStatut } from "../../../prisma/generated/client";
import {
  LIMITE_EMAILS_FICHE,
  lireEmailsAdressesA,
  type EmailDeLaFiche,
} from "@/features/admin-emails/emails-de-la-personne";

import { adressesConnuesDeLApporteur } from "./adresses-de-la-personne";
import { lireContenuPiece } from "./pieces-chiffrement";
import { STATUTS_CUMUL, cumulVigilanceCents, piecesVigilanceConformes } from "./commissions";
import { lireDossier } from "./donnees";
import { SEUIL_VIGILANCE_CENTS, ajouterJours } from "./regles";
import { totauxCommissions } from "./totaux-commissions";
import { idsRetires } from "./retrait";
import { WHERE_PIECE_A_JUGER } from "./pieces-a-juger";
import { lireSourceRendezVous, rendezVousNonTenu } from "./statut-rendez-vous";

export const LIBELLE_STATUT_APPORTEUR: Readonly<Record<ApporteurReseauStatut, string>> = {
  dossier_en_cours: "Dossier en cours",
  a_verifier: "À vérifier",
  a_completer: "À compléter",
  signe: "Signé",
  refuse: "Refusé",
  resilie: "Terminé",
};

export interface LigneApporteur {
  id: string;
  nom: string;
  statut: ApporteurReseauStatut;
  denomination: string | null;
  entreprises: number;
  commissionsDuesCents: number;
  commissionsVerseesCents: number;
  creeAt: Date;
  signeParSocieteAt: Date | null;
  /** Pièces déposées, non remplacées, hors photo : celles qu'il reste à juger. */
  piecesAJuger: number;
}

/** Taille d'une page des listes de la console (pagination simple, précédent / suivant). */
export const PAR_PAGE = 100;

/** Nombre d'apporteurs par statut, et total des commissions à verser (toutes pages confondues). */
export async function compterApporteurs(): Promise<{
  parStatut: Partial<Record<ApporteurReseauStatut, number>>;
  commissionsDuesCents: number;
  /** Apporteurs retirés du réseau (2026-10-07) : hors des compteurs par statut. */
  retires: number;
}> {
  if (process.env.DATABASE_URL?.includes("stub.invalid"))
    return { parStatut: {}, commissionsDuesCents: 0, retires: 0 };
  const retires = await idsRetires();
  const [g, dues] = await Promise.all([
    prisma.apporteurReseau.groupBy({
      by: ["statut"],
      // Plan 39-2 : un dossier effacé (effaceLe) n'est plus compté nulle part.
      where: { effaceLe: null, ...(retires.size > 0 ? { id: { notIn: [...retires] } } : {}) },
      _count: { _all: true },
    }),
    prisma.commissionApporteur.aggregate({
      where: { statut: { in: ["due", "en_attente_vigilance"] } },
      _sum: { montantCents: true },
    }),
  ]);
  return {
    parStatut: Object.fromEntries(g.map((x) => [x.statut, x._count._all])),
    commissionsDuesCents: dues._sum.montantCents ?? 0,
    // Les dossiers effacés sont classés d'office mais ne se revoient pas : ils ne comptent pas.
    retires:
      retires.size > 0
        ? await prisma.apporteurReseau.count({
            where: { id: { in: [...retires] }, effaceLe: null },
          })
        : 0,
  };
}

type PerimetreListe = {
  statuts?: readonly ApporteurReseauStatut[];
  retires?: boolean;
};

/** Le périmètre d'un onglet : les mêmes règles pour la liste et pour la recherche. */
async function perimetreDeLOnglet(o: PerimetreListe) {
  // Les fiches retirées du réseau (2026-10-07) n'apparaissent QUE dans l'onglet « Retirés ».
  const retires = [...(await idsRetires())];
  return o.retires
    ? { id: { in: retires }, effaceLe: null }
    : {
        effaceLe: null,
        ...(o.statuts ? { statut: { in: [...o.statuts] } } : {}),
        ...(retires.length > 0 ? { id: { notIn: retires } } : {}),
      };
}

/** Sans accent ni majuscule : « helene » trouve « Hélène ». */
const sansAccent = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Nombre maximal de fiches dont on déchiffre le nom et l'e-mail pour une recherche (les plus
 * récentes de l'onglet). Le nom, le prénom et l'e-mail sont chiffrés : la base ne sait pas les
 * chercher par morceau. Le SIREN, l'e-mail COMPLET (par empreinte), la dénomination et
 * l'adresse sont cherchés par la base, sans cette limite.
 */
export const LIMITE_RECHERCHE = 2000;

/**
 * Recherche dans la liste des apporteurs (lot L11) : un seul mot ou morceau de mot, qui peut être
 * un nom, un prénom, une partie d'e-mail, une ville (dans l'adresse), une dénomination ou un SIREN.
 * Reste dans l'onglet demandé ; renvoie les identifiants qui correspondent (noms, puis e-mails, puis
 * dénominations, adresses et SIREN ; du plus récent au plus ancien dans chaque groupe), et `partielle` quand la limite ci-dessus a été atteinte.
 */
export async function rechercherApporteurs(
  o: PerimetreListe & { q: string; identiteSeulement?: boolean },
): Promise<{ ids: string[]; partielle: boolean }> {
  const q = o.q.trim().slice(0, 100);
  if (!q || process.env.DATABASE_URL?.includes("stub.invalid"))
    return { ids: [], partielle: false };
  const where = await perimetreDeLOnglet(o);
  const chiffres = q.replace(/[\s.]/g, "");
  // Rôle sans `peutOuvrirDossierApporteur` (reader, editor) : la liste ne lui montre que le nom et
  // la dénomination ; chercher dans l'e-mail, le SIREN ou l'adresse serait un oracle de présence.
  const restreint = o.identiteSeulement === true;
  const empreinte = !restreint && q.includes("@") ? hashEmailForLookup(q) : null;
  const [parBase, candidats] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: {
        AND: [
          where,
          {
            OR: [
              ...(!restreint && /^\d{9}$/.test(chiffres) ? [{ siren: chiffres }] : []),
              ...(empreinte ? [{ emailHash: empreinte }] : []),
              { denomination: { contains: q, mode: "insensitive" as const } },
              ...(restreint ? [] : [{ adresse: { contains: q, mode: "insensitive" as const } }]),
            ],
          },
        ],
      },
      orderBy: [{ creeAt: "desc" }, { id: "asc" }],
      select: { id: true },
    }),
    prisma.apporteurReseau.findMany({
      where,
      orderBy: [{ creeAt: "desc" }, { id: "asc" }],
      take: LIMITE_RECHERCHE,
      select: { id: true, prenom: true, nom: true, ...(restreint ? {} : { email: true }) },
    }),
  ]);
  const cherche = sansAccent(q);
  const contient = (t: string) => sansAccent(t).includes(cherche);
  const parNom = candidats.filter((c) =>
    contient(`${decryptPii(c.prenom) ?? ""} ${decryptPii(c.nom) ?? ""}`),
  );
  const parEmail = restreint ? [] : candidats.filter((c) => contient(decryptPii(c.email) ?? ""));
  // Les noms d'abord : la palette ⌘K n'en montre que les premiers.
  const ids = new Set([...parNom, ...parEmail, ...parBase].map((x) => x.id));
  return { ids: [...ids], partielle: candidats.length >= LIMITE_RECHERCHE };
}

export async function listerApporteurs(
  o: PerimetreListe & { page?: number; ids?: readonly string[] } = {},
): Promise<LigneApporteur[]> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  const page = Math.max(1, Math.floor(o.page ?? 1));
  const perimetre = await perimetreDeLOnglet(o);
  // `ids` : la recherche a déjà choisi les fiches ; on ne garde que celles-là.
  const where = o.ids ? { AND: [perimetre, { id: { in: [...o.ids] } }] } : perimetre;
  const lignes = await prisma.apporteurReseau.findMany({
    where,
    orderBy: [{ creeAt: "desc" }, { id: "asc" }],
    take: PAR_PAGE,
    skip: (page - 1) * PAR_PAGE,
    select: {
      id: true,
      prenom: true,
      nom: true,
      statut: true,
      denomination: true,
      creeAt: true,
      signeParSocieteAt: true,
      _count: { select: { presentations: true } },
      commissions: {
        select: {
          statut: true,
          montantCents: true,
          activite: true,
          verseeAt: true,
          releveMois: true,
        },
      },
    },
  });
  // UNE requête groupée pour toute la page (pas de lecture par apporteur).
  const retires = lignes.length ? await idsRetires() : new Set<string>();
  const aJuger = lignes.length
    ? await prisma.pieceApporteur.groupBy({
        by: ["apporteurId"],
        where: {
          ...WHERE_PIECE_A_JUGER,
          apporteurId: { in: lignes.map((l) => l.id).filter((id) => !retires.has(id)) },
        },
        _count: { _all: true },
      })
    : [];
  const parApporteur = new Map(aJuger.map((g) => [g.apporteurId, g._count._all]));
  return lignes.map((a) => ({
    id: a.id,
    nom: `${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`.trim() || "(sans nom)",
    statut: a.statut,
    denomination: a.denomination,
    entreprises: a._count.presentations,
    ...totauxCommissions(a.commissions),
    creeAt: a.creeAt,
    signeParSocieteAt: a.signeParSocieteAt,
    piecesAJuger: parApporteur.get(a.id) ?? 0,
  }));
}

export interface EntrepriseDeLApporteur {
  id: string;
  denomination: string;
  siren: string;
  statut: string;
  recueAt: Date;
  confirmeeAt: Date | null;
  protegeeJusquAt: Date | null;
  prolongeeAt: Date | null;
}

export interface CommissionDeLApporteur {
  id: string;
  activite: string;
  palier: string | null;
  factureHtCents: number;
  montantCents: number | null;
  statut: string;
  parrainage: boolean;
  creeAt: Date;
  verseeAt: Date | null;
  /** Posé quand une reprise est imputée sur une autofacture. */
  releveMois: string | null;
  /** Autofacture impossible faute de donnée : ce qui manque. */
  autofactureAttenteMotif: string | null;
}

/** La preuve de signature pour l'écran : le texte archivé (~60 Ko) reste en base. */
function sansTexteArchive(json: unknown): Record<string, unknown> | null {
  if (!json || typeof json !== "object") return null;
  const { texte: _texte, ...reste } = json as Record<string, unknown>;
  return reste;
}

export async function lireFicheApporteur(id: string) {
  const dossier = await lireDossier(id);
  if (!dossier) return null;
  const [a, presentations, commissions, parrains, piecesVigilance, purgees] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id },
      select: {
        noteInterne: true,
        parrainId: true,
        contratCle: true,
        contratSigneCle: true,
        submissionId: true,
        creeAt: true,
        refuseAt: true,
        signatureApporteur: true,
        filleuls: { select: { id: true, prenom: true, nom: true, statut: true } },
      },
    }),
    prisma.presentationEntreprise.findMany({
      where: { apporteurId: id },
      orderBy: { recueAt: "desc" },
      select: {
        id: true,
        denomination: true,
        siren: true,
        statut: true,
        recueAt: true,
        confirmeeAt: true,
        protegeeJusquAt: true,
        prolongeeAt: true,
      },
    }),
    prisma.commissionApporteur.findMany({
      where: { apporteurId: id },
      orderBy: { creeAt: "desc" },
      select: {
        id: true,
        activite: true,
        palier: true,
        factureHtCents: true,
        montantCents: true,
        statut: true,
        parrainage: true,
        creeAt: true,
        verseeAt: true,
        releveMois: true,
        autofactureAttenteMotif: true,
      },
    }),
    prisma.apporteurReseau.findMany({
      where: { statut: "signe", id: { not: id } },
      select: { id: true, prenom: true, nom: true },
      take: 500,
    }),
    prisma.pieceApporteur.findMany({
      where: { apporteurId: id, type: { in: ["vigilance", "immatriculation"] }, remplaceeAt: null },
      select: { type: true, statut: true, expireAt: true, remplaceeAt: true },
    }),
    // Pièces dont le fichier est effacé : la console n'affiche plus de lien « Ouvrir ».
    prisma.pieceApporteur.findMany({
      where: { apporteurId: id, remplaceeAt: null, purgeeAt: { not: null } },
      select: { id: true },
    }),
  ]);
  // Art. 6.2 : le cumul est apprécié TOUTES TAXES COMPRISES, au régime de chaque pièce (figé) — la
  // MÊME fonction que la décision (`cumulVigilanceCents`), pour que la console et elle ne divergent pas.
  const cumulHt = commissions
    .filter((c) => (STATUTS_CUMUL as readonly string[]).includes(c.statut))
    .reduce((s, c) => s + (c.montantCents ?? 0), 0);
  const cumulTtc = await cumulVigilanceCents(id).catch(() => cumulHt);
  const nom = (x: { prenom: string; nom: string }) =>
    `${decryptPii(x.prenom) ?? ""} ${decryptPii(x.nom) ?? ""}`.trim();
  return {
    dossier,
    piecesPurgeesIds: purgees.map((p) => p.id),
    noteInterne: a?.noteInterne ?? null,
    parrainId: a?.parrainId ?? null,
    aContratApporteur: !!a?.contratCle,
    aContratSigne: !!a?.contratSigneCle,
    submissionId: a?.submissionId ?? null,
    creeAt: a?.creeAt ?? null,
    signature: sansTexteArchive(a?.signatureApporteur),
    filleuls: (a?.filleuls ?? []).map((f) => ({ id: f.id, nom: nom(f), statut: f.statut })),
    parrainsPossibles: parrains.map((p) => ({ id: p.id, nom: nom(p) })),
    entreprises: presentations as EntrepriseDeLApporteur[],
    commissions: commissions as CommissionDeLApporteur[],
    /** Mêmes totaux que la liste des apporteurs (`totauxCommissions`) : jamais resommés par un écran. */
    ...totauxCommissions(commissions),
    /** Cumul vers le seuil de 5 000 € (art. 5.4) et état des deux pièces demandées. */
    vigilance: {
      cumulCents: cumulTtc,
      seuilCents: SEUIL_VIGILANCE_CENTS,
      piecesConformes: piecesVigilanceConformes(piecesVigilance, new Date()),
      piecesEnAttente: piecesVigilance.filter((p) => p.statut === "deposee").length,
    },
  };
}

export type FicheApporteur = NonNullable<Awaited<ReturnType<typeof lireFicheApporteur>>>;

export interface PieceHistorique {
  id: string;
  type: string;
  libelle: string | null;
  nomFichier: string;
  statut: "deposee" | "conforme" | "a_retransmettre";
  deposeeAt: Date;
  remplaceeAt: Date | null;
  purgee: boolean;
  /** Nom de l'admin déposant ; `null` = déposée par l'apporteur. */
  deposeePar: string | null;
}

/**
 * Toutes les versions des pièces (courantes et remplacées), pour l'historique de la fiche.
 * Lecture seule : rien n'est effacé, une version remplacée reste ouvrable.
 */
/** Plafond de lignes lues pour l'historique d'une fiche (lecture bornée). */
export const LIMITE_PIECES_HISTORIQUE = 200;

export async function lirePiecesHistorique(apporteurId: string): Promise<PieceHistorique[]> {
  const lignes = await prisma.pieceApporteur.findMany({
    where: { apporteurId },
    orderBy: [{ type: "asc" }, { deposeeAt: "desc" }, { id: "asc" }],
    take: LIMITE_PIECES_HISTORIQUE,
    select: {
      id: true,
      type: true,
      libelle: true,
      nomFichier: true,
      statut: true,
      deposeeAt: true,
      remplaceeAt: true,
      purgeeAt: true,
      deposeeParAdminId: true,
    },
  });
  const ids = [...new Set(lignes.map((l) => l.deposeeParAdminId).filter((x): x is string => !!x))];
  const admins = ids.length
    ? await prisma.adminUser.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    : [];
  const noms = new Map(admins.map((a) => [a.id, a.name]));
  return lignes.map((l) => ({
    id: l.id,
    type: l.type,
    libelle: l.libelle,
    nomFichier: l.nomFichier,
    statut: l.statut,
    deposeeAt: l.deposeeAt,
    remplaceeAt: l.remplaceeAt,
    purgee: l.purgeeAt !== null,
    deposeePar: l.deposeeParAdminId ? (noms.get(l.deposeeParAdminId) ?? "un administrateur") : null,
  }));
}

/** Les octets d'une pièce, pour la route de téléchargement de la console. */
export async function lireOctetsPiece(apporteurId: string, pieceId: string) {
  const p = await prisma.pieceApporteur.findFirst({
    where: { id: pieceId, apporteurId },
    select: {
      type: true,
      nomFichier: true,
      typeMime: true,
      purgeeAt: true,
      contenu: { select: { octets: true } },
    },
  });
  if (!p || p.purgeeAt || !p.contenu) return null;
  return {
    type: p.type,
    nomFichier: p.nomFichier,
    typeMime: p.typeMime,
    // Déchiffrée ici, seul point de lecture (aperçu console et antivirus à l'ouverture).
    octets: lireContenuPiece(p.contenu.octets),
  };
}

// ── Validation par rendez-vous (lot 6) ───────────────────────────────────

export type MotifProposition =
  "lien_declaration" | "email_exact" | "meme_entreprise" | "meme_siren";

/** Pourquoi l'outil a rapproché ce rendez-vous de cette entreprise, en clair. */
export const LIBELLE_MOTIF_PROPOSITION: Readonly<Record<MotifProposition, string>> = {
  lien_declaration: "Rendez-vous pris par le lien de réservation personnel de cette déclaration",
  email_exact: "Même adresse e-mail que la personne présentée",
  meme_entreprise: "Même entreprise (même domaine professionnel ou même fiche client)",
  meme_siren: "Même SIREN (une fiche client de cette entreprise a réservé)",
};

export interface PropositionVue {
  id: string;
  presentationId: string;
  denomination: string;
  siren: string;
  apporteur: string;
  /** Rendez-vous Calendly ou rencontre ; `null` sinon (jamais pour une proposition). */
  rendezVousCle: string;
  motif: string;
  motifLibelle: string;
  apporteurCite: boolean;
  recueAt: Date;
  prisAt: Date;
  rendezVousAt: Date | null;
  /** Le rendez-vous a-t-il déjà eu lieu (date passée) ? Sinon le dirigeant attend. */
  tenuPasse: boolean;
  /** Annulé, reporté ou absent depuis la proposition : à écarter, ou à saisir « Annulé par Axion IA ». */
  nonTenu: boolean;
}

/**
 * Les propositions du rapprochement que le dirigeant n'a ni retenues ni écartées, pour des
 * présentations encore « réservées » (filtre posé avant la borne de 200).
 * Table absente (fenêtre app/worker) : liste vide.
 */
/** Au-delà, la liste est tronquée : l'écran le dit (`lignes.length >= LIMITE_PROPOSITIONS`). */
export const LIMITE_PROPOSITIONS = 200;

export async function lirePropositionsATraiter(
  maintenant: Date = new Date(),
): Promise<PropositionVue[]> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  // Le filtre « présentation réservée » est posé AVANT la borne : une proposition inerte (présentation
  // déjà traitée) ne doit jamais masquer, en tête de file, celle qui attend vraiment le dirigeant.
  // (Pas de relation Prisma entre les deux modèles : on lit d'abord les identifiants.)
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { statut: "reservee" },
    select: {
      id: true,
      denomination: true,
      siren: true,
      recueAt: true,
      apporteur: { select: { prenom: true, nom: true } },
    },
  });
  if (presentations.length === 0) return [];
  let propositions;
  try {
    propositions = await prisma.propositionRendezVousPresentation.findMany({
      where: {
        ecarteeAt: null,
        retenueAt: null,
        presentationId: { in: presentations.map((p) => p.id) },
      },
      orderBy: [{ creeAt: "asc" }, { id: "asc" }],
      take: LIMITE_PROPOSITIONS,
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2021") return [];
    throw err;
  }
  if (propositions.length === 0) return [];
  const parId = new Map(presentations.map((p) => [p.id, p]));
  // Rendez-vous annulé / absent / reporté depuis la proposition : il ne se valide pas (état relu à
  // la source dans la transaction), mais il RESTE VISIBLE, marqué `nonTenu` : il retient l'ancien
  // apporteur tant que le dirigeant ne l'a pas écarté (ou saisi « Annulé par Axion IA »).
  const ecartes = new Set<string>();
  for (const cle of new Set(propositions.map((p) => p.rendezVousCle))) {
    const src = await lireSourceRendezVous(prisma, cle);
    if (src && rendezVousNonTenu(src)) ecartes.add(cle);
  }
  const sorties: PropositionVue[] = [];
  for (const pr of propositions) {
    const p = parId.get(pr.presentationId);
    if (!p) continue; // la présentation n'est plus « réservée » : plus rien à proposer
    sorties.push({
      id: pr.id,
      presentationId: p.id,
      denomination: p.denomination,
      siren: p.siren,
      apporteur:
        `${decryptPii(p.apporteur.prenom) ?? ""} ${decryptPii(p.apporteur.nom) ?? ""}`.trim(),
      rendezVousCle: pr.rendezVousCle,
      motif: pr.motif,
      motifLibelle:
        LIBELLE_MOTIF_PROPOSITION[pr.motif as MotifProposition] ?? "Rapprochement de l'outil",
      apporteurCite: pr.apporteurCite,
      recueAt: p.recueAt,
      prisAt: pr.prisAt,
      rendezVousAt: pr.rendezVousAt,
      nonTenu: ecartes.has(pr.rendezVousCle),
      tenuPasse: !!pr.rendezVousAt && pr.rendezVousAt.getTime() <= maintenant.getTime(),
    });
  }
  return sorties;
}

/** Une entreprise « réservée » qui attend un rendez-vous (pour la saisie manuelle du dirigeant). */
export interface ReservationOuverteVue {
  presentationId: string;
  denomination: string;
  siren: string;
  apporteur: string;
  recueAt: Date;
  reserveeJusquAt: Date;
  /** Fin de la réservation SANS validation (rattrapage possible), sinon `null`. */
  echueAt: Date | null;
}

/** Mention de la console pour une réservation échue : la validation reste possible. */
export const LIBELLE_RESERVATION_ECHUE = (dateEnClair: string): string =>
  `Réservation terminée le ${dateEnClair} ; validation encore possible si le rendez-vous a été pris avant cette date`;

export async function lireReservationsOuvertes(): Promise<ReservationOuverteVue[]> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return [];
  let lignes;
  try {
    // Deux lectures bornées : les réservations en cours (les plus proches du terme d'abord), puis les
    // échues non validées (les plus récentes d'abord) : une longue file d'anciennes échues ne
    // masque jamais les réservations en cours.
    const select = { presentationId: true, reserveeJusquAt: true, echueAt: true } as const;
    const [enCours, echues] = await Promise.all([
      prisma.presentationReservation.findMany({
        where: { regle: { in: ["rendez_vous", "reservation"] }, valideeAt: null, echueAt: null },
        orderBy: [{ reserveeJusquAt: "asc" }],
        take: 300,
        select,
      }),
      prisma.presentationReservation.findMany({
        where: {
          regle: { in: ["rendez_vous", "reservation"] },
          valideeAt: null,
          echueAt: { not: null },
        },
        orderBy: [{ echueAt: "desc" }],
        take: 100,
        select,
      }),
    ]);
    // Sans ligne, mais le contrat en vigueur admet la réservation (`idsSansLigne`) : saisissables aussi.
    // 30 jours de marge : un entretien pris à temps peut être saisi après le terme (contact revenu en erreur).
    const sansLigne = await prisma.presentationEntreprise.findMany({
      where: { id: { in: await idsSansLigne(ajouterJours(new Date(), -30)) } },
      select: { id: true, recueAt: true },
    });
    lignes = [
      ...enCours,
      ...sansLigne.map((p) => ({
        presentationId: p.id,
        reserveeJusquAt: finReservation(p.recueAt),
        echueAt: null,
      })),
      ...echues,
    ];
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2021") return [];
    throw err;
  }
  if (lignes.length === 0) return [];
  const presentations = await prisma.presentationEntreprise.findMany({
    where: {
      id: { in: lignes.map((l) => l.presentationId) },
      // En cours, ou échue sans validation et jamais confirmée (rattrapage).
      OR: [{ statut: "reservee" }, { statut: "terminee", confirmeeAt: null }],
    },
    select: {
      id: true,
      statut: true,
      denomination: true,
      siren: true,
      recueAt: true,
      apporteur: { select: { prenom: true, nom: true } },
    },
  });
  const parId = new Map(presentations.map((p) => [p.id, p]));
  const sorties: ReservationOuverteVue[] = [];
  for (const l of lignes) {
    const p = parId.get(l.presentationId);
    if (!p) continue;
    // `terminee` sans échéance (résiliation) : rien à rattraper.
    if (p.statut === "terminee" && !l.echueAt) continue;
    sorties.push({
      presentationId: p.id,
      denomination: p.denomination,
      siren: p.siren,
      apporteur:
        `${decryptPii(p.apporteur.prenom) ?? ""} ${decryptPii(p.apporteur.nom) ?? ""}`.trim(),
      recueAt: p.recueAt,
      reserveeJusquAt: l.reserveeJusquAt,
      echueAt: l.echueAt ?? null,
    });
  }
  return sorties;
}

export interface ChangementRegimeTvaVu {
  id: string;
  regimeTva: "assujetti" | "franchise_293b";
  numeroTva: string | null;
  regimeAvant: "assujetti" | "franchise_293b" | null;
  /** « AAAA-MM-JJ » (jour de Paris). */
  effetAu: string;
  saisiAt: Date;
  annule: boolean;
}

/**
 * L'historique des changements de régime de TVA d'un apporteur (le plus récent d'abord). Table
 * absente (migration pas encore passée) : liste vide, la fiche reste lisible.
 */
export async function lireChangementsRegimeTva(
  apporteurId: string,
): Promise<ChangementRegimeTvaVu[]> {
  try {
    const l = await prisma.apporteurRegimeTvaChangement.findMany({
      where: { apporteurId },
      orderBy: [{ effetAu: "desc" }, { saisiAt: "desc" }],
      take: 50,
      select: {
        id: true,
        regimeTva: true,
        numeroTva: true,
        regimeAvant: true,
        effetAu: true,
        saisiAt: true,
        annuleAt: true,
      },
    });
    return l.map((c) => ({
      id: c.id,
      regimeTva: c.regimeTva,
      numeroTva: c.numeroTva,
      regimeAvant: c.regimeAvant,
      effetAu: c.effetAu.toISOString().slice(0, 10),
      saisiAt: c.saisiAt,
      annule: c.annuleAt !== null,
    }));
  } catch {
    return [];
  }
}

/** Nombre maximal d'e-mails relus dans l'historique de la fiche (limite partagée). */
export const LIMITE_HISTORIQUE_EMAILS = LIMITE_EMAILS_FICHE;

/** Une ligne de l'historique : le type est commun à toutes les fiches d'une personne. */
export type EmailDeLApporteur = EmailDeLaFiche;

/**
 * Historique des e-mails envoyés à un apporteur (lecture seule), lus dans `EmailLog`.
 *
 * 🔴 La lecture se fait par ADRESSE, et non plus par entité. L'ancienne version ne
 * gardait que les lignes posées sur `ApporteurReseau` / id de l'apporteur ou sur
 * `PresentationEntreprise` / id d'une de ses présentations. Or l'e-mail de bienvenue
 * « apporteur-issue-retenu » part sur la clé de sa CANDIDATURE (`Submission` /
 * `submissionId`) : la fiche de Gaëlle affichait « 0 » alors qu'il était parti.
 *
 * On lit donc toutes les lignes dont le DESTINATAIRE est une de ses adresses connues
 * (`recipient` est en clair, `citext`) : l'adresse du dossier, et celle de sa
 * candidature d'origine (déchiffrée, cf. `adressesConnuesDeLApporteur`). Le filtre par
 * destinataire reste indispensable : beaucoup de lignes rattachées à ses fiches ne lui
 * sont PAS adressées (alerte interne à Axion, courrier à l'entreprise présentée).
 *
 * Limite assumée : une adresse que ni le dossier ni la candidature n'enregistrent
 * (adresse changée puis effacée des deux côtés) n'apparaît pas. Sans adresse connue,
 * la liste est vide plutôt que de montrer les courriers d'autrui. Plus récents
 * d'abord, 50 au plus.
 */
export async function lireHistoriqueEmailsApporteur(
  apporteurId: string,
  email: string | null,
): Promise<EmailDeLApporteur[]> {
  return (await lireHistoriqueEmailsApporteurDetail(apporteurId, email)).emails;
}

/**
 * Même lecture, avec ce que l'écran doit pouvoir dire : la limite a-t-elle mordu
 * (`tronque`) et quelles adresses ont été lues (`adresses`, proposées en filtre).
 */
export async function lireHistoriqueEmailsApporteurDetail(
  apporteurId: string,
  email: string | null,
): Promise<{ emails: EmailDeLApporteur[]; tronque: boolean; adresses: string[] }> {
  const adresses = await adressesConnuesDeLApporteur(apporteurId, email);
  // Anti-requalification : les e-mails écrits à la main depuis Zoho n'ont pas leur place sur la
  // fiche d'un apporteur (docs/partners/ANTI-REQUALIFICATION.md) — on ne les lit même pas.
  const { emails, tronque } = await lireEmailsAdressesA(adresses, LIMITE_EMAILS_FICHE, {
    inclureEnvoisZoho: false,
  });
  return { emails, tronque, adresses };
}

/**
 * La photo courante de l'apporteur (dernière version non remplacée, fichier non effacé), pour
 * la vignette de la fiche. Usage console seulement : l'appelant a déjà vérifié le droit de voir les
 * données personnelles. Renvoie l'identifiant de la pièce, servie par la route protégée des pièces.
 * Règle d'affichage : sans ce droit (`peutPhoto` faux), la page ne donne aucun lien vers la photo
 * (`lienOuvrir` vaut null) : pas de lien qui mène à un refus.
 */
export async function lirePhotoCourante(apporteurId: string): Promise<{ id: string } | null> {
  return prisma.pieceApporteur.findFirst({
    where: { apporteurId, type: "photo", remplaceeAt: null, purgeeAt: null },
    orderBy: { deposeeAt: "desc" },
    select: { id: true },
  });
}
