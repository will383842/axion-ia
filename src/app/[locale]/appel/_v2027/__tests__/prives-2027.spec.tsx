/**
 * Rendez-vous privés v2027 : la vraie page `/fr/appel/<type>` est rendue (créneaux et interrupteur simulés, aucun appel
 * à Calendly). Chaque type rend le nouveau corps, avec son propre H1, un seul H1, et rien d'un autre rendez-vous.
 */
import type { ReactNode } from "react";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ nouvelle: true, directe: true, creneaux: true }));

vi.mock("next-intl/server", async (original) => ({
  ...(await original<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
// Composant asynchrone à traductions : hors sujet ici.
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async (_cle: string, locale: string) => etat.nouvelle && locale === "fr",
  avecApercu: async (_cle: string, meta: unknown) => meta,
}));
vi.mock("@/server/calendly/formulaire-reservation", async (original) => ({
  ...(await original<typeof import("@/server/calendly/formulaire-reservation")>()),
  reservationDirecteActive: () => etat.directe,
}));
vi.mock("@/features/tour-de-france/jeton-demande", async (original) => ({
  ...(await original<typeof import("@/features/tour-de-france/jeton-demande")>()),
  lireJetonDemande: (v: unknown) => (v === "jeton.valide" ? { id: "demande" } : null),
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

import { SITE_WEB_MAX } from "@/server/calendly/formulaire-reservation";
import { TYPES_RESERVABLES } from "@/server/calendly/types-reservables";
import AppelPage from "../../page";
import RendezVousPage, { generateMetadata } from "../../[type]/page";
import { titreEnParties } from "../CorpsPrive";
import { PRIVE } from "../contenu-2027";
import { FormulaireRdv2027 } from "../FormulaireRdv2027";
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
/** Les deux corps, l'ancien compris (il porte des composants asynchrones). */
async function htmlComplet(route: string, locale = "fr"): Promise<string> {
  const flux = await renderToReadableStream(<>{await page(route, {}, locale)}</>);
  await flux.allReady;
  return new Response(flux).text();
}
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

  it.each(PRIVES)("$route : fil d'Ariane, « Réserver un appel » est un lien", async (config) => {
    const h = await html(config.route);
    const fil = h.match(/<nav class="p27-fil"[\s\S]*?<\/nav>/)![0];
    expect(fil).toMatch(/<a [^>]*href="\/fr\/appel"[^>]*>Réserver un appel<\/a>/);
    expect(fil.match(/aria-current="page"/g)).toHaveLength(1);
    expect(fil).toContain('<li aria-current="page">Votre rendez-vous</li>');
    // Le dernier élément n'a pas d'adresse publique : il n'est pas dans les données structurées.
    const json = [
      ...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => JSON.parse(m[1]!));
    const liste = json
      .flatMap((j) => j["@graph"] ?? [j])
      .find((n: { "@type": string }) => n["@type"] === "BreadcrumbList");
    expect(liste.itemListElement.map((i: { name: string }) => i.name)).toEqual([
      "Accueil",
      "Réserver un appel",
    ]);
  });

  it("le lien de créneau transmet l'UTM et le jeton vérifié ; un jeton faux n'est pas recopié", async () => {
    const lien = async (j: string) => {
      const h = await html("tour-france-ia", { utm_source: "lettre", depuis: "essai", j });
      return new URL(decode(h.match(/class="hre" href="([^"]+)"/)![1]!), "https://axion-ia.test")
        .searchParams;
    };
    const bon = await lien("jeton.valide");
    expect(bon.get("rdv")).toBe("tour");
    expect(bon.get("utm_source")).toBe("lettre");
    expect(bon.get("depuis")).toBe("essai");
    expect(bon.get("j")).toBe("jeton.valide");
    const faux = await lien("jeton.faux");
    expect(faux.get("utm_source")).toBe("lettre");
    expect(faux.has("j")).toBe(false);
  });

  it("sans créneau : « Nous écrire », une seule fois, jamais un calendrier vide", async () => {
    etat.creneaux = false;
    const h = await html("apporteur");
    expect(texte(h)).toContain("Les créneaux ne s’affichent pas pour le moment.");
    expect(h.match(/href="\/fr\/contact"/g)).toHaveLength(1);
    expect(h).not.toContain('class="hre"');
  });

  it("interrupteur éteint, anglais ou réservation directe éteinte : l'ancien corps", async () => {
    const attendre = async (nouveau: boolean, locale = "fr") => {
      const h = await htmlComplet("apporteur", locale);
      expect(h.includes('data-refonte="2027"')).toBe(nouveau);
      expect(h.includes('id="appel-cta-h2"')).toBe(!nouveau); // bandeau « écrire d'abord » : ancien corps seulement
      expect(h.match(/<h1[\s>]/g)).toHaveLength(1);
    };
    await attendre(true);
    await attendre(false, "en");
    etat.directe = false;
    await attendre(false);
    etat.directe = true;
    etat.nouvelle = false;
    await attendre(false);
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

describe("formulaire privé : longueur des questions texte court", () => {
  it("le site web s'arrête à la limite du serveur, les autres champs gardent 2 000", () => {
    const question = (libelle: string, position: number) => ({
      libelle,
      type: "string" as const,
      position,
      requise: false,
      choix: [],
      autreAutorise: false,
      champ: `question_${position}`,
    });
    const h = renderToStaticMarkup(
      <FormulaireRdv2027
        debutIso="2027-01-07T08:30:00.000Z"
        prive={{ replidUrl: "https://calendly.test/tour" }}
        questions={[question("Votre site web", 0), question("Nom de l'entreprise", 1)]}
        formats={["visio"]}
        action={async () => {}}
        locale="fr"
        champLocale="locale"
        champLeurre="leurre"
        retourAuCalendrier="/fr/appel/tour-france-ia"
      />,
    );
    const limite = (champ: string) =>
      h.match(new RegExp(`<input[^>]*id="${champ}"[^>]*>`))?.[0].match(/maxLength="(\d+)"/i)?.[1];
    expect(limite("question_0")).toBe(String(SITE_WEB_MAX));
    expect(limite("question_1")).toBe("2000");
  });
});

describe("« Vous êtes… » : la page publique seulement", () => {
  /** La vraie page publique `/appel`, rendue avec ses paramètres. */
  const publique = async (sp: Record<string, string> = {}) =>
    renderToStaticMarkup(
      <>
        {await AppelPage({
          params: Promise.resolve({ locale: "fr" }),
          searchParams: Promise.resolve(sp),
        })}
      </>,
    ).replace(/<style[\s\S]*?<\/style>/g, "");

  it("publique : question affichée, calendrier fermé, liens de créneau avec `profil=client` et le suivi", async () => {
    etat.creneaux = true;
    const h = await publique({ utm_source: "linkedin" });
    expect(h).toContain('<nav class="profils"');
    expect(h).toContain('class="carte panneau-creneaux"');
    const lien = h.match(/class="hre" href="([^"]+)"/)![1]!;
    expect(lien).toContain("profil=client");
    expect(lien).toContain("utm_source=linkedin");
  });

  it("`?creneau=indisponible` : calendrier ouvert par le serveur et message annoncé", async () => {
    etat.creneaux = true;
    const h = await publique({ rdv: "diagnostic", creneau: "indisponible" });
    expect(h).toContain('class="carte panneau-creneaux ouvert"');
    expect(h).toContain("Ce créneau n’est plus disponible. Choisissez-en un autre.");
    expect(h).toContain('role="status"');
  });

  it.each(PRIVES)(
    "$choix (privé) : ni question ni profil, calendrier visible d'office",
    async (c) => {
      etat.creneaux = true;
      const h = await html(c.route!);
      expect(h).not.toContain('class="profils"');
      expect(h).not.toContain("panneau");
      expect(h).not.toContain("profil=");
      expect(h).toContain('<section class="carte" aria-labelledby="t-creneaux" id="creneaux">');
      expect(h).toContain('class="hre"');
    },
  );
});
