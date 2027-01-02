// Lot D (I5) : la page « Challenge » dit ce que les règlements disent, et rien d'autre. Données INVENTÉES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({ liste: vi.fn(), unique: vi.fn(), periode: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { challengeApporteur: { findMany: m.liste, findUnique: m.unique } },
}));
vi.mock("@/features/apporteurs-reseau/challenge-periode-personne", () => ({
  periodeDeLaPersonne: m.periode,
}));

import { commissionJourneeIaCents, euros } from "@/features/apporteurs-reseau/regles";
import { PRIX_REFERENCE_JOURNEE_IA_CENTS } from "@/features/apporteurs-reseau/regles";

import { lireSuiteDePremiersPas } from "../../_vues/VueChallenge";
import { ReglementTexte } from "../../challenge/reglement/ReglementTexte";
import { VueChallengeV10 } from "../VueChallengeV10";
import { CeQueVousTouchez } from "../challenge/CeQueVousTouchez";
import { exemplesDeGains } from "../challenge/lecture-gains-presentation";
import type { ChallengeVu } from "../challenge/lecture";
import { PresenterUnContact } from "../challenge/PresenterUnContact";
import { BASE, DECEMBRE, ecran, ligne, vu } from "./demo/jeux-challenge";

const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("le challenge suivant", () => {
  it("ne contredit plus « En cours » : « Le challenge suivant commence le … »", async () => {
    m.liste
      .mockResolvedValueOnce([
        {
          id: "r",
          titre: "Réservé inventé",
          reserveApresId: "pp",
          statut: "publie",
          suspenduLe: null,
          finLe: new Date("2031-12-31T00:00:00Z"),
        },
      ])
      .mockResolvedValueOnce([]);
    m.periode.mockImplementation(async (id: string) =>
      id === "pp"
        ? { debutLe: "2031-01-01", finLe: "2031-03-01" }
        : { debutLe: "2031-03-02", finLe: "2031-12-31" },
    );
    m.unique.mockResolvedValue({ dureeIndividuelleJours: 60 });
    const suite = await lireSuiteDePremiersPas("a", new Date("2031-01-10T10:00:00Z"));
    expect(suite?.phrases[0]).toBe("Le challenge suivant commence le 2 mars 2031.");
  });
});

describe("une même Journée dans deux challenges", () => {
  const defi = (id: string, vue: object = {}, p: Partial<ChallengeVu> = {}) =>
    vu({
      vue: { ...DECEMBRE, id, titre: `Défi ${id}`, cumulAuReglement: true, ...vue },
      ...p,
    });
  const page = (...c: ChallengeVu[]) => texte(renderToStaticMarkup(ecran({ c, affiche: null })));
  const CUMUL = "Les primes de ces challenges se cumulent.";

  it("les deux règlements disent le cumul : la phrase en tête", () => {
    const t = page(defi("a"), defi("b"));
    expect(t).toContain(CUMUL);
    expect(t.indexOf(CUMUL)).toBeLessThan(t.indexOf("Défi a"));
  });

  it.each([
    ["un règlement muet", [defi("a"), defi("b", { cumulAuReglement: undefined })]],
    ["un non-cumul", [defi("a"), defi("b", { nonCumulAuReglement: true })]],
    ["un seul challenge", [defi("a")]],
    ["le second est terminé", [defi("a"), defi("b", {}, { moment: "fini" })]],
    ["le second est suspendu", [defi("a"), defi("b", { suspendu: true })]],
  ])("%s : aucune phrase", (_n, c) => {
    expect(page(...c)).not.toContain(CUMUL);
  });

  it("prime du mois comprise : dit le mois, jamais le cumul", () => {
    const t = page(
      defi("a"),
      defi(
        "b",
        {},
        {
          avancement: ligne({
            primeComprise: {
              mois: "octobre 2031",
              rangsVises: [2],
              attente: false,
              jusquAu: "2031-12-01",
            } as never,
          }),
        },
      ),
    );
    expect(t).toContain("Des niveaux de « Défi b » comprennent la prime d'octobre.");
    expect(t).not.toContain(CUMUL);
  });

  it("réservé à ceux qui ont fini Premiers pas : les jours de Premiers pas n'y comptent pas", () => {
    const t = page(defi("a"), defi("b", { reserve: true }));
    expect(t).toContain(
      "Une Journée facturée pendant vos jours de Premiers pas ne compte pas pour « Défi b ».",
    );
    expect(t).not.toContain(CUMUL);
  });
});

describe("l'exemple de la part de 10 %", () => {
  it("en deux temps : sa commission, puis votre part", () => {
    const exemples = exemplesDeGains(null);
    const commission = commissionJourneeIaCents(PRIX_REFERENCE_JOURNEE_IA_CENTS, 1);
    expect(exemples[0]!.commissionCents).toBe(commission);
    const t = texte(
      renderToStaticMarkup(
        <CeQueVousTouchez
          gains={{
            offre: null,
            exemples,
            pourMoi: null,
            estPresente: false,
            contratCouvre: true,
            primePresente: null,
            primesParrain: [],
          }}
          hrefReessayer="/r"
          hrefReglement={null}
        />,
      ),
    );
    const dire = (c: number) => euros(c).replace(/[\u00a0\u202f]/g, " ");
    expect(t).toContain(`1 Journée payée : sa commission ${dire(commission)} HT`);
    expect(t).toContain(`votre part de 10 % : ${dire(exemples[0]!.partCents)} HT`);
  });
});

describe("« Présenter un contact » replié", () => {
  const rendu = (p: Parameters<typeof PresenterUnContact>[0]) =>
    renderToStaticMarkup(<PresenterUnContact {...p} />);

  it("fermé par défaut, le titre reste visible, tout est dedans", () => {
    const html = rendu({ lien: "https://exemple.invalid/x", carte: null, presentes: [] });
    expect(html).toMatch(/<details(?![^>]*\bopen\b)[^>]*>\s*<summary[\s\S]*Présenter un contact/);
    expect(html.indexOf("Votre lien personnel")).toBeGreaterThan(html.indexOf("</summary>"));
  });

  it("lecture en panne : rien n'est caché", () => {
    expect(rendu({ erreur: true, hrefReessayer: "/r" })).not.toContain("<details");
  });
});

describe("le règlement à l'écran (C9)", () => {
  const TEXTE = [
    "Une prime à trois niveaux, de 30 € à 120 € en tout, aux conditions ci-dessous.",
    "Participation libre et gratuite, sans inscription.",
    "Qui participe : tous les apporteurs sous contrat.",
    "Combien : le montant dépend du nombre.\n- à partir de 1 Journée IA : 30 € HT",
  ].join("\n\n");

  it("débuts de paragraphes en gras, texte inchangé au caractère près", () => {
    const html = renderToStaticMarkup(<ReglementTexte texte={TEXTE} />);
    const gras = [...html.matchAll(/<strong>([^<]*)<\/strong>/g)].map((x) => x[1]);
    expect(gras).toEqual([
      "Une prime à trois niveaux",
      "Participation libre et gratuite",
      "Qui participe :",
      "Combien :",
    ]);
    expect(html.replace(/<\/?strong>/g, "")).toBe(TEXTE);
  });

  it("un paragraphe sans coupure courte reste tel quel", () => {
    const long = `${"mot ".repeat(40)}fin`;
    expect(renderToStaticMarkup(<ReglementTexte texte={long} />)).toBe(long);
  });
});

describe("le lien vers les règlements passés", () => {
  const vue = (reglementsPasses: boolean) =>
    renderToStaticMarkup(
      <VueChallengeV10
        contexte={{ mode: "apporteur", id: "a", jeton: "j", base: BASE }}
        base={BASE}
        affiche={null}
        challenges={null}
        aAccepter={[]}
        reglementsPasses={reglementsPasses}
      />,
    );

  it("caché quand la liste est vide, montré sinon", () => {
    expect(vue(false)).not.toContain("/challenge/reglements");
    expect(vue(true)).toContain(`${BASE}/challenge/reglements`);
  });
});
