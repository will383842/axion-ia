// Les écrans qui disent « Versé » après une reprise : net, détail, mois négatif en toutes lettres.
// Montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ stats: null as unknown }));

vi.mock("server-only", () => ({}));
// Lectures de l'accueil actuel : seules les statistiques comptent ici.
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: async () => h.stats,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  vigilanceDemandeeA: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => ({ etat: { etat: "ferme" }, fin4: null, demandeId: null }),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: async () => null,
  lireAnnonceChallenge: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async () => ({
    entreprises: [],
    horsEntreprise: [],
    pieces: [],
    tronque: false,
    virements: [],
  }),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { assemblerStats, type CommissionStat } from "@/features/apporteurs-reseau/stats-espace";

import { BarresMois } from "../../BarresMois";
import { VueActiviteV10 } from "../../_v10/VueActiviteV10";
import type { ContexteEspace } from "../contexte";
import { VueAccueil } from "../VueAccueil";
import { VueStats } from "../VueStats";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-15T12:00:00Z");

const ligne = (o: Partial<CommissionStat>): CommissionStat => ({
  presentationId: null,
  presentationApporteurId: null,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  verseeAt: new Date("2026-10-05T10:00:00Z"),
  releveMois: "2026-10",
  ...o,
});

const vue = assemblerStats(
  MOI,
  NOW,
  6,
  [],
  [],
  [
    ligne({}),
    ligne({
      activite: "reprise",
      statut: "reprise",
      montantCents: -3_000,
      verseeAt: new Date("2026-11-05T10:00:00Z"),
      releveMois: "2026-11",
    }),
  ],
  false,
);

describe("barres par mois après une reprise", () => {
  const html = renderToStaticMarkup(
    <BarresMois mois={vue.mois} valeur="verseCents" max={vue.maxVerseCents} couleur="c" />,
  );

  it("le mois négatif est écrit sous les barres, avec une barre de hauteur positive", () => {
    const sousLesBarres = html.slice(html.indexOf("</ol>"), html.indexOf("<table"));
    expect(sousLesBarres).toContain("moins 30,00 €");
    expect(html.slice(0, html.indexOf("</ol>"))).not.toMatch(/aria-hidden="true">moins/);
    expect(html).toContain("height:30%");
    expect(html).not.toContain("height:-");
  });
});

const DOSSIER = { id: MOI, prenom: "Camille" };
const CONTEXTE: ContexteEspace = {
  mode: "apporteur",
  id: MOI,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${MOI}/jeton-valide`,
};
const lisible = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("les deux pages d'activité après une reprise", () => {
  it.each([
    [
      "actuelle",
      <VueStats key="a" dossier={DOSSIER} contexte={CONTEXTE} vue={vue} periode={6} />,
      "100,00 € avant déductions, 30,00 € déduits",
    ],
    [
      "nouvelle",
      <VueActiviteV10
        key="n"
        dossier={DOSSIER}
        contexte={CONTEXTE}
        vue={vue}
        vueAvant={null}
        periode="6"
        avant={false}
        arriveeLe={null}
      />,
      "100 € HT avant déductions, 30 € HT déduits",
    ],
  ])("page %s : net, détail et mois négatif en toutes lettres", (_nom, element, detail) => {
    const html = lisible(renderToStaticMarkup(element));
    expect(html).toContain(detail);
    expect(html).toContain("70");
    expect(html).toContain("moins 30");
    expect(html).not.toMatch(/\breprises?\b/i);
  });
});

describe("accueil et statistiques quand le TOTAL est négatif", () => {
  const negative = assemblerStats(
    MOI,
    NOW,
    12,
    [],
    [],
    [
      ligne({ verseeAt: new Date("2025-01-05T10:00:00Z"), releveMois: "2025-01" }),
      ligne({
        activite: "reprise",
        statut: "reprise",
        montantCents: -3_000,
        verseeAt: new Date("2026-11-05T10:00:00Z"),
        releveMois: "2026-11",
      }),
    ],
    false,
  );
  const DETAIL = "0,00 € avant déductions, 30,00 € déduits";

  beforeEach(() => {
    h.stats = negative;
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
  });

  function verifier(html: string, libelle: string): void {
    expect(lisible(html)).toContain(`${libelle} moins 30,00 €`);
    expect(lisible(html)).toContain(DETAIL);
    expect(html).not.toContain("height:-");
    expect(html).toContain("height:100%");
    const sousLesBarres = html.slice(html.indexOf("</ol>"), html.indexOf("<table"));
    expect(sousLesBarres).toContain("moins 30,00 €");
  }

  it("page des statistiques", () => {
    const html = renderToStaticMarkup(
      <VueStats dossier={DOSSIER} contexte={CONTEXTE} vue={negative} periode={12} />,
    );
    verifier(html, "Versé sur la période");
  });

  it("accueil actuel (menu simplifié éteint)", async () => {
    const dossier = {
      ...DOSSIER,
      statut: "signe",
      siren: "123456789",
      ibanSaisi: true,
      ibanMasque: "",
      declarations: {},
      dernierMessage: null,
      aContratSigne: true,
      versionLien: 1,
      regleAttribution: null,
      contratDepuis2_8: true,
      pieces: [],
    } as unknown as Parameters<typeof VueAccueil>[0]["dossier"];
    const html = renderToStaticMarkup((await VueAccueil({ dossier, contexte: CONTEXTE })) ?? <></>);
    verifier(html, "Versé sur 12 mois");
  });
});

describe("« Mon activité » après une reprise", () => {
  const html = renderToStaticMarkup(
    <VueActiviteV10
      dossier={DOSSIER}
      contexte={CONTEXTE}
      vue={vue}
      vueAvant={null}
      periode="6"
      avant={false}
      arriveeLe={null}
    />,
  );

  it("le mois négatif est écrit hors du tableau et de l'info-bulle", () => {
    expect(html).toMatch(/<p class="text-fg mt-2 text-\[18px\]">[^<]+: moins 30 € HT<\/p>/);
  });

  it("l'anneau garde le brut au centre, et le dit sous son titre", () => {
    const anneau = html.slice(html.indexOf('id="act-type"'), html.indexOf('id="act-construit"'));
    expect(anneau).toContain("Montants avant déductions.");
    expect(anneau).toContain(">100 €<");
    expect(anneau).not.toContain(">70 €<");
  });
});
