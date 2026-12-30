/**
 * Une pièce qui nomme les inscrits ne sort que si CHACUN a reçu l'information (sa convocation de la session,
 * avec la phrase, partie), et aucune pièce de session ne nomme une personne effacée ou qui paie elle-même.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../information-stagiaires", () => ({
  INFORMATION_STAGIAIRES_DEPUIS: new Date("2026-01-01"),
}));

import {
  construirePerimetre,
  CONVOCATION_QUI_INFORME,
  documentsDeSessionVisiblesPar,
  documentsNominatifsVisiblesPar,
  informationsDe,
  sessionsSansAutreEntreprise,
  type InscriptionLue,
  type SessionAInformer,
} from "../perimetre-espace-client";
import { correspond, lire } from "./fausse-base.spec-util";
import { A, inscription, INTRA_A, LE } from "./jeu-d-essai.spec-util";

const P_A = construirePerimetre(A, [], null, [])!;

const SESSION = { ...INTRA_A, id: "s" };
const jean = inscription("jean", SESSION);
const lea = inscription("lea", SESSION);

const recu = (...traineeIds: string[]): SessionAInformer => ({
  id: "s",
  statut: "planifiee",
  enrollments: [jean, lea].map((e) => ({ id: e.id, traineeId: e.traineeId })),
  documents: traineeIds.map((traineeId) => ({ traineeId, createdAt: LE("2027-01-05") })),
});

/** Chaque inscription a un envoi arrivé, après la convocation. */
const arrives = (s: SessionAInformer, le = LE("2027-01-06")) =>
  s.enrollments.map((e) => ({ entityId: e.id, createdAt: le }));
const lues = (...sessions: SessionAInformer[]) =>
  informationsDe(
    sessions,
    sessions.flatMap((s) => arrives(s)),
  );

const piece = (type: string, traineeId: string | null, inscrits: InscriptionLue[]) => ({
  id: `${type}-${traineeId ?? "session"}`,
  type,
  clientId: null,
  traineeId,
  coachingSessionId: null,
  createdAt: SESSION.createdAt,
  session: { ...SESSION, enrollments: inscrits },
  sessionId: "s",
});

/** Ce qui sort : la convention, et les certificats, pour ces inscrits et ce que chacun a reçu. */
function sorties(inscrits: InscriptionLue[], information: SessionAInformer) {
  const documents = [
    piece("convention", null, inscrits),
    ...inscrits.map((i) => piece("certificat_realisation", i.traineeId, inscrits)),
  ];
  const informations = lues(information);
  return [
    ...lire(documents, documentsDeSessionVisiblesPar(P_A, ["convention"], informations)),
    ...lire(
      documents,
      documentsNominatifsVisiblesPar(P_A, ["certificat_realisation"], inscrits, informations),
    ),
  ];
}

const sessionNommable = (inscrits: InscriptionLue[], s = SESSION) =>
  lire([{ ...s, enrollments: inscrits }], sessionsSansAutreEntreprise(P_A)).length === 1;

const CERTIFICATS = [
  `certificat_realisation-${jean.traineeId}`,
  `certificat_realisation-${lea.traineeId}`,
];

describe("la preuve", () => {
  const convocation = {
    type: "convocation",
    envoyeAt: LE("2027-01-05") as Date | null,
    createdAt: LE("2027-01-05"),
  };
  const prouve = (plus: object) => correspond({ ...convocation, ...plus }, CONVOCATION_QUI_INFORME);

  it("la convocation partie, produite avec la phrase", () => {
    expect(prouve({})).toBe(true);
  });

  it("jamais partie, produite avant la phrase, ou une autre pièce : rien", () => {
    expect(prouve({ envoyeAt: null })).toBe(false);
    expect(prouve({ createdAt: new Date("2026-12-28T22:59:59Z") })).toBe(false);
    expect(prouve({ type: "livret_accueil" })).toBe(false);
  });
});

describe("chaque inscrit informé", () => {
  it("tous : la convention et les deux certificats", () => {
    expect(sorties([jean, lea], recu(jean.traineeId, lea.traineeId))).toEqual([
      "convention-session",
      ...CERTIFICATS,
    ]);
  });

  it("un seul : pas de convention, et son certificat seulement", () => {
    expect(sorties([jean, lea], recu(jean.traineeId))).toEqual([CERTIFICATS[0]]);
  });

  it("personne : rien", () => {
    expect(sorties([jean, lea], recu())).toEqual([]);
  });

  it("une session sans information connue : rien", () => {
    expect(sorties([jean, lea], { ...recu(jean.traineeId, lea.traineeId), id: "autre" })).toEqual(
      [],
    );
  });

  it("sans aucun inscrit, rien ne prouve que ceux qu'elle nomme ont été informés", () => {
    const vide = lues({ id: "s", statut: "planifiee", enrollments: [], documents: [] });
    expect(vide.get("s")?.tousInformes).toBe(false);
  });

  it("session reportée : fermée, même avec des inscrits informés", () => {
    const reportee = lues({ ...recu(jean.traineeId, lea.traineeId), statut: "reportee" });
    expect(reportee.get("s")?.tousInformes).toBe(false);
  });

  it("sans envoi arrivé, ou avec un envoi antérieur à la convocation : pas informé", () => {
    const s = recu(jean.traineeId, lea.traineeId);
    for (const envois of [[], arrives(s, LE("2027-01-04"))]) {
      expect(informationsDe([s], envois).get("s")?.informes.size).toBe(0);
    }
    expect(informationsDe([s], arrives(s).slice(0, 1)).get("s")?.informes).toEqual(
      new Set([jean.traineeId]),
    );
  });
});

describe("qui une pièce de session ne nomme pas", () => {
  const tous = recu(jean.traineeId, lea.traineeId);

  it.each([
    ["effacé", { trainee: { deletedAt: LE("2027-01-05") } }],
    ["CPF sur l'inscription", { financementType: "cpf" as const }],
    ["facturé à lui-même", { facturesFormation: [{ destinataire: "stagiaire" as const }] }],
    ["d'un autre employeur", { clientId: "B" }],
  ])("%s : ni convention, ni facture de session", (_, plus) => {
    const autre = { ...lea, ...plus };
    expect(sessionNommable([jean, autre])).toBe(false);
    expect(sorties([jean, autre], tous)).not.toContain("convention-session");
    // Le certificat de l'autre stagiaire reste le sien.
    expect(sorties([jean, autre], tous)).toContain(CERTIFICATS[0]);
  });

  it("CPF porté par la session : l'inscription muette en hérite", () => {
    const cpf = { ...SESSION, financementType: "cpf" as const };
    expect(sessionNommable([{ ...jean, session: cpf }], cpf)).toBe(false);
  });

  it("l'inscription l'emporte sur la session", () => {
    const cpf = { ...SESSION, financementType: "cpf" as const };
    expect(sessionNommable([{ ...jean, session: cpf, financementType: "opco" }], cpf)).toBe(true);
  });

  it("aucun financement saisi, aucun employeur : nommable (NULL n'écarte rien)", () => {
    expect(sessionNommable([jean, lea])).toBe(true);
  });
});
