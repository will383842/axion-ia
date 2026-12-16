// Lot L5b : le rattachement d'une réponse à une demande — la règle, en fonction pure.
import { describe, expect, it, vi } from "vitest";

// Le module du relevé tire Prisma : la règle testée ici est pure, la base n'est jamais ouverte.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { rattacherReponseContact, type DemandeCandidate } from "../reponses-entrantes-contact";

const H = "h".repeat(64);
const AUTRE = "a".repeat(64);
const t = (iso: string) => new Date(iso);

const demande = (p: Partial<DemandeCandidate> & { id: string }): DemandeCandidate => ({
  contactEmailHash: H,
  submittedAt: t("2026-12-01T10:00:00Z"),
  estApporteur: false,
  ...p,
});

const base = {
  recuLe: t("2026-12-10T10:00:00Z"),
  empreinteExpediteur: H,
  idsReponses: [] as string[],
  reponsesParId: new Map<string, { submissionId: string }>(),
};

describe("rattacherReponseContact : l'en-tête d'abord", () => {
  it("rattache par l'en-tête, même depuis une autre adresse", () => {
    const r = rattacherReponseContact({
      ...base,
      empreinteExpediteur: AUTRE,
      idsReponses: ["rep1"],
      reponsesParId: new Map([["rep1", { submissionId: "s1" }]]),
      demandes: [demande({ id: "s1" })],
    });
    expect(r).toEqual({ mode: "entete", submissionId: "s1", reponseAId: "rep1" });
  });

  it("l'en-tête l'emporte sur l'adresse, même si une demande plus récente existe pour l'adresse", () => {
    const r = rattacherReponseContact({
      ...base,
      idsReponses: ["rep1"],
      reponsesParId: new Map([["rep1", { submissionId: "s1" }]]),
      demandes: [
        demande({ id: "s1", submittedAt: t("2026-12-01T10:00:00Z") }),
        demande({ id: "s2", submittedAt: t("2026-12-05T10:00:00Z") }),
      ],
    });
    expect(r).toMatchObject({ mode: "entete", submissionId: "s1" });
  });

  it("un en-tête vers une réponse inconnue ou une demande supprimée retombe sur l'adresse", () => {
    const r = rattacherReponseContact({
      ...base,
      idsReponses: ["inconnue", "rep9"],
      reponsesParId: new Map([["rep9", { submissionId: "supprimee" }]]),
      demandes: [demande({ id: "s1" })],
    });
    expect(r).toEqual({ mode: "adresse", submissionId: "s1" });
  });

  it("un en-tête vers la demande d'un apporteur : laissé au relevé des apporteurs, sans repli sur l'adresse", () => {
    const r = rattacherReponseContact({
      ...base,
      idsReponses: ["rep1"],
      reponsesParId: new Map([["rep1", { submissionId: "sa" }]]),
      demandes: [demande({ id: "sa", estApporteur: true }), demande({ id: "s1" })],
    });
    expect(r).toEqual({ mode: "aucun", raison: "apporteur" });
  });
});

describe("rattacherReponseContact : l'adresse exacte ensuite (règle A4)", () => {
  it("la demande la plus récente ANTÉRIEURE au message", () => {
    const r = rattacherReponseContact({
      ...base,
      demandes: [
        demande({ id: "ancienne", submittedAt: t("2026-11-01T10:00:00Z") }),
        demande({ id: "recente", submittedAt: t("2026-12-05T10:00:00Z") }),
        demande({ id: "future", submittedAt: t("2026-12-11T10:00:00Z") }),
      ],
    });
    expect(r).toEqual({ mode: "adresse", submissionId: "recente" });
  });

  it("un message antérieur à la demande est ignoré", () => {
    const r = rattacherReponseContact({
      ...base,
      recuLe: t("2026-11-30T10:00:00Z"),
      demandes: [demande({ id: "s1" })],
    });
    expect(r).toEqual({ mode: "aucun", raison: "demande-posterieure" });
  });

  it("une demande apporteur n'est jamais retenue : la dernière demande NON apporteur gagne (C28)", () => {
    const r = rattacherReponseContact({
      ...base,
      demandes: [
        demande({ id: "contact", submittedAt: t("2026-12-01T10:00:00Z") }),
        demande({ id: "apporteur", estApporteur: true, submittedAt: t("2026-12-08T10:00:00Z") }),
      ],
    });
    expect(r).toEqual({ mode: "adresse", submissionId: "contact" });
  });

  it("seulement des demandes apporteur : rien", () => {
    const r = rattacherReponseContact({
      ...base,
      demandes: [demande({ id: "apporteur", estApporteur: true })],
    });
    expect(r).toEqual({ mode: "aucun", raison: "aucune-demande" });
  });

  it("une autre adresse sans en-tête : rien (jamais le nom ni l'objet)", () => {
    const r = rattacherReponseContact({
      ...base,
      empreinteExpediteur: AUTRE,
      demandes: [demande({ id: "s1" })],
    });
    expect(r).toEqual({ mode: "aucun", raison: "aucune-demande" });
  });

  it("expéditeur sans empreinte et sans en-tête : rien", () => {
    expect(
      rattacherReponseContact({
        ...base,
        empreinteExpediteur: null,
        demandes: [demande({ id: "s1" })],
      }),
    ).toEqual({ mode: "aucun", raison: "aucune-demande" });
  });
});
