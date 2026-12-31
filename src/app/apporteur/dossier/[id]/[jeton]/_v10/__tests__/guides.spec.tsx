// « Mes supports » (nouvel espace) : les guides sous « Pour moi », seulement allumés ; chaque guide a son lien ;
// éteints, la page est identique. Données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPagePost: {
      findMany: async () => [
        {
          reseau: "linkedin",
          publieLe: new Date("2026-12-12T10:00:00Z"),
          lienPublic: "https://www.linkedin.com/posts/x",
        },
      ],
    },
  },
}));

import { CLES_GUIDES } from "@/features/apporteurs-reseau/supports/guides/textes";

import { VuePourMesClientsV10 } from "../VuePourMesClientsV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ctx = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${ID}/jeton-valide`,
} as const;
const console_ = { mode: "console", id: ID, base: "/fr/admin-x/apporteurs/6f1c/espace" } as const;
type Props = Parameters<typeof VuePourMesClientsV10>[0];
const rendre = async (p: Partial<Props> = {}) =>
  renderToStaticMarkup(await VuePourMesClientsV10({ ctx, q: "", carte: null, ...p }));
const guides = (ouvert: NonNullable<Props["guides"]>["ouvert"] = null) => ({
  nom: "Lea Marchand",
  ouvert,
});

describe("guides « Pour moi »", () => {
  it("éteints : aucune trace", async () => {
    const html = await rendre();
    expect(html).not.toContain("data-guides");
    expect(html).not.toContain("?guide=");
  });

  it("allumés : un lien par guide, dans la section « Pour moi »", async () => {
    const html = await rendre({ guides: guides() });
    const pourMoi = /<section id="pour-moi"[\s\S]*?<\/section>/.exec(html)![0];
    for (const c of CLES_GUIDES)
      expect(pourMoi).toContain(`href="${ctx.base}/supports?guide=${c}"`);
  });

  it("une recherche ne montre pas le bloc", async () => {
    expect(await rendre({ q: "formation", guides: guides() })).not.toContain("data-guides");
  });

  it.each(CLES_GUIDES)("l'écran %s s'affiche avec un retour", async (cle) => {
    const html = await rendre({ guides: guides(cle) });
    expect(html).toContain(`data-vue-guide="${cle}"`);
    expect(html).toContain(`href="${ctx.base}/supports"`);
  });

  it("les textes types portent le nom ; le dossier exige l'accord ; les publications se partagent", async () => {
    expect(await rendre({ guides: guides("textes-medias") })).toContain("Lea Marchand");
    const dossier = await rendre({ guides: guides("dossier-media") });
    expect(dossier).toContain(`action="${ctx.base}/supports/dossier-media/pdf"`);
    const case_ = /<input type="checkbox"[^>]*\/>/.exec(dossier)![0];
    expect(case_).toContain('name="accord"');
    expect(case_).toContain("required");
    const pub = await rendre({ guides: guides("publications") });
    expect(pub).toContain("share-offsite");
    expect(pub).toContain("12 décembre 2026");
  });

  it("en console : aucun jeton, pas de création de dossier", async () => {
    const html = await rendre({ ctx: console_, guides: guides("dossier-media") });
    expect(html).not.toContain("<form");
    expect(html).not.toContain("dossier-media/pdf");
  });
});

// La couverture Facebook change de page quand « Mes outils de communication » est allumé : le texte suit.
describe("guide « page Facebook » : où est la couverture", () => {
  const AVANT = "Couverture : téléchargez-la dans « Mes outils de communication ».";
  const page = () => rendre({ guides: guides("facebook-page"), kitReseaux: true });

  it("outils éteints : le texte d'aujourd'hui, sans lien vers le kit", async () => {
    vi.stubEnv("APPORTEUR_KIT_RESEAUX_ENABLED", "true");
    const html = await page();
    expect(html).toContain(`<li>${AVANT}</li>`);
    expect(html).not.toContain("Mon kit réseaux</a> »");
    vi.unstubAllEnvs();
  });

  it("outils allumés : « Mon kit réseaux », avec son lien", async () => {
    vi.stubEnv("APPORTEUR_KIT_RESEAUX_ENABLED", "true");
    vi.stubEnv("APPORTEUR_OUTILS_COMMUNICATION_ENABLED", "true");
    const html = await page();
    expect(html).not.toContain(AVANT);
    expect(html).toContain(
      `téléchargez-la dans « <a href="${ctx.base}/supports/kit-reseaux" class="font-bold underline">Mon kit réseaux</a> ».`,
    );
    vi.unstubAllEnvs();
  });
});
