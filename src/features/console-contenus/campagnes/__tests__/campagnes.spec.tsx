// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pause = vi.fn();
const reprise = vi.fn();
const role = vi.fn();
const relecture = vi.fn(() => true);
const revalidatePath = vi.fn();

vi.mock("../campagnes.css", () => ({}));
vi.mock("../titres.css", () => ({}));
const rafraichirCompteurs = vi.fn();
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs: () => rafraichirCompteurs(),
}));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: role() } }) }));
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  unstable_cache: (f: unknown) => f,
}));
const saisies = new Map<string, string>();
vi.mock("@/lib/redis", () => ({
  redis: { set: async () => "OK", get: async (cle: string) => saisies.get(cle) ?? null },
}));
const temoins = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (nom: string, valeur: string) => void temoins.set(nom, valeur),
    get: (nom: string) => (temoins.has(nom) ? { value: temoins.get(nom) } : undefined),
  }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const lancement = vi.fn();
const liste = vi.fn(() => ({ rows: [] as unknown[] }));
const archivees = vi.fn(() => ({ rows: [] as unknown[] }));
vi.mock("../lire-lancer", () => ({ lireLancement: (...a: unknown[]) => lancement(...a) }));
vi.mock("../lire-nouvelle", () => ({
  regionsAvecVilles: () => [{ slug: "bretagne", nom: "Bretagne", villes: 5 }],
  lireContexteNouvelle: async () => ({
    maintenant: new Date("2026-12-20T10:00:00Z"),
    villes: [],
    plafondGenerationJour: 3,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 15, brideur: "la valeur par défaut" },
    relectureObligatoire: relecture(),
  }),
}));
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: async () => ({ ok: true, campaignId: "x", status: "draft" }),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  launchCampaign: async () => undefined,
  pauseCampaign: (...a: unknown[]) => pause(...a),
  resumeCampaign: (...a: unknown[]) => reprise(...a),
  listCampaigns: async (o?: { view?: string }) => (o?.view === "archived" ? archivees() : liste()),
}));

import { Cartes, groupeDe, trierEnGroupes, type Campagne } from "../Cartes";
import { garderSaisieNavigateur } from "../garde-saisie";
import type { StatsCampagne } from "../lire-stats";
import { mettreEnPause, reprendre } from "../actions";
import PageCampagnes from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/campagnes/page";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");
function camp(id: string, status: string, startDate: Date | null = null): Campagne {
  return {
    id,
    name: `Camp ${id}`,
    status: status as Campagne["status"],
    totalTargetCount: 10,
    publishedCount: 4,
    startDate,
    endDate: null,
  };
}
const FUTUR = new Date("2027-01-10T00:00:00Z");
const TOUTES = [
  camp("r", "running"),
  camp("p", "paused"),
  camp("s", "scheduled", FUTUR),
  camp("d", "draft", FUTUR),
  camp("c", "completed"),
  camp("f", "failed"),
  camp("x", "cancelled"),
];

describe("tri des campagnes", () => {
  it("quatre groupes selon le statut et la date de début", () => {
    const g = trierEnGroupes(TOUTES, MAINTENANT);
    expect(g.en_cours.map((c) => c.id)).toEqual(["r", "p"]);
    expect(g.a_venir.map((c) => c.id)).toEqual(["s"]);
    expect(g.brouillons.map((c) => c.id)).toEqual(["d"]);
    expect(g.terminees.map((c) => c.id)).toEqual(["c", "f", "x"]);
  });
  it("une programmée reste « à venir », même si sa date est passée", () => {
    expect(groupeDe(camp("z", "scheduled", new Date("2026-12-01")), MAINTENANT)).toBe("a_venir");
    expect(groupeDe(camp("z", "scheduled"), MAINTENANT)).toBe("a_venir");
  });
  it("un brouillon est toujours un brouillon, avec ou sans date", () => {
    for (const d of [null, new Date("2026-12-01"), FUTUR]) {
      expect(groupeDe(camp("z", "draft", d), MAINTENANT)).toBe("brouillons");
    }
  });
});

describe("cartes", () => {
  const P = "pfx-essai";
  function rendre(ecriture: boolean) {
    return render(
      <Cartes
        campagnes={TOUTES}
        adminPrefix={P}
        ecriture={ecriture}
        maintenant={MAINTENANT}
        stats={new Map()}
      />,
    );
  }

  const carte = (nom: string) =>
    screen.getByRole("heading", { level: 3, name: nom }).closest("li") as HTMLElement;
  function seule(c: Campagne, stats: ReadonlyMap<string, StatsCampagne> | null = new Map()) {
    return render(
      <Cartes campagnes={[c]} adminPrefix={P} ecriture maintenant={MAINTENANT} stats={stats} />,
    );
  }

  it("brouillon à date future : « Brouillon », jamais « Démarre le » ni « En cours »", () => {
    seule(camp("d", "draft", FUTUR));
    const c = carte("Camp d");
    expect(within(c).getByText("Brouillon")).toBeTruthy();
    expect(within(c).getByText("non lancée, début prévu le 10 janv.")).toBeTruthy();
    expect(c.textContent).not.toContain("Démarre le");
    expect(c.textContent).not.toContain("En cours");
    expect(c.closest("section")?.getAttribute("aria-labelledby")).toBe("camp-brouillons");
    expect(within(c).getByRole("link", { name: /Ouvrir la campagne/ })).toBeTruthy();
    // Un LIEN vers le récapitulatif (GET), jamais un formulaire : il ne lance rien.
    const lancer = within(c).getByRole("link", {
      name: "Lancer Camp d : voir le coût avant de confirmer",
    });
    expect(lancer.getAttribute("href")).toContain("?lancer=d#lancer");
    expect(within(c).queryByRole("button", { name: /Lancer/ })).toBeNull();
  });

  it("brouillon sans date ou à date dépassée", () => {
    seule(camp("d", "draft"));
    expect(within(carte("Camp d")).getByText("non lancée")).toBeTruthy();
    expect(carte("Camp d").closest("section")?.getAttribute("aria-labelledby")).toBe(
      "camp-brouillons",
    );
    cleanup();
    seule(camp("e", "draft", new Date("2026-12-01")));
    expect(within(carte("Camp e")).getByText("non lancée, début prévu dépassé")).toBeTruthy();
  });

  it("programmée dont la date est passée : « Démarre dans quelques minutes »", () => {
    seule(camp("s", "scheduled", new Date("2026-12-20T09:58:00Z")));
    expect(within(carte("Camp s")).getByText("Démarre dans quelques minutes")).toBeTruthy();
  });

  it("encarts vides : « Nouvelle campagne » ouvre le panneau, aucun bouton chez les brouillons", () => {
    render(
      <Cartes campagnes={[]} adminPrefix={P} ecriture maintenant={MAINTENANT} stats={new Map()} />,
    );
    const liens = screen.getAllByRole("link", { name: "+ Nouvelle campagne" });
    expect(liens).toHaveLength(2);
    for (const l of liens) {
      expect(l.getAttribute("href")).toBe(`/fr/${P}/contenus/campagnes?nouvelle=1#nouvelle`);
    }
    expect(screen.getByText("Aucun brouillon")).toBeTruthy();
  });

  it("chiffres par carte : dépense, échecs, à relire (lien), bloqués et annulés si > 0", () => {
    seule(
      camp("r", "running"),
      new Map([["r", { depenseUsd: 12.5, echecs: 1, bloques: 2, annules: 3, aRelire: 4 }]]),
    );
    const c = carte("Camp r");
    expect(c.textContent).toContain("Dépensé : 12,50 $");
    expect(c.textContent).toContain("1 échec");
    expect(c.textContent).toContain("2 bloqués");
    expect(c.textContent).toContain("3 annulés");
    expect(
      within(c)
        .getByRole("link", { name: /4 à relire/ })
        .getAttribute("href"),
    ).toBe(`/fr/${P}/contenus/relire`);
  });

  it("aucun travail : zéros, sans bloqués ni annulés, « à relire » sans lien", () => {
    seule(camp("r", "running"));
    const c = carte("Camp r");
    expect(c.textContent).toContain("Dépensé : 0,00 $");
    expect(c.textContent).toContain("0 échec");
    expect(c.textContent).toContain("0 à relire");
    expect(c.textContent).not.toContain("bloqué");
    expect(c.textContent).not.toContain("annulé");
    expect(within(c).queryByRole("link", { name: /à relire/ })).toBeNull();
  });

  it("brouillon : « Rien dépensé », sauf dépense réelle", () => {
    seule(camp("d", "draft"));
    expect(within(carte("Camp d")).getByText("Rien dépensé")).toBeTruthy();
    expect(carte("Camp d").textContent).not.toContain("échec");
    cleanup();
    seule(
      camp("e", "draft"),
      new Map([["e", { depenseUsd: 1.5, echecs: 0, bloques: 0, annules: 0, aRelire: 0 }]]),
    );
    expect(carte("Camp e").textContent).toContain("Dépensé : 1,50 $");
  });

  it("statistiques en panne : c'est écrit, jamais des zéros", () => {
    seule(camp("r", "running"), null);
    const c = carte("Camp r");
    expect(within(c).getByText("Chiffres indisponibles pour le moment")).toBeTruthy();
    expect(c.textContent).not.toContain("Dépensé");
  });

  it("« Voir les résultats » : filtré par campagne, terminées et cartes avec des articles publiés", () => {
    seule(camp("r", "running"));
    expect(screen.getByRole("link", { name: /Voir les résultats/ }).getAttribute("href")).toBe(
      `/fr/${P}/contenus/publies?campagne=r`,
    );
    expect(screen.getByRole("link", { name: /Ouvrir la campagne/ })).toBeTruthy();
    cleanup();
    seule({ ...camp("n", "running"), publishedCount: 0 });
    expect(screen.queryByRole("link", { name: /Voir les résultats/ })).toBeNull();
    cleanup();
    seule({ ...camp("t", "completed"), publishedCount: 0 });
    expect(screen.getByRole("link", { name: /Voir les résultats/ })).toBeTruthy();
  });

  it("affiche les quatre titres h2 dans l'ordre, et la barre", () => {
    rendre(true);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "En cours",
      "À venir",
      "Brouillons",
      "Terminées",
    ]);
    expect(screen.getByRole("heading", { level: 2, name: "En cours" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "À venir" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Terminées" })).toBeTruthy();
    const barre = screen.getAllByRole("progressbar")[0] as HTMLElement;
    expect(barre.getAttribute("aria-valuenow")).toBe("4");
    expect(barre.getAttribute("aria-valuemax")).toBe("10");
    expect(screen.getAllByText("4 / 10 articles").length).toBe(TOUTES.length);
  });

  it("boutons selon le statut : pause seulement en cours, reprise seulement en pause", () => {
    rendre(true);
    expect(screen.getAllByRole("button", { name: /Mettre en pause/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /Reprendre/ })).toHaveLength(1);
  });

  it("aucun bouton d'écriture pour un rôle sans écriture, mais « Ouvrir » reste", () => {
    rendre(false);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("link", { name: /Lancer/ })).toBeNull();
    // Une carte « Ouvrir » par campagne, terminées comprises (sinon plus de désarchivage).
    expect(screen.getAllByRole("link", { name: /Ouvrir la campagne/ })).toHaveLength(7);
  });

  it("en pause : « Reprendre » reste, plus un lien « Voir le coût de la reprise »", () => {
    rendre(true);
    const lien = screen.getByRole("link", { name: /Voir le coût de la reprise/ });
    expect(lien.getAttribute("href")).toContain("?lancer=p#lancer");
  });

  it("lecteur sans droit : ni « Lancer » ni coût de la reprise", () => {
    rendre(false);
    expect(screen.queryByRole("link", { name: /Voir le coût/ })).toBeNull();
  });

  it("« Ouvrir » vise la fiche existante avec le préfixe reçu", () => {
    rendre(true);
    const lien = screen.getByRole("link", { name: /Ouvrir la campagne Camp r/ });
    expect(lien.getAttribute("href")).toBe(`/fr/${P}/contenus/campagnes/r`);
  });

  it("le formulaire envoie l'id de la campagne", () => {
    const { container } = rendre(true);
    const forme = within(
      screen.getByRole("button", { name: /Mettre en pause Camp r/ }).closest("form") as HTMLElement,
    );
    void forme;
    const f = screen
      .getByRole("button", { name: /Reprendre Camp p/ })
      .closest("form") as HTMLFormElement;
    const donnees = new FormData(f);
    expect(donnees.get("id")).toBe("p");
    expect(donnees.has("adminPrefix")).toBe(false);
    expect(container.querySelectorAll("form")).toHaveLength(2);
  });
});

describe("actions serveur", () => {
  beforeEach(() => {
    pause.mockReset().mockResolvedValue({ ok: true });
    reprise.mockReset().mockResolvedValue({ ok: true });
    revalidatePath.mockReset();
    rafraichirCompteurs.mockReset();
    role.mockReset();
  });
  function formulaire(id: string) {
    const f = new FormData();
    f.set("id", id);
    return f;
  }
  async function destination(p: Promise<void>): Promise<string> {
    try {
      await p;
    } catch (e) {
      return (e as Error).message.replace("NEXT_REDIRECT:", "");
    }
    return "";
  }

  it("pause : appelle pauseCampaign, rafraîchit page (préfixe serveur) et pastilles", async () => {
    role.mockReturnValue("admin");
    const vers = await destination(mettreEnPause(formulaire("abc")));
    expect(pause).toHaveBeenCalledWith("abc");
    expect(revalidatePath).toHaveBeenCalledWith("/fr/pfx-essai/contenus/campagnes");
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(1);
    expect(vers).toBe("/fr/pfx-essai/contenus/campagnes");
  });

  it("reprise : appelle resumeCampaign", async () => {
    role.mockReturnValue("super_admin");
    await destination(reprendre(formulaire("abc")));
    expect(reprise).toHaveBeenCalledWith("abc");
  });

  it("reprise avec une dépense à confirmer : renvoi vers le récapitulatif", async () => {
    role.mockReturnValue("admin");
    reprise.mockResolvedValue({ ok: false, message: "x", confirmation: { montants: "1" } });
    expect(await destination(reprendre(formulaire("abc")))).toBe(
      "/fr/pfx-essai/contenus/campagnes?lancer=abc#lancer",
    );
  });

  it("refus de l'action (ok:false) : le message revient dans ?erreur=", async () => {
    role.mockReturnValue("admin");
    pause.mockResolvedValue({ ok: false, message: "Cette campagne n'est pas en cours." });
    const vers = await destination(mettreEnPause(formulaire("abc")));
    expect(vers).toBe(
      "/fr/pfx-essai/contenus/campagnes?erreur=Cette+campagne+n%27est+pas+en+cours.",
    );
  });

  it("erreur levée : un message lisible revient aussi", async () => {
    role.mockReturnValue("admin");
    reprise.mockRejectedValue(new Error("boom"));
    const vers = await destination(reprendre(formulaire("abc")));
    expect(vers).toContain("?erreur=");
  });

  it("rôle sans écriture : rien n'est appelé, aucune redirection", async () => {
    role.mockReturnValue("lecteur");
    const vers = await destination(mettreEnPause(formulaire("abc")));
    expect(pause).not.toHaveBeenCalled();
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
    expect(vers).toBe("");
  });
});

describe("page", () => {
  // La page lit l'heure réelle : sans date figée, « début le 28/12 » devient « dans le passé ».
  // Seule la date est figée, les minuteries restent réelles.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-28T10:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const params = Promise.resolve({ adminPrefix: "pfx-essai" });

  it("« + Nouvelle campagne » ouvre le panneau de la même page, un seul h1, panneau fermé par défaut", async () => {
    role.mockReturnValue("admin");
    render(await PageCampagnes({ params }));
    // Le lien de l'en-tête ouvre le panneau.
    const lien = screen.getAllByRole("link", { name: "+ Nouvelle campagne" })[0]!;
    expect(lien.getAttribute("href")).toBe("/fr/pfx-essai/contenus/campagnes?nouvelle=1#nouvelle");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "Nouvelle campagne" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Récapitulatif" })).toBeNull();
    expect(document.getElementById("nouvelle")).toBeTruthy();
  });

  it("?nouvelle=1 : le formulaire sans récapitulatif ; Actualités = information avec lien Réglages", async () => {
    role.mockReturnValue("admin");
    render(await PageCampagnes({ params, searchParams: Promise.resolve({ nouvelle: "1" }) }));
    expect(screen.getByRole("heading", { name: "Nouvelle campagne" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Récapitulatif" })).toBeNull();
    expect(screen.getByLabelText(/Nombre d'articles/)).toHaveProperty("value", "20");
    expect(screen.getByLabelText("Guides")).toHaveProperty("checked", true);
    expect(screen.getByLabelText("Villes")).toHaveProperty("checked", false);
    expect(screen.queryByLabelText("Actualités")).toBeNull();
    const reglages = screen.getByRole("link", { name: "Réglages" });
    expect(reglages.getAttribute("href")).toBe("/fr/pfx-essai/contenus/reglages");
    const forme = screen.getByRole("button", { name: "Voir le récapitulatif" }).closest("form");
    expect(forme?.getAttribute("method")).toBe("get");
  });

  it("début trop lointain : refusé et écrit, jamais corrigé en silence", async () => {
    role.mockReturnValue("admin");
    relecture.mockReturnValue(true);
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "secteur:btp_immobilier",
          famille: "guides",
          nombre: "20",
          rythme: "1",
          debut: "2099-01-01",
        }),
      }),
    );
    // Début trop lointain : refusé, jamais corrigé en silence.
    expect(screen.getByRole("alert").textContent).toContain("365 prochains jours");
  });

  it("récapitulatif calculé : 20 guides, environ 30 $ (au plus 60 $), relecture, boutons", async () => {
    role.mockReturnValue("admin");
    relecture.mockReturnValue(true);
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "secteur:btp_immobilier",
          famille: "guides",
          nombre: "20",
          rythme: "1",
          debut: "2026-12-28",
        }),
      }),
    );
    expect(screen.getByRole("heading", { name: "Récapitulatif" })).toBeTruthy();
    expect(screen.getByText(/20 articles · 20 guides \(1 campagne\)/)).toBeTruthy();
    // Deux libellés distincts : « Coût estimé » (n × 1,5 $) et « Maximum possible » (n × 3 $).
    expect(screen.getByText("Coût estimé").nextElementSibling?.textContent).toContain("30 $");
    expect(screen.getByText("Maximum possible").nextElementSibling?.textContent).toContain("60 $");
    expect(screen.getByText(/Rien n'est publié sans votre approbation/)).toBeTruthy();
    expect(screen.queryByText(/Publication automatique possible/)).toBeNull();
    expect(screen.getByRole("button", { name: "Lancer la campagne" })).toBeTruthy();
    // Champs de contrôle : rythme affiché et jeton à usage unique, dans chaque formulaire.
    const maxima = [...document.querySelectorAll('input[name="maxAffiche"]')];
    expect(maxima.map((i) => i.getAttribute("value"))).toEqual(["60", "60", "60"]);
    const rythmes = document.querySelectorAll('input[name="rythmeAffiche"]');
    expect(rythmes.length).toBe(3);
    expect(rythmes[0]!.getAttribute("value")).toBe("1");
    const relus = [...document.querySelectorAll('input[name="relectureAffiche"]')];
    expect(relus.map((i) => i.getAttribute("value"))).toEqual(["1", "1", "1"]);
    const jetons = [...document.querySelectorAll('input[name="jeton"]')].map((i) =>
      i.getAttribute("value"),
    );
    expect(jetons.length).toBe(3);
    expect(new Set(jetons).size).toBe(1);
    expect(jetons[0]!.length).toBeGreaterThanOrEqual(16);
    expect(screen.getByRole("button", { name: "Garder en brouillon" })).toBeTruthy();
    const modifier = screen.getByRole("link", { name: "Modifier" }).getAttribute("href") ?? "";
    expect(modifier).toContain("nouvelle=1");
    expect(modifier).toContain("theme=secteur%3Abtp_immobilier");
    expect(modifier.endsWith("#nouvelle")).toBe(true);
  });

  it("la mention de relecture disparaît quand la relecture n'est plus obligatoire", async () => {
    role.mockReturnValue("admin");
    relecture.mockReturnValue(false);
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "activite:audits",
          famille: "guides",
          debut: "2026-12-28",
        }),
      }),
    );
    expect(screen.queryByText(/Rien n'est publié sans votre approbation/)).toBeNull();
    // Relecture non obligatoire : l'alerte visible « publication automatique possible ».
    expect(screen.getByText(/Publication automatique possible/)).toBeTruthy();
    expect(
      screen.getAllByRole("alert").some((a) => a.textContent?.includes("Publication automatique")),
    ).toBe(true);
    relecture.mockReturnValue(true);
  });

  it.each(["secretaire", "responsable_qualite"])(
    "M7 : %s ne voit pas les campagnes : message, ni récapitulatif ni bouton",
    async (r) => {
      role.mockReturnValue(r);
      render(
        await PageCampagnes({
          params,
          searchParams: Promise.resolve({
            nouvelle: "1",
            recap: "1",
            theme: "activite:audits",
            famille: "guides",
            debut: "2026-12-28",
          }),
        }),
      );
      expect(screen.getByText("Votre accès ne permet pas de voir les campagnes.")).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "Récapitulatif" })).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  it("M8 : ?lancer= et erreur= sur un plan non lançable : l'erreur reste affichée", async () => {
    role.mockReturnValue("admin");
    lancement.mockResolvedValue({ ok: false, message: "Plafond épuisé." });
    const { container } = render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          lancer: "cabc0000000000000000000001",
          erreur: "Les chiffres ont changé.",
        }),
      }),
    );
    expect(container.textContent).toContain("Action non faite. Les chiffres ont changé.");
    expect(container.textContent).toContain("Lancement impossible. Plafond épuisé.");
  });

  it("rôle sans écriture : récapitulatif sans bouton de lancement", async () => {
    role.mockReturnValue("lecteur");
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "activite:audits",
          famille: "guides",
          debut: "2026-12-28",
        }),
      }),
    );
    expect(screen.queryByRole("button", { name: "Lancer la campagne" })).toBeNull();
  });

  it("thème manquant : l'erreur est écrite, pas de récapitulatif", async () => {
    role.mockReturnValue("admin");
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({ nouvelle: "1", recap: "1", famille: "guides" }),
      }),
    );
    expect(screen.getByRole("alert").textContent).toContain("Choisissez un thème");
    expect(screen.queryByRole("heading", { name: "Récapitulatif" })).toBeNull();
  });

  it("Journée IA : la liste des sujets est montrée, l'erreur est dans la section visée", async () => {
    role.mockReturnValue("admin");
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "offre:journee-ia",
          famille: "guides",
          debut: "2026-12-28",
          erreur: "Refus d'essai.",
        }),
      }),
    );
    expect(screen.getByRole("heading", { name: "Vos sujets" })).toBeTruthy();
    expect(document.getElementById("nouvelle")!.textContent).toContain("Refus d'essai.");
  });

  it("après un refus : la page rend les titres tapés, et le formulaire les fait suivre", async () => {
    role.mockReturnValue("admin");
    saisies.set("f156:saisie:u1:nouvelle", "Mon titre tapé avant le refus");
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          nouvelle: "1",
          recap: "1",
          theme: "offre:journee-ia",
          famille: "guides",
          debut: "2026-12-28",
          saisie: "1",
        }),
      }),
    );
    expect(screen.getByLabelText("Sujets des articles, un titre par ligne")).toHaveProperty(
      "value",
      "Mon titre tapé avant le refus",
    );
    expect(document.querySelector('input[name="saisie"]')).toBeTruthy();
    saisies.clear();
  });

  it.each([
    ["1", "Redis"],
    ["navigateur", "témoin, Redis en panne"],
  ])("après un refus au lancement : les titres tapés reviennent (%s, %s)", async (garde) => {
    role.mockReturnValue("admin");
    const id = "cabc0000000000000000000001";
    const tape = "Mon titre tapé avant le refus au lancement";
    if (garde === "1") saisies.set(`f156:saisie:u1:${id}`, tape);
    else await garderSaisieNavigateur("u1", id, tape);
    lancement.mockResolvedValueOnce({
      ok: false,
      message: "Refus d'essai.",
      titres: {
        id,
        titres: ["Le titre enregistré"],
        problemes: [],
        modifiable: true,
        coutEstimeUsd: 2,
      },
    });
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({ lancer: id, saisie: garde }),
      }),
    );
    expect(screen.getByLabelText("Sujets des articles, un titre par ligne")).toHaveProperty(
      "value",
      tape,
    );
    saisies.clear();
    temoins.clear();
  });

  it("rôle qui ne peut pas lire les campagnes : un message, pas une page d'erreur", async () => {
    role.mockReturnValue("reader");
    liste.mockClear();
    render(await PageCampagnes({ params }));
    expect(screen.getByText("Votre accès ne permet pas de voir les campagnes.")).toBeTruthy();
    expect(liste).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "+ Nouvelle campagne" })).toBeNull();
  });

  it("campagnes archivées : groupe replié « Archivées », avec « Ouvrir »", async () => {
    role.mockReturnValue("admin");
    archivees.mockReturnValueOnce({ rows: [camp("vieille", "completed")] });
    const { container } = render(await PageCampagnes({ params }));
    const bloc = container.querySelector("details.cc-camp-archives") as HTMLDetailsElement;
    expect(bloc.open).toBe(false);
    expect(bloc.querySelector("summary")!.textContent).toBe("Archivées (1)");
    expect(bloc.querySelector("a")!.getAttribute("href")).toMatch(
      /\/contenus\/campagnes\/vieille$/,
    );
    expect(bloc.querySelector("a")!.textContent).toContain("Ouvrir");
  });

  it("archivées illisibles : « indisponible », le reste de la page s'affiche", async () => {
    role.mockReturnValue("admin");
    archivees.mockImplementationOnce(() => {
      throw new Error("base coupée");
    });
    render(await PageCampagnes({ params }));
    expect(screen.getByText("Campagnes archivées : indisponible.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /En cours/ })).toBeTruthy();
  });

  it("toute autre panne de lecture remonte", async () => {
    role.mockReturnValue("admin");
    liste.mockImplementationOnce(() => {
      throw new Error("base coupée");
    });
    await expect(PageCampagnes({ params })).rejects.toThrow("base coupée");
  });

  it("?lancer= : « Fait » est dit dans la section visée", async () => {
    role.mockReturnValue("admin");
    lancement.mockResolvedValue({ ok: false, message: "Plafond épuisé." });
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({
          lancer: "cabc0000000000000000000001",
          fait: "Titres enregistrés.",
        }),
      }),
    );
    expect(document.getElementById("lancer")!.textContent).toContain("Titres enregistrés.");
  });

  it("affiche le message d'erreur reçu et la note sur la pastille", async () => {
    role.mockReturnValue("admin");
    render(
      await PageCampagnes({
        params,
        searchParams: Promise.resolve({ erreur: "Rien n'a été mis en pause." }),
      }),
    );
    expect(screen.getByRole("alert").textContent).toContain("Rien n'a été mis en pause.");
  });
});
