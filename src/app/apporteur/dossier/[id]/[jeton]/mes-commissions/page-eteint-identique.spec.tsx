// DS-7 : interrupteur V10 ÉTEINT = la page « Mes commissions » rend, au caractère près, le HTML d'avant
// le lot. L'instantané `__instantanes__/mes-commissions-avant-ds7.html` a été pris sur la page AVANT
// la ligne d'aiguillage : il ne se régénère JAMAIS pour faire passer ce test (le supprimer puis relancer
// le fabriquerait à partir du code d'aujourd'hui, donc ne prouverait plus rien).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as unknown,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async () => h.vue,
  contratAuDixDe: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", () => ({
  relevesDeLEspace: async () => [],
}));
vi.mock("../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { ID, JETON, JEUX, VIDE } from "../_v10/__tests__/commissions-jeux";
import Page from "./page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: JETON }) }));

async function toutLeRendu(): Promise<string> {
  const sortie: string[] = [];
  for (const statut of ["signe", "resilie"] as const)
    for (const fiches of [false, true])
      for (const [nom, vue] of Object.entries({ vide: VIDE, ...JEUX })) {
        process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = String(fiches);
        h.dossier =
          statut === "signe"
            ? { id: ID, statut, prenom: "Marie", regimeTva: "assujetti" }
            : { id: ID, statut, restreint: true, prenom: "Marie", regimeTva: "assujetti" };
        h.vue = vue;
        sortie.push(`<!-- statut=${statut} fiches=${fiches} jeu=${nom} -->\n${await rendre()}`);
      }
  return sortie.join("\n") + "\n";
}

describe("Mes commissions, interrupteur V10 éteint", () => {
  beforeEach(() => {
    process.env.APPORTEUR_MES_COMMISSIONS_ENABLED = "true";
  });
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
    delete process.env.APPORTEUR_MES_COMMISSIONS_ENABLED;
  });

  it("absent : même HTML qu'avant le lot (instantané pris avant la ligne d'aiguillage)", async () => {
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/mes-commissions-avant-ds7.html",
    );
  });

  it("« false » et pilote d'un autre apporteur : le même HTML aussi", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "false";
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre-apporteur";
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/mes-commissions-avant-ds7.html",
    );
  });

  it("allumé pour cet apporteur : ce n'est plus le même HTML (le test ne dort pas)", async () => {
    const avant = await toutLeRendu();
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    h.dossier = { id: ID, statut: "signe", prenom: "Marie", regimeTva: "assujetti" };
    h.vue = JEUX["D-APP-03"];
    expect(await rendre()).not.toBe(avant);
    expect(await rendre()).toContain("Pourquoi ce montant ?");
  });
});
