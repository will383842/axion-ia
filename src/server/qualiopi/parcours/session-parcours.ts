/**
 * Lot 1 §1.1 + §1.3 — LE PARCOURS D'UN DOSSIER DE SESSION. Module PUR.
 *
 * ## Ce qu'il est, et ce qu'il n'est surtout pas
 *
 * 🔴 **Il ne remplace pas `dossier-session.ts`, et il ne l'appelle jamais.**
 * `genererDossierSessionZip` télécharge chaque PDF et chaque image de signature
 * depuis R2 pour les re-hacher, dans des boucles `await` séquentielles.
 * L'appeler au rendu du hub multiplierait exactement le défaut de lenteur qu'on
 * prétend soigner. On lui emprunte ses PRÉDICATS SÉMANTIQUES — pièce annulée
 * exclue, toutes les parties du circuit signataires — jamais son exécution.
 *
 * ## Zéro requête
 *
 * Ce module ne connaît ni Prisma ni horloge : il reçoit un état déjà chargé et
 * la date. C'est ce qui le rend testable sans base — et le contrat stub du
 * dépôt (ADR 0026) l'exige de toute façon.
 *
 * Le hub charge déjà session, inscriptions, questionnaires, documents et
 * signatures. Ce module n'ajoute **aucune requête dupliquée** : il traduit.
 *
 * ## SSOT
 *
 * Un seul calcul alimente le hub, la liste des sessions, « À traiter » et les
 * alertes. Deux listes rivales de « reste à faire » reproduiraient le défaut
 * qu'on corrige — c'est déjà la raison pour laquelle la carte « kit formateur »
 * est absorbée comme une étape plutôt que laissée à côté.
 */

import { partiesRequisesPour } from "../documents/signature/parties-requises";
import { calculerEtat, mentionPour, pireEtat, type EtatEtape } from "./etat-echeance";
// Module PUR lui aussi : la règle « ce financeur-là réclamera-t-il la
// contresignature, et à quel titre ? ». Aucune requête ajoutée.
import {
  attenteContresignature,
  type FinancementSession,
} from "../emargement/contresignature-attendue";
// 🔴 ADR 0060 — la MÊME règle que le verrou du dossier : une attestation se
// rapproche PAR INSCRIPTION (`attestationDocumentId`), jamais par comptage.
// Module pur lui aussi : aucune requête, aucun Prisma.
import { manquantsPourClore } from "../sessions/verrou-dossier-pur";
import { partieARelancer } from "../documents/signature/relance-partie";
import type { PartieSignataire } from "../documents/signature/document-signature-hash";
// 🔴 QNC L12 — les voyants d'indicateurs fondés sur une trace réelle (module pur).
import { construireVoyants, type TracesVoyants, type Voyant } from "./voyants-indicateurs";

// ─────────────────────────────────────────────────────────────────────────────
// L'état d'entrée — exactement ce que le hub porte déjà
// ─────────────────────────────────────────────────────────────────────────────

export interface SessionParcoursInput {
  readonly session: {
    readonly statut: "planifiee" | "en_cours" | "realisee" | "annulee" | "reportee";
    readonly dateDebut: Date;
    readonly dateFin: Date;
    readonly formateurPrincipalId: string | null;
    readonly financementType: string | null;
    /** Filiation, pour un statut terminal. */
    readonly sessionReporteeNumero?: string | null;
    /** Identifiant de la même session de remplacement — pour le lien de la fiche. */
    readonly sessionReporteeId?: string | null;
    /** Session d'ESSAI (ADR 0061) : tous ses voyants sont « sans objet ». */
    readonly estTestInterne?: boolean;
  };
  /**
   * 🔴 QNC L12 — les traces lues par le chargeur (`charger-traces-voyants.ts`).
   * Facultatif : sans lui, les quatorze voyants sont « non évalués » — jamais verts.
   */
  readonly traces?: TracesVoyants;
  /** Pièces de la session, telles que le hub les charge. */
  readonly documents: ReadonlyArray<{
    readonly id: string;
    readonly type: string;
    readonly numero: string;
    readonly createdAt: Date;
    readonly annuleeAt: Date | null;
    /**
     * Numéro de la pièce qui remplace celle-ci, `null` sinon. REQUIS : une
     * convention remplacée ne se signe plus, la fiche ne l'offre plus.
     */
    readonly remplaceeParNumero: string | null;
    readonly traineeId?: string | null;
  }>;
  /** Signatures apposées, par `documentGenereId`. Révoquées déjà exclues. */
  readonly signaturesParPiece: ReadonlyMap<string, ReadonlyArray<{ readonly partie: string }>>;
  readonly inscriptions: ReadonlyArray<{
    readonly id: string;
    readonly statut: string;
    /**
     * Override du payeur pour CE participant (R-INTER). `null` = pas d'override,
     * l'inscription relève du financement de la session.
     *
     * REQUIS, délibérément : un appelant qui l'omettrait ferait retomber chaque
     * inscription sur la session, c'est-à-dire exactement la lecture « session
     * seule » qui écrivait « aucun financeur tiers » à tort (F1). Le compilateur
     * refuse désormais cet oubli.
     */
    readonly financementType: string | null;
    readonly emargementSigneAt: Date | null;
    readonly convocationEnvoyeeAt: Date | null;
    readonly questionnaires: ReadonlyArray<{
      /** Identifiant, pour offrir la relance directe depuis la checklist. */
      readonly id?: string;
      readonly type: string;
      readonly envoyeAt: Date | null;
      readonly reponduAt: Date | null;
    }>;
    readonly evaluationFinaleAt: Date | null;
    /** Accès portail vivant — 🔴 GLOBAL au stagiaire, pas scopé session. */
    readonly aUnAccesPortail: boolean;
    /**
     * La pièce désignée par `enrollment.attestationDocumentId`, `null` si la
     * colonne est vide ou si la pièce n'existe plus.
     *
     * 🔴 REQUIS (ADR 0060) : l'étape « attestation » comptait les attestations
     * de la session, si bien que deux attestations pour A et aucune pour B
     * cochaient l'étape. Elle rapproche désormais inscription par inscription,
     * avec le prédicat du verrou — un appelant qui oublierait ce champ ne
     * compilerait pas.
     */
    readonly attestation: {
      readonly type: string;
      readonly annuleeAt: Date | null;
      readonly createdAt: Date;
    } | null;
    /** Stagiaire de l'inscription — pour le geste direct « générer un accès portail ». */
    readonly traineeId?: string;
    /** « Prénom Nom », pour nommer le destinataire d'un geste direct. */
    readonly stagiaire?: string;
  }>;
  /** Nombre de jetons d'émargement encore vivants pour la session. */
  readonly liensEmargementActifs: number;
  /**
   * Fabrication du premier lien NON RÉVOQUÉ, même expiré. C'est lui qui dit
   * que l'étape a eu lieu : les jetons vivants disparaissent 48 h après la
   * session. Facultatif pour les appelants qui ne le chargent pas.
   */
  readonly premierLienEmargementLe?: Date | null;
  /** Nombre de journées de présence confirmées. */
  readonly creneauxEmargement: number;
  /**
   * Contresignature du FORMATEUR, au grain de la demi-journée (2026-09-15).
   *
   * Calculé par `bilanContresignature` — la MÊME mesure que la demande envoyée
   * au formateur. `signees` : demi-journées terminées portant au moins une
   * signature de stagiaire ; `aContresigner` : celles qu'aucun formateur n'a
   * contresignées.
   */
  readonly contresignature: {
    readonly signees: number;
    readonly aContresigner: number;
    /**
     * Relecture #1096 — demi-journées à contresigner sans AUCUN formateur
     * membre à qui le demander : la demande ne peut pas partir, la fiche le dit.
     */
    readonly sansDestinataire: number;
    /** Détail par formateur désigné — l'accueil de chaque formateur le lit. */
    readonly parFormateur: ReadonlyMap<
      string,
      { readonly signees: number; readonly aContresigner: number }
    >;
  };
  readonly maintenant: Date;
}

// ─────────────────────────────────────────────────────────────────────────────
// La sortie
// ─────────────────────────────────────────────────────────────────────────────

export type EtapeCle =
  | "formateur_assigne"
  | "convention_generee"
  | "convention_signee"
  | "convention_contresignee"
  | "positionnement_envoye"
  | "positionnement_repondu"
  | "convocation_envoyee"
  | "creneaux_emargement"
  | "liens_signature_emis"
  | "emargement_signe"
  | "contresignature_formateur"
  | "evaluation_finale"
  | "attestation"
  | "acces_portail"
  | "satisfaction_chaud"
  | "satisfaction_froid";

export interface EtapeParcours {
  readonly cle: EtapeCle;
  readonly libelle: string;
  readonly etat: EtatEtape;
  /** Phrase rendue à l'écran. L'état est dans le TEXTE (WCAG 1.4.1). */
  readonly mention: string;
  /** Le geste ET l'acteur — « qui fait quoi », jamais implicite. */
  readonly geste: string;
  /** « n/m » quand l'étape se compte par stagiaire. */
  readonly avancement?: { readonly fait: number; readonly total: number };
  /** Mise en garde propre à l'étape, quand il y en a une. */
  readonly avertissement?: string;
  /**
   * Pourquoi cette étape n'a AUCUNE borne de rattrapage — donc pourquoi elle ne
   * peut jamais devenir `hors_delai`.
   *
   * 🔴 Trouvé le 2026-08-17 en auditant le Lot 5. Quatre étapes déclaraient
   * `borne: null`, et `calculerEtat` rend alors `rattrapable` **pour toujours** :
   * elles ne peuvent MATHÉMATIQUEMENT pas atteindre l'état terminal.
   *
   * C'est délibéré pour les quatre — évaluer ou attester en retard laisse un
   * écart de date, pas une impossibilité, et les déclarer « hors délai » ferait
   * RENONCER. Mais le code ne distinguait pas ce choix d'un oubli : **une borne
   * oubliée ressemble exactement à une borne volontairement absente**. C'est le
   * même défaut que `resolutionAuto: false` sans motif, corrigé ce matin au
   * catalogue d'alertes — et corrigé ici de la même façon, au niveau du TYPE.
   */
  readonly motifSansBorne?: string;
  /** La phase de la fiche où l'étape se joue (onglet « Préparer », « Le jour J », « Après »). */
  readonly phase: PhaseEtape;
  /**
   * OÙ poser le geste — la section qui porte le bouton, sur la fiche OU sur la
   * sous-page qui le porte. `hrefEtape` (cible-etape.ts) en fait un lien qui y
   * mène en UN clic.
   *
   * 🔴 Défaut vécu le 2026-09-04, par Will lui-même : « je n'ai pas trouvé le
   * bouton pour contresigner ». Le suivi DÉCRIVAIT le geste — « bloc
   * Signatures, "Contresigner" » — avec deux noms absents de l'écran. Puis,
   * audit UX du 30/09/2026 : sept étapes menaient à « #sous-pages », un bloc
   * de quatre liens, et il fallait encore choisir la bonne sous-page puis y
   * chercher le bouton. La cible nomme désormais la sous-page ET la section.
   *
   * Toujours présente : chaque étape a un lieu, même quand le geste appartient
   * à un tiers (on y LIT alors l'état, et on y relance).
   */
  readonly cible: CibleEtape;
  /**
   * Le geste SIMPLE qu'on peut poser directement depuis la checklist —
   * relancer, générer un accès. Jamais un acte habilité (contresigner,
   * attester) : ceux-là mènent au panneau, sans rien déclencher.
   */
  readonly gesteDirect?: GesteDirect;
}

export type PhaseEtape = "preparer" | "jour_j" | "apres";

export type SousPageSession = "emargement" | "evaluations" | "financement" | "kit";

export interface CibleEtape {
  /** Absente = la fiche de session elle-même. */
  readonly sousPage?: SousPageSession;
  /** Fragment d'URL, SANS le « # ». Doit exister comme `id` dans la page ciblée. */
  readonly fragment: string;
  /** Ce qu'on lit sur le lien — nomme le BLOC tel qu'il s'affiche. */
  readonly libelle: string;
}

/**
 * Gestes directs — les SEULS que la checklist déclenche elle-même. Chacun
 * appelle une Server Action existante, classée OUVERTE au registre du verrou
 * (ADR 0060) : ils restent possibles sur un dossier clos.
 */
export type GesteDirect =
  | {
      readonly type: "relancer_questionnaire";
      readonly cibles: ReadonlyArray<{
        readonly questionnaireId: string;
        readonly destinataire: string;
      }>;
    }
  | {
      readonly type: "relancer_signature";
      readonly documentGenereId: string;
      readonly partie: PartieSignataire;
      readonly numero: string;
    }
  | {
      readonly type: "generer_acces_portail";
      readonly cibles: ReadonlyArray<{ readonly traineeId: string; readonly destinataire: string }>;
    };

export interface Parcours {
  readonly etapes: ReadonlyArray<EtapeParcours>;
  readonly pire: EtatEtape;
  /** n/N étapes acquittées — les `sans_objet` ne comptent dans aucun des deux. */
  readonly avancement: { readonly fait: number; readonly total: number };
  /**
   * Statut terminal (annulée / reportée) : la checklist se REPLIE, avec sa
   * filiation. Dérouler seize étapes sur une session annulée demanderait des
   * gestes que plus personne ne doit poser.
   */
  readonly repliee: RepliParcours | null;
  /** 🔴 QNC L12 — les voyants des indicateurs, un par trace réelle (jamais vert par défaut). */
  readonly voyants: ReadonlyArray<Voyant>;
}

/** Le repli d'un statut terminal. */
export interface RepliParcours {
  /** « Session annulée », « Session reportée vers AXI-SESS-… » — accentué, rendu tel quel. */
  readonly motif: string;
  /**
   * Numéro de la session de remplacement d'une session REPORTÉE, `null` sinon.
   * Le bandeau d'état du dossier dit déjà « annulée » / « reportée » ; la
   * fiche n'ajoute que CE qu'il ne dit pas : vers quelle session.
   */
  readonly remplacement: string | null;
  /** Identifiant de cette session de remplacement (lien vers sa fiche), `null` sinon. */
  readonly remplacementId: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Jalons
// ─────────────────────────────────────────────────────────────────────────────

const MS_JOUR = 24 * 60 * 60 * 1000;

/** Les pièces qui font « la convention » d'une session, quelle qu'en soit la forme. */
export const TYPES_CONVENTION = ["convention", "convention_tripartite", "contrat"] as const;

const avant = (d: Date, jours: number): Date => new Date(d.getTime() - jours * MS_JOUR);
const apres = (d: Date, jours: number): Date => new Date(d.getTime() + jours * MS_JOUR);

/**
 * Les pièces vivantes d'un type — annulées exclues.
 *
 * 🔴 Prédicat emprunté à `dossier-session.ts` : une pièce annulée au registre
 * n'atteste plus rien. La compter ferait afficher « convention générée » sur un
 * dossier dont la seule convention a été annulée — c'est arrivé sur
 * `AXI-DOC-2026-003`.
 */
function piecesVivantes(
  documents: SessionParcoursInput["documents"],
  ...types: string[]
): SessionParcoursInput["documents"] {
  return documents.filter((d) => types.includes(d.type) && d.annuleeAt === null);
}

/**
 * La pièce contractuelle est-elle signée par TOUTES les parties de son circuit ?
 *
 * 🔴 `partiesRequisesPour` est le SSOT (dix circuits). Recompter à la main ici
 * ferait diverger les deux listes, et une convention passerait « signée » à
 * deux signatures sur trois — sans que l'organisme ait contresigné. Rien ne
 * planterait ; l'écran mentirait.
 */
/** La partie ORGANISME du circuit — celle qui contresigne, toujours en dernier. */
const PARTIE_ORGANISME = "axionia";

/**
 * Les parties APPOSÉES sur une pièce.
 */
function partiesApposees(
  piece: { readonly id: string },
  signaturesParPiece: SessionParcoursInput["signaturesParPiece"],
): ReadonlySet<string> {
  return new Set((signaturesParPiece.get(piece.id) ?? []).map((s) => s.partie));
}

/**
 * TOUTES les parties externes requises ont-elles signé ?
 *
 * 🔴 On interroge `partiesRequisesPour` — le SSOT des dix circuits — et on en
 * retire l'organisme. On ne compte PAS « au moins une signature qui n'est pas la
 * nôtre » : sur une convention TRIPARTITE, dont le circuit exige
 * `["client", "financeur", "axionia"]`, cette approximation passerait au vert
 * sur la seule signature du financeur, le client n'ayant rien signé.
 *
 * ⚠️ Recompter les parties ici les ferait diverger du SSOT au premier circuit
 * ajouté — c'est l'avertissement que portait déjà l'ancienne version, et qui
 * reste vrai après la scission.
 */
function signeeParToutesLesPartiesExternes(
  piece: { readonly id: string; readonly type: string },
  signaturesParPiece: SessionParcoursInput["signaturesParPiece"],
): boolean {
  const requises = partiesRequisesPour(piece.type);
  if (requises === null || requises.length === 0) return false;
  const externes = requises.filter((p) => p !== PARTIE_ORGANISME);
  // Un circuit UNILATÉRAL (autorisation d'image : une seule partie, et c'est
  // le tiers) n'a pas d'organisme à retirer — mais il n'a pas non plus de
  // contreseing, et cette fonction ne le rencontre pas pour une convention.
  if (externes.length === 0) return false;
  const apposees = partiesApposees(piece, signaturesParPiece);
  return externes.every((p) => apposees.has(p));
}

/** L'organisme a-t-il contresigné ? */
function contresigneeParOrganisme(
  piece: { readonly id: string },
  signaturesParPiece: SessionParcoursInput["signaturesParPiece"],
): boolean {
  return partiesApposees(piece, signaturesParPiece).has(PARTIE_ORGANISME);
}

// ─────────────────────────────────────────────────────────────────────────────
// Le parcours
// ─────────────────────────────────────────────────────────────────────────────

export function construireParcours(input: SessionParcoursInput): Parcours {
  const { session, documents, signaturesParPiece, inscriptions, maintenant } = input;

  // Statut terminal : on replie, on ne déroule pas.
  if (session.statut === "annulee" || session.statut === "reportee") {
    const remplacement =
      session.statut === "reportee" && session.sessionReporteeNumero
        ? session.sessionReporteeNumero
        : null;
    // 🔴 Relecture L3 — le motif écrivait le code du statut (« Session
    // annulee »), sans accent, à l'écran.
    const statut = session.statut === "annulee" ? "annulée" : "reportée";
    return {
      etapes: [],
      pire: "sans_objet",
      avancement: { fait: 0, total: 0 },
      repliee: {
        motif: `Session ${statut}${remplacement !== null ? ` vers ${remplacement}` : ""}`,
        remplacement,
        remplacementId: remplacement !== null ? (session.sessionReporteeId ?? null) : null,
      },
      // Une session annulée ou reportée ne porte plus de voyant.
      voyants: [],
    };
  }

  const debut = session.dateDebut;
  const fin = session.dateFin;
  const actives = inscriptions.filter((e) => e.statut === "planifiee" || e.statut === "presente");
  const n = actives.length;

  const etapes: EtapeParcours[] = [];

  // ── 1. Formateur assigné ──────────────────────────────────────────────────
  etapes.push(
    etape({
      cle: "formateur_assigne",
      phase: "preparer",
      cible: { fragment: "formateur", libelle: "bloc Formateur principal" },
      libelle: "Formateur assigné",
      fait: session.formateurPrincipalId !== null,
      faitLe: null,
      echeance: avant(debut, 5),
      borne: debut,
      maintenant,
      geste: "Vous choisissez le formateur, puis « Assigner » (ind. 17).",
    }),
  );

  // ── 2. Convention générée ─────────────────────────────────────────────────
  // Même définition que le bloc des signatures de la fiche (`piecesSignables`) : ni annulée, ni
  // remplacée. Sinon le lien « signature des pièces » mènerait à un bloc absent.
  const conventions = piecesVivantes(documents, ...TYPES_CONVENTION).filter(
    (d) => d.remplaceeParNumero === null,
  );
  const doublonActif = conventions.length > 1;
  etapes.push(
    etape({
      cle: "convention_generee",
      phase: "preparer",
      cible: CIBLE_DOCUMENTS,
      libelle: "Convention générée",
      fait: conventions.length > 0,
      faitLe: conventions[0]?.createdAt ?? null,
      echeance: avant(debut, 10),
      borne: debut,
      maintenant,
      geste:
        "Vous : « Générer : Convention de formation » (contrat pour un particulier, tripartite " +
        "si l'OPCO signe). Produire n'engage rien.",
      // 🔴 Deux conventions actives = deux pièces opposables sur le même
      // dossier. L'écran ne peut pas choisir laquelle fait foi ; l'humain doit
      // annuler l'ancienne AU REGISTRE, pas la supprimer.
      ...(doublonActif
        ? {
            avertissement: `${conventions.length} pièces contractuelles actives (${conventions
              .map((c) => c.numero)
              .join(", ")}) — annuler l'ancienne au registre.`,
          }
        : {}),
    }),
  );

  // ── 3. Convention signée — TOUTES les parties ─────────────────────────────
  // 🔴 DEUX ACTES, DEUX LIGNES — Lot 3sexies.
  //
  // Une seule étape « Convention signée par toutes les parties » confondait
  // deux gestes qui n'ont ni le même auteur, ni le même délai, ni le même
  // moyen d'action :
  //
  //   · le CLIENT signe par son lien — on ne peut que relancer ;
  //   · l'ORGANISME contresigne — c'est NOUS, et rien ne l'empêche.
  //
  // Confondues, la ligne restait rouge sans dire laquelle des deux manquait.
  // Or le geste diffère du tout au tout : relancer un tiers, ou cliquer
  // soi-même. La contresignature oubliée était invisible, alors que c'est la
  // seule des deux qui ne dépend de personne d'autre.
  //
  // ⚠️ La clé `convention_signee` est CONSERVÉE : elle est lue ailleurs
  // (`echeances-service`), et la renommer aurait cassé ces lecteurs en
  // silence. Ce qui change, c'est ce qu'elle mesure — la signature du client,
  // désormais nommée telle quelle.
  const conventionSigneeClient = conventions.some((c) =>
    signeeParToutesLesPartiesExternes(c, signaturesParPiece),
  );
  const conventionContresignee = conventions.some((c) =>
    contresigneeParOrganisme(c, signaturesParPiece),
  );
  // 🔴 Relecture L3 — le bloc « Signature des pièces contractuelles » n'est
  // rendu QUE s'il existe une pièce contractuelle vivante (`piecesSignables`
  // de la fiche). Sans convention — jamais générée, ou annulée —, viser
  // `#signature-pieces` faisait un lien mort : on mène alors au bloc
  // Documents, toujours rendu, où la convention se génère.
  const cibleSignature = conventions.length > 0 ? CIBLE_SIGNATURE_PIECES : CIBLE_DOCUMENTS;
  etapes.push(
    etape({
      cle: "convention_signee",
      phase: "preparer",
      cible: cibleSignature,
      libelle: "Convention signée par le client",
      fait: conventionSigneeClient,
      faitLe: null,
      echeance: avant(debut, 3),
      borne: debut,
      maintenant,
      geste: "Le client signe par son lien. Sans réponse : relancer, ou réémettre le lien.",
      ...siDefini("gesteDirect", relanceSignatureClient(conventions, signaturesParPiece)),
    }),
  );

  etapes.push(
    etape({
      cle: "convention_contresignee",
      phase: "preparer",
      cible: cibleSignature,
      libelle: "Convention contresignée par l'organisme",
      // ⚠️ On ne coche PAS sur `conventionComplete` : une convention où seul
      // l'organisme aurait signé passerait alors pour contresignée à bon
      // droit — ce qu'elle est —, mais l'inverse aussi serait vrai si l'on
      // s'appuyait sur la complétude. Les deux lignes se mesurent séparément,
      // c'est tout l'intérêt de les séparer.
      fait: conventionContresignee,
      faitLe: null,
      echeance: avant(debut, 3),
      borne: debut,
      maintenant,
      geste:
        "Vous signez pour l'organisme (« Signer pour l'organisme ») : acte HABILITÉ, jamais " +
        "automatique. Rien d'extérieur ne le retient.",
      ...(conventionSigneeClient && !conventionContresignee
        ? {
            avertissement:
              "Le client a signé, PAS nous. C'est le seul geste des deux qui ne dépend de personne d'autre.",
          }
        : {}),
      ...(!conventionSigneeClient && conventionContresignee
        ? {
            avertissement:
              "Contresignée avant que le client ait signé : vérifier le circuit, l'organisme signe en DERNIER.",
          }
        : {}),
    }),
  );

  // ── 4-5. Positionnement — par stagiaire ───────────────────────────────────
  const posEnvoyes = actives.filter((e) =>
    e.questionnaires.some((q) => q.type === "positionnement" && q.envoyeAt !== null),
  ).length;
  const posRepondus = actives.filter((e) =>
    e.questionnaires.some((q) => q.type === "positionnement" && q.reponduAt !== null),
  ).length;
  etapes.push(
    etape({
      cle: "positionnement_envoye",
      phase: "preparer",
      cible: CIBLE_QUESTIONNAIRES,
      libelle: "Questionnaire de positionnement envoyé",
      fait: n > 0 && posEnvoyes === n,
      faitLe: null,
      echeance: avant(debut, 7),
      borne: debut,
      maintenant,
      avancement: { fait: posEnvoyes, total: n },
      geste:
        "Vous : « Générer les questionnaires de la session », puis « Envoyer au stagiaire » " +
        "(ind. 8).",
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
    etape({
      cle: "positionnement_repondu",
      phase: "preparer",
      cible: CIBLE_QUESTIONNAIRES,
      libelle: "Positionnement répondu",
      fait: n > 0 && posRepondus === n,
      faitLe: null,
      echeance: avant(debut, 2),
      // 🔴 Un positionnement se recueille AVANT la formation : répondu après le
      // début, il ne positionne plus rien. C'est le défaut constaté sur le
      // premier dossier réel.
      borne: debut,
      maintenant,
      avancement: { fait: posRepondus, total: n },
      geste: "Le stagiaire répond. Action possible ici : RELANCER — pas répondre à sa place.",
      ...siDefini("gesteDirect", relancesQuestionnaire(actives, "positionnement")),
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
  );

  // ── 6. Convocation — la dérivation qui peut ne pas aboutir ────────────────
  const convoquees = actives.filter((e) => e.convocationEnvoyeeAt !== null).length;
  const etatConvocation = convocation({
    total: n,
    envoyees: convoquees,
    echeance: avant(debut, 5),
    borne: debut,
    maintenant,
  });
  etapes.push({
    cle: "convocation_envoyee",
    phase: "preparer",
    // Le secours manuel (générer la convocation d'un stagiaire) vit dans le
    // bloc Documents, volet « Par stagiaire ».
    cible: { fragment: "par-stagiaire", libelle: "bloc Documents → Par stagiaire" },
    libelle: "Convocation envoyée",
    ...etatConvocation,
    geste:
      "Automatique — le planificateur J-5, puis rattrapage tant que la colonne d'état est nulle (ind. 9).",
    avancement: { fait: convoquees, total: n },
    // 🔴 `indetermine` n'est PAS terminal, et ne doit pas l'être : il dit qu'on
    // ne sait pas, et seul un humain peut lever le doute en allant vérifier les
    // envois. L'étape peut donc y rester indéfiniment — c'est voulu, et il faut
    // le DIRE, sinon cela ressemble à une borne oubliée.
    ...(etatConvocation.etat === "indetermine"
      ? {
          motifSansBorne:
            "L'état « rattachement non établi » ne se résout pas avec le temps : `EmailLog` n'a aucun lien vers une session, et seule une vérification humaine des envois peut trancher. Une borne le ferait basculer en « hors délai », ce qui affirmerait un manquement qu'on n'a pas constaté.",
        }
      : {}),
  });

  // ── 7. Créneaux d'émargement ──────────────────────────────────────────────
  etapes.push(
    etape({
      cle: "creneaux_emargement",
      phase: "preparer",
      cible: {
        sousPage: "emargement",
        fragment: "journees",
        libelle: "Émargement → Journées réellement animées",
      },
      libelle: "Journées de présence confirmées",
      fait: input.creneauxEmargement > 0,
      faitLe: null,
      echeance: avant(debut, 1),
      borne: debut,
      maintenant,
      geste:
        "Vous : « Confirmer ces journées ». Sans elles, aucun lien d'émargement n'est émissible.",
    }),
  );

  // ── 8. Liens de signature émis ────────────────────────────────────────────
  etapes.push(
    etape({
      cle: "liens_signature_emis",
      phase: "preparer",
      cible: {
        sousPage: "emargement",
        fragment: "liens",
        libelle: "Émargement → Liens de signature",
      },
      // 🔴 2026-09-05 — ce libellé disait « émis », mot qui se lit « envoyés ».
      // Le voyant ne mesure QUE la fabrication : `liensEmargementActifs` compte
      // des jetons vivants, et `emettreLiensSessionAction` ne contient aucun
      // `enqueueEmail`. Le voyant passait donc au vert sans qu'aucun e-mail ne
      // parte — un état lu en base présenté comme la preuve d'une livraison.
      // C'est la même famille que le défaut documenté en tête de
      // `transmission-exemplaire.ts`.
      libelle: "Liens d'émargement fabriqués",
      fait: input.liensEmargementActifs > 0 || (input.premierLienEmargementLe ?? null) !== null,
      faitLe: input.premierLienEmargementLe ?? null,
      echeance: avant(debut, 1),
      // Les jetons expirent 48 h après la fin : au-delà, plus rien à émettre.
      borne: apres(fin, 2),
      maintenant,
      // 🔴 2026-09-15 — ce geste disait « Manuel — « Émettre les liens », ou
      // joints au rappel J-7 ». Une session réservée moins de sept jours avant
      // n'a jamais de rappel J-7 : lu au pied de la lettre, les liens ne
      // partaient jamais seuls — et sur AXI-SESS-2026-001 ils sont partis à la
      // main, le lendemain de la formation. Ils partent désormais seuls, à
      // chaque stagiaire qui n'en a pas (`liens-emargement-j0`, maille de
      // l'inscription) : le texte dit quand.
      geste:
        "Automatique — joint au rappel J-7 ou au rappel de la veille quand les journées sont " +
        "confirmées à temps ; sinon envoyé le jour même, au passage horaire, à chaque stagiaire " +
        "qui n'a pas encore son lien. « Envoyer les liens par e-mail » reste le renvoi manuel.",
      // 🔴 Une réémission RÉVOQUE la précédente (index unique partiel) : le QR
      // déjà imprimé ou déjà distribué devient mort.
      avertissement:
        "Fabriquer un lien ne l'ENVOIE pas : « Émettre les liens » crée les jetons et affiche " +
        "les QR à l'écran, sans expédier le moindre message. L'envoi automatique ne remplace " +
        "jamais un lien déjà envoyé, déjà ouvert, ou fabriqué aujourd'hui ; il remplace un lien " +
        "fabriqué un autre jour et jamais ouvert — un QR imprimé la veille cesse alors de " +
        "fonctionner. Réémettre à la main révoque aussi les liens en circulation.",
    }),
  );

  // ── 9. Émargement signé — par stagiaire ───────────────────────────────────
  const emarges = actives.filter((e) => e.emargementSigneAt !== null).length;
  etapes.push(
    etape({
      cle: "emargement_signe",
      phase: "jour_j",
      cible: {
        sousPage: "emargement",
        fragment: "feuille",
        libelle: "Émargement → Feuille d'émargement présentiel",
      },
      libelle: "Émargement signé",
      fait: n > 0 && emarges === n,
      faitLe: null,
      echeance: fin,
      borne: apres(fin, 2),
      maintenant,
      avancement: { fait: emarges, total: n },
      geste: "Le stagiaire signe, en salle ou par son lien. Le formateur dispose du mode groupe.",
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
  );

  // ── 9 bis. Contresignature du formateur ────────────────────────────────────
  // 🔴 2026-09-15 — AXI-SESS-2026-001 : la stagiaire a signé, aucune
  // contresignature n'a été recueillie, et AUCUNE surface ne le disait. Non
  // bloquante pour l'attestation (décision de Will) : l'étape ne retient rien,
  // elle rend le manque VISIBLE tant qu'il dure — ici, et dans l'accueil du
  // formateur, qui lit la même étape.
  const { signees, aContresigner, sansDestinataire } = input.contresignature;
  // Le financeur RÉEL de cette session, et ce qu'il attend. Même module que
  // l'écran d'émargement et que le dossier d'audit — trois surfaces, un libellé.
  //
  // ⚠️ `input.inscriptions`, PAS `actives` : il n'existe pas de statut « annulée ».
  // Hors `planifiee`/`presente`, il reste `abandon` et `exclu` — et un inscrit
  // en abandon a signé des demi-journées que son OPCO règle au prorata. Filtrer
  // sur `actives` le ferait disparaître, et une session `direct` dont le seul
  // tiers a abandonné écrirait « aucun financeur tiers » : une fausse absence.
  // Lire toutes les inscriptions ne peut qu'AJOUTER un financeur, jamais en ôter.
  const attenteFinanceur = attenteContresignature({
    session: input.session.financementType as FinancementSession | null,
    parInscription: input.inscriptions.map((i) => i.financementType as FinancementSession | null),
  });
  etapes.push(
    etape({
      cle: "contresignature_formateur",
      phase: "apres",
      cible: {
        sousPage: "emargement",
        fragment: "contresignature",
        libelle: "Émargement → Contresignature du formateur",
      },
      libelle: "Émargement contresigné par le formateur",
      fait: signees > 0 && aContresigner === 0,
      faitLe: null,
      // La demande part le soir de chaque journée signée : au lendemain de la
      // fin de session, un manque n'est plus une contresignature « en cours ».
      echeance: apres(fin, 1),
      borne: {
        sansBorne:
          "Contresigner tard laisse un écart de DATE, visible sur la feuille, pas une impossibilité : la contresignature reste possible et c'est elle que les financeurs demandent. La déclarer « hors délai » ferait renoncer à la réclamer.",
      },
      maintenant,
      avancement: { fait: signees - aContresigner, total: signees },
      geste:
        "Automatique — la demande part au formateur par e-mail le soir de chaque journée signée " +
        "(une par journée, deux rappels au plus, jamais entre 21 h et 8 h) et s'affiche dans son " +
        "espace. La signature, elle, reste la sienne : personne ne signe à sa place.",
      sansObjetSi: signees === 0,
      motifSansObjet: "Aucune demi-journée terminée ne porte encore de signature de stagiaire",
      ...(aContresigner > 0
        ? {
            avertissement:
              `${aContresigner} demi-journée${aContresigner > 1 ? "s" : ""} signée${aContresigner > 1 ? "s" : ""} par des stagiaires sans contresignature du formateur. ` +
              // 🔴 Ce texte disait « les OPCO la demandent » QUEL QUE SOIT le
              // financement. Sur un dossier payé par le client — le cas le plus
              // courant — il invoquait un financeur inexistant ; sur un dossier
              // CPF ou France Travail, il nommait le mauvais. Le libellé vient
              // désormais du module pur, qui connaît le financeur RÉEL et dit
              // la vérité sur le statut de la pièce : contractuelle, variable,
              // à confirmer — jamais « obligatoire ».
              //
              // ⛔ On change ce que l'étape DIT, pas ce qu'elle empêche : elle
              // n'empêche rien, et ne doit rien empêcher (décision du 25/08/2026).
              `Non bloquant pour l'attestation : relancez-le si les rappels n'ont rien donné. ${attenteFinanceur.pourquoi}` +
              // 🔴 Relecture #1096 — ce manque-là ne se rattrape par AUCUN
              // rappel : il n'existait que dans un `console.error` du worker.
              (sansDestinataire > 0
                ? ` ${sansDestinataire} d'entre elles n'ont aucun formateur membre de la session à qui ` +
                  "demander : aucune demande ne part. Affectez la journée à un formateur de la session."
                : ""),
          }
        : {}),
    }),
  );

  // ── 10. Évaluation finale des acquis ──────────────────────────────────────
  const evalues = actives.filter((e) => e.evaluationFinaleAt !== null).length;
  etapes.push(
    etape({
      cle: "evaluation_finale",
      phase: "apres",
      cible: cibleEvaluations(
        actives.find((e) => e.evaluationFinaleAt === null) ?? actives[0],
        "Évaluations → le stagiaire à évaluer",
      ),
      libelle: "Évaluation finale des acquis",
      fait: n > 0 && evalues === n,
      faitLe: null,
      echeance: apres(fin, 2),
      borne: {
        sansBorne:
          "Évaluer en retard laisse un écart de DATE, pas une impossibilité : l'évaluation reste valable et l'indicateur 11 reste atteignable. La déclarer « hors délai » ferait renoncer à un geste encore utile.",
      },
      maintenant,
      avancement: { fait: evalues, total: n },
      geste: "Le formateur évalue ; la VALIDATION est un acte habilité (ind. 11).",
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
  );

  // ── 11. Attestation — PAR INSCRIPTION ───────────────────────────────────
  // 🔴 ADR 0060 — ce bloc COMPTAIT les attestations vivantes de la session et
  // les comparait au nombre d'inscrits : deux attestations pour A (une émise,
  // une rectifiée) et aucune pour B cochaient l'étape, alors que B n'avait
  // rien. Le rapprochement se fait désormais inscription par inscription, par
  // `attestationDocumentId`, avec le prédicat UNIQUE du verrou du dossier —
  // l'étape et le verrou ne peuvent plus se contredire.
  const manquantsAttestation = manquantsPourClore({
    statut: "realisee",
    realiseeLe: null,
    evenements: [],
    maintenant,
    inscriptions: actives.map((e) => ({
      id: e.id,
      statut: e.statut,
      stagiaire: e.stagiaire ?? e.id,
      sortieAt: null,
      attestation: e.attestation,
      // Seules les conditions d'ATTESTATION comptent ici : l'émargement
      // encore ouvert est l'affaire de l'étape « Émargement signé ».
      jetonEmargementValideJusquA: null,
    })),
  });
  const sansAttestation = new Set(manquantsAttestation.map((m) => m.enrollmentId));
  const attestees = actives.filter((e) => !sansAttestation.has(e.id));
  const datesAttestation = attestees
    .map((e) => e.attestation?.createdAt ?? null)
    .filter((x): x is Date => x !== null);
  // 🔴 Le défaut du dossier n°1 : une attestation ÉMISE AVANT l'évaluation.
  // Elle atteste alors d'acquis que personne n'a constatés.
  const attestationAvantEvaluation =
    datesAttestation.length > 0 &&
    evalues < n &&
    datesAttestation.some((a) => a.getTime() >= fin.getTime());
  etapes.push(
    etape({
      cle: "attestation",
      phase: "apres",
      // L'acte habilité vit sur la sous-page Évaluations, dans le cadre du
      // stagiaire : on y MÈNE, on ne déclenche rien d'ici.
      cible: cibleEvaluations(
        actives.find((e) => sansAttestation.has(e.id)) ?? actives[0],
        "Évaluations → l'attestation du stagiaire",
      ),
      libelle: "Attestation de fin de formation",
      fait: n > 0 && sansAttestation.size === 0,
      faitLe:
        datesAttestation.length > 0
          ? new Date(Math.max(...datesAttestation.map((x) => x.getTime())))
          : null,
      echeance: apres(fin, 3),
      borne: {
        sansBorne:
          "Une attestation s'émet avec des semaines de retard et reste opposable — c'est un droit du stagiaire (L.6313-7). L'écart est porté par la mention, jamais par un refus.",
      },
      maintenant,
      avancement: { fait: attestees.length, total: n },
      geste: "Vous attestez pour l'organisme : acte HABILITÉ, jamais automatique.",
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
      ...(attestationAvantEvaluation
        ? {
            avertissement:
              "Attestation émise alors que l'évaluation finale n'est pas complète — elle atteste d'acquis non constatés.",
          }
        : {}),
    }),
  );

  // ── 12. Accès portail ─────────────────────────────────────────────────────
  const avecAcces = actives.filter((e) => e.aUnAccesPortail).length;
  etapes.push(
    etape({
      cle: "acces_portail",
      phase: "preparer",
      cible: { fragment: "stagiaires", libelle: "bloc Stagiaires" },
      libelle: "Accès à l'espace stagiaire",
      fait: n > 0 && avecAcces === n,
      faitLe: null,
      echeance: avant(debut, 5),
      borne: apres(fin, 30),
      maintenant,
      avancement: { fait: avecAcces, total: n },
      geste: "Automatique à la convocation ; « Générer un accès portail » en secours.",
      ...siDefini("gesteDirect", accesPortailAGenerer(actives)),
      // 🔴 L'accès est GLOBAL au stagiaire, pas scopé à cette session. Un
      // stagiaire inscrit à deux sessions a un seul accès, et les pièces y sont
      // dédupliquées par type : la convocation de l'une masque celle de l'autre.
      avertissement:
        "L'accès est global au stagiaire, pas propre à cette session : un stagiaire suivant deux formations n'en a qu'un.",
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
  );

  // ── 13-14. Satisfaction ───────────────────────────────────────────────────
  const chaud = actives.filter((e) =>
    e.questionnaires.some((q) => q.type === "satisfaction_chaud" && q.reponduAt !== null),
  ).length;
  const froid = actives.filter((e) =>
    e.questionnaires.some((q) => q.type === "satisfaction_froid" && q.reponduAt !== null),
  ).length;
  etapes.push(
    etape({
      cle: "satisfaction_chaud",
      phase: "jour_j",
      cible: CIBLE_QUESTIONNAIRES,
      libelle: "Satisfaction à chaud recueillie",
      fait: n > 0 && chaud === n,
      faitLe: null,
      echeance: apres(fin, 7),
      borne: {
        sansBorne:
          "Un retour à chaud recueilli tard vaut mieux qu'aucun retour : l'indicateur 30 compte les réponses, pas leur ponctualité.",
      },
      maintenant,
      avancement: { fait: chaud, total: n },
      geste: "Automatique J+1, relance J+3 et J+10. Action ici : relancer (ind. 30).",
      ...siDefini("gesteDirect", relancesQuestionnaire(actives, "satisfaction_chaud")),
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
    etape({
      cle: "satisfaction_froid",
      phase: "apres",
      cible: CIBLE_QUESTIONNAIRES,
      libelle: "Suivi à froid (J+30) recueilli",
      fait: n > 0 && froid === n,
      faitLe: null,
      echeance: apres(fin, 37),
      borne: {
        sansBorne:
          "Le suivi à froid reste utile longtemps après J+30. Le déclarer hors délai enverrait renoncer à un recueil encore possible — et c'est l'obligation la plus facilement oubliée du parcours.",
      },
      maintenant,
      avancement: { fait: froid, total: n },
      // ⚠️ Ce texte est RENDU À L'ÉCRAN (« À traiter » affiche `etape.geste`).
      // Le dépôt n'interdit plus l'emoji (Will, 2026-08-25), mais un
      // pictogramme ne doit jamais PORTER l'information ici : l'urgence
      // s'écrit en toutes lettres, sans quoi un lecteur d'écran l'annonce
      // « gros cercle rouge » au milieu de la phrase.
      geste: "Automatique J+30. Attention : recueilli AVANT J+30, il ne mesure pas le même objet.",
      ...siDefini("gesteDirect", relancesQuestionnaire(actives, "satisfaction_froid")),
      sansObjetSi: n === 0,
      motifSansObjet: "Aucune inscription active",
    }),
  );

  const comptees = etapes.filter((e) => e.etat !== "sans_objet");
  return {
    etapes,
    pire: pireEtat(etapes.map((e) => e.etat)),
    avancement: {
      fait: comptees.filter((e) => e.etat === "fait").length,
      total: comptees.length,
    },
    repliee: null,
    voyants: construireVoyants(input.traces, {
      dateDebut: session.dateDebut,
      dateFin: session.dateFin,
      estTestInterne: session.estTestInterne === true,
      maintenant,
    }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Cibles et gestes directs
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Le bloc qui porte les signatures des pièces — ses deux étapes y mènent
 * QUAND une pièce contractuelle vivante existe (le bloc n'est rendu qu'à cette
 * condition ; sinon elles mènent à `CIBLE_DOCUMENTS`).
 */
export const CIBLE_SIGNATURE_PIECES: CibleEtape = {
  fragment: "signature-pieces",
  libelle: "bloc Signature des pièces contractuelles",
};

/** Le bloc Documents de la fiche — toujours rendu. */
export const CIBLE_DOCUMENTS: CibleEtape = {
  fragment: "documents",
  libelle: "bloc Documents → Session",
};

const CIBLE_QUESTIONNAIRES: CibleEtape = {
  fragment: "questionnaires",
  libelle: "bloc Questionnaires",
};

type Inscription = SessionParcoursInput["inscriptions"][number];

/**
 * La sous-page Évaluations, au cadre du stagiaire visé (`insc-{id}`) — ou en
 * tête de liste quand il n'y a personne à viser.
 */
function cibleEvaluations(inscription: Inscription | undefined, libelle: string): CibleEtape {
  return {
    sousPage: "evaluations",
    fragment: inscription !== undefined ? `insc-${inscription.id}` : "evaluations-stagiaires",
    libelle,
  };
}

/** `{ [cle]: valeur }` si la valeur existe, `{}` sinon — pour un étalement optionnel. */
function siDefini<K extends string, V>(cle: K, valeur: V | undefined): { [P in K]?: V } {
  return (valeur === undefined ? {} : { [cle]: valeur }) as { [P in K]?: V };
}

/** Questionnaires envoyés et restés sans réponse : ce qu'on peut relancer. */
function relancesQuestionnaire(
  actives: ReadonlyArray<Inscription>,
  type: string,
): GesteDirect | undefined {
  const cibles = actives.flatMap((e) =>
    e.questionnaires
      .filter((q) => q.type === type && q.envoyeAt !== null && q.reponduAt === null)
      .flatMap((q) =>
        q.id !== undefined
          ? [{ questionnaireId: q.id, destinataire: e.stagiaire ?? "le stagiaire" }]
          : [],
      ),
  );
  return cibles.length > 0 ? { type: "relancer_questionnaire", cibles } : undefined;
}

/**
 * La première pièce contractuelle qu'une partie EXTÉRIEURE doit encore signer,
 * et laquelle — décidé par `partieARelancer`, le même module que « À traiter ».
 * `undefined` quand la prochaine signature est la nôtre : se relancer soi-même
 * n'a pas de sens, c'est l'étape suivante qui le dit.
 */
function relanceSignatureClient(
  conventions: SessionParcoursInput["documents"],
  signaturesParPiece: SessionParcoursInput["signaturesParPiece"],
): GesteDirect | undefined {
  for (const c of conventions) {
    if (signeeParToutesLesPartiesExternes(c, signaturesParPiece)) continue;
    const apposees = [...partiesApposees(c, signaturesParPiece)];
    const partie = partieARelancer(
      c.type,
      apposees.length > 0 ? "partielle" : "en_attente",
      apposees,
    );
    if (partie !== null) {
      return { type: "relancer_signature", documentGenereId: c.id, partie, numero: c.numero };
    }
  }
  return undefined;
}

/** Stagiaires sans accès vivant à leur espace : ceux à qui en générer un. */
function accesPortailAGenerer(actives: ReadonlyArray<Inscription>): GesteDirect | undefined {
  const cibles = actives.flatMap((e) =>
    !e.aUnAccesPortail && e.traineeId !== undefined
      ? [{ traineeId: e.traineeId, destinataire: e.stagiaire ?? "le stagiaire" }]
      : [],
  );
  return cibles.length > 0 ? { type: "generer_acces_portail", cibles } : undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Fabrique d'étape
// ─────────────────────────────────────────────────────────────────────────────

function etape(args: {
  cle: EtapeCle;
  libelle: string;
  fait: boolean;
  faitLe: Date | null;
  echeance: Date | null;
  /**
   * Date après laquelle le geste ne produit plus un dossier conforme, OU une
   * déclaration explicite d'absence de borne.
   *
   * 🔴 `Date | null` avant le 2026-08-17 : on ne pouvait pas distinguer « pas
   * de borne, et c'est voulu » de « borne oubliée ». Désormais l'absence se
   * DÉCLARE — le compilateur pose la question à celui qui ajoute une étape.
   */
  borne: Date | { readonly sansBorne: string };
  maintenant: Date;
  geste: string;
  avancement?: { fait: number; total: number };
  avertissement?: string;
  sansObjetSi?: boolean;
  motifSansObjet?: string;
  phase: PhaseEtape;
  /** Où poser le geste — cf. `EtapeParcours.cible`. */
  cible: CibleEtape;
  gesteDirect?: GesteDirect;
}): EtapeParcours {
  // Une borne DÉCLARÉE absente vaut `null` pour le calcul — mais son motif
  // survit jusqu'à l'écran, ce qui est toute la différence avec un oubli.
  const borneEffective = args.borne instanceof Date ? args.borne : null;
  const motifSansBorne = args.borne instanceof Date ? undefined : args.borne.sansBorne;

  const etat: EtatEtape = args.sansObjetSi
    ? "sans_objet"
    : calculerEtat({
        fait: args.fait,
        echeance: args.echeance,
        borneRattrapage: borneEffective,
        maintenant: args.maintenant,
      });
  return {
    cle: args.cle,
    libelle: args.libelle,
    etat,
    mention: mentionPour({
      etat,
      echeance: args.echeance,
      borneRattrapage: borneEffective,
      faitLe: args.faitLe,
      maintenant: args.maintenant,
      ...(args.motifSansObjet !== undefined ? { motifSansObjet: args.motifSansObjet } : {}),
    }),
    geste: args.geste,
    ...(args.avancement !== undefined ? { avancement: args.avancement } : {}),
    ...(args.avertissement !== undefined ? { avertissement: args.avertissement } : {}),
    ...(motifSansBorne !== undefined ? { motifSansBorne } : {}),
    phase: args.phase,
    cible: args.cible,
    ...(args.gesteDirect !== undefined ? { gesteDirect: args.gesteDirect } : {}),
  };
}

/**
 * La convocation, et le seul cas d'`indetermine` du parcours.
 *
 * 🔴 `EmailLog` n'a AUCUN lien vers une session : le `jobId` est le seul
 * rattachement. La colonne `Enrollment.convocationEnvoyeeAt` a été posée pour
 * cela — c'est un ÉTAT, pas une fenêtre de date, et c'est elle qui rend le cron
 * rattrapant. Mais si elle est nulle pour une session déjà commencée, on ne
 * peut pas conclure : l'envoi a pu avoir lieu avant que la colonne n'existe.
 *
 * Alors on dit qu'on ne sait pas. Un ✅ par défaut mentirait sur une obligation
 * réglementaire (ind. 9) ; un ✗ par défaut enverrait reconvoquer des stagiaires
 * déjà convoqués, la veille de leur formation.
 */
function convocation(args: {
  total: number;
  envoyees: number;
  echeance: Date;
  borne: Date;
  maintenant: Date;
}): { etat: EtatEtape; mention: string } {
  if (args.total === 0) {
    return {
      etat: "sans_objet",
      mention: mentionPour({
        etat: "sans_objet",
        echeance: null,
        borneRattrapage: null,
        faitLe: null,
        maintenant: args.maintenant,
        motifSansObjet: "Aucune inscription active",
      }),
    };
  }
  const complete = args.envoyees === args.total;
  const sessionCommencee = args.maintenant.getTime() >= args.borne.getTime();
  if (!complete && args.envoyees === 0 && sessionCommencee) {
    return {
      etat: "indetermine",
      mention: mentionPour({
        etat: "indetermine",
        echeance: args.echeance,
        borneRattrapage: args.borne,
        faitLe: null,
        maintenant: args.maintenant,
        motifIndetermine:
          "Rattachement non établi — aucune trace d'envoi sur une session déjà commencée. " +
          "Vérifier les envois à la main avant de reconvoquer.",
      }),
    };
  }
  const etat = calculerEtat({
    fait: complete,
    echeance: args.echeance,
    borneRattrapage: args.borne,
    maintenant: args.maintenant,
  });
  return {
    etat,
    mention: mentionPour({
      etat,
      echeance: args.echeance,
      borneRattrapage: args.borne,
      faitLe: null,
      maintenant: args.maintenant,
    }),
  };
}
