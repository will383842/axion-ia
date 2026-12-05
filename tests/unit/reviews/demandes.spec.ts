import { describe, expect, it } from "vitest";
import {
  cleActif,
  cleDepuis,
  decisionDemande,
  etatInvitation,
  expireAtInitial,
  gabaritDemandePourRole,
  jobIdInvitation,
  masquerAdresse,
  offreDepuisDevis,
  reglageDepuisValeurs,
  REGLAGE_ETEINT,
} from "@/lib/reviews/demandes";

const T0 = new Date("2026-12-10T08:00:00Z");

describe("interrupteurs des demandes d'avis", () => {
  it("clés SiteSetting stables", () => {
    expect(cleActif("collaborateurs")).toBe("avis.demandes.collaborateurs.actif");
    expect(cleDepuis("clients")).toBe("avis.demandes.clients.depuis");
  });

  it("éteint par défaut, et toute valeur inattendue = éteint", () => {
    expect(reglageDepuisValeurs(undefined, undefined)).toEqual(REGLAGE_ETEINT);
    expect(reglageDepuisValeurs("true", "2026-12-10T08:00:00Z")).toEqual(REGLAGE_ETEINT);
    expect(reglageDepuisValeurs(true, "pas une date")).toEqual(REGLAGE_ETEINT);
    expect(reglageDepuisValeurs(true, null)).toEqual(REGLAGE_ETEINT);
  });

  it("allumé avec une date valide", () => {
    expect(reglageDepuisValeurs(true, T0.toISOString())).toEqual({ actif: true, depuis: T0 });
  });
});

describe("decisionDemande : aucune rétroactivité", () => {
  const allume = { actif: true, depuis: T0 };
  it("éteint → refus", () => {
    expect(decisionDemande(REGLAGE_ETEINT, T0)).toEqual({
      ok: false,
      raison: "interrupteur_eteint",
    });
  });
  it("événement avant l'allumage → refus, même rejoué plus tard", () => {
    expect(decisionDemande(allume, new Date("2026-12-10T07:59:59Z"))).toEqual({
      ok: false,
      raison: "avant_activation",
    });
  });
  it("événement à l'instant d'allumage ou après → ok", () => {
    expect(decisionDemande(allume, T0)).toEqual({ ok: true });
    expect(decisionDemande(allume, new Date("2027-01-01T00:00:00Z"))).toEqual({ ok: true });
  });
  it("événement sans date → refus", () => {
    expect(decisionDemande(allume, null)).toEqual({ ok: false, raison: "evenement_sans_date" });
  });
});

describe("durées, rôles, clés", () => {
  it("jeton : client 60 j, collaborateur 90 j", () => {
    expect(expireAtInitial("client", T0).getTime() - T0.getTime()).toBe(60 * 86_400_000);
    expect(expireAtInitial("collaborateur", T0).getTime() - T0.getTime()).toBe(90 * 86_400_000);
  });
  it("gabarit par rôle : apporteur branché, formateur non, inconnu non", () => {
    expect(gabaritDemandePourRole("apporteur")).toBe("apporteur-demande-avis");
    expect(gabaritDemandePourRole("formateur")).toBeNull();
    expect(gabaritDemandePourRole("autre")).toBeNull();
  });
  it("jobId distinct pour la demande et la relance", () => {
    expect(jobIdInvitation("x", "demande")).toBe("avis-invit-x");
    expect(jobIdInvitation("x", "relance")).toBe("avis-invit-x-relance");
  });
  it("la Journée IA est déduite du devis, le reste est laissé à la console", () => {
    expect(offreDepuisDevis({ journeeIa: true })).toBe("journee_ia");
    expect(offreDepuisDevis({ journeeIa: false })).toBeNull();
  });
});

describe("console : masque et états", () => {
  it("masque l'adresse", () => {
    expect(masquerAdresse("julie@exemple.fr")).toBe("j***@e***.fr");
    expect(masquerAdresse("n'importe quoi")).toBe("***");
  });
  it("états", () => {
    const base = {
      envoyeeAt: null,
      relanceAt: null,
      utiliseeAt: null,
      revoqueeAt: null,
      expireAt: new Date("2027-01-01"),
    };
    const now = new Date("2026-12-10");
    expect(etatInvitation(base, now)).toBe("retenue");
    expect(etatInvitation({ ...base, envoyeeAt: now }, now)).toBe("envoyee");
    expect(etatInvitation({ ...base, envoyeeAt: now, relanceAt: now }, now)).toBe("relancee");
    expect(etatInvitation({ ...base, utiliseeAt: now }, now)).toBe("repondue");
    expect(etatInvitation({ ...base, expireAt: new Date("2026-12-01") }, now)).toBe("expiree");
    expect(etatInvitation({ ...base, utiliseeAt: now, revoqueeAt: now }, now)).toBe("revoquee");
  });
});
