// « Trouver des entreprises » dans la navigation : menu de gauche et barre du bas. Fermé : le cadre
// est STRICTEMENT celui d'avant (instantané pris sur `main`). Données inventées.
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  contrat: true,
  dossier: { id: "a1", statut: "signe", restreint: false } as Record<string, unknown> | null,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async () => h.contrat,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("../../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { CadreV10 } from "../../CadreV10";
import { OngletsEntreprises } from "../../entreprises/OngletsEntreprises";

const BASE = "/apporteur/dossier/a1/jeton-a";
const LIEN = `${BASE}/entreprises/trouver`;

async function rendre(el: React.ReactElement): Promise<string> {
  const flux = await renderToReadableStream(el);
  await flux.allReady;
  return (await new Response(flux).text()).replace(/<!-- -->/g, "");
}

const cadre = (extra: Partial<React.ComponentProps<typeof CadreV10>> = {}) =>
  rendre(
    <CadreV10
      actif="accueil"
      base={BASE}
      id="a1"
      jeton="jeton-a"
      prenom="Camille"
      titre="Titre"
      {...extra}
    >
      <p>Contenu</p>
    </CadreV10>,
  );

const aside = (html: string) => /<aside[\s\S]*?<\/aside>/.exec(html)![0];
const barre = (html: string) =>
  /<nav aria-label="Navigation de l&#x27;espace" class="bg-paper[\s\S]*?<\/nav>/.exec(html)![0];
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const liens = (html: string) =>
  [...html.matchAll(/<a [^>]*>[\s\S]*?<\/a>/g)].map((m) => texte(m[0]));

beforeEach(() => {
  h.contrat = true;
  h.dossier = { id: "a1", statut: "signe", restreint: false };
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("fermé : menu et barre strictement ceux d'avant", () => {
  it("annuaire éteint : instantané", async () => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "");
    const html = await cadre();
    await expect(aside(html) + "\n" + barre(html) + "\n").toMatchFileSnapshot(
      "__instantanes__/navigation-sans-trouver.html",
    );
  });

  it.each([
    ["contrat d'avant", () => (h.contrat = false)],
    ["dossier restreint", () => (h.dossier = { id: "a1", statut: "signe", restreint: true })],
    ["pas encore signé", () => (h.dossier = { id: "a1", statut: "dossier_en_cours" })],
    ["lien refusé", () => (h.dossier = null)],
  ])("%s : identique à l'annuaire éteint", async (_cas, fermer) => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "");
    const eteint = await cadre();
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
    fermer();
    expect(await cadre()).toBe(eteint);
  });

  it("vue administrateur : jamais l'entrée", async () => {
    const html = await cadre({ contexte: { mode: "console", id: "a1", base: "/fr/console/x" } });
    expect(html).not.toContain("trouver");
  });
});

describe("ouvert à la personne", () => {
  it("menu de gauche : deuxième place, juste sous Accueil, avec la loupe", async () => {
    const menu = aside(await cadre()).split("<nav")[1]!;
    expect(liens(menu).slice(0, 2)).toEqual(["Accueil", "Trouver des entreprises"]);
    const entree = new RegExp(`<a href="${LIEN}"[^>]*>[\\s\\S]*?</a>`).exec(menu)![0];
    expect(entree).toContain("M11 19a8 8 0 1 0 0-16");
    expect(entree).toContain("min-h-[48px]");
  });

  it("barre du bas : cinq mots courts, « Gains » à la place de « Commissions »", async () => {
    const b = barre(await cadre());
    expect(liens(b).slice(0, 4)).toEqual(["Accueil", "Trouver", "Entreprises", "Gains"]);
    expect(texte(b)).toMatch(/^Accueil Trouver Entreprises Gains Plus/);
    expect(b).not.toContain("Commissions<");
    const gains = /<a [^>]*aria-label="Gains : mes commissions"[^>]*>/.exec(b)?.[0] ?? "";
    expect(gains).toContain(`href="${BASE}/mes-commissions"`);
    expect(b).toContain(`href="${LIEN}"`);
  });

  it("barre du bas : une rangée dès 360 px, à 18 px ; deux sous 360 px", async () => {
    const b = barre(await cadre());
    // Largeurs selon le mot (et non des colonnes égales) ; la grille ne vaut que sous 360 px.
    expect(b).toContain("[&amp;&gt;a]:flex-auto");
    expect(b).toContain("[&amp;&gt;a]:px-0");
    expect(b).toContain("max-[359px]:grid-cols-6");
    expect(b).not.toContain("max-[599px]");
    expect(b).toContain("max-[239px]:grid-cols-1");
    expect(b).toContain("min-h-[56px]");
    expect(b).toContain("text-[1.125rem]");
    // La feuille « Plus » garde ses marges : les règles visent les cases, jamais le <dialog>.
    expect(b).not.toContain("[&amp;&gt;*]");
  });

  it("sans « Trouver » : « Commissions », comme avant", async () => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "");
    const b = barre(await cadre());
    expect(liens(b)).toContain("Commissions");
    expect(b).not.toContain("Gains");
  });

  it("page « Trouver » : elle seule est marquée active", async () => {
    const html = await cadre({ actif: "entreprises", surTrouver: true });
    for (const bloc of [aside(html), barre(html)]) {
      const actifs = [...bloc.matchAll(/<a [^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
      expect(actifs).toHaveLength(1);
      expect(actifs[0]).toContain(`href="${LIEN}"`);
    }
  });

  it("une autre page : « Trouver » n'est pas marqué", async () => {
    const html = await cadre({ actif: "entreprises" });
    expect(html).not.toMatch(new RegExp(`href="${LIEN}" aria-current`));
    expect(aside(html)).toMatch(new RegExp(`href="${BASE}/entreprises" aria-current="page"`));
  });

  it("« voir comme lui » : même règle, l'entrée est là", async () => {
    expect(
      await cadre({ jeton: JETON_EMPRUNT, base: `/apporteur/dossier/a1/${JETON_EMPRUNT}` }),
    ).toContain("/entreprises/trouver");
  });
});

describe("onglets de « Mes entreprises »", () => {
  it("« Mes déclarations », « Mes échanges » ; « Trouver » est sorti (il est au menu)", async () => {
    const html = await rendre(
      <OngletsEntreprises
        contexte={{ mode: "apporteur", id: "a1", jeton: "jeton-a", base: BASE }}
        actif="declarations"
        avecDemandes
        avecTrouver
      />,
    );
    expect(liens(html)).toEqual(["Mes déclarations", "Mes échanges", "Demandes reçues"]);
  });
});
