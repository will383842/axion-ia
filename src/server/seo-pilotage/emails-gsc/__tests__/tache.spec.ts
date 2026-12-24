// O12 : lecture de la boîte dédiée. `fetch` doublé : aucun appel réseau. Le VRAI client Zoho est joué.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLE_EMAILS_GSC,
  ENTETES_MAX_PAR_PASSAGE,
  tacheEmailsGsc,
  type AlerteEmailsGsc,
} from "../index";

const ENV = {
  SEO_EMAILS_GSC_ENABLED: "true",
  GSC_BOITE_ZOHO_CLIENT_ID: "id-essai",
  GSC_BOITE_ZOHO_CLIENT_SECRET: "secret-essai",
  GSC_BOITE_ZOHO_REFRESH_TOKEN: "jeton-essai",
  GSC_BOITE_ZOHO_ACCOUNT_ID: "42",
};
const T0 = new Date("2026-12-24T12:00:00Z");
const SIGNE = "mx.zohomail.eu; dkim=pass header.d=google.com; dmarc=pass header.from=google.com";
const SENSIBLE = "TEXTE-SENSIBLE-DU-MESSAGE";

interface Msg {
  id: string;
  de?: string;
  objet?: string;
  resume?: string;
  ar?: string;
  messageId?: string;
  spam?: boolean;
  age?: number;
  entetesEnormes?: boolean;
  /** Statut HTTP de la lecture des en-têtes de CE message. */
  statutEntetes?: number;
}

function monde(messages: Msg[], panne: { statut?: number; reseau?: boolean } = {}) {
  const appels: Array<{ methode: string; url: string }> = [];
  const p = { ...panne };
  const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
  const fetcher = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u);
    appels.push({ methode: init?.method ?? "GET", url });
    if (p.reseau) throw new TypeError(`fetch failed ${SENSIBLE}`);
    if (url.includes("/oauth/")) {
      return p.statut
        ? rep({ error: "invalid_code" })
        : rep({ access_token: "j", expires_in: 3600 });
    }
    if (url.endsWith("/api/accounts")) return rep({ data: [{ accountId: "42" }] });
    if (url.endsWith("/folders")) {
      return rep({
        data: [
          { folderId: "900", folderType: "Inbox" },
          { folderId: "901", folderType: "Spam" },
        ],
      });
    }
    if (url.includes("/messages/view")) {
      const q = new URL(url).searchParams;
      const spam = q.get("folderId") === "901";
      const debut = Number(q.get("start")) - 1;
      return rep({
        data: messages
          .filter((m) => (m.spam ?? false) === spam)
          .slice(debut, debut + 200)
          .map((m) => ({
            messageId: m.id,
            folderId: spam ? "901" : "900",
            fromAddress: m.de ?? "sc-noreply@google.com",
            subject: m.objet ?? `Action manuelle appliquée à https://axion-ia.com/ ${SENSIBLE}`,
            summary: m.resume ?? SENSIBLE,
            receivedTime: String(T0.getTime() - (m.age ?? 60_000)),
          })),
      });
    }
    const entete = /messages\/([^/]+)\/header/.exec(url);
    const m = messages.find((x) => x.id === entete?.[1]);
    if (!m) throw new Error("route inattendue");
    if (m.statutEntetes) return rep({}, m.statutEntetes);
    return rep({
      data: {
        headerContent: {
          From: [`Google Search Console <${m.de ?? "sc-noreply@google.com"}>`],
          "Message-ID": [m.messageId ?? `<${m.id}@google.com>`],
          "Authentication-Results": [m.ar ?? SIGNE],
          ...(m.entetesEnormes ? { "X-Gros": ["z".repeat(6_000_000)] } : {}),
        },
      },
    });
  });
  let valeur: unknown = null;
  const findUnique = vi.fn(async () => (valeur ? { value: valeur } : null));
  const upsert = vi.fn(async (a: { create: { value: unknown } }) => {
    valeur = JSON.parse(JSON.stringify(a.create.value));
    return {};
  });
  const alertes: AlerteEmailsGsc[] = [];
  const alerter = vi.fn(async (a: AlerteEmailsGsc) => {
    alertes.push(a);
    return true;
  });
  const passer = (env: Record<string, string> = ENV, maintenant = T0) =>
    tacheEmailsGsc({
      prisma: { contentGenConfig: { findUnique, upsert } } as never,
      env,
      fetcher: fetcher as unknown as typeof fetch,
      alerter,
      maintenant: () => maintenant,
    });
  return {
    passer,
    appels,
    alertes,
    alerter,
    fetcher,
    findUnique,
    upsert,
    panne: p,
    etat: () => valeur,
  };
}

const journaux: string[] = [];
beforeEach(() => {
  journaux.length = 0;
  for (const n of ["log", "warn", "error", "info"] as const) {
    vi.spyOn(console, n).mockImplementation((...a: unknown[]) => void journaux.push(a.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

describe("O12 : éteint, ou sans identifiants", () => {
  it.each([
    ["éteint", { ...ENV, SEO_EMAILS_GSC_ENABLED: "TRUE" }, "eteint"],
    ["absent", {}, "eteint"],
    ["sans identifiants", { SEO_EMAILS_GSC_ENABLED: "true" }, "identifiants_absents"],
    [
      "les identifiants de contact@ ne servent jamais de repli",
      {
        SEO_EMAILS_GSC_ENABLED: "true",
        ZOHO_MAIL_CLIENT_ID: "a",
        ZOHO_MAIL_CLIENT_SECRET: "b",
        ZOHO_MAIL_REFRESH_TOKEN: "c",
      },
      "identifiants_absents",
    ],
    [
      "même jeton que contact@",
      { ...ENV, ZOHO_MAIL_REFRESH_TOKEN: "jeton-essai" },
      "boite_non_dediee",
    ],
    ["même compte que contact@", { ...ENV, ZOHO_MAIL_ACCOUNT_ID: "42" }, "boite_non_dediee"],
    [
      "base factice du build",
      { ...ENV, DATABASE_URL: "postgresql://stub.invalid/x" },
      "build_stub",
    ],
  ])("%s : aucune lecture, écriture ni appel", async (_n, env, motif) => {
    const m = monde([{ id: "1" }]);
    expect(await m.passer(env as Record<string, string>)).toEqual({ issue: "saute", motif });
    expect(m.fetcher).not.toHaveBeenCalled();
    expect(m.findUnique).not.toHaveBeenCalled();
    expect(m.upsert).not.toHaveBeenCalled();
    expect(m.alerter).not.toHaveBeenCalled();
  });
});

describe("O12 : compte découvert par l'API", () => {
  const { GSC_BOITE_ZOHO_ACCOUNT_ID: _sans, ...SANS_COMPTE } = ENV;
  it("🔴 c'est celui de contact@ : aucun message lu, rien d'écrit", async () => {
    const m = monde([{ id: "1" }]);
    expect(await m.passer({ ...SANS_COMPTE, ZOHO_MAIL_ACCOUNT_ID: "42" })).toEqual({
      issue: "saute",
      motif: "boite_non_dediee",
    });
    expect(m.appels.some((a) => /folders|messages/.test(a.url))).toBe(false);
    expect(m.upsert).not.toHaveBeenCalled();
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("c'est un autre compte : la boîte est lue", async () => {
    const m = monde([{ id: "1" }]);
    expect(await m.passer({ ...SANS_COMPTE, ZOHO_MAIL_ACCOUNT_ID: "4" })).toMatchObject({
      alertes: 1,
    });
  });
});

describe("O12 : messages", () => {
  it("vrai message d'action manuelle : une alerte grave, sans aucun texte du message", async () => {
    const m = monde([{ id: "1" }]);
    expect(await m.passer()).toMatchObject({ issue: "fait", authentiques: 1, alertes: 1 });
    expect(m.alertes).toHaveLength(1);
    expect(m.alertes[0]).toMatchObject({ grave: true });
    expect(m.alertes[0]!.titre).toContain("action manuelle");
    const sorties = JSON.stringify([m.alertes, m.etat(), journaux]);
    expect(sorties).not.toContain(SENSIBLE);
    expect(sorties).not.toMatch(/@google|jeton-essai|secret-essai/);
  });

  it("problème de sécurité rangé dans le spam : alerte aussi", async () => {
    const m = monde([{ id: "1", spam: true, objet: "Security issues detected on axion-ia.com" }]);
    await m.passer();
    expect(m.alertes[0]!.titre).toContain("sécurité");
  });

  it("un message qui ne nomme pas notre site alerte en le disant", async () => {
    const m = monde([{ id: "1", objet: "Manual action applied to example.com", resume: "" }]);
    await m.passer();
    expect(m.alertes[0]!.quoi).toContain("ne nomme pas");
  });

  it("autre message de Google : compté, pas d'alerte", async () => {
    const m = monde([{ id: "1", objet: "Vos performances de novembre" }]);
    expect(await m.passer()).toMatchObject({ authentiques: 1, alertes: 0 });
    expect(m.alerter).not.toHaveBeenCalled();
  });

  it("🔴 message prouvé de Google mais non reconnu : un avis technique, jamais le silence", async () => {
    const m = monde([
      { id: "1", objet: `Votre site ne respecte pas nos consignes ${SENSIBLE}` },
      { id: "2", objet: "Nouveau propriétaire" },
    ]);
    expect(await m.passer()).toMatchObject({ authentiques: 2, alertes: 0, nonReconnus: 2 });
    await m.passer();
    expect(m.alertes).toHaveLength(1);
    expect(m.alertes[0]).toMatchObject({ grave: false });
    expect(m.alertes[0]!.titre).toContain("non reconnu");
    expect(JSON.stringify([m.alertes, m.etat(), journaux])).not.toContain(SENSIBLE);
  });

  it("avis « non reconnu » non parti : repris au passage suivant", async () => {
    const m = monde([{ id: "1", objet: "Objet neuf" }]);
    m.alerter.mockResolvedValueOnce(false);
    expect(await m.passer()).toMatchObject({ enAttente: 1 });
    expect(await m.passer()).toMatchObject({ enAttente: 0, nonReconnus: 1 });
  });

  it("autre adresse de google.com, signée : un avis technique, pas d'alerte grave", async () => {
    const m = monde([{ id: "1", de: "calendar-notification@google.com" }]);
    expect(await m.passer()).toMatchObject({ authentiques: 1, alertes: 0, nonReconnus: 1 });
    expect(m.alertes).toHaveLength(1);
    expect(m.alertes[0]).toMatchObject({ grave: false });
  });

  it("🔴 un message dont les en-têtes échouent toujours ne bloque pas les suivants", async () => {
    const m = monde([
      { id: "casse", age: 120_000, statutEntetes: 500 },
      { id: "vrai", age: 60_000 },
    ]);
    expect(await m.passer()).toEqual({ issue: "saute", motif: "boite_injoignable" });
    expect(m.alertes.filter((a) => a.grave)).toHaveLength(1);
    await m.passer();
    expect(m.alertes.filter((a) => a.grave)).toHaveLength(1);
    expect(m.etat()).toMatchObject({ panneDepuis: T0.toISOString() });
  });

  it("panne générale des en-têtes : trois essais au plus par passage", async () => {
    const m = monde(Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, statutEntetes: 500 })));
    await m.passer();
    expect(m.appels.filter((a) => a.url.includes("/header"))).toHaveLength(3);
  });

  it("faux expéditeur : jamais d'alerte grave, un seul avis technique", async () => {
    const m = monde([
      { id: "1", ar: "mx.zohomail.eu; dkim=none; spf=fail; dmarc=fail header.from=google.com" },
      { id: "2", ar: "mx.zohomail.eu; dkim=pass header.d=example.com" },
    ]);
    expect(await m.passer()).toMatchObject({ nonProuves: 2, authentiques: 0, alertes: 0 });
    expect(m.alertes.filter((a) => a.grave)).toHaveLength(0);
    expect(m.alertes).toHaveLength(1);
  });

  it("autre expéditeur, même s'il affiche Google : en-têtes jamais lus", async () => {
    const m = monde([{ id: "1", de: "Search Console sc-noreply@google.com <x@example.com>" }]);
    expect(await m.passer()).toMatchObject({ lus: 1, authentiques: 0, nonProuves: 0 });
    expect(m.appels.some((a) => a.url.includes("/header"))).toBe(false);
  });

  it("double lecture : une seule alerte, en-têtes lus une seule fois", async () => {
    const m = monde([{ id: "1" }]);
    await m.passer();
    await m.passer();
    expect(m.alertes).toHaveLength(1);
    expect(m.appels.filter((a) => a.url.includes("/header"))).toHaveLength(1);
  });

  it("le même message transféré deux fois porte la même clé d'alerte", async () => {
    const m = monde([
      { id: "1", messageId: "<m@google.com>" },
      { id: "2", messageId: "<m@google.com>" },
    ]);
    await m.passer();
    // Une seule, même quand Redis (la mémoire de `alerter`) est vide.
    expect(m.alertes).toHaveLength(1);
  });

  it("alerte non partie : le message est repris au passage suivant", async () => {
    const m = monde([{ id: "1" }]);
    m.alerter.mockResolvedValueOnce(false);
    expect(await m.passer()).toMatchObject({ alertes: 0, enAttente: 1 });
    expect(await m.passer()).toMatchObject({ alertes: 1, enAttente: 0 });
  });

  it("en-têtes énormes : message écarté, les autres sont lus", async () => {
    const m = monde([{ id: "1", entetesEnormes: true }, { id: "2" }]);
    expect(await m.passer()).toMatchObject({ illisibles: 1, authentiques: 1, alertes: 1 });
  });

  it("objet énorme : classé et borné", async () => {
    const m = monde([{ id: "1", objet: `Action manuelle axion-ia.com ${"x".repeat(1_000_000)}` }]);
    expect(await m.passer()).toMatchObject({ alertes: 1 });
    expect(JSON.stringify(m.alertes).length).toBeLessThan(2_000);
  });

  it("afflux de faux messages : plafonné, le vrai passe au passage suivant", async () => {
    const faux = Array.from({ length: ENTETES_MAX_PAR_PASSAGE }, (_, i) => ({
      id: `f${i}`,
      ar: "mx.zohomail.eu; dkim=none",
      age: 120_000,
    }));
    const m = monde([{ id: "vrai", age: 60_000 }, ...faux]);
    expect(await m.passer()).toMatchObject({ alertes: 0, enAttente: 1 });
    expect(await m.passer()).toMatchObject({ alertes: 1, enAttente: 0 });
  });

  it("lecture seule : seulement des GET, sauf le jeton ; ni contenu ni pièce jointe ; que Zoho", async () => {
    const m = monde([{ id: "1" }]);
    await m.passer();
    for (const a of m.appels) {
      expect(new URL(a.url).hostname).toMatch(/^(accounts|mail)\.zoho\.eu$/);
      expect(a.url).not.toMatch(/\/content|attachment/);
      expect(a.methode).toBe(a.url.includes("/oauth/v2/token") ? "POST" : "GET");
    }
  });
});

describe("O12 : boîte injoignable", () => {
  it.each([
    ["réseau", { reseau: true }, "boite_injoignable"],
    ["jeton refusé", { statut: 401 }, "boite_refusee"],
  ])("%s : saut avec motif, sans exception ni détail", async (_n, panne, motif) => {
    const m = monde([{ id: "1" }], panne);
    expect(await m.passer()).toEqual({ issue: "saute", motif });
    expect(m.alerter).not.toHaveBeenCalled();
    expect(JSON.stringify([m.etat(), journaux])).not.toContain(SENSIBLE);
  });

  it("panne de plus de 24 h : une alerte technique, une seule clé, puis retour à la normale", async () => {
    const m = monde([{ id: "1" }], { reseau: true });
    await m.passer();
    await m.passer(ENV, new Date(T0.getTime() + 25 * 3_600_000));
    await m.passer(ENV, new Date(T0.getTime() + 26 * 3_600_000));
    expect(new Set(m.alertes.map((a) => a.cle)).size).toBe(1);
    expect(m.alertes[0]).toMatchObject({ grave: false });
    m.panne.reseau = false;
    expect(await m.passer(ENV, new Date(T0.getTime() + 27 * 3_600_000))).toMatchObject({
      issue: "fait",
      alertes: 1,
    });
    expect(m.etat()).toMatchObject({ panneDepuis: null });
  });

  it("état illisible en base : aucun appel à la boîte", async () => {
    const m = monde([{ id: "1" }]);
    m.findUnique.mockRejectedValueOnce(new Error(SENSIBLE));
    expect(await m.passer()).toEqual({ issue: "saute", motif: "etat_illisible" });
    expect(m.fetcher).not.toHaveBeenCalled();
  });

  it("n'écrit que sa propre clé", async () => {
    const m = monde([{ id: "1" }]);
    await m.passer();
    expect(
      m.upsert.mock.calls.every(
        ([a]) => (a as never as { where: { key: string } }).where.key === CLE_EMAILS_GSC,
      ),
    ).toBe(true);
  });
});
