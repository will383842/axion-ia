/**
 * Espace client : quels accès fermés se rouvrent d'un geste (ADR 0086, lot L5) ? UNE règle, lue par la
 * liste de l'onglet et rejugée sous le verrou de la fiche par `changerAdresse` : l'écran ne propose rien
 * que le serveur refuse, et une page périmée ne rouvre rien que la liste ne montre plus.
 */
import type { Tx } from "./membre";
import { accesRouvrable } from "./regles";

type Lecteur = Pick<
  Tx,
  "activityLog" | "clientContact" | "espaceClientMembre" | "clientFusionElement"
>;

export interface AccesFerme {
  readonly id: string;
  readonly contactId: string;
  readonly nom: string;
  readonly role: string;
}

/**
 * Le DERNIER accès de chaque personne toujours là, sans accès vivant ni adresse libre sur la fiche, fermé
 * pour un motif qui se rouvre, qu'aucune fusion n'a déplacée depuis, et dont la fiche n'a pas changé
 * d'entreprise depuis. `contactId` borne à une personne.
 */
export async function accesARouvrir(
  db: Lecteur,
  clientId: string,
  contactId?: string,
): Promise<AccesFerme[]> {
  const personnes = await db.clientContact.findMany({
    where: {
      clientId,
      ...(contactId === undefined ? {} : { id: contactId }),
      statut: "actif",
      partiLe: null,
      espaceClientMembres: { some: { retireLe: { not: null } }, none: { retireLe: null } },
    },
    orderBy: [{ nom: "asc" }, { id: "asc" }],
    select: {
      id: true,
      nom: true,
      adresses: { where: { effaceLe: null }, select: { emailHash: true } },
      espaceClientMembres: {
        orderBy: [{ retireLe: "desc" }, { inviteLe: "desc" }, { id: "desc" }],
        take: 1,
        select: { id: true, role: true, retireLe: true, retireMotif: true },
      },
    },
  });
  if (personnes.length === 0) return [];
  const vivants = await db.espaceClientMembre.findMany({
    where: { clientId, retireLe: null },
    select: { emailHash: true },
  });
  const prises = new Set(vivants.map((m) => m.emailHash));
  const candidats = personnes.flatMap((p) => {
    const dernier = p.espaceClientMembres[0];
    // Une adresse libre s'invite : la personne est alors dans l'autre liste.
    const adresseLibre = p.adresses.some((a) => !prises.has(a.emailHash));
    if (!dernier?.retireLe || adresseLibre || !accesRouvrable(dernier.retireMotif)) return [];
    const { id, role, retireLe } = dernier;
    return [{ id, contactId: p.id, nom: p.nom, role, retireLe }];
  });
  const deplacees = await deplaceesParUneFusion(db, candidats);
  const change = await dernierChangementDEntreprise(db, clientId, candidats);
  return candidats
    .filter((c) => !deplacees.has(c.contactId) && (change === null || change < c.retireLe))
    .map(({ id, contactId: personne, nom, role }) => ({ id, contactId: personne, nom, role }));
}

/**
 * Les personnes qu'une fusion, ou son « Défaire », a pu changer d'entreprise depuis la fermeture. Un accès
 * fermé AVANT une fusion garde son motif et suit la personne : ce motif seul ne dit pas qu'elle a bougé.
 *
 * `ClientFusionElement` suffit : « Fusionner » y liste toutes les personnes qu'elle déplace, « Défaire » ne
 * rend que des personnes de cette liste, et rien d'autre ne change la fiche d'une personne. Une personne
 * listée mais non rendue par « Défaire » compte aussi : on se trompe vers le plus fermé.
 */
async function deplaceesParUneFusion(
  db: Pick<Lecteur, "clientFusionElement">,
  acces: readonly { readonly contactId: string; readonly retireLe: Date }[],
): Promise<ReadonlySet<string>> {
  if (acces.length === 0) return new Set();
  const listees = await db.clientFusionElement.findMany({
    where: { type: "contact", elementId: { in: acces.map((a) => a.contactId) } },
    select: { elementId: true, fusion: { select: { le: true, defaiteLe: true } } },
  });
  const fermeLe = new Map(acces.map((a) => [a.contactId, a.retireLe]));
  return new Set(
    listees
      .filter(({ elementId, fusion }) => {
        const depuis = fermeLe.get(elementId);
        if (depuis === undefined) return false;
        return fusion.le >= depuis || (fusion.defaiteLe !== null && fusion.defaiteLe >= depuis);
      })
      .map((x) => x.elementId),
  );
}

/**
 * Quand la fiche a-t-elle changé d'entreprise ou de type pour la dernière fois, depuis la plus ancienne de
 * ces fermetures ? Le changement ferme les accès VIVANTS (`entreprise_changee`) ; un accès déjà fermé garde
 * son motif, qui ne dit pas que la fiche est devenue celle d'une autre entreprise.
 *
 * Les deux traces sont écrites dans la transaction du changement, qui échoue sans elles. Un premier SIREN
 * posé (`sirenAvant` nul) n'est pas un changement ; une trace illisible en est un, vers le plus fermé.
 */
async function dernierChangementDEntreprise(
  db: Pick<Lecteur, "activityLog">,
  clientId: string,
  acces: readonly { readonly retireLe: Date }[],
): Promise<Date | null> {
  if (acces.length === 0) return null;
  const traces = await db.activityLog.findMany({
    where: {
      targetType: "Client",
      targetId: clientId,
      action: { in: ["qualiopi.client.siren_change", "qualiopi.client.type_change"] },
      createdAt: { gte: new Date(Math.min(...acces.map((a) => a.retireLe.getTime()))) },
    },
    orderBy: { createdAt: "desc" },
    select: { action: true, changes: true, createdAt: true },
  });
  const premierSiren = (changes: unknown): boolean =>
    (changes as { sirenAvant?: unknown } | null)?.sirenAvant === null;
  const change = traces.find(
    (t) => t.action !== "qualiopi.client.siren_change" || !premierSiren(t.changes),
  );
  return change?.createdAt ?? null;
}
