// Une commission en cours de vérification : la MÊME phrase sur l'écran actuel et sur l'écran V10, et aucun
// changement sans examen (le rendu est identique à celui d'une vue sans champ de vérification).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import {
  assemblerEspaceCommissions,
  type EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { VueMesCommissions } from "../../_vues/VueMesCommissions";
import type { ContexteEspace } from "../../_vues/contexte";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { ID, JETON } from "./commissions-jeux";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const DOSSIER = { id: ID, prenom: "Marie" };

function vue(examen?: {
  enCours: string[];
  termines: string[];
  limite?: Date;
}): EspaceCommissionsVue {
  return assemblerEspaceCommissions({
    apporteurId: ID,
    regimeTva: "franchise_293b",
    maintenant: new Date("2026-12-10T09:00:00Z"),
    presentations: [
      {
        id: "p1",
        denomination: "MENUISERIE DURAND",
        recueAt: new Date("2026-10-03T08:00:00Z"),
        statut: "confirmee",
        contactEnvoyeAt: new Date("2026-10-04T08:00:00Z"),
        protegeeJusquAt: new Date("2027-04-01T00:00:00Z"),
      },
    ],
    reservations: [],
    commissions: [
      {
        id: "c1",
        presentationId: "p1",
        presentationApporteurId: ID,
        parrainage: false,
        activite: "formation",
        palier: null,
        montantCents: 50_000,
        statut: "due",
        releveMois: null,
        autofactureNumero: examen?.limite ? "AXI-APP-2026-0001" : null,
        autofactureEmiseAt: examen?.limite ? new Date("2026-12-01T09:00:00Z") : null,
        avoirNumero: null,
        autofactureAttenteMotif: null,
        litigeDepuis: null,
        verseeAt: null,
        majAt: new Date("2026-11-18T09:00:00Z"),
      },
    ],
    tronque: false,
    ...(examen
      ? {
          examen: {
            enCours: new Set(examen.enCours),
            termines: new Set(examen.termines),
            ...(examen.limite ? { ouvertures: new Map([["p1", examen.limite]]) } : {}),
          },
        }
      : {}),
  });
}
const ancien = (v: EspaceCommissionsVue) =>
  renderToStaticMarkup(
    <VueMesCommissions dossier={DOSSIER} contexte={APPORTEUR} vue={v} releves={[]} sousContrat />,
  );
const v10 = (v: EspaceCommissionsVue) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={DOSSIER}
      contexte={APPORTEUR}
      vue={v}
      releves={[]}
      sousContrat
    />,
  );
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("deux écrans, la même phrase", () => {
  for (const [nom, rendre] of [
    ["écran actuel", ancien],
    ["écran V10", v10],
  ] as const) {
    it(`${nom} : en cours, sans date`, () => {
      expect(texte(rendre(vue({ enCours: ["p1"], termines: [] })))).toContain(
        "En cours de vérification. Nous revenons vers vous.",
      );
    });
    it(`${nom} : en cours, avec une date à venir`, () => {
      const t = texte(
        rendre(vue({ enCours: ["p1"], termines: [], limite: new Date("2026-12-05T09:00:00Z") })),
      );
      expect(t).toMatch(/Votre virement attend la fin d'un examen, au plus tard le .*2026\./);
    });
    it(`${nom} : terminée`, () => {
      expect(texte(rendre(vue({ enCours: [], termines: ["p1"] })))).toContain(
        "Vérification terminée. Votre commission suit son cours.",
      );
    });
    it(`${nom} : sans examen, rendu identique à la vue d'avant et aucune phrase`, () => {
      const sans = rendre(vue());
      expect(rendre(vue({ enCours: [], termines: [] }))).toBe(sans);
      expect(texte(sans)).not.toContain("vérification");
    });
  }
});
