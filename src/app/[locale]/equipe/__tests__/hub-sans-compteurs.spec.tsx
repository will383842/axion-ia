/**
 * Pages Équipe (ancien hub, hub v2027, hub par type) : aucun nombre de collaborateurs, de personnes ni de lieux
 * à l'écran. La puce « Coaching IA » reste là où elle était. Restent volontairement : les libellés lus par les
 * lecteurs d'écran et le marqueur des points groupés de la carte.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ nouvelle: false }));

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => etat.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: unknown; children?: ReactNode }) => (
    <a href={String(href)} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { miniFicheCarte: "a", logoPhoto: "b" },
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({ lireHubsIndexables: async () => [] }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  generiquesIndexables: async () => new Set<string>(),
  listFichesProvisoires: async () => [],
}));
vi.mock("@/lib/equipe/collaborateurs", async () => {
  const { MEMBRES } = await import("./hub-sans-compteurs.donnees");
  return { listPublishedMembers: async () => MEMBRES };
});
vi.mock("@/lib/equipe/carte-source", async () => {
  const { hubDeTest } = await import("./hub-sans-compteurs.donnees");
  return { lireCarteCollaborateurs: async () => ({ fiches: hubDeTest().fichesCarte }) };
});

import { PageHubType } from "@/components/equipe/hub-type/PageHubType";
import { hubDeTest } from "./hub-sans-compteurs.donnees";
import Page from "../page";

const NOMBRE_COMPTE = /\d+\s*·?\s*(collaborat|personne|lieux?\b|villes?\b)/i;

/** Ce qu'un visiteur voit : sans styles, scripts ni textes réservés aux lecteurs d'écran. */
function ecran(html: string) {
  const d = document.createElement("div");
  d.innerHTML = html;
  d.querySelectorAll("style,script,.sr-only").forEach((e) => e.remove());
  const texte = [...d.querySelectorAll("*")]
    .flatMap((e) => [...e.childNodes])
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent)
    .join(" ")
    .replace(/\s+/g, " ");
  return { d, texte };
}

const pageHub = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));

const pageType = async () => renderToStaticMarkup(<PageHubType hub={hubDeTest()} />);

describe("pages Équipe sans compteurs", () => {
  beforeEach(() => {
    etat.nouvelle = false;
  });

  it.each([
    ["ancien hub", false, pageHub, true],
    ["hub v2027", true, pageHub, false],
    ["hub par type", false, pageType, true],
  ] as const)(
    "%s : aucun nombre de personnes ni de lieux",
    async (_n, nouvelle, rendre, coaching) => {
      etat.nouvelle = nouvelle;
      const { d, texte } = ecran(await rendre());
      // La page est bien celle qu'on croit : personnes et carte rendues.
      expect(texte).toContain("Camille");
      expect(d.querySelector(".cfu-hub, .hubm .carte, .liste")).not.toBeNull();
      expect(d.querySelector('[data-refonte="2027"]') !== null).toBe(nouvelle);

      expect(texte).not.toMatch(NOMBRE_COMPTE);
      for (const s of [
        ".eq-chiffres",
        "[data-hub-compte]",
        ".leg .nb2",
        ".om-n",
        ".role-t small",
      ]) {
        expect(d.querySelector(s), s).toBeNull();
      }
      if (coaching) expect(texte).toContain("Coaching IA");
    },
  );
});
