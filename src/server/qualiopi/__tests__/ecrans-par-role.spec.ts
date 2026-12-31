// @vitest-environment node
//
// Deux promesses, vérifiées en APPELANT les pages de la console sous chaque rôle :
//   1. un écran fermé à un rôle affiche un refus nommé, sans rien lire en base ;
//   2. le menu ne propose à un rôle que les écrans que la page lui ouvre.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  // Aucune page ne doit attendre un Redis : le contrat de build fournit un bouchon.
  process.env.REDIS_URL = "redis://stub.invalid:6379";
  process.env.BULLMQ_DISABLED = "true";
  return { role: "reader" as string | null, lectures: 0 };
});

vi.mock("@/auth", () => ({
  auth: async () => (h.role ? { user: { id: "u1", email: "a@exemple.test", role: h.role } } : null),
}));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
  permanentRedirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
  notFound: () => {
    throw new Error("NOTFOUND");
  },
  usePathname: () => "/",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  unstable_rethrow: () => {},
}));
// Base vide : chaque lecture répond « rien » et se compte.
vi.mock("@/lib/prisma", () => {
  const vide = (m: string): unknown =>
    m === "count"
      ? 0
      : /^(findMany|groupBy|\$queryRaw|\$queryRawUnsafe|\$transaction)$/.test(m)
        ? []
        : m === "aggregate"
          ? { _count: 0, _sum: {}, _max: {}, _min: {} }
          : null;
  const lire = (m: string) => async () => {
    h.lectures += 1;
    return vide(m);
  };
  const modele = () =>
    new Proxy({}, { get: (_t, m) => (m === "then" ? undefined : lire(String(m))) });
  const prisma = new Proxy(
    {},
    {
      get: (_t, k) =>
        k === "then" ? undefined : String(k).startsWith("$") ? lire(String(k)) : modele(),
    },
  );
  return { prisma, default: prisma };
});

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { entreesApporteursV10 } from "@/features/apporteurs-reseau/design-v10/entrees-console-v10";
import { ADMIN_LIENS_EPINGLES, buildAdminNav } from "@/lib/admin-nav";
import { ecransFermes } from "@/server/auth/ecrans-par-role";
import { ROLES_ADMIN } from "@/server/auth/habilitations";
import { peutLireLesAlertes } from "@/server/qualiopi/alertes/routage";

const RACINE = "src/app/[locale]/(admin)/[adminPrefix]";
const ID = "11111111-1111-4111-8111-111111111111";

/** Rubriques tenues ailleurs : ni leurs pages ni leurs entrées de menu ne sont jugées ici. */
const AILLEURS = /^\/(content-gen|backlinks|emails|contacts\/emails-non-ranges)(\/|$)/;

/** Interrupteurs qui ajoutent des entrées (et leurs pages) au groupe « Apporteurs d'affaires ». */
const INTERRUPTEURS_V10 = [
  "APPORTEUR_CONSOLE_V10_ENABLED",
  "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
  "APPORTEUR_RETOURS_ENABLED",
  "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
] as const;

function regler(allumee: boolean): void {
  for (const cle of INTERRUPTEURS_V10) {
    if (allumee) process.env[cle] = "true";
    else delete process.env[cle];
  }
}

type Issue = "ouvert" | "refus" | "connexion" | "introuvable" | "panne";

/** Fichier de page d'un chemin de la console ; les segments dynamiques reçoivent `ID`. */
function trouverPage(chemin: string): { fichier: string; params: Record<string, string> } | null {
  let dossier = RACINE;
  const params: Record<string, string> = {};
  for (const segment of chemin.split("/").filter(Boolean)) {
    if (existsSync(path.join(dossier, segment))) {
      dossier = path.join(dossier, segment);
      continue;
    }
    const dynamique = readdirSync(dossier).find((d) => /^\[[^.\]]+\]$/.test(d));
    if (!dynamique) return null;
    params[dynamique.slice(1, -1)] = segment;
    dossier = path.join(dossier, dynamique);
  }
  const fichier = path.join(dossier, "page.tsx");
  return existsSync(fichier) ? { fichier, params } : null;
}

async function ouvrir(
  chemin: string,
  role: string | null,
): Promise<{ issue: Issue; lectures: number; motif?: string }> {
  const [nu = "", requete = ""] = chemin.split("?");
  const page = trouverPage(nu);
  if (!page) throw new Error(`aucune page pour ${chemin}`);
  const fichierPage = (await import(path.resolve(page.fichier))) as {
    default: (p: unknown) => Promise<{ type?: unknown; props?: { motif?: string } }>;
  };
  h.role = role;
  h.lectures = 0;
  try {
    const rendu = await fichierPage.default({
      params: Promise.resolve({ locale: "fr", adminPrefix: "x", ...page.params }),
      searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(requete))),
    });
    return rendu?.type === AccesRefuse
      ? { issue: "refus", lectures: h.lectures, motif: rendu.props?.motif ?? "" }
      : { issue: "ouvert", lectures: h.lectures };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const issue: Issue = m.startsWith("REDIRECT")
      ? m.endsWith("/login")
        ? "connexion"
        : "ouvert"
      : m === "NOTFOUND"
        ? "introuvable"
        : /forbidden|unauthorized/.test(m)
          ? "panne"
          : "ouvert";
    return { issue, lectures: h.lectures };
  }
}

/** Écran → rôles auxquels il est ouvert. */
const DIRECTION_ET_REDACTEUR = ["super_admin", "admin", "editor"];
const DOSSIER = ["super_admin", "admin", "responsable_qualite", "secretaire"];
const ALERTES = ["super_admin", "admin", "responsable_qualite", "secretaire"];
const SUPER = ["super_admin"];
const ADMINISTRATEURS = ["super_admin", "admin"];

const ECRANS: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ["/contacts/candidatures", DOSSIER],
  [`/contacts/candidatures/${ID}`, DOSSIER],
  ["/contacts/candidatures/pilotage", DOSSIER],
  ["/societe", DIRECTION_ET_REDACTEUR],
  ["/societe/identite", DIRECTION_ET_REDACTEUR],
  ["/societe/assurances", DIRECTION_ET_REDACTEUR],
  ["/qualiopi/a-traiter", ALERTES],
  ["/avis", DIRECTION_ET_REDACTEUR],
  [`/avis/${ID}`, DIRECTION_ET_REDACTEUR],
  ["/avis/sans-demande", DIRECTION_ET_REDACTEUR],
  ["/avis/demandes/clients", DIRECTION_ET_REDACTEUR],
  ["/avis/demandes/collaborateurs", DIRECTION_ET_REDACTEUR],
  ["/avis/collaborateurs", DIRECTION_ET_REDACTEUR],
  [`/avis/collaborateurs/${ID}`, DIRECTION_ET_REDACTEUR],
  ["/avis/effacement", SUPER],
  ["/avis/reglages", SUPER],
  ["/qr-codes/avis", DIRECTION_ET_REDACTEUR],
  ["/securite", ADMINISTRATEURS],
  ["/contacts/envois-a-verifier", ADMINISTRATEURS],
];

describe("un écran réservé le dit", () => {
  for (const [chemin, ouverts] of ECRANS) {
    it(
      chemin,
      async () => {
        for (const role of ROLES_ADMIN) {
          const r = await ouvrir(chemin, role);
          if (ouverts.includes(role)) {
            expect(["refus", "connexion", "panne"], role).not.toContain(r.issue);
          } else {
            expect(r.issue, role).toBe("refus");
            expect(r.lectures, `${role} : lecture avant le refus`).toBe(0);
            expect(r.motif, role).toMatch(/votre rôle \(.+\)/);
          }
        }
        expect((await ouvrir(chemin, null)).issue).toBe("connexion");
      },
      60_000,
    );
  }

  it("un identifiant inconnu reste introuvable pour qui ouvre l'écran", async () => {
    expect((await ouvrir(`/avis/${ID}`, "editor")).issue).toBe("introuvable");
    expect((await ouvrir(`/contacts/candidatures/${ID}`, "secretaire")).issue).toBe("introuvable");
  }, 60_000);
});

/** Adresses des apporteurs ouvertes à la rubrique seule, puis à tous les rôles. */
const RUBRIQUE = [
  "/apporteurs",
  "/apporteurs/entreprises",
  "/apporteurs/commissions",
  "/apporteurs/releves",
  "/contacts/commercial",
  "/tunnels/apporteurs",
  "/qr-codes/cartes-apporteurs",
];
const RUBRIQUE_V10 = ["/apporteurs/a-traiter", "/apporteurs/retours"];
const CONSULTATION = ["/apporteurs/challenges", `/apporteurs/challenges/${ID}`];
const CONSULTATION_V10 = ["/apporteurs/pilotage"];

describe.each([false, true])("le menu et les pages lisent la même règle, V10 %s", (allumee) => {
  const chemins = () => {
    const nav = buildAdminNav("x", {
      formateursFreelance: true,
      dossiersEtContrats: true,
      entreesFormateurs: { aFaire: true, missions: true, honoraires: true },
      virementsAFaire: true,
      apporteursV10: entreesApporteursV10(),
    });
    return [
      ...new Set([
        ...nav.filter((i) => !i.external).map((i) => i.href.replace("/fr/x", "")),
        ...Object.values(ADMIN_LIENS_EPINGLES),
      ]),
    ].filter((c) => !AILLEURS.test(c) && c !== "");
  };

  it("aucune entrée n'est proposée à un rôle que sa page refuse, ni cachée à qui l'ouvre", async () => {
    regler(allumee);
    try {
      const ecarts: string[] = [];
      for (const chemin of chemins()) {
        const temoin = await ouvrir(chemin, "super_admin");
        for (const role of ROLES_ADMIN) {
          const { issue } = await ouvrir(chemin, role);
          const refuse =
            issue === "refus" ||
            issue === "connexion" ||
            issue === "panne" ||
            (issue === "introuvable" && temoin.issue !== "introuvable");
          const cache = ecransFermes("x", role, peutLireLesAlertes).has(`/fr/x${chemin}`);
          if (refuse !== cache) {
            ecarts.push(`${chemin} ${role} : page ${issue}, menu ${cache ? "cache" : "propose"}`);
          }
        }
      }
      expect(ecarts).toEqual([]);
    } finally {
      regler(false);
    }
  }, 600_000);

  it("apporteurs : chaque adresse, chaque rôle, dans les deux sens", async () => {
    regler(allumee);
    try {
      const proposees = new Set(chemins());
      const reservees = [...RUBRIQUE, ...(allumee ? RUBRIQUE_V10 : [])];
      const libres = [...CONSULTATION, ...(allumee ? CONSULTATION_V10 : [])];
      // Aucune adresse ne sort de l'essai parce qu'elle a quitté le menu.
      for (const chemin of [...reservees, ...libres].filter((c) => !c.endsWith(ID))) {
        expect(proposees.has(chemin), `${chemin} au menu`).toBe(true);
      }
      for (const role of ROLES_ADMIN) {
        const fermes = ecransFermes("x", role, peutLireLesAlertes);
        for (const chemin of reservees) {
          const ouvert = DOSSIER.includes(role);
          const { issue } = await ouvrir(chemin, role);
          expect(issue === "refus", `${chemin} ${role} : ${issue}`).toBe(!ouvert);
          expect(issue, `${chemin} ${role}`).not.toBe("panne");
          expect(fermes.has(`/fr/x${chemin}`), `${chemin} ${role} au menu`).toBe(!ouvert);
        }
        for (const chemin of libres) {
          expect((await ouvrir(chemin, role)).issue, `${chemin} ${role}`).not.toBe("refus");
          expect(fermes.has(`/fr/x${chemin}`), `${chemin} ${role} au menu`).toBe(false);
        }
      }
    } finally {
      regler(false);
    }
  }, 600_000);
});

describe("le menu filtré", () => {
  it("ne garde aucun écran fermé", () => {
    const fermes = ecransFermes("x", "secretaire", peutLireLesAlertes);
    const filtre = buildAdminNav("x").filter((i) => !fermes.has(i.href));
    expect(filtre.filter((i) => fermes.has(i.href))).toEqual([]);
    expect(filtre.length).toBeLessThan(buildAdminNav("x").length);
  });
});
