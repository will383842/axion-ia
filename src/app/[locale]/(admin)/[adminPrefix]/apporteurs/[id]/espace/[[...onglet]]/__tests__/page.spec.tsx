/**
 * Lot 6 du plan ACCES-ESPACE-APPORTEUR : la route console « Voir son espace ».
 *
 * VRAIE page, VRAIES vues de l'espace (mode console), VRAIE `peutVoirEspaceApporteur`.
 * Doublés : la garde de session, `auth`, la lecture du dossier (`lireEspacePourConsole`), les
 * lecteurs de chiffres et Prisma (un Proxy qui NOTE chaque appel). Données FICTIVES.
 *
 * Ce que ce fichier verrouille (chaque garde fait rougir au moins un test si on la retire) :
 *   · refus de `editor` et `reader` AVANT toute lecture, sans trace ;
 *   · 404 si l'id n'existe pas / n'est pas un UUID / onglet inconnu ;
 *   · une trace d'audit par ouverture, même pour un espace fermé, jamais bloquante ;
 *   · aucune écriture hors cette trace ;
 *   · aucun formulaire, aucun jeton, aucun lien vers l'espace personnel ;
 *   · les interrupteurs et gardes d'état de CHAQUE page apporteur, réappliqués ;
 *   · un seul id (celui de la base) pour la page, le bandeau, les liens et les lectures ;
 *   · aucun onglet du menu ne mène à un 404 ;
 *   · deux apporteurs ne se mélangent jamais.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID_B = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const JETON_SECRET = "jeton-secret-ne-doit-jamais-sortir";

const h = vi.hoisted(() => ({
  acces: null as unknown,
  session: null as unknown,
  espaces: {} as Record<string, unknown>,
  commissionsActives: true,
  challengesActifs: true,
  appels: [] as string[],
  traceLeve: false,
  args: [] as Array<{ cle: string; arg: unknown }>,
  lectures: [] as Array<{ lecteur: string; arg: unknown }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(h.session) }));
vi.mock("@/server/auth/garde-page", () => ({ gardePage: async () => h.acces }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useParams: () => ({}),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissionsActives,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challengesActifs,
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/actions-deconnexion", () => ({
  seDeconnecterAction: async () => {},
}));

// Prisma : tout est lisible (valeurs vides), tout appel est NOTÉ, la trace d'audit peut lever.
vi.mock("@/lib/prisma", () => {
  const defaut = (m: string): unknown => {
    if (m === "findMany" || m === "groupBy") return [];
    if (m === "count") return 0;
    if (m === "aggregate") return { _sum: {}, _count: { _all: 0 } };
    if (m === "findFirst" || m === "findUnique" || m === "findUniqueOrThrow") return null;
    return {};
  };
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, m) => async (arg?: unknown) => {
          h.appels.push(`${nom}.${String(m)}`);
          h.args.push({ cle: `${nom}.${String(m)}`, arg });
          if (nom === "activityLog" && m === "create" && h.traceLeve) throw new Error("trace KO");
          return defaut(String(m));
        },
      },
    );
  const prisma = new Proxy(
    {},
    {
      get: (_c, nom) => {
        if (typeof nom === "symbol" || nom === "then") return undefined;
        if (nom.startsWith("$")) {
          return async () => {
            h.appels.push(nom);
            return [];
          };
        }
        return modele(nom);
      },
    },
  );
  return { prisma, default: prisma };
});

vi.mock("@/features/apporteurs-reseau/donnees", async (orig) => ({
  ...(await orig<object>()),
  lireEspacePourConsole: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "lireEspacePourConsole", arg: id });
    return h.espaces[id.toLowerCase()] ?? { etat: "absent" };
  }),
  vigilanceDemandeeA: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "vigilanceDemandeeA", arg: id });
    return false;
  }),
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async (arg: unknown) => {
    h.lectures.push({ lecteur: "lireEspaceCommissions", arg });
    return {
      entreprises: [],
      horsEntreprise: [],
      virements: [],
      pieces: [],
      tronque: false,
    };
  }),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", () => ({
  relevesDeLEspace: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "relevesDeLEspace", arg: id });
    return [];
  }),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", async (orig) => ({
  ...(await orig<object>()),
  lireProchainRendezVous: vi.fn(async () => null),
  lireStatsEspace: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "lireStatsEspace", arg: id });
    return {
      periode: 6,
      mois: [],
      entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
      parType: [],
      verseCentsPeriode: 0,
      maxVerseCents: 0,
      maxDeclarees: 0,
      tronque: false,
      vide: true,
    };
  }),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "lireDeclarationsDe", arg: id });
    return [];
  }),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async (id: string) => {
    h.lectures.push({ lecteur: "lireSectionCompte", arg: id });
    return { etat: { etat: "aucun" }, fin4: null, demandeId: null };
  }),
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({ avenantActif: async () => null }));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<object>()),
  lireLivret: async () => null,
}));
vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(async () => {
    throw new Error("aucune URL signée en vue console");
  }),
  isR2Configured: () => false,
}));

import { peutVoirEspaceApporteur } from "@/server/auth/habilitations";

import Page from "../page";

const dossier = (id: string, prenom: string, extra: Record<string, unknown> = {}) => ({
  id,
  statut: "signe",
  versionLien: 3,
  prenom,
  nom: "Fictif",
  email: `${prenom.toLowerCase()}@exemple.test`,
  telephone: null,
  siren: null,
  denomination: null,
  adresse: null,
  codeNaf: null,
  statutJuridique: null,
  regimeTva: "franchise",
  numeroTva: null,
  ibanMasque: null,
  ibanSaisi: false,
  declarations: {},
  dernierMessage: null,
  signeParApporteurAt: new Date("2026-10-01T08:00:00Z"),
  signeParSocieteAt: new Date("2026-10-02T08:00:00Z"),
  aContratSigne: true,
  pieces: [],
  ...extra,
});
const ouvert = (id: string, prenom: string, extra: Record<string, unknown> = {}) => ({
  etat: "ouvert",
  dossier: dossier(id, prenom, extra),
});

const ONGLETS: Array<[string, string[] | undefined]> = [
  ["accueil", undefined],
  ["entreprises", ["entreprises"]],
  ["commissions", ["mes-commissions"]],
  ["stats", ["stats"]],
  ["challenge", ["challenge"]],
  ["documents", ["documents"]],
  ["factures", ["factures"]],
  ["aide", ["aide"]],
];

const rendre = async (
  id: string,
  onglet?: string[],
  searchParams: Record<string, string> = {},
): Promise<string> => {
  const el = await Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "admin-x", id, onglet }),
    searchParams: Promise.resolve(searchParams),
  });
  return renderToStaticMarkup(el as React.ReactElement);
};

const roleAutorise = (role: string) => ({ autorise: true, role, peutEcrire: role !== "reader" });
const traces = () => h.appels.filter((a) => a === "activityLog.create");

beforeEach(() => {
  h.acces = roleAutorise("admin");
  h.session = { user: { id: ID_B, role: "admin" } };
  h.espaces = { [ID_A]: ouvert(ID_A, "Alice"), [ID_B]: ouvert(ID_B, "Bernard") };
  h.commissionsActives = true;
  h.challengesActifs = true;
  h.appels = [];
  h.traceLeve = false;
  h.args = [];
  h.lectures = [];
});

describe("droits : qui peut ouvrir l'espace", () => {
  it.each(["editor", "reader"])("le rôle %s est refusé, sans lecture ni trace", async (role) => {
    h.acces = roleAutorise(role);
    const html = await rendre(ID_A);
    expect(html).toContain("Réservé aux personnes qui voient les données des apporteurs.");
    expect(h.lectures).toEqual([]);
    expect(h.appels).toEqual([]);
    expect(html).not.toContain("Alice");
  });

  it("un accès refusé par la garde de session n'ouvre rien non plus", async () => {
    h.acces = { autorise: false, role: null, motif: "Accès refusé (test)." };
    const html = await rendre(ID_A);
    expect(html).toContain("Accès refusé (test).");
    expect(h.lectures).toEqual([]);
    expect(h.appels).toEqual([]);
  });

  it.each(["super_admin", "admin", "responsable_qualite", "secretaire"])(
    "le rôle %s voit le bandeau et laisse UNE trace d'audit",
    async (role) => {
      h.acces = roleAutorise(role);
      expect(peutVoirEspaceApporteur(role)).toBe(true);
      const html = await rendre(ID_A);
      expect(html).toContain("Vue administrateur — lecture seule");
      expect(html).toContain("Alice");
      expect(traces()).toHaveLength(1);
    },
  );

  it("la règle de rôle est celle de peutVoirEspaceApporteur, pas une liste locale", () => {
    for (const r of ["editor", "reader", "inconnu", "", null, undefined]) {
      expect(peutVoirEspaceApporteur(r as string)).toBe(false);
    }
  });
});

describe("404 et cloisonnement des identifiants", () => {
  it("un id absent de la base → 404, sans trace", async () => {
    await expect(rendre("11111111-1111-4111-8111-111111111111")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(traces()).toHaveLength(0);
  });

  it("un id qui n'est pas un UUID → 404, sans lecture", async () => {
    await expect(rendre("pas-un-uuid")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lectures).toEqual([]);
    expect(h.appels).toEqual([]);
  });

  it.each([["inconnu"], ["entreprises", "autre"], ["commissions"], ["accueil", "x"]])(
    "l'onglet %j est inconnu → 404, sans trace",
    async (...segments) => {
      await expect(rendre(ID_A, segments as string[])).rejects.toThrow("NEXT_NOT_FOUND");
      expect(traces()).toHaveLength(0);
    },
  );

  it("deux apporteurs ne se mélangent jamais (page, bandeau, liens, lectures)", async () => {
    h.commissionsActives = true;
    const a = await rendre(ID_A, ["mes-commissions"]);
    const lecturesA = [...h.lectures];
    h.lectures = [];
    const b = await rendre(ID_B, ["mes-commissions"]);
    const lecturesB = [...h.lectures];

    expect(a).toContain("Alice");
    expect(a).not.toContain("Bernard");
    expect(a).not.toContain(ID_B);
    expect(b).toContain("Bernard");
    expect(b).not.toContain("Alice");
    expect(b).not.toContain(ID_A);
    for (const l of lecturesA) expect(JSON.stringify(l.arg)).not.toContain(ID_B);
    for (const l of lecturesB) expect(JSON.stringify(l.arg)).not.toContain(ID_A);
    expect(lecturesA.some((l) => l.lecteur === "lireEspaceCommissions")).toBe(true);
  });

  it("un seul id, celui de la base : un id en majuscules dans l'adresse ne change rien", async () => {
    const html = await rendre(ID_A.toUpperCase(), ["mes-commissions"]);
    expect(html).not.toContain(ID_A.toUpperCase());
    expect(html).toContain(`/fr/admin-x/apporteurs/${ID_A}`);
    for (const l of h.lectures) {
      if (l.lecteur === "lireEspacePourConsole") continue;
      expect(JSON.stringify(l.arg)).toContain(ID_A);
      expect(JSON.stringify(l.arg)).not.toContain(ID_A.toUpperCase());
    }
  });

  it("le lien de retour vers la fiche est calculé côté serveur, depuis l'id de la base", async () => {
    const html = await rendre(ID_A);
    expect(html).toContain(`href="/fr/admin-x/apporteurs/${ID_A}"`);
  });

  it("le régime de TVA lu est celui du MÊME dossier, jamais une valeur par défaut", async () => {
    h.espaces[ID_A] = ouvert(ID_A, "Alice", { regimeTva: "assujetti" });
    h.espaces[ID_B] = ouvert(ID_B, "Bernard", { regimeTva: "franchise" });
    await rendre(ID_A, ["mes-commissions"]);
    await rendre(ID_B, ["factures"]);
    const lues = h.lectures.filter((l) => l.lecteur === "lireEspaceCommissions");
    expect(lues.map((l) => l.arg)).toEqual([
      { id: ID_A, regimeTva: "assujetti" },
      { id: ID_B, regimeTva: "franchise" },
    ]);
  });
});

describe("trace d'audit", () => {
  it("écrit action, cible, onglet et rôle, avec l'auteur de la session", async () => {
    h.acces = roleAutorise("secretaire");
    await rendre(ID_A, ["stats"]);
    const t = h.args.filter((x) => x.cle === "activityLog.create");
    expect(t).toHaveLength(1);
    expect(t[0]!.arg).toEqual({
      data: {
        adminUserId: ID_B,
        action: "apporteur_reseau.espace_consulte",
        targetType: "apporteur_reseau",
        targetId: ID_A,
        changes: { onglet: "stats", role: "secretaire" },
      },
    });
  });

  it("une trace qui échoue ne bloque jamais l'affichage", async () => {
    h.traceLeve = true;
    const html = await rendre(ID_A);
    expect(html).toContain("Vue administrateur — lecture seule");
    expect(traces()).toHaveLength(1);
  });

  it("un espace fermé laisse une trace, avec bandeau et écran dédié", async () => {
    h.espaces[ID_A] = { etat: "ferme", prenom: "Alice" };
    const html = await rendre(ID_A);
    expect(html).toContain("Vue administrateur — lecture seule");
    expect(html).toContain("ne peut plus ouvrir son espace");
    expect(traces()).toHaveLength(1);
  });

  it("aucune écriture hors la trace d'audit, pour aucun onglet", async () => {
    for (const [, seg] of ONGLETS) await rendre(ID_A, seg);
    const ecritures = h.appels.filter(
      (a) =>
        /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)$/.test(a) ||
        /^\$(executeRaw|executeRawUnsafe|transaction)$/.test(a),
    );
    expect(ecritures.filter((a) => a !== "activityLog.create")).toEqual([]);
    expect(traces()).toHaveLength(ONGLETS.length);
  });
});

describe("lecture seule : aucun formulaire, aucun jeton, aucun lien vers l'espace personnel", () => {
  it.each(ONGLETS)("onglet %s", async (_nom, seg) => {
    h.espaces[ID_A] = ouvert(ID_A, "Alice", { jeton: JETON_SECRET });
    const html = await rendre(ID_A, seg);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("jeton");
    expect(html).not.toContain(JETON_SECRET);
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).not.toContain("Se déconnecter");
    expect(html).toContain("Vue administrateur — lecture seule");
  });
});

describe("les interrupteurs et gardes d'état de chaque page apporteur", () => {
  it.each([["mes-commissions"], ["stats"], ["factures"]])(
    "interrupteur « Mes commissions » éteint → 404 sur %s",
    async (seg) => {
      h.commissionsActives = false;
      await expect(rendre(ID_A, [seg])).rejects.toThrow("NEXT_NOT_FOUND");
    },
  );

  it("interrupteur des challenges éteint → 404 sur challenge", async () => {
    h.challengesActifs = false;
    await expect(rendre(ID_A, ["challenge"])).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it.each([["entreprises"], ["stats"], ["factures"], ["challenge"]])(
    "mode restreint → 404 sur %s",
    async (seg) => {
      h.espaces[ID_A] = ouvert(ID_A, "Alice", { restreint: true, statut: "resilie" });
      await expect(rendre(ID_A, [seg])).rejects.toThrow("NEXT_NOT_FOUND");
    },
  );

  it.each([["entreprises"], ["stats"], ["factures"], ["challenge"], ["mes-commissions"]])(
    "dossier ni signé ni résilié (à vérifier) → 404 sur %s",
    async (seg) => {
      h.espaces[ID_A] = ouvert(ID_A, "Alice", { statut: "a_verifier" });
      await expect(rendre(ID_A, [seg])).rejects.toThrow("NEXT_NOT_FOUND");
    },
  );

  it("mes-commissions : un dossier restreint non résilié (retiré) → 404 (peutLireSesPieces)", async () => {
    h.espaces[ID_A] = ouvert(ID_A, "Alice", { restreint: true, statut: "signe" });
    await expect(rendre(ID_A, ["mes-commissions"])).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("mes-commissions : un résilié lit ses commissions, sans cadre ni menu", async () => {
    h.espaces[ID_A] = ouvert(ID_A, "Alice", { statut: "resilie", restreint: true });
    const html = await rendre(ID_A, ["mes-commissions"]);
    expect(html).toContain("Vue administrateur — lecture seule");
    expect(html).not.toContain("<form");
  });

  it("l'interrupteur éteint cache aussi les liens du menu (rien ne mène à un 404)", async () => {
    h.commissionsActives = false;
    h.challengesActifs = false;
    const html = await rendre(ID_A);
    expect(html).not.toContain("/espace/mes-commissions");
    expect(html).not.toContain("/espace/stats");
    expect(html).not.toContain("/espace/factures");
    expect(html).not.toContain("/espace/challenge");
  });
});

describe("aucun onglet du menu ne mène à une page introuvable", () => {
  it.each([true, false])(
    "dossier signé, interrupteurs à %s : chaque lien du menu s'ouvre",
    async (actif) => {
      h.commissionsActives = actif;
      h.challengesActifs = actif;
      for (const [, seg] of ONGLETS) {
        let html: string;
        try {
          html = await rendre(ID_A, seg);
        } catch (e) {
          if ((e as Error).message === "NEXT_NOT_FOUND") continue; // onglet éteint, pas de lien
          throw e;
        }
        const prefixe = `/fr/admin-x/apporteurs/${ID_A}/espace`;
        const liens = [...html.matchAll(/href="([^"]+)"/g)]
          .map((m) => m[1] as string)
          .filter((l) => l.startsWith(prefixe));
        expect(liens.length).toBeGreaterThan(0);
        for (const lien of liens) {
          const [chemin = ""] = lien.replace(prefixe, "").split("?");
          const segments = chemin.split("/").filter(Boolean);
          await expect(rendre(ID_A, segments.length ? segments : undefined)).resolves.toBeTypeOf(
            "string",
          );
        }
      }
    },
  );

  it("mode restreint (accueil) : aucun lien d'onglet vers une page qui répond 404", async () => {
    h.espaces[ID_A] = ouvert(ID_A, "Alice", { restreint: true, statut: "resilie" });
    const html = await rendre(ID_A);
    const prefixe = `/fr/admin-x/apporteurs/${ID_A}/espace`;
    const liens = [...html.matchAll(/href="([^"]+)"/g)]
      .map((m) => m[1] as string)
      .filter((l) => l.startsWith(prefixe));
    for (const lien of liens) {
      const segments = lien.replace(prefixe, "").split("?")[0]!.split("/").filter(Boolean);
      await expect(rendre(ID_A, segments.length ? segments : undefined)).resolves.toBeTypeOf(
        "string",
      );
    }
  });
});
