/**
 * Espace client (ADR 0086, lot L7) : les pièces, en liste et une par une.
 *
 * UNE clause pour les deux, `clausesServables` : ce que la liste montre et ce que le téléchargement sert ne
 * peuvent pas diverger. Une pièce demandée se cherche DANS le périmètre, en une requête, jamais « lire puis
 * comparer » : la pièce d'un autre et une pièce absente se confondent.
 */
import { cache } from "react";

import { FORMATS } from "@/features/dossier-client/documents/formats";
import { prisma } from "@/lib/prisma";
import type { RoleEspaceClient } from "@/server/qualiopi/espace-client/acces-membre";
import { HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import {
  certificatsRemisAutrement,
  conventionsRetenues,
  DEVIS_DE_COACHING,
  informationsDe,
  inscriptionsVisiblesPar,
  projetsADocuments,
  SELECT_INSCRIPTION,
  SELECT_PROJET_A_DOCUMENTS,
  sessionsAuxNomsOuverts,
  sessionsSansAutreEntreprise,
  type InformationsSessions,
  type InscriptionLue,
  type PerimetreClient,
  type ProjetADocuments,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import {
  clausesPiecesPour,
  peutVoir,
  typesDocumentVisibles,
} from "@/server/qualiopi/espace-client/pieces-visibles";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

import { Prisma, type DocumentType } from "../../../../prisma/generated/client";
import { lireInformations } from "./informations";
import { lirePerimetre } from "./perimetre";
import { documentsRemisAutrement } from "./presentation";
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
  | "devis"
  | "documentGenere"
  | "documentProjet"
  | "emailLog"
  | "enrollment"
  | "factureFormation"
  | "projet"
  | "projetDevis"
  | "trainingSession"
>;

// ── La clause commune ────────────────────────────────────────────────────────

/**
 * Absente, ou écrite « faux ». `NOT (… = true)` écarterait toute pièce sans cette clé : en SQL, une clé
 * absente vaut NULL, et NOT NULL n'est pas vrai.
 */
const pasMarque = (...path: string[]): Prisma.DocumentGenereWhereInput => ({
  OR: [{ metadata: { path, equals: Prisma.DbNull } }, { metadata: { path, equals: false } }],
});

/**
 * Ni annulé, ni remplacé, ni spécimen (les deux endroits où une pièce se dit spécimen), ni né d'une séance
 * du banc d'essai. Un document sans session n'en vient pas.
 */
const DOCUMENT_SERVABLE: Prisma.DocumentGenereWhereInput = {
  annuleeAt: null,
  remplaceeParNumero: null,
  AND: [
    pasMarque("specimen"),
    pasMarque("renderData", "data", "estSpecimen"),
    { OR: [{ sessionId: null }, { session: HORS_ESSAI }] },
  ],
};

function clausesServables(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  inscriptions: readonly InscriptionLue[],
  projets: readonly ProjetADocuments[],
  informations: InformationsSessions,
) {
  const c = clausesPiecesPour(perimetre, role, inscriptions, projets, informations);
  return {
    devis: c.devis,
    factures: c.factures,
    documents: {
      AND: [DOCUMENT_SERVABLE, { OR: [c.conventions, c.certificats] }],
    } satisfies Prisma.DocumentGenereWhereInput,
    documentsProjet: c.documentsProjet,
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

type TypeDeDocument = Exclude<TypePiece, "devis" | "facture" | "avoir" | "document_projet">;

const typeDeFacture = (f: { readonly avoirDeId: string | null }) =>
  f.avoirDeId === null ? ("facture" as const) : ("avoir" as const);

const SELECT_FACTURE = {
  id: true,
  numero: true,
  avoirDeId: true,
  documentId: true,
  sessionId: true,
  enrollmentId: true,
  enrollment: { select: { traineeId: true, trainee: { select: { deletedAt: true } } } },
  avoirDe: {
    select: {
      sessionId: true,
      enrollmentId: true,
      enrollment: { select: { traineeId: true, trainee: { select: { deletedAt: true } } } },
    },
  },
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
 * Le fichier d'une facture de session, ou d'une place, nomme des stagiaires. Toutes les factures d'où peut
 * venir un nom, l'avoir et sa facture d'origine ; `null` : aucune, il ne nomme personne.
 */
function sourcesDesNoms(f: FactureLue) {
  const liees = [f, ...(f.avoirDe ? [f.avoirDe] : [])].filter(
    (x) => x.sessionId !== null || x.enrollmentId !== null,
  );
  return liees.length === 0 ? null : liees;
}

/**
 * Chaque stagiaire que le fichier nomme a-t-il reçu l'information, et aucun n'est-il effacé ? Une place n'en
 * nomme qu'un ; au niveau de la session, tous. Une place sans session connue : rien ne le prouve.
 */
function nomsDeFactureOuverts(
  f: FactureLue,
  ouvertes: ReadonlySet<string>,
  informations: InformationsSessions,
): boolean {
  return (sourcesDesNoms(f) ?? []).every((x) => {
    if (x.sessionId === null || !ouvertes.has(x.sessionId)) return false;
    const information = informations.get(x.sessionId);
    if (x.enrollmentId === null) return information?.tousInformes === true;
    const place = x.enrollment;
    return (
      place !== null &&
      place.trainee.deletedAt === null &&
      information?.informes.has(place.traineeId) === true
    );
  });
}

/** Pour les conventions et les certificats : les sessions de l'entreprise, et celles de ces inscriptions. */
function lireInformationsDesDocuments(
  db: Lecteur,
  perimetre: PerimetreClient,
  inscriptions: readonly InscriptionLue[],
): Promise<InformationsSessions> {
  const ids = [...new Set(inscriptions.map((i) => i.sessionId))];
  return lireInformations(db, {
    OR: [sessionsSansAutreEntreprise(perimetre), { id: { in: ids }, ...sessionsAuxNomsOuverts() }],
  });
}

/**
 * Le fichier de chaque facture DÉJÀ autorisée, s'il est du type annoncé, ne nomme le salarié d'aucune autre
 * entreprise, ni un stagiaire effacé ou qui n'a pas reçu l'information ; au niveau d'une session, ni un
 * stagiaire qui paie lui-même. Sinon elle n'y est pas : la ligne et ses montants restent, sans bouton.
 */
async function lireFichiersDeFactures(
  db: Lecteur,
  perimetre: PerimetreClient,
  factures: readonly FactureLue[],
): Promise<ReadonlyMap<string, Fichier>> {
  const ids = [
    ...new Set(
      factures.flatMap((f) =>
        (sourcesDesNoms(f) ?? []).flatMap((x) => (x.sessionId === null ? [] : [x.sessionId])),
      ),
    ),
  ];
  const sessionsDe = (regle: Prisma.TrainingSessionWhereInput) =>
    ids.length === 0
      ? []
      : db.trainingSession.findMany({
          where: { AND: [regle, { id: { in: ids } }] },
          select: { id: true },
        });
  const [fichiers, sansAutre, ouvertes, informations] = await Promise.all([
    lireFichiersLies(
      db,
      factures.map((f) => f.documentId),
      ["facture", "avoir"],
    ),
    sessionsDe(sessionsSansAutreEntreprise(perimetre)),
    sessionsDe(sessionsAuxNomsOuverts()),
    ids.length === 0
      ? Promise.resolve(informationsDe([], []))
      : lireInformations(db, { id: { in: ids } }),
  ]);
  const propres = new Set(sansAutre.map((s) => s.id));
  const auxNomsOuverts = new Set(ouvertes.map((s) => s.id));
  return new Map(
    factures.flatMap((f): [string, Fichier][] => {
      const d = fichiers.get(f.documentId ?? "");
      if (d?.type !== typeDeFacture(f)) return [];
      if (!nomsDeFactureOuverts(f, auxNomsOuverts, informations)) return [];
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

/**
 * Les projets dont les documents peuvent sortir. Aucune borne de nombre, et aucune relation Prisma entre un
 * document, son projet et ses devis : d'où ces lectures à part. La règle est dans le module pur.
 */
async function lireProjetsADocuments(
  db: Lecteur,
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
): Promise<readonly ProjetADocuments[]> {
  if (!peutVoir(role, "documents_projet")) return [];
  const projets = await db.projet.findMany({
    where: projetsADocuments(perimetre),
    select: SELECT_PROJET_A_DOCUMENTS,
  });
  if (projets.length === 0) return [];
  const liens = await db.projetDevis.findMany({
    where: { projetId: { in: projets.map((p) => p.id) } },
    select: { devisId: true, projetId: true },
  });
  const devis = await db.devis.findMany({
    where: { AND: [{ id: { in: liens.map((l) => l.devisId) } }, DEVIS_DE_COACHING] },
    select: { id: true },
  });
  const deCoaching = new Set(devis.map((d) => d.id));
  const exclus = new Set(liens.filter((l) => deCoaching.has(l.devisId)).map((l) => l.projetId));
  return projets.map((p) => ({ ...p, devisDeCoaching: exclus.has(p.id) }));
}

// ── Une pièce ────────────────────────────────────────────────────────────────

export type PieceTrouvee =
  | {
      readonly type: Exclude<TypePiece, "document_projet">;
      readonly numero: string;
      /** `null` : la pièce existe, son fichier n'est pas servable. */
      readonly fichier: Fichier | null;
    }
  /** De quoi vérifier ses octets et le nommer. Jamais son nom de fichier ni son titre interne. */
  | {
      readonly type: "document_projet";
      readonly envoyeLe: Date;
      readonly extension: string;
      readonly taille: number;
      readonly sha256: string;
    };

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
    const { devis } = clausesServables(perimetre, role, [], [], informationsDe([], []));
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
    const { factures } = clausesServables(perimetre, role, [], [], informationsDe([], []));
    const f = await db.factureFormation.findFirst({
      where: { AND: [factures, { id }] },
      select: SELECT_FACTURE,
    });
    if (f === null) return null;
    const fichiers = await lireFichiersDeFactures(db, perimetre, [f]);
    return { type: typeDeFacture(f), numero: f.numero, fichier: fichiers.get(f.id) ?? null };
  }

  if (genre === "document_projet") {
    const projets = await lireProjetsADocuments(db, perimetre, role);
    const { documentsProjet } = clausesServables(
      perimetre,
      role,
      [],
      projets,
      informationsDe([], []),
    );
    const d = await db.documentProjet.findFirst({
      where: { AND: [documentsProjet, { id }] },
      select: {
        envoyeLe: true,
        fichierFormat: true,
        fichierTailleOctets: true,
        fichierSha256: true,
      },
    });
    // La clause exige déjà un fichier et une date ; la base, une taille et une empreinte avec tout fichier.
    if (!d?.envoyeLe || !d.fichierFormat || !d.fichierTailleOctets || !d.fichierSha256) return null;
    return {
      type: "document_projet",
      envoyeLe: d.envoyeLe,
      extension: d.fichierFormat,
      taille: d.fichierTailleOctets,
      sha256: d.fichierSha256,
    };
  }

  const inscriptions = await lireInscriptions(db, perimetre, role, { id });
  const informations = await lireInformationsDesDocuments(db, perimetre, inscriptions);
  const { documents } = clausesServables(perimetre, role, inscriptions, [], informations);
  const d = await db.documentGenere.findFirst({
    where: { AND: [documents, { id }] },
    select: SELECT_FICHIER,
  });
  // La liste blanche de `clausesPiecesPour` borne déjà le type.
  return d && { type: d.type as TypeDeDocument, numero: d.numero, fichier: d };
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
  document_projet: "livrables",
};

/** Devis, factures et documents générés sont toujours des PDF. */
const PDF = FORMATS.pdf.libelle;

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

/** Une pièce retenue hors de l'espace : la facture, ou la session d'un certificat ou d'une convention. */
interface Retenues {
  readonly factures: readonly string[];
  readonly sessions: readonly string[];
}

/** Les sessions dont un certificat ou une convention de CETTE entreprise reste hors de l'espace. */
async function lireSessionsRetenues(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  inscriptions: readonly InscriptionLue[],
  informations: InformationsSessions,
): Promise<readonly string[]> {
  const retenues = [
    certificatsRemisAutrement(perimetre, typesDocumentVisibles(role, "certificats"), inscriptions),
    conventionsRetenues(perimetre, typesDocumentVisibles(role, "conventions"), informations),
  ];
  const documents = { AND: [DOCUMENT_SERVABLE, { OR: retenues }] };
  const lus = await prisma.documentGenere.findMany({
    where: documents,
    select: { sessionId: true },
  });
  return [...new Set(lus.flatMap((d) => (d.sessionId === null ? [] : [d.sessionId])))];
}

async function listerPieces(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
): Promise<{
  readonly lignes: readonly Ligne[];
  readonly tronque: boolean;
  readonly retenues: Retenues;
}> {
  const [inscriptions, projets] = await Promise.all([
    lireInscriptions(prisma, perimetre, role, {}),
    lireProjetsADocuments(prisma, perimetre, role),
  ]);
  const informations = await lireInformationsDesDocuments(prisma, perimetre, inscriptions);
  const clauses = clausesServables(perimetre, role, inscriptions, projets, informations);
  const [devis, factures, documents, documentsProjet] = await Promise.all([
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
    prisma.documentProjet.findMany({
      where: clauses.documentsProjet,
      select: { id: true, projetId: true, envoyeLe: true, createdAt: true, fichierFormat: true },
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
  const [liens, sessionsRetenues] = await Promise.all([
    lireLiensDeSignature([...documents, ...pdfDevis.values()]),
    lireSessionsRetenues(perimetre, role, inscriptions, informations),
  ]);
  // Celles qui nomment un stagiaire et restent sans bouton.
  const facturesRetenues = factures.flatMap((f) =>
    sourcesDesNoms(f) !== null && !pdfFactures.has(f.id) ? [f.id] : [],
  );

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
          format: PDF,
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
          format: PDF,
          servable: pdfFactures.has(f.id),
          statut: f.statut,
          signature: null,
        },
        liens: [f.sessionId, f.auditMissionId, f.coachingContractId, f.devisId],
      };
    }),
    ...documents.map((d): Ligne => {
      const type = d.type as TypeDeDocument;
      return {
        piece: {
          genre: "document",
          id: d.id,
          type,
          famille: FAMILLE[type],
          numero: d.numero,
          date: d.createdAt,
          format: PDF,
          servable: true,
          statut: null,
          signature: signatureDe(d, liens),
        },
        liens: [d.sessionId],
      };
    }),
    ...documentsProjet.map((d): Ligne => ({
      piece: {
        genre: "document_projet",
        id: d.id,
        type: "document_projet",
        famille: FAMILLE.document_projet,
        numero: "",
        date: d.envoyeLe ?? d.createdAt,
        format: d.fichierFormat === null ? "" : FORMATS[d.fichierFormat].libelle,
        servable: d.fichierFormat !== null,
        statut: null,
        signature: null,
      },
      liens: [d.projetId],
    })),
  ];
  lignes.sort(
    (a, b) =>
      b.piece.date.getTime() - a.piece.date.getTime() || a.piece.id.localeCompare(b.piece.id),
  );
  const depasse = [devis, factures, documents, documentsProjet, lignes].some(
    (l) => l.length > MAX_AFFICHES,
  );
  return {
    lignes: lignes.slice(0, MAX_AFFICHES),
    tronque: depasse,
    retenues: { factures: facturesRetenues, sessions: sessionsRetenues },
  };
}

/** Identifiant d'objet → prestation qui le montre. Les identifiants sont des UUID : aucun ne se répète. */
function prestationParObjet(prestations: readonly PrestationVue[]) {
  const index = new Map<string, { readonly cle: string; readonly libelle: string }>();
  for (const p of prestations) {
    const { cle, libelle, projet, devis, sessions, missions, contratsCoaching } = p;
    const objets = [...devis, ...sessions, ...missions, ...contratsCoaching];
    for (const { id } of projet ? [projet, ...objets] : objets) {
      index.set(id, { cle, libelle });
    }
  }
  return index;
}

const lirePourRole = cache(async (clientId: string, role: RoleEspaceClient) => {
  const perimetre = await lirePerimetre(clientId);
  if (perimetre === null) return null;
  const [{ lignes, tronque, retenues }, { prestations }] = await Promise.all([
    listerPieces(perimetre, role),
    chargerPrestations(perimetre, role),
  ]);
  const index = prestationParObjet(prestations);
  const pieces = lignes.map(({ piece, liens }): PieceVue => {
    const lien = liens.find((id) => id !== null && index.has(id));
    return { ...piece, prestation: index.get(lien ?? "") ?? null };
  });
  /** La prestation de chaque pièce retenue hors de l'espace ; `null` : aucune prestation montrée. */
  const retenuesPar: (string | null)[] = [
    ...pieces.flatMap((p) => (retenues.factures.includes(p.id) ? [p.prestation?.cle ?? null] : [])),
    ...retenues.sessions.map((id) => index.get(id)?.cle ?? null),
  ];
  return {
    pieces,
    tronque,
    remisAutrement: documentsRemisAutrement(role, prestations, retenuesPar),
    retenuesPar,
  };
});

export const lireMesPieces: LireMesPieces = async (membre) => {
  const lues = await lirePourRole(membre.clientId, membre.role);
  return (
    lues && { pieces: lues.pieces, tronque: lues.tronque, remisAutrement: lues.remisAutrement }
  );
};

/** La clé vient de l'adresse : elle se cherche dans la liste montrée, jamais directement en base. */
export const lireMaPrestation: LireMaPrestation = async (membre, segment) => {
  const cle = cleDepuisAdresse(segment);
  if (cle === null) return null;
  const [lues, mesPieces] = await Promise.all([
    lireMesPrestations(membre),
    lirePourRole(membre.clientId, membre.role),
  ]);
  const prestation = lues?.prestations.find((p) => p.cle === cle);
  if (prestation === undefined || mesPieces === null) return null;
  return {
    prestation,
    pieces: mesPieces.pieces.filter((p) => p.prestation?.cle === cle),
    tronque: mesPieces.tronque,
    remisAutrement: documentsRemisAutrement(
      membre.role,
      [prestation],
      mesPieces.retenuesPar.filter((c) => c === cle),
    ),
  };
};
