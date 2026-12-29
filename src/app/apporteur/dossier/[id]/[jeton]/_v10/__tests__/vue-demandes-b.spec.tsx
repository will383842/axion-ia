// « Demandes reçues » au style B : le cadre de couleur suit la vue de la carte. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: h.action("sortie") }));
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../../demandes/garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));
vi.mock("../../demandes/appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));

import type { ContexteEspace } from "../../_vues/contexte";
import type { DemandeEspace } from "../../demandes/types";
import { VueDemandes } from "../../demandes/VueDemandes";
import { VueDemandesV10 } from "../VueDemandesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-de-test`;
const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: "jeton-de-test", base: BASE };
const NOW = new Date("2026-12-16T13:00:00Z");

const simple = (plus: Partial<DemandeEspace> = {}, repriseAt: Date | null = null) =>
  ({
    id: "d1",
    creeAt: new Date("2026-12-16T09:05:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-16T09:05:00Z"),
      transmiseAt: new Date("2026-12-16T09:05:00Z"),
      fenetreRappelFinAt: new Date("2026-12-16T09:30:00Z"),
      rappelPersonneAt: null,
      repriseAt,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
    },
    emailNonRemis: false,
    entreprise: "Atelier Démo",
    contactNom: "Alex Inventé",
    telephone: "01 00 00 00 00",
    email: "contact@exemple.test",
    ville: null,
    message: null,
    rappelSouhaite: false,
    ...plus,
  }) as DemandeEspace;

const appel = () =>
  simple({
    appel: {
      etat: "offre",
      test: false,
      rappelSouhaite: false,
      fin: new Date(NOW.getTime() + 3_600_000),
      finInitiale: null,
      prolongations: 0,
      faits: { secteur: null, effectif: null, departement: null, besoin: null },
      coordonnees: null,
      messageClientAt: null,
      rendezVousAt: null,
      contact: null,
    },
  });
const offre = () =>
  simple({
    garde: {
      id: "d1",
      majAt: NOW,
      regime: "garde_v3",
      gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
      promesseClientAt: new Date("2026-12-16T18:00:00Z"),
      rappelPersonneAt: null,
      rappelPersonneIssue: null,
      repriseAt: null,
      repriseMotif: null,
      siren: "123456789",
    },
  });

const net = (x: string) => x.replaceAll("&#x27;", "'").replace(/\u00a0|\u202f/g, " ");
const v10 = (
  demandes: DemandeEspace[] | null,
  avecCaseRappel = false,
  declarables?: ReadonlySet<string>,
) =>
  net(
    renderToStaticMarkup(
      <VueDemandesV10
        dossier={{ id: ID, prenom: "Camille" } as never}
        demandes={demandes}
        maintenant={NOW}
        contexte={CONTEXTE}
        avecCaseRappel={avecCaseRappel}
        {...(declarables ? { declarables } : {})}
      />,
    ),
  );
const actuel = (demandes: DemandeEspace[]) =>
  net(
    renderToStaticMarkup(
      <VueDemandes
        demandes={demandes}
        maintenant={NOW}
        id={ID}
        jeton="jeton-de-test"
        base={BASE}
      />,
    ),
  );
const cadres = (html: string) =>
  [...html.matchAll(/<div data-fond="([a-z]+)" data-cadre-demande=""/g)].map((m) => m[1]);

describe("style B : un cadre par demande", () => {
  it("offre ouverte : safran et la feuille « jusqu'à » (décor), la carte écrit toujours l'heure", () => {
    const html = v10([offre()]);
    expect(cadres(html)).toEqual(["safran"]);
    expect(html).toMatch(/aria-hidden="true" class="block"><span class="sb-date"/);
    expect(html).toContain("Offre ouverte jusqu'à 18 h 00");
  });

  it("offre d'appel : le délai de la vue, sans le recalculer", () => {
    const html = v10([appel()]);
    expect(cadres(html)).toEqual(["safran"]);
    expect(html).toContain("Jusqu'à aujourd'hui 15 h");
    expect(html).toContain('<span class="sb-date-jour">aujourd\'hui 15 h</span>');
  });

  it("demande reprise par Axion-IA.com : ni feuille de calendrier ni bouton plein", () => {
    const html = v10([simple({}, NOW)]);
    expect(cadres(html)).toEqual(["peche"]);
    expect(html).not.toContain("sb-date");
  });

  it("l'espace actuel ne porte aucun cadre du style B", () => {
    const html = actuel([offre(), appel()]);
    expect(html).not.toContain("data-cadre-demande");
    expect(html).not.toContain("sb-date");
  });

  it("cadre brique (demande prise) : la carte reprend l'encre, rien en blanc sur clair", () => {
    const d = appel();
    d.appel = { ...d.appel!, etat: "pris", fin: new Date(NOW.getTime() + 3_600_000) };
    const html = v10([d]);
    expect(cadres(html)).toEqual(["terracotta"]);
    expect(html).toMatch(/data-cadre-demande=""[\s\S]*?<\/span><\/span><div data-fond="blanc"/);
  });

  it("client appelé, entreprise à déclarer : la carte reste ouverte en haut avec son bouton", () => {
    const d = simple();
    d.ligne = { ...d.ligne, rappelPersonneAt: new Date("2026-12-16T09:20:00Z") };
    const html = v10([d], false, new Set(["d1"]));
    expect(html).toContain("Déclarer cette entreprise");
    expect(html).not.toContain("deja-traitees");
    expect(v10([d])).toContain("deja-traitees");
  });

  it("« Déjà traitées » : une demande reprise s'y range, repliée ; une offre ouverte reste en haut", () => {
    const html = v10([offre(), { ...simple({}, NOW), id: "d9" }]);
    const bas = html.slice(html.indexOf('id="deja-traitees"'));
    expect(bas).toContain("Déjà traitées");
    expect(bas).toContain("Axion-IA.com s'en occupe");
    expect(bas).not.toContain("Je prends cette demande");
    expect(bas).not.toMatch(/<details[^>]* open=""/);
    expect(v10([offre()])).not.toContain("deja-traitees");
  });
});
