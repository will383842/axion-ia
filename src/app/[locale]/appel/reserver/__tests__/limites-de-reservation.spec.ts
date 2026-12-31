// @vitest-environment node

/**
 * Limites de fréquence de la réservation : par adresse e-mail, puis, plus largement, par connexion.
 * Plusieurs personnes d'une même entreprise partagent une connexion sans se gêner.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

let adresse = "203.0.113.9";
const REDIRECTIONS: string[] = [];
const reserverCreneau = vi.fn();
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
/** Compteur en mémoire : mêmes noms et mêmes verdicts que `@/lib/rate-limit`, sans fenêtre glissante. */
const COMPTEURS = new Map<string, number>();
function compter(cle: string, limite: number): boolean {
  const n = COMPTEURS.get(cle) ?? 0;
  if (n >= limite) return false;
  COMPTEURS.set(cle, n + 1);
  return true;
}
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string, c: { limit: number }) => ({ allowed: compter(cle, c.limit) }),
  reserverTentative: async (cle: string, c: { limit: number }) => {
    const allowed = compter(cle, c.limit);
    return {
      allowed,
      rendre: async () => {
        if (allowed) COMPTEURS.set(cle, COMPTEURS.get(cle)! - 1);
      },
    };
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => adresse }));
vi.mock("@/lib/security/honeypot-observable", () => ({
  signalerHoneypot: async () => undefined,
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
import { CHAMPS, CHAMP_LOCALE } from "@/server/calendly/formulaire-reservation";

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
    [CHAMPS.profil]: "client",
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
  adresse = "203.0.113.9";
  COMPTEURS.clear();
  REDIRECTIONS.length = 0;
  reserverCreneau.mockReset();
  deposerLaReprise.mockReset();
  reserverCreneau.mockResolvedValue(SUCCES);
  process.env.RESERVATION_DIRECTE_ACTIVE = "true";
});

const reserver = (email: string) => soumettre(formulaire({ [CHAMPS.email]: email }));
const dernierMessage = () =>
  (deposerLaReprise.mock.calls.at(-1)?.[1] as Record<string, string>)[CHAMPS.debut];

describe("limites de fréquence de la réservation", () => {
  it("huit collègues sur la même connexion réservent tous", async () => {
    for (let i = 0; i < 8; i++) {
      expect(await reserver(`collegue${i}@exemple.fr`)).toContain("/appel/confirme");
    }
  });

  it("une même adresse e-mail est arrêtée après quelques réservations, quelle que soit la casse", async () => {
    for (let i = 0; i < 3; i++) await reserver("camille@exemple.fr");
    adresse = "198.51.100.7";
    expect(await reserver("  Camille@Exemple.FR ")).toContain("/appel/reserver?debut=");
    expect(reserverCreneau).toHaveBeenCalledTimes(3);
    expect(dernierMessage()).toContain("Cette adresse e-mail");
  });

  it("les refus d'une adresse ne consomment pas la limite de la connexion", async () => {
    for (let i = 0; i < 25; i++) await reserver("camille@exemple.fr");
    expect(await reserver("dominique@exemple.fr")).toContain("/appel/confirme");
  });

  it("une connexion qui change d'adresse à chaque envoi est arrêtée", async () => {
    for (let i = 0; i < 40; i++) await reserver(`robot${i}@exemple.fr`);
    expect(reserverCreneau.mock.calls.length).toBeLessThanOrEqual(20);
    expect(dernierMessage()).toContain("connexion");
    expect(dernierMessage()).not.toContain("Vous avez déjà réservé");
  });

  it("refusé pour la connexion, l'adresse e-mail ne perd pas son droit", async () => {
    for (let i = 0; i < 20; i++) await reserver(`robot${i}@exemple.fr`);
    for (let i = 0; i < 5; i++) await reserver("camille@exemple.fr");
    adresse = "198.51.100.7";
    expect(await reserver("camille@exemple.fr")).toContain("/appel/confirme");
  });

  it("la clé du compteur ne porte pas l'adresse e-mail en clair", async () => {
    await reserver("camille@exemple.fr");
    expect([...COMPTEURS.keys()].join(" ")).not.toContain("camille");
  });
});

describe("seule une réservation faite consomme une place", () => {
  it("trois créneaux déjà pris : la quatrième tentative réserve", async () => {
    reserverCreneau.mockResolvedValue({ ok: false, raison: "creneau_pris" });
    for (let i = 0; i < 3; i++) await reserver("camille@exemple.fr");
    reserverCreneau.mockResolvedValue(SUCCES);
    expect(await reserver("camille@exemple.fr")).toContain("/appel/confirme");
  });

  it("sans réponse de l'agenda, la place reste prise", async () => {
    reserverCreneau.mockResolvedValue({ ok: false, raison: "silence" });
    for (let i = 0; i < 3; i++) await reserver("camille@exemple.fr");
    reserverCreneau.mockClear();
    await reserver("camille@exemple.fr");
    expect(reserverCreneau).not.toHaveBeenCalled();
  });

  it("des adresses IPv6 d'un même réseau comptent pour une seule connexion", async () => {
    for (let i = 0; i < 40; i++) {
      adresse = `2001:db8:1:2::${(i + 1).toString(16)}`;
      await reserver(`robot${i}@exemple.fr`);
    }
    expect(reserverCreneau.mock.calls.length).toBeLessThanOrEqual(20);
  });

  const reseau = (i: number) => `2001:db8:${(i + 1).toString(16)}:${(i + 7).toString(16)}::1`;

  it("des réseaux IPv6 différents à chaque envoi finissent par être arrêtés", async () => {
    for (let i = 0; i < 100; i++) {
      adresse = reseau(i);
      await reserver(`robot${i}@exemple.fr`);
    }
    expect(reserverCreneau.mock.calls.length).toBeLessThanOrEqual(60);
    expect(dernierMessage()).toContain("page Contact");
    // Le plafond commun atteint, une adresse IPv4 réserve toujours.
    adresse = "198.51.100.7";
    expect(await reserver("camille@exemple.fr")).toContain("/appel/confirme");
  });

  it("une réservation non faite rend aussi sa place au plafond commun", async () => {
    reserverCreneau.mockResolvedValue({ ok: false, raison: "creneau_pris" });
    for (let i = 0; i < 60; i++) {
      adresse = reseau(i);
      await reserver(`personne${i}@exemple.fr`);
    }
    reserverCreneau.mockResolvedValue(SUCCES);
    adresse = reseau(90);
    expect(await reserver("camille@exemple.fr")).toContain("/appel/confirme");
  });

  it("refusée par le plafond commun, une personne garde ses droits", async () => {
    for (let i = 0; i < 60; i++) {
      adresse = reseau(i);
      await reserver(`robot${i}@exemple.fr`);
    }
    adresse = reseau(90);
    for (let i = 0; i < 5; i++) await reserver("camille@exemple.fr");
    adresse = "198.51.100.7";
    expect(await reserver("camille@exemple.fr")).toContain("/appel/confirme");
  });
});
