// @vitest-environment node

/**
 * L'action de réservation accepte l'ancienne ET la nouvelle forme du formulaire (contrat du
 * 16/12/2026). Faux Calendly SEULEMENT (D7) : `reserverCreneau` est simulé, aucun appel réseau.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const REDIRECTIONS: string[] = [];
const reserverCreneau = vi.fn();
const signalerHoneypot = vi.fn();
const deposerLaReprise = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    REDIRECTIONS.push(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  reserverTentative: async () => ({ allowed: true, rendre: async () => undefined }),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/honeypot-observable", () => ({
  signalerHoneypot: (...a: unknown[]) => signalerHoneypot(...a),
}));
vi.mock("@/server/calendly/alertes-reservation", () => ({
  prevenir: async () => undefined,
  signalerRepliPermanent: async () => undefined,
}));
vi.mock("@/server/calendly/reprise-formulaire", () => ({
  deposerLaReprise: (...a: unknown[]) => deposerLaReprise(...a),
  effacerLaReprise: async () => undefined,
}));
vi.mock("@/server/calendly/emails-bloques", () => ({
  lireInterdiction: async () => ({ interdit: false }),
}));
vi.mock("@/server/calendly/arrivee-ecriture", () => ({ enregistrerArrivee: async () => "eteint" }));
vi.mock("@/server/calendly/page-origine-ecriture", () => ({
  enregistrerPageOrigine: async () => "eteint",
}));
vi.mock("@/server/calendly/reservation", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/reservation")>()),
  reserverCreneau: (...a: unknown[]) => reserverCreneau(...a),
}));
vi.mock("@/server/calendly/availability", () => ({
  resoudreEventTypePourReservation: async () => ({
    uri: "https://api.calendly.com/event_types/FAUX",
    questions: [],
    lieux: { formats: ["visio", "telephone"], adresse: null },
  }),
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("@/server/calendly/choix-rendez-vous")>()),
  resoudreChoix: async () => ({ url: "https://calendly.com/faux/faux" }),
}));

import { soumettreLaReservation } from "../actions";
import { CHAMPS, CHAMP_LEURRE, CHAMP_LOCALE } from "@/server/calendly/formulaire-reservation";

function creneau(): string {
  return new Date(Date.now() + 5 * 86_400_000).toISOString();
}

function formulaire(over: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    [CHAMP_LOCALE]: "fr",
    [CHAMPS.debut]: creneau(),
    [CHAMPS.nom]: "Camille Prospect",
    [CHAMPS.email]: "camille@exemple.fr",
    [CHAMPS.format]: "visio",
    [CHAMPS.telephone]: "06 39 98 12 34",
    [CHAMPS.consent]: "on",
    ...over,
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
}

async function soumettre(fd: FormData): Promise<string> {
  try {
    await soumettreLaReservation(fd);
  } catch (e) {
    return String((e as Error).message);
  }
  return "";
}

const SUCCES = {
  ok: true,
  eventUri: "https://api.calendly.com/scheduled_events/ABC",
  lienReunion: null,
  cancelUrl: null,
  rescheduleUrl: null,
  lieuVerifie: true,
  numeroTransmis: true,
};

beforeEach(() => {
  REDIRECTIONS.length = 0;
  reserverCreneau.mockReset();
  signalerHoneypot.mockReset();
  deposerLaReprise.mockReset();
  reserverCreneau.mockResolvedValue(SUCCES);
  process.env.RESERVATION_DIRECTE_ACTIVE = "true";
});

describe("l'action de réservation", () => {
  it("ancienne forme : réserve, sans aucun champ nouveau dans la demande", async () => {
    const sortie = await soumettre(formulaire());
    expect(sortie).toContain("/fr/appel/confirme?e=ABC");
    expect(reserverCreneau).toHaveBeenCalledTimes(1);
    const demande = reserverCreneau.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(demande["telephone"]).toBe("+33639981234");
    expect(demande).not.toHaveProperty("entreprise");
    expect(demande).not.toHaveProperty("unMot");
    expect(demande).not.toHaveProperty("porte");
  });

  it("nouvelle forme : réserve et la demande porte les trois champs", async () => {
    const sortie = await soumettre(
      formulaire({
        [CHAMPS.entreprise]: "Atelier Durand",
        [CHAMPS.unMot]: "Nous voulons gagner du temps.",
        [CHAMPS.porte]: "demande-diagnostic",
      }),
    );
    expect(sortie).toContain("/fr/appel/confirme");
    const demande = reserverCreneau.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(demande["entreprise"]).toBe("Atelier Durand");
    expect(demande["unMot"]).toBe("Nous voulons gagner du temps.");
    expect(demande["porte"]).toBe("demande-diagnostic");
  });

  it("téléphone international accepté", async () => {
    await soumettre(formulaire({ [CHAMPS.telephone]: "+212 6 61 23 45 67" }));
    expect((reserverCreneau.mock.calls[0]?.[0] as Record<string, unknown>)["telephone"]).toBe(
      "+212661234567",
    );
  });

  it("téléphone illisible : rien chez Calendly, saisie rendue", async () => {
    const sortie = await soumettre(formulaire({ [CHAMPS.telephone]: "pas un numéro" }));
    expect(sortie).toContain("/fr/appel/reserver?debut=");
    expect(reserverCreneau).not.toHaveBeenCalled();
    expect(deposerLaReprise).toHaveBeenCalledTimes(1);
  });

  it("« un mot » trop long : refusé, rien chez Calendly, saisie rendue", async () => {
    const sortie = await soumettre(formulaire({ [CHAMPS.unMot]: "x".repeat(501) }));
    expect(sortie).toContain("/fr/appel/reserver?debut=");
    expect(reserverCreneau).not.toHaveBeenCalled();
    const [, erreurs] = deposerLaReprise.mock.calls[0] as [string, Record<string, string>];
    expect(erreurs[CHAMPS.unMot]).toBeDefined();
  });

  it("champ piège rempli (ancienne forme) : refus récupérable, rien chez Calendly, alerte", async () => {
    const sortie = await soumettre(formulaire({ [CHAMP_LEURRE]: "http://spam.example" }));
    expect(sortie).toContain("/fr/appel/reserver?debut=");
    expect(reserverCreneau).not.toHaveBeenCalled();
    expect(signalerHoneypot).toHaveBeenCalledWith("reservation-directe", "http://spam.example");
    const valeursRendues = deposerLaReprise.mock.calls[0]?.[2] as Record<string, string>;
    expect(valeursRendues).not.toHaveProperty(CHAMP_LEURRE);
  });

  it("champ piège rempli avec les nouveaux champs : même refus, rien ne part", async () => {
    await soumettre(
      formulaire({
        [CHAMP_LEURRE]: "x",
        [CHAMPS.entreprise]: "Acme",
        [CHAMPS.unMot]: "Achetez maintenant",
        [CHAMPS.porte]: "rendez-vous",
      }),
    );
    expect(reserverCreneau).not.toHaveBeenCalled();
    expect(signalerHoneypot).toHaveBeenCalledTimes(1);
  });

  it("drapeau éteint : repli vers le calendrier, avant toute lecture des champs", async () => {
    process.env.RESERVATION_DIRECTE_ACTIVE = "false";
    const sortie = await soumettre(formulaire({ [CHAMPS.unMot]: "x".repeat(900) }));
    expect(sortie).toContain("NEXT_REDIRECT");
    // Pas un renvoi vers NOTRE formulaire (ce serait la validation) : le repli vers le calendrier.
    expect(sortie).not.toContain("/appel/reserver?debut=");
    expect(deposerLaReprise).not.toHaveBeenCalled();
    expect(reserverCreneau).not.toHaveBeenCalled();
  });
});

describe("reprise après refus du leurre", () => {
  it("une porte forgée n'est pas recopiée dans la reprise", async () => {
    await soumettre(formulaire({ [CHAMP_LEURRE]: "x", [CHAMPS.porte]: "<script>" }));
    const rendues = deposerLaReprise.mock.calls[0]?.[2] as Record<string, string>;
    expect(rendues).not.toHaveProperty(CHAMPS.porte);
  });
});
