import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Réception de la copie de la console backlinks. La route est exercée en processus, avec de
 * vraies `Request` ; le client Prisma est un faux en mémoire. Toutes les données sont inventées.
 */

const base = vi.hoisted(() => ({
  valeur: undefined as unknown,
  lectures: 0,
  upsert: undefined as unknown as ReturnType<typeof import("vitest").vi.fn>,
}));

vi.mock("@/lib/prisma", () => {
  base.upsert = vi.fn(async (a: unknown) => a);
  return {
    prisma: {
      setting: {
        findUnique: vi.fn(async () => {
          base.lectures += 1;
          return base.valeur === undefined ? null : { key: "backlinks.vue", value: base.valeur };
        }),
        upsert: (a: unknown) => base.upsert(a),
      },
    },
  };
});

const debit = vi.hoisted(() => ({ autorise: true, appels: [] as unknown[][] }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async (...a: unknown[]) => {
    debit.appels.push(a);
    return { allowed: debit.autorise, remaining: 0, resetAt: 0 };
  }),
}));

import * as module from "../route";
import { POST } from "../route";
import { lireVueBacklinks } from "@/server/backlinks/vue";

const SECRET = "secret-factice-de-test-abcdefghijklmnop-qrstuv";
const AUTRE = "autre-secret-factice-abcdefghijklmnop-qrstuv";
const URL_ROUTE = "http://localhost/api/internal/backlinks";
const MINUTE = 60_000;

const dateA = (decalageMs: number) => new Date(Date.now() + decalageMs).toISOString();

function contenu(plus: Record<string, unknown> = {}) {
  return {
    titre: "Article inventé",
    type: "article",
    etat: "publié",
    date: "2026-01-02",
    datePrevue: null,
    url: "https://exemple.fr/article",
    image: "https://exemple.fr/image.png",
    axe: null,
    cite: true,
    ...plus,
  };
}

function site(plus: Record<string, unknown> = {}) {
  return {
    cle: "site-un",
    nom: "Site inventé",
    url: "https://exemple.fr",
    compte: null,
    famille: null,
    statut: "actif",
    rang: 1,
    suivi: null,
    axes: ["axe inventé"],
    typeLien: null,
    limites: null,
    dernier: null,
    prochain: null,
    nb: { publies: 1, programmes: 0, brouillons: 0, attente: 0, aFaire: 0, aProuver: 0 },
    alertes: [{ niveau: 1, texte: "Alerte inventée" }],
    contenus: [contenu()],
    ...plus,
  };
}

function vue(plus: Record<string, unknown> = {}) {
  return {
    version: 1,
    genereLe: dateA(-MINUTE),
    sites: [site()],
    articles: [{ numero: 1, titre: "Sujet inventé", axe: null, etat: "à faire" }],
    ...plus,
  };
}

function requete(corps: unknown, entetes: Record<string, string> = {}): Request {
  return new Request(URL_ROUTE, {
    method: "POST",
    headers: { "content-type": "application/json", "x-backlinks-secret": SECRET, ...entetes },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });
}

async function refuse(r: Response, statut: number): Promise<void> {
  expect(r.status).toBe(statut);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect(base.upsert).not.toHaveBeenCalled();
}

beforeEach(() => {
  base.valeur = undefined;
  base.lectures = 0;
  base.upsert.mockClear();
  debit.autorise = true;
  debit.appels = [];
  vi.stubEnv("BACKLINKS_SYNC_SECRET", SECRET);
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("forme du module", () => {
  it("runtime nodejs, dynamique", () => {
    expect(module.runtime).toBe("nodejs");
    expect(module.dynamic).toBe("force-dynamic");
  });

  it.each(["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"] as const)(
    "%s rend 405 + Allow: POST",
    async (verbe) => {
      const r = module[verbe]();
      await refuse(r, 405);
      expect(r.headers.get("allow")).toBe("POST");
    },
  );
});

describe("ordre des refus", () => {
  it("1. base factice de build → 503, avant tout", async () => {
    vi.stubEnv("DATABASE_URL", ["postgresql://stub:stub", "stub.invalid:5432/stub"].join("@"));
    debit.autorise = false;
    await refuse(await POST(requete(vue(), { "x-backlinks-secret": "faux" })), 503);
    expect(debit.appels).toHaveLength(0);
  });

  it.each([
    ["absent", undefined],
    ["vide", ""],
    ["31 caractères", "x".repeat(31)],
  ])("2. secret en configuration %s → 503", async (_n, valeur) => {
    vi.stubEnv("BACKLINKS_SYNC_SECRET", valeur as string);
    debit.autorise = false;
    await refuse(await POST(requete(vue(), { "x-backlinks-secret": valeur ?? "" })), 503);
    expect(debit.appels).toHaveLength(0);
  });

  it("3. débit dépassé → 429, avant le secret", async () => {
    debit.autorise = false;
    const r = await POST(requete(vue(), { "x-backlinks-secret": "faux" }));
    await refuse(r, 429);
    expect(r.headers.get("retry-after")).toBe("60");
  });

  it("le limiteur compte 10 appels par 60 s et par adresse", async () => {
    await POST(requete(vue(), { "x-real-ip": "203.0.113.9" }));
    expect(debit.appels).toEqual([["backlinks:sync:203.0.113.9", { limit: 10, windowSec: 60 }]]);
  });

  it.each([
    ["faux", AUTRE],
    ["plus court", "court"],
    ["vide", ""],
  ])("4. secret %s → 401", async (_n, presente) => {
    await refuse(await POST(requete(vue(), { "x-backlinks-secret": presente })), 401);
  });

  it("4. en-tête absent → 401, même avec un corps trop gros", async () => {
    const r = await POST(new Request(URL_ROUTE, { method: "POST", body: "z".repeat(1_600_000) }));
    await refuse(r, 401);
  });

  it("5. corps de plus de 1,5 Mo → 413, même si Content-Length ment", async () => {
    const gros = "z".repeat(1_500_001);
    await refuse(await POST(requete(gros, { "content-length": "10" })), 413);
    await refuse(await POST(requete(gros)), 413);
  });

  it("5. la taille se compte en octets, pas en caractères", async () => {
    await refuse(await POST(requete("é".repeat(800_000))), 413);
  });

  it("5. un corps de 1,5 Mo pile n'est pas refusé pour sa taille", async () => {
    await refuse(await POST(requete("z".repeat(1_500_000))), 400);
  });

  it("6. JSON illisible → 400, sans renvoyer le contenu reçu", async () => {
    const r = await POST(requete("{TEMOIN-ZZ"));
    await refuse(r, 400);
    expect(await r.text()).not.toContain("TEMOIN-ZZ");
  });

  it("6. corps vide → 400", async () => {
    await refuse(await POST(requete("")), 400);
  });

  it.each([
    ["à la racine", () => vue({ remarque: "TEMOIN-ZZ" })],
    ["sur un site", () => vue({ sites: [site({ connexion: "TEMOIN-ZZ" })] })],
    ["dans nb", () => vue({ sites: [site({ nb: { ...site().nb, photo: 1 } })] })],
    [
      "sur une alerte",
      () => vue({ sites: [site({ alertes: [{ niveau: 1, texte: "a", photo: "TEMOIN-ZZ" }] })] }),
    ],
    ["sur un contenu", () => vue({ sites: [site({ contenus: [contenu({ photo: "x" })] })] })],
    [
      "sur un article",
      () => vue({ articles: [{ numero: 1, titre: "t", axe: null, etat: "e", remarque: "x" }] }),
    ],
  ])("6. champ inconnu %s → 400", async (_n, corps) => {
    const r = await POST(requete(corps()));
    await refuse(r, 400);
    expect(await r.text()).not.toContain("TEMOIN-ZZ");
  });

  it.each([
    ["javascript:", "javascript:alert(1)"],
    ["ftp:", "ftp://exemple.fr/a"],
    ["relative", "/chemin"],
    ["identifiant", ["https://user:pass", "exemple.fr"].join("@")],
    ["utilisateur seul", ["https://user", "exemple.fr"].join("@")],
    ["paramètre token", "https://exemple.fr/?token=abc"],
    ["paramètre PassWord", "https://exemple.fr/?a=1&PassWord=abc"],
    ["paramètre secret", "https://exemple.fr/?secret=abc"],
    ["paramètre OTP", "https://exemple.fr/?OTP=1"],
    ["paramètre magic", "https://exemple.fr/?magic=abc"],
    ["trop longue", `https://exemple.fr/${"a".repeat(2_000)}`],
  ])("6. adresse %s refusée (url, compte, contenu)", async (_n, adresse) => {
    for (const s of [
      site({ url: adresse }),
      site({ compte: adresse }),
      site({ contenus: [contenu({ url: adresse })] }),
      site({ contenus: [contenu({ image: adresse })] }),
    ]) {
      await refuse(await POST(requete(vue({ sites: [s] }))), 400);
    }
  });

  it("6. image en http:// refusée, url en http:// acceptée", async () => {
    const image = site({ contenus: [contenu({ image: "http://exemple.fr/i.png" })] });
    await refuse(await POST(requete(vue({ sites: [image] }))), 400);
    const url = site({ url: "http://exemple.fr" });
    expect((await POST(requete(vue({ sites: [url] })))).status).toBe(200);
  });

  it.each([
    ["version 2", () => vue({ version: 2 })],
    ["date illisible", () => vue({ genereLe: "hier" })],
    ["texte de 501 caractères", () => vue({ sites: [site({ nom: "a".repeat(501) })] })],
    ["2001 sites", () => vue({ sites: Array.from({ length: 2001 }, () => site()) })],
    ["501 contenus", () => vue({ sites: [site({ contenus: Array(501).fill(contenu()) })] })],
    ["niveau 4", () => vue({ sites: [site({ alertes: [{ niveau: 4, texte: "a" }] })] })],
    ["compteur négatif", () => vue({ sites: [site({ nb: { ...site().nb, publies: -1 } })] })],
    ["rang inconnu", () => vue({ sites: [site({ rang: "autre" })] })],
    ["articles absents", () => vue({ articles: undefined })],
  ])("6. %s → 400", async (_n, corps) => {
    await refuse(await POST(requete(corps())), 400);
  });

  it("7. plus ancien que la copie enregistrée → 409", async () => {
    base.valeur = vue({ genereLe: dateA(-MINUTE) });
    await refuse(await POST(requete(vue({ genereLe: dateA(-5 * MINUTE) }))), 409);
  });

  it("7. plus de 10 minutes dans le futur → 409", async () => {
    await refuse(await POST(requete(vue({ genereLe: dateA(11 * MINUTE) }))), 409);
    expect((await POST(requete(vue({ genereLe: dateA(9 * MINUTE) })))).status).toBe(200);
  });

  it("7. la même date se renvoie sans refus", async () => {
    const copie = vue();
    base.valeur = copie;
    expect((await POST(requete(copie))).status).toBe(200);
  });

  it("8. moins de la moitié des sites enregistrés → 409 ; la moitié passe", async () => {
    base.valeur = vue({ genereLe: dateA(-5 * MINUTE), sites: Array(4).fill(site()) });
    await refuse(await POST(requete(vue())), 409);
    await refuse(await POST(requete(vue({ sites: [] }))), 409);
    expect((await POST(requete(vue({ sites: Array(2).fill(site()) })))).status).toBe(200);
  });
});

describe("renforts", () => {
  it("date au décalage illisible (+99:99) → 400", async () => {
    await refuse(await POST(requete(vue({ genereLe: "2026-01-02T10:00:00+99:99" }))), 400);
  });

  const NUL = String.fromCharCode(0);
  const DEMI_EMOJI = "\ud83d";

  it.each([
    ["NUL", NUL],
    ["surrogate isolé", DEMI_EMOJI],
  ])("%s dans un texte ou une adresse → 400", async (_n, mauvais) => {
    const t = `a${mauvais}b`;
    const a = `https://exemple.fr/${mauvais}`;
    for (const corps of [
      vue({ sites: [site({ cle: t })] }),
      vue({ sites: [site({ nom: t })] }),
      vue({ sites: [site({ famille: t })] }),
      vue({ sites: [site({ axes: [t] })] }),
      vue({ sites: [site({ alertes: [{ niveau: 1, texte: t }] })] }),
      vue({ sites: [site({ url: a })] }),
      vue({ sites: [site({ compte: a })] }),
      vue({ sites: [site({ contenus: [contenu({ titre: t })] })] }),
      vue({ sites: [site({ contenus: [contenu({ image: a })] })] }),
      vue({ articles: [{ numero: t, titre: "t", axe: null, etat: "e" }] }),
      vue({ articles: [{ numero: 1, titre: t, axe: null, etat: "e" }] }),
    ]) {
      await refuse(await POST(requete(corps)), 400);
    }
  });

  it("un emoji entier reste accepté", async () => {
    expect((await POST(requete(vue({ sites: [site({ nom: "Site 🚀" })] })))).status).toBe(200);
  });

  const INTERDITS = [
    "access_token",
    "refresh_token",
    "id_token",
    "reset_token",
    "api_key",
    "apikey",
    "key",
    "code",
    "signature",
    "sig",
    "session",
    "sessionid",
    "email",
    "pwd",
    "pass",
  ];

  it.each([
    ...INTERDITS.map((p) => `https://exemple.fr/?${p}=abc`),
    ...INTERDITS.map((p) => `https://exemple.fr/#${p}=abc`),
    "https://exemple.fr/#a=1&Access_Token=abc",
    "https://exemple.fr/#/retour?code=abc",
    "https://exemple.fr/#token=abc",
  ])("adresse %s refusée", async (adresse) => {
    await refuse(await POST(requete(vue({ sites: [site({ url: adresse })] }))), 400);
  });

  it.each([
    "https://exemple.fr/verifier-un-devis-avant-signature-2027",
    "https://exemple.fr/code/session?monkey=1&design=2",
    "https://exemple.fr/guide#signature",
    "https://exemple.fr/guide#code-de-conduite",
  ])("adresse %s acceptée", async (adresse) => {
    expect((await POST(requete(vue({ sites: [site({ url: adresse })] })))).status).toBe(200);
  });

  const FORCER = { "x-backlinks-remplacer": "OUI" };
  const gonflee = () => vue({ genereLe: dateA(-5 * MINUTE), sites: Array(4).fill(site()) });

  it("x-backlinks-remplacer: OUI lève la garde du nombre de sites", async () => {
    base.valeur = gonflee();
    expect((await POST(requete(vue(), FORCER))).status).toBe(200);
  });

  it.each(["oui", "1", "true", "OUI,OUI"])("la valeur %s ne lève rien", async (valeur) => {
    base.valeur = gonflee();
    await refuse(await POST(requete(vue(), { "x-backlinks-remplacer": valeur })), 409);
  });

  it("l'en-tête ne lève ni le secret ni la garde de date", async () => {
    base.valeur = gonflee();
    await refuse(await POST(requete(vue(), { ...FORCER, "x-backlinks-secret": AUTRE })), 401);
    for (const decalage of [-10 * MINUTE, 11 * MINUTE]) {
      const r = await POST(requete(vue({ genereLe: dateA(decalage) }), FORCER));
      await refuse(r, 409);
      expect(await r.json()).toEqual({ error: "stale_or_future" });
    }
  });
});

describe("réussite", () => {
  it("9. 200 avec des nombres et la date, upsert sur backlinks.vue", async () => {
    const copie = vue({ sites: [site({ contenus: [contenu(), contenu()] }), site()] });
    const r = await POST(requete(copie));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ sites: 2, contenus: 3, genereLe: copie.genereLe });
    expect(base.upsert).toHaveBeenCalledTimes(1);
    expect(base.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: "backlinks.vue" },
        create: expect.objectContaining({ key: "backlinks.vue", value: copie }),
        update: expect.objectContaining({ value: copie }),
      }),
    );
  });

  it("une copie enregistrée abîmée n'empêche pas d'en recevoir une neuve", async () => {
    base.valeur = { version: 1, sites: "abîmé" };
    expect((await POST(requete(vue()))).status).toBe(200);
  });

  it("rien n'est écrit au journal", async () => {
    const espions = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    await POST(requete(vue()));
    await POST(requete("{TEMOIN-ZZ"));
    await POST(requete(vue(), { "x-backlinks-secret": AUTRE }));
    for (const e of espions) {
      expect(e).not.toHaveBeenCalled();
      e.mockRestore();
    }
  });
});

describe("lireVueBacklinks", () => {
  it("rend null si absente ou abîmée, la copie sinon", async () => {
    expect(await lireVueBacklinks()).toBeNull();
    for (const abimee of [null, "texte", { version: 1 }, vue({ intrus: 1 })]) {
      base.valeur = abimee;
      expect(await lireVueBacklinks()).toBeNull();
    }
    const copie = vue();
    base.valeur = copie;
    expect(await lireVueBacklinks()).toEqual(copie);
  });
});

describe("champ pilotage", () => {
  const pilotage = {
    controle: { le: "2026-12-30", enLigne: 1, absentes: 0, nonVerifiables: 0 },
    reponse: { le: "2026-12-18", code: "compte-cree" },
    suite: { geste: "verifier-fiche", qui: "williams", echeance: "2027-01-06" },
  };

  it("accepte une ancienne copie, sans le champ", async () => {
    expect((await POST(requete(vue()))).status).toBe(200);
  });

  it("accepte un pilotage valide, relu tel quel", async () => {
    const copie = vue({ sites: [site({ pilotage })] });
    expect((await POST(requete(copie))).status).toBe(200);
    base.valeur = copie;
    expect((await lireVueBacklinks())?.sites[0]?.pilotage).toEqual(pilotage);
  });

  it.each([
    ["un champ inconnu", { ...pilotage, note: "x" }],
    ["une adresse e-mail en code", { ...pilotage, reponse: { le: "2026-12-18", code: "a@b.fr" } }],
    ["une phrase en code", { ...pilotage, suite: { ...pilotage.suite, geste: "Rappeler demain" } }],
    ["un « qui » inconnu", { ...pilotage, suite: { ...pilotage.suite, qui: "autre" } }],
    ["une date impossible", { ...pilotage, reponse: { le: "2026-02-30", code: "refus" } }],
    ["un nombre négatif", { ...pilotage, controle: { ...pilotage.controle, enLigne: -1 } }],
  ])("refuse %s", async (_nom, fautif) => {
    await refuse(await POST(requete(vue({ sites: [site({ pilotage: fautif })] }))), 400);
  });
});

describe("champ accepte", () => {
  it("accepte les réponses connues, relues telles quelles", async () => {
    const accepte = { articles: "oui", produits: "a-verifier" };
    const copie = vue({ sites: [site({ accepte })] });
    expect((await POST(requete(copie))).status).toBe(200);
    base.valeur = copie;
    expect((await lireVueBacklinks())?.sites[0]?.accepte).toEqual(accepte);
  });

  it.each([
    ["une réponse inconnue", { articles: "peut-être", produits: "oui" }],
    ["une réponse manquante", { articles: "oui" }],
    ["un champ inconnu", { articles: "oui", produits: "oui", note: "x" }],
  ])("refuse %s", async (_nom, fautif) => {
    await refuse(await POST(requete(vue({ sites: [site({ accepte: fautif })] }))), 400);
  });
});
