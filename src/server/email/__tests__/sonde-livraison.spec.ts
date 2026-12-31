// Lot L4e : la sonde de livraison. Verdict pur, interrupteur éteint = rien, machine à états
// (envoi puis lecture), et sonde écartée de tous les relevés Zoho.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ prisma: null as unknown, alertes: [] as string[] }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (_a: string, _b: string, _c: unknown, e: Error) => h.alertes.push(e.message),
}));

import { normaliserEntetes } from "@/lib/commercial-application/reponse-entrante";
import { creerClientZohoMail } from "@/server/zoho-mail/client";
import {
  ADRESSE_SONDE,
  CLE_DERNIER,
  CLE_ETAT,
  type ClientSonde,
  passerSondeLivraison,
  reinitialiserJournauxSonde,
  verdictSonde,
  lireDerniereSonde,
} from "../sonde-livraison";
import { mentionneLaSonde, sondeLivraisonAllumee } from "../sonde-livraison-adresse";

const BONS = normaliserEntetes({
  "Message-ID": "<abc@axion-ia.com>",
  "Authentication-Results":
    "mx.zohomail.eu; spf=pass smtp.mailfrom=axion-ia.com; dkim=pass header.i=@axion-ia.com; dmarc=pass header.from=axion-ia.com",
});
const T0 = new Date("2026-12-14T06:17:00Z");

describe("verdictSonde (pur)", () => {
  it("spf, dkim, dmarc pass + Message-ID intact + délai court = ok", () => {
    const v = verdictSonde(BONS, {
      messageIdEnvoye: "abc@axion-ia.com",
      envoyeLe: T0,
      recuLe: new Date(T0.getTime() + 20_000),
    });
    expect(v).toMatchObject({ ok: true, spf: "pass", dkim: "pass", dmarc: "pass" });
    expect(v.messageIdIntact).toBe(true);
    expect(v.delaiMs).toBe(20_000);
    expect(v.problemes).toEqual([]);
  });

  it("un échec DKIM, un DMARC absent et un Message-ID réécrit sont chacun nommés", () => {
    const v = verdictSonde(
      normaliserEntetes({
        "Message-ID": "<autre@zeptomail.eu>",
        "Authentication-Results": "mx; spf=pass; dkim=fail",
      }),
      { messageIdEnvoye: "<abc@axion-ia.com>" },
    );
    expect(v.ok).toBe(false);
    expect(v.dkim).toBe("fail");
    expect(v.dmarc).toBe("absent");
    expect(v.messageIdIntact).toBe(false);
    expect(v.problemes.join(" | ")).toMatch(/DKIM.*DMARC.*Message-ID/);
  });

  it("repli sur Received-SPF ; sans contexte le Message-ID n'est pas vérifiable (ni bon ni mauvais)", () => {
    const v = verdictSonde(
      normaliserEntetes({
        "Received-SPF": "pass (zoho: domain of axion-ia.com designates ...)",
        "Authentication-Results": "mx; dkim=pass; dmarc=pass",
      }),
    );
    expect(v.spf).toBe("pass");
    expect(v.messageIdIntact).toBeNull();
    expect(v.ok).toBe(true);
  });

  it("un délai de plus de 10 minutes n'est pas un bon verdict", () => {
    const v = verdictSonde(BONS, {
      envoyeLe: T0,
      recuLe: new Date(T0.getTime() + 11 * 60_000),
    });
    expect(v.ok).toBe(false);
    expect(v.problemes[0]).toMatch(/lent/);
  });
});

describe("l'adresse de la sonde", () => {
  it("est reconnue sous toutes ses écritures, jamais confondue", () => {
    expect(mentionneLaSonde(`Sonde <${ADRESSE_SONDE.toUpperCase()}>`)).toBe(true);
    expect(mentionneLaSonde("a@b.fr", ADRESSE_SONDE)).toBe(true);
    expect(mentionneLaSonde("contact@axion-ia.com", undefined, "")).toBe(false);
  });
  it("l'interrupteur ne s'allume que sur « true »", () => {
    expect(sondeLivraisonAllumee({})).toBe(false);
    expect(sondeLivraisonAllumee({ SONDE_LIVRAISON_ENABLED: "1" })).toBe(false);
    expect(sondeLivraisonAllumee({ SONDE_LIVRAISON_ENABLED: " true " })).toBe(true);
  });
});

function prismaMemoire() {
  const m = new Map<string, unknown>();
  return {
    store: m,
    setting: {
      findUnique: vi.fn(async (a: { where: { key: string } }) =>
        m.has(a.where.key) ? { value: m.get(a.where.key) } : null,
      ),
      upsert: vi.fn(async (a: { where: { key: string }; update: { value: unknown } }) => {
        m.set(a.where.key, a.update.value);
        return {};
      }),
    },
  };
}

describe("passerSondeLivraison", () => {
  let base: ReturnType<typeof prismaMemoire>;
  beforeEach(() => {
    base = prismaMemoire();
    h.prisma = base;
    h.alertes.length = 0;
    process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
    process.env["SONDE_LIVRAISON_ENABLED"] = "true";
    process.env["ZOHO_MAIL_CLIENT_ID"] = "i";
    process.env["ZOHO_MAIL_CLIENT_SECRET"] = "s";
    process.env["ZOHO_MAIL_REFRESH_TOKEN"] = "r";
    reinitialiserJournauxSonde();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env["SONDE_LIVRAISON_ENABLED"];
    for (const k of ["ZOHO_MAIL_CLIENT_ID", "ZOHO_MAIL_CLIENT_SECRET", "ZOHO_MAIL_REFRESH_TOKEN"]) {
      delete process.env[k];
    }
    vi.restoreAllMocks();
  });

  it("éteint : aucune lecture de base, aucun envoi, aucun appel Zoho", async () => {
    for (const v of [undefined, "false"]) {
      if (v === undefined) delete process.env["SONDE_LIVRAISON_ENABLED"];
      else process.env["SONDE_LIVRAISON_ENABLED"] = v;
      const envoyer = vi.fn();
      const client = {
        listerMessagesRecus: vi.fn(),
        listerMessagesIndesirables: vi.fn(),
        lireEntetes: vi.fn(),
      };
      const r = await passerSondeLivraison({ maintenant: T0, envoyer, client });
      expect(r.action).toBe("eteint");
      expect(envoyer).not.toHaveBeenCalled();
      expect(client.listerMessagesRecus).not.toHaveBeenCalled();
      expect(base.setting.findUnique).not.toHaveBeenCalled();
    }
  });

  it("envoie vers la sonde seule, puis rend son verdict au passage suivant, puis se tait", async () => {
    const envoyer = vi.fn(
      async (_p: { to: string; subject: string; html: string; text: string }) => ({
        messageId: "<abc@axion-ia.com>",
      }),
    );
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("envoyee");
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(envoyer.mock.calls[0]?.[0].to).toBe(ADRESSE_SONDE);
    const jeton = (base.store.get(CLE_ETAT) as { jeton: string }).jeton;

    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({
        complet: true,
        messages: [
          {
            messageId: "z1",
            folderId: "f1",
            fromAddress: "contact@axion-ia.com",
            subject: `Sonde de livraison Axion-IA.com ${jeton}`,
            summary: "",
            receivedAt: new Date(T0.getTime() + 15_000),
          },
        ],
      })),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(async () => BONS),
    };
    const t1 = new Date(T0.getTime() + 10 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t1, client })).action).toBe("verdict-ok");
    const dernier = await lireDerniereSonde();
    expect(dernier?.etat).toBe("recu");
    expect(dernier?.verdict?.ok).toBe(true);
    expect(base.store.get(CLE_ETAT)).toEqual({ vide: true });
    expect(h.alertes).toEqual([]);

    const t2 = new Date(T0.getTime() + 20 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t2, envoyer, client })).action).toBe("rien");
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("attend, puis conclut « non reçu » après 30 minutes, avec une alerte neutre", async () => {
    const envoyer = vi.fn(
      async (_p: { to: string; subject: string; html: string; text: string }) => ({
        messageId: "<abc@axion-ia.com>",
      }),
    );
    await passerSondeLivraison({ maintenant: T0, envoyer });
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [] })),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(),
    };
    const t1 = new Date(T0.getTime() + 10 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t1, client })).action).toBe("en-attente");
    expect(h.alertes).toEqual([]);
    const t2 = new Date(T0.getTime() + 35 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t2, client })).action).toBe("non-recu");
    expect((base.store.get(CLE_DERNIER) as { etat: string }).etat).toBe("non-recu");
    expect(h.alertes).toHaveLength(1);
    expect(h.alertes[0]).not.toContain("@");
  });

  it("une boîte illisible après 35 min n'est PAS « non reçu » (pas de fausse alerte)", async () => {
    const envoyer = vi.fn(
      async (_p: { to: string; subject: string; html: string; text: string }) => ({
        messageId: "<abc@axion-ia.com>",
      }),
    );
    await passerSondeLivraison({ maintenant: T0, envoyer });
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => {
        throw new Error("zoho 500");
      }),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(),
    };
    const t2 = new Date(T0.getTime() + 35 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t2, client })).action).toBe("en-attente");
    expect(h.alertes).toEqual([]);
    expect(base.store.has(CLE_DERNIER)).toBe(false);
  });

  it("un état de la veille est conclu à SA date, puis la sonde du jour part", async () => {
    const envoyer = vi.fn(
      async (_p: { to: string; subject: string; html: string; text: string }) => ({
        messageId: "<n@axion-ia.com>",
      }),
    );
    await passerSondeLivraison({ maintenant: T0, envoyer });
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [] })),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(),
    };
    const lendemain = new Date(T0.getTime() + 24 * 3600_000);
    expect((await passerSondeLivraison({ maintenant: lendemain, envoyer, client })).action).toBe(
      "envoyee",
    );
    expect(base.store.get(CLE_DERNIER) as { jour: string; etat: string }).toMatchObject({
      jour: "2026-12-14",
      etat: "non-recu",
    });
    expect((base.store.get(CLE_ETAT) as { jour: string }).jour).toBe("2026-12-15");
    expect(envoyer).toHaveBeenCalledTimes(2);
  });

  const doublure = (p: { to: string; subject: string; html: string; text: string }) =>
    Promise.resolve({ messageId: "<abc@axion-ia.com>", _p: p }).then(({ messageId }) => ({
      messageId,
    }));
  const messageSonde = (jeton: string) => ({
    messageId: "z1",
    folderId: "f1",
    fromAddress: "contact@axion-ia.com",
    subject: `Sonde de livraison Axion-IA.com ${jeton}`,
    summary: "",
    receivedAt: new Date(T0.getTime() + 15_000),
  });

  it("lireEntetes qui échoue : sonde du jour reprise au suivant, jamais « erreur »", async () => {
    await passerSondeLivraison({ maintenant: T0, envoyer: doublure });
    const jeton = (base.store.get(CLE_ETAT) as { jeton: string }).jeton;
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [messageSonde(jeton)] })),
      listerMessagesIndesirables: vi.fn(),
      lireEntetes: vi.fn(async () => {
        throw new Error("zoho 500");
      }),
    };
    const t1 = new Date(T0.getTime() + 10 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t1, client })).action).toBe("en-attente");
    expect(base.store.has(CLE_DERNIER)).toBe(false);
    expect(h.alertes).toEqual([]);
  });

  it("lireEntetes qui échoue sur un état de la veille : état vidé, sonde du jour envoyée", async () => {
    await passerSondeLivraison({ maintenant: T0, envoyer: doublure });
    const jeton = (base.store.get(CLE_ETAT) as { jeton: string }).jeton;
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [messageSonde(jeton)] })),
      listerMessagesIndesirables: vi.fn(),
      lireEntetes: vi.fn(async () => {
        throw new Error("zoho 500");
      }),
    };
    const envoyer = vi.fn(doublure);
    const lendemain = new Date(T0.getTime() + 24 * 3600_000);
    expect((await passerSondeLivraison({ maintenant: lendemain, envoyer, client })).action).toBe(
      "envoyee",
    );
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect((base.store.get(CLE_ETAT) as { jour: string }).jour).toBe("2026-12-15");
  });

  it("état provisoire écrit AVANT l'envoi : si l'écriture finale échoue, pas de second envoi", async () => {
    const ordre: string[] = [];
    base.setting.upsert.mockImplementation(async (a: { update: { value: unknown } }) => {
      ordre.push("ecrit");
      if (ordre.filter((o) => o === "ecrit").length === 2) throw new Error("base");
      base.store.set(CLE_ETAT, a.update.value);
      return {};
    });
    const envoyer = vi.fn(
      async (p: { to: string; subject: string; html: string; text: string }) => {
        ordre.push("envoi");
        return doublure(p);
      },
    );
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("erreur");
    expect(ordre).toEqual(["ecrit", "envoi", "ecrit"]);
    const provisoire = base.store.get(CLE_ETAT) as { jeton: string; messageId: string };
    expect(provisoire.jeton).toBeTruthy();

    // Le passage suivant cherche le message (jeton) : aucun nouvel envoi.
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [] })),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(),
    };
    const t1 = new Date(T0.getTime() + 10 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t1, envoyer, client })).action).toBe(
      "en-attente",
    );
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("arrivé en indésirables : verdict à corriger nommant les indésirables, pas « non reçu »", async () => {
    await passerSondeLivraison({ maintenant: T0, envoyer: doublure });
    const jeton = (base.store.get(CLE_ETAT) as { jeton: string }).jeton;
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [] })),
      listerMessagesIndesirables: vi.fn(async () => ({
        complet: true,
        messages: [messageSonde(jeton)],
      })),
      lireEntetes: vi.fn(async () => BONS),
    };
    const t2 = new Date(T0.getTime() + 35 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t2, client })).action).toBe(
      "verdict-a-corriger",
    );
    const dernier = await lireDerniereSonde();
    expect(dernier?.etat).toBe("recu");
    expect(dernier?.verdict?.ok).toBe(false);
    expect(dernier?.verdict?.problemes).toContain("arrivé en indésirables");
    expect(h.alertes.join(" ")).toContain("indésirables");
  });

  it("indésirables illisibles : pas de « non reçu » sur une preuve incomplète", async () => {
    await passerSondeLivraison({ maintenant: T0, envoyer: doublure });
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({ complet: true, messages: [] })),
      listerMessagesIndesirables: vi.fn(async () => {
        throw new Error("zoho 500");
      }),
      lireEntetes: vi.fn(),
    };
    const t2 = new Date(T0.getTime() + 35 * 60_000);
    expect((await passerSondeLivraison({ maintenant: t2, client })).action).toBe("en-attente");
    expect(base.store.has(CLE_DERNIER)).toBe(false);
  });

  it("trop tard dans la matinée pour être relue le jour même : aucun envoi", async () => {
    const envoyer = vi.fn();
    const tard = new Date("2026-12-14T06:50:00Z");
    expect((await passerSondeLivraison({ maintenant: tard, envoyer })).action).toBe("trop-tard");
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("sans configuration Zoho : aucun envoi", async () => {
    delete process.env["ZOHO_MAIL_CLIENT_ID"];
    const envoyer = vi.fn();
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("config-absente");
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("une erreur d'écriture en base n'est pas un envoi refusé", async () => {
    base.setting.upsert.mockRejectedValueOnce(new Error("base"));
    const envoyer = vi.fn(
      async (_p: { to: string; subject: string; html: string; text: string }) => ({
        messageId: "<abc@axion-ia.com>",
      }),
    );
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("erreur");
    expect(base.store.has(CLE_DERNIER)).toBe(false);
  });

  it("un envoi refusé est consigné et alerté, sans réessai le même jour", async () => {
    const envoyer = vi.fn(async () => {
      throw new Error("refus pour quelquun@exemple.fr");
    });
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("envoi-echec");
    expect((base.store.get(CLE_DERNIER) as { etat: string }).etat).toBe("envoi-echec");
    expect(h.alertes.join(" ")).not.toContain("quelquun@exemple.fr");
    expect((await passerSondeLivraison({ maintenant: T0, envoyer })).action).toBe("rien");
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("un envoi refusé vide l'état (CLE_ETAT) : la sonde du lendemain n'est pas bloquée", async () => {
    const refus = vi.fn(async (_p: { to: string; subject: string; html: string; text: string }) => {
      throw new Error("smtp refuse");
    });
    expect((await passerSondeLivraison({ maintenant: T0, envoyer: refus })).action).toBe(
      "envoi-echec",
    );
    expect(base.store.get(CLE_ETAT)).toEqual({ vide: true });
    expect((base.store.get(CLE_DERNIER) as { etat: string }).etat).toBe("envoi-echec");
    expect(h.alertes).toHaveLength(1);

    const bon = vi.fn(async (_p: { to: string; subject: string; html: string; text: string }) => ({
      messageId: "<abc@axion-ia.com>",
    }));
    const lendemain = new Date(T0.getTime() + 24 * 3600_000);
    expect((await passerSondeLivraison({ maintenant: lendemain, envoyer: bon })).action).toBe(
      "envoyee",
    );
    expect(bon).toHaveBeenCalledTimes(1);
  });
});

describe("la sonde est écartée de TOUS les relevés du client Zoho", () => {
  function fetchZoho(): typeof fetch {
    const ligne = (id: string, de: string, a: string) => ({
      messageId: id,
      folderId: "f1",
      fromAddress: de,
      toAddress: a,
      subject: "s",
      summary: "",
      receivedTime: String(Date.now()),
    });
    return (async (url: string | URL) => {
      const u = String(url);
      const rep = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
      if (u.includes("/oauth/v2/token")) {
        return new Response(JSON.stringify({ access_token: "t", expires_in: 3600 }));
      }
      if (u.endsWith("/folders")) return rep([{ folderType: "Inbox", folderId: "f1" }]);
      return rep([
        ligne("1", "client@exemple.fr", "contact@axion-ia.com"),
        ligne("2", "contact@axion-ia.com", ADRESSE_SONDE),
        ligne("3", "Sonde <" + ADRESSE_SONDE + ">", "contact@axion-ia.com"),
      ]);
    }) as typeof fetch;
  }
  const config = {
    clientId: "i",
    clientSecret: "s",
    refreshToken: "r",
    accountId: "acc",
    dc: "eu",
  };

  it("par défaut : seul le message du client est rendu", async () => {
    const c = creerClientZohoMail(config, fetchZoho());
    const r = await c.listerMessagesRecus(new Date(Date.now() - 3600_000));
    expect(r.messages.map((m) => m.messageId)).toEqual(["1"]);
  });

  it("la sonde elle-même, avec inclureSonde, retrouve son message", async () => {
    const c = creerClientZohoMail(config, fetchZoho(), { inclureSonde: true });
    const r = await c.listerMessagesRecus(new Date(Date.now() - 3600_000));
    expect(r.messages.map((m) => m.messageId)).toEqual(["1", "2", "3"]);
  });
});

describe("ce que le relais garde de References", () => {
  const entetes = (messageId: string, references?: string) =>
    normaliserEntetes({
      "Message-ID": messageId,
      ...(references ? { References: references } : {}),
      "Authentication-Results": "mx; spf=pass; dkim=pass; dmarc=pass",
    });
  const contexte = {
    messageIdEnvoye: "<abc@axion-ia.com>",
    referenceEnvoyee: "<sonde-j1@axion-ia.com>",
  };

  it("Message-ID réécrit mais References gardé : une information, pas une alerte", () => {
    const v = verdictSonde(
      entetes("<autre@zeptomail.eu>", "<sonde-j1@axion-ia.com> <autre2@x>"),
      contexte,
    );
    expect(v.messageIdIntact).toBe(false);
    expect(v.referencesGardees).toBe(true);
    expect(v.ok).toBe(true);
    expect(v.problemes).toEqual([]);
    expect(v.informations?.join(" ")).toMatch(/Message-ID réécrit.*References est gardé/);
  });

  it("Message-ID réécrit et References perdu : à corriger, les deux sont nommés", () => {
    const v = verdictSonde(entetes("<autre@zeptomail.eu>"), contexte);
    expect(v.referencesGardees).toBe(false);
    expect(v.ok).toBe(false);
    expect(v.problemes).toEqual(["Message-ID réécrit par le relais, et References non gardé"]);
  });

  it("Message-ID intact, References perdu : dit, sans alerte", () => {
    const v = verdictSonde(entetes("<abc@axion-ia.com>"), contexte);
    expect(v.ok).toBe(true);
    expect(v.informations?.join(" ")).toMatch(/References non gardé/);
  });

  it("sonde partie sans References (état d'avant) : non vérifiable, comme avant", () => {
    const v = verdictSonde(entetes("<autre@zeptomail.eu>"), {
      messageIdEnvoye: "<abc@axion-ia.com>",
    });
    expect(v.referencesGardees).toBeNull();
    expect(v.problemes).toEqual(["Message-ID réécrit par le relais"]);
  });
});

describe("la sonde envoie un References qu'elle relit", () => {
  it("envoi avec References, puis verdict bon quand le relais ne réécrit que le Message-ID", async () => {
    const base = prismaMemoire();
    h.prisma = base;
    h.alertes.length = 0;
    process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
    process.env["SONDE_LIVRAISON_ENABLED"] = "true";
    reinitialiserJournauxSonde();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let reference: string | undefined;
    let jeton = "";
    const client: ClientSonde = {
      listerMessagesRecus: vi.fn(async () => ({
        complet: true,
        messages: [
          {
            messageId: "z1",
            folderId: "f1",
            fromAddress: "contact@axion-ia.com",
            subject: `Sonde de livraison Axion-IA.com ${jeton}`,
            summary: "",
            receivedAt: new Date(T0.getTime() + 15_000),
          },
        ],
      })),
      listerMessagesIndesirables: vi.fn(async () => ({ complet: true, messages: [] })),
      lireEntetes: vi.fn(async () =>
        normaliserEntetes({
          "Message-ID": "<reecrit@zeptomail.eu>",
          References: reference ?? "",
          "Authentication-Results": "mx; spf=pass; dkim=pass; dmarc=pass",
        }),
      ),
    };
    await passerSondeLivraison({
      maintenant: T0,
      client,
      envoyer: async (p) => {
        reference = p.references;
        return { messageId: "<abc@axion-ia.com>" };
      },
    });
    jeton = (base.store.get(CLE_ETAT) as { jeton: string }).jeton;
    expect(reference).toBe(`<sonde-${jeton}@axion-ia.com>`);
    const r = await passerSondeLivraison({ maintenant: new Date(T0.getTime() + 600_000), client });
    expect(r.action).toBe("verdict-ok");
    expect(h.alertes).toEqual([]);
    delete process.env["SONDE_LIVRAISON_ENABLED"];
    vi.restoreAllMocks();
  });
});
