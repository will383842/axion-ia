import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clientDouble,
  creerPrisma,
  empreinte,
  etatVierge,
  message,
  type EtatBase,
} from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import { interrupteurAllume, passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
const fetchEspion = vi.fn();
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  delete process.env["ZOHO_MAIL_CLIENT_ID"];
  reinitialiserJournaux();
  fetchEspion.mockReset();
  vi.stubGlobal("fetch", fetchEspion);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("🔴 la synchronisation est ÉTEINTE par défaut", () => {
  it("l'interrupteur ne s'allume que sur « true »", () => {
    expect(interrupteurAllume({})).toBe(false);
    expect(interrupteurAllume({ ZOHO_ENVOYES_SYNC: "false" })).toBe(false);
    expect(interrupteurAllume({ ZOHO_ENVOYES_SYNC: "1" })).toBe(false);
    expect(interrupteurAllume({ ZOHO_ENVOYES_SYNC: " true " })).toBe(true);
  });

  it("absent ou « false » : aucun appel réseau, aucune lecture de base, dit une seule fois", async () => {
    const { client, listerMessagesEnvoyes } = clientDouble([message({ messageId: "1" })]);
    for (const valeur of [undefined, "false"]) {
      if (valeur === undefined) delete process.env["ZOHO_ENVOYES_SYNC"];
      else process.env["ZOHO_ENVOYES_SYNC"] = valeur;
      const r = await passerEnvoyesZoho({ client });
      expect(r.suspendu).toBe("eteint");
    }
    expect(listerMessagesEnvoyes).not.toHaveBeenCalled();
    expect(fetchEspion).not.toHaveBeenCalled();
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    expect(prisma.setting.findUnique).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});

describe("arrêts sans lever", () => {
  it("`stub.invalid` : aucun appel", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await passerEnvoyesZoho({});
    expect(r.suspendu).toBe("build");
    expect(fetchEspion).not.toHaveBeenCalled();
  });

  it("configuration Zoho absente : aucun fetch, dit une fois", async () => {
    expect((await passerEnvoyesZoho({})).suspendu).toBe("config-absente");
    expect((await passerEnvoyesZoho({})).suspendu).toBe("config-absente");
    expect(fetchEspion).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("table absente (P2021) : curseur intact, rien n'est levé", async () => {
    etat.connus.apporteur.length = 0;
    etat.connus.submission.push(empreinte("camille@exemple.fr"));
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    prisma.emailZohoEnvoye.createMany.mockRejectedValue(
      Object.assign(new Error("x"), { code: "P2021" }),
    );
    const { client } = clientDouble([message({ messageId: "1" })]);
    const r = await passerEnvoyesZoho({ client });
    expect(r.suspendu).toBe("table-absente");
    expect(etat.curseur).toBeNull();
  });

  it("Zoho en erreur : curseur intact, pas de levée, une erreur comptée", async () => {
    const { client, listerMessagesEnvoyes } = clientDouble([]);
    listerMessagesEnvoyes.mockRejectedValue(new Error("camille@exemple.fr illisible"));
    const r = await passerEnvoyesZoho({ client });
    expect(r).toMatchObject({ suspendu: "zoho-injoignable", erreurs: 1 });
    expect(etat.curseur).toBeNull();
    // Alerte Sentry : le nom neutre de l'erreur, jamais son message (il cite une adresse).
    const { captureWorkerError } = await import("@/server/queue/lib/sentry-worker");
    const envoyes = vi.mocked(captureWorkerError).mock.calls.map((c) => String(c[3]));
    expect(envoyes.some((m) => m.includes("dossier Envoyés illisible"))).toBe(true);
    expect(envoyes.join(" ")).not.toContain("camille@");
  });
});
