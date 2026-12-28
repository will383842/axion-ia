// DS-21 (écran C-04, liste) : la liste des apporteurs en console V10.
// ÉTEINT = l'ancien rendu, au caractère près (instantané pris sur `main` avant tout code).
// ALLUMÉ = tuiles « À traiter », phrase des « Actifs », « Plus d'actions », tableau/cartes ;
// mêmes comptes, mêmes liens, mêmes formulaires (mêmes action=).
import { requeteScellee } from "@/features/apporteurs-reseau/message-scelle";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  groupe: false,
  role: "super_admin",
  total: { signe: 3, a_verifier: 2, dossier_en_cours: 1, a_completer: 0 } as Record<string, number>,
  lignes: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  NouvelApporteurForm: () => <button type="button">Nouvel apporteur</button>,
}));
vi.mock("@/components/admin/apporteurs/fiche/ProposerAvenantATous", () => ({
  ProposerAvenantATous: () => <p>contenu-avenant</p>,
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationGroupee: "equipe.invitation_groupee" },
  interrupteurEquipeActif: async () => h.groupe,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-console", () => ({
  lirePagesEquipeDesApporteurs: async () => ({ a1: { libelle: "Publiée" } }),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireAvenantsDesApporteurs: async () => ({ a1: { statut: "propose", relancePossible: true } }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIBELLE_STATUT_APPORTEUR: {
    dossier_en_cours: "Dossier en cours",
    a_verifier: "À vérifier",
    a_completer: "À compléter",
    signe: "Signé",
    refuse: "Refusé",
    resilie: "Terminé",
  },
  PAR_PAGE: 2,
  LIMITE_RECHERCHE: 50,
  compterApporteurs: async () => ({
    parStatut: h.total,
    commissionsDuesCents: 12345,
    retires: 4,
  }),
  listerApporteurs: async () => h.lignes,
  rechercherApporteurs: async () => ({ ids: ["a1"], partielle: false }),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("../_listes/actions-masse", () => ({ executerActionGroupee: async () => undefined }));
vi.mock("../_listes/actions", () => ({
  enregistrerVueListe: async () => undefined,
  retirerVueListe: async () => undefined,
}));
// La lecture V10 a son propre test (`_listes/__tests__`) : ici, mêmes lignes, pages de 2.
vi.mock("../_listes/lecture", () => ({
  lireListeApporteurs: async ({ page, criteres }: { page: number; criteres: { q: string } }) => {
    const total = criteres.q ? 1 : h.total["signe"]!;
    const pages = Math.max(1, Math.ceil(total / 2));
    return { lignes: h.lignes, total, pages, page: Math.min(pages, page) };
  },
}));

import Page from "../page";

const ligne = (id: string, statut: string) => ({
  id,
  nom: `Nom ${id}`,
  statut,
  denomination: `Société ${id}`,
  entreprises: 2,
  commissionsDuesCents: 1000,
  commissionsVerseesCents: 500,
  creeAt: new Date("2026-01-05T10:00:00Z"),
  signeParSocieteAt: null,
  piecesAJuger: 3,
});

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "admin" }),
      searchParams: Promise.resolve(sp),
    }),
  );

const formulaires = (html: string) =>
  [...html.matchAll(/<form\b[^>]*>/g)]
    .map((m) => m[0])
    // La recherche et les vues enregistrées sont propres à la V10.
    .filter((f) => !f.includes('role="search"') && !f.includes("data-vues"));
const liens = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!).sort();

beforeEach(() => {
  h.groupe = false;
  h.role = "super_admin";
  h.lignes = [ligne("a1", "signe"), ligne("a2", "signe")];
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
});
afterEach(() => vi.unstubAllEnvs());

describe("liste des apporteurs : interrupteur ÉTEINT", () => {
  it("rend l'ancien HTML au caractère près (instantané de main)", async () => {
    h.groupe = true;
    expect(await rendre()).toMatchSnapshot("actifs-groupe");
    expect(await rendre({ onglet: "a_verifier" })).toMatchSnapshot("a-verifier");
    h.lignes = [];
    expect(await rendre({ q: "zzz" })).toMatchSnapshot("vide-recherche");
  });
});

describe("liste des apporteurs : interrupteur ALLUMÉ", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true"));

  it("tuiles « À traiter » : mêmes comptes et mêmes liens que les cartes d'avant", async () => {
    const html = await rendre();
    for (const [lib, n, href] of [
      ["Sous contrat", "3", "/fr/admin/apporteurs?onglet=actifs"],
      ["À vérifier", "2", "/fr/admin/apporteurs?onglet=a_verifier"],
      ["Dossier en cours", "3", "/fr/admin/apporteurs?onglet=en_cours"],
      ["À verser, dont en attente de pièces", "123,45", "/fr/admin/apporteurs/commissions"],
    ] as const) {
      const tuile = new RegExp(
        `<a[^>]*href="${href.replace("?", "\\?")}"[^>]*>(?:(?!</a>)[\\s\\S])*</a>`,
      ).exec(html);
      expect(tuile?.[0], lib).toContain(lib);
      expect(tuile?.[0], lib).toContain(n);
    }
    expect(html).toContain("<svg");
    expect(html).not.toContain("admin-stat-card");
  });

  it("définit « Versé » sous le tableau", async () => {
    const def = "Versé : total depuis le début, hors taxes, déductions faites.";
    const html = await rendre();
    expect(html.indexOf(def)).toBeGreaterThan(html.indexOf("</table>"));
  });

  it("dit la différence entre « Actifs » et les apporteurs actifs du Pilotage", async () => {
    expect(await rendre()).toContain(
      "Sous contrat : dossier signé. Un apporteur « actif » a au moins un euro de vente (voir Pilotage).",
    );
  });

  it("une seule action pleine « Nouvel apporteur » ; le reste dans « Plus d'actions »", async () => {
    h.groupe = true;
    const html = await rendre();
    expect(html).toContain("Nouvel apporteur");
    const plus =
      /<details[^>]*>\s*<summary[^>]*>Plus d&#x27;actions<\/summary>([\s\S]*?)<\/details>/.exec(
        html,
      );
    expect(plus).not.toBeNull();
    expect(plus![0]).not.toMatch(/<details[^>]*\sopen/);
    expect(plus![1]).toContain("contenu-avenant");
    expect(plus![1]).toContain("Envoyer l&#x27;invitation à la sélection");
  });

  it("mêmes conditions d'affichage : avenant sur Actifs seulement, invitations si l'interrupteur équipe est allumé", async () => {
    expect(await rendre()).not.toContain("Envoyer l&#x27;invitation à la sélection");
    h.groupe = true;
    const autre = await rendre({ onglet: "a_verifier" });
    expect(autre).not.toContain("contenu-avenant");
    expect(autre).not.toContain("Envoyer l&#x27;invitation à la sélection");
    h.lignes = [];
    expect(await rendre({ onglet: "a_verifier" })).not.toContain("Plus d&#x27;actions");
  });

  it("mêmes formulaires (action=) et mêmes liens que l'ancien rendu", async () => {
    h.groupe = true;
    const ancien = await (async () => {
      vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
      const r = await rendre();
      vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
      return r;
    })();
    const nouveau = await rendre();
    expect(formulaires(nouveau).sort()).toEqual(formulaires(ancien).sort());
    expect(formulaires(nouveau).length).toBeGreaterThan(0);
    for (const href of liens(ancien).filter((l) => /\/apporteurs\/a\d|onglet=/.test(l)))
      expect(liens(nouveau)).toContain(href);
    expect(nouveau).toContain('form="invitation-groupee"');
    expect(nouveau).toContain('name="adminPrefix"');
  });

  it("tableau à 15 px au-dessus de 768 px, cartes en dessous (un seul jeu de cases)", async () => {
    h.groupe = true;
    const html = await rendre();
    expect(html).toContain("<table");
    expect(html).toContain("max-md:block");
    expect(html).toContain("text-[length:var(--text-admin-md)]");
    expect(html.match(/name="ids"/g)?.length).toBe(2);
    expect(html).toContain('href="/fr/admin/apporteurs/a1"');
  });

  it("garde la recherche, la pagination, l'état vide et le message de retour", async () => {
    expect(await rendre({ q: "Nom" })).toContain('role="search"');
    expect(
      await rendre(
        Object.fromEntries(new URLSearchParams(requeteScellee("retrait", "Dossier effacé"))),
      ),
    ).toContain("Dossier effacé");
    expect(await rendre({ page: "2" })).toContain("Page 2 sur 2");
    h.lignes = [];
    expect(await rendre()).toContain("Aucun apporteur ici pour l&#x27;instant");
  });

  it("la page suivante garde le tri et les filtres", async () => {
    const html = await rendre({ tri: "nom", ville: "Bourg" });
    const suivant = /<a[^>]*href="([^"]*page=2[^"]*)"/.exec(html)?.[1] ?? "";
    expect(suivant).toContain("tri=nom");
    expect(suivant).toContain("ville=Bourg");
  });

  it("secrétariat : ni cases de masse ni export ; administrateur : les deux", async () => {
    h.lignes = [ligne("a1", "dossier_en_cours")];
    const admin = await rendre({ onglet: "en_cours" });
    expect(admin).toContain('id="actions-masse"');
    expect(admin).toContain("/apporteurs/export?");
    h.role = "secretaire";
    const secretaire = await rendre({ onglet: "en_cours" });
    expect(secretaire).not.toContain('id="actions-masse"');
    expect(secretaire).not.toContain('form="actions-masse"');
    expect(secretaire).not.toContain("/apporteurs/export?");
  });

  it("en-têtes de tri : cible de 24 px au moins ; le nom de vue prévient", async () => {
    const html = await rendre();
    const entete = /<th\b[^>]*><a\b[^>]*>/.exec(html)?.[0] ?? "";
    expect(entete).toContain("min-h-[24px]");
    expect(html).toContain("N&#x27;y mettez pas le nom d&#x27;une personne.");
  });

  it("aucun texte interdit, aucun bleu, aucun décompte", async () => {
    h.groupe = true;
    const html = await rendre();
    const texte = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
    for (const motif of [
      /depuis 2023/i,
      /Grenoble/i,
      /Aucun gain garanti/i,
      /!/,
      /il vous reste/i,
      /plus que/i,
      /jours? restants?/i,
      /classement/i,
      /Axion-IA(?!\.com)/,
    ])
      expect(texte).not.toMatch(motif);
    expect(html).not.toMatch(/admin-info|blue-\d|#[0-9a-f]{6}/i);
  });
});

describe("composants V10 de la liste", () => {
  const dossier = path.join(process.cwd(), "src/components/admin/apporteurs/v10");
  it("serveur seulement : aucun « use client »", () => {
    const fichiers = readdirSync(dossier).filter((f) => /\.tsx?$/.test(f));
    expect(fichiers).toEqual(
      expect.arrayContaining([
        "TuilesATraiter.tsx",
        "ListeApporteursV10.tsx",
        "EntreprisesOngletsV10.tsx",
      ]),
    );
    for (const f of fichiers)
      expect(readFileSync(path.join(dossier, f), "utf8")).not.toMatch(/["']use client["']/);
  });
});
