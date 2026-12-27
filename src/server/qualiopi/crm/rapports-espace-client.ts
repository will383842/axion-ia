/**
 * Espace client (ADR 0086, lot L5) : ce que l'entreprise ne verra PAS dans son espace alors que cela la
 * concerne sans doute. Deux rapports en LECTURE SEULE, montrés aux administrateurs seulement. Rien n'est
 * jamais rattaché ici : une ressemblance n'est pas une preuve, et un mauvais rattachement montrerait un
 * salarié ou une facture à une autre société.
 *
 * ## 1. Inscriptions inter sans entreprise
 *
 * Session inter-entreprises, inscription sans employeur : le périmètre l'exclut toujours. Elle est
 * signalée si l'une de ces raisons vaut :
 *   · la session, ou une facture de cette place, est au nom de l'entreprise ;
 *   · l'entreprise écrite sur la fiche du stagiaire porte le même nom (forme juridique et accents mis
 *     à part, égalité stricte) ;
 *   · l'adresse du stagiaire a la même fin que celle d'une personne de la fiche (jamais une
 *     messagerie grand public).
 * Écartés : stagiaire effacé, place financée par la personne elle-même (CPF, France Travail, facture
 * au stagiaire) : l'absence d'employeur y est voulue.
 *
 * ## 2. Pièces non rattachées
 *
 *   · devis, factures et conventions d'une fiche fusionnée que `construirePerimetre` refuse (SIREN
 *     différent ou absent, particulier) ;
 *   · factures adressées à une entreprise mais sans client, et conventions sans client, que la clause
 *     de l'espace ne montre pas, et que désignent la session, le devis, la mission, le contrat, le
 *     SIREN ou le nom du destinataire. Un lien vers une AUTRE entreprise l'emporte toujours.
 *
 * Bornés : `LUES_MAX` lignes récentes comparées par nom, `MONTREES_MAX` lignes montrées.
 */
import { domaineDe, natureDuDomaine } from "@/lib/email/nature-adresse";
import { prisma } from "@/lib/prisma";
import { sirenDuClient } from "@/lib/siret";
import { normaliserNom } from "@/server/qualiopi/crm/normaliser-nom";
import {
  construirePerimetre,
  facturesVisiblesPar,
  type FusionLue,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import { typesDocumentVisibles } from "@/server/qualiopi/espace-client/pieces-visibles";
import { financementTypeEffectif } from "@/server/qualiopi/financements/inter-entreprises";

import type { Prisma } from "../../../../prisma/generated/client";

const LUES_MAX = 500;
const MONTREES_MAX = 20;
/** Une chaîne de fusions plus longue n'existe pas ; la borne évite seulement une boucle. */
const FUSIONS_EN_CHAINE_MAX = 10;

export interface Rapport<L> {
  readonly lignes: readonly L[];
  readonly total: number;
  /** Vrai si la recherche s'est arrêtée à sa borne : il peut en manquer. */
  readonly borne: boolean;
}

export interface InscriptionSansEntreprise {
  readonly id: string;
  readonly personne: string;
  readonly sessionId: string;
  readonly sessionNumero: string;
  readonly dateDebut: Date;
  readonly raison: string;
}

export interface PieceNonRattachee {
  readonly id: string;
  readonly genre: "devis" | "facture" | "convention";
  readonly numero: string;
  readonly date: Date;
  readonly raison: string;
}

export interface RapportsEspaceClient {
  readonly inscriptions: Rapport<InscriptionSansEntreprise>;
  readonly pieces: Rapport<PieceNonRattachee>;
}

const VIDES: RapportsEspaceClient = {
  inscriptions: { lignes: [], total: 0, borne: false },
  pieces: { lignes: [], total: 0, borne: false },
};

const montrer = <L>(lignes: readonly L[], borne: boolean): Rapport<L> => ({
  lignes: lignes.slice(0, MONTREES_MAX),
  total: lignes.length,
  borne,
});

const parId = <T extends { readonly id: string }>(...listes: readonly (readonly T[])[]): T[] => [
  ...new Map(listes.flat().map((l) => [l.id, l])).values(),
];

// ── La fiche et ses fusions ──────────────────────────────────────────────────

interface FicheAbsorbee {
  readonly id: string;
  readonly nom: string;
  readonly particulier: boolean;
}

/** Les fusions vivantes de toute la chaîne, sous la forme que le module de périmètre attend. */
async function lireFusions(
  clientId: string,
): Promise<{ fusions: FusionLue[]; absorbees: FicheAbsorbee[] }> {
  const fusions: FusionLue[] = [];
  const absorbees: FicheAbsorbee[] = [];
  const vues = new Set([clientId]);
  let front = [clientId];
  for (let tour = 0; front.length > 0 && tour < FUSIONS_EN_CHAINE_MAX; tour++) {
    const lues = await prisma.clientFusion.findMany({
      where: { absorbantId: { in: front }, defaiteLe: null },
      select: {
        absorbantId: true,
        sirenAbsorbeAvant: true,
        absorbe: { select: { id: true, type: true, siren: true, raisonSociale: true } },
      },
    });
    front = [];
    for (const { absorbe, ...f } of lues) {
      if (vues.has(absorbe.id)) continue;
      vues.add(absorbe.id);
      front.push(absorbe.id);
      absorbees.push({
        id: absorbe.id,
        nom: absorbe.raisonSociale,
        particulier: absorbe.type !== "entreprise",
      });
      fusions.push({
        ...f,
        defaiteLe: null,
        // Aucun projet n'est lu par ces rapports.
        projetsDeplaces: [],
        absorbe: {
          id: absorbe.id,
          type: absorbe.type,
          siren: absorbe.siren,
          passageEnEntrepriseLe: null,
        },
      });
    }
  }
  return { fusions, absorbees };
}

/** Lecture seule. Vide pour un particulier, une fiche fusionnée dans une autre ou inconnue. */
export async function lireRapportsEspaceClient(clientId: string): Promise<RapportsEspaceClient> {
  const [client, absorbante, { fusions, absorbees }] = await Promise.all([
    prisma.client.findUnique({
      where: { id: clientId },
      select: {
        id: true,
        type: true,
        siren: true,
        siret: true,
        raisonSociale: true,
        contacts: {
          select: { adresses: { where: { effaceLe: null }, select: { email: true } } },
        },
      },
    }),
    prisma.clientFusion.findFirst({
      where: { absorbeId: clientId, defaiteLe: null },
      select: { id: true },
    }),
    lireFusions(clientId),
  ]);
  if (!client || absorbante) return VIDES;
  const perimetre = construirePerimetre(
    {
      id: client.id,
      type: client.type,
      siren: client.siren,
      // Une fiche ne change de type que si elle ne porte aucune pièce : la borne de date n'écarterait
      // rien de ce que ces rapports lisent. Ne pas reprendre ce `null` pour MONTRER des pièces.
      passageEnEntrepriseLe: null,
    },
    fusions,
    null,
  );
  if (perimetre === null) return VIDES;

  const siennes = perimetre.fiches.map((f) => f.clientId);
  const entreprise: Entreprise = {
    ids: siennes,
    nom: normaliserNom(client.raisonSociale),
    siren: sirenDuClient(client),
    domaines: new Set(
      client.contacts
        .flatMap((c) => c.adresses.map((a) => domaineDe(a.email)))
        .filter((x) => natureDuDomaine(x) === "pro"),
    ),
  };
  const refusees = absorbees.filter((a) => !siennes.includes(a.id));
  const [inscriptions, sansClient, deFusion] = await Promise.all([
    inscriptionsSansEntreprise(entreprise),
    piecesSansClient(entreprise, facturesVisiblesPar(perimetre)),
    piecesDesFichesRefusees(refusees),
  ]);
  const pieces = [...sansClient.pieces, ...deFusion.pieces].sort(
    (a, b) => b.date.getTime() - a.date.getTime(),
  );
  return { inscriptions, pieces: montrer(pieces, sansClient.borne || deFusion.borne) };
}

interface Entreprise {
  readonly ids: readonly string[];
  readonly nom: string;
  readonly siren: string | null;
  readonly domaines: ReadonlySet<string>;
}

const memeNom = (e: Entreprise, nom: string | null): boolean =>
  e.nom !== "" && normaliserNom(nom) === e.nom;

// ── 1. Les inscriptions ──────────────────────────────────────────────────────

async function inscriptionsSansEntreprise(
  e: Entreprise,
): Promise<Rapport<InscriptionSansEntreprise>> {
  const select = {
    id: true,
    financementType: true,
    trainee: { select: { nom: true, prenom: true, email: true, entreprise: true } },
    session: {
      select: {
        id: true,
        numero: true,
        dateDebut: true,
        clientId: true,
        financementType: true,
      },
    },
    facturesFormation: { select: { clientId: true, destinataire: true } },
  } satisfies Prisma.EnrollmentSelect;
  const sansEmployeur = {
    clientId: null,
    session: { interEntreprises: true },
    trainee: { deletedAt: null },
  } satisfies Prisma.EnrollmentWhereInput;
  const lire = (plus: Prisma.EnrollmentWhereInput) =>
    prisma.enrollment.findMany({
      where: { AND: [sansEmployeur, plus] },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: LUES_MAX,
      select,
    });
  const ids = [...e.ids];
  // Les liens sûrs sont cherchés à part : une place ancienne ne se perd pas derrière la borne.
  const [liees, recentes] = await Promise.all([
    lire({
      OR: [
        { session: { clientId: { in: ids } } },
        { facturesFormation: { some: { clientId: { in: ids } } } },
      ],
    }),
    lire({}),
  ]);

  const raisonDe = (i: (typeof recentes)[number]): string | null => {
    const financement = financementTypeEffectif(i.financementType, i.session.financementType);
    if (financement === "cpf" || financement === "france_travail") return null;
    if (i.facturesFormation.some((f) => f.destinataire === "stagiaire")) return null;
    const facturees = i.facturesFormation.flatMap((f) => (f.clientId ? [f.clientId] : []));
    if (facturees.some((id) => ids.includes(id))) return "place facturée à cette entreprise";
    if (facturees.length > 0) return null;
    if (memeNom(e, i.trainee.entreprise)) return "nom d'entreprise identique";
    if (e.domaines.has(domaineDe(i.trainee.email))) return "même fin d'adresse e-mail que la fiche";
    // En dernier : une session au nom d'une entreprise peut accueillir les salariés d'une autre.
    if (i.session.clientId !== null && ids.includes(i.session.clientId)) {
      return "session au nom de cette entreprise";
    }
    return null;
  };
  const lignes = parId(liees, recentes)
    .flatMap((i): InscriptionSansEntreprise[] => {
      const raison = raisonDe(i);
      if (raison === null) return [];
      return [
        {
          id: i.id,
          personne: `${i.trainee.prenom} ${i.trainee.nom}`.trim(),
          sessionId: i.session.id,
          sessionNumero: i.session.numero,
          dateDebut: i.session.dateDebut,
          raison,
        },
      ];
    })
    .sort((a, b) => b.dateDebut.getTime() - a.dateDebut.getTime());
  return montrer(lignes, liees.length === LUES_MAX || recentes.length === LUES_MAX);
}

// ── 2. Les pièces ────────────────────────────────────────────────────────────

interface Pieces {
  readonly pieces: PieceNonRattachee[];
  readonly borne: boolean;
}

const CONVENTIONS = typesDocumentVisibles("responsable", "conventions");
const FACTURE_D_ENTREPRISE = {
  destinataire: "entreprise",
  statut: { not: "brouillon" },
  // Un avoir suit sa facture d'origine : la signaler suffit.
  avoirDeId: null,
} satisfies Prisma.FactureFormationWhereInput;

/** Factures et conventions sans client, que l'espace ne montre pas. */
async function piecesSansClient(
  e: Entreprise,
  visibles: Prisma.FactureFormationWhereInput,
): Promise<Pieces> {
  const ids = [...e.ids];
  const lire = (plus: Prisma.FactureFormationWhereInput) =>
    prisma.factureFormation.findMany({
      where: { AND: [{ ...FACTURE_D_ENTREPRISE, clientId: null }, plus] },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: LUES_MAX,
      select: {
        id: true,
        numero: true,
        createdAt: true,
        emiseAt: true,
        destinataireNom: true,
        destinataireSiret: true,
        devis: { select: { clientId: true } },
        auditMission: { select: { clientId: true } },
        coachingContract: { select: { clientId: true } },
        enrollment: { select: { clientId: true } },
        session: {
          select: { clientId: true, interEntreprises: true, devis: { select: { clientId: true } } },
        },
      },
    });
  const deLaFiche = { clientId: { in: ids } };
  const [liees, recentes, conventions] = await Promise.all([
    lire({
      OR: [
        { devis: deLaFiche },
        { auditMission: deLaFiche },
        { coachingContract: deLaFiche },
        { enrollment: deLaFiche },
        { session: deLaFiche },
        { session: { clientId: null, devis: deLaFiche } },
      ],
    }),
    lire({}),
    prisma.documentGenere.findMany({
      where: {
        type: { in: CONVENTIONS },
        clientId: null,
        traineeId: null,
        annuleeAt: null,
        OR: [
          { session: { interEntreprises: true, ...deLaFiche } },
          { session: { clientId: null, devis: deLaFiche } },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: LUES_MAX,
      select: { id: true, numero: true, createdAt: true },
    }),
  ]);

  const candidates = parId(liees, recentes).flatMap((f): PieceNonRattachee[] => {
    const inter = f.session?.interEntreprises === true;
    const liens = [
      f.devis?.clientId,
      f.auditMission?.clientId,
      f.coachingContract?.clientId,
      f.enrollment?.clientId,
      inter ? null : f.session?.clientId,
      f.session?.devis?.clientId,
    ].filter((id): id is string => typeof id === "string");
    if (liens.some((id) => !ids.includes(id))) return [];
    const siren = f.destinataireSiret?.replace(/\D/g, "").slice(0, 9) ?? "";
    // Un autre SIREN écrit sur la facture : c'est une autre société, même si le nom se ressemble.
    if (siren.length === 9 && e.siren !== null && siren !== e.siren) return [];
    const raison =
      liens.length > 0
        ? "liée à un dossier de cette entreprise, sans client indiqué"
        : siren.length === 9 && siren === e.siren
          ? "même SIREN, sans client indiqué"
          : memeNom(e, f.destinataireNom)
            ? "même nom de destinataire, sans client indiqué"
            : inter && ids.includes(f.session?.clientId ?? "")
              ? "session au nom de cette entreprise, sans client indiqué"
              : null;
    return raison === null
      ? []
      : [{ id: f.id, genre: "facture", numero: f.numero, date: f.emiseAt ?? f.createdAt, raison }];
  });
  // La clause de l'espace décide seule de ce qui est déjà visible : elle n'est pas recopiée ici.
  const dejaVisibles =
    candidates.length === 0
      ? []
      : await prisma.factureFormation.findMany({
          where: { AND: [{ id: { in: candidates.map((c) => c.id) } }, visibles] },
          select: { id: true },
        });
  const vues = new Set(dejaVisibles.map((f) => f.id));
  return {
    pieces: [
      ...candidates.filter((c) => !vues.has(c.id)),
      ...conventions.map((c): PieceNonRattachee => ({
        id: c.id,
        genre: "convention",
        numero: c.numero,
        date: c.createdAt,
        raison: "session au nom de cette entreprise, sans client indiqué",
      })),
    ],
    borne: [liees, recentes, conventions].some((l) => l.length === LUES_MAX),
  };
}

/** Les pièces d'une fiche fusionnée que l'espace refuse : elles restent dans cette fiche. */
async function piecesDesFichesRefusees(refusees: readonly FicheAbsorbee[]): Promise<Pieces> {
  if (refusees.length === 0) return { pieces: [], borne: false };
  const clientId = { in: refusees.map((f) => f.id) };
  const commun = {
    orderBy: [{ createdAt: "desc" as const }, { id: "asc" as const }],
    take: LUES_MAX,
  };
  const [devis, factures, conventions] = await Promise.all([
    prisma.devis.findMany({
      where: { clientId, statut: { not: "brouillon" } },
      ...commun,
      select: { id: true, numero: true, createdAt: true, clientId: true },
    }),
    prisma.factureFormation.findMany({
      where: { ...FACTURE_D_ENTREPRISE, clientId },
      ...commun,
      select: { id: true, numero: true, createdAt: true, emiseAt: true, clientId: true },
    }),
    prisma.documentGenere.findMany({
      where: { type: { in: CONVENTIONS }, clientId, traineeId: null, annuleeAt: null },
      ...commun,
      select: { id: true, numero: true, createdAt: true, clientId: true },
    }),
  ]);
  const raisonDe = (id: string | null): string => {
    const fiche = refusees.find((f) => f.id === id);
    const cause = fiche?.particulier ? "c'était un particulier" : "SIREN différent ou absent";
    return `fiche fusionnée « ${fiche?.nom ?? "inconnue"} » : ${cause}`;
  };
  const versPiece =
    (genre: PieceNonRattachee["genre"]) =>
    (p: {
      id: string;
      numero: string;
      createdAt: Date;
      emiseAt?: Date | null;
      clientId: string | null;
    }): PieceNonRattachee => ({
      id: p.id,
      genre,
      numero: p.numero,
      date: p.emiseAt ?? p.createdAt,
      raison: raisonDe(p.clientId),
    });
  return {
    pieces: [
      ...devis.map(versPiece("devis")),
      ...factures.map(versPiece("facture")),
      ...conventions.map(versPiece("convention")),
    ],
    borne: [devis, factures, conventions].some((l) => l.length === LUES_MAX),
  };
}
