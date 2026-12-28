/**
 * Qualiopi — les PAYEURS d'un dossier de financement (T4a + décisions du financeur).
 *
 * ## Les défauts fermés ici
 *
 * **1. Le dossier ne connaissait qu'un payeur.** `creerDossierDepuisSession` ne
 * lisait que les champs de la SESSION : un financement, un client, un montant.
 * En **inter-entreprises**, c'est faux — chaque inscription porte son financeur,
 * son payeur et son prix de siège. Six entreprises relevant de six OPCO ne
 * faisaient donc qu'**une seule créance**, alors que `DossierPayeur` est
 * multi-payeurs depuis l'origine : ce n'est pas le schéma qui manquait, c'est le
 * constructeur qui ne s'en servait pas.
 *
 * **2. Rien ne se recalculait quand le financeur décidait autre chose.**
 * Constat du 16/08 (question de Will) : que se passe-t-il si l'OPCO ne prend
 * qu'une **partie** en charge, s'il **change** son montant après coup, ou s'il
 * **annule** ? Réponse d'alors : rien. Les lignes de créance étaient écrites une
 * fois à la création et **jamais mises à jour** — aucun code du dépôt n'écrivait
 * dans `DossierPayeur` après le `create`. Le reste à charge du client restait
 * donc faux, et personne n'était prévenu qu'il devenait débiteur du tout.
 *
 * ## La règle qui résout les trois cas d'un coup
 *
 * > **La ventilation est une fonction PURE de trois choses : les inscriptions,
 * > la session, et le montant que le financeur retient.**
 *
 * Il n'y a donc pas trois mécanismes (partiel / révisé / annulé) mais **un
 * seul plafond**, dont la valeur change :
 *
 * | Situation | Plafond financeur |
 * |---|---|
 * | Prise en charge déclarée à la création | `priseEnChargeMontantCents` |
 * | Accord reçu, éventuellement révisé | `montantAccordeCents` |
 * | **Refus, ou annulation de la prise en charge** | **0** |
 * | Aucun montant connu | `null` — le financeur couvre ce qui le concerne |
 *
 * Ce que le plafond retire au financeur **retombe sur l'entreprise du siège
 * concerné**, jamais dans le vide : c'est précisément ce que dit le contrat —
 * le client demeure débiteur du prix.
 *
 * 🔴 D'où la structure interne : on calcule d'abord une créance **par siège**,
 * qui garde le lien financeur ↔ entreprise, et on n'agrège qu'à la fin. Agréger
 * d'abord perdrait ce lien, et on ne saurait plus à QUELLE entreprise rendre la
 * part refusée — en inter-entreprises, il y en a plusieurs.
 *
 * ## Ce que ce module ne fait PAS
 *
 * Il ne facture pas et n'engage rien : il calcule **qui devra combien**. Déposer
 * la demande et facturer restent les actes habilités du Lot 10.
 * Produire ≠ remettre.
 *
 * Aucun import Prisma ni Next : mêmes entrées, mêmes sorties.
 */

import { nomOpcoDuClient, referenceOpcoDuClient } from "./opco-referentiel";
import {
  resolveEnrollmentFinancement,
  type EnrollmentFinancementFields,
  type SessionFinancementFallback,
} from "./inter-entreprises";

/** Miroir de l'enum Prisma `DossierPayeurType` — ce module ne dépend pas du client. */
export type TypePayeur = "entreprise" | "opco_subroge" | "france_travail" | "stagiaire";

/** Identité d'un client, réduite à ce dont la ventilation a besoin. */
export interface ClientPayeur {
  id: string;
  raisonSociale: string | null;
  opco?: string | null;
  opcoIdentifie: string | null;
}

/** Une inscription, vue par ce module : son financement et son payeur. */
export interface InscriptionPayeur extends EnrollmentFinancementFields {
  /** Identité du client rattaché à CETTE inscription (null → celui de la session). */
  client: ClientPayeur | null;
}

/** Le contexte de session : repli de financement + identité du client porteur. */
export interface ContexteSessionPayeurs extends SessionFinancementFallback {
  opcoSubrogation: boolean;
  /**
   * Montant déclaré comme pris en charge par le financeur (centimes), à la
   * création du dossier. Sert de plafond par défaut.
   */
  priseEnChargeMontantCents: number | null;
  client: ClientPayeur | null;
}

/** Une créance à créer sur le dossier — directement consommable par Prisma. */
export interface LignePayeur {
  payeurType: TypePayeur;
  payeurNom: string;
  montantAttenduCents: number;
}

/**
 * Type de payeur d'un financement donné.
 *
 * ⚠️ `opco` ne devient `opco_subroge` que **s'il y a subrogation**. Sans elle,
 * l'OPCO rembourse le client : c'est donc l'ENTREPRISE qui doit à l'organisme,
 * et inscrire l'OPCO comme payeur ferait attendre un virement qui n'arrivera
 * jamais. Même distinction que celle qui décide du destinataire de la facture.
 */
export function typePayeurDe(
  financementType: string | null | undefined,
  opcoSubrogation: boolean,
): TypePayeur {
  switch ((financementType ?? "").trim().toLowerCase()) {
    case "opco":
      return opcoSubrogation ? "opco_subroge" : "entreprise";
    case "cpf":
      // La part CPF transite par la Caisse des Dépôts ; ce qui reste dû à
      // l'organisme est le reste à charge du bénéficiaire.
      return "stagiaire";
    case "france_travail":
      return "france_travail";
    default:
      // `direct`, `mixte`, inconnu, absent : l'employeur paie.
      return "entreprise";
  }
}

/**
 * Un payeur verse-t-il à l'organisme au titre d'un financement EXTERNE ?
 *
 * C'est cette famille que le plafond du financeur borne. L'entreprise et le
 * bénéficiaire n'en font pas partie : ils ne « prennent pas en charge », ils
 * doivent — et c'est sur eux que retombe ce que le financeur ne couvre pas.
 */
function estFinanceur(type: TypePayeur): boolean {
  return type === "opco_subroge" || type === "france_travail";
}

/** Identité d'un payeur, et clé de regroupement. */
function identitePayeur(
  type: TypePayeur,
  client: ClientPayeur | null,
): { cle: string; nom: string } {
  switch (type) {
    case "opco_subroge": {
      // Règle unique (lot A7a) : OPCO typé d'abord, ancien texte libre ensuite.
      const reference = referenceOpcoDuClient(client);
      // Deux entreprises relevant du MÊME OPCO ne font qu'un débiteur : c'est
      // l'OPCO qui paie, et il paiera une fois.
      return reference !== null
        ? { cle: `opco:${reference}`, nom: nomOpcoDuClient(client) }
        : { cle: "opco:inconnu", nom: "OPCO (à préciser)" };
    }
    case "france_travail":
      return { cle: "france_travail", nom: "France Travail" };
    case "stagiaire":
      // Regroupé par entreprise d'appartenance : le reste à charge des
      // bénéficiaires d'un même employeur se suit ensemble.
      return {
        cle: `stagiaire:${client?.id ?? "sans-client"}`,
        nom: "Bénéficiaires (reste à charge)",
      };
    case "entreprise":
      return client?.id != null
        ? { cle: `entreprise:${client.id}`, nom: client.raisonSociale ?? "Entreprise" }
        : { cle: "entreprise:sans-client", nom: "Entreprise" };
  }
}

/**
 * Une créance de siège AVANT plafond : qui devrait payer, et à défaut qui doit.
 *
 * 🔴 `retombeeSur` est le cœur du mécanisme. C'est l'identité qui récupère la
 * part que le financeur ne couvre pas. Sans elle, on saurait qu'il manque de
 * l'argent sans savoir à qui le réclamer — et en inter-entreprises il y a
 * plusieurs candidats.
 */
interface CreanceSiege {
  financeur: { type: TypePayeur; cle: string; nom: string } | null;
  retombeeSur: { type: TypePayeur; cle: string; nom: string };
  montantCents: number;
}

/** Traduit une inscription (ou la session entière) en créance de siège. */
function creanceDeSiege(
  financementType: string | null,
  montantCents: number,
  client: ClientPayeur | null,
  opcoSubrogation: boolean,
): CreanceSiege {
  const type = typePayeurDe(financementType, opcoSubrogation);
  const identite = identitePayeur(type, client);

  if (!estFinanceur(type)) {
    // Personne d'externe ne paie : le débiteur est déjà le bon.
    return {
      financeur: null,
      retombeeSur: { type, ...identite },
      montantCents: Math.max(0, montantCents),
    };
  }

  // Ce que le financeur ne couvre pas revient à l'EMPLOYEUR du siège — pas au
  // bénéficiaire, et pas au client porteur de la session quand l'inscription en
  // désigne un autre.
  const entreprise = identitePayeur("entreprise", client);
  return {
    financeur: { type, ...identite },
    retombeeSur: { type: "entreprise", ...entreprise },
    montantCents: Math.max(0, montantCents),
  };
}

/** Options de ventilation. */
export interface OptionsVentilation {
  /**
   * Montant TOTAL que le financeur retient, en centimes.
   *
   * - `null` / absent → aucun plafond connu : le financeur couvre les sièges
   *   qui le concernent (c'est la demande, pas encore la réponse) ;
   * - un nombre → ce que le financeur prend réellement en charge. **`0` = refus
   *   ou annulation** : tout retombe sur les entreprises.
   */
  plafondFinanceurCents?: number | null;
}

/**
 * Construit les créances d'un dossier.
 *
 * Retourne une liste **triée par montant décroissant** : la plus grosse créance
 * en tête, c'est celle qu'on relance en premier.
 *
 * 🔴 Sur une session SANS inscription, la ventilation porte sur un siège unique
 * au montant de la session — le comportement historique, à l'identique. Un
 * dossier ouvert à la déclaration du financement précède souvent les
 * inscriptions : rendre une liste vide effacerait le montant attendu, et le
 * cockpit afficherait une affaire à 0 €.
 */
export function construireLignesPayeurs(
  inscriptions: ReadonlyArray<InscriptionPayeur>,
  session: ContexteSessionPayeurs,
  options: OptionsVentilation = {},
): LignePayeur[] {
  const creances: CreanceSiege[] =
    inscriptions.length === 0
      ? [
          creanceDeSiege(
            session.financementType,
            session.montantHtCents,
            session.client,
            session.opcoSubrogation,
          ),
        ]
      : inscriptions.map((inscription) => {
          const resolu = resolveEnrollmentFinancement(inscription, session);
          // L'identité suit l'inscription quand elle en porte une (inter),
          // sinon celle de la session (intra).
          return creanceDeSiege(
            resolu.financementType,
            resolu.montantHtCents,
            inscription.client ?? session.client,
            session.opcoSubrogation,
          );
        });

  const plafond =
    options.plafondFinanceurCents !== undefined
      ? options.plafondFinanceurCents
      : session.priseEnChargeMontantCents;

  return agreger(appliquerPlafondFinanceur(creances, plafond));
}

/**
 * Répartit le plafond du financeur sur les sièges qu'il concerne, au prorata.
 *
 * 🔴 Au prorata, et pas « au premier arrivé » : servir les premiers sièges à
 * 100 % et laisser les derniers à 0 ferait porter tout le reste à charge à une
 * ou deux entreprises, choisies par l'ordre de la requête. Personne ne pourrait
 * expliquer au client pourquoi c'est lui.
 *
 * Le reliquat d'arrondi — et ce que les sièges saturés n'ont pas pu absorber —
 * est replacé sur les sièges qui ont encore de la place, du plus gros au plus
 * petit. Le financeur reçoit ainsi exactement son plafond dès lors que le brut
 * le permet, et le total ventilé reste rigoureusement égal au dû.
 *
 * ⚠️ Cette affirmation était FAUSSE avant le 16/08 et le commentaire la
 * proclamait quand même : le cumul se faisait sur la part non bornée, si bien
 * qu'un siège saturé faisait silencieusement basculer sa différence sur les
 * entreprises. Prouvé par exécution, corrigé, et couvert par un test à sièges
 * très hétérogènes — celui qui existait prenait trois sièges quasi égaux, où
 * l'écart est nul par construction.
 */
function appliquerPlafondFinanceur(
  creances: ReadonlyArray<CreanceSiege>,
  plafondCents: number | null | undefined,
): Array<{ cle: string; type: TypePayeur; nom: string; montantCents: number }> {
  const lignes: Array<{ cle: string; type: TypePayeur; nom: string; montantCents: number }> = [];

  const avecFinanceur = creances.filter((c) => c.financeur !== null);
  const brutFinanceur = avecFinanceur.reduce((n, c) => n + c.montantCents, 0);

  // Aucun plafond connu, ou plafond couvrant tout : chaque siège va à son payeur.
  const sansPlafond = plafondCents === null || plafondCents === undefined;
  const plafond = sansPlafond ? brutFinanceur : Math.max(0, Math.min(plafondCents, brutFinanceur));

  // Part de chaque siège financé, au prorata du plafond.
  //
  // 🔴 CORRIGÉ le 16/08, défaut prouvé par exécution lors de la vérification
  // adversariale. La boucle stockait la part BORNÉE (`Math.min(part,
  // c.montantCents)`) mais cumulait la part NON bornée. Le dernier siège
  // recevait donc `plafond - cumul` calculé sur un cumul surévalué, puis se
  // faisait raboter à son propre montant — et l'écart disparaissait.
  //
  // Cas qui le démontre : 40 sièges à 3 c + 1 siège à 500 c, plafond 619.
  // Le financeur ne recevait que 580 au lieu de 619 : **39 centimes basculaient
  // en silence sur les entreprises**. Le total restait juste (rien n'était
  // perdu), mais la répartition ne l'était pas — et le commentaire affirmait
  // « rigoureusement égal au plafond ».
  //
  // Deux passes plutôt qu'une : la première distribue au prorata en bornant
  // chaque siège, la seconde replace le reliquat sur les sièges qui peuvent
  // encore l'absorber. Sans elle, un plafond n'est atteint que si aucun siège
  // ne sature — c'est-à-dire dans le cas facile.
  const parts = new Map<CreanceSiege, number>();
  if (brutFinanceur > 0 && plafond > 0) {
    let distribue = 0;
    // Le plus gros siège en dernier : c'est lui qui absorbe l'arrondi.
    const ordonnes = [...avecFinanceur].sort((a, b) => a.montantCents - b.montantCents);
    for (const c of ordonnes) {
      const voulu = Math.floor((c.montantCents * plafond) / brutFinanceur);
      const part = Math.max(0, Math.min(voulu, c.montantCents, plafond - distribue));
      parts.set(c, part);
      distribue += part;
    }

    // Reliquat : arrondis vers le bas + sièges saturés. On le replace sur les
    // sièges qui ont encore de la place, du plus gros au plus petit — c'est
    // celui qui peut absorber le plus qui doit être servi en premier, sinon on
    // repasse plusieurs fois sur des sièges pleins.
    let reliquat = plafond - distribue;
    if (reliquat > 0) {
      for (const c of [...avecFinanceur].sort((a, b) => b.montantCents - a.montantCents)) {
        if (reliquat <= 0) break;
        const dejaPris = parts.get(c) ?? 0;
        const place = c.montantCents - dejaPris;
        if (place <= 0) continue;
        const ajout = Math.min(place, reliquat);
        parts.set(c, dejaPris + ajout);
        reliquat -= ajout;
      }
    }
  }

  for (const creance of creances) {
    const partFinanceur = creance.financeur !== null ? (parts.get(creance) ?? 0) : 0;
    const reste = creance.montantCents - partFinanceur;

    if (creance.financeur !== null && partFinanceur > 0) {
      lignes.push({
        cle: creance.financeur.cle,
        type: creance.financeur.type,
        nom: creance.financeur.nom,
        montantCents: partFinanceur,
      });
    }
    if (reste > 0 || creance.financeur === null) {
      lignes.push({
        cle: creance.retombeeSur.cle,
        type: creance.retombeeSur.type,
        nom: creance.retombeeSur.nom,
        montantCents: Math.max(0, reste),
      });
    }
  }

  return lignes;
}

/** Regroupe par identité de payeur et trie par montant décroissant. */
function agreger(
  lignes: ReadonlyArray<{ cle: string; type: TypePayeur; nom: string; montantCents: number }>,
): LignePayeur[] {
  const parPayeur = new Map<string, LignePayeur>();
  for (const l of lignes) {
    const existant = parPayeur.get(l.cle);
    if (existant) {
      existant.montantAttenduCents += l.montantCents;
    } else {
      parPayeur.set(l.cle, {
        payeurType: l.type,
        payeurNom: l.nom,
        montantAttenduCents: l.montantCents,
      });
    }
  }

  // ⚠️ Une créance à 0 € est conservée si elle est SEULE : la retirer rendrait
  // un dossier sans aucun payeur, donc un dossier qu'aucune relance ne peut
  // viser. À plusieurs, une ligne à 0 est du bruit.
  const toutes = [...parPayeur.values()];
  const nonNulles = toutes.filter((l) => l.montantAttenduCents > 0);
  const retenues = nonNulles.length > 0 ? nonNulles : toutes.slice(0, 1);

  return retenues.sort(
    (a, b) =>
      b.montantAttenduCents - a.montantAttenduCents || a.payeurNom.localeCompare(b.payeurNom),
  );
}

/**
 * Ce qu'il reste à répartir quand des parts sont déjà ENGAGÉES (facture vivante) : le total des
 * parts, engagées et nouvelles, ne dépasse jamais le prix de la session.
 *
 * `prixIntraCents` : le prix d'une session intra ; ce qui le dépasse est retiré à l'entreprise.
 * `null` en inter, où le prix est la somme des places, donc des `lignes`.
 *
 * Une part engagée se retire du même payeur (en intra, il n'y en a qu'un par type). Ce qu'elle a de
 * trop se retire des autres, le financeur d'abord : la part due par une AUTRE entreprise ne baisse
 * qu'en dernier.
 */
export function plafonnerParts(
  lignes: ReadonlyArray<LignePayeur>,
  engagees: ReadonlyArray<LignePayeur>,
  prixIntraCents: number | null,
): LignePayeur[] {
  const parts = lignes.map((l) => ({ ...l }));
  const financeurs = parts.filter((p) => estFinanceur(p.payeurType));
  const autres = parts.filter((p) => !estFinanceur(p.payeurType));
  /** Retire `montant` des `cibles`, dans l'ordre, et rend ce qui n'a pas pu l'être. */
  const retirer = (montant: number, cibles: LignePayeur[]): number =>
    cibles.reduce((reste, c) => {
      const pris = Math.min(reste, c.montantAttenduCents);
      c.montantAttenduCents -= pris;
      return reste - pris;
    }, montant);

  if (prixIntraCents !== null) {
    const total = parts.reduce((n, p) => n + p.montantAttenduCents, 0);
    retirer(Math.max(0, total - prixIntraCents), [...autres, ...financeurs]);
  }
  const enTrop = engagees.reduce((n, e) => {
    const memePayeur = parts.filter(
      (p) =>
        p.payeurType === e.payeurType && (prixIntraCents !== null || p.payeurNom === e.payeurNom),
    );
    return n + retirer(e.montantAttenduCents, memePayeur);
  }, 0);
  retirer(enTrop, [...financeurs, ...autres]);
  return parts.filter((p) => p.montantAttenduCents > 0);
}

/**
 * Montant réellement DEMANDÉ à un financeur, dérivé des créances.
 *
 * Ne compte que les payeurs qui versent à l'organisme. L'entreprise et le
 * bénéficiaire ne « demandent » rien : ils doivent.
 *
 * 🔴 Repli sur l'ancienne formule quand aucune ligne financeur n'existe. Sans
 * lui, un dossier en financement direct — ou un OPCO SANS subrogation, où
 * personne ne verse à l'organisme — afficherait « 0 € demandé », ce qui se lit
 * comme une erreur de génération plutôt que comme l'absence de demande.
 */
export function montantDemandeFinanceurCents(
  lignes: ReadonlyArray<LignePayeur>,
  repli: { priseEnCharge: number; montantSessionCents: number },
): number {
  const duFinanceur = lignes
    .filter((l) => estFinanceur(l.payeurType))
    .reduce((n, l) => n + l.montantAttenduCents, 0);
  if (duFinanceur > 0) return duFinanceur;
  return repli.priseEnCharge > 0 ? repli.priseEnCharge : repli.montantSessionCents;
}
