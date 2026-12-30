import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

// Stagiaires informés avant toutes les sessions du jeu : la borne a ses propres tests.
vi.mock("../information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2026-01-01"),
}));

import { ROLES_ESPACE_CLIENT, roleEffectif, type MembreLu } from "../acces-membre";
import { construirePerimetre } from "../perimetre-espace-client";
import { clausesPiecesPour, peutVoir, type FamillePiece } from "../pieces-visibles";
import { lire } from "./fausse-base.spec-util";
import {
  A,
  APRES,
  DEVIS,
  DOCUMENTS,
  DOCUMENTS_PROJET,
  INFORMES,
  FACTURES,
  INSCRIPTIONS,
  PROJETS_A_DOCUMENTS,
} from "./jeu-d-essai.spec-util";

const P_A = construirePerimetre(A, [], null, [])!;

describe("matrice des rôles", () => {
  const MATRICE: Record<FamillePiece, [boolean, boolean, boolean, boolean]> = {
    //                        Responsable, Facturation, Formation-RH, Lecteur
    devis_factures: [true, true, false, false],
    conventions: [true, true, true, false],
    certificats: [true, false, true, false],
    documents_projet: [true, false, true, false],
    agregats: [true, false, true, true],
  };

  it("les rôles admis en base sont ceux du code", () => {
    const migration = readFileSync(
      path.join(
        process.cwd(),
        "prisma/migrations/20261227150000_espace_client_acces/migration.sql",
      ),
      "utf8",
    );
    const liste = /CHECK \("role" IN \(([^)]*)\)/.exec(migration)?.[1] ?? "";
    expect([...liste.matchAll(/'(\w+)'/g)].map((m) => m[1])).toEqual([...ROLES_ESPACE_CLIENT]);
  });

  it.each(Object.entries(MATRICE))("%s", (famille, attendu) => {
    expect(ROLES_ESPACE_CLIENT.map((r) => peutVoir(r, famille as FamillePiece))).toEqual(attendu);
  });

  it("la page « Compte » annonce les comptes rendus aux rôles qui les voient, et à eux seuls", () => {
    const ecran = readFileSync(
      path.join(process.cwd(), "src/components/espace-client/v2027/Compte.tsx"),
      "utf8",
    );
    const droits = /const DROITS[^=]*= \{([\s\S]*?)\n\};/.exec(ecran)?.[1] ?? "";
    const phrases = new Map([...droits.matchAll(/(\w+):\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
    expect([...phrases.keys()].sort()).toEqual([...ROLES_ESPACE_CLIENT].sort());
    for (const role of ROLES_ESPACE_CLIENT) {
      const annonce = /comptes rendus|tous les documents/.test(phrases.get(role)!);
      expect(annonce, role).toBe(peutVoir(role, "documents_projet"));
    }
  });

  it.each(ROLES_ESPACE_CLIENT)("%s : les clauses suivent la matrice, pièce par pièce", (role) => {
    const c = clausesPiecesPour(P_A, role, INSCRIPTIONS, PROJETS_A_DOCUMENTS, INFORMES);
    const vues = {
      devis: lire(DEVIS, c.devis).length > 0,
      factures: lire(FACTURES, c.factures).length > 0,
      conventions: lire(DOCUMENTS, c.conventions).length > 0,
      certificats: lire(DOCUMENTS, c.certificats).length > 0,
      documentsProjet: lire(DOCUMENTS_PROJET, c.documentsProjet).length > 0,
    };
    expect(vues).toEqual({
      devis: peutVoir(role, "devis_factures"),
      factures: peutVoir(role, "devis_factures"),
      conventions: peutVoir(role, "conventions"),
      certificats: peutVoir(role, "certificats"),
      documentsProjet: peutVoir(role, "documents_projet"),
    });
  });

  it("le Lecteur ne voit ni facture, ni devis, ni certificat", () => {
    const c = clausesPiecesPour(P_A, "lecteur", INSCRIPTIONS, PROJETS_A_DOCUMENTS, INFORMES);
    expect(lire(FACTURES, c.factures)).toEqual([]);
    expect(lire(DEVIS, c.devis)).toEqual([]);
    expect(lire(DOCUMENTS, c.certificats)).toEqual([]);
  });

  it("hors liste blanche, aucun type ne sort, même pour le Responsable", () => {
    const c = clausesPiecesPour(P_A, "responsable", INSCRIPTIONS, PROJETS_A_DOCUMENTS, INFORMES);
    const vus = [...lire(DOCUMENTS, c.conventions), ...lire(DOCUMENTS, c.certificats)];
    const types = new Set(DOCUMENTS.filter((d) => vus.includes(d.id)).map((d) => d.type));
    expect([...types].sort()).toEqual(["certificat_realisation", "convention", "programme"]);
  });
});

describe("aucune attestation en V1", () => {
  it.each(ROLES_ESPACE_CLIENT)(
    "%s : ni complète, ni partielle, alors que le jeu en contient",
    (role) => {
      const partielles = DOCUMENTS.filter((x) => x.type === "attestation").map((x) => ({
        ...x,
        id: `partielle-${x.id}`,
        type: "attestation_partielle",
      }));
      const tous = [...DOCUMENTS, ...partielles];
      const c = clausesPiecesPour(P_A, role, INSCRIPTIONS, PROJETS_A_DOCUMENTS, INFORMES);
      const vus = [...lire(tous, c.conventions), ...lire(tous, c.certificats)];
      expect(partielles.length).toBeGreaterThan(5);
      expect(vus.filter((id) => id.includes("attestation"))).toEqual([]);
    },
  );
});

describe("ce qui ferme un accès", () => {
  const membre: MembreLu = {
    clientId: "A",
    role: "formation_rh",
    retireLe: null,
    contact: { clientId: "A", statut: "actif", partiLe: null },
  };

  it("membre actif : son rôle", () => {
    expect(roleEffectif(membre)).toBe("formation_rh");
  });

  it.each<[string, MembreLu]>([
    ["membre retiré", { ...membre, retireLe: APRES }],
    ["contact parti", { ...membre, contact: { ...membre.contact, statut: "parti" } }],
    ["contact avec date de départ", { ...membre, contact: { ...membre.contact, partiLe: APRES } }],
    [
      "contact passé sur une autre fiche",
      { ...membre, contact: { ...membre.contact, clientId: "B" } },
    ],
    ["rôle inconnu", { ...membre, role: "administrateur" }],
    ["rôle hérité du prototype", { ...membre, role: "constructor" }],
  ])("%s : aucun droit", (_cas, m) => {
    expect(roleEffectif(m)).toBeNull();
  });
});
