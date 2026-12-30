/**
 * Garde : un compte rendu de sauvegarde qui tombe pendant un redémarrage du site est renvoyé.
 *
 * Le VRAI `curl` parle à un faux site local qui refuse le premier appel.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";

it("premier envoi refusé : un second part, avec la même clé d'unicité et le même corps", async () => {
  const recus: Array<{ cle: unknown; corps: string }> = [];
  const site = createServer((req, res) => {
    let corps = "";
    req.on("data", (d) => (corps += d));
    req.on("end", () => {
      recus.push({ cle: req.headers["x-idempotency-key"], corps });
      res.writeHead(recus.length === 1 ? 502 : 201).end();
    });
  });
  await new Promise<void>((ok) => site.listen(0, "127.0.0.1", ok));
  try {
    const { port } = site.address() as AddressInfo;
    const sortie = await new Promise<string>((ok) => {
      const p = spawn(
        "bash",
        ["-c", "source scripts/backup-lib.sh; report_backup_run success 10 1 r2 chemin"],
        {
          env: {
            PATH: process.env.PATH,
            NO_PROXY: "127.0.0.1",
            no_proxy: "127.0.0.1",
            COMPONENT: "secrets",
            BACKUP_TYPE: "daily",
            HOSTNAME_TAG: "vps",
            BACKUP_REPORT_URL: `http://127.0.0.1:${port}`,
            BACKUP_INGEST_SECRET: "c",
            BACKUP_REPORT_RETRY_DELAY: "1",
          } as unknown as NodeJS.ProcessEnv,
        },
      );
      let s = "";
      p.stdout.on("data", (d) => (s += d));
      p.stderr.on("data", (d) => (s += d));
      p.on("close", () => ok(s));
    });
    expect(recus, sortie).toHaveLength(2);
    expect(recus[1]).toEqual(recus[0]);
    expect(sortie).not.toContain("non enregistré");
  } finally {
    site.close();
  }
}, 30_000);
