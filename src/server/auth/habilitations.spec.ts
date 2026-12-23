/**
 * Tests NÉGATIFS de la matrice d'habilitation.
 *
 * 🔴 Le principe qui gouverne ce fichier : « une garde ne vaut que si elle
 * rougit ». Un test qui vérifie qu'un `admin` peut attester ne prouve rien —
 * l'ancien code le permettait déjà. Ce qui doit être verrouillé, c'est le REFUS.
 *
 * Chaque interdit de la matrice a donc son test négatif, et le test
 * d'exhaustivité (`ACTES_ENGAGEANTS`) empêche qu'un acte ajouté demain échappe
 * silencieusement à la vérification : ajouter une clé à `HABILITATIONS` sans
 * l'inscrire ici fait rougir la suite.
 */

import { describe, it, expect } from "vitest";
import {
  ACTES_ENGAGEANTS,
  HABILITATIONS,
  MOTIF_REFUS,
  actesAutorises,
  peutEcrire,
  peutEngager,
  type ActeEngageant,
} from "./habilitations";

/** Les actes que seul le `super_admin` peut poser (règle du dirigeant) : une liste fermée, vérifiée ci-dessous. */
const ACTES_SUPER_ADMIN_SEUL: ReadonlyArray<ActeEngageant> = [
  "affecter_de_force",
  "ajouter_cartes_affiche",
  "decider_annonce",
  "piloter_interrupteurs_apporteurs",
  "publier_challenge",
  "valider_changement_iban",
  "valider_prime",
];

/** Rôles qui ne doivent JAMAIS engager l'organisme, quel que soit l'acte. */
const ROLES_NON_ENGAGEANTS = ["secretaire", "editor", "reader"] as const;

describe("matrice d'habilitation — tests négatifs", () => {
  it.each(ROLES_NON_ENGAGEANTS)("le rôle « %s » ne peut poser AUCUN acte engageant", (role) => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager(role, acte), `${role} ne doit pas pouvoir « ${acte} »`).toBe(false);
    }
    expect(actesAutorises(role)).toEqual([]);
  });

  it("le responsable qualité n'engage jamais l'organisme sur le contractuel ni le financier", () => {
    // Le RNQ lui confie la qualité de l'action (ind. 11/21/22), pas le contrat.
    expect(peutEngager("responsable_qualite", "conclure_devis")).toBe(false);
    expect(peutEngager("responsable_qualite", "facturer")).toBe(false);
    expect(peutEngager("responsable_qualite", "contresigner")).toBe(false);
    expect(peutEngager("responsable_qualite", "deposer_demande_financeur")).toBe(false);
  });

  it("un rôle inconnu, vide, nul ou indéfini est refusé — jamais autorisé par défaut", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager(undefined, acte)).toBe(false);
      expect(peutEngager(null, acte)).toBe(false);
      expect(peutEngager("", acte)).toBe(false);
      expect(peutEngager("Admin", acte)).toBe(false); // casse différente = rôle inconnu
      expect(peutEngager("responsable-qualite", acte)).toBe(false); // tiret ≠ underscore
    }
  });

  it("aucun acte n'est ouvert à tous : chaque acte a au moins un rôle exclu", () => {
    const TOUS_LES_ROLES = [
      "super_admin",
      "admin",
      "responsable_qualite",
      "secretaire",
      "editor",
      "reader",
    ];
    for (const acte of ACTES_ENGAGEANTS) {
      const exclus = TOUS_LES_ROLES.filter((r) => !peutEngager(r, acte));
      expect(
        exclus.length,
        `« ${acte} » n'exclut personne — ce n'est pas un acte engageant`,
      ).toBeGreaterThan(0);
    }
  });
});

describe("matrice d'habilitation — invariants de structure", () => {
  it("la direction (super_admin, admin) peut poser TOUS les actes, sauf ceux du seul super_admin", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      expect(peutEngager("super_admin", acte), `super_admin bloqué sur « ${acte} »`).toBe(true);
      if (ACTES_SUPER_ADMIN_SEUL.includes(acte)) continue;
      expect(peutEngager("admin", acte), `admin bloqué sur « ${acte} »`).toBe(true);
    }
  });

  it("🔴 la liste des actes du seul super_admin est exacte : un acte de plus ou de moins doit rougir", () => {
    const reels = ACTES_ENGAGEANTS.filter(
      (a) => HABILITATIONS[a].length === 1 && HABILITATIONS[a][0] === "super_admin",
    );
    expect([...reels].sort()).toEqual([...ACTES_SUPER_ADMIN_SEUL].sort());
  });

  it("🔴 valider un changement d'IBAN d'apporteur est réservé au SEUL super_admin (règle du dirigeant)", () => {
    // Écrit en NÉGATIF sur chaque rôle exclu — `admin` compris, qui peut pourtant facturer.
    for (const role of [
      "admin",
      "responsable_qualite",
      "secretaire",
      "editor",
      "reader",
    ] as const) {
      expect(
        peutEngager(role, "valider_changement_iban"),
        `« ${role} » ne doit pas pouvoir valider un changement d'IBAN`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "valider_changement_iban")).toBe(true);
    expect(HABILITATIONS.valider_changement_iban).toEqual(["super_admin"]);
    // Rôle inconnu, vide ou nul : refusé.
    for (const role of [undefined, null, "", "Super_Admin", "superadmin"]) {
      expect(peutEngager(role, "valider_changement_iban")).toBe(false);
    }
    // La validation est un acte d'écriture : `super_admin` doit rester dans les rôles d'écriture.
    expect(peutEcrire("super_admin")).toBe(true);
  });

  it("chaque acte porte un motif de refus non vide — un bouton absent doit s'expliquer", () => {
    for (const acte of ACTES_ENGAGEANTS) {
      const motif = MOTIF_REFUS[acte];
      expect(motif, `« ${acte} » sans motif de refus`).toBeTruthy();
      expect(motif.trim().length).toBeGreaterThan(30);
    }
  });

  it("MOTIF_REFUS et HABILITATIONS couvrent exactement les mêmes actes", () => {
    expect(Object.keys(MOTIF_REFUS).sort()).toEqual(Object.keys(HABILITATIONS).sort());
  });

  it("les dix actes engageants attendus sont présents — un retrait doit rougir", () => {
    // ⚠️ Le titre disait « huit » alors que la liste en portait sept, depuis
    // l'ajout de `revoquer_signature`. Il en porte huit pour de bon depuis
    // l'ajout de `remunerer_formateur` (`D3`, 2026-09-05), neuf depuis
    // `rouvrir_dossier` (ADR 0060, 2026-09-30).
    // Verrou d'exhaustivité : retirer un acte de la matrice retire une garde du
    // serveur. Ce test rend ce retrait visible en revue, au lieu de le laisser
    // passer dans un diff de 40 fichiers.
    //
    // ✅ Il a ROUGI le 2026-08-20 à l'ajout de `revoquer_signature` (`D3-3-04`),
    // et c'était son travail : un acte engageant ne s'ajoute pas sans qu'on
    // décide, explicitement, qui peut le poser.
    const attendus: ActeEngageant[] = [
      "affecter_de_force",
      "ajouter_cartes_affiche",
      "attester",
      "conclure_devis",
      "contresigner",
      "decider_annonce",
      "deposer_demande_financeur",
      "ecrire_email_manuel",
      "facturer",
      "habiliter_formateur",
      "piloter_interrupteurs",
      "piloter_interrupteurs_apporteurs",
      "publier_challenge",
      "remunerer_formateur",
      "retirer_photo_apporteur",
      "revoquer_signature",
      "rouvrir_dossier",
      "valider_changement_iban",
      "valider_prime",
    ];
    expect([...ACTES_ENGAGEANTS].sort()).toEqual(attendus.sort());
  });

  /**
   * 🔴 `D3` — L'ARGENT QUI SORT EST GARDÉ COMME CELUI QUI ENTRE.
   *
   * Audit du 2026-09-05 : les quatre actions monétaires du module de
   * rémunération n'utilisaient que `requireAdminWrite`, qui autorise `editor`.
   * **Un compte éditorial pouvait créer le barème d'un formateur et marquer son
   * relevé « payé »** — alors que le même compte ne pouvait ni émettre une
   * facture ni contresigner, parce que ces deux-là passent par
   * `requireHabilitation`. Le code protégeait une seule direction du flux.
   *
   * 🔑 Écrit en NÉGATIF sur les rôles exclus, comme `revoquer_signature` :
   * ajouter un rôle à la matrice doit rougir ici, alors qu'une assertion
   * « contient super_admin et admin » resterait verte.
   */
  it("🔴 rémunérer un formateur est réservé à la DIRECTION, comme facturer", () => {
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "remunerer_formateur"),
        `« ${role} » ne doit pas pouvoir poser un barème ni déclarer un relevé payé`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "remunerer_formateur")).toBe(true);
    expect(peutEngager("admin", "remunerer_formateur")).toBe(true);
    // Et l'ALIGNEMENT lui-même : l'argent qui sort se garde exactement comme
    // celui qui entre. Deux listes qui divergeraient rouvriraient l'asymétrie.
    expect([...HABILITATIONS.remunerer_formateur].sort()).toEqual(
      [...HABILITATIONS.facturer].sort(),
    );
  });

  it("🔴 révoquer une signature est réservé à la DIRECTION seule", () => {
    // `D3-3-04`. Le responsable qualité peut attester et valider — c'est-à-dire
    // AJOUTER de la preuve. Retirer sa valeur à une preuve déjà recueillie n'est
    // pas le même geste, et ne relève pas de la même responsabilité.
    //
    // 🔑 Le test est écrit en NÉGATIF sur les rôles exclus, pas en positif sur
    // les rôles admis : ajouter un rôle à la matrice doit rougir ici, alors
    // qu'une assertion « contient super_admin et admin » resterait verte.
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "revoquer_signature"),
        `« ${role} » ne doit pas pouvoir révoquer une signature`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "revoquer_signature")).toBe(true);
    expect(peutEngager("admin", "revoquer_signature")).toBe(true);
  });

  it("🔴 rouvrir un dossier de session clos est réservé à la DIRECTION seule (ADR 0060)", () => {
    // Même raisonnement que `revoquer_signature` : rouvrir rend modifiable une
    // preuve déjà constituée. Écrit en NÉGATIF sur les rôles exclus.
    for (const role of ["responsable_qualite", "secretaire", "editor", "reader"] as const) {
      expect(
        peutEngager(role, "rouvrir_dossier"),
        `« ${role} » ne doit pas pouvoir rouvrir un dossier clos`,
      ).toBe(false);
    }
    expect(peutEngager("super_admin", "rouvrir_dossier")).toBe(true);
    expect(peutEngager("admin", "rouvrir_dossier")).toBe(true);
    expect([...HABILITATIONS.rouvrir_dossier].sort()).toEqual(
      [...HABILITATIONS.revoquer_signature].sort(),
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 LES DEUX MOITIÉS DE LA FRONTIÈRE DOIVENT RESTER D'ACCORD
//
// Trouvé le 2026-08-17 : `requireAdminWrite` portait SA propre liste de rôles,
// écrite en dur, et `responsable_qualite` / `secretaire` n'y figuraient pas.
// Les deux rôles créés le 15/08 étaient donc INERTES — des comptes en lecture
// déguisés — pendant que le commentaire du SSOT affirmait l'inverse.
//
// Ce que ces tests interdisent : que la matrice des actes ENGAGEANTS et la
// liste des rôles qui peuvent ÉCRIRE puissent se contredire.
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 qui engage doit d'abord pouvoir écrire", () => {
  it.each([...new Set(Object.values(HABILITATIONS).flatMap((r) => [...r]))].sort())(
    "%s : porte un acte engageant, donc il peut écrire",
    (role) => {
      // 🔴 L'absurdité que ce test rend impossible : un rôle autorisé à ATTESTER
      // mais incapable de CRÉER UNE SESSION. C'est exactement l'état dans lequel
      // `responsable_qualite` a vécu deux jours — habilité à attester par la
      // matrice, refusé par la garde d'écriture.
      expect(
        peutEcrire(role),
        `« ${role} » peut poser un acte qui ENGAGE l'organisme mais ne peut pas ` +
          `poser un acte qui n'engage rien. Un rôle qui peut attester et ne peut ` +
          `pas créer de session ne sert à personne.`,
      ).toBe(true);
    },
  );
});

describe("🔴 la liste d'écriture dit ce qu'elle doit dire", () => {
  it("les deux rôles du Lot 10 peuvent écrire", () => {
    // Le cas exact du défaut. Sans eux, « n'importe quelle secrétaire gère le
    // système » — l'objectif écrit en tête du SSOT — est faux.
    expect(peutEcrire("secretaire")).toBe(true);
    expect(peutEcrire("responsable_qualite")).toBe(true);
  });

  it("`reader` ne peut PAS écrire", () => {
    // Le seul rôle qui doit rester dehors : c'est le compte de consultation.
    // L'y faire entrer transformerait une lecture en écriture silencieuse.
    expect(peutEcrire("reader")).toBe(false);
  });

  it("un rôle inconnu ne peut pas écrire", () => {
    // Défaut fermé : un rôle absent de l'énum (session forgée, migration
    // partielle) ne doit pas hériter du droit d'écrire.
    expect(peutEcrire("un_role_qui_nexiste_pas")).toBe(false);
    expect(peutEcrire(null)).toBe(false);
    expect(peutEcrire(undefined)).toBe(false);
  });

  it("`secretaire` écrit, mais n'engage RIEN", () => {
    // La frontière du Lot 10, dans les deux sens : le rôle est plein côté
    // délégable, vide côté engageant. C'est ce qui le rend utilisable sans
    // qu'il puisse conclure un contrat.
    expect(peutEcrire("secretaire")).toBe(true);
    expect(actesAutorises("secretaire")).toEqual([]);
  });

  it("`responsable_qualite` engage sur le domaine QUALITÉ, jamais sur le contractuel", () => {
    const actes = actesAutorises("responsable_qualite");
    expect(actes).toContain("attester");
    expect(actes).toContain("habiliter_formateur");
    expect(actes).not.toContain("facturer");
    expect(actes).not.toContain("conclure_devis");
    expect(actes).not.toContain("contresigner");
  });
});
