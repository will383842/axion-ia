/**
 * Expiration du lien du dossier (30 jours après le dernier lien ENVOYÉ, contrat non signé) :
 * règles pures.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  LIEN_DOSSIER_VALIDITE_JOURS,
  PREFIXE_JOB_RAPPEL_DOSSIER,
  dernierJourDuLien,
  finValidite,
  jjmmParis,
  lienConcerne,
  lienExpire,
  origineDuLien,
} from "../expiration-lien";

const T = (s: string) => new Date(s);
const envoi = (o: Partial<Parameters<typeof origineDuLien>[0][number]>) => ({
  status: "sent",
  sentAt: T("2026-11-01T10:00:00Z"),
  createdAt: T("2026-11-01T10:00:00Z"),
  jobId: null as string | null,
  ...o,
});
const CREE = T("2026-10-01T08:00:00Z");

describe("durée", () => {
  it("30 jours", () => expect(LIEN_DOSSIER_VALIDITE_JOURS).toBe(30));
  it("29 j 23 h 59 : valide ; 30 j pile : expiré", () => {
    const o = T("2026-11-01T10:00:00Z");
    expect(lienExpire(o, CREE, T("2026-12-01T09:59:00Z"))).toBe(false);
    expect(lienExpire(o, CREE, T("2026-12-01T10:00:00Z"))).toBe(true);
  });
});

describe("lienConcerne", () => {
  it("vrai seulement pour un dossier en cours non signé", () => {
    expect(lienConcerne({ statut: "dossier_en_cours", signeParApporteurAt: null })).toBe(true);
    expect(lienConcerne({ statut: "dossier_en_cours", signeParApporteurAt: new Date() })).toBe(
      false,
    );
    for (const statut of ["a_completer", "a_verifier", "signe", "resilie", "refuse", "retire"]) {
      expect(lienConcerne({ statut, signeParApporteurAt: null })).toBe(false);
    }
  });
});

describe("origineDuLien", () => {
  it("un rappel ne change pas l'origine", () => {
    const o = origineDuLien([
      envoi({}),
      envoi({
        jobId: `${PREFIXE_JOB_RAPPEL_DOSSIER}x-y-j7`,
        sentAt: T("2026-11-08T10:00:00Z"),
        createdAt: T("2026-11-08T10:00:00Z"),
      }),
    ]);
    expect(o).toEqual(T("2026-11-01T10:00:00Z"));
  });
  it("un renvoi depuis la console redonne 30 jours", () => {
    const o = origineDuLien([
      envoi({}),
      envoi({
        jobId: null,
        sentAt: T("2026-11-20T10:00:00Z"),
        createdAt: T("2026-11-20T10:00:00Z"),
      }),
    ]);
    expect(o).toEqual(T("2026-11-20T10:00:00Z"));
    expect(finValidite(o!)).toEqual(T("2026-12-20T10:00:00Z"));
  });
  it("un renouvellement et un lien révoqué comptent", () => {
    const d = T("2026-11-25T10:00:00Z");
    expect(
      origineDuLien([envoi({}), envoi({ jobId: "lien-renouvele-x-2", sentAt: d, createdAt: d })]),
    ).toEqual(d);
    expect(
      origineDuLien([envoi({}), envoi({ jobId: "lien-revoque-x", sentAt: d, createdAt: d })]),
    ).toEqual(d);
  });
  it("un envoi en échec est ignoré", () => {
    const d = T("2026-11-25T10:00:00Z");
    expect(
      origineDuLien([envoi({}), envoi({ status: "failed", sentAt: null, createdAt: d })]),
    ).toEqual(T("2026-11-01T10:00:00Z"));
  });
  it("sentAt nul : createdAt (envoi en attente)", () => {
    const d = T("2026-11-25T10:00:00Z");
    expect(origineDuLien([envoi({ status: "pending", sentAt: null, createdAt: d })])).toEqual(d);
  });
  it("aucun envoi : null, et l'origine est la création de la fiche", () => {
    expect(origineDuLien([])).toBeNull();
    expect(lienExpire(null, CREE, T("2026-10-31T07:59:00Z"))).toBe(false);
    expect(lienExpire(null, CREE, T("2026-10-31T08:00:00Z"))).toBe(true);
  });
});

describe("jjmmParis", () => {
  it("minuit à Paris reste le jour de Paris", () => {
    // 22 h 30 UTC le 14 juillet = 0 h 30 le 15 juillet à Paris (été)
    expect(jjmmParis(T("2026-07-14T22:30:00Z"))).toBe("15/07");
    // 23 h 30 UTC le 14 décembre = 0 h 30 le 15 à Paris (hiver)
    expect(jjmmParis(T("2026-12-14T23:30:00Z"))).toBe("15/12");
    expect(jjmmParis(T("2026-12-05T12:00:00Z"))).toBe("05/12");
  });
});

describe("dernierJourDuLien", () => {
  it("la veille de la fin de validité : le jour affiché, le lien marche encore", () => {
    const o = new Date("2026-11-20T10:00:00Z");
    expect(dernierJourDuLien(o)).toEqual(new Date("2026-12-19T10:00:00Z"));
    expect(lienExpire(o, o, dernierJourDuLien(o))).toBe(false);
    expect(lienExpire(o, o, finValidite(o))).toBe(true);
  });
});
