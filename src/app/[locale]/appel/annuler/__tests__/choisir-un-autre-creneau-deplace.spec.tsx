/**
 * « Choisir un autre créneau » DÉPLACE le rendez-vous, il n'en crée pas un second.
 *
 * Le défaut fermé (2026-12-24) : pour un rendez-vous client, le lien menait à `/appel`, la réservation
 * ordinaire. La personne gardait l'ancien rendez-vous ET en prenait un nouveau. On rend ici la VRAIE page,
 * avec de vrais jetons signés : le lien doit mener au report du MÊME rendez-vous. Une fois le rendez-vous
 * annulé, il n'y a plus de doublon possible : la reprise ordinaire est la bonne sortie.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ v27: true, rdv: {} as Record<string, unknown> }));

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => etat.v27 }));
vi.mock("@/lib/prisma", () => ({
  prisma: { calendlyEvent: { findUnique: async () => etat.rdv } },
}));
vi.mock("../actions", () => ({ annulerDepuisLeLien: async () => {} }));

import { lienDuGeste, lireLeLien } from "@/server/calendly/liens-rendez-vous";
import AnnulerPage from "../page";

const ID = "rdv-1";
const DEMAIN = new Date(Date.now() + 86_400_000);

async function rendre(): Promise<Document> {
  const lien = await lienDuGeste({
    rendezVousId: ID,
    debut: DEMAIN,
    locale: "fr",
    geste: "cancel",
  });
  const t = new URL(lien, "https://exemple.invalid").searchParams.get("t")!;
  const page = await AnnulerPage({
    params: Promise.resolve({ locale: "fr" }),
    searchParams: Promise.resolve({ t }),
  });
  return new DOMParser().parseFromString(renderToStaticMarkup(page), "text/html");
}

const liens = (doc: Document, texte: string) =>
  [...doc.querySelectorAll("a")]
    .filter((a) => a.textContent?.trim() === texte)
    .map((a) => a.getAttribute("href")!);

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret-de-test-suffisamment-long-0123456789");
  etat.rdv = {
    id: ID,
    startTime: DEMAIN,
    status: "scheduled",
    location: "https://meet.example.invalid/x",
    rawPayload: null,
    eventTypeName: "Échange",
    typeRendezVous: "diagnostic",
  };
});

describe.each([
  ["nouvel habillage", true],
  ["ancien habillage", false],
])("%s", (_nom, v27) => {
  beforeEach(() => {
    etat.v27 = v27;
  });

  it.each([
    ["client", "diagnostic", DEMAIN],
    ["échange projet", "echange_projet", DEMAIN],
    ["non classé", null, DEMAIN],
    ["apporteur", "apporteur", DEMAIN],
    ["horaire absent en base", "diagnostic", null],
  ])("rendez-vous actif (%s) : le lien déplace CE rendez-vous", async (_cas, type, startTime) => {
    Object.assign(etat.rdv, { typeRendezVous: type, startTime });
    const hrefs = liens(await rendre(), "Choisir un autre créneau");
    expect(hrefs).toHaveLength(1);
    const url = new URL(hrefs[0]!, "https://exemple.invalid");
    expect(url.pathname).toBe("/fr/appel/reporter");
    // Le vrai lecteur de la page de report accepte ce jeton, pour le même rendez-vous.
    expect(await lireLeLien(url.searchParams.get("t")!, "reschedule")).toEqual({
      ok: true,
      rendezVousId: ID,
    });
  });

  it.each([
    ["diagnostic", "/fr/appel"],
    ["apporteur", "/fr/appel/apporteur"],
  ])("rendez-vous déjà annulé (%s) : reprise ordinaire, aucun report", async (type, attendu) => {
    Object.assign(etat.rdv, { typeRendezVous: type, status: "canceled" });
    const doc = await rendre();
    expect(liens(doc, "Reprendre un rendez-vous")).toEqual([attendu]);
    expect(doc.body.innerHTML).not.toContain("/appel/reporter");
  });
});
