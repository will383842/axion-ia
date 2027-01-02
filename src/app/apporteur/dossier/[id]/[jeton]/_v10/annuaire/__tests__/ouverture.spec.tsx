// « Trouver » s'ouvre déjà rempli : « Près de chez vous », par la vraie lecture (mêmes plafonds, même
// mémoire), sans rien écrire en base. CRM, base et mémoire simulés ; données inventées.
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  ecritures: [] as string[],
  fiche: vi.fn(async () => undefined),
  jourPlein: false,
  valeurs: new Map<string, string>(),
  debits: [] as string[],
  adresse: "1 rue Test, 38000 Grenoble" as string | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.cookies.has(n) ? { value: h.cookies.get(n)! } : undefined),
    set: (n: string, v: string) => h.cookies.set(n, v),
  }),
}));
// Toute méthode autre qu'une lecture est notée : à l'ouverture, la liste doit rester vide.
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_, modele: string) =>
        new Proxy(
          {},
          {
            get: (_, methode: string) => async () => {
              if (!/^(find|count|aggregate|groupBy)/.test(methode))
                h.ecritures.push(`${modele}.${methode}`);
              return { statut: "signe" };
            },
          },
        ),
    },
  ),
}));
vi.mock("@/features/apporteurs-reseau/verifier-disponibilite", () => ({
  DUREE_REPONSE_MS: 0,
  aDureeFixe: (_: number, f: () => unknown) => f(),
  verifierDisponibilite: async () => "disponible",
}));
vi.mock("@/features/apporteurs-reseau/verifications-enregistrees", () => ({
  enregistrerFicheOuverte: h.fiche,
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async () => true,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string) => {
    h.debits.push(cle);
    return h.jourPlein && cle.includes(":jour:")
      ? { allowed: false, panne: false }
      : { allowed: true, panne: false };
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    zrem: async () => 0,
    pipeline: () => {
      const ops: (() => unknown)[] = [];
      return {
        zremrangebyscore: () => ops.push(() => 0),
        zadd: () => ops.push(() => 1),
        zcard: () => ops.push(() => 1),
        pexpire: () => ops.push(() => 1),
        set: (c: string, v: string) =>
          ops.push(() => (h.valeurs.has(c) ? null : (h.valeurs.set(c, v), "OK"))),
        get: (c: string) => ops.push(() => h.valeurs.get(c) ?? null),
        exec: async () => ops.map((op) => [null, op()]),
      };
    },
  },
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

import { viderMemoireAnnuaire } from "@/features/apporteurs-reseau/annuaire/lecture";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { chercherEntreprisesAction } from "../actions";
import { VueTrouver } from "../VueTrouver";

vi.mock("../acces", () => ({ accesParLien: async () => ({ id: "a1" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`> ${url}`);
  },
  notFound: () => {
    throw new Error("404");
  },
}));

const contrat = JSON.parse(
  readFileSync(path.resolve("docs/contrats/espace-apporteur-v1.json"), "utf8"),
) as { exemples: { titre: string; corps: Record<string, unknown> }[] };
const RESULTAT = contrat.exemples.find((e) => e.titre === "Résultat")!.corps;
let crm = vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify(RESULTAT)));

const vue = async (jeton = "jeton-a") =>
  renderToStaticMarkup(
    await VueTrouver({
      dossier: { id: "a1", statut: "signe", prenom: "Alix", adresse: h.adresse } as never,
      jeton,
      contexte: { mode: "apporteur", id: "a1", jeton, base: `/apporteur/dossier/a1/${jeton}` },
      recherche: null,
      fiche: null,
    }),
  );
const texte = (x: string) =>
  x
    .replace(/<option[\s\S]*?<\/option>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  h.cookies.clear();
  h.ecritures.length = 0;
  h.debits.length = 0;
  h.valeurs.clear();
  h.fiche.mockClear();
  h.jourPlein = false;
  h.adresse = "1 rue Test, 38000 Grenoble";
  viderMemoireAnnuaire();
  crm = vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify(RESULTAT)));
  vi.stubGlobal("fetch", crm);
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("CRM_ESPACE_URL", "https://crm.exemple.test");
  vi.stubEnv("CRM_ESPACE_KID", "essai-1");
  vi.stubEnv("CRM_ESPACE_SECRET", "secret-d-essai-".repeat(3));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const corpsEnvoye = (n: number) =>
  JSON.parse((crm.mock.calls[n]![1] as RequestInit).body as string);

describe("à l'ouverture", () => {
  it("« Près de chez vous » : la première page de son département, une seule lecture", async () => {
    const html = await vue();
    expect(texte(html)).toContain("Près de chez vous");
    expect(texte(html)).toContain("Voir la fiche");
    expect(crm).toHaveBeenCalledTimes(1);
    expect(corpsEnvoye(0)).toEqual({
      departement_reference: "38",
      filtres: { departements: ["38"] },
      tri: "proximite",
      page: 1,
    });
    expect(html).toMatch(/<option value="38" selected="">/);
  });

  it("mêmes plafonds et même mémoire que « Chercher »", async () => {
    await vue();
    expect(h.debits.map((c) => c.split(":")[1])).toEqual(["debit", "jour"]);
    await vue();
    expect(crm).toHaveBeenCalledTimes(1);
  });

  it("rien d'écrit en base, aucune vérification enregistrée", async () => {
    await vue();
    expect(h.ecritures).toEqual([]);
    expect(h.fiche).not.toHaveBeenCalled();
  });

  it("plafond atteint : la phrase, aucun appel, la recherche reste", async () => {
    h.jourPlein = true;
    const t = texte(await vue());
    expect(t).toContain("Réessayez demain.");
    expect(t).toContain("Chercher");
    expect(crm).not.toHaveBeenCalled();
  });

  it("CRM muet : le message actuel, la recherche reste", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    const t = texte(await vue());
    expect(t).toContain("L'annuaire ne répond pas pour le moment. Réessayez plus tard.");
    expect(t).toContain("Chercher");
    expect(t).not.toContain("CRM");
  });

  it("département inconnu : la question « Où ? » et rien d'autre, rien n'est lu", async () => {
    h.adresse = null;
    const t = texte(await vue());
    expect(t).toContain("Où ?");
    expect(t).not.toContain("Près de chez vous Voir");
    expect(t).not.toContain("Voir la fiche");
    expect(crm).not.toHaveBeenCalled();
    expect(h.debits).toEqual([]);
  });

  it("« voir comme lui » : ses demandes du jour ne sont pas usées", async () => {
    await vue(JETON_EMPRUNT);
    expect(crm).not.toHaveBeenCalled();
    expect(h.debits).toEqual([]);
  });

  it("un filtre posté à la main ne part pas au CRM", async () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ departement: "38", metier: "garages", taille: "petite" }))
      fd.set(k, v);
    await expect(chercherEntreprisesAction(fd)).rejects.toThrow("> ");
    expect([...h.cookies.values()].join()).not.toMatch(/garages|petite/);
  });
});
