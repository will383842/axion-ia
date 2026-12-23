// @vitest-environment node
// S6-RETOUCHES-2 : le classement face au VRAI nodemailer et au pool de `client.ts`, contre un faux
// relais SMTP local (127.0.0.1, port libre). Aucun e-mail réel ne part.
import { createServer, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("bullmq", () => ({ Worker: class {}, DelayedError: class extends Error {} }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { classerEchecEnvoi } from "../email-worker";

type Coupure = "accueil" | "mail-from-reutilisee" | "data" | "apres-point-final";

async function fauxRelais(coupure: Coupure) {
  const vu = { connexions: 0, mailFrom: 0, data: 0, messagesAcceptes: 0 };
  const sockets = new Set<Socket>();
  const serveur: Server = createServer((s) => {
    sockets.add(s);
    s.on("error", () => undefined);
    vu.connexions += 1;
    if (coupure === "accueil") return void s.destroy();
    let enDonnees = false;
    let recu = "";
    s.write("220 faux-relais ESMTP\r\n");
    s.on("data", (bloc) => {
      recu += bloc.toString("latin1");
      if (enDonnees) {
        if (coupure === "data") return void s.destroy();
        const fin = recu.indexOf("\r\n.\r\n");
        if (fin === -1) return;
        if (coupure === "apres-point-final") return void s.destroy();
        recu = recu.slice(fin + 5);
        enDonnees = false;
        vu.messagesAcceptes += 1;
        return void s.write("250 OK\r\n");
      }
      let n: number;
      while (!enDonnees && (n = recu.indexOf("\r\n")) !== -1) {
        const ligne = recu.slice(0, n).toUpperCase();
        recu = recu.slice(n + 2);
        if (ligne.startsWith("MAIL FROM")) {
          vu.mailFrom += 1;
          if (coupure === "mail-from-reutilisee" && vu.mailFrom === 2) return void s.destroy();
          s.write("250 OK\r\n");
        } else if (ligne === "DATA") {
          vu.data += 1;
          enDonnees = true;
          s.write("354 go\r\n");
        } else {
          s.write("250 OK\r\n");
        }
      }
    });
  });
  await new Promise<void>((r) => serveur.listen(0, "127.0.0.1", r));
  const { port } = serveur.address() as { port: number };
  return {
    port,
    vu,
    fermer: () => {
      for (const s of sockets) s.destroy();
      serveur.close();
    },
  };
}

let fermer: (() => void) | undefined;

afterEach(() => {
  fermer?.();
  fermer = undefined;
  vi.unstubAllEnvs();
});

/** Le `sendEmail` de production (mêmes options de pool), pointé sur le faux relais. */
async function monter(coupure: Coupure) {
  const relais = await fauxRelais(coupure);
  fermer = relais.fermer;
  vi.stubEnv("SMTP_HOST", "127.0.0.1");
  vi.stubEnv("SMTP_PORT", String(relais.port));
  vi.stubEnv("SMTP_USER", "");
  vi.stubEnv("SMTP_PASS", "");
  vi.resetModules();
  const { sendEmail } = await import("@/lib/email/client");
  const envoyer = () =>
    sendEmail({ to: "a@exemple.invalid", subject: "essai", html: "<p>essai</p>" });
  const echec = (): Promise<Error & { code?: string }> =>
    envoyer().then(
      () => {
        throw new Error("l'envoi aurait dû échouer");
      },
      (e: Error) => e,
    );
  return { vu: relais.vu, envoyer, echec };
}

/** Laisse au pool le temps d'un éventuel renvoi (il remet en file après 50 ms puis un délai). */
const laisserRejouer = () => new Promise((r) => setTimeout(r, 1_500));

const MESSAGE_REESSAIS = "Reached maximum number of retries after connection was closed";

describe("classerEchecEnvoi face au vrai nodemailer (pool de client.ts)", () => {
  it("coupure à l'accueil → rien_parti", async () => {
    const r = await monter("accueil");
    const e = await r.echec();
    expect([e.code, e.message]).toEqual(["ECONNECTION", MESSAGE_REESSAIS]);
    expect(r.vu.mailFrom).toBe(0);
    expect(classerEchecEnvoi(e)).toBe("rien_parti");
  });

  it("coupure à MAIL FROM sur une connexion réutilisée → rien_parti", async () => {
    const r = await monter("mail-from-reutilisee");
    await r.envoyer();
    const e = await r.echec();
    expect([e.code, e.message]).toEqual(["ECONNECTION", MESSAGE_REESSAIS]);
    expect(r.vu).toMatchObject({ connexions: 1, mailFrom: 2, data: 1, messagesAcceptes: 1 });
    expect(classerEchecEnvoi(e)).toBe("rien_parti");
  });

  it.each([
    ["pendant DATA", "data"],
    ["après le point final", "apres-point-final"],
  ] as const)("coupure %s → ambigu, jamais de second envoi", async (_n, coupure) => {
    const r = await monter(coupure);
    const e = await r.echec();
    await laisserRejouer();
    expect(r.vu).toMatchObject({ connexions: 1, mailFrom: 1, data: 1 });
    expect(classerEchecEnvoi(e)).toBe("ambigu");
  });
});
