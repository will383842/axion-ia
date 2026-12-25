/**
 * Lot C (M18) — la page ouverte depuis F23 montre le montant, l'échéance et la
 * liberté de refuser quand `choix_cartes` est allumé ; sinon, la page d'avant.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cartes: true,
  nouvelle: false,
  refusLibre: false,
  mission: {
    id: "m1",
    statut: "en_attente",
    role: "principal",
    echeanceReponseAt: new Date("2026-11-01T10:00:00Z"),
    delaiDepasse: false,
    trainer: { id: "t1", prenom: "Marie", nom: "Durand" },
    session: {
      id: "s1",
      numero: "S-1",
      titreSession: "IA en entreprise",
      dateDebut: new Date("2026-11-10T08:00:00Z"),
      dateFin: new Date("2026-11-11T16:00:00Z"),
      modalite: "presentiel",
      lieu: "Lyon",
      effectif: "8",
    },
  },
}));

vi.mock("@/server/qualiopi/trainers/mission-formateur", () => ({
  lireMissionParJeton: async () => h.mission,
  LIBELLE_STATUT_MISSION: {},
  MOTIF_REFUS_MIN: 10,
  refusLibrePour: async () => h.refusLibre,
}));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => h.nouvelle }));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: async () => h.cartes,
}));
vi.mock("@/server/qualiopi/formateurs-independants/proposition-chiffree", () => ({
  lirePropositionChiffree: async () => ({
    intitule: "IA en entreprise",
    lignesJours: ["mardi 10 novembre · journée"],
    lieu: "Lyon",
    ligneHonoraires: "700 € HT",
    ligneDeplacement: "compris",
    forfaitParJourHtCents: null,
    totalHtCents: 70000,
  }),
}));
vi.mock("@/components/espace-formateur/MissionReponseForm", () => ({
  MissionReponseForm: () => null,
}));
vi.mock("@/components/espace-formateur/MissionMessageApresDelai", () => ({
  MissionMessageApresDelai: () => null,
}));
vi.mock("@/server/actions/qualiopi/mission-formateur", () => ({ ecrireApresDelaiAction: vi.fn() }));

import Page from "./page";

async function rendu(): Promise<string> {
  const el = await Page({ params: Promise.resolve({ locale: "fr", token: "jeton" }) });
  return renderToStaticMarkup(el);
}

describe("page de proposition (F23)", () => {
  beforeEach(() => {
    h.cartes = true;
    h.nouvelle = false;
  });
  it("clé éteinte : aucun habillage 2027 (ni conteneur, ni feuille, ni classe de plus)", async () => {
    const html = await rendu();
    expect(html).not.toContain("p27");
    // Les classes dédiées `efa-*` posées dans le JSX sont inertes sans la feuille : on vérifie conteneur et feuille.
    expect(html).not.toMatch(/class="efa( |")|efa-m|espace-formateur-a\.css/);
    expect(html.startsWith('<div class="mx-auto max-w-2xl px-4 py-10">')).toBe(true);
  });
  it("clé allumée : vue « billet » v2027, mêmes informations, un seul <h1>, aucune balise main", async () => {
    h.nouvelle = true;
    const html = await rendu();
    expect(html).toContain('class="p27"');
    expect(html).toContain('class="fv fm"');
    expect(html).toContain("formateur-mission.css");
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).not.toMatch(new RegExp("<" + "main[\\s>]"));
    // Mêmes informations que la page actuelle : montant rendu par le serveur, échéance, liberté de refuser.
    expect(html).toContain("700 € HT");
    expect(html).toContain("Réponse avant");
    expect(html).toContain("libre d&#x27;accepter ou de refuser");
    expect(html).toContain("Proposition de");
  });
  it("clé allumée : les dates écrites suivent l'heure de Paris, comme le feuillet", async () => {
    h.nouvelle = true;
    h.cartes = false; // sans proposition chiffrée, le billet écrit « Du … au … »
    const avant = h.mission.session.dateDebut;
    // 0 h 30 à Paris le 10 novembre : encore le 9 en UTC.
    h.mission.session.dateDebut = new Date("2026-11-09T23:30:00Z");
    try {
      const html = await rendu();
      expect(html).toContain("mardi 10 novembre 2026");
      expect(html).not.toContain("lundi 9 novembre 2026");
    } finally {
      h.mission.session.dateDebut = avant;
    }
  });
  it("clé allumée : le billet dit les journées, le tableau ne répète ni la formation ni le lieu", async () => {
    h.nouvelle = true;
    const html = await rendu();
    expect(html.match(/IA en entreprise/g)).toHaveLength(1);
    expect(html.match(/>Lyon</g)).toHaveLength(1);
    expect(html.match(/mardi 10 novembre · journée/g)).toHaveLength(1);
    // 10 h UTC le 1er novembre : 11 h à Paris, au format français.
    expect(html).toContain("à 11\u00a0h\u00a000");
  });
  it.each([true, false])(
    "délai dépassé (clé %s) : ni liberté d'accepter, ni « a été libérée… peut-être pas »",
    async (nouvelle) => {
      h.nouvelle = nouvelle;
      h.mission.delaiDepasse = true;
      try {
        const html = await rendu();
        expect(html).toContain("Le délai de réponse est dépassé.");
        expect(html).toContain("La session peut être confiée à quelqu&#x27;un d&#x27;autre.");
        expect(html).not.toContain("libre d&#x27;accepter");
        expect(html).not.toContain("peut-être pas encore");
      } finally {
        h.mission.delaiDepasse = false;
      }
    },
  );
  it("clé allumée : refus libre enregistré, aucun paragraphe vide", async () => {
    h.nouvelle = true;
    h.refusLibre = true;
    h.mission.statut = "refusee";
    try {
      const html = await rendu();
      expect(html).toContain("Réponse enregistrée");
      expect(html).not.toContain("<p></p>");
    } finally {
      h.refusLibre = false;
      h.mission.statut = "en_attente";
    }
  });
  it("montre honoraires, échéance et liberté de refuser", async () => {
    const html = await rendu();
    expect(html).toContain("700 € HT");
    expect(html).toContain("Réponse avant");
    expect(html).toContain("libre d&#x27;accepter ou de refuser");
  });
  it("interrupteur coupé : la page d'avant, sans montant", async () => {
    h.cartes = false;
    const html = await rendu();
    expect(html).not.toContain("700 € HT");
    expect(html).not.toContain("Réponse avant");
  });
});
