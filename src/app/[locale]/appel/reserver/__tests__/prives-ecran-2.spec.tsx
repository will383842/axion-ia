/**
 * Écran 2 (`/fr/appel/reserver`) des rendez-vous privés : la vraie page est rendue (interrupteurs, Calendly et jetons
 * simulés). Même gabarit v2027 que le parcours public ; champs et paramètres de l'ancien formulaire, ni plus ni moins.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  nouvelle: true,
  directe: true,
  accord: true,
  reprise: null as unknown,
  questions: [] as unknown[],
}));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("../actions", () => ({ soumettreLaReservation: vi.fn() }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async (_cle: string, locale: string) => etat.nouvelle && locale === "fr",
  avecApercu: (_cle: string, meta: unknown) => meta,
}));
vi.mock("@/lib/arrivee-accord", async (original) => ({
  ...(await original<typeof import("@/lib/arrivee-accord")>()),
  provenanceAccepteeDuVisiteur: async () => etat.accord,
}));
vi.mock("@/server/calendly/alertes-reservation", () => ({ signalerRepliPermanent: vi.fn() }));
vi.mock("@/server/calendly/annonces-echange-formateur", () => ({
  nosEmailsPourEchangeFormateur: async () => true,
}));
vi.mock("@/server/calendly/availability", () => ({
  resoudreEventTypePourReservation: async () => ({ dureeMinutes: 25, questions: etat.questions }),
}));
vi.mock("@/server/calendly/reprise-formulaire", () => ({
  lireLaRepriseDuCreneau: async () => etat.reprise,
}));
vi.mock("@/server/calendly/formulaire-reservation", async (original) => ({
  ...(await original<typeof import("@/server/calendly/formulaire-reservation")>()),
  reservationDirecteActive: () => etat.directe,
  creneauExploitable: () => true,
}));
vi.mock("@/server/calendly/choix-rendez-vous", async (original) => ({
  ...(await original<typeof import("@/server/calendly/choix-rendez-vous")>()),
  resoudreChoix: async (choix: string) => ({ choix, url: `https://calendly.test/${choix}` }),
}));
vi.mock("@/features/commercial-application/identite-reservation-vsl", () => ({
  PARAM_JETON_VSL: "j",
  identiteDuJetonVsl: async (j: unknown) =>
    j === "bon" ? { nom: "Alix Essai", email: "alix@essai.test", telephone: "+33600000001" } : null,
}));
vi.mock("@/features/tour-de-france/identite-visio", async (original) => ({
  ...(await original<typeof import("@/features/tour-de-france/identite-visio")>()),
  identiteDuJetonTour: async (j: unknown) =>
    j === "bon" ? { nom: "Sacha Essai", email: "sacha@essai.test", ville: "Annecy" } : null,
}));
vi.mock("@/server/qualiopi/formateurs-independants/identite-reservation", () => ({
  identiteDuJetonReservation: async (j: unknown) =>
    j === "bon" ? { nom: "Camille Essai", email: "camille@essai.test" } : null,
}));

import { CHAMPS, CHAMP_LEURRE } from "@/server/calendly/formulaire-reservation";
import { TYPES_RESERVABLES } from "@/server/calendly/types-reservables";
import { trouverInterdits } from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import ReserverPage, { generateMetadata } from "../page";

const PRIVES = Object.values(TYPES_RESERVABLES).filter((c) => !c.public);
const DEBUT = "2027-01-07T08:30:00.000Z";
const VILLE = {
  libelle: "Ville de votre entreprise",
  type: "string",
  position: 0,
  requise: false,
  choix: [],
  autreAutorise: false,
  champ: "q0",
};
const CONNU = {
  libelle: "Comment nous avez-vous connus ?",
  type: "single_select",
  position: 1,
  requise: false,
  choix: ["Un salon", "Un proche"],
  autreAutorise: false,
  champ: "q1",
};

const props = (rdv: string, sp: Record<string, string> = {}, locale = "fr") => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve({ debut: DEBUT, rdv, ...sp }),
});
const html = async (rdv: string, sp?: Record<string, string>, locale?: string) =>
  renderToStaticMarkup(<>{(await ReserverPage(props(rdv, sp, locale))) as ReactNode}</>).replace(
    /<style[\s\S]*?<\/style>/g,
    "",
  );
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const texte = (h: string) =>
  decode(h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ");
const cache = (h: string, nom: string) =>
  h.match(new RegExp(`<input type="hidden" name="${nom}" value="([^"]*)"`))?.[1];
/** Les noms de champs envoyés (hors leurre et champs techniques de React). */
const noms = (h: string) =>
  [
    ...new Set(
      [...h.matchAll(/<(?:input|textarea|select)\b[^>]*\bname="([^"$]+)"/g)].map((m) => m[1]!),
    ),
  ].sort();

beforeEach(() => {
  etat.nouvelle = true;
  etat.directe = true;
  etat.accord = true;
  etat.reprise = null;
  etat.questions = [VILLE, CONNU];
});

describe("écran 2 des rendez-vous privés au gabarit v2027", () => {
  it.each(PRIVES)("$choix : gabarit v2027, un seul H1, promesse et étapes du type", async (c) => {
    const h = await html(c.choix);
    expect(h).toContain('data-refonte="2027"');
    const h1 = h.match(/<h1[\s>][\s\S]*?<\/h1>/g);
    expect(h1).toHaveLength(1);
    expect(texte(h1![0]!)).toBe("Vos coordonnées");
    expect(h).toContain('aria-label="Avancement : étape 2 sur 3"');
    const t = texte(h);
    expect(t).toContain("Jeudi 7 janvier, 09 h 30");
    expect(t).toContain("Heure de Paris · 25 min");
    expect(t).toContain(c.promesse);
    expect(t).toContain(c.troisiemeEtape);
    expect(t).toContain(c.deuxiemeEtapeAvecNosEmails ?? c.deuxiemeEtape);
    expect(h).toMatch(/class="retour"[^>]*><svg width="22" height="22"/); // jamais une flèche géante
    // Rien du rendez-vous public.
    expect(t).not.toMatch(/gratuit|Visio ou téléphone|Deux rappels/i);
    expect(t).not.toMatch(/Tour France IA|Diagnostic IA/);
    expect(trouverInterdits(t)).toEqual([]);
  });

  it.each(PRIVES)("$choix : mêmes champs que l'ancien formulaire", async (c) => {
    const neuf = noms(await html(c.choix, { depuis: "essai", utm_source: "lettre" }));
    etat.nouvelle = false;
    const ancien = noms(await html(c.choix, { depuis: "essai", utm_source: "lettre" }));
    expect(neuf).toEqual(ancien);
    expect(neuf).toEqual(
      expect.arrayContaining([
        ...[CHAMPS.nom, CHAMPS.email, CHAMPS.telephone, CHAMPS.invites, CHAMPS.consent],
        ...["q0", "q1", CHAMP_LEURRE],
      ]),
    );
    expect(neuf).not.toContain(CHAMPS.porte);
    expect(neuf).not.toContain(CHAMPS.profil);
    expect(neuf).not.toContain(CHAMPS.entreprise);
  });

  it.each(PRIVES)("$choix : paramètres transmis (rdv, depuis, UTM, ref, po)", async (c) => {
    const suivi = {
      depuis: "essai",
      utm_source: "lettre",
      ref: "partenaire",
      po: "/fr/blog/essai",
    };
    const h = await html(c.choix, suivi);
    etat.nouvelle = false;
    const ancien = await html(c.choix, suivi);
    for (const nom of ["debut", "locale", "rdv", "depuis", "utm_source", "ref", "po", "format"])
      expect(cache(h, nom), nom).toBe(cache(ancien, nom));
    expect(cache(h, "rdv")).toBe(c.choix);
    expect(cache(h, "depuis")).toBe("essai");
    expect(cache(h, "utm_source")).toBe("lettre");
    // Retour au calendrier DU TYPE, et lien de secours : les mêmes adresses qu'avant.
    const retour = decode(h.match(/class="retour" href="([^"]+)"/)![1]!);
    expect(retour).toContain(`/fr/appel/${c.route}`);
    expect(decode(ancien)).toContain(`href="${retour}"`);
    const secours = h.match(/href="(https:\/\/calendly\.test[^"]*)"/)![1]!;
    expect(ancien).toContain(`href="${secours}"`);
  });

  it("sans accord à la provenance, l'UTM n'est pas recopié", async () => {
    etat.accord = false;
    expect(cache(await html("tour", { utm_source: "lettre" }), "utm_source")).toBeUndefined();
  });

  it("jeton : nom, e-mail, téléphone ou ville proposés ; un jeton faux laisse le formulaire vide", async () => {
    const tour = await html("tour", { j: "bon" });
    for (const v of ["Sacha Essai", "sacha@essai.test", "Annecy"])
      expect(tour).toContain(`value="${v}"`);
    const apporteur = await html("apporteur", { j: "bon" });
    for (const v of ["Alix Essai", "alix@essai.test", "+33600000001"])
      expect(apporteur).toContain(`value="${v}"`);
    expect(await html("formateur", { j: "bon" })).toContain('value="camille@essai.test"');
    expect(await html("tour", { j: "faux" })).not.toContain("essai.test");
  });

  it("après un refus : saisie et erreurs rendues, volet des invités ouvert, jamais replié sur son message", async () => {
    expect(await html("tour")).not.toMatch(/<details[^>]*\sopen/);
    etat.reprise = {
      debut: DEBUT,
      erreurs: {
        [CHAMPS.invites]: "Cette adresse semble incomplète : x",
        [CHAMPS.consent]: "Votre accord est nécessaire pour enregistrer ce rendez-vous.",
      },
      valeurs: { [CHAMPS.nom]: "Sacha Essai", [CHAMPS.invites]: "x" },
      abandonnes: [],
    };
    // Comme en vrai : l'adresse d'après refus (`urlDuFormulaire`) ne porte pas le jeton.
    const h = await html("tour");
    expect(h).toContain("2 points à corriger avant d’envoyer.");
    expect(h).toMatch(/<details[^>]*\sopen/);
    expect(h).toContain('id="invites-erreur"');
    expect(h).toContain('id="consent-erreur"');
    expect(h).toContain('value="Sacha Essai"');
    // Un lien à jeton ouvert ensuite : son préremplissage l'emporte, rien de la reprise ne s'affiche.
    const lien = await html("tour", { j: "bon" });
    expect(lien).toContain('value="sacha@essai.test"');
    expect(lien).not.toContain("points à corriger");
    expect(lien).not.toContain('id="invites-erreur"');
  });

  it("interrupteur éteint ou anglais : l'ancien rendu, un seul H1", async () => {
    for (const locale of ["fr", "en"]) {
      etat.nouvelle = locale === "en";
      const h = await html("apporteur", {}, locale);
      expect(h).not.toContain('data-refonte="2027"');
      expect(h.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(texte(h)).toContain("Plus qu'une minute et c'est réservé");
    }
  });

  it.each(PRIVES)(
    "$choix : réservation directe éteinte, retour au calendrier du type",
    async (c) => {
      etat.directe = false;
      await expect(ReserverPage(props(c.choix))).rejects.toThrow(`redirect:/fr/appel/${c.route}`);
    },
  );

  it("toujours noindex, nofollow, avec ou sans jeton", async () => {
    for (const c of PRIVES)
      for (const sp of [{}, { j: "bon" }] as Record<string, string>[])
        expect((await generateMetadata(props(c.choix, sp))).robots, c.choix).toEqual({
          index: false,
          follow: false,
        });
  });

  it("le parcours public garde ses champs : entreprise, « un mot » et porte, sans case ni invités", async () => {
    const h = await html("diagnostic");
    const n = noms(h);
    expect(n).toEqual(expect.arrayContaining([CHAMPS.entreprise, CHAMPS.unMot, CHAMPS.porte]));
    expect(n).not.toContain(CHAMPS.invites);
    expect(n).not.toContain("q0"); // question facultative
    expect(cache(h, CHAMPS.consent)).toBe("on");
    expect(h).not.toContain("calendly.test");
  });
});
