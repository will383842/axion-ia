/**
 * Bloc « Challenges du mois » de `/fr/apporteur-affaires` : absent si la liste est vide ; sinon titre, dates, paliers
 * et TOUTES les conditions dans la même carte que les montants ; composant serveur, aucun module client atteint.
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
vi.mock("@/features/apporteurs-reseau/challenge-public", () => ({
  lireChallengesPublics: lire,
  lirePremiersPasPublic: pas,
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
  paliers: [
    { seuil: 3, montantHtCents: 30_000 },
    { seuil: 7, montantHtCents: 123_450 },
  ],
  conditions: ["Condition une de mars.", "Condition deux de mars.", "Condition trois de mars."],
};
const HIVER: ChallengePublic = {
  titre: "Le challenge d’hiver",
  premierJour: "2026-12-15",
  dernierJour: "2027-03-15",
  paliers: [{ seuil: 1, montantHtCents: 200_000 }],
  conditions: ["Condition propre à l’hiver."],
};

const Mesure = () => null;
const rendre = async () => renderToStaticMarkup(await BlocChallengesDuMois());
const docDe = (html: string) => new DOMParser().parseFromString(html, "text/html");
const texte = (n: Element) => (n.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");

beforeEach(() => {
  lire.mockReset();
  pas.mockReset();
  pas.mockResolvedValue(null);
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

  it("les deux ouverts : les deux, montants du mois avec leurs conditions", async () => {
    lire.mockResolvedValue([MARS]);
    pas.mockResolvedValue(PREMIERS_PAS);
    const cartes = [...docDe(await rendre()).querySelectorAll("article")].map(texte);
    expect(cartes).toHaveLength(2);
    expect(cartes[0]).toContain(PHRASE);
    expect(cartes[0]).not.toContain("€");
    expect(cartes[1]).toContain("300 € HT");
    for (const c of MARS.conditions) expect(cartes[1]).toContain(c);
  });
});

describe("bloc « Challenges du mois »", () => {
  it("liste vide : rien du tout, pas même un titre", async () => {
    lire.mockResolvedValue([]);
    expect(await BlocChallengesDuMois()).toBeNull();
    expect(await rendre()).toBe("");
  });

  it("chaque carte porte son titre, ses dates, ses paliers et toutes ses conditions, sans mélange", async () => {
    lire.mockResolvedValue([MARS, HIVER]);
    const doc = docDe(await rendre());
    expect(doc.querySelector("h2")?.textContent).toBe("Des primes en plus");
    const cartes = [...doc.querySelectorAll("article")];
    expect(cartes).toHaveLength(2);
    const [mars, hiver] = cartes.map(texte) as [string, string];

    expect(cartes[0]!.querySelector("h3")?.textContent).toBe(MARS.titre);
    expect(mars).toContain("Du 1er mars 2027 au 31 mars 2027");
    expect(mars).toContain(
      "Montant fixe, versé selon le règlement du challenge, seulement pour des Journées IA payées en entier.",
    );
    expect(mars).toMatch(/300 € HT\s*À partir de 3 Journées IA, selon les conditions ci-dessous/);
    expect(mars).toMatch(
      /1 234,50 € HT\s*À partir de 7 Journées IA, selon les conditions ci-dessous/,
    );
    for (const c of MARS.conditions) expect(mars).toContain(c);
    expect(mars).not.toContain(HIVER.conditions[0]);

    expect(hiver).toContain("Du 15 décembre 2026 au 15 mars 2027");
    expect(hiver).toMatch(/2 000 € HT\s*À partir de 1 Journée IA, selon les conditions ci-dessous/);
    expect(hiver).toContain(HIVER.conditions[0]);
  });

  it("jamais un montant sans ses conditions : un challenge sans condition n'est pas rendu", async () => {
    lire.mockResolvedValue([{ ...MARS, conditions: [] }]);
    expect(await rendre()).toBe("");
    lire.mockResolvedValue([{ ...MARS, conditions: [] }, HIVER]);
    const html = await rendre();
    expect(docDe(html).querySelectorAll("article")).toHaveLength(1);
    expect(html).not.toContain("300");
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
    // Le garde vise « à partir de » devant un PRIX : seul le libellé exact du seuil, un nombre de Journées IA, en sort.
    const sansSeuil = t.replace(
      /À partir de \d+ Journées? IA, selon les conditions ci-dessous/g,
      "",
    );
    expect(sansSeuil).not.toBe(t);
    expect(trouverInterdits(sansSeuil)).toEqual([]);
    expect(t).not.toMatch(/garanti|offert|—|–|\p{Extended_Pictographic}/iu);
    const css = ["pages/landing-apporteurs.css", "socle-2027.css"]
      .map((f) => readFileSync(resolve(RACINE, "public/refonte", f), "utf8"))
      .join("\n");
    const classes = [...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1]!.split(/\s+/));
    expect(classes.length).toBeGreaterThan(5);
    for (const c of new Set(classes)) expect(css, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`));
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
