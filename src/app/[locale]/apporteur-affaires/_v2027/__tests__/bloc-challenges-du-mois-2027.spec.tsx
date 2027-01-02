/**
 * Bloc « Challenges du mois » de `/fr/apporteur-affaires` : absent si la liste est vide ; sinon titre, dates et TOUTES
 * les conditions, JAMAIS un montant de prime ; composant serveur, aucun module client atteint.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { atteints, estClient } from "../../../../../../tests/unit/refonte/outils/imports";
import type { ChallengePublic } from "@/features/apporteurs-reseau/challenge-public";

const lire = vi.hoisted(() => vi.fn());
const pas = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/challenge-public", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/challenge-public")>()),
  lireChallengesPublics: lire,
  lirePremiersPasPublic: pas,
}));
const guide = vi.hoisted(() => ({ ouverte: false, panne: false }));
vi.mock("@/features/pages-apporteurs/vagues/etat-effectif", () => ({
  etatPourSujet: async () => {
    if (guide.panne) throw new Error("base en panne");
    return {};
  },
}));
vi.mock("@/features/pages-apporteurs/publication", () => ({
  pageOuverteParSlug: async () => (guide.ouverte ? {} : null),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";

import { PageAnnexeApporteurs2027 } from "../../../devenir-commercial-ia/_v2027/PageAnnexe";
import { BlocChallengesDuMois } from "../BlocChallengesDuMois";

const RACINE = resolve(__dirname, "../../../../../..");
const BLOC = resolve(__dirname, "../BlocChallengesDuMois.tsx");

const MARS: ChallengePublic = {
  titre: "Le challenge de mars",
  premierJour: "2027-03-01",
  dernierJour: "2027-03-31",
  conditions: ["Condition une de mars.", "Condition deux de mars.", "Condition trois de mars."],
};
const HIVER: ChallengePublic = {
  titre: "Le challenge d’hiver",
  premierJour: "2026-12-15",
  dernierJour: "2027-03-15",
  conditions: ["Condition propre à l’hiver."],
};

const Mesure = () => null;
const rendre = async () => renderToStaticMarkup(await BlocChallengesDuMois());
const docDe = (html: string) => new DOMParser().parseFromString(html, "text/html");
const texte = (n: Element) => (n.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
const SOMME = /\d\s*(?:€|HT\b)/;
const PRIME =
  "Une prime s’ajoute à la commission, selon le règlement du challenge, seulement pour des Journées IA payées en entier.";

beforeEach(() => {
  lire.mockReset();
  pas.mockReset();
  pas.mockResolvedValue(null);
  guide.ouverte = false;
  guide.panne = false;
});

const PREMIERS_PAS = { titre: "Premiers pas", dureeJours: 100 };
const PHRASE =
  "Pendant vos 100 premiers jours : Premiers pas, pour vos premières Journées IA payées. Ensuite : des challenges différents dans l’année, chacun avec son règlement.";

describe("« Premiers pas » dans le bloc", () => {
  it("ouvert, aucun challenge du mois : le bloc, la phrase, aucun « € »", async () => {
    lire.mockResolvedValue([]);
    pas.mockResolvedValue(PREMIERS_PAS);
    const doc = docDe(await rendre());
    expect(doc.querySelector("h2")?.textContent).toBe("Des primes en plus");
    expect(texte(doc.body)).toContain(PHRASE);
    expect(texte(doc.body)).not.toContain("€");
    expect(doc.querySelectorAll("article")).toHaveLength(1);
  });

  it("les deux ouverts : les deux, sans montant, avec les conditions", async () => {
    lire.mockResolvedValue([MARS]);
    pas.mockResolvedValue(PREMIERS_PAS);
    const cartes = [...docDe(await rendre()).querySelectorAll("article")].map(texte);
    expect(cartes).toHaveLength(2);
    expect(cartes[0]).toContain(PHRASE);
    expect(cartes[0]).not.toContain("€");
    expect(cartes[1]).toContain(PRIME);
    expect(cartes[1]).not.toMatch(SOMME);
    for (const c of MARS.conditions) expect(cartes[1]).toContain(c);
  });
});

describe("bloc « Challenges du mois »", () => {
  it("liste vide : rien du tout, pas même un titre", async () => {
    lire.mockResolvedValue([]);
    expect(await BlocChallengesDuMois()).toBeNull();
    expect(await rendre()).toBe("");
  });

  it("chaque carte porte son titre, ses dates et toutes ses conditions, sans mélange", async () => {
    lire.mockResolvedValue([MARS, HIVER]);
    const doc = docDe(await rendre());
    expect(doc.querySelector("h2")?.textContent).toBe("Des primes en plus");
    const cartes = [...doc.querySelectorAll("article")];
    expect(cartes).toHaveLength(2);
    const [mars, hiver] = cartes.map(texte) as [string, string];

    expect(cartes[0]!.querySelector("h3")?.textContent).toBe(MARS.titre);
    expect(mars).toContain("Du 1er mars 2027 au 31 mars 2027");
    expect(mars).toContain(PRIME);
    expect(mars).not.toMatch(SOMME);
    expect(mars).not.toContain("À partir de");
    for (const c of MARS.conditions) expect(mars).toContain(c);
    expect(mars).not.toContain(HIVER.conditions[0]);

    expect(hiver).toContain("Du 15 décembre 2026 au 15 mars 2027");
    expect(hiver).not.toMatch(SOMME);
    expect(hiver).toContain(HIVER.conditions[0]);
  });

  it("un challenge sans condition n'est pas rendu", async () => {
    lire.mockResolvedValue([{ ...MARS, conditions: [] }]);
    expect(await rendre()).toBe("");
    lire.mockResolvedValue([{ ...MARS, conditions: [] }, HIVER]);
    const html = await rendre();
    expect(docDe(html).querySelectorAll("article")).toHaveLength(1);
    expect(html).not.toContain(MARS.titre);
  });

  it.each([
    ["50 € oublié dans une condition", { conditions: ["Une prime de 50 € en plus."] }],
    ["un montant HT dans une condition", { conditions: ["Au moins 999 HT."] }],
    ["un montant dans le titre", { titre: "Le challenge à 50\u00a0€" }],
  ])("%s : challenge non rendu, les autres restent", async (_n, plus) => {
    lire.mockResolvedValue([{ ...MARS, ...plus }]);
    expect(await rendre()).toBe("");
    lire.mockResolvedValue([{ ...MARS, ...plus }, HIVER]);
    const html = await rendre();
    expect(docDe(html).querySelectorAll("article")).toHaveLength(1);
    expect(texte(docDe(html).body)).not.toMatch(SOMME);
  });

  it.each(["Prime garantie", "Cadeau offert"])("titre « %s » : aucun article", async (titre) => {
    lire.mockResolvedValue([{ ...MARS, titre }]);
    expect(await rendre()).toBe("");
    lire.mockResolvedValue([{ ...MARS, titre }, HIVER]);
    const articles = docDe(await rendre()).querySelectorAll("article");
    expect(articles).toHaveLength(1);
    expect(articles[0]!.querySelector("h3")?.textContent).toBe(HIVER.titre);
  });

  it("aucun mot interdit, émoji ni tiret long ; seulement des classes de la page", async () => {
    lire.mockResolvedValue([MARS, HIVER]);
    const html = await rendre();
    const t = texte(docDe(html).body);
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/garanti|offert|—|–|\p{Extended_Pictographic}/iu);
    const css = ["pages/landing-apporteurs.css", "socle-2027.css"]
      .map((f) => readFileSync(resolve(RACINE, "public/refonte", f), "utf8"))
      .join("\n");
    const classes = [...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1]!.split(/\s+/));
    expect(classes.length).toBeGreaterThan(5);
    for (const c of new Set(classes)) expect(css, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`));
  });
});

describe("le lien vers la page des primes", () => {
  const LIEN =
    'a[href="/fr/devenir-commercial-ia/guide/primes-et-challenges-apporteur-d-affaires"]';

  it("page ouverte : affiché, avec ou sans challenge en cours", async () => {
    guide.ouverte = true;
    lire.mockResolvedValue([MARS]);
    const avec = docDe(await rendre());
    expect(avec.querySelector(`#challenges-du-mois ${LIEN}`)?.textContent).toBe(
      "Voir comment marchent les primes",
    );
    lire.mockResolvedValue([]);
    const sans = docDe(await rendre());
    expect(sans.querySelector(LIEN)).not.toBeNull();
    expect(sans.querySelector("#challenges-du-mois")).toBeNull();
    expect(sans.querySelectorAll("article, h2")).toHaveLength(0);
  });

  it.each(["fermée", "en panne"])("page %s : aucun lien", async (etat) => {
    guide.panne = etat === "en panne";
    lire.mockResolvedValue([]);
    expect(await rendre()).toBe("");
    lire.mockResolvedValue([MARS]);
    expect(docDe(await rendre()).querySelector(LIEN)).toBeNull();
  });
});

describe("branchement", () => {
  const page = async () =>
    renderToStaticMarkup(
      PageAnnexeApporteurs2027({
        locale: "fr",
        annexe: "facebook",
        Mesure,
        Coquille: TunnelFacebookShell,
        challenges: await BlocChallengesDuMois(),
      }),
    );

  it("la page montre le bloc juste après les primes, et rien quand la liste est vide", async () => {
    lire.mockResolvedValue([MARS]);
    const doc = docDe(await page());
    expect(doc.querySelector("#primes")?.nextElementSibling?.id).toBe("challenges-du-mois");
    lire.mockResolvedValue([]);
    const vide = docDe(await page());
    expect(vide.querySelector("#challenges-du-mois")).toBeNull();
    expect(vide.querySelector("#primes")?.nextElementSibling?.id).toBe("profils");
  });

  it("la route branche le bloc en import dynamique, dans la version 2027 seulement", () => {
    const src = sansCommentaires(readFileSync(resolve(__dirname, "../../page.tsx"), "utf8"));
    expect(src).toContain('await import("./_v2027/BlocChallengesDuMois")');
    expect(src).toContain("challenges: <BlocChallengesDuMois />");
    expect(src.match(/BlocChallengesDuMois \/>/g)).toHaveLength(1);
  });
});

describe("zéro JavaScript client", () => {
  it("aucun « use client » dans le bloc ni dans ce qu'il atteint", () => {
    expect(readFileSync(BLOC, "utf8")).not.toMatch(/["']use client["']/);
    const fichiers = [...atteints(RACINE, [BLOC])];
    expect(fichiers.some((f) => f.endsWith("challenge-public.ts"))).toBe(true);
    expect(fichiers.filter(estClient)).toEqual([]);
  });
});
