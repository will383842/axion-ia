/**
 * Tests — qualiopi-formation-crons-worker.ts (T17 CLUSTER 3).
 *
 * Couvre :
 *   - formationCronsHandler : dispatch par type (happy path + unknown type)
 *   - handleConvocationJ5   : convocation réglementaire J-5 (nouveau, off.9)
 *
 * Stratégie :
 *   - Mock @/lib/prisma pour éviter les appels DB réels.
 *   - Mock notifications-service pour vérifier les appels envoyerConvocation.
 *   - handleConvocationJ5 exporté via formationCronsHandler (pas directement).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { envoyerConfirmationsPresence } from "@/server/qualiopi/confirmation-presence/envois";
import {
  envoyerRappelsDemiJournee,
  etatInterrupteurPourCron,
} from "@/server/qualiopi/emargement/demi-journee/rappel";

// ─────────────────────────────────────────────────────────────────────────────
// Mocks
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainingSession: {
      findMany: vi.fn(),
    },
    enrollment: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    // Rattrapage questionnaires 2026-08-03 — marquage `envoyeAt` après envoi.
    // Relances 2026-08-04 — sélection des questionnaires dus (findMany).
    questionnaire: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      // Positionnement 2026-08-19 — la trace d'envoi et celle des relances sont
      // posées ligne à ligne (`update`), et l'écart ind. 8 est compté (`count`).
      update: vi.fn(),
      count: vi.fn(),
    },
    alerteSysteme: {
      findMany: vi.fn(),
    },
    // Recouvrement 2026-08-02 — réparation des échéances manquantes.
    factureFormation: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    relanceProposee: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    // Parcours vente 2026-08-05 — expiration des devis + relance J+3.
    devis: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

// 🔴 `D5-1-C1` (2026-08-20) — ces fonctions rendent désormais un BOOLÉEN :
// `true` = remis à la file, la trace peut être écrite ; `false` = rien n'est
// parti, l'appelant ne doit RIEN écrire.
//
// 🔑 Un `vi.fn()` nu rend `undefined`, que le nouveau contrat lit comme « non
// envoyé » — les crons cesseraient alors de poser leurs traces, et quatre tests
// rougissaient pour la FORME du mock, pas pour ce qu'ils vérifient. C'est le
// patron « un mock incomplet est un contrat rompu », payé une cinquième fois
// dans ce dépôt : on recopie la SIGNATURE, jamais le minimum qui passe.
vi.mock("@/server/qualiopi/notifications/notifications-service", () => ({
  envoyerConvocation: vi.fn(),
  envoyerPositionnement: vi.fn(async () => true),
  envoyerRappelJ7: vi.fn(async () => true),
  envoyerSatisfactionJ1: vi.fn(async () => true),
  envoyerSuiviJ30: vi.fn(async () => true),
  envoyerRelanceQuestionnaire: vi.fn(async () => true),
  envoyerEnqueteEntreprise: vi.fn(async () => true),
  notifierAlerteInterne: vi.fn(),
}));

// L5f (b) — le regroupement des copies a ses propres tests ; ici, son BRANCHEMENT.
const mockCopies = vi.fn(async (_m: Date) => ({ prepares: 0, erreurs: 0 }));
vi.mock("@/server/qualiopi/notifications/copies-convocation-entreprise", () => ({
  preparerCopiesConvocationEntreprise: (m: Date) => mockCopies(m),
}));

vi.mock("@/server/qualiopi/evaluations/attestation-service", () => ({
  // ⚠️ Le défaut par défaut compte. `vi.fn()` nu rend `undefined` ; depuis que
  // l'appelant LIT `{ resultat }`, un mock nu ferait tomber chaque appel dans le
  // `catch` — les tests resteraient verts en exerçant le chemin d'ERREUR au lieu
  // du nominal. Le mock rend donc la forme réelle du contrat.
  genererAttestationPourEnrollment: vi.fn(async () => ({
    resultat: "complete" as const,
    documentId: "doc-1",
  })),
}));

// Lot 8B — le certificat de réalisation créé à la fin de la formation.
const mockCertificatsAuto = vi.fn();
vi.mock("@/server/qualiopi/documents/certificat-auto", () => ({
  emettreCertificatsFinDeFormation: (...a: unknown[]) => mockCertificatsAuto(...a),
}));
vi.mock("@/server/qualiopi/indicateurs/service", () => ({
  invalidateIndicateursCache: vi.fn(),
}));

vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  synchroniserAlertes: vi.fn().mockResolvedValue({ crees: 0, resolues: 0 }),
  // 2026-08-24 : le mock recopie la SIGNATURE reelle du module. Sans
  // `creerOuDedup`, `trace-cloture.ts` recevrait `undefined` et la cloture
  // automatique echouerait en TypeError au lieu de signaler.
  creerOuDedup: vi.fn().mockResolvedValue(null),
}));

// Lot 14 — la notification des alertes a quitté le cron pour `envoi-groupe`.
// Ce qui reste à tester ICI, c'est la DÉLÉGATION et le fail-soft ; le routage,
// le groupage et le claim sont testés dans `alertes/envoi-groupe.spec.ts`.
vi.mock("@/server/qualiopi/alertes/envoi-groupe", () => ({
  notifierAlertesGroupees: vi
    .fn()
    .mockResolvedValue({ messages: 0, alertes: 0, sansGuichet: 0, replis: [] }),
}));

vi.mock("@/server/qualiopi/formations/state-machine", () => ({
  assertSessionTransition: vi.fn(),
}));

vi.mock("@/server/qualiopi/formations/crons", () => ({
  decideSessionTransitions: vi.fn().mockReturnValue([]),
}));

vi.mock("@/server/qualiopi/formations/transition-helper", () => ({
  writeSessionTransition: vi.fn(),
}));

// Rappel J-7 (S5, 2026-08-26) — l'écart « sessions démarrées sans rappel » est
// mesuré par un module partagé avec la règle d'alerte ; ici on le neutralise,
// il a ses propres tests (`rappel-j7-remonte-vraiment.spec.ts`).
vi.mock("@/server/qualiopi/notifications/rappel-j7-manquant", () => ({
  sessionsSansRappelJ7: vi.fn(async () => []),
}));

// Liens d'émargement J-0 — l'envoi réel a ses propres tests ; ici on vérifie
// la SÉLECTION (résidu M2 : fenêtre JOUR UTC aveugle aux sessions créées après
// le passage du matin).
vi.mock("@/server/qualiopi/emargement/envoi-liens", () => ({
  envoyerLiensPourSession: vi.fn(async () => ({ ok: true, echecs: [] })),
}));

// QNC NC6 (lot présence 2/3) — le branchement des envois de confirmation de présence ; leurs
// règles ont leurs propres tests (`confirmation-presence/__tests__/envois.spec.ts`).
vi.mock("@/server/qualiopi/confirmation-presence/envois", () => ({
  envoyerConfirmationsPresence: vi.fn(async () => ({
    sessions: 0,
    demandes: 0,
    relances: 0,
    informations: 0,
    echecs: [],
  })),
}));
// Le rappel de demi-journée : éteint par défaut (le comportement des tests d'avant), allumé
// dans le test qui vérifie qu'une erreur de la présence ne le casse pas.
vi.mock("@/server/qualiopi/emargement/demi-journee/rappel", () => ({
  etatInterrupteurPourCron: vi.fn(async () => "eteint"),
  envoyerRappelsDemiJournee: vi.fn(async () => ({ sessions: 0, envoyes: 0, echecs: [] })),
}));

// Demande de contresignature au formateur — le service a ses propres tests
// (`demande-contresignature-bornee.spec.ts`) ; ici on vérifie le BRANCHEMENT.
vi.mock("@/server/qualiopi/emargement/demande-contresignature", () => ({
  envoyerDemandesContresignature: vi.fn(async () => ({
    sessions: 0,
    envoyees: 0,
    enAttente: 0,
    plafonnees: 0,
    sansFormateur: 0,
    retenues: 0,
    horsPlage: false,
    echecs: 0,
  })),
}));

// Chantier QNC, L04 — la retenue du positionnement faute de convention signée :
// le vrai module (éteint, ensemble vide) sauf dans le test qui la simule.
vi.mock("@/server/qualiopi/positionnement/temps2", async () => {
  const reel = await vi.importActual<typeof import("@/server/qualiopi/positionnement/temps2")>(
    "@/server/qualiopi/positionnement/temps2",
  );
  return {
    ...reel,
    positionnementsRetenusFauteDeConvention: vi.fn(reel.positionnementsRetenusFauteDeConvention),
  };
});

import { prisma } from "@/lib/prisma";
import { positionnementsRetenusFauteDeConvention } from "@/server/qualiopi/positionnement/temps2";
import {
  envoyerConvocation,
  envoyerPositionnement,
  envoyerRappelJ7,
  envoyerRelanceQuestionnaire,
  envoyerEnqueteEntreprise,
} from "@/server/qualiopi/notifications/notifications-service";
import { envoyerLiensPourSession } from "@/server/qualiopi/emargement/envoi-liens";
import { synchroniserAlertes, creerOuDedup } from "@/server/qualiopi/alertes/alertes-service";
import { notifierAlertesGroupees } from "@/server/qualiopi/alertes/envoi-groupe";
import { decideSessionTransitions } from "@/server/qualiopi/formations/crons";
import { formationCronsHandler } from "./qualiopi-formation-crons-worker";

const mockPrisma = prisma as unknown as {
  trainingSession: { findMany: ReturnType<typeof vi.fn> };
  enrollment: { findMany: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  questionnaire: {
    findMany: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
  };
  alerteSysteme: { findMany: ReturnType<typeof vi.fn> };
  factureFormation: {
    findMany: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
  };
  relanceProposee: {
    findFirst: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  devis: {
    findMany: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
};

const mockEnvoyerConvocation = envoyerConvocation as ReturnType<typeof vi.fn>;
const mockEnvoyerPositionnement = envoyerPositionnement as ReturnType<typeof vi.fn>;
const mockEnvoyerRelance = envoyerRelanceQuestionnaire as ReturnType<typeof vi.fn>;
const mockEnvoyerEnquete = envoyerEnqueteEntreprise as ReturnType<typeof vi.fn>;
const mockSynchroniserAlertes = synchroniserAlertes as ReturnType<typeof vi.fn>;
const mockCreerOuDedup = creerOuDedup as ReturnType<typeof vi.fn>;
const mockNotifierGroupees = notifierAlertesGroupees as ReturnType<typeof vi.fn>;
const mockDecide = decideSessionTransitions as ReturnType<typeof vi.fn>;

// ─────────────────────────────────────────────────────────────────────────────
// Tests formationCronsHandler — dispatch
// ─────────────────────────────────────────────────────────────────────────────

describe("formationCronsHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
  });

  it("dispatche vers handleConvocationJ5 pour type convocation-j5", async () => {
    // La sélection porte désormais sur les INSCRIPTIONS non convoquées, plus
    // sur les sessions d'une fenêtre de date (cf. le bloc dédié plus bas).
    mockPrisma.enrollment.findMany.mockResolvedValue([]);
    mockPrisma.enrollment.count.mockResolvedValue(0);

    await expect(
      formationCronsHandler({
        type: "formation-crons.convocation-j5",
        tick: "2026-06-06T08:00:00Z",
      }),
    ).resolves.toBeUndefined();
  });

  it("ne throw pas sur un type inconnu (warn silencieux)", async () => {
    await expect(
      // @ts-expect-error — test d'un type non enregistré
      formationCronsHandler({ type: "formation-crons.unknown-type", tick: "2026-06-06T08:00:00Z" }),
    ).resolves.toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests handleConvocationJ5 (via formationCronsHandler)
// ─────────────────────────────────────────────────────────────────────────────

describe("handleConvocationJ5 — sélection par ÉTAT, pas par fenêtre de date", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
    mockPrisma.enrollment.count.mockResolvedValue(0);
  });

  it("skip si DATABASE_URL = stub.invalid (stub-aware)", async () => {
    const original = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    try {
      await formationCronsHandler({
        type: "formation-crons.convocation-j5",
        tick: "2026-06-06T08:00:00Z",
      });
      expect(mockPrisma.enrollment.findMany).not.toHaveBeenCalled();
      expect(mockEnvoyerConvocation).not.toHaveBeenCalled();
    } finally {
      process.env["DATABASE_URL"] = original;
    }
  });

  it("ne fait rien si aucune inscription n'est candidate", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([]);

    await formationCronsHandler({
      type: "formation-crons.convocation-j5",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(mockEnvoyerConvocation).not.toHaveBeenCalled();
  });

  it("convoque chaque inscription candidate", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: "enroll-uuid-1" },
      { id: "enroll-uuid-2" },
      { id: "enroll-uuid-3" },
    ]);
    mockEnvoyerConvocation.mockResolvedValue(undefined);

    await formationCronsHandler({
      type: "formation-crons.convocation-j5",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(mockEnvoyerConvocation).toHaveBeenCalledTimes(3);
    expect(mockEnvoyerConvocation).toHaveBeenCalledWith("enroll-uuid-1");
    expect(mockEnvoyerConvocation).toHaveBeenCalledWith("enroll-uuid-3");
  });

  it("continue en cas d'erreur sur une inscription (fail-soft)", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: "enroll-ok-1" },
      { id: "enroll-ko-1" },
      { id: "enroll-ok-2" },
    ]);
    mockEnvoyerConvocation
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Email service down"))
      .mockResolvedValueOnce(undefined);

    await expect(
      formationCronsHandler({
        type: "formation-crons.convocation-j5",
        tick: "2026-06-06T08:00:00Z",
      }),
    ).resolves.toBeUndefined();

    expect(mockEnvoyerConvocation).toHaveBeenCalledTimes(3);
  });

  it("L5f : les copies groupées viennent APRÈS les convocations, et leur échec n'en bloque aucune", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([{ id: "e-1" }, { id: "e-2" }]);
    mockEnvoyerConvocation.mockResolvedValue(true);
    mockCopies.mockRejectedValueOnce(new Error("base muette"));
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await expect(
        formationCronsHandler({
          type: "formation-crons.convocation-j5",
          tick: "2026-06-06T08:00:00Z",
        }),
      ).resolves.toBeUndefined();
      expect(mockEnvoyerConvocation).toHaveBeenCalledTimes(2);
      expect(mockCopies).toHaveBeenCalledTimes(1);
      expect(mockCopies.mock.invocationCallOrder[0]!).toBeGreaterThan(
        mockEnvoyerConvocation.mock.invocationCallOrder[1]!,
      );
      // La suite du passage (écart ind. 9) s'exécute quand même.
      expect(mockPrisma.enrollment.count).toHaveBeenCalled();
    } finally {
      erreur.mockRestore();
    }
  });

  /**
   * 🔴 LE TEST QUI VERROUILLE LE CORRECTIF.
   *
   * L'ancienne sélection exigeait `dateDebut` dans [J+4,5 ; J+5,5] — un
   * PLANCHER autant qu'un plafond. Vérifié en base de production le 15/08/2026 :
   * aucune session réelle n'a jamais existé cinq jours avant son début (celle du
   * 31/07 créée le 31/07 à 14h51 pour un début à 07h00, celle du 16/08 la
   * veille). Une session créée à l'intérieur de sa propre fenêtre n'y entrait
   * jamais — d'où ZÉRO convocation envoyée sur tout l'historique.
   *
   * Ce test échoue si quelqu'un réintroduit un plancher : c'était l'ancien test
   * « scanne les sessions dans la fenêtre [J+4.5j, J+5.5j] », qui verrouillait
   * le défaut au lieu de le dénoncer.
   */
  it("🔴 AUCUN plancher de date : une session créée la veille reste candidate", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([]);

    await formationCronsHandler({
      type: "formation-crons.convocation-j5",
      tick: "2026-06-06T08:00:00Z",
    });

    const appel = mockPrisma.enrollment.findMany.mock.calls[0]?.[0] as {
      where: {
        convocationEnvoyeeAt: null;
        session: { statut: string; dateDebut: { gt: Date; lte: Date; gte?: Date } };
      };
    };
    expect(appel).toBeDefined();

    // L'ÉTAT est la garde : tant que la colonne est nulle, on est candidat.
    expect(appel.where.convocationEnvoyeeAt).toBeNull();

    // Le plafond haut demeure (on ne convoque pas trois mois à l'avance)…
    const plafondAttendu = Date.now() + 5.5 * 24 * 60 * 60 * 1000;
    expect(Math.abs(appel.where.session.dateDebut.lte.getTime() - plafondAttendu)).toBeLessThan(
      5000,
    );

    // …mais la borne basse est « pas encore commencée », PAS « dans 4,5 jours ».
    expect(
      appel.where.session.dateDebut.gte,
      "un plancher de date a été réintroduit : les sessions créées tardivement redeviennent invisibles",
    ).toBeUndefined();
    expect(Math.abs(appel.where.session.dateDebut.gt.getTime() - Date.now())).toBeLessThan(5000);
  });

  /**
   * Ce que le rattrapage ne peut PAS réparer, il doit le DIRE. Convoquer après
   * le démarrage fabriquerait une pièce fausse : l'écart se consigne.
   */
  it("compte et journalise les sessions DÉJÀ démarrées sans convocation", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([]);
    mockPrisma.enrollment.count.mockResolvedValue(2);
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      await formationCronsHandler({
        type: "formation-crons.convocation-j5",
        tick: "2026-06-06T08:00:00Z",
      });

      expect(mockPrisma.enrollment.count).toHaveBeenCalled();
      const messages = erreur.mock.calls.map((c) => String(c[0])).join(" | ");
      expect(messages).toContain("DÉMARRÉ sans convocation");
      // Et surtout : aucun envoi rétroactif.
      expect(mockEnvoyerConvocation).not.toHaveBeenCalled();
    } finally {
      erreur.mockRestore();
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests handleClotureAuto — garde émargement (conformité ind.12 / R.6313-3)
// ─────────────────────────────────────────────────────────────────────────────

describe("handleClotureAuto — garde émargement (audit E2E 2026-06)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
  });

  const decision = { sessionId: "sess-1", from: "en_cours", to: "realisee" };

  it("IGNORE la clôture auto d'une session avec inscrits mais SANS émargement", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", statut: "en_cours", dateDebut: new Date(), dateFin: new Date() },
    ]);
    mockDecide.mockReturnValue([decision]);
    // 1er count = total inscrits (2), 2e count = avec émargement (0) → skip
    mockPrisma.enrollment.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);

    await formationCronsHandler({
      type: "formation-crons.cloture-auto",
      tick: "2026-06-06T08:00:00Z",
    });

    // La transition NE doit PAS être appliquée → $transaction jamais appelé.
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("APPLIQUE la clôture auto si au moins un émargement est présent", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", statut: "en_cours", dateDebut: new Date(), dateFin: new Date() },
    ]);
    mockDecide.mockReturnValue([decision]);
    // total = 2, avec émargement = 1 → applique
    mockPrisma.enrollment.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    mockPrisma.$transaction.mockResolvedValue(undefined);

    await formationCronsHandler({
      type: "formation-crons.cloture-auto",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(mockPrisma.$transaction).toHaveBeenCalledOnce();
  });

  it("🔴 SIGNALE la clôture auto quand des inscrits n'ont AUCUNE trace", async () => {
    // 🔴 2026-08-24, cahier D2 — la clôture MANUELLE émettait cette alerte, la
    // clôture AUTOMATIQUE non. Or le cron J+24 h est le chemin DOMINANT : une
    // session dont 11 inscrits sur 12 n'ont aucune preuve passait en
    // « réalisée » en silence, et `attestations-auto` délivrait ensuite les
    // attestations. Personne n'apprenait rien.
    //
    // Le worker importait `mesurerTraceCloture` et `clotureSansAucuneTrace`,
    // mais pas `traceClotureIncomplete` : la mesure était faite, le cas partiel
    // simplement jamais lu.
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", statut: "en_cours", dateDebut: new Date(), dateFin: new Date() },
    ]);
    mockDecide.mockReturnValue([decision]);
    // 12 inscrits actifs, 1 seul avec une trace → 11 sans trace. La clôture
    // s'applique (ce n'est pas un dossier vide), mais elle doit le DIRE.
    mockPrisma.enrollment.count.mockResolvedValueOnce(12).mockResolvedValueOnce(1);
    mockPrisma.$transaction.mockResolvedValue(undefined);

    await formationCronsHandler({
      type: "formation-crons.cloture-auto",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(
      mockPrisma.$transaction,
      "la clôture doit rester APPLIQUÉE : le durcissement rendrait des sessions " +
        "définitivement non clôturables (arbitrage écrit dans `trace-cloture.ts`).",
    ).toHaveBeenCalledOnce();

    expect(
      mockCreerOuDedup,
      "la clôture automatique ne signale RIEN quand des inscrits n'ont aucune " +
        "trace de présence. C'est le chemin dominant : la session part en " +
        "« réalisée », les attestations suivent, et personne n'apprend que N " +
        "personnes n'ont aucune preuve à leur nom.",
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "cloture_trace_presence_incomplete",
        cibleId: "sess-1",
      }),
    );
  });

  it("ne signale RIEN quand tous les inscrits ont une trace", async () => {
    // 🔑 Contre-témoin. Sans lui, une implantation qui alerterait à CHAQUE
    // clôture passerait le test précédent — et noierait le signal utile sous
    // une alerte quotidienne que plus personne ne lirait.
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", statut: "en_cours", dateDebut: new Date(), dateFin: new Date() },
    ]);
    mockDecide.mockReturnValue([decision]);
    mockPrisma.enrollment.count.mockResolvedValueOnce(12).mockResolvedValueOnce(12);
    mockPrisma.$transaction.mockResolvedValue(undefined);

    await formationCronsHandler({
      type: "formation-crons.cloture-auto",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(
      mockCreerOuDedup,
      "une alerte est émise sur un dossier COMPLET : le signal perd tout sens.",
    ).not.toHaveBeenCalled();
  });

  it("APPLIQUE la clôture auto d'une session SANS aucun inscrit (0 inscrit = pas de garde)", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", statut: "en_cours", dateDebut: new Date(), dateFin: new Date() },
    ]);
    mockDecide.mockReturnValue([decision]);
    mockPrisma.enrollment.count.mockResolvedValueOnce(0);
    mockPrisma.$transaction.mockResolvedValue(undefined);

    await formationCronsHandler({
      type: "formation-crons.cloture-auto",
      tick: "2026-06-06T08:00:00Z",
    });

    expect(mockPrisma.$transaction).toHaveBeenCalledOnce();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests handleAlertes — notification interne des alertes critiques
// ─────────────────────────────────────────────────────────────────────────────

describe("handleAlertes (via formationCronsHandler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
    mockSynchroniserAlertes.mockResolvedValue({ crees: 0, resolues: 0 });
    mockNotifierGroupees.mockResolvedValue({
      messages: 0,
      alertes: 0,
      sansGuichet: 0,
      replis: [],
    });
  });

  it("synchronise PUIS notifie — dans cet ordre", async () => {
    // 🔴 L'ordre porte du sens : notifier avant de synchroniser enverrait
    // l'état d'hier, et notamment des alertes que la synchro s'apprêtait à
    // résoudre. On alerterait sur des causes déjà disparues.
    const appels: string[] = [];
    mockSynchroniserAlertes.mockImplementation(async () => {
      appels.push("sync");
      return { crees: 3, resolues: 1 };
    });
    mockNotifierGroupees.mockImplementation(async () => {
      appels.push("notif");
      return { messages: 2, alertes: 7, sansGuichet: 0, replis: [] };
    });

    await formationCronsHandler({
      type: "formation-crons.alertes",
      tick: "2026-06-06T07:00:00Z",
    });

    expect(appels).toEqual(["sync", "notif"]);
    expect(mockNotifierGroupees).toHaveBeenCalledTimes(1);
  });

  it("le cron ne lit plus les alertes lui-même", async () => {
    // Lot 14 — la sélection des candidates (non résolue, non notifiée,
    // critique OU code de déblocage) appartient désormais à `envoi-groupe`,
    // qui la teste. La garder ici en double la ferait diverger le jour où
    // l'une des deux change : c'est le défaut de duplication du Lot 10.
    await formationCronsHandler({
      type: "formation-crons.alertes",
      tick: "2026-06-06T07:00:00Z",
    });
    expect(mockPrisma.alerteSysteme.findMany).not.toHaveBeenCalled();
  });

  it("continue en cas d'erreur de notification (fail-soft)", async () => {
    // Le cron ne doit JAMAIS remonter une erreur : BullMQ rejouerait le job,
    // et la synchronisation repasserait sur toute la base pour un e-mail.
    mockNotifierGroupees.mockRejectedValue(new Error("Email service down"));

    await expect(
      formationCronsHandler({
        type: "formation-crons.alertes",
        tick: "2026-06-06T07:00:00Z",
      }),
    ).resolves.toBeUndefined();
  });

  it("une erreur de synchronisation n'empêche pas le cron d'aboutir", async () => {
    mockSynchroniserAlertes.mockRejectedValue(new Error("DB down"));

    await expect(
      formationCronsHandler({
        type: "formation-crons.alertes",
        tick: "2026-06-06T07:00:00Z",
      }),
    ).resolves.toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests handleFacturesRetard — réparation des échéances manquantes
//
// 🔴 Le trou structurel du recouvrement : le `where` filtrait sur
// `echeanceAt < now`, or aucune comparaison SQL n'est vraie pour NULL. Une
// facture émise sans échéance n'était donc JAMAIS candidate — ni retard, ni
// relance, ni alerte. La boucle refermait le trou d'un `continue`.
// ─────────────────────────────────────────────────────────────────────────────

describe("handleFacturesRetard — échéances manquantes (via formationCronsHandler)", () => {
  const JOUR_MS = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
    mockPrisma.factureFormation.findMany.mockResolvedValue([]);
    mockPrisma.factureFormation.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.relanceProposee.findFirst.mockResolvedValue(null);
    mockPrisma.relanceProposee.create.mockResolvedValue({ id: "relance-1" });
  });

  /** Facture ouverte type, sans échéance, émise il y a `joursEmission` jours. */
  const factureSansEcheance = (joursEmission: number, delaiClient: number | null = null) => ({
    id: "fac-1",
    numero: "AXI-FACT-2026-001",
    statut: "emise",
    echeanceAt: null,
    emiseAt: new Date(Date.now() - joursEmission * JOUR_MS),
    createdAt: new Date(Date.now() - joursEmission * JOUR_MS),
    montantTtcCents: 66_000,
    montantHtCents: 55_000,
    client: { delaiPaiementJours: delaiClient },
    payments: [],
    avoirs: [],
  });

  /**
   * Oracle CALENDAIRE de l'échéance : un délai de paiement se compte en jours
   * de calendrier (`calculerEcheanceFacture` fait `setDate(getDate() + jours)`),
   * jamais en tranches de 24 h.
   *
   * 🔴 2026-09-20 — les deux gardes ci-dessous comparaient l'échéance posée à
   * `Date.now() + N * JOUR_MS`, à 5 min près. Une facture émise le 10/09 avec un
   * délai de 45 j échoit le 25/10/2026 : le passage à l'heure d'hiver. Écart
   * mesuré ce jour-là : 3 599 999 ms — une heure pile, douze fois la tolérance.
   * Le code avait raison, le test avait tort, et il serait redevenu vert tout
   * seul le 26/10. Un rouge SAISONNIER sur un fichier que la branche ne touche
   * pas est exactement ce qui apprend `--no-verify`.
   */
  const echeanceCalendaire = (emiseAt: Date, jours: number) => {
    const attendue = new Date(emiseAt.getTime());
    attendue.setDate(attendue.getDate() + jours);
    return attendue;
  };

  const lancer = () =>
    formationCronsHandler({
      type: "formation-crons.factures-retard",
      tick: "2026-08-02T06:30:00Z",
    });

  /**
   * Facture échue, dont on choisit le DÉBITEUR.
   *
   * 🔑 La forme suit `resoudreDestinataireRelance`, pas mon idée de ce qu'est
   * une subrogation : c'est `destinataire === "opco"` qui fait le financeur,
   * et le contact du GESTIONNAIRE qui rend l'envoi possible.
   */
  const factureEchue = (subroge: boolean) => ({
    ...factureSansEcheance(90),
    echeanceAt: new Date(Date.now() - 45 * JOUR_MS),
    destinataire: subroge ? "opco" : "entreprise",
    destinataireNom: subroge ? "Atlas" : "ACME SARL",
    dossierFinancement: subroge
      ? {
          financeurNom: "OPCO Atlas",
          financeurContactNom: "M. Dupont",
          financeurContactEmail: "gestion@atlas.example",
          numeroDossierExterne: "OPCO-2026-42",
          subrogation: true,
        }
      : null,
    client: {
      delaiPaiementJours: null,
      raisonSociale: "ACME SARL",
      opcoIdentifie: null,
      contactNom: "Mme Martin",
      contactEmail: "compta@acme.example",
    },
  });

  it("TTC non renseigné : la relance proposée réclame HT + TVA", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureEchue(false),
        montantHtCents: 100_000,
        montantTvaCents: 20_000,
        montantTtcCents: null,
      },
    ]);

    await lancer();

    const data = mockPrisma.relanceProposee.create.mock.calls[0]?.[0]?.data;
    expect(String(data?.suggestion)).toContain("1200.00 € TTC");
  });

  it("🔴 M7 — en SUBROGATION, la relance vise l'OPCO et le DIT", async () => {
    // Défaut mesuré en dev le 2026-08-26 : même facture, même palier, aucune
    // mention du financeur. En subrogation, l'OPCO règle l'organisme
    // DIRECTEMENT — le client ne doit rien. On proposait de le relancer.
    //
    // ⚠️ On ne SUPPRIME pas la proposition : la créance existe toujours,
    // simplement l'OPCO en est le débiteur. La faire disparaître remplacerait
    // un mauvais rappel par un impayé INVISIBLE, ce qui est pire.
    mockPrisma.factureFormation.findMany.mockResolvedValue([factureEchue(true)]);

    await lancer();

    const data = mockPrisma.relanceProposee.create.mock.calls[0]?.[0]?.data;
    expect(data?.type, "une relance subrogée doit viser le DOSSIER FINANCEUR").toBe(
      "dossier_financeur",
    );
    expect(
      String(data?.suggestion),
      "la note d'écran doit DIRE de ne pas relancer le client — sinon la seule " +
        "différence est un champ en base que personne ne lit",
    ).toMatch(/SUBROGATION OPCO.*ne pas relancer le client/i);
    expect(
      String(data?.suggestion),
      "le FINANCEUR — l'organisme, pas son gestionnaire — doit être nommé",
    ).toContain("OPCO Atlas");
    expect(
      String(data?.suggestion),
      "le nom du GESTIONNAIRE n'a pas sa place dans « le règlement est dû par … » : " +
        "ce n'est pas lui qui doit, c'est son organisme",
    ).not.toMatch(/dû par M\. Dupont/);
    expect(String(data?.suggestion), "le dossier doit être nommé").toContain("OPCO-2026-42");
  });

  it("🔑 CONTRE-TÉMOIN — sans subrogation, la relance vise TOUJOURS le client", async () => {
    // Sans lui, « ne jamais proposer de relance » passerait le test ci-dessus
    // à la perfection, et la créance non subrogée cesserait d'être réclamée.
    mockPrisma.factureFormation.findMany.mockResolvedValue([factureEchue(false)]);

    await lancer();

    const data = mockPrisma.relanceProposee.create.mock.calls[0]?.[0]?.data;
    expect(data?.type).toBe("facture_retard");
    expect(String(data?.suggestion)).not.toMatch(/SUBROGATION/i);
  });

  it("🔑 M7 — sans e-mail de gestionnaire, la proposition ANNONCE le refus", async () => {
    // Le résolveur REFUSE d'envoyer quand le dossier ne porte aucun contact
    // financeur (se rabattre sur le client serait la faute même qu'on corrige).
    // La proposition doit le dire AVANT le clic : sinon l'opérateur découvre le
    // refus au moment d'envoyer, et rien à l'écran ne lui indique que le travail
    // réel est de renseigner le gestionnaire du dossier.
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureEchue(true),
        dossierFinancement: {
          financeurNom: "OPCO Atlas",
          financeurContactNom: null,
          financeurContactEmail: null,
          numeroDossierExterne: "OPCO-2026-42",
          subrogation: true,
        },
      },
    ]);

    await lancer();

    const data = mockPrisma.relanceProposee.create.mock.calls[0]?.[0]?.data;
    expect(data?.type).toBe("dossier_financeur");
    expect(
      String(data?.suggestion),
      "la proposition doit annoncer que l'envoi sera refusé faute de gestionnaire",
    ).toMatch(/envoi sera refusé/i);
  });

  it("🛑 ORDRE PERMANENT DE WILL — ce cron n'ENVOIE jamais une relance", async () => {
    // « Les relances d'impayés doivent être manuelles et jamais automatiques »
    // (Will, 2026-08-27). Le cron PROPOSE dans le hub ; l'envoi part d'une
    // action humaine (`facturation-hub.ts`), derrière une confirmation où
    // l'admin coche « j'ai vérifié mon relevé ».
    //
    // 🔑 Deux témoins, parce qu'aucun ne suffit seul :
    //  · le COMPORTEMENT — aucun expéditeur mocké n'est appelé. Aveugle à un
    //    expéditeur NEUF, qu'aucun `vi.mock` de ce fichier ne couvrirait ;
    //  · la SOURCE — le corps de `handleFacturesRetard` ne contient aucun
    //    appel d'envoi. C'est ce témoin-là qui rougira le jour où quelqu'un
    //    ajoutera un `enqueueEmail` ici.
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      factureEchue(false),
      factureEchue(true),
    ]);

    await lancer();

    for (const [nom, envoi] of [
      ["envoyerConvocation", envoyerConvocation],
      ["envoyerPositionnement", envoyerPositionnement],
      ["envoyerRappelJ7", envoyerRappelJ7],
      ["envoyerRelanceQuestionnaire", envoyerRelanceQuestionnaire],
      ["envoyerEnqueteEntreprise", envoyerEnqueteEntreprise],
      ["envoyerLiensPourSession", envoyerLiensPourSession],
    ] as const) {
      expect(
        envoi,
        `${nom} a été appelé par le cron des factures en retard`,
      ).not.toHaveBeenCalled();
    }

    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(
      join(process.cwd(), "src/server/queue/workers/qualiopi-formation-crons-worker.ts"),
      "utf8",
    );
    const debut = source.indexOf("async function handleFacturesRetard(");
    expect(
      debut,
      "`handleFacturesRetard` a disparu — cette garde ne mesure plus rien",
    ).toBeGreaterThan(0);
    const suite = source.indexOf("\nasync function ", debut + 1);
    const corps = source.slice(debut, suite > 0 ? suite : undefined);

    expect(
      corps,
      "le corps de `handleFacturesRetard` contient un appel d'ENVOI — une " +
        "relance d'impayé ne part JAMAIS seule : ce cron ne fait que PROPOSER " +
        "dans le hub, l'envoi est un clic humain (`facturation-hub.ts`)",
    ).not.toMatch(/\b(enqueueEmail|sendEmail|envoyerRelance|envoyerEmail)\b/);
  });

  it("QNC L02 — écarte les factures d'essai des candidats à la relance", async () => {
    await lancer();

    const args = mockPrisma.factureFormation.findMany.mock.calls[0]![0] as {
      where: { NOT?: unknown };
    };
    expect(args.where.NOT).toEqual(FACTURE_HORS_ESSAI.NOT);
  });

  it("sélectionne AUSSI les factures à échéance NULLE (le trou d'origine)", async () => {
    await lancer();

    const args = mockPrisma.factureFormation.findMany.mock.calls[0]![0] as {
      where: { OR?: Array<Record<string, unknown>>; statut?: { in?: string[] } };
    };
    const clausesNull = (args.where.OR ?? []).filter((c) => c["echeanceAt"] === null);
    expect(clausesNull.length).toBeGreaterThan(0);
    // …et le filtre de statut part bien du SSOT des statuts ouverts.
    expect(args.where.statut?.in).toEqual(
      expect.arrayContaining(["emise", "partiellement_payee", "en_retard"]),
    );
  });

  it("RÉPARE l'échéance manquante : emiseAt + délai du client", async () => {
    // Émise il y a 10 jours, client à 45 jours → échéance dans 35 jours (future).
    const facture = factureSansEcheance(10, 45);
    mockPrisma.factureFormation.findMany.mockResolvedValue([facture]);

    await lancer();

    const updates = mockPrisma.factureFormation.updateMany.mock.calls;
    expect(updates.length).toBe(1);
    const arg = updates[0]![0] as {
      where: { id: string; echeanceAt: null };
      data: { echeanceAt: Date };
    };
    expect(arg.where.id).toBe("fac-1");
    // Écriture conditionnée à la nullité : idempotent, sans course.
    expect(arg.where.echeanceAt).toBeNull();

    expect(arg.data.echeanceAt.getTime()).toBe(echeanceCalendaire(facture.emiseAt, 45).getTime());
  });

  it("retombe sur 30 jours quand le client n'a pas de délai propre", async () => {
    const facture = factureSansEcheance(10, null);
    mockPrisma.factureFormation.findMany.mockResolvedValue([facture]);

    await lancer();

    const arg = mockPrisma.factureFormation.updateMany.mock.calls[0]![0] as {
      data: { echeanceAt: Date };
    };
    // Émise il y a 10 j + 30 j de défaut, en jours de CALENDRIER.
    expect(arg.data.echeanceAt.getTime()).toBe(echeanceCalendaire(facture.emiseAt, 30).getTime());
  });

  it("échéance reconstituée encore FUTURE → aucune relance, aucun passage en retard", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([factureSansEcheance(10, 45)]);

    await lancer();

    // Un seul updateMany : celui de l'échéance (pas de bascule `en_retard`).
    expect(mockPrisma.factureFormation.updateMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  // 🔴 Garde-fou anti-effet-de-bord. Une facture mal datée (reprise, import
  // approximatif) produirait sinon d'emblée une relance J30 ou J45 sur une
  // créance dont l'ancienneté vient d'être DEVINÉE. Le palier tombera au run du
  // lendemain, ce qui laisse une journée pour corriger la date à la main.
  it("échéance reconstituée déjà échue de +60 j → échéance POSÉE mais AUCUNE relance", async () => {
    // Émise il y a 200 jours, défaut 30 j → échue depuis 170 jours.
    mockPrisma.factureFormation.findMany.mockResolvedValue([factureSansEcheance(200, null)]);

    await lancer();

    // L'échéance est bien persistée…
    const posee = mockPrisma.factureFormation.updateMany.mock.calls.find((c) => {
      const arg = c[0] as { data: Record<string, unknown> };
      return "echeanceAt" in arg.data;
    });
    expect(posee).toBeDefined();
    // …le passage en `en_retard` est appliqué (constat d'état, pas une sollicitation)…
    const marquee = mockPrisma.factureFormation.updateMany.mock.calls.find((c) => {
      const arg = c[0] as { data: Record<string, unknown> };
      return arg.data["statut"] === "en_retard";
    });
    expect(marquee).toBeDefined();
    // …mais AUCUNE relance n'est proposée à ce passage.
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  it("ne répare RIEN sur une créance éteinte (avoir total ou trop-perçu)", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      { ...factureSansEcheance(10, null), payments: [{ amountCents: 66_000 }] },
    ]);

    await lancer();

    expect(mockPrisma.factureFormation.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  it("une facture qui a DÉJÀ une échéance échue suit le circuit normal (relance proposée)", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureSansEcheance(60, null),
        echeanceAt: new Date(Date.now() - 30 * JOUR_MS),
      },
    ]);

    await lancer();

    // Aucune réparation (l'échéance existait), mais bascule + relance J30.
    const reparation = mockPrisma.factureFormation.updateMany.mock.calls.find((c) => {
      const arg = c[0] as { data: Record<string, unknown> };
      return "echeanceAt" in arg.data;
    });
    expect(reparation).toBeUndefined();
    expect(mockPrisma.relanceProposee.create).toHaveBeenCalledTimes(1);
    const create = mockPrisma.relanceProposee.create.mock.calls[0]![0] as {
      data: { palier: string; type: string };
    };
    expect(create.data.palier).toBe("j30");
    expect(create.data.type).toBe("facture_retard");
  });

  // 🔴 L'échelle s'arrêtait à j30 : au-delà, plus AUCUNE relance n'était
  // proposée — la créance la plus ancienne était la seule à ne plus remonter.
  it("propose une MISE EN DEMEURE (j45) au-delà de 45 jours de retard", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureSansEcheance(80, null),
        echeanceAt: new Date(Date.now() - 50 * JOUR_MS),
      },
    ]);

    await lancer();

    const create = mockPrisma.relanceProposee.create.mock.calls[0]![0] as {
      data: { palier: string };
    };
    expect(create.data.palier).toBe("j45");
  });

  it("propose le palier j60 (avant contentieux) au-delà de 60 jours de retard", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureSansEcheance(120, null),
        echeanceAt: new Date(Date.now() - 90 * JOUR_MS),
      },
    ]);

    await lancer();

    const create = mockPrisma.relanceProposee.create.mock.calls[0]![0] as {
      data: { palier: string };
    };
    expect(create.data.palier).toBe("j60");
  });

  it("idempotent : une relance déjà proposée sur ce palier n'est pas recréée", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        ...factureSansEcheance(60, null),
        echeanceAt: new Date(Date.now() - 30 * JOUR_MS),
      },
    ]);
    mockPrisma.relanceProposee.findFirst.mockResolvedValue({ id: "deja-la" });

    await lancer();

    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// attestations-auto — garde « pas d'attestation sans évaluation finale »
//
// 🔴 Régression de production 2026-08-03 (AXI-ATT-2026-003) : le cron émettait
// une attestation pour tout inscrit d'une session `realisee`, évaluation ou non.
// La pièce certifiait « en a satisfait les exigences » ET affichait « Évaluation
// des acquis non réalisée ». Indicateur 11, non graduable.
//
// Ce test porte sur le `where` de la requête, pas sur le nombre d'appels : le
// défaut n'était pas une boucle fautive, c'était un filtre absent. Compter les
// appels aurait laissé passer la régression — la liste renvoyée par le mock est
// ce que le test décide, pas ce que la requête sélectionne.
// ─────────────────────────────────────────────────────────────────────────────
describe("formation-crons.attestations-auto — garde évaluation finale", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    mockPrisma.enrollment.findMany.mockResolvedValue([]);
    mockPrisma.enrollment.count.mockResolvedValue(0);
  });

  it("🔴 8B — le même passage crée les certificats de réalisation (service dédié, éteint par défaut)", async () => {
    mockCertificatsAuto.mockResolvedValue({
      etat: "fait",
      crees: 1,
      refuses: 0,
      dejaPresents: 0,
      erreurs: 0,
    });
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-08-03T09:00:00Z",
    });
    expect(mockCertificatsAuto).toHaveBeenCalledOnce();
    expect(mockCertificatsAuto.mock.calls[0]![0]).toBeInstanceOf(Date);
  });

  it("8B — un échec des certificats ne fait pas échouer le passage des attestations", async () => {
    mockCertificatsAuto.mockRejectedValue(new Error("base"));
    await expect(
      formationCronsHandler({
        type: "formation-crons.attestations-auto",
        tick: "2026-08-03T09:00:00Z",
      }),
    ).resolves.not.toThrow();
  });

  it("D1 : évaluation finale OU délai de grâce de R05 écoulé depuis la fin de session", async () => {
    // 🔴 Décision Will D1 (2026-09-14). L'attestation part même sans évaluation
    // finale, mais pas avant le délai que l'alerte R05 laisse pour la saisir :
    // émettre à J+1 préempterait une évaluation saisie en retard.
    const avant = Date.now();
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-08-03T09:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.attestationGenereeAt).toBeNull();
    expect(where?.session).toEqual({ statut: "realisee" });
    const alternative = (where?.AND as Array<{ OR?: unknown[] }> | undefined)?.find(
      (c) => Array.isArray(c.OR) && JSON.stringify(c.OR).includes("finale"),
    )?.OR as Array<Record<string, unknown>> | undefined;
    expect(alternative?.[0]).toEqual({ evaluations: { some: { type: "finale" } } });
    const limite = (alternative?.[1] as { session: { dateFin: { lte: Date } } }).session.dateFin
      .lte;
    // DELAI_EMISSION_SANS_EVALUATION_JOURS = 3 : le délai de R05 (2 j) + 1 jour.
    // Sur la même borne, R05 (07:00) ne laissait que deux heures avant le cron.
    // 3e relecture A09 : R05 + 2 jours (4 j) garantit ≥ 24 h entre R05 et
    // l'émission, quelle que soit l'heure de fin de session.
    expect(Math.abs(limite.getTime() - (avant - 4 * 86_400_000))).toBeLessThan(60_000);
  });

  it("D2 : ne filtre plus les exclus ni les abandons — la pièce des heures suivies leur est due", async () => {
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-09-14T09:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.statut).toBeUndefined();
  });

  // 🔴 2026-09-05 — L'ASYMÉTRIE FERMÉE.
  //
  // L'attestation est due au STAGIAIRE (L.6353-1) ; le certificat de réalisation
  // est dû au FINANCEUR (R.6313-3). Le second exigeait un taux MESURÉ et une
  // trace vérifiable ; le premier n'exigeait qu'une évaluation, et seulement
  // dans ce cron — le clic admin, lui, n'exigeait RIEN. La pièce due à la
  // personne était donc la moins gardée des deux.
  //
  // Le service refuse désormais sans ces preuves. Le cron pré-filtre sur les
  // MÊMES faits, pour ne pas transformer des dossiers incomplets en erreurs
  // dans le journal du matin.
  it("n'émet pas sans taux de présence MESURÉ — un taux inconnu n'est pas un taux de 0 %", async () => {
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-09-05T09:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.tauxPresencePct).toEqual({ not: null });
  });

  it("n'émet pas sans trace d'assiduité : signature au registre OU relevé importé", async () => {
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-09-05T09:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.OR).toEqual([
      { emargementSignatures: { some: { revokedAt: null } } },
      {
        presences: {
          some: {
            source: { in: ["import_zoom", "import_teams", "import_meet"] },
            importId: { not: null },
          },
        },
      },
    ]);
  });

  it("DIT combien de dossiers il a écartés faute de preuve, au lieu de les taire", async () => {
    // Témoin POSITIF non nul : dix zéros ne distinguent pas « rien à signaler »
    // d'un compteur qui ne mesure rien. 4 éligibles (évalués ou délai écoulé),
    // 1 retenu ⇒ 3 écartés.
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: "enroll-complet", session: { id: "s1" } },
    ]);
    mockPrisma.enrollment.count
      .mockResolvedValueOnce(2) // en attente d'évaluation, délai de grâce en cours
      .mockResolvedValueOnce(4); // éligibles côté évaluation (dont le seul retenu)
    const journal = vi.spyOn(console, "log").mockImplementation(() => {});

    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-09-05T09:00:00Z",
    });

    const ligne = journal.mock.calls.map((c) => String(c[0])).find((l) => l.includes("générées"));
    journal.mockRestore();

    expect(ligne).toContain("2 en attente d'évaluation finale");
    expect(ligne).toContain("3 sans taux mesuré ni trace d'assiduité");
  });

  it("compte séparément les inscrits en attente d'évaluation DANS le délai de grâce", async () => {
    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-08-03T09:00:00Z",
    });

    const where = mockPrisma.enrollment.count.mock.calls[0]?.[0]?.where;
    expect(where?.evaluations).toEqual({ none: { type: "finale" } });
    // Passé le délai, l'inscrit n'est plus « en attente » : il reçoit sa pièce.
    expect(where?.session).toEqual({ statut: "realisee", dateFin: { gt: expect.any(Date) } });
  });

  it("génère l'attestation des inscrits que la requête a retenus", async () => {
    const { genererAttestationPourEnrollment } =
      await import("@/server/qualiopi/evaluations/attestation-service");
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: "enroll-evalue-1", session: { id: "s1" } },
      { id: "enroll-evalue-2", session: { id: "s1" } },
    ]);

    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-08-03T09:00:00Z",
    });

    expect(genererAttestationPourEnrollment).toHaveBeenCalledTimes(2);
    // Le cron se DÉCLARE automatique : le service refuse alors d'émettre pour
    // 0 h suivie (2e relecture A09), ce qu'il accepte d'un geste humain.
    expect(genererAttestationPourEnrollment).toHaveBeenCalledWith("enroll-evalue-1", {
      automatique: true,
    });
    expect(genererAttestationPourEnrollment).toHaveBeenCalledWith("enroll-evalue-2", {
      automatique: true,
    });
  });

  it("🔴 ne compte PAS « générée » une attestation qui n'a produit AUCUNE pièce", async () => {
    // Défaut mesuré en dev le 2026-08-26 : la valeur de retour était JETÉE et
    // `ok++` s'incrémentait quoi qu'il arrive. `resultat: "aucune"` — aucune
    // pièce produite — était compté comme une génération. Journal : « 1
    // générées » ; base : ZÉRO ligne `DocumentGenere`.
    //
    // Depuis l'audit initial 2026-09-14 (présence faible, exclus et abandons :
    // tous reçoivent une pièce), le service ne rend plus « aucune » au cron que
    // lorsqu'une génération concurrente tient déjà l'inscription (claim perdu).
    //
    // Les données restaient saines. C'est le compte rendu qui mentait, et c'est
    // lui qu'un humain lit le matin pour croire la chaîne en ordre.
    //
    // Même famille que `D5-1-C2` (convocation-j5) et que les six fonctions
    // d'envoi alignées le 2026-08-20 : ici, le membre oublié.
    const { genererAttestationPourEnrollment } =
      await import("@/server/qualiopi/evaluations/attestation-service");
    const mock = genererAttestationPourEnrollment as ReturnType<typeof vi.fn>;
    mock.mockResolvedValue({ resultat: "aucune", documentId: null });
    mockPrisma.enrollment.findMany.mockResolvedValue([
      { id: "enroll-absent", session: { id: "s1" } },
    ]);
    const journal = vi.spyOn(console, "log").mockImplementation(() => {});

    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-08-03T09:00:00Z",
    });

    const ligne = journal.mock.calls.map((c) => String(c[0])).find((l) => l.includes("générées"));
    journal.mockRestore();

    expect(ligne, "le cron ne journalise plus son compte rendu").toBeDefined();
    expect(
      ligne,
      "le journal annonce une attestation générée alors qu'aucune pièce n'a été produite",
    ).toContain("0 générées");
    expect(
      ligne,
      "le cas « aucune pièce produite » doit être DIT, pas seulement retiré du compte",
    ).toContain("1 sans pièce");
    // Relecture A09 (#1087) : le cron ne sélectionne jamais d'inscription
    // « exclue ou en abandon » pour cette raison-là — le libellé ne peut pas le dire.
    expect(ligne).not.toContain("exclue ou en abandon");
    expect(ligne).not.toContain("présence sous le seuil");
  });

  it("🔴 DIT combien d'inscrits à 0 h suivie il n'a PAS émis — l'alerte les porte", async () => {
    // 2e relecture A09 : un inscrit jamais connecté recevait une pièce qui
    // certifiait un suivi. Le cron n'émet rien pour 0 h ; il le compte à part.
    const { genererAttestationPourEnrollment } =
      await import("@/server/qualiopi/evaluations/attestation-service");
    const mock = genererAttestationPourEnrollment as ReturnType<typeof vi.fn>;
    mock.mockResolvedValue({ resultat: "aucune", documentId: null, raison: "zero_heure_suivie" });
    mockPrisma.enrollment.findMany.mockResolvedValue([{ id: "enroll-0h", session: { id: "s1" } }]);
    const journal = vi.spyOn(console, "log").mockImplementation(() => {});

    await formationCronsHandler({
      type: "formation-crons.attestations-auto",
      tick: "2026-09-14T09:00:00Z",
    });

    const ligne = journal.mock.calls.map((c) => String(c[0])).find((l) => l.includes("générées"));
    journal.mockRestore();
    mock.mockResolvedValue({ resultat: "complete", documentId: "doc-1" });

    expect(ligne).toContain("0 générées");
    expect(ligne).toContain("1 à 0 h suivie");
    expect(ligne).toContain("0 sans pièce");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// satisfaction-j1 / suivi-j30 — rattrapage sans fenêtre
//
// 🔴 Régression de production 2026-08-03. Les deux crons sélectionnaient sur une
// fenêtre glissante de 24 h ET exigeaient `statut = realisee` au même passage.
// Une session clôturée avec un jour de retard sortait de la fenêtre et ne
// recevait JAMAIS son questionnaire. Sur le premier dossier réel : 0 appréciation
// recueillie, indicateurs 8 et 30 vides.
//
// Le test porte sur le `where` — le défaut n'était pas la boucle d'envoi mais le
// critère de sélection. Compter les appels aurait laissé repasser la régression.
// ─────────────────────────────────────────────────────────────────────────────
describe("questionnaires — rattrapage sans fenêtre glissante", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    mockPrisma.enrollment.findMany.mockResolvedValue([]);
  });

  it("satisfaction-j1 sélectionne sur l'ABSENCE d'envoi, pas sur une tranche horaire", async () => {
    await formationCronsHandler({
      type: "formation-crons.satisfaction-j1",
      tick: "2026-08-03T08:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.questionnaires).toEqual({
      some: { type: "satisfaction_chaud", envoyeAt: null, reponduAt: null },
    });
    expect(where?.session?.statut).toBe("realisee");
  });

  it("suivi-j30 applique le même rattrapage sur la seconde source d'appréciation", async () => {
    await formationCronsHandler({
      type: "formation-crons.suivi-j30",
      tick: "2026-08-03T08:00:00Z",
    });

    const where = mockPrisma.enrollment.findMany.mock.calls[0]?.[0]?.where;
    expect(where?.questionnaires).toEqual({
      some: { type: "satisfaction_froid", envoyeAt: null, reponduAt: null },
    });
  });

  it("marque `envoyeAt` après envoi — sans quoi le rattrapage renverrait en boucle", async () => {
    mockPrisma.enrollment.findMany.mockResolvedValue([{ id: "enroll-1" }]);

    await formationCronsHandler({
      type: "formation-crons.satisfaction-j1",
      tick: "2026-08-03T08:00:00Z",
    });

    expect(mockPrisma.questionnaire.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          enrollmentId: "enroll-1",
          type: "satisfaction_chaud",
          envoyeAt: null,
        }),
      }),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Relances questionnaires + enquête entreprise (2026-08-04)
// ─────────────────────────────────────────────────────────────────────────────

describe("formation-crons.relance-questionnaires", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
  });

  it("relance chaque questionnaire dû, une erreur n'arrête pas les suivants", async () => {
    mockPrisma.questionnaire.findMany.mockResolvedValue([
      { id: "q-1" },
      { id: "q-2" },
      { id: "q-3" },
    ]);
    // q-2 échoue (ex. stagiaire sans email) — q-3 doit quand même partir.
    mockEnvoyerRelance
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("email manquant"))
      .mockResolvedValueOnce(undefined);

    await expect(
      formationCronsHandler({
        type: "formation-crons.relance-questionnaires",
        tick: "2026-08-04T08:30:00Z",
      }),
    ).resolves.toBeUndefined();

    expect(mockEnvoyerRelance).toHaveBeenCalledTimes(3);
    expect(mockEnvoyerRelance).toHaveBeenNthCalledWith(3, "q-3");
  });

  it("le plafond de 2 relances est STRUCTUREL dans la sélection", async () => {
    // 🔴 Vérifié par réintroduction : si quelqu'un ajoute une branche
    // `relanceCount: 2` (ou remplace le OR par un simple envoyeAt ≤ J-3),
    // ce test rougit — c'est la seule garde contre le harcèlement par email.
    mockPrisma.questionnaire.findMany.mockResolvedValue([]);

    await formationCronsHandler({
      type: "formation-crons.relance-questionnaires",
      tick: "2026-08-04T08:30:00Z",
    });

    const where = (
      mockPrisma.questionnaire.findMany.mock.calls[0]![0] as {
        where: {
          reponduAt: null;
          envoyeAt: { not: null; gte: Date };
          OR: Array<{ relanceCount: number }>;
        };
      }
    ).where;

    // Sans réponse uniquement, et jamais au-delà de 90 jours.
    expect(where.reponduAt).toBeNull();
    expect(where.envoyeAt.gte).toBeInstanceOf(Date);
    // Exactement deux branches : relanceCount 0 (J+3) et 1 (J+7 après la 1ʳᵉ).
    expect(where.OR.map((b) => b.relanceCount).sort()).toEqual([0, 1]);
  });
});

describe("formation-crons.enquete-entreprise-j30", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
  });

  it("envoie l'enquête aux sessions réalisées ≥ J+30 puis marque envoyeAt", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([{ id: "sess-1" }]);
    // 🔴 `D5-1-C1` (2026-08-20) — `undefined` était l'ancien contrat
    // (`Promise<void>`). L'envoi rend désormais un booléen, et le cron ne pose
    // `envoyeAt` que s'il vaut `true` : garder `undefined` ferait tester le
    // chemin d'ÉCHEC en croyant tester le nominal.
    mockEnvoyerEnquete.mockResolvedValue(true);
    mockPrisma.questionnaire.updateMany.mockResolvedValue({ count: 1 });

    await formationCronsHandler({
      type: "formation-crons.enquete-entreprise-j30",
      tick: "2026-08-04T08:15:00Z",
    });

    expect(mockEnvoyerEnquete).toHaveBeenCalledTimes(1);
    expect(mockEnvoyerEnquete).toHaveBeenCalledWith("sess-1");
    // Le marquage envoyeAt ne cible QUE l'enquête entreprise de cette session.
    expect(mockPrisma.questionnaire.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: "satisfaction_entreprise",
          envoyeAt: null,
          enrollment: { sessionId: "sess-1" },
        }),
        data: { envoyeAt: expect.any(Date) },
      }),
    );

    // Idempotence : la sélection exclut les sessions déjà enquêtées.
    const where = (
      mockPrisma.trainingSession.findMany.mock.calls[0]![0] as {
        where: { statut: string; NOT: unknown };
      }
    ).where;
    expect(where.statut).toBe("realisee");
    expect(where.NOT).toEqual({
      enrollments: {
        some: {
          questionnaires: {
            some: { type: "satisfaction_entreprise", envoyeAt: { not: null } },
          },
        },
      },
    });
  });

  it("🔴 n'écrit JAMAIS à un client PARTICULIER — le gabarit dit « votre entreprise »", async () => {
    // Défaut mesuré en dev le 2026-08-26 : la sélection ne portait que sur
    // `contactEmail`, jamais sur le TYPE du client. « Camille Berger », client
    // particulier, recevait l'enquête — et le gabarit n'a rien de neutre :
    // « Votre avis d'entreprise cliente », « ce que votre entreprise a pensé »,
    // « les effets attendus dans votre activité ». Un particulier qui a payé
    // SA PROPRE formation se voyait demander l'avis de son entreprise sur le
    // stage de son salarié.
    //
    // Deux dégâts : la personne reçoit un message absurde, ET l'indicateur
    // « satisfaction entreprise » se remplit de réponses qui ne viennent
    // d'aucune entreprise.
    //
    // ⚠️ Cette assertion manquait alors que le test voisin vérifiait déjà
    // `where.statut` et `where.NOT` : la garde lisait la sélection SANS lire
    // la clause qui décide À QUI l'on écrit.
    mockPrisma.trainingSession.findMany.mockResolvedValue([]);

    await formationCronsHandler({
      type: "formation-crons.enquete-entreprise-j30",
      tick: "2026-08-04T08:15:00Z",
    });

    const where = (
      mockPrisma.trainingSession.findMany.mock.calls[0]![0] as {
        where: { client?: { type?: string } };
      }
    ).where;
    expect(
      where.client?.type,
      "la sélection de l'enquête ENTREPRISE ne filtre plus sur le type de client : " +
        "un particulier va recevoir un message qui lui parle de son entreprise",
    ).toBe("entreprise");
  });

  it("échec d'envoi → envoyeAt N'EST PAS marqué (la session reste candidate)", async () => {
    // 🔴 Marquer avant d'avoir envoyé transformerait tout échec transitoire en
    // enquête définitivement perdue — le contraire exact du bug satisfaction-j1
    // (fenêtre ratée = questionnaire perdu à vie) qu'on vient de payer.
    mockPrisma.trainingSession.findMany.mockResolvedValue([{ id: "sess-ko" }]);
    mockEnvoyerEnquete.mockRejectedValue(new Error("contact client sans email"));

    await expect(
      formationCronsHandler({
        type: "formation-crons.enquete-entreprise-j30",
        tick: "2026-08-04T08:15:00Z",
      }),
    ).resolves.toBeUndefined();

    expect(mockPrisma.questionnaire.updateMany).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests handleDevisExpiration — expiration + relance J+3 (parcours vente)
//
// Deux mécaniques dans le même passage quotidien : l'échéance passe les devis
// `envoye → expire`, puis les devis encore vivants mais muets depuis 3 jours
// reçoivent une PROPOSITION de relance (hub facturation, envoi = clic admin).
// ─────────────────────────────────────────────────────────────────────────────

describe("handleDevisExpiration — expiration + relance J+3 (via formationCronsHandler)", () => {
  const JOUR_MS = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
    // L'expiration verrouille les lignes puis les écrit, dans une transaction.
    mockPrisma.$transaction.mockImplementation(async (f: (tx: unknown) => unknown) =>
      f({ ...mockPrisma, $queryRaw: vi.fn(async () => []) }),
    );
    mockPrisma.devis.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.devis.findMany.mockResolvedValue([]);
    mockPrisma.relanceProposee.findFirst.mockResolvedValue(null);
    mockPrisma.relanceProposee.create.mockResolvedValue({ id: "relance-1" });
    // L'expiration écrit dans une transaction : la doublure exécute la fonction reçue avec un
    // `tx` qui porte la lecture verrouillante et les mêmes `devis.*` que `prisma`.
    queryRaw.mockResolvedValue([]);
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: { $queryRaw: typeof queryRaw; devis: typeof mockPrisma.devis }) => unknown) =>
        fn({ $queryRaw: queryRaw, devis: mockPrisma.devis }),
    );
  });

  const queryRaw = vi.fn();

  const devisDormant = (joursDepuisEnvoi: number) => ({
    id: "dev-1",
    numero: "AXI-DEV-2026-042",
    dateValidite: new Date(Date.now() + 20 * JOUR_MS),
    sentAt: new Date(Date.now() - joursDepuisEnvoi * JOUR_MS),
    client: { raisonSociale: "INVEST SUN" },
  });

  const lancer = () =>
    formationCronsHandler({
      type: "formation-crons.devis-expiration",
      tick: "2026-08-05T06:45:00Z",
    });

  it("passe les devis échus envoye→expire (statut seul, jamais d'email)", async () => {
    await lancer();

    const arg = mockPrisma.devis.updateMany.mock.calls[0]![0] as {
      where: { statut: string; dateValidite: { lt: Date } };
      data: { statut: string };
    };
    expect(arg.where.statut).toBe("envoye");
    expect(arg.data.statut).toBe("expire");
  });

  it("verrouille les devis candidats AVANT de les faire expirer", async () => {
    await lancer();

    expect(queryRaw).toHaveBeenCalledOnce();
    expect(String(queryRaw.mock.calls[0]![0])).toMatch(/FOR NO KEY UPDATE/);
    expect(queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      mockPrisma.devis.updateMany.mock.invocationCallOrder[0]!,
    );
  });

  it("propose UNE relance J+3 pour un devis envoyé sans réponse depuis 3 jours", async () => {
    mockPrisma.devis.findMany.mockResolvedValue([devisDormant(4)]);

    await lancer();

    // La sélection ne vise que les devis encore `envoye`, expédiés il y a ≥ 3 j.
    const sel = mockPrisma.devis.findMany.mock.calls[0]![0] as {
      where: { statut: string; sentAt: { not: null; lte: Date } };
    };
    expect(sel.where.statut).toBe("envoye");
    expect(Date.now() - sel.where.sentAt.lte.getTime()).toBeGreaterThanOrEqual(3 * JOUR_MS - 1000);

    expect(mockPrisma.relanceProposee.create).toHaveBeenCalledTimes(1);
    const create = mockPrisma.relanceProposee.create.mock.calls[0]![0] as {
      data: { type: string; palier: string; devisId: string; suggestion: string };
    };
    expect(create.data.type).toBe("devis_sans_reponse");
    expect(create.data.palier).toBe("j3");
    expect(create.data.devisId).toBe("dev-1");
    expect(create.data.suggestion).toContain("AXI-DEV-2026-042");
  });

  it("IDEMPOTENT : une relance déjà proposée sur ce devis n'est jamais doublée", async () => {
    mockPrisma.devis.findMany.mockResolvedValue([devisDormant(10)]);
    mockPrisma.relanceProposee.findFirst.mockResolvedValue({ id: "deja-la" });

    await lancer();

    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  it("aucun devis dormant → aucune relance", async () => {
    await lancer();
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  // ── A4 : un devis déjà signé par le client n'expire plus avant la contresignature ──
  //
  // Le filtre est posé DANS la requête (jamais une liste d'ids calculée avant) :
  // une signature peut arriver entre deux requêtes. Le mock Prisma ne sait pas
  // évaluer un filtre de relation ; ces tests évaluent donc le `where` reçu sur
  // un petit jeu de devis, pour vérifier le COMPORTEMENT et pas la forme.
  type SigFixture = { partie: string; revokedAt: Date | null };
  type PieceFixture = { annuleeAt: Date | null; signatures: SigFixture[] };
  type DevisFixture = {
    id: string;
    statut: string;
    dateValidite: Date;
    sentAt: Date;
    documentGenere: PieceFixture | null;
  };
  type Condition =
    | { documentGenereId: null }
    | { documentGenere: { annuleeAt: { not: null } } }
    | {
        documentGenere: {
          signatures: { none: { partie?: string; revokedAt?: null } };
        };
      };
  type WhereDevis = {
    statut?: string;
    dateValidite?: { lt: Date };
    OR?: Condition[];
  };

  const correspondCondition = (d: DevisFixture, c: Condition): boolean => {
    if ("documentGenereId" in c) return d.documentGenere === null;
    const f = c.documentGenere;
    // Une relation optionnelle absente ne satisfait JAMAIS un filtre de relation
    // (comme en SQL) : seul `documentGenereId: null` couvre le devis sans pièce.
    if (d.documentGenere === null) return false;
    if ("annuleeAt" in f) return d.documentGenere.annuleeAt !== null;
    const none = f.signatures.none;
    return !d.documentGenere.signatures.some(
      (s) =>
        (none.partie === undefined || s.partie === none.partie) &&
        (none.revokedAt === undefined || s.revokedAt === null),
    );
  };

  const correspond = (d: DevisFixture, where: WhereDevis): boolean => {
    if (where.statut !== undefined && d.statut !== where.statut) return false;
    if (where.dateValidite !== undefined && !(d.dateValidite < where.dateValidite.lt)) return false;
    if (where.OR !== undefined && !where.OR.some((c) => correspondCondition(d, c))) return false;
    return true;
  };

  const brancherBase = (base: DevisFixture[]) => {
    mockPrisma.devis.updateMany.mockImplementation(
      async (a: { where: WhereDevis; data: { statut: string } }) => {
        let n = 0;
        for (const d of base) {
          if (correspond(d, a.where)) {
            d.statut = a.data.statut;
            n++;
          }
        }
        return { count: n };
      },
    );
    mockPrisma.devis.findMany.mockImplementation(async (a: { where: WhereDevis }) =>
      base.filter((d) => correspond(d, a.where)).map((d) => ({ ...devisDormant(4), id: d.id })),
    );
  };

  const echu = (documentGenere: PieceFixture | null): DevisFixture => ({
    id: "dev-a4",
    statut: "envoye",
    dateValidite: new Date(Date.now() - JOUR_MS),
    sentAt: new Date(Date.now() - 10 * JOUR_MS),
    documentGenere,
  });

  it("A4 — devis signé par le client puis échu : reste « envoye » et n'est pas relancé", async () => {
    const d = echu({ annuleeAt: null, signatures: [{ partie: "client", revokedAt: null }] });
    brancherBase([d]);

    await lancer();

    expect(d.statut).toBe("envoye");
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
  });

  it("le dernier jour de validité, le devis reste « envoye » jusqu'à minuit à Paris", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 08 h 45 à Paris le 15 juillet ; validité enregistrée à midi (Paris) le même jour.
    vi.setSystemTime(new Date("2026-07-15T06:45:00Z"));
    try {
      const dernierJour = { ...echu(null), dateValidite: new Date("2026-07-15T10:00:00Z") };
      const veille = {
        ...echu(null),
        id: "dev-veille",
        dateValidite: new Date("2026-07-14T21:59:59Z"),
      };
      brancherBase([dernierJour, veille]);

      await lancer();

      expect(dernierJour.statut).toBe("envoye");
      expect(veille.statut).toBe("expire");
    } finally {
      vi.useRealTimers();
    }
  });

  it("A4 — devis non signé puis échu : passe « expire »", async () => {
    const d = echu({ annuleeAt: null, signatures: [] });
    brancherBase([d]);

    await lancer();

    expect(d.statut).toBe("expire");
  });

  it("A4 — signature du client annulée puis échu : passe « expire »", async () => {
    const d = echu({ annuleeAt: null, signatures: [{ partie: "client", revokedAt: new Date() }] });
    brancherBase([d]);

    await lancer();

    expect(d.statut).toBe("expire");
  });

  it("A4 — devis SANS pièce générée, échu : passe « expire »", async () => {
    const d = echu(null);
    brancherBase([d]);

    await lancer();

    expect(d.statut).toBe("expire");
  });

  it("A4 — pièce ANNULÉE portant une signature client, échu : passe « expire »", async () => {
    const d = echu({ annuleeAt: new Date(), signatures: [{ partie: "client", revokedAt: null }] });
    brancherBase([d]);

    await lancer();

    expect(d.statut).toBe("expire");
  });

  it("A4 — le filtre positif est dans la requête d'expiration ET dans la sélection J+3", async () => {
    await lancer();

    const attendu = [
      { documentGenereId: null },
      { documentGenere: { annuleeAt: { not: null } } },
      { documentGenere: { signatures: { none: { partie: "client", revokedAt: null } } } },
    ];
    const upd = mockPrisma.devis.updateMany.mock.calls[0]![0] as { where: WhereDevis };
    const sel = mockPrisma.devis.findMany.mock.calls[0]![0] as { where: WhereDevis };
    expect(upd.where.OR).toEqual(attendu);
    expect(sel.where.OR).toEqual(attendu);
    // Jamais de NOT : la traduction SQL d'un NOT sur relation optionnelle est ambiguë.
    expect(upd.where).not.toHaveProperty("NOT");
    expect(sel.where).not.toHaveProperty("NOT");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Positionnement (2026-08-19) — l'envoi doit laisser une TRACE
//
// 🔴 Le cron sélectionnait sur l'ÉTAT (« jamais répondu ») mais n'écrivait rien
// après un envoi initial : `envoyeAt` restait nul, `gestePositionnement` rendait
// « envoyer » au passage suivant, et le stagiaire recevait le même e-mail chaque
// matin — jusqu'à quinze fois sur l'horizon de 15 jours. Le plafond de relances
// ne bornait rien non plus, puisque la branche « relancer » n'était jamais
// atteinte. Ces tests relisent l'état entre deux passages : c'est le seul
// montage capable de distinguer « idempotent » de « renvoie tout ».
// ─────────────────────────────────────────────────────────────────────────────

describe("handlePositionnement — deux passages, UN SEUL envoi", () => {
  const JOUR_MS = 24 * 60 * 60 * 1000;

  let ligne: {
    id: string;
    envoyeAt: Date | null;
    reponduAt: Date | null;
    relanceCount: number;
    derniereRelanceAt: Date | null;
    enrollment: { session: { dateDebut: Date } };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];

    ligne = {
      id: "q-pos-1",
      envoyeAt: null,
      reponduAt: null,
      relanceCount: 0,
      derniereRelanceAt: null,
      // Session dans 10 jours : sous l'horizon de 15 j, et pas encore commencée.
      enrollment: { session: { dateDebut: new Date(Date.now() + 10 * JOUR_MS) } },
    };

    // La requête réelle ne filtre PAS sur `envoyeAt` : la ligne reste rendue
    // après l'envoi. C'est `gestePositionnement` qui doit alors dire « rien » —
    // encore faut-il que l'état qu'il lit ait été écrit.
    mockPrisma.questionnaire.findMany.mockImplementation(async () => [{ ...ligne }]);
    // La marque d'envoi passe par `updateMany` (muet à zéro ligne, comme
    // satisfaction-j1) ; la relance, elle, passe par `update`. Les deux mocks
    // partagent la même ligne en mémoire, sans quoi le second passage relirait
    // un état qui n'a pas bougé et le test ne prouverait rien.
    mockPrisma.questionnaire.updateMany.mockImplementation(
      async (args: { where: { id: string; envoyeAt?: null }; data: Record<string, unknown> }) => {
        // `envoyeAt: null` au `where` ferme la course entre deux passages : une
        // ligne déjà marquée n'est pas réécrite.
        if (args.where.envoyeAt === null && ligne.envoyeAt !== null) return { count: 0 };
        if (args.data["envoyeAt"] instanceof Date) {
          ligne.envoyeAt = args.data["envoyeAt"];
          return { count: 1 };
        }
        return { count: 0 };
      },
    );
    mockPrisma.questionnaire.update.mockImplementation(
      async (args: { where: { id: string; envoyeAt?: null }; data: Record<string, unknown> }) => {
        if (args.data["derniereRelanceAt"] instanceof Date) {
          ligne.derniereRelanceAt = args.data["derniereRelanceAt"];
          ligne.relanceCount += 1;
        }
        return { ...ligne };
      },
    );
    mockPrisma.questionnaire.count.mockResolvedValue(0);
    mockEnvoyerPositionnement.mockResolvedValue(undefined);
  });

  const lancer = () =>
    formationCronsHandler({
      type: "formation-crons.positionnement",
      tick: "2026-08-19T07:30:00Z",
    });

  it("DEUX passages consécutifs n'envoient qu'UN e-mail au stagiaire", async () => {
    // 🔴 `D5-1-C1` (2026-08-20) — l'envoi rend désormais un BOOLÉEN, et le cron
    // ne pose la trace que s'il vaut `true`. On le déclare ici, dans le test :
    // Vitest réinitialise les doubles après les `beforeEach` (vérifié
    // empiriquement), donc ni la fabrique du `vi.mock` ni un hook ne tiennent.
    // C'est aussi plus lisible : ce test dit « l'envoi réussit », au lieu de
    // le supposer.
    mockEnvoyerPositionnement.mockResolvedValue(true);
    await lancer();
    await lancer();

    expect(mockEnvoyerPositionnement).toHaveBeenCalledTimes(1);
    expect(mockEnvoyerPositionnement).toHaveBeenCalledWith("q-pos-1");
    // La trace est ce qui rend le second passage muet.
    expect(ligne.envoyeAt).toBeInstanceOf(Date);
  });

  it("échec d'envoi → AUCUNE trace posée, et le passage suivant RÉESSAIE", async () => {
    // 🔴 Marquer avant l'enqueue ferait mentir la colonne dès que la file est
    // indisponible : un positionnement définitivement perdu, sans rattrapage.
    // Le premier passage échoue, les suivants réussissent : `Once` s'applique
    // au premier appel, `mockResolvedValue` aux autres.
    mockEnvoyerPositionnement.mockResolvedValue(true);
    mockEnvoyerPositionnement.mockRejectedValueOnce(new Error("file indisponible"));

    await expect(lancer()).resolves.toBeUndefined();

    expect(ligne.envoyeAt).toBeNull();
    expect(mockPrisma.questionnaire.updateMany).not.toHaveBeenCalled();

    await lancer();

    expect(mockEnvoyerPositionnement).toHaveBeenCalledTimes(2);
    expect(ligne.envoyeAt).toBeInstanceOf(Date);
  });

  it("🔴 L04 : positionnement retenu faute de convention signée → rien ne part, aucune trace", async () => {
    mockEnvoyerPositionnement.mockResolvedValue(true);
    vi.mocked(positionnementsRetenusFauteDeConvention).mockResolvedValueOnce(new Set(["q-pos-1"]));

    await lancer();

    expect(positionnementsRetenusFauteDeConvention).toHaveBeenCalledWith(["q-pos-1"]);
    expect(mockEnvoyerPositionnement).not.toHaveBeenCalled();
    expect(ligne.envoyeAt).toBeNull();
    expect(mockPrisma.questionnaire.updateMany).not.toHaveBeenCalled();

    // Convention signée depuis : le passage suivant l'envoie.
    await lancer();
    expect(mockEnvoyerPositionnement).toHaveBeenCalledWith("q-pos-1");
    expect(ligne.envoyeAt).toBeInstanceOf(Date);
  });
});

describe("relance-questionnaires — le positionnement a son PROPRE canal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    //
    //
    delete process.env["DATABASE_URL"];
    mockPrisma.questionnaire.findMany.mockResolvedValue([]);
  });

  it("exclut le type positionnement de la sélection", async () => {
    // 🔴 Une fois `envoyeAt` posé, le positionnement devenait éligible ICI —
    // or ce cron ignore la date de début de session et relancerait donc un
    // positionnement jusqu'à 90 jours APRÈS le début de la formation, ce que
    // `gestePositionnement` interdit (la pièce serait datée et FAUSSE).
    await formationCronsHandler({
      type: "formation-crons.relance-questionnaires",
      tick: "2026-08-19T08:30:00Z",
    });

    const where = (
      mockPrisma.questionnaire.findMany.mock.calls[0]![0] as {
        where: { type?: { not: string } };
      }
    ).where;

    expect(where.type).toEqual({ not: "positionnement" });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Rappel J-7 (S5, 2026-08-26) — JAMAIS le même matin que la convocation
//
// 🔴 Défaut mesuré (AN-S6) : une session créée moins de 5,5 j avant son début
// recevait la convocation (cron horaire) ET le rappel J-7 (cron de 08:00) le
// MÊME matin — deux messages quasi identiques à quelques minutes d'écart, les
// drapeaux `convocationEnvoyeeAt` et `rappelJ7EnvoyeAt` n'étant jamais croisés.
// ─────────────────────────────────────────────────────────────────────────────

describe("handleRappelJ7 — la convocation doit être partie depuis ≥ 24 h", () => {
  const HEURE_MS = 60 * 60 * 1000;
  const mockEnvoyerRappelJ7 = envoyerRappelJ7 as ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["DATABASE_URL"];
    mockPrisma.trainingSession.findMany.mockResolvedValue([]);
    mockEnvoyerRappelJ7.mockResolvedValue(true);
  });

  const lancer = () =>
    formationCronsHandler({ type: "formation-crons.rappel-j7", tick: "2026-08-26T08:00:00Z" });

  it("🔴 un inscrit convoqué il y a 1 h → la session SAUTE son tour", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      {
        id: "sess-frais",
        dateDebut: new Date(Date.now() + 3 * 24 * HEURE_MS),
        enrollments: [{ convocationEnvoyeeAt: new Date(Date.now() - 1 * HEURE_MS) }],
      },
    ]);

    await lancer();

    // Le rattrapage par état le représentera demain : `rappelJ7EnvoyeAt`
    // reste nul, la session reste candidate — mais PAS ce matin.
    expect(mockEnvoyerRappelJ7).not.toHaveBeenCalled();
  });

  it("un inscrit convoqué il y a 25 h → la session est candidate", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      {
        id: "sess-mur",
        dateDebut: new Date(Date.now() + 3 * 24 * HEURE_MS),
        enrollments: [{ convocationEnvoyeeAt: new Date(Date.now() - 25 * HEURE_MS) }],
      },
    ]);

    await lancer();

    expect(mockEnvoyerRappelJ7).toHaveBeenCalledWith("sess-mur");
  });

  it("un inscrit JAMAIS convoqué → la session saute aussi (la convocation d'abord)", async () => {
    // Le cron de convocation est HORAIRE : il passera avant le prochain tour
    // du rappel. Rappeler avant d'avoir convoqué inverserait les deux pièces.
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      {
        id: "sess-non-convoquee",
        dateDebut: new Date(Date.now() + 3 * 24 * HEURE_MS),
        enrollments: [
          { convocationEnvoyeeAt: new Date(Date.now() - 25 * HEURE_MS) },
          { convocationEnvoyeeAt: null },
        ],
      },
    ]);

    await lancer();

    expect(mockEnvoyerRappelJ7).not.toHaveBeenCalled();
  });

  it("🔴 la décision passe par `dateDebut` : une session déjà commencée ne part pas", async () => {
    // Le prédicat est partagé avec la règle d'alerte (`rappelJ7EnvoyableA`) :
    // sans `dateDebut` sélectionné, il ne pourrait rien affirmer.
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      {
        id: "sess-commencee",
        dateDebut: new Date(Date.now() - 1 * HEURE_MS),
        enrollments: [{ convocationEnvoyeeAt: new Date(Date.now() - 48 * HEURE_MS) }],
      },
    ]);

    await lancer();

    expect(mockEnvoyerRappelJ7).not.toHaveBeenCalled();
    const args = mockPrisma.trainingSession.findMany.mock.calls[0]![0] as {
      select: { dateDebut?: boolean };
    };
    expect(args.select.dateDebut).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Liens d'émargement J-0 — sélection par ÉTAT, plus par fenêtre JOUR UTC
//
// 🔴 Résidu M2 : la sélection `dateDebut ∈ [minuit UTC ; minuit+24h[` au seul
// passage de 06:00 laissait sans lien toute session créée APRÈS ce passage —
// le cas ordinaire d'une session créée le matin même pour l'après-midi. Même
// correctif que convocation-j5 : l'état (aucun jeton vivant) + un passage
// horaire, et la borne basse devient « commencée depuis moins de 24 h ».
// ─────────────────────────────────────────────────────────────────────────────

describe("handleLiensEmargementJ0 — plus de fenêtre jour UTC aveugle", () => {
  const mockEnvoyerLiens = envoyerLiensPourSession as ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["DATABASE_URL"];
    mockPrisma.trainingSession.findMany.mockResolvedValue([]);
    mockEnvoyerLiens.mockResolvedValue({ ok: true, echecs: [] });
  });

  const lancer = () =>
    formationCronsHandler({
      type: "formation-crons.liens-emargement-j0",
      tick: "2026-08-26T10:05:00Z",
    });

  type WhereJ0 = {
    dateDebut: { gte?: Date; lt?: Date; lte?: Date };
    OR?: Array<{ dateDebut?: { gte: Date }; dateFin?: { gte: Date } }>;
    enrollments?: { some?: { emargementTokens?: { none?: Record<string, unknown> } } };
    AND?: unknown;
  };
  const whereJ0 = (): WhereJ0 =>
    (mockPrisma.trainingSession.findMany.mock.calls[0]![0] as { where: WhereJ0 }).where;

  it("🔴 borne basse = now-24h (état), plus le minuit UTC du jour", async () => {
    await lancer();

    const where = whereJ0();

    // Une session commencée il y a 4 h — créée à 10 h, après l'ancien passage
    // unique de 06:00 — doit rester dans la sélection : la borne basse est
    // « il y a 24 h », pas « minuit UTC ».
    const borneBasseAttendue = Date.now() - 24 * 60 * 60 * 1000;
    const parDebut = where.OR?.find((c) => c.dateDebut !== undefined)?.dateDebut?.gte;
    expect(parDebut).toBeInstanceOf(Date);
    expect(
      Math.abs((parDebut as Date).getTime() - borneBasseAttendue),
      "la borne basse est retombée sur minuit UTC : une session créée après le " +
        "passage du matin redevient invisible (résidu M2)",
    ).toBeLessThan(5000);

    // Le plafond reste la fin de la journée courante : on n'émet pas les liens
    // d'une session de demain.
    const now = new Date();
    const finJour =
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + 24 * 60 * 60 * 1000;
    const plafond = where.dateDebut.lt ?? where.dateDebut.lte;
    expect(plafond).toBeInstanceOf(Date);
    expect(Math.abs((plafond as Date).getTime() - finJour)).toBeLessThan(5000);
  });

  it("🔴 couvre CHAQUE journée d'une session en cours, pas les seules 24 h après son début", async () => {
    // Session de trois jours : un inscrit ajouté le deuxième jour n'était vu
    // par aucun passage, la borne basse portant sur `dateDebut` seule.
    await lancer();
    const parFin = whereJ0().OR?.find((c) => c.dateFin !== undefined)?.dateFin?.gte;
    expect(
      parFin,
      "aucune borne sur dateFin : une session de plusieurs jours sort du champ",
    ).toBeInstanceOf(Date);
    expect(Math.abs((parFin as Date).getTime() - (Date.now() - 24 * 60 * 60 * 1000))).toBeLessThan(
      5000,
    );
  });

  it("🔴 la garde est à la maille de l'INSCRIPTION, pas de la session", async () => {
    // L'ancienne garde (`enrollments: { none: … }`) écartait la session dès
    // qu'UN inscrit avait un lien remis : tous les autres restaient sans rien.
    await lancer();
    const where = whereJ0();
    const none = where.enrollments?.some?.emargementTokens?.none as
      { OR?: unknown[]; revokedAt?: null } | undefined;
    expect(none, "la sélection ne cherche plus un inscrit qui ATTEND son lien").toBeDefined();
    expect(none?.revokedAt).toBeNull();
    // Même règle que le prédicat en mémoire : remis, héritage, ouvert, du jour.
    expect(none?.OR).toHaveLength(4);
    expect(JSON.stringify(where.AND ?? null)).not.toContain('"none"');
  });

  it("une session servie l'est par envoyerLiensPourSession (origine cron, inscrits sans lien)", async () => {
    mockPrisma.trainingSession.findMany.mockResolvedValue([
      { id: "sess-1", numero: "AXI-SESS-2026-009", _count: { jours: 2 } },
    ]);

    await lancer();

    expect(mockEnvoyerLiens).toHaveBeenCalledWith({
      sessionId: "sess-1",
      origine: "cron-j0",
      cible: "sans_lien_remis",
    });
  });

  it("🔴 le passage horaire appelle les envois de confirmation de présence (lot présence 2/3)", async () => {
    await lancer();
    expect(envoyerConfirmationsPresence).toHaveBeenCalledTimes(1);
    expect(envoyerConfirmationsPresence).toHaveBeenCalledWith(expect.any(Date));
  });

  it("🔴 une erreur des envois de présence est journalisée et ne casse JAMAIS les rappels", async () => {
    vi.mocked(etatInterrupteurPourCron).mockResolvedValueOnce("actif");
    vi.mocked(envoyerConfirmationsPresence).mockRejectedValueOnce(new Error("boum présence"));
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(lancer()).resolves.toBeUndefined();

    // Les rappels de demi-journée sont partis, avant ou après : l'erreur ne les a pas empêchés.
    expect(envoyerRappelsDemiJournee).toHaveBeenCalledTimes(1);
    expect(erreurs.mock.calls.flat().join(" ")).toContain("boum présence");
    erreurs.mockRestore();
  });

  it("🔴 aucun nouveau job BullMQ : on réutilise le passage horaire liens-emargement-j0", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(source).not.toMatch(/formation-crons\.[a-z-]*presence/);
  });

  it("🔴 le cron est HORAIRE dans queues.ts — pas un unique passage à 06:00", async () => {
    // Structurel, comme le motif documenté sur convocation-j5 (queues.ts) :
    // l'état ne rattrape rien si le SEUL passage a lieu avant la création de
    // la session. `:05` pour ne pas percuter convocation-j5 à l'heure pile.
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    const bloc = source.slice(
      source.indexOf('type: "formation-crons.liens-emargement-j0"'),
      source.indexOf('jobId: "formation-crons-liens-emargement-j0-cron"'),
    );
    expect(bloc).toContain('pattern: "5 * * * *"');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Demande de CONTRESIGNATURE au formateur (2026-09-15)
// ─────────────────────────────────────────────────────────────────────────────

describe("formation-crons.demandes-contresignature — la demande part seule", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["DATABASE_URL"];
  });

  const lancer = () =>
    formationCronsHandler({
      // Le type est ajouté par ce lot : l'ancien worker l'ignore (warn), il ne
      // plante pas — et c'est le worker qui pose le planning, pas l'app.
      type: "formation-crons.demandes-contresignature",
      tick: "2026-09-16T16:25:00Z",
    } as Parameters<typeof formationCronsHandler>[0]);

  it("🔴 le type est BRANCHÉ sur le service de demande", async () => {
    const { envoyerDemandesContresignature } =
      await import("@/server/qualiopi/emargement/demande-contresignature");
    await lancer();
    expect(envoyerDemandesContresignature).toHaveBeenCalledTimes(1);
  });

  it("stub SSG → aucun appel", async () => {
    const { envoyerDemandesContresignature } =
      await import("@/server/qualiopi/emargement/demande-contresignature");
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    await lancer();
    delete process.env["DATABASE_URL"];
    expect(envoyerDemandesContresignature).not.toHaveBeenCalled();
  });

  it("🔴 planifié HORAIRE à :25 dans queues.ts — la fin d'une journée n'attend pas le lendemain", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    const debut = source.indexOf('type: "formation-crons.demandes-contresignature"');
    expect(debut, "le cron n'est pas planifié : la demande ne partirait jamais").toBeGreaterThan(0);
    const bloc = source.slice(
      debut,
      source.indexOf('jobId: "formation-crons-demandes-contresignature-cron"'),
    );
    expect(bloc).toContain('pattern: "25 * * * *"');
  });
});

describe("handleFacturesRetard — facture éteinte par avoir", () => {
  const JOUR_MS = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["DATABASE_URL"];
    mockPrisma.factureFormation.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.relanceProposee.findFirst.mockResolvedValue(null);
    mockPrisma.relanceProposee.create.mockResolvedValue({ id: "relance-1" });
  });

  // HT entièrement annulé par l'avoir, 1 centime de TVA d'arrondi restant.
  it("ni passage en retard ni proposition", async () => {
    mockPrisma.factureFormation.findMany.mockResolvedValue([
      {
        id: "fac-1",
        numero: "AXI-FACT-TEST-1",
        statut: "emise",
        echeanceAt: new Date(Date.now() - 45 * JOUR_MS),
        emiseAt: new Date(Date.now() - 90 * JOUR_MS),
        createdAt: new Date(Date.now() - 90 * JOUR_MS),
        montantHtCents: 1_000,
        montantTvaCents: 201,
        montantTtcCents: 1_201,
        client: { delaiPaiementJours: null },
        payments: [],
        avoirs: [{ montantHtCents: -1_000, montantTvaCents: -200, montantTtcCents: -1_200 }],
      },
    ]);

    await formationCronsHandler({
      type: "formation-crons.factures-retard",
      tick: "2026-08-02T06:30:00Z",
    });

    expect(mockPrisma.factureFormation.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.relanceProposee.create).not.toHaveBeenCalled();
    const select = mockPrisma.factureFormation.findMany.mock.calls[0]![0].select;
    expect(select.montantTvaCents).toBe(true);
    expect(select.avoirs.select.montantTvaCents).toBe(true);
  });
});
