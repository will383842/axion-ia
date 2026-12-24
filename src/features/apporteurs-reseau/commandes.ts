/**
 * Réseau d'apporteurs — la COMMANDE soldée (module PUR, aucun import serveur).
 *
 * Contrat v2 (art. 4) : la commission n'est due que lorsque le client a payé la commande
 * à 100 %. Avec le mode « acompte + solde », un acompte payé ne solde pas la commande :
 * on regroupe donc les factures par devis, et la commission n'est créée que si TOUTES les
 * factures de la commande (hors avoirs) sont payées. Une facture sans devis est sa propre
 * commande. Les avoirs viennent en déduction du total HT facturé. Une facture non payée que ses
 * propres avoirs annulent n'attend plus aucun paiement : elle ne compte pas dans la commande.
 */

export interface FactureDeCommande {
  id: string;
  devisId: string | null;
  statut: string;
  /** Renseigné pour un avoir (montants négatifs) : id de la facture rectifiée. */
  avoirDeId: string | null;
  montantHtCents: number;
  emiseAt: Date | null;
}

export interface CommandeSoldee {
  /** Clé de la commission (contrainte d'unicité facture/apporteur) : la dernière facture émise. */
  factureCleId: string;
  /** Les factures de la commande, hors avoirs et hors factures non payées annulées par avoir. */
  factureIds: string[];
  /** Total HT facturé net des avoirs (affichage ; ce n'est PAS la base de la commission). */
  totalHtCents: number;
  /**
   * BASE DE LA COMMISSION (règle du 25/11) : le total HT du devis tel qu'il est LU au passage
   * (`Devis.montantTotalHtCents`), sinon le HT des factures, avoirs non déduits. Ce module ne la
   * FIGE PAS : il relit le devis à chaque passage. Elle est stable parce que le devis l'est en
   * amont : un devis classique ne se modifie qu'en brouillon (`devis-classique-modifier.ts`), et
   * le total d'un devis à formules est recopié une fois, à l'acceptation. Un avoir, lui, ne la
   * change jamais (il ne joue que sur `baseApresAvoirsCents`).
   */
  baseSignatureCents: number;
  /**
   * Décision du 25/11 : la commission suit l'argent réellement GARDÉ. Base de signature moins ce
   * que les avoirs rendent au client (0 si tout est rendu). Un avoir APRÈS le passage est rattrapé
   * par `avoir-client.ts`, qui ramène la ligne existante à la même cible (`etatDeLaCommande`),
   * à la baisse comme à la hausse : un avoir avant ou après le passage donne le même résultat.
   */
  baseApresAvoirsCents: number;
  devisId: string | null;
}

/**
 * Ligne de COMPLÉMENT (palier `complement-de:<id d'origine>`) : quand le net payé d'une commande
 * revient (facture refaite ou complément payé) après une reprise, ou après une réduction faite
 * avant la facturation de la ligne, la différence est rendue à l'apporteur par une ligne « due »
 * qui renvoie à la ligne d'origine. Rien n'est supprimé ; jamais plus que la cible.
 */
export const PREFIXE_PALIER_COMPLEMENT = "complement-de:";

/**
 * Suspension AUTOMATIQUE (colonne `litigeDepuis`, même effet qu'une contestation : ni autofacture
 * ni virement) tant qu'une facture de la commande est émise sans être payée et que le payé ne
 * couvre plus la base. Le préfixe du motif la distingue d'une contestation saisie par Williams :
 * seul le passage la lève, et jamais il ne lève une contestation.
 */
export const PREFIXE_MOTIF_COMMANDE_NON_SOLDEE = "[commande non soldée]";

/** Une facture brouillon ou annulée n'a rien facturé. */
const STATUTS_SANS_EFFET = new Set(["brouillon", "annulee"]);

/**
 * Le prix HT NET d'une commande (ses factures + leurs avoirs, montants négatifs), brouillons et
 * pièces annulées écartés. SOURCE UNIQUE (RM-01) : `commandesSoldees` et la reprise après avoir
 * du client (`avoir-client.ts`) la lisent toutes deux. `avoirs` : ceux qui ont effet.
 */
export function netDeLaCommande(
  membres: readonly FactureDeCommande[],
  toutes: readonly FactureDeCommande[] = membres,
): { brutCents: number; netCents: number; avoirs: FactureDeCommande[] } {
  const actifs = membres.filter((f) => !STATUTS_SANS_EFFET.has(f.statut) && f.avoirDeId === null);
  const ids = new Set(actifs.map((f) => f.id));
  const avoirs = toutes.filter(
    (f) => !STATUTS_SANS_EFFET.has(f.statut) && f.avoirDeId !== null && ids.has(f.avoirDeId),
  );
  const brut = actifs.reduce((s, f) => s + f.montantHtCents, 0);
  return {
    brutCents: brut,
    netCents: brut + avoirs.reduce((s, a) => s + a.montantHtCents, 0),
    avoirs,
  };
}

/**
 * Cette facture attend-elle encore un paiement ? Non payée ET ses propres avoirs actifs ne
 * l'annulent pas (HT + avoirs > 0). Règle partagée par `commandesSoldees` et `etatDeLaCommande`.
 */
function attendUnPaiement(
  facture: FactureDeCommande,
  avoirs: readonly FactureDeCommande[],
): boolean {
  if (facture.statut === "payee") return false;
  const resteHtCents = avoirs
    .filter((a) => a.avoirDeId === facture.id && !STATUTS_SANS_EFFET.has(a.statut))
    .reduce((s, a) => s + a.montantHtCents, facture.montantHtCents);
  return resteHtCents > 0;
}

/**
 * Cette facture compte-t-elle dans la commande ? Payée, ou attendant encore un paiement. Sortent
 * donc les factures non payées annulées par leurs avoirs actifs, et aussi une facture non payée à
 * 0 HT (rien à encaisser). Une facture payée reste, même remboursée en entier. Les brouillons et
 * annulées sont à écarter par l'appelant. Lue par `commandesSoldees` et le constat des challenges.
 */
export function compteDansLaCommande(
  facture: FactureDeCommande,
  avoirs: readonly FactureDeCommande[],
): boolean {
  return facture.statut === "payee" || attendUnPaiement(facture, avoirs);
}

/**
 * Les commandes intégralement payées parmi `factures` (factures ET avoirs, tous statuts).
 * Une commande dont le total net est nul ou négatif (tout remboursé) n'est pas rendue.
 */
export function commandesSoldees(
  factures: readonly FactureDeCommande[],
  /**
   * Total HT du devis accepté, par id de devis. Quand il est connu, la commande n'est soldée que
   * si le facturé (hors avoirs, brouillons et annulées) atteint ce total : un acompte payé seul,
   * solde pas encore facturé, ne solde rien (même règle que `devisSigneNonFacture`).
   */
  totauxDevis?: ReadonlyMap<string, number>,
): CommandeSoldee[] {
  const actives = factures.filter((f) => !STATUTS_SANS_EFFET.has(f.statut));
  const factures0 = actives.filter((f) => f.avoirDeId === null);
  const avoirs = actives.filter((f) => f.avoirDeId !== null);

  const groupes = new Map<string, FactureDeCommande[]>();
  for (const f of factures0) {
    const cle = f.devisId ? `devis:${f.devisId}` : `facture:${f.id}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), f]);
  }

  const out: CommandeSoldee[] = [];
  for (const [, groupe] of groupes) {
    // Une facture non payée annulée par ses avoirs (solde refait), ou à 0 HT, sort de la commande.
    const membres = groupe.filter((f) => compteDansLaCommande(f, avoirs));
    if (membres.length === 0 || membres.some((f) => f.statut !== "payee")) continue;
    const devisId = membres[0]!.devisId;
    const totalDevis = devisId ? totauxDevis?.get(devisId) : undefined;
    if (totalDevis !== undefined && membres.reduce((s, f) => s + f.montantHtCents, 0) < totalDevis)
      continue;
    const { brutCents, netCents: net } = netDeLaCommande(membres, avoirs);
    if (net <= 0) continue;
    const triees = [...membres].sort(
      (a, b) =>
        (a.emiseAt?.getTime() ?? 0) - (b.emiseAt?.getTime() ?? 0) || a.id.localeCompare(b.id),
    );
    out.push({
      factureCleId: triees[triees.length - 1]!.id,
      factureIds: triees.map((f) => f.id),
      totalHtCents: net,
      baseSignatureCents: totalDevis !== undefined ? totalDevis : brutCents,
      // min(base, net) : jamais plus que ce qui est réellement gardé, jamais déduit deux fois
      // (facture refaite sous le même devis, facturé au-delà du devis).
      baseApresAvoirsCents: Math.max(
        0,
        Math.min(totalDevis !== undefined ? totalDevis : brutCents, net),
      ),
      devisId: membres[0]!.devisId,
    });
  }
  return out;
}

/**
 * L'ÉTAT FINAL d'une commande, d'où se déduit la commission CIBLE (décision du 25/11) : elle ne
 * dépend que de l'argent PAYÉ et gardé, jamais du moment où le passage horaire l'a vu. Un avoir
 * avant ou après le passage, une facture refaite ou un complément payé plus tard donnent le même
 * résultat que si tout avait été vu d'un coup par `commandesSoldees`.
 *
 *   · `baseCents` : la base de signature (total du devis, sinon HT des factures, avoirs non déduits) ;
 *   · `netPayeCents` : le HT des factures PAYÉES, net de leurs avoirs ;
 *   · `netCibleCents` : min(base, net payé), jamais négatif : l'assiette de la commission cible ;
 *   · `enAttente` : une facture de la commande est émise mais pas payée ET le payé ne couvre plus
 *     la base (facture refaite ou complément en cours) : la commande n'est plus soldée par du payé.
 *     Tant que c'est vrai, la commission ne part ni en autofacture ni en virement.
 */
export interface EtatDeLaCommande {
  baseCents: number;
  netPayeCents: number;
  netCibleCents: number;
  enAttente: boolean;
  /** Au moins un avoir actif sur la commande. */
  avecAvoir: boolean;
}

export function etatDeLaCommande(
  membres: readonly FactureDeCommande[],
  avoirs: readonly FactureDeCommande[],
  totalDevisCents?: number,
): EtatDeLaCommande {
  const actifs = membres.filter((f) => !STATUTS_SANS_EFFET.has(f.statut) && f.avoirDeId === null);
  const payees = actifs.filter((f) => f.statut === "payee");
  const brut = actifs.reduce((s, f) => s + f.montantHtCents, 0);
  const tous = netDeLaCommande(actifs, avoirs);
  const { netCents: netPaye } = netDeLaCommande(payees, avoirs);
  const base = totalDevisCents !== undefined ? totalDevisCents : brut;
  const netCible = Math.max(0, Math.min(base, netPaye));
  return {
    baseCents: base,
    netPayeCents: netPaye,
    netCibleCents: netCible,
    // Défaut 3 (tour 2/2) : une facture émise mais pas payée n'est « en attente » que si ses avoirs
    // ne l'annulent pas déjà (net propre > 0) ; une refaite entièrement annulée ne bloque plus rien.
    enAttente: actifs.some((f) => attendUnPaiement(f, avoirs)) && netCible < base,
    avecAvoir: tous.avoirs.length > 0,
  };
}

/**
 * Les factures « RENDUES » au sens de la recréation d'une commission : toutes les factures de la
 * commande qui existaient quand la ligne a été créée, si les avoirs actifs (où qu'ils soient
 * rattachés dans la commande) couvrent leur total. Un avoir total rattaché à l'acompte alors que la
 * ligne porte sur le solde rend donc bien la commande entière (jamais de blocage à vie).
 */
export function commandeRenduePourLaLigne(
  membres: readonly FactureDeCommande[],
  avoirs: readonly FactureDeCommande[],
  ligneCreeeAt: Date | null | undefined,
): boolean {
  // Date de création inconnue : toutes les factures de la commande comptent.
  const borne = ligneCreeeAt ? ligneCreeeAt.getTime() : Number.POSITIVE_INFINITY;
  const anciens = membres.filter(
    (f) =>
      !STATUTS_SANS_EFFET.has(f.statut) &&
      f.avoirDeId === null &&
      (!f.emiseAt || f.emiseAt.getTime() <= borne),
  );
  if (anciens.length === 0) return false;
  return netDeLaCommande(anciens, avoirs).netCents <= 0;
}

/**
 * Une ligne de commission est-elle RÉELLEMENT neutralisée ? Annulée avant facturation, retenue
 * (neutralisée par un avoir d'autofacture), ou versée dont les reprises couvrent tout le montant.
 * Seule une telle ligne peut cesser de bloquer une commission sur une facture refaite sous le même
 * devis : sinon (due, à qualifier, versée sans reprise complète) l'argent est encore en jeu et une
 * seconde commission le paierait deux fois.
 */
export function ligneNeutralisee(
  ligne: { statut: string; montantCents: number | null },
  reprisesCents: number,
): boolean {
  if (ligne.statut === "annulee" || ligne.statut === "retenue") return true;
  if (ligne.statut === "versee") return reprisesCents >= (ligne.montantCents ?? 0);
  return false;
}

/** Une ligne de reprise ou de complément liée à une commission d'origine (champ `palier`). */
export interface LigneLiee {
  id?: string;
  palier: string | null;
  montantCents: number | null;
  statut?: string | null;
}

export interface SoldeDesLignesLiees {
  /** Reprises (valeur absolue) portées par la ligne d'origine elle-même. */
  reprisCents: number;
  /** Compléments encore VIVANTS : montant des compléments ni annulés ni retenus, moins leurs reprises. */
  complementsCents: number;
  /** Les compléments, avec les reprises déjà faites sur chacun (plafond propre à sa ligne). */
  complements: Array<{ id: string; statut: string; montantCents: number; reprisCents: number }>;
}

/**
 * Le SOLDE d'une ligne d'origine (tour 2/2, défauts 1 et 4) : ses reprises et ses compléments
 * vivants, chaque complément net de ses PROPRES reprises (`<prefixeReprise><id du complément>`).
 * Source unique du passage (création d'une ligne neuve) et de la reprise après avoir : une ligne
 * reprise puis complétée n'est plus neutralisée, et un complément repris n'est plus vivant.
 */
export function soldeDesLignesLiees(
  origineId: string,
  liees: readonly LigneLiee[],
  prefixeReprise: string,
): SoldeDesLignesLiees {
  const complements = liees
    .filter((x) => x.palier === `${PREFIXE_PALIER_COMPLEMENT}${origineId}`)
    .map((x) => ({
      id: x.id ?? "",
      statut: x.statut ?? "due",
      montantCents: Math.max(0, x.montantCents ?? 0),
      reprisCents: liees
        .filter((r) => !!x.id && r.palier === `${prefixeReprise}${x.id}`)
        .reduce((s, r) => s + Math.abs(r.montantCents ?? 0), 0),
    }));
  const reprisCents = liees
    .filter((r) => r.palier === `${prefixeReprise}${origineId}`)
    .reduce((s, r) => s + Math.abs(r.montantCents ?? 0), 0);
  const complementsCents = complements
    .filter((c) => c.statut !== "annulee" && c.statut !== "retenue")
    .reduce((s, c) => s + Math.max(0, c.montantCents - c.reprisCents), 0);
  return { reprisCents, complementsCents, complements };
}
