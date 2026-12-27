/**
 * Espace client (ADR 0086, lot L7) : les pièces, en liste et une par une.
 *
 * UNE clause pour les deux, `clausesServables` : ce que la liste montre et ce que le téléchargement sert ne
 * peuvent pas diverger. Une pièce demandée se cherche DANS le périmètre, en une requête, jamais « lire puis
 * comparer » : la pièce d'un autre et une pièce absente se confondent.
 */
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import {
  inscriptionsVisiblesPar,
  SELECT_INSCRIPTION,
  sessionsSansAutreEntreprise,
  type InscriptionLue,
  type PerimetreClient,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import {
  clausesPiecesPour,
  typesDocumentVisibles,
} from "@/server/qualiopi/espace-client/pieces-visibles";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import { Prisma, type DocumentType } from "../../../../prisma/generated/client";
import { lirePerimetre } from "./perimetre";
import { chargerPrestations, lireMesPrestations } from "./prestations";
import {
  cleDepuisAdresse,
  MAX_AFFICHES,
  type FamilleVisible,
  type GenrePiece,
  type LireMaPrestation,
  type LireMesPieces,
  type PieceVue,
  type TypePiece,
} from "./types";

/** La base, ou la transaction de qui relit une pièce avant de la servir. */
type Lecteur = Pick<
  Prisma.TransactionClient,
  "devis" | "documentGenere" | "enrollment" | "factureFormation" | "trainingSession"
>;

// ── La clause commune ────────────────────────────────────────────────────────

/**
 * Absente, ou écrite « faux ». `NOT (… = true)` écarterait toute pièce sans cette clé : en SQL, une clé
 * absente vaut NULL, et NOT NULL n'est pas vrai.
 */
const pasMarque = (...path: string[]): Prisma.DocumentGenereWhereInput => ({
  OR: [{ metadata: { path, equals: Prisma.DbNull } }, { metadata: { path, equals: false } }],
});

/** Ni annulé, ni remplacé, ni spécimen (les deux endroits où une pièce se dit spécimen). */
const DOCUMENT_SERVABLE: Prisma.DocumentGenereWhereInput = {
  annuleeAt: null,
  remplaceeParNumero: null,
  AND: [pasMarque("specimen"), pasMarque("renderData", "data", "estSpecimen")],
};

function clausesServables(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  inscriptions: readonly InscriptionLue[],
) {
  const c = clausesPiecesPour(perimetre, role, inscriptions);
  return {
    devis: c.devis,
    factures: c.factures,
    documents: {
      AND: [DOCUMENT_SERVABLE, { OR: [c.conventions, c.certificats] }],
    } satisfies Prisma.DocumentGenereWhereInput,
  };
}

const SELECT_FICHIER = {
  id: true,
  type: true,
  numero: true,
  createdAt: true,
  exemplaireSigneKey: true,
  statutSignature: true,
  signatures: { where: { partie: "client", revokedAt: null }, select: { id: true }, take: 1 },
} as const satisfies Prisma.DocumentGenereSelect;

/** Le document qui porte le fichier. Reste côté serveur : il mène à la clé de stockage. */
export type Fichier = Prisma.DocumentGenereGetPayload<{ select: typeof SELECT_FICHIER }>;

/**
 * Le fichier d'un devis ou d'une facture DÉJÀ autorisés : même règle d'état que les autres documents, et
 * le type attendu. `FactureFormation.documentId` n'a pas de relation Prisma : d'où la lecture à part.
 */
async function lireFichiersLies(
  db: Lecteur,
  ids: readonly (string | null)[],
  types: readonly DocumentType[],
): Promise<ReadonlyMap<string, Fichier>> {
  const connus = ids.filter((id): id is string => id !== null);
  if (connus.length === 0) return new Map();
  const lus = await db.documentGenere.findMany({
    where: { AND: [DOCUMENT_SERVABLE, { id: { in: connus }, type: { in: [...types] } }] },
    select: SELECT_FICHIER,
  });
  return new Map(lus.map((d) => [d.id, d]));
}

const typeDeFacture = (f: { readonly avoirDeId: string | null }) =>
  f.avoirDeId === null ? ("facture" as const) : ("avoir" as const);

const SELECT_FACTURE = {
  id: true,
  numero: true,
  avoirDeId: true,
  documentId: true,
  sessionId: true,
  enrollmentId: true,
  avoirDe: { select: { sessionId: true, enrollmentId: true } },
} as const satisfies Prisma.FactureFormationSelect;
type FactureLue = Prisma.FactureFormationGetPayload<{ select: typeof SELECT_FACTURE }>;

/**
 * La session dont le fichier de cette facture nomme TOUS les inscrits : émise au niveau de la session, elle
 * les écrit dans sa désignation. Celle d'une place n'en nomme qu'un. L'avoir reprend sa facture d'origine.
 */
function sessionNommee(f: FactureLue): string | null {
  const origine = f.avoirDe ?? f;
  return origine.enrollmentId === null ? origine.sessionId : null;
}

/**
 * Le fichier de chaque facture DÉJÀ autorisée, s'il est du type annoncé et ne nomme le salarié d'aucune
 * autre entreprise. Sinon elle n'y est pas : la ligne reste, sans bouton.
 */
async function lireFichiersDeFactures(
  db: Lecteur,
  perimetre: PerimetreClient,
  factures: readonly FactureLue[],
): Promise<ReadonlyMap<string, Fichier>> {
  const ids = [...new Set(factures.flatMap((f) => sessionNommee(f) ?? []))];
  const [fichiers, sessions] = await Promise.all([
    lireFichiersLies(
      db,
      factures.map((f) => f.documentId),
      ["facture", "avoir"],
    ),
    ids.length === 0
      ? []
      : db.trainingSession.findMany({
          where: { AND: [sessionsSansAutreEntreprise(perimetre), { id: { in: ids } }] },
          select: { id: true },
        }),
  ]);
  const propres = new Set(sessions.map((s) => s.id));
  return new Map(
    factures.flatMap((f): [string, Fichier][] => {
      const d = fichiers.get(f.documentId ?? "");
      if (d?.type !== typeDeFacture(f)) return [];
      const nommee = sessionNommee(f);
      return nommee === null || propres.has(nommee) ? [[f.id, d]] : [];
    }),
  );
}

/**
 * Les inscriptions qui peuvent rendre un certificat visible : celles des seules sessions qui portent une
 * telle pièce. Aucune borne de nombre : une inscription oubliée cacherait un certificat.
 */
async function lireInscriptions(
  db: Lecteur,
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  piece: Prisma.DocumentGenereWhereInput,
): Promise<readonly InscriptionLue[]> {
  const types = typesDocumentVisibles(role, "certificats");
  if (types.length === 0) return [];
  const documents = { some: { AND: [{ type: { in: types } }, piece] } };
  return db.enrollment.findMany({
    where: { AND: [inscriptionsVisiblesPar(perimetre), { session: { documents } }] },
    select: SELECT_INSCRIPTION,
  });
}

// ── Une pièce ────────────────────────────────────────────────────────────────

export interface PieceTrouvee {
  readonly type: TypePiece;
  readonly numero: string;
  /** `null` : la pièce existe, son fichier n'est pas servable. */
  readonly fichier: Fichier | null;
}

/**
 * `null` : hors périmètre, hors rôle, hors liste blanche, annulée, ou absente. Rien ne les distingue.
 * `db` : la transaction qui relit la pièce juste avant de la servir.
 */
export async function trouverPiece(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  genre: GenrePiece,
  id: string,
  db: Lecteur = prisma,
): Promise<PieceTrouvee | null> {
  if (genre === "devis") {
    const { devis } = clausesServables(perimetre, role, []);
    const d = await db.devis.findFirst({
      where: { AND: [devis, { id }] },
      select: { numero: true, documentGenereId: true },
    });
    if (d === null) return null;
    const fichiers = await lireFichiersLies(db, [d.documentGenereId], ["devis"]);
    return {
      type: "devis",
      numero: d.numero,
      fichier: fichiers.get(d.documentGenereId ?? "") ?? null,
    };
  }

  if (genre === "facture") {
    const { factures } = clausesServables(perimetre, role, []);
    const f = await db.factureFormation.findFirst({
      where: { AND: [factures, { id }] },
      select: SELECT_FACTURE,
    });
    if (f === null) return null;
    const fichiers = await lireFichiersDeFactures(db, perimetre, [f]);
    return { type: typeDeFacture(f), numero: f.numero, fichier: fichiers.get(f.id) ?? null };
  }

  const inscriptions = await lireInscriptions(db, perimetre, role, { id });
  const { documents } = clausesServables(perimetre, role, inscriptions);
  const d = await db.documentGenere.findFirst({
    where: { AND: [documents, { id }] },
    select: SELECT_FICHIER,
  });
  // La liste blanche de `clausesPiecesPour` borne déjà le type.
  return d && { type: d.type as TypePiece, numero: d.numero, fichier: d };
}

// ── La liste ─────────────────────────────────────────────────────────────────

/** Une pièce, et les objets qui la rattachent à une prestation. */
interface Ligne {
  readonly piece: Omit<PieceVue, "prestation">;
  readonly liens: readonly (string | null)[];
}

const FAMILLE: Readonly<Record<TypePiece, FamilleVisible>> = {
  devis: "devis",
  facture: "factures",
  avoir: "factures",
  convention: "conventions",
  convention_tripartite: "conventions",
  programme: "conventions",
  certificat_realisation: "attestations",
};

const EN_ATTENTE = ["en_attente", "partielle"];

/** `partielle` : le client a pu signer déjà ; il n'a alors plus rien à faire. */
const attendLeClient = (f: Fichier): boolean =>
  EN_ATTENTE.includes(f.statutSignature) && f.signatures.length === 0;

const signatureDe = (f: Fichier | null, liens: ReadonlySet<string>): PieceVue["signature"] => {
  if (f === null) return null;
  if (f.statutSignature === "signee") return { etat: "signee" };
  return attendLeClient(f) ? { etat: "a_signer", lienEnvoye: liens.has(f.id) } : null;
};

/** Les documents dont un lien de signature adressé au client est encore valide. */
async function lireLiensDeSignature(fichiers: readonly Fichier[]): Promise<ReadonlySet<string>> {
  const attendus = fichiers.filter(attendLeClient).map((f) => f.id);
  if (attendus.length === 0) return new Set();
  const lus = await prisma.documentSignatureToken.findMany({
    where: {
      documentGenereId: { in: attendus },
      partie: "client",
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: { documentGenereId: true },
  });
  return new Set(lus.map((t) => t.documentGenereId));
}

const PAGE = {
  orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
  take: MAX_AFFICHES + 1,
};

async function listerPieces(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
): Promise<{ readonly lignes: readonly Ligne[]; readonly tronque: boolean }> {
  const inscriptions = await lireInscriptions(prisma, perimetre, role, {});
  const clauses = clausesServables(perimetre, role, inscriptions);
  const [devis, factures, documents] = await Promise.all([
    prisma.devis.findMany({
      where: clauses.devis,
      select: {
        id: true,
        numero: true,
        statut: true,
        sentAt: true,
        createdAt: true,
        documentGenereId: true,
      },
      ...PAGE,
    }),
    prisma.factureFormation.findMany({
      where: clauses.factures,
      select: {
        ...SELECT_FACTURE,
        statut: true,
        emiseAt: true,
        createdAt: true,
        devisId: true,
        auditMissionId: true,
        coachingContractId: true,
      },
      ...PAGE,
    }),
    prisma.documentGenere.findMany({
      where: clauses.documents,
      select: { ...SELECT_FICHIER, sessionId: true },
      ...PAGE,
    }),
  ]);
  const [pdfDevis, pdfFactures] = await Promise.all([
    lireFichiersLies(
      prisma,
      devis.map((d) => d.documentGenereId),
      ["devis"],
    ),
    lireFichiersDeFactures(prisma, perimetre, factures),
  ]);
  const liens = await lireLiensDeSignature([...documents, ...pdfDevis.values()]);

  const lignes: Ligne[] = [
    ...devis.map((d): Ligne => {
      const fichier = pdfDevis.get(d.documentGenereId ?? "") ?? null;
      const signature = signatureDe(fichier, liens);
      return {
        piece: {
          genre: "devis",
          id: d.id,
          type: "devis",
          famille: FAMILLE.devis,
          numero: d.numero,
          date: d.sentAt ?? d.createdAt,
          servable: fichier !== null,
          statut: d.statut,
          // Refusé ou expiré, un devis ne se signe plus, même si sa pièce attend encore.
          signature: signature?.etat === "a_signer" && d.statut !== "envoye" ? null : signature,
        },
        liens: [d.id],
      };
    }),
    ...factures.map((f): Ligne => {
      const type = typeDeFacture(f);
      return {
        piece: {
          genre: "facture",
          id: f.id,
          type,
          famille: FAMILLE[type],
          numero: f.numero,
          date: f.emiseAt ?? f.createdAt,
          servable: pdfFactures.has(f.id),
          statut: f.statut,
          signature: null,
        },
        liens: [f.sessionId, f.auditMissionId, f.coachingContractId, f.devisId],
      };
    }),
    ...documents.map((d): Ligne => {
      const type = d.type as TypePiece;
      return {
        piece: {
          genre: "document",
          id: d.id,
          type,
          famille: FAMILLE[type],
          numero: d.numero,
          date: d.createdAt,
          servable: true,
          statut: null,
          signature: signatureDe(d, liens),
        },
        liens: [d.sessionId],
      };
    }),
  ];
  lignes.sort(
    (a, b) =>
      b.piece.date.getTime() - a.piece.date.getTime() || a.piece.id.localeCompare(b.piece.id),
  );
  const depasse = [devis, factures, documents, lignes].some((l) => l.length > MAX_AFFICHES);
  return { lignes: lignes.slice(0, MAX_AFFICHES), tronque: depasse };
}

/** Identifiant d'objet → prestation qui le montre. Les identifiants sont des UUID : aucun ne se répète. */
function prestationParObjet(prestations: readonly PrestationVue[]) {
  const index = new Map<string, { readonly cle: string; readonly libelle: string }>();
  for (const { cle, libelle, devis, sessions, missions, contratsCoaching } of prestations) {
    for (const { id } of [...devis, ...sessions, ...missions, ...contratsCoaching]) {
      index.set(id, { cle, libelle });
    }
  }
  return index;
}

const lirePourRole = cache(async (clientId: string, role: RoleEspaceClient) => {
  const perimetre = await lirePerimetre(clientId);
  if (perimetre === null) return null;
  const [{ lignes, tronque }, { prestations }] = await Promise.all([
    listerPieces(perimetre, role),
    chargerPrestations(perimetre, role),
  ]);
  const index = prestationParObjet(prestations);
  const pieces = lignes.map(({ piece, liens }): PieceVue => {
    const lien = liens.find((id) => id !== null && index.has(id));
    return { ...piece, prestation: index.get(lien ?? "") ?? null };
  });
  return { pieces, tronque };
});

export const lireMesPieces: LireMesPieces = (membre) => lirePourRole(membre.clientId, membre.role);

/** La clé vient de l'adresse : elle se cherche dans la liste montrée, jamais directement en base. */
export const lireMaPrestation: LireMaPrestation = async (membre, segment) => {
  const cle = cleDepuisAdresse(segment);
  if (cle === null) return null;
  const [lues, mesPieces] = await Promise.all([lireMesPrestations(membre), lireMesPieces(membre)]);
  const prestation = lues?.prestations.find((p) => p.cle === cle);
  if (prestation === undefined || mesPieces === null) return null;
  return {
    prestation,
    pieces: mesPieces.pieces.filter((p) => p.prestation?.cle === cle),
    tronque: mesPieces.tronque,
  };
};
