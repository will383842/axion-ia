/**
 * Écran 2 des rendez-vous PUBLICS : la vraie page (`reserver/page.tsx`) est rendue, Calendly simulé. La réponse à
 * « Vous êtes… » vient de l'URL ou de la reprise ; un créneau refusé renvoie au calendrier en le disant.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ reprise: null as unknown }));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("../actions", () => ({ soumettreLaReservation: vi.fn() }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => true,
  avecApercu: (_cle: string, meta: unknown) => meta,
}));
vi.mock("@/lib/arrivee-accord", async (original) => ({
  ...(await original<typeof import("@/lib/arrivee-accord")>()),
  provenanceAccepteeDuVisiteur: async () => false,
}));
vi.mock("@/server/calendly/alertes-reservation", () => ({ signalerRepliPermanent: vi.fn() }));
vi.mock("@/server/calendly/availability", () => ({
  resoudreEventTypePourReservation: async () => ({ dureeMinutes: 45, questions: [] }),
}));
vi.mock("@/server/calendly/reprise-formulaire", () => ({
  lireLaRepriseDuCreneau: async () => etat.reprise,
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (original) => ({
  ...(await original<typeof import("@/server/calendly/choix-rendez-vous")>()),
  resoudreChoix: async (choix: string) => ({ choix, url: `https://calendly.test/${choix}` }),
}));

import { CHAMPS } from "@/server/calendly/formulaire-reservation";
import { AIGUILLE } from "../../_v2027/contenu-2027";
import ReserverPage from "../page";

const DEBUT = new Date(Date.now() + 5 * 86_400_000).toISOString();
const html = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    <>
      {
        (await ReserverPage({
          params: Promise.resolve({ locale: "fr" }),
          searchParams: Promise.resolve({ debut: DEBUT, rdv: "projet", ...sp }),
        })) as ReactNode
      }
    </>,
  );
const radios = (h: string) => [...h.matchAll(/<input[^>]*type="radio"[^>]*name="profil"[^>]*>/g)];
const refus = (profil?: string) => ({
  erreurs: { [CHAMPS.profil]: AIGUILLE.reserve },
  valeurs: profil ? { [CHAMPS.profil]: profil } : {},
  abandonnes: [],
});

beforeEach(() => {
  etat.reprise = null;
  process.env.RESERVATION_DIRECTE_ACTIVE = "true";
});

describe("écran 2 public : « Vous êtes… »", () => {
  it("profil lu dans l'URL : champ caché, aucune question", async () => {
    const h = await html({ profil: "client" });
    expect(h).toMatch(/<input type="hidden" name="profil" value="client"/);
    expect(radios(h)).toHaveLength(0);
  });

  it("profil absent : cinq boutons radio, aucun coché", async () => {
    const r = radios(await html());
    expect(r).toHaveLength(5);
    for (const m of r) expect(m[0]).not.toContain("checked");
  });

  it("valeur arbitraire : jamais recopiée", async () => {
    const h = await html({ profil: "zzz-forge" });
    expect(h).not.toContain("zzz-forge");
    expect(radios(h)).toHaveLength(5);
  });

  it("refus affiché DANS le fieldset des radios, relié à chacun d'eux", async () => {
    etat.reprise = refus("candidat");
    const h = await html();
    const bloc = h.match(/<fieldset[^>]*id="profil"[\s\S]*?<\/fieldset>/)![0];
    const message = bloc.match(/<p id="profil-erreur">[\s\S]*?<\/p>/)![0];
    expect(message).toContain(AIGUILLE.reserve);
    expect(message).toContain(AIGUILLE.changer);
    expect(h.split(AIGUILLE.changer)).toHaveLength(2);
    for (const m of radios(bloc)) expect(m[0]).toContain('aria-describedby="profil-erreur"');
    expect(radios(bloc)).toHaveLength(5);
  });
});

describe("écran 2 public : créneau refusé", () => {
  it.each(["2020-01-01T10:00:00.000Z", "pas-une-date"])(
    "%s : calendrier avec `creneau=indisponible` puis `#creneaux`",
    async (debut) => {
      await expect(html({ debut })).rejects.toThrow(
        /^redirect:\/fr\/appel\?[^#]*rdv=projet[^#]*&creneau=indisponible#creneaux$/,
      );
    },
  );

  it("sans créneau : retour au calendrier, sans message", async () => {
    await expect(html({ debut: "" })).rejects.toThrow(
      /^redirect:\/fr\/appel\?(?!.*creneau=).*#creneaux$/,
    );
  });
});
