/**
 * Rendez-vous privés v2027 : la vraie page `/fr/appel/<type>` est rendue (créneaux et interrupteur simulés, aucun appel
 * à Calendly). Chaque type rend le nouveau corps, avec son propre H1, un seul H1, et rien d'un autre rendez-vous.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ nouvelle: true, directe: true, creneaux: true }));

vi.mock("next-intl/server", async (original) => ({
  ...(await original<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async (_cle: string, locale: string) => etat.nouvelle && locale === "fr",
  avecApercu: async (_cle: string, meta: unknown) => meta,
}));
vi.mock("@/server/calendly/formulaire-reservation", async (original) => ({
  ...(await original<typeof import("@/server/calendly/formulaire-reservation")>()),
  reservationDirecteActive: () => etat.directe,
}));
vi.mock("@/server/calendly/annonces-echange-formateur", () => ({
  nosEmailsPourEchangeFormateur: async () => true,
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (original) => ({
  ...(await original<typeof import("@/server/calendly/choix-rendez-vous")>()),
  resoudreLesDeuxChoix: async () => ({
    diagnostic: { choix: "diagnostic", url: "https://calendly.test/d", replie: false },
    projet: { choix: "projet", url: "https://calendly.test/p", replie: false },
  }),
  resoudreChoix: async (choix: string) => ({
    choix,
    url: `https://calendly.test/${choix}`,
    replie: false,
    dureeMinutes: 25,
  }),
}));
vi.mock("@/server/calendly/availability", () => ({
  fetchAvailableSlots: async () =>
    etat.creneaux
      ? {
          ok: true,
          days: [
            {
              dateKey: "2027-01-07",
              slots: [{ startIso: "2027-01-07T08:30:00.000Z", schedulingUrl: "https://x.test" }],
            },
          ],
        }
      : { ok: false, reason: "not_configured" },
}));

import { TYPES_RESERVABLES } from "@/server/calendly/types-reservables";
import AppelPage from "../../page";
import RendezVousPage, { generateMetadata } from "../../[type]/page";
import { titreEnParties } from "../CorpsPrive";
import { PRIVE } from "../contenu-2027";
import {
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

const PRIVES = Object.values(TYPES_RESERVABLES).filter((c) => !c.public);

/** L'élément rendu par la page d'`/appel`, sans passer par le rendu asynchrone de React. */
async function page(route: string, sp: Record<string, string> = {}, locale = "fr") {
  const porte = (await RendezVousPage({
    params: Promise.resolve({ locale, type: route }),
    searchParams: Promise.resolve(sp),
  })) as { type: unknown; props: Parameters<typeof AppelPage>[0] };
  expect(porte.type).toBe(AppelPage);
  return AppelPage(porte.props) as Promise<ReactNode>;
}
const html = async (route: string, sp?: Record<string, string>) =>
  renderToStaticMarkup(<>{await page(route, sp)}</>).replace(/<style[\s\S]*?<\/style>/g, "");
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const texte = (h: string) =>
  decode(h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ");

beforeEach(() => {
  etat.nouvelle = true;
  etat.directe = true;
  etat.creneaux = true;
});

describe("rendez-vous privés au gabarit v2027", () => {
  it("contre-témoin : quatre types privés", () => {
    expect(PRIVES.map((c) => c.route).sort()).toEqual([
      "apporteur",
      "formateur-independant",
      "salon-gofab",
      "tour-france-ia",
    ]);
  });

  it.each(PRIVES)("$route : corps v2027, son propre H1 et un seul", async (config) => {
    const h = await html(config.route, { depuis: "essai" });
    expect(h).toContain('data-refonte="2027"');
    const h1 = h.match(/<h1[\s>][\s\S]*?<\/h1>/g);
    expect(h1).toHaveLength(1);
    expect(texte(h1![0]!)).toBe(config.titre);
    const t = texte(h);
    expect(t).toContain("25 min");
    expect(t).toContain(config.troisiemeEtape);
    expect(t).toContain(config.deuxiemeEtapeAvecNosEmails ?? config.deuxiemeEtape);
    // Le créneau garde le type et l'emplacement ; rien d'un autre rendez-vous, rien de l'ancien corps, aucune photo.
    const lien = decode(h.match(/class="hre" href="([^"]+)"/)![1]!);
    expect(lien).toMatch(/^\/fr\/appel\/reserver\?debut=/);
    expect(lien).toContain(`rdv=${config.choix}`);
    expect(lien).toContain("depuis=essai");
    expect(h).not.toMatch(/data-porte|class="aig"|<details|<img|<iframe/);
    expect(t).not.toMatch(/Comment ça marche|Vous préférez écrire|Décrire d’abord/);
    // noindex : seul le fil d'Ariane est structuré, et il ne nomme pas l'adresse privée.
    const donnees = [
      ...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1])
      .join("");
    expect(donnees).toContain("BreadcrumbList");
    expect(donnees).not.toMatch(/"(?:Service|WebPage|FAQPage)"/);
    expect(donnees).not.toContain(config.route);
  });

  it("sans créneau : « Nous écrire », une seule fois, jamais un calendrier vide", async () => {
    etat.creneaux = false;
    const h = await html("apporteur");
    expect(texte(h)).toContain("Les créneaux ne s’affichent pas pour le moment.");
    expect(h.match(/href="\/fr\/contact"/g)).toHaveLength(1);
    expect(h).not.toContain('class="hre"');
  });

  it("interrupteur éteint, anglais ou réservation directe éteinte : l'ancien corps", async () => {
    const estNouveau = async (locale = "fr") => {
      const e = (await page("apporteur", {}, locale)) as { props: { children: unknown[] } };
      return e.props.children.length === 2; // mesure du Tour + nouveau corps ; l'ancien en a quatre
    };
    expect(await estNouveau()).toBe(true);
    expect(await estNouveau("en")).toBe(false);
    etat.directe = false;
    expect(await estNouveau()).toBe(false);
    etat.directe = true;
    etat.nouvelle = false;
    expect(await estNouveau()).toBe(false);
  });

  it("toujours noindex", async () => {
    for (const c of PRIVES) {
      const m = await generateMetadata({
        params: Promise.resolve({ locale: "fr", type: c.route }),
      });
      expect(m.robots, c.route).toEqual({ index: false, follow: false });
    }
  });

  it("le titre se recompose à l'identique ; nos mots communs n'ont aucune valeur interdite", () => {
    for (const c of PRIVES) {
      const { avant, accent, apres } = titreEnParties(c.titre);
      expect(avant + accent + apres).toBe(c.titre);
    }
    expect(trouverInterdits(textesDe(PRIVE).join(" . "))).toEqual([]);
  });
});
