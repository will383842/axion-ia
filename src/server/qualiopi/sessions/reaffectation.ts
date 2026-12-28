/**
 * Une pièce déjà émise ne change pas d'entreprise par un geste de console.
 *
 * Les factures de place et les pièces nominatives ne portent pas de `clientId` : elles suivent
 * l'inscription. Changer l'employeur d'une inscription, ou repasser une session d'inter à intra,
 * les ferait donc passer d'une entreprise à une autre. Dans l'autre sens, passer d'intra à inter une
 * session déjà facturée globalement ferait payer ses places deux fois. Ces refus vivent ICI, et
 * tout chemin qui écrit `Enrollment.clientId` ou `TrainingSession.interEntreprises` sur une ligne
 * existante passe par eux (garde : `__tests__/reaffectation-un-seul-chemin.spec.ts`).
 *
 * Chaque fonction s'appelle DANS la transaction de l'écriture : elle pose d'abord le verrou de
 * ligne, puis lit. Un refus est une phrase affichée telle quelle à l'écran ; `null` = permis.
 *
 * ⚠️ Futur espace client : une facture de place (`FactureFormation.enrollmentId`) ne se montre PAS à
 * l'entreprise au seul motif que l'inscription est la sienne. Après un avoir d'annulation total,
 * l'inscription a pu changer de main et garder les factures de l'ancienne entreprise. La visibilité
 * devra comparer le SIREN de `destinataireSiret` à celui de l'entreprise connectée.
 *
 * ORDRE DES VERROUS, partout : la session d'abord, l'inscription ensuite. Le retour en intra tient
 * la session puis prend les places ; une émission de facture qui prendrait la place puis (par la
 * clé étrangère de la facture) la session s'interbloquerait avec lui. Le changement d'employeur suit
 * le même ordre : `retenirSessionDeLaPlace`, puis `verrouillerInscription`.
 *
 * Module sans `"use server"` : ce n'est pas un point d'entrée HTTP.
 */

import { normalizeSiret } from "@/lib/siret";
import { conventionNomme } from "@/server/qualiopi/documents/stagiaires-nommes";
import { euroDepuisCentimes } from "@/server/qualiopi/financements/condition-suspensive";
import {
  factureEncaissee,
  factureVivante,
  htFactureNetCents,
} from "@/server/qualiopi/financements/facture-vivante";
import { STATUTS_SORTIS } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import type {
  DocumentType,
  FactureFormationDestinataire,
  Prisma,
} from "../../../../prisma/generated/client";

type Tx = Prisma.TransactionClient;

/** Les pièces au nom du stagiaire qui disent ce qu'il a suivi. */
const TYPES_NOMINATIFS = [
  "attestation",
  "attestation_partielle",
  "certificat_realisation",
] as const satisfies readonly DocumentType[];

const REFUS_FACTURE =
  "Une facture est déjà émise pour cette place. Annulez-la par un avoir total (hors geste commercial) avant de changer d'entreprise.";
const REFUS_PIECE =
  "Une attestation ou un certificat est déjà émis pour cette place. Annulez cette pièce avant de changer d'entreprise.";
const CONVENTIONS = [
  "convention",
  "convention_tripartite",
] as const satisfies readonly DocumentType[];

const REFUS_CONVENTION =
  "Une convention est déjà émise pour cette session, et elle nomme ce participant. Annulez cette convention avant de changer d'entreprise.";
const REFUS_EMPLOYEUR_INTRA =
  "Cette session est en intra-entreprise : un participant ne peut pas y avoir un autre employeur que l'entreprise de la session. Choisissez l'entreprise de la session, laissez le payeur vide, ou passez la session en inter-entreprises.";
/** La place a quitté la session retenue avant d'être verrouillée. */
export const REFUS_SESSION_CHANGEE =
  "Cette place vient de changer de session. Rechargez la page, puis recommencez.";
const REFUS_SANS_CLIENT =
  "Cette session n'a pas d'entreprise cliente : elle doit rester en inter-entreprises.";

/** Une facture globale s'émet en ce moment même (`retenirFacturationSession`). */
export const REFUS_EMISSION_EN_COURS =
  "Une facture est en cours d'émission pour cette session. Réessayez dans un instant.";

/** Le SIREN d'un SIREN ou d'un SIRET ; `null` si la valeur n'en est pas un. */
function sirenDe(numero: string | null | undefined): string | null {
  const n = normalizeSiret(numero ?? "");
  return /^\d{9}(\d{5})?$/.test(n) ? n.slice(0, 9) : null;
}

/** Une pièce compte si elle n'est ni annulée (filtre SQL) ni un spécimen. */
function pieceValable(d: { metadata: unknown }): boolean {
  // Filtré ici et pas en SQL : `NOT (metadata->'specimen' = true)` écarterait aussi les pièces
  // sans la clé (NULL), c'est-à-dire presque toutes.
  const m = d.metadata as {
    specimen?: unknown;
    renderData?: { data?: { estSpecimen?: unknown } | null } | null;
  } | null;
  return m?.specimen !== true && m?.renderData?.data?.estSpecimen !== true;
}

const FUSIONS_MAX = 10;

/** La fiche qui reste, au bout des fusions vivantes. */
async function ficheRestante(tx: Tx, clientId: string): Promise<string> {
  let id = clientId;
  for (let tour = 0; tour < FUSIONS_MAX; tour++) {
    const fusion = await tx.clientFusion.findFirst({
      where: { absorbeId: id, defaiteLe: null },
      select: { absorbantId: true },
    });
    if (fusion === null) break;
    id = fusion.absorbantId;
  }
  return id;
}

async function memeEntreprise(tx: Tx, a: string, b: string): Promise<boolean> {
  return a === b || (await ficheRestante(tx, a)) === (await ficheRestante(tx, b));
}

/**
 * Une convention vivante de la session nomme-t-elle ce participant ? La liste imprimée fait foi. À défaut
 * (pièce ancienne, sans données de rendu), une convention créée après l'inscription est tenue pour le nommer.
 */
async function nommeParUneConvention(
  tx: Tx,
  enrollmentId: string,
  sessionId: string,
): Promise<boolean> {
  const conventions = await tx.documentGenere.findMany({
    where: {
      sessionId,
      type: { in: [...CONVENTIONS] },
      annuleeAt: null,
      remplaceeParNumero: null,
    },
    select: { metadata: true, createdAt: true },
  });
  const valables = conventions.filter(pieceValable);
  if (valables.length === 0) return false;
  const place = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { createdAt: true, trainee: { select: { nom: true, prenom: true } } },
  });
  if (place === null) return false;
  return valables.some(
    (c) => conventionNomme(c.metadata, place.trainee) ?? c.createdAt >= place.createdAt,
  );
}

/** Les factures que `where` désigne, avec leurs avoirs et leurs encaissements. */
async function lireFactures(
  tx: Pick<Tx, "factureFormation">,
  where: Prisma.FactureFormationWhereInput,
) {
  return tx.factureFormation.findMany({
    where: { ...where, avoirDeId: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      numero: true,
      sessionId: true,
      enrollmentId: true,
      statut: true,
      montantHtCents: true,
      montantTvaCents: true,
      destinataire: true,
      destinataireNom: true,
      destinataireSiret: true,
      dossierPayeurs: { select: { payeurType: true, payeurNom: true } },
      avoirs: { select: { statut: true, montantHtCents: true, gesteCommercial: true } },
      payments: { select: { status: true } },
    },
  });
}

/**
 * Les factures VIVANTES parmi celles que `where` désigne (`factureVivante`, la définition partagée du
 * dépôt). Une seule réponse pour toutes les questions de ce module.
 */
const facturesVivantes = async (...a: Parameters<typeof lireFactures>) =>
  (await lireFactures(...a)).filter(factureVivante);

/** Celles d'une place : peut-on changer son employeur, peut-on la refacturer. */
export const facturesVivantesDeLaPlace = (tx: Pick<Tx, "factureFormation">, enrollmentId: string) =>
  facturesVivantes(tx, { enrollmentId });

/**
 * La session et celles qu'elle remplace, de report en report, avec leurs devis. Un report déplace les
 * inscriptions mais laisse la facture, et le lien au devis, sur la session d'origine.
 */
async function sessionsReportees(
  tx: Pick<Tx, "trainingSession">,
  sessionId: string,
): Promise<{ sessions: string[]; devis: string[] }> {
  const sessions = new Set<string>();
  const devis = new Set<string>();
  let suivante: string | null = sessionId;
  while (suivante !== null && !sessions.has(suivante)) {
    sessions.add(suivante);
    const s: { sessionReporteeId: string | null; devisId: string | null } | null =
      await tx.trainingSession.findUnique({
        where: { id: suivante },
        select: { sessionReporteeId: true, devisId: true },
      });
    if (s?.devisId) devis.add(s.devisId);
    suivante = s?.sessionReporteeId ?? null;
  }
  return { sessions: [...sessions], devis: [...devis] };
}

/**
 * Les factures vivantes qui couvrent déjà une session sans lui être rattachées : celles des sessions
 * qu'elle remplace (places comprises), et celles des devis, le sien (`devisId`) et les leurs, qui ne
 * portent pas de session. `sessionReporteeId` est celui de la session de remplacement ; `null` = elle
 * ne remplace rien. Une seule requête : une facture n'est jamais rendue deux fois.
 */
export async function facturesAvantReport(
  tx: Pick<Tx, "trainingSession" | "factureFormation">,
  sessionReporteeId: string | null,
  devisId: string | null = null,
) {
  const { sessions, devis } =
    sessionReporteeId === null
      ? { sessions: [], devis: [] }
      : await sessionsReportees(tx, sessionReporteeId);
  const tousDevis = devisId === null ? devis : [...new Set([...devis, devisId])];
  if (sessions.length === 0 && tousDevis.length === 0) return [];
  return facturesVivantes(tx, {
    OR: [
      { sessionId: { in: sessions } },
      ...(tousDevis.length > 0 ? [{ sessionId: null, devisId: { in: tousDevis } }] : []),
    ],
  });
}

/**
 * Les sessions d'un devis, avec celles qu'elles remplacent et celles qui les remplacent : un report ne
 * recopie pas le lien au devis. Triées, pour être verrouillées toujours dans le même ordre.
 */
export async function sessionsDuDevis(tx: Tx, devisId: string): Promise<string[]> {
  const vues = new Set<string>();
  for (const { id } of await tx.trainingSession.findMany({
    where: { devisId },
    select: { id: true },
  })) {
    for (const s of (await sessionsReportees(tx, id)).sessions) vues.add(s);
  }
  let rang = [...vues];
  while (rang.length > 0) {
    const suivantes = await tx.trainingSession.findMany({
      where: { sessionReporteeId: { in: rang }, id: { notIn: [...vues] } },
      select: { id: true },
    });
    rang = suivantes.map((s) => s.id);
    for (const id of rang) vues.add(id);
  }
  return [...vues].sort();
}

/**
 * Peut-on facturer ce devis, dont `sessions` sont les sessions (`sessionsDuDevis`) ? Pas si une place
 * de SON client est déjà facturée à part. Règle symétrique de `facturesGlobales` : la place d'une
 * autre entreprise ne compte pas, ni celle d'une personne sans employeur que France Travail ou
 * elle-même paie ; sans employeur dans les autres cas, c'est le client de la session qui paie.
 */
export async function refusDevisPlacesFacturees(
  tx: Pick<Tx, "factureFormation">,
  sessions: string[],
  clientId: string,
): Promise<string | null> {
  if (sessions.length === 0) return null;
  const vivantes = await facturesVivantes(tx, {
    sessionId: { in: sessions },
    OR: [
      { enrollment: { is: { clientId } } },
      {
        enrollment: { is: { clientId: null } },
        destinataire: { notIn: ["france_travail", "stagiaire"] },
        session: { is: { OR: [{ clientId: null }, { clientId }] } },
      },
    ],
  });
  if (vivantes.length === 0) return null;
  return (
    `Des places de ce client sont déjà facturées une par une (${vivantes.map((f) => f.numero).join(", ")}) ` +
    "pour la session de ce devis : facturer le devis les ferait payer deux fois. Annulez d'abord ces " +
    "factures par un avoir total (hors geste commercial), ou continuez à facturer place par place."
  );
}

/**
 * Les factures globales des sessions d'un devis : les vivantes, que le solde du devis déduit, et celles
 * encaissées puis annulées en entier, qui comptent encore dans le plafond d'un particulier.
 */
export const facturesDesSessions = async (tx: Pick<Tx, "factureFormation">, sessions: string[]) =>
  (await lireFactures(tx, { enrollmentId: null, sessionId: { in: sessions } })).filter(
    (f) => factureVivante(f) || (f.statut !== "annulee" && factureEncaissee(f)),
  );

/**
 * Peut-on facturer `aEmettreHtCents` sur ce devis, dont des sessions ont des factures GLOBALES (sans
 * inscription) ? Pas si l'entreprise a déjà reçu la facture de toute la prestation, ni si le total
 * facturé dépassait celui du devis : `dejaSurDevisHtCents` (`htCompteSurDevisCents`) plus les
 * factures de session, nettes de leurs avoirs. La part d'un financeur laisse donc facturer le reste.
 * Un devis de plusieurs sessions n'est pas couvert par la facture d'une seule.
 */
export async function refusDevisSessionsFacturees(
  tx: Pick<Tx, "trainingSession" | "factureFormation">,
  sessions: string[],
  devis: { totalHtCents: number; dejaSurDevisHtCents: number; aEmettreHtCents: number },
): Promise<string | null> {
  if (sessions.length === 0) return null;
  const globales = await facturesVivantes(tx, {
    enrollmentId: null,
    sessionId: { in: sessions },
  });
  if (globales.length === 0) return null;
  const numeros = globales.map((f) => f.numero).join(", ");
  const annuler =
    "annulez d'abord la facture de la session par un avoir total (hors geste commercial).";

  const entieres = globales.filter(
    (f) => f.destinataire === "entreprise" && f.dossierPayeurs.length === 0,
  );
  const prestations = await tx.trainingSession.count({
    where: { id: { in: sessions }, statut: { notIn: ["reportee", "annulee"] } },
  });
  if (entieres.length >= Math.max(1, prestations)) {
    return (
      `La session de ce devis est déjà facturée en entier (${numeros}) : facturer le devis la ferait ` +
      `payer deux fois. Pour facturer depuis le devis, ${annuler}`
    );
  }
  const reste = globales.reduce(
    (r, f) => r - htFactureNetCents(f),
    devis.totalHtCents - devis.dejaSurDevisHtCents,
  );
  if (devis.aEmettreHtCents <= reste) return null;
  return (
    `Une partie de ce devis est déjà facturée depuis sa session (${numeros}). ` +
    (reste > 0
      ? `Il ne reste que ${euroDepuisCentimes(reste)} HT à facturer : demandez un acompte qui ne ` +
        "dépasse pas ce montant, ou facturez le reste depuis la session."
      : `Il ne reste rien à facturer. Pour refacturer, ${annuler}`)
  );
}

/** Une place, vue de celui qui la paie. */
export interface PayeurPlace {
  employeur: string | null;
  destinataire: FactureFormationDestinataire;
}

/**
 * Les numéros des factures GLOBALES vivantes d'une session (sans inscription), ou `null`. Elles
 * couvrent toutes les places : en facturer une à part la ferait payer deux fois. Comptent aussi
 * celles d'une session reportée vers celle-ci, et celles émises depuis le devis (acompte compris),
 * qui ne portent pas de session.
 *
 * Un devis n'engage que SON client. `place` est absente pour la session entière ; pour une place, la
 * facture du devis ne compte ni pour l'employé d'une autre entreprise, ni pour une personne sans
 * employeur que France Travail ou elle-même paie. Sans employeur dans les autres cas, elle compte :
 * c'est le client de la session qui paie.
 */
async function facturesGlobales(
  tx: Tx,
  sessionId: string,
  place?: PayeurPlace,
): Promise<string | null> {
  const { sessions, devis: tous } = await sessionsReportees(tx, sessionId);
  const employeur = place?.employeur ?? null;
  const paieSeule =
    place !== undefined &&
    employeur === null &&
    (place.destinataire === "france_travail" || place.destinataire === "stagiaire");
  const devis = paieSeule ? [] : tous;
  const vivantes = await facturesVivantes(tx, {
    enrollmentId: null,
    OR: [
      { sessionId: { in: sessions } },
      ...(devis.length > 0
        ? [
            {
              sessionId: null,
              devisId: { in: devis },
              ...(employeur !== null ? { OR: [{ clientId: null }, { clientId: employeur }] } : {}),
            },
          ]
        : []),
    ],
  });
  return vivantes.length === 0 ? null : vivantes.map((f) => f.numero).join(", ");
}

/**
 * Une session INTRA, déjà verrouillée, peut-elle passer en inter ? En inter, chaque place se
 * facture à part.
 */
export async function refusPassageInter(tx: Tx, sessionId: string): Promise<string | null> {
  const numeros = await facturesGlobales(tx, sessionId);
  if (numeros === null) return null;
  return (
    `Cette session est déjà facturée globalement, ou par son devis (${numeros}). Annulez d'abord ` +
    "cette facture par un avoir total (hors geste commercial), puis passez la session en inter-entreprises."
  );
}

/**
 * Peut-on facturer une place de cette session ? Le passage en inter est refusé plus haut, mais une
 * facture globale peut aussi naître sur une session déjà inter, ou dater d'avant ce refus.
 */
export async function refusFactureGlobale(
  tx: Tx,
  sessionId: string,
  place: PayeurPlace,
): Promise<string | null> {
  const numeros = await facturesGlobales(tx, sessionId, place);
  if (numeros === null) return null;
  return (
    `Cette place est déjà couverte par une facture globale (${numeros}), de la session ou de son devis. ` +
    "Pour facturer par participant, annulez d'abord cette facture par un avoir total (hors geste commercial)."
  );
}

/**
 * Retient la session d'une place avant de changer son employeur ; `null` si la place n'existe pas. À
 * appeler AVANT `verrouillerInscription`, puis comparer les deux `sessionId` : la place a pu changer de
 * session entre-temps. `SHARE` : ni le type inter/intra ni l'entreprise de la session ne bougent plus.
 */
export async function retenirSessionDeLaPlace(
  tx: Tx,
  enrollmentId: string,
): Promise<{ sessionId: string } | null> {
  const place = await tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { sessionId: true },
  });
  if (place === null) return null;
  await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${place.sessionId}::uuid FOR SHARE`;
  return place;
}

/**
 * Verrouille l'inscription et rend son employeur ACTUEL ; `null` si elle n'existe pas. L'ajout
 * d'une facture sur cette place (clé étrangère) attend la fin de la transaction, et inversement.
 */
export async function verrouillerInscription(
  tx: Tx,
  enrollmentId: string,
): Promise<{ sessionId: string; traineeId: string; clientId: string | null } | null> {
  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollmentId}::uuid FOR UPDATE`;
  return tx.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { sessionId: true, traineeId: true, clientId: true },
  });
}

/**
 * Peut-on donner l'employeur `nouveau` à cette inscription ? Sa session est déjà retenue
 * (`retenirSessionDeLaPlace`), puis elle-même verrouillée. Reprendre la même valeur est toujours permis :
 * une donnée ancienne incohérente ne bloque pas les autres champs.
 *
 *   · Session INTRA : l'entreprise de la session, ou aucun. Un autre employeur cacherait à cette entreprise
 *     ses propres conventions dans l'espace client, ou lui montrerait le salarié d'une autre (ADR 0086).
 *   · Facture vivante, attestation, certificat : l'employeur est figé. En INTER, une convention qui NOMME
 *     ce participant le fige aussi ; en intra, elle est déjà celle de l'entreprise de la session.
 *
 * Une attestation peut encore naître pendant la transaction (elle n'a pas de clé vers
 * l'inscription) : sans conséquence, elle n'imprime pas l'employeur de la place et rien n'en est
 * lu pour la produire. Le résultat est celui d'une attestation émise juste après le changement.
 */
export async function refusChangementEmployeur(
  tx: Tx,
  enrollmentId: string,
  inscription: { sessionId: string; traineeId: string; clientId: string | null },
  nouveau: string | null,
): Promise<string | null> {
  if (nouveau === inscription.clientId) return null;

  const session = await tx.trainingSession.findUnique({
    where: { id: inscription.sessionId },
    select: { interEntreprises: true, clientId: true },
  });
  const clientSession = session?.clientId ?? null;
  const deLaSession =
    nouveau !== null &&
    (clientSession === null || (await memeEntreprise(tx, nouveau, clientSession)));
  if (session?.interEntreprises === false && nouveau !== null && !deLaSession) {
    return REFUS_EMPLOYEUR_INTRA;
  }

  const bloquantes = await facturesVivantesDeLaPlace(tx, enrollmentId);

  if (inscription.clientId === null && nouveau !== null) {
    // Renseigner l'employeur d'une place qui n'en avait pas ne retire rien à personne, si les
    // factures déjà émises sont bien à son nom…
    if (bloquantes.length > 0) {
      const client = await tx.client.findUnique({
        where: { id: nouveau },
        select: { siren: true, siret: true },
      });
      const siren = sirenDe(client?.siren) ?? sirenDe(client?.siret);
      const toutesASonNom =
        siren !== null && bloquantes.every((f) => sirenDe(f.destinataireSiret) === siren);
      if (!toutesASonNom) return REFUS_FACTURE;
    }
    // … et si les pièces du stagiaire n'étaient pas celles du client de la session : sans
    // employeur sur la place, c'est à lui qu'elles se rattachent.
    if (deLaSession) return null;
  } else if (bloquantes.length > 0) return REFUS_FACTURE;

  const pieces = await tx.documentGenere.findMany({
    where: {
      sessionId: inscription.sessionId,
      traineeId: inscription.traineeId,
      type: { in: [...TYPES_NOMINATIFS] },
      annuleeAt: null,
    },
    select: { metadata: true },
  });
  if (pieces.some(pieceValable)) return REFUS_PIECE;
  // En intra, la convention est celle de l'entreprise de la session : lui rendre la place, ou vider
  // l'employeur, ne la retire à personne (tout autre employeur est déjà refusé plus haut).
  if (session?.interEntreprises === false && clientSession !== null) return null;
  return (await nommeParUneConvention(tx, enrollmentId, inscription.sessionId))
    ? REFUS_CONVENTION
    : null;
}

/** Le numéro de la session qui remplace celle-ci, pour `refusSessionReportee`. */
export const SELECT_REMPLACANTE = {
  orderBy: { createdAt: "desc" },
  take: 1,
  select: { numero: true },
} satisfies Prisma.TrainingSession$sessionRemplacementArgs;

/** Reportée : la prestation a lieu, et se facture, sur la session de remplacement. */
export function refusSessionReportee(session: {
  statut: string;
  sessionRemplacement: ReadonlyArray<{ numero: string }>;
}): string | null {
  if (session.statut !== "reportee") return null;
  const remplacante = session.sessionRemplacement[0]?.numero;
  return remplacante
    ? `Cette session a été reportée : facturez la session ${remplacante}, qui la remplace.`
    : "Cette session a été reportée : facturez la session qui la remplace.";
}

/** Reportée : une place ajoutée là ne serait ni convoquée, ni facturable. */
export function refusInscriptionReportee(
  session: Parameters<typeof refusSessionReportee>[0],
): string | null {
  if (session.statut !== "reportee") return null;
  const remplacante = session.sessionRemplacement[0]?.numero;
  return remplacante
    ? `Cette session a été reportée : inscrivez la personne à la session ${remplacante}, qui la remplace.`
    : "Cette session a été reportée : inscrivez la personne à la session qui la remplace.";
}

/** Verrouille la session et rend son état ACTUEL ; `null` si elle n'existe pas. */
export async function verrouillerSession(
  tx: Tx,
  sessionId: string,
): Promise<{
  interEntreprises: boolean;
  clientId: string | null;
  statut: string;
  montantHtCents: number;
} | null> {
  await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${sessionId}::uuid FOR UPDATE`;
  return tx.trainingSession.findUnique({
    where: { id: sessionId },
    select: { interEntreprises: true, clientId: true, statut: true, montantHtCents: true },
  });
}

/**
 * Retient la session pendant l'émission d'une facture de place, ou l'ajout d'une inscription ; `null`
 * si elle n'existe pas. À appeler AVANT `verrouillerInscription`. `KEY SHARE` suffit : il exclut le `FOR UPDATE` de la
 * bascule inter/intra et du report, sans faire attendre les autres émissions de la même session.
 */
export async function retenirSession(
  tx: Tx,
  sessionId: string,
): Promise<{
  interEntreprises: boolean;
  statut: string;
  sessionRemplacement: Array<{ numero: string }>;
} | null> {
  await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${sessionId}::uuid FOR KEY SHARE`;
  return tx.trainingSession.findUnique({
    where: { id: sessionId },
    select: { interEntreprises: true, statut: true, sessionRemplacement: SELECT_REMPLACANTE },
  });
}

/**
 * Une session INTER, déjà verrouillée, peut-elle repasser en intra ? En intra, tout le dossier est
 * celui du client de la session : chaque place doit donc déjà être la sienne. Une place abandonnée
 * ou exclue ne compte que si elle porte une pièce ou une facture vivante.
 *
 * Sans client de session, aucune place ne peut être « la sienne » : une seule place comptée suffit
 * à refuser. Session vide : permis, pour décocher une case cochée par erreur.
 */
export async function refusRetourIntra(
  tx: Tx,
  sessionId: string,
  clientId: string | null,
): Promise<string | null> {
  // Un changement d'employeur en cours sur une place se termine avant la lecture.
  await tx.$queryRaw`SELECT id FROM "enrollments" WHERE session_id = ${sessionId}::uuid ORDER BY id FOR UPDATE`;
  const autres = await tx.enrollment.findMany({
    where: {
      sessionId,
      ...(clientId === null ? {} : { OR: [{ clientId: null }, { clientId: { not: clientId } }] }),
    },
    select: { id: true, statut: true, traineeId: true, clientId: true },
  });
  // Deux fiches fusionnées sont la même entreprise.
  const memes = new Set<string>();
  if (clientId !== null) {
    for (const employeur of new Set(autres.map((e) => e.clientId))) {
      if (employeur !== null && (await memeEntreprise(tx, employeur, clientId))) {
        memes.add(employeur);
      }
    }
  }
  const ailleurs = autres.filter((e) => e.clientId === null || !memes.has(e.clientId));
  const sortie = (e: { statut: string }) =>
    (STATUTS_SORTIS as readonly string[]).includes(e.statut);
  const sorties = ailleurs.filter(sortie);
  const facturees = new Set(
    sorties.length === 0
      ? []
      : (await facturesVivantes(tx, { enrollmentId: { in: sorties.map((e) => e.id) } })).map(
          (f) => f.enrollmentId,
        ),
  );
  const sortiesSansFacture = sorties.filter((e) => !facturees.has(e.id));
  const avecPiece = new Set<string | null>();
  if (sortiesSansFacture.length > 0) {
    const pieces = await tx.documentGenere.findMany({
      where: {
        sessionId,
        traineeId: { in: sortiesSansFacture.map((e) => e.traineeId) },
        annuleeAt: null,
      },
      select: { traineeId: true, metadata: true },
    });
    for (const p of pieces.filter(pieceValable)) avecPiece.add(p.traineeId);
  }
  const n = ailleurs.filter(
    (e) => !sortiesSansFacture.includes(e) || avecPiece.has(e.traineeId),
  ).length;
  if (n === 0) return null;
  if (clientId === null) return REFUS_SANS_CLIENT;
  return (
    `${n} place${n > 1 ? "s" : ""} de cette session ${n > 1 ? "n'ont" : "n'a"} pas de payeur, ou ` +
    `${n > 1 ? "ont" : "a"} une autre entreprise que celle de la session. Choisissez l'entreprise ` +
    "de la session comme « Payeur » de chaque place, puis recommencez."
  );
}
