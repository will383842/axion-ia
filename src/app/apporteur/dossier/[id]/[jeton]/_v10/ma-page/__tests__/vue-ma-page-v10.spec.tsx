// « Ma page web » au style B : pour chaque état, rien de ce que fait l'écran actuel ne manque à la nouvelle vue.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));

import { MaPageV2 } from "../../../ma-page/MaPageV2";
import { VueMaPageV10 } from "../VueMaPageV10";

type Props = Parameters<typeof MaPageV2>[0];

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const dossier = { id: ID, prenom: "Camille" } as Props["dossier"];
const QR = {
  adresse: "https://exemple.test/c/camille",
  svg: "data:image/svg+xml,a",
  png: "data:image/png,b",
};

function vue(etat: string, plus: Record<string, unknown> = {}): Props["vue"] {
  return {
    eligible: true,
    slug: null,
    aUnePhoto: false,
    motifPhoto: null,
    prenom: null,
    brouillon: null,
    etat,
    ...plus,
  } as unknown as Props["vue"];
}

const CAS: ReadonlyArray<readonly [string, Partial<Props>]> = [
  ["aucune", { vue: vue("aucune") }],
  ["refus à confirmer", { vue: vue("aucune"), recherche: { refus: "1" } }],
  ["erreurs", { vue: vue("brouillon"), recherche: { e: "photo" } }],
  ["refusée", { vue: vue("refusee", { refusDepuis: new Date("2026-12-14") }) }],
  ["retirée", { vue: vue("retiree") }],
  ["accord à renouveler", { vue: vue("accord_a_renouveler") }],
  ["non retenue", { vue: vue("non_retenue", { nonRetenue: { note: "Un mot." } }) }],
  ["préparation", { vue: vue("preparation") }],
  ["aperçu prêt", { vue: vue("apercu_pret"), redemande: { actif: true, limiteAtteinte: false } }],
  ["en relecture", { vue: vue("en_relecture") }],
  ["en ligne", { vue: vue("en_ligne", { slug: "camille" }), enLigne: QR }],
];

const props = (p: Partial<Props>): Props => ({
  dossier,
  jeton: "jeton",
  vue: vue("aucune"),
  recherche: {},
  lienExemple: "/fr/equipe/exemple",
  ...p,
});

/** Liens, champs de formulaire et textes des boutons d'un rendu. */
function gestes(html: string): string[] {
  return [
    ...[...html.matchAll(/ href="([^"]+)"/g)].map((m) => `lien ${m[1]}`),
    ...[...html.matchAll(/ name="([^"]+)"/g)].map((m) => `champ ${m[1]}`),
    ...[...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(
      (m) => `bouton ${m[1]!.replace(/<[^>]+>/g, "")}`,
    ),
  ];
}

describe("VueMaPageV10 : parité avec l'écran actuel", () => {
  it.each(CAS)("%s", (_nom, p) => {
    for (const avenantPage of [false, true]) {
      const tout = props({ ...p, avenantPage });
      const ancien = gestes(renderToStaticMarkup(<MaPageV2 {...tout} />));
      const neuf = gestes(renderToStaticMarkup(<VueMaPageV10 {...tout} />));
      expect(ancien.length).toBeGreaterThan(0);
      // Le bandeau de l'écran actuel recharge la même page : ici, le bouton descend au formulaire.
      const bandeau = `lien /apporteur/dossier/${ID}/jeton/ma-page`;
      for (const g of ancien)
        expect(neuf, g).toContain(
          g === bandeau && !neuf.includes(bandeau) ? "lien #remplir-ma-page" : g,
        );
    }
  });

  it("aperçu et relecture : la rubrique « Ma page web » est celle qui est marquée", () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    for (const etat of ["preparation", "apercu_pret", "apercu_repli", "en_relecture"]) {
      const html = renderToStaticMarkup(<VueMaPageV10 {...props({ vue: vue(etat) })} />);
      const marques = [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
      expect(marques.length, etat).toBeGreaterThan(0);
      for (const m of marques) expect(m, etat).toContain("/ma-page");
    }
    vi.unstubAllEnvs();
  });

  it("« Demandes de clients » seulement si l'accès est allumé", () => {
    const p = props({ vue: vue("en_ligne", { slug: "camille" }), enLigne: QR });
    const chemin = `/ma-page/demandes-contact"`;
    expect(renderToStaticMarkup(<VueMaPageV10 {...p} />)).not.toContain(chemin);
    expect(renderToStaticMarkup(<VueMaPageV10 {...p} demandesContact />)).toContain(chemin);
  });
});
