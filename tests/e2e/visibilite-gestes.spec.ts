// Console « Visibilité » : les GESTES, joués au navigateur jusqu'à leur effet en base.
//
// Les autres fichiers `visibilite*` ouvrent les écrans ; celui-ci clique sur ce qui écrit, publie, paie ou
// envoie. Pour chaque bouton : le premier clic ne fait rien quand une confirmation est due, le geste a
// l'effet annoncé EN BASE (pas seulement le message), un double clic ne le fait qu'une fois, une panne
// ne se lit pas comme une réussite. Banc à part (`fixtures/visibilite-banc.ts`) : copie de la base,
// Redis à lui, site public et moteurs simulés, aucun worker.
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { Queue, Worker, type Job } from "bullmq";

import { compteAdmin } from "./apporteurs-ui/outillage/campagne";
import { armerBacASable } from "./apporteurs-ui/outillage/bac-a-sable";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";
import { motifDeSautHorsCi } from "./fixtures/saut-ou-echec";
import {
  bancPossible,
  ID_THEME,
  ouvrirBanc,
  PAGE_REPRISE,
  panneEcriture,
  poserArticleVille,
  poserCorrection,
  poserExplorees,
  poserJamaisAffichee,
  poserPistes,
  poserProposition,
  poserTextesPublies,
  poserTheme,
  regler,
  SIGNALEMENT,
  THEME,
  TITRE_AVANT,
  titreEnBase,
  type Banc,
} from "./fixtures/visibilite-banc";

// Un seul worker, dans l'ordre ; un échec n'empêche pas les suivants (le banc est alors reposé).
test.describe.configure({ mode: "default", timeout: 300_000 });

const PORT = 3103;
const BASE_URL = `http://localhost:${PORT}`;
const BASE = `/fr/${ADMIN_PREFIX}/content-gen/pilotage`;

/** L'écran lui-même : la zone `main` de la console contient aussi le menu et l'en-tête. */
const principal = (page: Page): Locator => page.locator("main .admin-page-shell");

async function ouvrir(page: Page, onglet: string, suite = ""): Promise<void> {
  await page.goto(`${BASE}?onglet=${onglet}${suite}`, { waitUntil: "load" });
  await expect(page.locator("main .admin-filter-tabs")).toBeVisible();
}

/** Le bouton à deux temps : ouvre la question, rend le bouton qui confirme. */
async function demander(zone: Locator, libelle: string, confirmer: string): Promise<Locator> {
  await zone.locator("summary:visible").filter({ hasText: libelle }).first().click();
  return zone.locator("button:visible", { hasText: confirmer }).first();
}

const dit = (page: Page, texte: string | RegExp) =>
  expect(principal(page).getByText(texte).first()).toBeVisible({ timeout: 15_000 });

test.describe("Visibilité, les gestes @visibilite", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium suffit.");
  test.use({ baseURL: BASE_URL });

  let banc: Banc;
  let contexte: BrowserContext | undefined;
  let page: Page;
  let motifDeSaut: string | null = null;
  let editeur: ReturnType<typeof compteAdmin> | null = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(360_000);
    if (!bancPossible()) {
      motifDeSaut = motifDeSautHorsCi(
        "Base d'e2e et Redis locaux, et un build de production, requis.",
      );
      return;
    }
    // Avant la copie de la base : le compte y est donc déjà.
    if (armerBacASable()) editeur = compteAdmin("editor");
    banc = await ouvrirBanc(ADMIN_PREFIX, PORT);
    await poserTheme(banc.prisma);
    contexte = await browser.newContext({ baseURL: BASE_URL });
    page = await contexte.newPage();
    try {
      await loginAsAdmin(page);
    } catch (e) {
      if (baseSemeeAttendue()) throw e;
      motifDeSaut = "Base non semée : connexion admin impossible.";
    }
  });

  test.beforeEach(async () => {
    test.skip(motifDeSaut !== null, motifDeSaut ?? "");
    await regler(banc.prisma, "pilotage_seo", { mode: "proposition" });
  });

  test.afterAll(async () => {
    await contexte?.close();
    await banc?.arreter();
  });

  const modif = (id: string) => banc.prisma.seoModification.findUniqueOrThrow({ where: { id } });
  const fiche = (texte: string): Locator =>
    principal(page).locator("tr:visible, li:visible").filter({ hasText: texte }).first();

  // ── Base vide (en premier : le banc vient d'être copié) ──────────────────────────────────────

  test("base vide : aucun geste n'est proposé sans objet, l'écran le dit", async () => {
    await ouvrir(page, "equipe");
    await dit(page, "Aucune proposition pour l'instant");
    await dit(page, "Aucune correction proposée");
    await dit(page, "Aucune modification en mesure");
    await expect(principal(page).locator("summary")).toHaveCount(0);
    await principal(page)
      .getByRole("link", { name: "Calculer le relevé des articles explorés" })
      .click();
    await dit(page, /Aucun article concerné/);
    await expect(principal(page).getByText("Démarrer l'essai")).toHaveCount(0);
  });

  // ── Propositions de titre ────────────────────────────────────────────────────────────────────

  test("« Valider » une proposition : rien au premier clic, puis publiée une seule fois", async () => {
    const p = await poserProposition(banc.prisma, 1);
    await ouvrir(page, "equipe");
    const oui = await demander(fiche(p.page), "Valider", "Oui, publier sur le site");
    await expect(oui).toBeVisible();
    expect((await modif(p.id)).etat).toBe("proposee");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(TITRE_AVANT);

    await oui.dblclick();
    await dit(page, "Proposition validée : le texte est publié.");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(p.propose);
    const m = await modif(p.id);
    expect(m.etat).toBe("appliquee");
    expect(m.decidePar).toBeTruthy();
    // Elle quitte la liste à valider et passe dans les changements publiés.
    await expect(principal(page).locator("summary:visible", { hasText: "Valider" })).toHaveCount(0);
    await expect(fiche(p.page)).toContainText("En mesure");
  });

  test("« Annuler » un changement publié : l'ancien titre revient, au clavier", async () => {
    const p = await poserProposition(banc.prisma, 2, "appliquee");
    await ouvrir(page, "equipe");
    const annuler = fiche(p.page).locator("summary", { hasText: "Annuler" });
    await annuler.focus();
    await page.keyboard.press("Enter");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(p.propose);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await dit(page, "Modification annulée : l'ancien texte est remis.");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(TITRE_AVANT);
    expect((await modif(p.id)).etat).toBe("annulee");
  });

  test("« Refuser » : la proposition est classée, le titre ne bouge pas", async () => {
    const p = await poserProposition(banc.prisma, 3);
    await ouvrir(page, "equipe");
    await fiche(p.page).getByRole("button", { name: "Refuser" }).dblclick();
    await dit(page, "Proposition refusée : rien n'a changé sur le site.");
    expect((await modif(p.id)).etat).toBe("refusee");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(TITRE_AVANT);
  });

  test("« Valider » arrêté : arrêt d'urgence, puis retour en observation après l'ouverture", async () => {
    const p = await poserProposition(banc.prisma, 4);
    await regler(banc.prisma, "kill_switch", { active: true });
    try {
      await ouvrir(page, "equipe");
      await (await demander(fiche(p.page), "Valider", "Oui, publier")).click();
      await dit(page, "L'arrêt d'urgence est actif : rien n'a été écrit.");
    } finally {
      await regler(banc.prisma, "kill_switch", { active: false });
    }
    const oui = await demander(fiche(p.page), "Valider", "Oui, publier");
    await regler(banc.prisma, "pilotage_seo", { mode: "observation" });
    await oui.click();
    await dit(page, "Le mode « proposition » n'est pas actif : rien n'a été écrit.");
    await expect(fiche(p.page).getByRole("button", { name: "Valider" })).toBeDisabled();
    expect((await modif(p.id)).etat).toBe("proposee");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(TITRE_AVANT);
  });

  test("base en panne : Valider, Refuser et Annuler le disent, rien n'est écrit", async () => {
    const p = await poserProposition(banc.prisma, 5);
    const a = await poserProposition(banc.prisma, 6, "appliquee");
    await panneEcriture(banc.prisma, "seo_modifications", true);
    try {
      await ouvrir(page, "equipe");
      await (await demander(fiche(p.page), "Valider", "Oui, publier")).click();
      await dit(page, /stockage a répondu en erreur/);
      // Écran rouvert à chaque fois : le message précédent ne doit pas passer pour le suivant.
      await ouvrir(page, "equipe");
      await fiche(p.page).getByRole("button", { name: "Refuser" }).click();
      await dit(page, /stockage a répondu en erreur/);
      await ouvrir(page, "equipe");
      await (await demander(fiche(a.page), "Annuler", "Oui, remettre")).click();
      await dit(page, /stockage a répondu en erreur/);
    } finally {
      await panneEcriture(banc.prisma, "seo_modifications", false);
    }
    expect((await modif(p.id)).etat).toBe("proposee");
    expect(await titreEnBase(banc.prisma, p.articleId)).toBe(TITRE_AVANT);
    expect(await titreEnBase(banc.prisma, a.articleId)).toBe(a.propose);
  });

  // ── Mises à jour d'articles (PAYANT : réécriture par l'IA) ───────────────────────────────────

  const semaine = (): string => {
    const d = new Date();
    const lundi = Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate() - ((d.getUTCDay() + 6) % 7),
    );
    const jeudi = new Date(lundi + 3 * 86_400_000);
    const n =
      Math.floor((jeudi.getTime() - Date.UTC(jeudi.getUTCFullYear(), 0, 1)) / 604_800_000) + 1;
    return `${jeudi.getUTCFullYear()}-W${String(n).padStart(2, "0")}`;
  };
  const cleMaj = (): string => `seo:maj-propositions:${semaine()}`;
  const poserMaj = (slug: string) =>
    banc.redis.hset(
      cleMaj(),
      slug,
      JSON.stringify({
        slug,
        source: "declin",
        semaine: semaine(),
        etat: "a_valider",
        gainClics: 12,
        motif: "essai",
      }),
    );
  const etatMaj = async (slug: string): Promise<string> =>
    (JSON.parse((await banc.redis.hget(cleMaj(), slug)) ?? "{}") as { etat: string }).etat;
  const tachesPayantes = async (slug: string): Promise<number> =>
    (await banc.file.getJobs(["waiting", "delayed", "active", "prioritized", "paused"])).filter(
      (t) => JSON.stringify(t.data).includes(slug),
    ).length;

  test("« Valider la mise à jour » (payant) : jamais sans confirmation, une seule tâche", async () => {
    await poserMaj("e2e-maj-a");
    await ouvrir(page, "equipe");
    const zone = fiche("e2e-maj-a");
    await zone
      .locator("button:visible, summary:visible")
      .filter({ hasText: "Valider la mise à jour" })
      .first()
      .click();
    await page.waitForTimeout(1_000);
    expect(await tachesPayantes("e2e-maj-a"), "aucune tâche payante au premier clic").toBe(0);
    await zone.getByRole("button", { name: "Oui, réécriture payante" }).dblclick();
    await dit(page, "Mise à jour programmée");
    expect(await etatMaj("e2e-maj-a")).toBe("validee");
    expect(await tachesPayantes("e2e-maj-a")).toBe(1);
  });

  test("réécriture payante au clavier : Entrée gardée enfoncée n'achète rien", async () => {
    await poserMaj("e2e-maj-clavier");
    await ouvrir(page, "equipe");
    const zone = fiche("e2e-maj-clavier");
    await zone.locator("summary:visible", { hasText: "Valider la mise à jour" }).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    const oui = zone.getByRole("button", { name: "Oui, réécriture payante" });
    if (!(await oui.isVisible())) await page.keyboard.press("Enter");
    expect(await tachesPayantes("e2e-maj-clavier")).toBe(0);
    await page.keyboard.press("Tab");
    await expect(oui).toBeFocused();
    await page.keyboard.press("Space");
    await dit(page, "Mise à jour programmée");
    expect(await tachesPayantes("e2e-maj-clavier")).toBe(1);
  });

  test("« Refuser » une mise à jour : classée, aucune tâche payante", async () => {
    await poserMaj("e2e-maj-b");
    await ouvrir(page, "equipe");
    await fiche("e2e-maj-b").getByRole("button", { name: "Refuser" }).click();
    await dit(page, "Mise à jour refusée : rien ne sera réécrit.");
    expect(await etatMaj("e2e-maj-b")).toBe("rejetee");
    expect(await tachesPayantes("e2e-maj-b")).toBe(0);
  });

  test("file en panne : la mise à jour n'est pas perdue, l'écran le dit", async () => {
    await poserMaj("e2e-maj-c");
    await ouvrir(page, "equipe");
    // La liste d'attente de la file prend un type illisible : l'ajout échoue, la lecture tient.
    await banc.redis.rename("bull:maj-articles:wait", "e2e:attente").catch(() => undefined);
    await banc.redis.set("bull:maj-articles:wait", "panne");
    try {
      await fiche("e2e-maj-c")
        .locator("button:visible, summary:visible")
        .filter({ hasText: "Valider la mise à jour" })
        .first()
        .click();
      const oui = fiche("e2e-maj-c").getByRole("button", { name: "Oui, réécriture payante" });
      if (await oui.isVisible()) await oui.click();
      await dit(page, /file de mise à jour est indisponible/);
    } finally {
      await banc.redis.del("bull:maj-articles:wait");
      await banc.redis.rename("e2e:attente", "bull:maj-articles:wait").catch(() => undefined);
    }
    expect(await etatMaj("e2e-maj-c")).toBe("a_valider");
    await expect(fiche("e2e-maj-c")).toBeVisible();
  });

  // ── Corrections d'indexation et redirections ─────────────────────────────────────────────────

  const correction = (id: string) =>
    banc.prisma.seoOpportunite.findUniqueOrThrow({ where: { id } });
  const bloc = (chemin: string): Locator =>
    principal(page).locator("li:visible").filter({ hasText: chemin }).first();

  test("corrections : Valider et Écarter changent l'état, et rien d'autre", async () => {
    const a = await poserCorrection(banc.prisma, "a", {
      action: "corriger_liens",
      chemin: "/fr/blog/e2e-liens",
    });
    const b = await poserCorrection(banc.prisma, "b", {
      action: "laisser_404",
      chemin: "/fr/blog/e2e-laisser",
    });
    await ouvrir(page, "equipe");
    const confirmer = await demander(bloc("/fr/blog/e2e-liens"), "Valider", "Confirmer");
    expect((await correction(a)).etat).toBe("ouverte");
    await confirmer.dblclick();
    await dit(page, "Correction validée : un chantier est ouvert pour l'équipe");
    expect((await correction(a)).etat).toBe("traitee");
    await (await demander(bloc("/fr/blog/e2e-laisser"), "Écarter", "Écarter")).dblclick();
    await dit(page, "Correction écartée : rien n'a changé sur le site.");
    expect((await correction(b)).etat).toBe("ecartee");
    expect(await banc.prisma.seoRedirection.count()).toBe(0);
  });

  test("redirection : créée puis annulée, une seule fois chacune, et servie entre les deux", async () => {
    const but = await poserProposition(banc.prisma, 7);
    const source = "/fr/blog/e2e-disparu";
    const id = await poserCorrection(banc.prisma, "r", {
      action: "redirection_301",
      chemin: source,
      cibleProposee: but.page,
    });
    await ouvrir(page, "equipe");
    await (await demander(bloc(source), "Valider", "Confirmer")).dblclick();
    await dit(page, "Redirection créée");
    expect((await correction(id)).etat).toBe("traitee");
    const lignes = await banc.prisma.seoRedirection.findMany({ where: { source } });
    expect(lignes.map((l) => [l.cible, l.etat])).toEqual([[but.page, "active"]]);
    const servies = await (await page.request.get("/api/interne/redirections")).text();
    expect(servies).toContain(`${source}\t${but.page}`);

    await (
      await demander(bloc(source), "Annuler la redirection", "Annuler la redirection")
    ).dblclick();
    await dit(page, "Redirection annulée : l'ancienne adresse répond comme avant");
    expect((await banc.prisma.seoRedirection.findFirstOrThrow({ where: { source } })).etat).toBe(
      "annulee",
    );
  });

  test("« Remettre au plan » : l'adresse quitte la liste des retraits", async () => {
    const chemin = "/fr/blog/e2e-retiree";
    await regler(banc.prisma, "seo:plan-retraits", {
      retraits: [
        {
          chemin,
          cible: `introuvable_404 ${chemin}`,
          le: new Date().toISOString(),
          motif: "introuvable_404",
        },
      ],
    });
    await banc.prisma.seoModification.create({
      data: {
        cibleType: "plan_du_site",
        cibleId: chemin,
        url: chemin,
        champ: "retrait_du_plan",
        etat: "appliquee",
        origine: "e2e",
        appliqueeLe: new Date(),
      },
    });
    await ouvrir(page, "equipe");
    await (await demander(bloc(chemin), "Remettre au plan", "Remettre")).dblclick();
    await dit(page, "Adresse remise au plan du site.");
    const l = await banc.prisma.contentGenConfig.findUniqueOrThrow({
      where: { key: "seo:plan-retraits" },
    });
    expect(JSON.stringify(l.value)).not.toContain(chemin);
  });

  test("corrections, base en panne : dit, et rien n'est changé", async () => {
    const id = await poserCorrection(banc.prisma, "p", {
      action: "corriger_liens",
      chemin: "/fr/blog/e2e-panne",
    });
    await panneEcriture(banc.prisma, "seo_opportunites", true);
    try {
      await ouvrir(page, "equipe");
      await (await demander(bloc("/fr/blog/e2e-panne"), "Valider", "Confirmer")).click();
      await dit(page, "Correction non enregistrée : le stockage est indisponible");
    } finally {
      await panneEcriture(banc.prisma, "seo_opportunites", false);
    }
    expect((await correction(id)).etat).toBe("ouverte");
  });

  // ── Essai « lus sans les garder » ────────────────────────────────────────────────────────────

  test("« Démarrer l'essai » puis tous ses gestes, jusqu'à l'arrêt", async () => {
    interface Essai {
      themeId: string;
      arreteLe?: string;
      articles: Array<{
        articleId: string;
        chemin: string;
        titre: string;
        action: string;
        groupe: string;
        geste?: { etat: string };
      }>;
    }
    const essais = async (): Promise<Essai[]> =>
      (
        (await banc.prisma.contentGenConfig.findUnique({ where: { key: "seo:o8-essai" } }))
          ?.value as { essais?: Essai[] } | null
      )?.essais ?? [];
    const { cible } = await poserExplorees(banc.prisma);

    await ouvrir(page, "equipe");
    await principal(page)
      .getByRole("link", { name: "Calculer le relevé des articles explorés" })
      .click();
    await expect(
      principal(page).getByRole("table", {
        name: "Articles lus par Google et non gardés, par thème",
      }),
    ).toContainText(THEME, { timeout: 30_000 });
    const demarrer = await demander(principal(page), "Démarrer l'essai sur ce thème", "Démarrer");
    expect(await essais()).toEqual([]);
    await demarrer.dblclick();
    await dit(page, "Essai démarré : la liste est figée");
    const [essai, ...autres] = await essais();
    expect(autres).toEqual([]);
    expect(essai?.themeId).toBe(ID_THEME);
    const groupe = (g: string, action: string) =>
      essai!.articles.filter((a) => a.groupe === g && a.action === action);
    expect([groupe("traite", "enrichir").length, groupe("temoin", "enrichir").length]).toEqual([
      2, 2,
    ]);
    expect([groupe("traite", "fusionner").length, groupe("temoin", "fusionner").length]).toEqual([
      1, 1,
    ]);
    const geste = async (articleId: string) =>
      (await essais())[0]?.articles.find((a) => a.articleId === articleId)?.geste?.etat;
    const carte = (titre: string) =>
      principal(page)
        .locator("li:visible")
        .filter({ hasText: `: ${titre}` })
        .first();
    const [un, deux] = groupe("traite", "enrichir");

    // Réécriture PAYANTE : rien au premier clic, une seule tâche au double clic.
    const slug = un!.chemin.split("/").pop()!;
    const payer = await demander(
      carte(un!.titre),
      "Faire réécrire par l'IA (payant)",
      "Oui, réécriture payante",
    );
    expect(await tachesPayantes(slug)).toBe(0);
    await payer.dblclick();
    await dit(page, "Réécriture demandée");
    expect(await tachesPayantes(slug)).toBe(1);

    // « C'est enrichi » : refusé tant que le texte est le même, noté quand il a changé.
    await (await demander(carte(un!.titre), "C'est enrichi", "Oui, c'est enrichi")).click();
    await dit(page, "Refusé : le texte de l'article est le même");
    expect(await geste(un!.articleId)).toBeUndefined();
    await banc.prisma.articleTranslation.updateMany({
      where: { articleId: un!.articleId },
      data: { body: "<p>Texte enrichi.</p>" },
    });
    await (await demander(carte(un!.titre), "C'est enrichi", "Oui, c'est enrichi")).dblclick();
    await dit(page, "Noté : article enrichi.");
    expect(await geste(un!.articleId)).toBe("enrichi");

    await (await demander(carte(deux!.titre), "Écarter", "Écarter")).click();
    await dit(page, "Article écarté de l'essai");
    expect(await geste(deux!.articleId)).toBe("ecarte");

    // Fusion : l'article est archivé, redirigé, puis rendu par « Annuler la redirection ».
    const f = groupe("traite", "fusionner")[0]!;
    const statut = async () =>
      (await banc.prisma.article.findUniqueOrThrow({ where: { id: f.articleId } })).status;
    const fusionner = await demander(carte(f.titre), "Fusionner", "Oui, fusionner");
    expect(await statut()).toBe("published");
    await fusionner.dblclick();
    await dit(page, "Articles fusionnés");
    expect(await statut()).toBe("archived");
    expect(
      (await banc.prisma.seoRedirection.findMany({ where: { source: f.chemin } })).map(
        (l) => l.cible,
      ),
    ).toEqual([cible]);
    await (
      await demander(
        principal(page).locator("li:visible").filter({ hasText: "article fusionné" }).first(),
        "Annuler la redirection",
        "Annuler la redirection",
      )
    ).click();
    await dit(page, "Redirection annulée : l'ancienne adresse répond comme avant");
    expect(await statut()).toBe("published");

    await (await demander(principal(page), "Arrêter l'essai", "Arrêter")).dblclick();
    await dit(page, "Essai arrêté");
    expect((await essais())[0]?.arreteLe).toBeTruthy();
    expect(await essais()).toHaveLength(1);
  });

  // ── IA et Bing ───────────────────────────────────────────────────────────────────────────────

  test("« Notifier les moteurs maintenant » : un double clic ne prévient qu'une fois", async () => {
    await ouvrir(page, "ia-bing");
    const avant = banc.envoisAuxMoteurs();
    await principal(page)
      .getByRole("button", { name: "Notifier les moteurs maintenant" })
      .dblclick();
    await dit(page, /URLs notifiées/);
    await page.waitForTimeout(1_000);
    expect(banc.envoisAuxMoteurs() - avant).toBe(1);
  });

  const config = async (key: string): Promise<unknown> =>
    (await banc.prisma.contentGenConfig.findUnique({ where: { key } }))?.value ?? null;

  test("concurrents : liste enregistrée, puis une liste refusée ne l'écrase pas", async () => {
    await ouvrir(page, "ia-bing");
    const zone = principal(page);
    await zone.locator("textarea[name='liste']").fill("Exemple SA | exemple.invalid | Exemple");
    await zone.locator("input[name='actif']").check();
    await zone.getByRole("button", { name: "Enregistrer la liste" }).click();
    await dit(page, /Liste (enregistrée|refusée)/);
    const garde = await config("geo_panel_concurrents");
    expect(JSON.stringify(garde)).toContain("Exemple SA");
    const refusee = "Exemple SA | exemple.invalid\nAxion | axion-ia.com";
    await zone.locator("textarea[name='liste']").fill(refusee);
    await zone.getByRole("button", { name: "Enregistrer la liste" }).click();
    await dit(page, "Liste refusée, rien n'a été écrit");
    expect(await config("geo_panel_concurrents")).toEqual(garde);
  });

  test("dépôts Google et Bing : écrits, et un fichier déjà déposé ne compte pas deux fois", async () => {
    for (const [source, colonne] of [
      ["google", "Clics"],
      ["bing", "Citations"],
    ] as const) {
      const cle = `seo:ia-generative-${source}`;
      const deposer = async (): Promise<void> => {
        await ouvrir(page, "ia-bing");
        const f = principal(page).locator(`form:has(input[name='source'][value='${source}'])`);
        await f.locator("input[type='file']").setInputFiles({
          name: "export.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(`Date,${colonne}\n2026-12-01,4\n2026-12-02,6\n`),
        });
        await f.getByRole("button", { name: "Déposer le fichier" }).click();
      };
      await deposer();
      await dit(page, "Fichier déposé : les chiffres sont à jour.");
      const ecrit = await config(cle);
      expect(JSON.stringify(ecrit)).toContain("2026-12-02");
      await deposer();
      await dit(page, "Ce fichier est identique au dernier dépôt");
      expect(await config(cle)).toEqual(ecrit);
    }
  });

  // ── Google ───────────────────────────────────────────────────────────────────────────────────

  test("« Importer » un export de la Search Console : écrit une fois, refus et panne dits", async () => {
    const importer = async (nom: string, texte: string): Promise<void> => {
      await ouvrir(page, "google");
      await page
        .locator("#import-gsc-fichier")
        .setInputFiles({ name: nom, mimeType: "text/csv", buffer: Buffer.from(texte) });
      await principal(page).getByRole("button", { name: "Importer", exact: true }).click();
    };
    const csv = "Raison,Pages\nExplorée, actuellement non indexée,12\n".replace(
      "Explorée, ",
      "Explorée ",
    );
    await importer("autre.csv", "bonjour,monde\n1,2\n");
    await dit(page, "Export refusé, rien n'a été écrit");
    await panneEcriture(banc.prisma, "seo_imports_gsc", true);
    try {
      await importer("Graphique.csv", csv);
      await dit(page, "Export non importé : le stockage est indisponible");
    } finally {
      await panneEcriture(banc.prisma, "seo_imports_gsc", false);
    }
    expect(await banc.prisma.seoImportGsc.count()).toBe(0);
    await importer("Graphique.csv", csv);
    await dit(page, "Export importé.");
    await importer("Graphique.csv", csv);
    await dit(page, "Cet export a déjà été importé");
    expect(await banc.prisma.seoImportGsc.count()).toBe(1);
  });

  test("« Calculer » le relevé des articles de villes : lecture seule, au clic seulement", async () => {
    await ouvrir(page, "google");
    const lien = principal(page).getByRole("link", { name: /^Calculer/ });
    await lien.click();
    await expect(page).toHaveURL(/releve=villes/);
    await expect(lien).toHaveCount(0);
    await expect(principal(page).locator("#sec-articles-ville")).toBeVisible();
  });

  // ── Lecture mensuelle ────────────────────────────────────────────────────────────────────────

  test("« Déposer la lecture » : refus qui garde la saisie, puis fiche écrite", async () => {
    await ouvrir(page, "equipe");
    const zone = principal(page);
    for (let i = 0; i < 10; i++) await zone.locator(`[name='copilot_${i}']`).fill(`réponse ${i}`);
    await zone.locator("select[name='statut_securite']").selectOption("a_signaler");
    await zone.getByRole("button", { name: "Déposer la lecture" }).click();
    await dit(page, "Lecture refusée, rien n'a été écrit");
    await expect(zone.locator("[name='copilot_9']")).toHaveValue("réponse 9");
    const lue = async (): Promise<string> => {
      for (const k of await banc.redis.keys("*")) {
        if ((await banc.redis.type(k)) !== "string") continue;
        const v = (await banc.redis.get(k)) ?? "";
        if (v.includes("réponse 9")) return v;
      }
      return "";
    };
    expect(await lue()).toBe("");
    await zone.locator("[name='note_securite']").fill("à revoir");
    await zone.getByRole("button", { name: "Déposer la lecture" }).dblclick();
    await dit(page, "Lecture mensuelle déposée.");
    expect(JSON.parse(await lue())).toMatchObject({
      lignes: { securite: { statut: "a_signaler", note: "à revoir" } },
    });
  });

  // ── Alertes ──────────────────────────────────────────────────────────────────────────────────

  test("alerte « Vue » puis « Fausse alerte » : l'état et le compteur sont en base", async () => {
    const le = new Date().toISOString();
    await regler(banc.prisma, "seo:alertes:etats", {
      version: 1,
      fausses: 0,
      alertes: {
        "e2e-g": {
          etat: "en_cours",
          premiereLe: le,
          derniereLe: le,
          renvois: 1,
          titre: "Alerte des gestes",
        },
      },
    });
    const etat = async () =>
      (await config("seo:alertes:etats")) as {
        fausses: number;
        alertes: Record<string, { etat: string }>;
      };
    await ouvrir(page, "sante");
    const alerte = bloc("Alerte des gestes");
    await alerte.getByRole("button", { name: "Vue", exact: true }).click();
    await dit(page, "Alerte marquée « vue »");
    expect((await etat()).alertes["e2e-g"]?.etat).toBe("vue");
    await alerte.getByRole("button", { name: "Fausse alerte", exact: true }).click();
    expect((await etat()).fausses).toBe(0);
    await page.waitForTimeout(600); // en dessous de 500 ms, le second appui est écarté exprès
    await alerte.getByRole("button", { name: "Confirmer : fausse alerte" }).click();
    await dit(page, "Alerte marquée « fausse alerte »");
    expect(await etat()).toMatchObject({ fausses: 1, alertes: { "e2e-g": { etat: "fausse" } } });
  });

  // ── Session expirée, droits retirés ──────────────────────────────────────────────────────────

  /** Un geste de chaque famille, écran déjà ouvert en administrateur. `jouer` clique jusqu'au bout. */
  async function gestesSensibles(): Promise<
    Array<{
      nom: string;
      onglet: string;
      reserve: boolean;
      jouer: () => Promise<void>;
      intact: () => Promise<void>;
    }>
  > {
    const but = `/fr/blog/e2e-droits-${Date.now()}`;
    const c = await poserCorrection(banc.prisma, "droits", {
      action: "corriger_liens",
      chemin: but,
    });
    const m = `e2e-maj-droits-${Date.now()}`;
    await poserMaj(m);
    const concurrents = await config("geo_panel_concurrents");
    const envois = banc.envoisAuxMoteurs();
    return [
      {
        nom: "correction",
        reserve: true,
        onglet: "equipe",
        jouer: async () => (await demander(bloc(but), "Valider", "Confirmer")).click(),
        intact: async () => expect((await correction(c)).etat).toBe("ouverte"),
      },
      {
        nom: "réécriture payante",
        reserve: true,
        onglet: "equipe",
        jouer: async () =>
          (await demander(fiche(m), "Valider la mise à jour", "Oui, réécriture payante")).click(),
        intact: async () => {
          expect(await etatMaj(m)).toBe("a_valider");
          expect(await tachesPayantes(m)).toBe(0);
        },
      },
      {
        nom: "concurrents",
        reserve: true,
        onglet: "ia-bing",
        jouer: async () => {
          await principal(page).locator("textarea[name='liste']").fill("Intrus | intrus.invalid");
          await principal(page).getByRole("button", { name: "Enregistrer la liste" }).click();
        },
        intact: async () => expect(await config("geo_panel_concurrents")).toEqual(concurrents),
      },
      {
        nom: "moteurs",
        reserve: false,
        onglet: "ia-bing",
        jouer: () =>
          principal(page).getByRole("button", { name: "Notifier les moteurs maintenant" }).click(),
        intact: async () => expect(banc.envoisAuxMoteurs()).toBe(envois),
      },
    ];
  }

  type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;

  /**
   * Ouvre l'écran en administrateur, change la session dessous, puis joue `suite`. Un navigateur jetable à
   * chaque fois : une réponse en vol (lien préchargé, vérification de session) renouvelle le cookie, et la
   * session d'un autre rôle fuirait dans les essais suivants. D'où aussi l'attente du silence du réseau.
   */
  async function ecranOuvertPuis(onglet: string, cookies: Cookies, suite: () => Promise<void>) {
    const commune = page;
    const jetable = await commune.context().browser()!.newContext({ baseURL: BASE_URL });
    try {
      await jetable.addCookies(await contexte!.cookies());
      page = await jetable.newPage();
      await ouvrir(page, onglet);
      await page.waitForLoadState("networkidle", { timeout: 15_000 });
      await jetable.clearCookies();
      if (cookies.length > 0) await jetable.addCookies(cookies);
      await suite();
    } finally {
      page = commune;
      await jetable.close();
    }
  }

  test("session expirée, écran resté ouvert : rien n'est écrit, et la personne le voit", async () => {
    for (const g of await gestesSensibles()) {
      await ecranOuvertPuis(g.onglet, [], async () => {
        await g.jouer();
        await expect(
          page.getByText("Session expirée").or(page.locator("input[type='password']")).first(),
          g.nom,
        ).toBeVisible({ timeout: 15_000 });
      });
      await g.intact();
    }
  });

  test("droits : un éditeur n'a pas les boutons réservés, et le serveur refuse s'il les garde ouverts", async ({
    browser,
  }) => {
    test.skip(
      editeur === null,
      "Compte éditeur créé par le bac à sable : APPORTEUR_BAC_A_SABLE=1.",
    );
    const c = editeur!;
    const autre = await browser.newContext({ baseURL: BASE_URL });
    try {
      const p = await autre.newPage();
      await loginAsAdmin(p, { email: c.email, password: c.motDePasse, sansCachePartage: true });
      const gestes = await gestesSensibles();
      for (const onglet of ["equipe", "ia-bing", "google"]) {
        await ouvrir(p, onglet);
        for (const reserve of [
          "Valider la mise à jour",
          "Démarrer l'essai",
          "Écarter",
          "Remettre au plan",
          "Annuler la redirection",
          "Enregistrer la liste",
          "Déposer le fichier",
          "Importer",
        ]) {
          await expect(
            principal(p)
              .locator("button, summary")
              .filter({ hasText: new RegExp(`^${reserve}`) }),
            `${onglet} : ${reserve}`,
          ).toHaveCount(0);
        }
      }
      const siens = await autre.cookies();
      for (const g of gestes.filter((x) => x.reserve)) {
        await ecranOuvertPuis(g.onglet, siens, async () => {
          const reponse = page.waitForResponse(
            (x) => x.request().method() === "POST" && x.url().includes("/content-gen/pilotage"),
          );
          await g.jouer();
          await reponse; // l'envoi a bien atteint le serveur : c'est lui qui refuse
        });
        await g.intact();
      }
    } finally {
      await autre.close();
    }
  });

  // ── Téléphone, base vide, inventaire ─────────────────────────────────────────────────────────

  test("390 px : chaque geste reste atteignable, sans défilement de côté", async () => {
    const p = await poserProposition(banc.prisma, 8);
    const a = await poserProposition(banc.prisma, 9, "appliquee");
    await poserMaj("e2e-maj-tel");
    await poserCorrection(banc.prisma, "tel", {
      action: "corriger_liens",
      chemin: "/fr/blog/e2e-tel",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      for (const onglet of ["equipe", "ia-bing", "google"]) {
        await ouvrir(page, onglet);
        for (const s of await principal(page).locator("details > summary:visible").all())
          await s.click();
        const mesure = await page.evaluate(() => {
          const large = document.documentElement.clientWidth;
          return {
            debord: document.documentElement.scrollWidth - large,
            hors: [
              ...document.querySelectorAll<HTMLElement>(
                "main .admin-page-shell form button, main .admin-page-shell details > summary",
              ),
            ]
              .filter((e) => e.checkVisibility())
              .map((e) => ({ t: e.innerText, r: e.getBoundingClientRect() }))
              .filter(({ r }) => r.left < 0 || r.right > large || r.height < 24)
              .map(({ t }) => t),
          };
        });
        expect(mesure, onglet).toEqual({ debord: 0, hors: [] });
      }
      await ouvrir(page, "equipe");
      await (await demander(fiche(p.page), "Valider", "Oui, publier")).click();
      await dit(page, "Proposition validée");
      expect((await modif(p.id)).etat).toBe("appliquee");
      await (await demander(fiche(a.page), "Annuler", "Oui, remettre")).click();
      await dit(page, "Modification annulée");
      expect((await modif(a.id)).etat).toBe("annulee");
    } finally {
      await page.setViewportSize({ width: 1280, height: 720 });
    }
  });

  test("Exploration : « en attente de Google » et « écart » sont deux comptes, un faux écart n'est plus compté", async () => {
    const lignes: Array<[string, string, string, string]> = [
      ["/fr/e2e-choisie", "au_plan", "indexable", "indexe"],
      ["/fr/e2e-exploree", "au_plan", "indexable", "explore_non_indexe"],
      ["/fr/e2e-inconnue", "au_plan", "indexable", "inconnue_google"],
      ["/fr/e2e-noindex", "au_plan", "indexable", "noindex"],
      ["/fr/galerie/e2e-a/telecharger", "telecharger", "bloquee_voulue", "inconnue_google"],
      ["/fr/galerie/e2e-b/telecharger", "telecharger", "bloquee_voulue", "indexe_bloque_robots"],
      ["/api/markdown/faq/e2e", "markdown_ferme", "introuvable_voulue", "introuvable_404"],
    ];
    await banc.prisma.seoUrlConnue.deleteMany({});
    await banc.prisma.seoUrlConnue.createMany({
      data: lignes.map(([chemin, famille, etatAttendu, dernierCode]) => ({
        adresse: `https://axion-ia.com${chemin}`,
        chemin,
        famille,
        etatAttendu,
        dernierCode,
        inspecteLe: new Date(),
        vuPlanLe: new Date(),
      })),
    });
    try {
      await ouvrir(page, "exploration");
      const ligne = (famille: string) =>
        principal(page)
          .locator("tr:visible")
          .filter({ hasText: famille })
          .first()
          .locator("td, th")
          .allInnerTexts();
      // Famille, adresses, dont voulues, en attente, écarts.
      expect((await ligne("Pages du plan du site, à indexer")).slice(1)).toEqual([
        "4",
        "4",
        "2",
        "1",
      ]);
      expect((await ligne("Téléchargements")).slice(1)).toEqual(["2", "2", "0", "1"]);
      expect((await ligne("Versions texte de pages non indexées")).slice(1)).toEqual([
        "1",
        "1",
        "0",
        "0",
      ]);
      await dit(page, "Pages à indexer, en attente de Google");
      await dit(page, /Google contredit le site/);
      await ouvrir(page, "sante");
      await dit(page, "1 adresse à indexer est contredite par Google.");
      // Rien n'est supprimé : les sept adresses sont toujours en base.
      expect(await banc.prisma.seoUrlConnue.count()).toBe(lignes.length);
    } finally {
      await banc.prisma.seoUrlConnue.deleteMany({});
    }
  });

  /** Tout ce qui se clique ou se remplit dans les sept onglets, une fois chacun. */
  async function commandes(): Promise<string[]> {
    const vues = new Set<string>();
    for (const o of [
      "sante",
      "prospects",
      "google",
      "exploration",
      "ia-bing",
      "equipe",
      "depenses",
    ]) {
      await ouvrir(page, o);
      const l = await principal(page)
        .locator("button, summary, input[type='file'], textarea, select")
        .evaluateAll((els) =>
          els.map((e) =>
            /^(BUTTON|SUMMARY)$/.test(e.tagName)
              ? (e.textContent ?? "")
                  .trim()
                  .replace(/\s+/g, " ")
                  .replace(/ \d.*$/, "")
              : `champ ${(e.getAttribute("name") ?? "").replace(/_.*$/, "")}`,
          ),
        );
      for (const c of l) vues.add(c);
    }
    return [...vues].sort((a, b) => a.localeCompare(b, "fr"));
  }

  test("inventaire : toute commande de l'écran est connue d'un essai", async () => {
    // Une commande NEUVE fait rougir ce test : lui écrire un essai ci-dessus (effet en base, double clic,
    // panne, droits), puis l'ajouter ici. « Démarrer l'essai » n'y est pas : il exclut un essai en cours.
    await poserProposition(banc.prisma, 10);
    await poserProposition(banc.prisma, 11, "appliquee");
    await poserMaj("e2e-maj-inventaire");
    await poserCorrection(banc.prisma, "inv", {
      action: "corriger_liens",
      chemin: "/fr/blog/e2e-inv",
    });
    const le = new Date().toISOString();
    await regler(banc.prisma, "seo:alertes:etats", {
      version: 1,
      fausses: 0,
      alertes: {
        inv: { etat: "en_cours", premiereLe: le, derniereLe: le, renvois: 1, titre: "Inventaire" },
      },
    });
    await regler(banc.prisma, "seo:plan-retraits", {
      retraits: [{ chemin: "/fr/blog/e2e-inv-retiree", cible: "x", le }],
    });
    await banc.prisma.seoRedirection.create({
      data: {
        source: "/fr/blog/e2e-inv-disparu",
        cible: "/fr/blog/e2e-inv-but",
        motif: "e2e",
        auteur: "e2e",
      },
    });
    const article = (n: number, action: "enrichir" | "fusionner") => ({
      articleId: `00000000-0000-4000-8000-00000000000${n}`,
      chemin: `/fr/blog/e2e-inv-${n}`,
      titre: `Inventaire ${n}`,
      depuis: "2026-11-01",
      action,
      raisons: ["essai"],
      hashCorps: "h",
      groupe: "traite",
      ...(action === "fusionner"
        ? { cible: { articleId: "x", chemin: "/fr/blog/e2e-inv-but", titre: "But" } }
        : {}),
    });
    await regler(banc.prisma, "seo:o8-essai", {
      essais: [
        {
          version: 1,
          themeId: "e2e",
          themeNom: "Inventaire",
          demarreLe: le,
          demarrePar: "e2e",
          articles: [article(1, "enrichir"), article(2, "fusionner")],
        },
      ],
    });
    expect(await commandes()).toEqual(
      [
        "Annuler",
        "Annuler la redirection",
        "Arrêter",
        "Arrêter l'essai",
        "C'est enrichi",
        "champ fichier",
        "champ liste",
        "champ statut",
        "Confirmer",
        "Déposer la lecture",
        "Déposer le fichier",
        "Écarter",
        "Enregistrer la liste",
        "Faire réécrire par l'IA (payant)",
        "Fausse alerte",
        "Fusionner",
        "Importer",
        "Notifier les moteurs maintenant",
        "Oui, c'est enrichi",
        "Oui, fusionner",
        "Oui, publier sur le site",
        "Oui, réécriture payante",
        "Oui, remettre l'ancien texte",
        "Refuser",
        "Réglée",
        "Remettre",
        "Remettre au plan",
        "Valider",
        "Valider la mise à jour",
        "Voir les",
        "Vue",
      ].sort((a, b) => a.localeCompare(b, "fr")),
    );
  });

  // ── Contrôle quotidien des pages chez Google ─────────────────────────────────────────────────

  test("contrôle Google en cours : dit « en cours », puis incomplet, réussi ou échoué, jamais l'échec de la veille", async () => {
    const LIBELLE = "Contrôle des pages une par une chez Google";
    const PASSAGE = "seo:passage:inspection";
    const JOUR = 86_400_000;
    const file = new Queue("seo-pilotage", { connection: banc.redis });
    // Un vrai worker sans traitement : il prend un travail et le rend à la main, dans le vrai format.
    const worker = new Worker("seo-pilotage", null, {
      connection: banc.redis.duplicate(),
      autorun: false,
    });
    const prendre = async (jobId: string): Promise<Job> => {
      await file.add("inspection", { tache: "inspection", tick: "essai" }, { jobId });
      const job = (await worker.getNextJob("jeton", { block: false })) as Job | undefined;
      expect(job?.id).toBe(jobId);
      return job!;
    };
    const ligne = principal(page)
      .locator("section[aria-labelledby='auj-taches'] li")
      .filter({ hasText: LIBELLE });
    // La liste des problèmes, en haut du même écran, doit dire la même chose.
    const probleme = principal(page)
      .locator("li:visible")
      .filter({ hasText: `La tâche « ${LIBELLE} » a échoué` });
    const lire = async (): Promise<void> => {
      await ouvrir(page, "sante");
      await expect(ligne).toBeVisible();
    };
    const pose = (champs: Record<string, string>) => banc.redis.hset(PASSAGE, champs);
    try {
      // La veille : un échec, encore gardé par la file.
      const veille = await prendre("essai-veille");
      await veille.moveToFailed(new Error("job started more than allowable limit"), "jeton", false);
      await banc.redis.hset(file.toKey("essai-veille"), "finishedOn", String(Date.now() - JOUR));
      await lire();
      await expect(ligne).toContainText("En échec");
      await expect(probleme).toHaveCount(1);

      // Aujourd'hui, en cours : depuis son vrai début, l'échec de la veille est dit au passé.
      const jour = await prendre("essai-jour");
      const debut = String(Date.now() - 20 * 60_000);
      await pose({ job: "essai-jour", departs: "1", pages: "120", appels: "121", debut });
      await lire();
      await expect(ligne).toContainText("En cours");
      await expect(ligne).toContainText(
        /En cours depuis .*\d\d:\d\d, 120 pages contrôlées pour l'instant\./,
      );
      await expect(ligne).toContainText(/Le passage précédent, le \d\d\/\d\d, avait échoué\./);
      await expect(ligne).not.toContainText("En échec");
      await expect(ligne).not.toContainText("A échoué");
      await expect(probleme).toHaveCount(0);

      // Coupé par une mise en ligne : la suite attend une minute, c'est toujours le même passage.
      await jour.moveToCompleted(
        { issue: "fait", tache: "inspection", interrompuApres: 120 },
        "jeton",
        false,
      );
      await file.add(
        "inspection",
        { tache: "inspection", tick: "suite" },
        { jobId: "inspection-suite-1", delay: 600_000 },
      );
      await lire();
      await expect(ligne).toContainText(/En cours depuis .*120 pages contrôlées/);
      await expect(ligne).not.toContainText("Interrompue");

      // Plus de suite : le passage est incomplet, et l'écran le dit.
      await (await file.getJob("inspection-suite-1"))!.remove();
      await lire();
      await expect(ligne).toContainText("Interrompue");
      await expect(ligne).toContainText("incomplet : interrompu après 120 pages contrôlées.");
      await expect(ligne).not.toContainText("En cours");

      // La suite va au bout : réussi.
      const suite = await prendre("inspection-suite-2");
      await pose({ pages: "200", fini: "1" });
      await suite.moveToCompleted({ issue: "fait", tache: "inspection" }, "jeton", false);
      await lire();
      await expect(ligne).toContainText("En marche");
      await expect(ligne).not.toContainText(/En cours|Interrompue|En échec/);

      // Un plantage sans fin : l'échec du jour se voit, même si le passage est resté ouvert.
      const dernier = await prendre("essai-plante");
      await pose({ job: "essai-plante", fini: "0", debut: String(Date.now() - 60_000) });
      await dernier.moveToFailed(
        new Error("job started more than allowable limit"),
        "jeton",
        false,
      );
      await lire();
      await expect(ligne).toContainText("En échec");
      await expect(ligne).not.toContainText("En cours");
      await expect(probleme).toHaveCount(1);
    } finally {
      await worker.close();
      await file.obliterate({ force: true });
      await file.close();
      await banc.redis.del(PASSAGE);
    }
  });

  // ── Pistes « Jamais affichée » ───────────────────────────────────────────────────────────────

  test("une page « noindex » voulue n'est plus une piste, à l'Équipe ni à la Santé", async () => {
    const dijon = "/fr/implantations/bourgogne-franche-comte/dijon";
    const langueux = "/fr/implantations/bretagne/langueux";
    await poserJamaisAffichee(banc.prisma, dijon, true);
    await poserJamaisAffichee(banc.prisma, langueux, false);
    await ouvrir(page, "equipe");
    await expect(fiche(dijon)).toContainText("Jamais affichée");
    await expect(principal(page)).not.toContainText(langueux);
    await ouvrir(page, "sante");
    await expect(principal(page)).toContainText(`Piste : ${dijon}`);
    await expect(principal(page)).not.toContainText(langueux);
    // Rien n'est supprimé : la ligne reste en base.
    expect(await banc.prisma.seoOpportunite.count({ where: { cible: langueux } })).toBe(1);
  });

  test("plus de 100 pistes : « À décider par une personne » reste plein, sans semaine passée", async () => {
    await poserPistes(banc.prisma);
    await ouvrir(page, "equipe");
    const decider = principal(page).locator("section[aria-labelledby='opp-signalements']");
    await expect(decider).toContainText(SIGNALEMENT);
    await expect(decider).not.toContainText("e2e-vieux-signalement");
    const pistes = principal(page).locator("section[aria-labelledby='opp-pistes']");
    await expect(pistes.locator("tbody tr")).toHaveCount(100);
    await expect(pistes.locator("tbody tr").filter({ hasText: PAGE_REPRISE })).toHaveCount(1);
    await ouvrir(page, "sante");
    await expect(principal(page)).toContainText(`Piste : ${PAGE_REPRISE} : 1 piste d'amélioration`);
  });

  test("« Changements publiés » : titre et adresse de l'article, ou « introuvable », jamais un identifiant", async () => {
    const t = await poserTextesPublies(banc.prisma);
    await ouvrir(page, "equipe");
    const publies = principal(page).locator("section[aria-labelledby='sec-publies']");
    const ligne = publies.locator("tr:visible").filter({ hasText: t.titre });
    await expect(ligne).toContainText(t.page);
    await expect(ligne).toContainText("Texte de l'article");
    await expect(
      publies.locator("tr:visible").filter({ hasText: "Article introuvable" }),
    ).toHaveCount(1);
    for (const identifiant of [t.articleId, t.disparu]) {
      await expect(publies).not.toContainText(identifiant);
    }
  });

  test("articles de villes : la région porte son vrai nom", async () => {
    await poserArticleVille(banc.prisma);
    await ouvrir(page, "google", "&releve=villes");
    const regions = principal(page).getByRole("table", { name: "Articles « ville » par région" });
    await expect(regions).toContainText("Île-de-France");
    await expect(regions).not.toContainText("ile-de-france");
  });

  // ── Contrôle Google en cours (558) ───────────────────────────────────────────────────────────

  test("contrôle Google en cours : « En cours depuis », pas l'échec de la veille ; puis l'échec se redit", async () => {
    const { redis } = banc;
    const cle = (id: string) => `bull:seo-pilotage:${id}`;
    const debut = Date.now() - 20 * 60_000;
    const hier = Date.now() - 86_400_000;
    const travail = { name: "inspection", data: "{}", opts: "{}", timestamp: String(hier) };
    await redis.hset(cle("e2e-hier"), {
      ...travail,
      finishedOn: String(hier),
      failedReason: "job started more than allowable limit",
    });
    await redis.zadd(cle("failed"), hier, "e2e-hier");
    await redis.hset(cle("e2e-jour"), { ...travail, processedOn: String(debut) });
    await redis.lpush(cle("active"), "e2e-jour");
    await redis.hset("seo:passage:inspection", { debut, job: "e2e-jour", pages: 448 });

    const taches = () => principal(page).locator("section[aria-labelledby='auj-taches'] li");
    const ligne = () => taches().filter({ hasText: "448 pages" });
    await ouvrir(page, "sante");
    await expect(ligne()).toHaveCount(1);
    await expect(ligne()).toContainText("En cours depuis");
    await expect(ligne()).toContainText("avait échoué");
    await expect(ligne()).not.toContainText("En échec");

    await redis.lrem(cle("active"), 0, "e2e-jour");
    await ouvrir(page, "sante");
    await expect(ligne()).toHaveCount(0);
    await expect(taches().filter({ hasText: "coupée plusieurs fois avant la fin" })).toHaveCount(1);
    await redis.del(
      cle("e2e-hier"),
      cle("e2e-jour"),
      cle("failed"),
      cle("active"),
      "seo:passage:inspection",
    );
  });
});
