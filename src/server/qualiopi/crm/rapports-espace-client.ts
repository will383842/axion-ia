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
 *     SIREN ou le nom du destinataire, y compris par une fiche fusionnée refusée. Un lien vers une AUTRE
 *     entreprise l'emporte toujours ; en inter, le client de la session et celui de son devis n'en sont
 *     pas un.
 *
 * Les financements et les destinataires écartés le sont dans la requête. Tout est lu, par pages, des plus
 * récentes aux plus anciennes, jusqu'à `BORNES.plafond` lignes par recherche : au-delà, l'écran le dit.
 * `MONTREES_MAX` lignes montrées.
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

import type { Prisma } from "../../../../prisma/generated/client";

interface Bornes {
  readonly page: number;
  readonly plafond: number;
}
const BORNES: Bornes = { page: 500, plafond: 10_000 };
const MONTREES_MAX = 20;
/** Une chaîne de fusions plus longue n'existe pas ; la borne évite seulement une boucle. */
const FUSIONS_EN_CHAINE_MAX = 10;

export interface Rapport<L> {
  readonly lignes: readonly L[];
  readonly total: number;
  /** Vrai si la recherche s'est arrêtée à `plafond` lignes lues : il peut en manquer. */
  readonly borne: boolean;
  readonly plafond: number;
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

const montrer = <L>(lignes: readonly L[], borne: boolean, bornes: Bornes): Rapport<L> => ({
  lignes: lignes.slice(0, MONTREES_MAX),
  total: lignes.length,
  borne,
  plafond: bornes.plafond,
});

interface Trouvees<L> {
  readonly retenues: readonly L[];
  readonly borne: boolean;
}

interface Page {
  readonly orderBy: [{ createdAt: "desc" }, { id: "asc" }];
  readonly take: number;
  readonly cursor?: { readonly id: string };
  readonly skip?: number;
}

/** Lit tout, page après page, et ne garde que les lignes retenues. S'arrête au plafond, et le dit. */
async function parPages<T extends { readonly id: string }, L>(
  { page, plafond }: Bornes,
  lire: (p: Page) => Promise<readonly T[]>,
  retenir: (ligne: T) => readonly L[],
): Promise<Trouvees<L>> {
  const retenues: L[] = [];
  let derniere: string | undefined;
  for (let lues = 0; lues < plafond;) {
    const take = Math.min(page, plafond - lues);
    const lignes = await lire({
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take,
      ...(derniere === undefined ? {} : { cursor: { id: derniere }, skip: 1 }),
    });
    for (const l of lignes) retenues.push(...retenir(l));
    lues += lignes.length;
    derniere = lignes.at(-1)?.id;
    if (lignes.length < take) return { retenues, borne: false };
  }
  // Pile au plafond : reste-t-il au moins une ligne ?
  const suite = await lire({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 1,
    ...(derniere === undefined ? {} : { cursor: { id: derniere }, skip: 1 }),
  });
  return { retenues, borne: suite.length > 0 };
}

const parId = <T extends { readonly id: string }>(...listes: readonly (readonly T[])[]): T[] => [
  ...new Map(listes.flat().map((l) => [l.id, l])).values(),
];

// ── La fiche et ses fusions ──────────────────────────────────────────────────

interface FicheAbsorbee {
  readonly id: string;
  readonly nom: string;
  readonly particulier: boolean;
  readonly siren: string | null;
  readonly sirenAvant: string | null;
}

interface FicheRefusee {
  readonly id: string;
  readonly nom: string;
  readonly cause: string;
  /** Ses SIREN, avant et après la fusion : une facture qui en porte un la désigne bien. */
  readonly sirens: readonly (string | null)[];
}

/** Dans l'ordre où `construirePerimetre` refuse. À SIREN égal, c'est la fiche intermédiaire qui bloque. */
function causeDuRefus(f: FicheAbsorbee, siren: string | null): string {
  if (f.particulier) return "c'était un particulier";
  if (!siren) return "la fiche ouverte n'a pas de SIREN";
  if (f.sirenAvant === null) return "elle n'avait pas de SIREN avant la fusion";
  if (f.sirenAvant !== siren || f.siren !== siren) return "SIREN différent";
  return "même SIREN, mais venue par une autre fiche fusionnée que l'espace refuse";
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
        siren: absorbe.siren,
        sirenAvant: f.sirenAbsorbeAvant,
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
export async function lireRapportsEspaceClient(
  clientId: string,
  bornes: Bornes = BORNES,
): Promise<RapportsEspaceClient> {
  const vides = { inscriptions: montrer([], false, bornes), pieces: montrer([], false, bornes) };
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
  if (!client || absorbante) return vides;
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
    // Sans effet ici : seules les factures sont lues, et ces rapports n'en montrent rien au client.
    [],
  );
  if (perimetre === null) return vides;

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
  const refusees = absorbees
    .filter((a) => !siennes.includes(a.id))
    .map((a) => ({
      id: a.id,
      nom: a.nom,
      cause: causeDuRefus(a, client.siren),
      sirens: [a.siren, a.sirenAvant],
    }));
  const [inscriptions, sansClient, deFusion] = await Promise.all([
    inscriptionsSansEntreprise(entreprise, bornes),
    piecesSansClient(entreprise, refusees, facturesVisiblesPar(perimetre), bornes),
    piecesDesFichesRefusees(refusees, bornes),
  ]);
  const pieces = [...sansClient.retenues, ...deFusion.retenues].sort(
    (a, b) => b.date.getTime() - a.date.getTime(),
  );
  return { inscriptions, pieces: montrer(pieces, sansClient.borne || deFusion.borne, bornes) };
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

/** Le financement effectif (inscription, sinon session) n'est pas celui de la personne elle-même. */
const PAS_FINANCEE_PAR_LA_PERSONNE = {
  OR: [
    { financementType: { notIn: ["cpf", "france_travail"] } },
    { financementType: null, session: { financementType: null } },
    {
      financementType: null,
      session: { financementType: { notIn: ["cpf", "france_travail"] } },
    },
  ],
} satisfies Prisma.EnrollmentWhereInput;

const SELECT_PLACE = {
  id: true,
  trainee: { select: { nom: true, prenom: true, email: true, entreprise: true } },
  session: { select: { id: true, numero: true, dateDebut: true, clientId: true } },
  facturesFormation: { select: { clientId: true } },
} satisfies Prisma.EnrollmentSelect;
type Place = Prisma.EnrollmentGetPayload<{ select: typeof SELECT_PLACE }>;

/** La session est au nom de l'entreprise, mais le stagiaire en indique peut-être une autre : le dire. */
function raisonParSession(e: Entreprise, i: Place): string {
  const ecrite = i.trainee.entreprise?.trim() ?? "";
  if (normaliserNom(ecrite) === "") return "session au nom de cette entreprise";
  return `session au nom de cette entreprise, mais le stagiaire indique « ${ecrite} »`;
}

function raisonDeLaPlace(e: Entreprise, i: Place): string | null {
  const facturees = i.facturesFormation.flatMap((f) => (f.clientId ? [f.clientId] : []));
  if (facturees.some((id) => e.ids.includes(id))) return "place facturée à cette entreprise";
  if (facturees.length > 0) return null;
  if (memeNom(e, i.trainee.entreprise)) return "nom d'entreprise identique";
  if (e.domaines.has(domaineDe(i.trainee.email))) return "même fin d'adresse e-mail que la fiche";
  // En dernier : une session au nom d'une entreprise peut accueillir les salariés d'une autre.
  return i.session.clientId !== null && e.ids.includes(i.session.clientId)
    ? raisonParSession(e, i)
    : null;
}

async function inscriptionsSansEntreprise(
  e: Entreprise,
  bornes: Bornes,
): Promise<Rapport<InscriptionSansEntreprise>> {
  const sansEmployeur = {
    clientId: null,
    session: { interEntreprises: true },
    trainee: { deletedAt: null },
    facturesFormation: { none: { destinataire: "stagiaire" } },
  } satisfies Prisma.EnrollmentWhereInput;
  const chercher = (plus: Prisma.EnrollmentWhereInput) =>
    parPages(
      bornes,
      (page) =>
        prisma.enrollment.findMany({
          where: { AND: [sansEmployeur, PAS_FINANCEE_PAR_LA_PERSONNE, plus] },
          ...page,
          select: SELECT_PLACE,
        }),
      (i): InscriptionSansEntreprise[] => {
        const raison = raisonDeLaPlace(e, i);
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
      },
    );
  const ids = [...e.ids];
  // Les liens sûrs sont cherchés à part : une place ancienne ne se perd pas derrière le plafond.
  const [liees, toutes] = await Promise.all([
    chercher({
      OR: [
        { session: { clientId: { in: ids } } },
        { facturesFormation: { some: { clientId: { in: ids } } } },
      ],
    }),
    chercher({}),
  ]);
  const lignes = parId(liees.retenues, toutes.retenues).sort(
    (a, b) => b.dateDebut.getTime() - a.dateDebut.getTime(),
  );
  return montrer(lignes, liees.borne || toutes.borne, bornes);
}

// ── 2. Les pièces ────────────────────────────────────────────────────────────

const CONVENTIONS = typesDocumentVisibles("responsable", "conventions");
const FACTURE_D_ENTREPRISE = {
  destinataire: "entreprise",
  statut: { not: "brouillon" },
  // Un avoir suit sa facture d'origine : la signaler suffit.
  avoirDeId: null,
} satisfies Prisma.FactureFormationWhereInput;

const SELECT_FACTURE = {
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
} satisfies Prisma.FactureFormationSelect;
type Facture = Prisma.FactureFormationGetPayload<{ select: typeof SELECT_FACTURE }>;

const estId = (id: string | null | undefined): id is string => typeof id === "string";

/** Le SIREN écrit sur la facture, ou `null` s'il est absent ou illisible. */
function sirenEcrit(f: Facture): string | null {
  const siren = f.destinataireSiret?.replace(/\D/g, "").slice(0, 9) ?? "";
  return siren.length === 9 ? siren : null;
}

/**
 * Pourquoi cette facture sans client concerne l'entreprise, ou `null`. Un lien vers une entreprise tierce
 * l'emporte sur tout le reste. En inter, ni le client de la session ni celui de son devis ne disent qui
 * paie CETTE facture : ils ne servent qu'en dernier, sans jamais l'écarter.
 */
function raisonDeLaFacture(
  e: Entreprise,
  refusees: readonly FicheRefusee[],
  f: Facture,
): string | null {
  const inter = f.session?.interEntreprises === true;
  const deLaSession = [f.session?.clientId, f.session?.devis?.clientId].filter(estId);
  const liens = [
    f.devis?.clientId,
    f.auditMission?.clientId,
    f.coachingContract?.clientId,
    f.enrollment?.clientId,
    ...(inter ? [] : deLaSession),
  ].filter(estId);
  const refusee = (ids: readonly string[]) => refusees.find((r) => ids.includes(r.id));
  if (liens.some((id) => !e.ids.includes(id) && !refusee([id]))) return null;
  const siren = sirenEcrit(f);
  const fusionnee = refusee(liens);
  if (fusionnee) {
    const connus = [e.siren, ...fusionnee.sirens];
    return siren === null || connus.every((s) => s === null) || connus.includes(siren)
      ? `${raisonDeFusion(fusionnee)}, sans client indiqué`
      : null;
  }
  // Un autre SIREN écrit sur la facture : c'est une autre société, même si le nom se ressemble.
  if (siren !== null && e.siren !== null && siren !== e.siren) {
    const hote = inter
      ? refusee([f.session?.clientId ?? f.session?.devis?.clientId ?? ""])
      : undefined;
    return hote?.sirens.includes(siren) ? `${raisonDeFusion(hote)}, sans client indiqué` : null;
  }
  if (liens.length > 0) return "liée à un dossier de cette entreprise, sans client indiqué";
  if (siren !== null && siren === e.siren) return "même SIREN, sans client indiqué";
  if (memeNom(e, f.destinataireNom)) return "même nom de destinataire, sans client indiqué";
  return inter && f.session ? raisonDeLaSession(e, refusees, f.session) : null;
}

/** Une pièce de session sans client : par quoi la session tient-elle à l'entreprise ? */
function raisonDeLaSession(
  e: Entreprise,
  refusees: readonly FicheRefusee[],
  s: { readonly clientId: string | null; readonly devis: { readonly clientId: string } | null },
): string | null {
  // Le client de la session prime ; son devis ne parle que s'il n'y en a pas.
  const id = s.clientId ?? s.devis?.clientId ?? null;
  if (id === null) return null;
  const fusionnee = refusees.find((r) => r.id === id);
  if (fusionnee) return `${raisonDeFusion(fusionnee)}, sans client indiqué`;
  if (!e.ids.includes(id)) return null;
  return s.clientId === null
    ? "liée au devis de cette entreprise, sans client indiqué"
    : "session au nom de cette entreprise, sans client indiqué";
}

/** Factures et conventions sans client, que l'espace ne montre pas. */
async function piecesSansClient(
  e: Entreprise,
  refusees: readonly FicheRefusee[],
  visibles: Prisma.FactureFormationWhereInput,
  bornes: Bornes,
): Promise<Trouvees<PieceNonRattachee>> {
  const chercher = (plus: Prisma.FactureFormationWhereInput) =>
    parPages(
      bornes,
      (page) =>
        prisma.factureFormation.findMany({
          where: { AND: [{ ...FACTURE_D_ENTREPRISE, clientId: null }, plus] },
          ...page,
          select: SELECT_FACTURE,
        }),
      (f): PieceNonRattachee[] => {
        const raison = raisonDeLaFacture(e, refusees, f);
        if (raison === null) return [];
        const date = f.emiseAt ?? f.createdAt;
        return [{ id: f.id, genre: "facture", numero: f.numero, date, raison }];
      },
    );
  const deLaFiche = { clientId: { in: [...e.ids, ...refusees.map((r) => r.id)] } };
  const refusee = { clientId: { in: refusees.map((r) => r.id) } };
  const [liees, toutes, conventions] = await Promise.all([
    chercher({
      OR: [
        { devis: deLaFiche },
        { auditMission: deLaFiche },
        { coachingContract: deLaFiche },
        { enrollment: deLaFiche },
        { session: deLaFiche },
        { session: { clientId: null, devis: deLaFiche } },
      ],
    }),
    chercher({}),
    parPages(
      bornes,
      (page) =>
        prisma.documentGenere.findMany({
          where: {
            type: { in: CONVENTIONS },
            clientId: null,
            traineeId: null,
            annuleeAt: null,
            OR: [
              // En intra, l'espace montre déjà la convention d'une session de l'entreprise.
              { session: { interEntreprises: true, ...deLaFiche } },
              { session: refusee },
              { session: { clientId: null, devis: deLaFiche } },
            ],
          },
          ...page,
          select: {
            id: true,
            numero: true,
            createdAt: true,
            session: { select: { clientId: true, devis: { select: { clientId: true } } } },
          },
        }),
      (c): PieceNonRattachee[] => {
        const raison = c.session === null ? null : raisonDeLaSession(e, refusees, c.session);
        return raison === null
          ? []
          : [{ id: c.id, genre: "convention", numero: c.numero, date: c.createdAt, raison }];
      },
    ),
  ]);

  const candidates = parId(liees.retenues, toutes.retenues);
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
    retenues: [...candidates.filter((c) => !vues.has(c.id)), ...conventions.retenues],
    borne: liees.borne || toutes.borne || conventions.borne,
  };
}

/** Pourquoi l'espace refuse les pièces de cette fiche, avec la VRAIE cause. */
function raisonDeFusion(f: FicheRefusee): string {
  return `fiche fusionnée « ${f.nom} » : ${f.cause}`;
}

/** Les pièces d'une fiche fusionnée que l'espace refuse : elles restent dans cette fiche. */
async function piecesDesFichesRefusees(
  refusees: readonly FicheRefusee[],
  bornes: Bornes,
): Promise<Trouvees<PieceNonRattachee>> {
  if (refusees.length === 0) return { retenues: [], borne: false };
  const clientId = { in: refusees.map((f) => f.id) };
  const versPiece =
    (genre: PieceNonRattachee["genre"]) =>
    (p: {
      id: string;
      numero: string;
      createdAt: Date;
      emiseAt?: Date | null;
      clientId: string | null;
    }): PieceNonRattachee[] => {
      const fiche = refusees.find((f) => f.id === p.clientId);
      if (!fiche) return [];
      const date = p.emiseAt ?? p.createdAt;
      return [{ id: p.id, genre, numero: p.numero, date, raison: raisonDeFusion(fiche) }];
    };
  const commun = { id: true, numero: true, createdAt: true, clientId: true } as const;
  const listes = await Promise.all([
    parPages(
      bornes,
      (page) =>
        prisma.devis.findMany({
          where: { clientId, statut: { not: "brouillon" } },
          ...page,
          select: commun,
        }),
      versPiece("devis"),
    ),
    parPages(
      bornes,
      (page) =>
        prisma.factureFormation.findMany({
          where: { ...FACTURE_D_ENTREPRISE, clientId },
          ...page,
          select: { ...commun, emiseAt: true },
        }),
      versPiece("facture"),
    ),
    parPages(
      bornes,
      (page) =>
        prisma.documentGenere.findMany({
          where: { type: { in: CONVENTIONS }, clientId, traineeId: null, annuleeAt: null },
          ...page,
          select: commun,
        }),
      versPiece("convention"),
    ),
  ]);
  return {
    retenues: listes.flatMap((l) => l.retenues),
    borne: listes.some((l) => l.borne),
  };
}
