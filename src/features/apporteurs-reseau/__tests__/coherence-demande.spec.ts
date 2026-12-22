import { beforeEach, describe, expect, it, vi } from "vitest";

const signaler = vi.hoisted(() => vi.fn());
const recoupement = vi.hoisted(() => ({ panne: false }));
const evenementFinal = vi.hoisted(() => ({
  valeur: undefined as Record<string, unknown> | undefined,
}));
const sentry = vi.hoisted(() => {
  // Événement tel qu'il serait porté par la requête de la console, puis passé aux processeurs du scope.
  const passerAuxProcesseurs = (
    processeurs: Array<(e: Record<string, unknown>) => Record<string, unknown>>,
    message: string,
  ) => {
    let e: Record<string, unknown> = {
      message,
      request: { data: { nom: "Dupont", siret: "11111111100022" } },
      user: { email: "x@exemple.fr" },
      breadcrumbs: [{ message: "saisie", data: { telephone: "0600000000" } }],
    };
    for (const f of processeurs) e = f(e);
    return e;
  };
  const scope = {
    processeurs: [] as Array<(e: Record<string, unknown>) => Record<string, unknown>>,
    setUser: vi.fn(),
    addEventProcessor(f: (e: Record<string, unknown>) => Record<string, unknown>) {
      scope.processeurs.push(f);
    },
  };
  return {
    scope,
    captureMessage: vi.fn((..._a: unknown[]) => {
      evenementFinal.valeur = passerAuxProcesseurs(scope.processeurs, "coherence meme-siren");
    }),
    captureException: vi.fn((..._a: unknown[]) => {
      evenementFinal.valeur = passerAuxProcesseurs(scope.processeurs, "panne du recoupement");
    }),
    withScope: vi.fn((f: (s: typeof scope) => void) => {
      scope.processeurs = [];
      f(scope);
    }),
  };
});
vi.mock("@sentry/nextjs", () => sentry);
vi.mock("../signaler", () => ({ signalerErreurReseau: signaler }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => v,
  encryptPii: (v: string) => v,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/demandes/recoupement-apporteur", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/server/equipe/demandes/recoupement-apporteur")>();
  return {
    ...reel,
    recouperApporteur: (...a: Parameters<typeof reel.recouperApporteur>) => {
      if (recoupement.panne) throw new Error("panne du recoupement");
      return reel.recouperApporteur(...a);
    },
  };
});

import {
  estCoordonneeDeLApporteur,
  MESSAGE_COORDONNEES_APPORTEUR,
  estEntrepriseDeLApporteur,
} from "../presentations";
import { hashEmailForLookup } from "@/lib/security/email-hash";

describe("cohérence des demandes", () => {
  beforeEach(() => {
    signaler.mockReset();
    sentry.captureMessage.mockClear();
    sentry.captureException.mockClear();
    sentry.withScope.mockClear();
    recoupement.panne = false;
    evenementFinal.valeur = undefined;
  });

  it("refus par e-mail : majuscules et espaces ignorés", () => {
    const h = hashEmailForLookup("jean@exemple.fr");
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "  JEAN@Exemple.FR ", personneTelephone: null },
        { emailHash: h, telephone: null },
      ),
    ).toBe(true);
  });

  it("refus par téléphone : 06 et +33", () => {
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "autre@exemple.fr", personneTelephone: "+33612345678" },
        { emailHash: null, telephone: "0612345678" },
      ),
    ).toBe(true);
  });

  it("aucun refus sans coordonnée commune ni valeur vide égale", () => {
    expect(
      estCoordonneeDeLApporteur(
        { personneEmail: "autre@exemple.fr", personneTelephone: null },
        { emailHash: null, telephone: null },
      ),
    ).toBe(false);
  });

  it("le message du refus reste neutre, ne pousse pas à retaper et propose d'écrire à Axion-IA.com", () => {
    expect(MESSAGE_COORDONNEES_APPORTEUR).toContain("contact@axion-ia.com");
    expect(MESSAGE_COORDONNEES_APPORTEUR).toContain("Inutile de la retaper");
    expect(MESSAGE_COORDONNEES_APPORTEUR).not.toMatch(/Indiquez les coordonn/);
    // Neutre : aucun motif (ni « votre entreprise », ni « vos coordonnées », ni « apporteur »).
    expect(MESSAGE_COORDONNEES_APPORTEUR).not.toMatch(
      /votre entreprise|vos coordonn|apporteur|SIREN/i,
    );
  });

  it("même SIREN, SIRET d'un autre établissement : refus, trace info par code seulement", () => {
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(true);
    // Canal et niveau : message de niveau info, jamais une erreur rangée sous les crons apporteurs.
    expect(signaler).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
    const [message, options] = sentry.captureMessage.mock.calls[0] as [string, { level: string }];
    expect(options.level).toBe("info");
    const texte = JSON.stringify([message, options]);
    expect(texte).toContain("meme-siren");
    expect(texte).not.toMatch(/\d{9}/);
  });

  it("apporteur sans SIREN : jamais bloqué", () => {
    expect(estEntrepriseDeLApporteur({ siren: null }, "11111111100022")).toBe(false);
    expect(estEntrepriseDeLApporteur({ siren: "" }, "11111111100022")).toBe(false);
    expect(estEntrepriseDeLApporteur({ siren: "1234" }, "11111111100022")).toBe(false);
    expect(signaler).not.toHaveBeenCalled();
  });

  it("autre SIREN : jamais bloqué", () => {
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "22222222200033")).toBe(false);
    expect(signaler).not.toHaveBeenCalled();
  });

  it("panne de la trace : ne lève jamais et le refus est maintenu", () => {
    sentry.captureMessage.mockImplementationOnce(() => {
      throw new Error("panne");
    });
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(true);
  });

  it("panne du calcul : la déclaration passe et l'erreur est remontée à l'équipe", () => {
    recoupement.panne = true;
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(false);
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    // Arguments : l'erreur et une étiquette, aucun numéro.
    const [erreur, options] = sentry.captureException.mock.calls[0] as [Error, unknown];
    expect(erreur).toBeInstanceOf(Error);
    expect(options).toEqual({ tags: { coherence_demande: "panne-recoupement" } });
    expect(JSON.stringify(options)).not.toMatch(/\d{9}/);
  });

  it("panne du calcul : l'événement final n'a ni requête, ni utilisateur, ni fil d'Ariane", () => {
    recoupement.panne = true;
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(false);
    expect(sentry.withScope).toHaveBeenCalledTimes(1);
    expect(sentry.scope.setUser).toHaveBeenCalledWith(null);
    expect(evenementFinal.valeur).toBeDefined();
    expect(evenementFinal.valeur).toHaveProperty("message", "panne du recoupement");
    expect(evenementFinal.valeur).not.toHaveProperty("request");
    expect(evenementFinal.valeur).not.toHaveProperty("user");
    expect(evenementFinal.valeur).not.toHaveProperty("breadcrumbs");
  });

  it("panne du calcul et panne de la remontée : la déclaration passe quand même", () => {
    recoupement.panne = true;
    sentry.captureException.mockImplementationOnce(() => {
      throw new Error("panne Sentry");
    });
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(false);
  });

  it("l'événement meme-siren n'a ni requête, ni utilisateur, ni fil d'Ariane", () => {
    expect(estEntrepriseDeLApporteur({ siren: "111111111" }, "11111111100022")).toBe(true);
    expect(sentry.withScope).toHaveBeenCalledTimes(1);
    expect(sentry.scope.setUser).toHaveBeenCalledWith(null);
    expect(evenementFinal.valeur).toBeDefined();
    expect(evenementFinal.valeur).toHaveProperty("message", "coherence meme-siren");
    expect(evenementFinal.valeur).not.toHaveProperty("request");
    expect(evenementFinal.valeur).not.toHaveProperty("user");
    expect(evenementFinal.valeur).not.toHaveProperty("breadcrumbs");
  });
});
