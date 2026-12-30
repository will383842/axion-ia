/**
 * Rotation de la clé, chiffrés rangés dans un JSON : contre un VRAI Postgres (le SQL `jsonb_set` conditionnel).
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/securite
 *
 * Données et clés FICTIVES. Base LOCALE jetable seulement : ailleurs, le fichier s'ignore.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { COLONNES_JSON } from "@/lib/pii-colonnes-chiffrees";
import { cleQuiDechiffre, decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { rotationJson } from "../../../scripts/securite/rotation-cle-json";
import type { ClientRotation } from "../../../scripts/securite/rotation-cle-pii";

const url = process.env["DATABASE_URL"] ?? "";
const baseLocale = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

const ANCIENNE = randomBytes(32).toString("hex");
const NOUVELLE = randomBytes(32).toString("hex");
const AUTRE = randomBytes(32).toString("hex");

function sousCle(courante: string, lecture?: string): void {
  process.env["PII_ENCRYPTION_KEY"] = courante;
  if (lecture) process.env["PII_ENCRYPTION_KEYS_LECTURE"] = lecture;
  else delete process.env["PII_ENCRYPTION_KEYS_LECTURE"];
}
function chiffre(cle: string, clair: string): string {
  sousCle(cle);
  const c = encryptPii(clair);
  sousCle(NOUVELLE, ANCIENNE);
  return c;
}

const SUBMISSION = COLONNES_JSON.find((c) => c.modele === "submission")!;
const SETTING = COLONNES_JSON.find((c) => c.modele === "setting")!;
const client = prisma as unknown as ClientRotation;
const ids: string[] = [];
const cleReglage = `essai.rotation.${randomUUID()}`;

/** Sème une demande avec un JSON écrit en SQL (les grands nombres restent exacts) ; rend son identifiant. */
async function semer(details: string): Promise<string> {
  const id = randomUUID();
  ids.push(id);
  await prisma.$executeRawUnsafe(
    `INSERT INTO "submissions" ("id","type","company_name","contact_name","contact_email","details","submitted_at","updated_at")
     VALUES ($1::uuid,'contact','Essai','x','essai@exemple.invalid',$2::jsonb,'2026-01-01','2026-01-01')`,
    id,
    details,
  );
  return id;
}
async function lire(id: string): Promise<{ texte: string; maj: string }> {
  const [l] = await prisma.$queryRawUnsafe<Array<{ texte: string; maj: string }>>(
    `SELECT "details"::text AS texte, "updated_at"::text AS maj FROM "submissions" WHERE "id" = $1::uuid`,
    id,
  );
  return l!;
}

/** Le client réel, avec un geste joué juste AVANT la première écriture (écriture simultanée de l'application). */
function avecGeste(geste: () => Promise<unknown>): ClientRotation {
  let fait = false;
  return {
    $queryRawUnsafe: client.$queryRawUnsafe.bind(client),
    $executeRawUnsafe: async (sql: string, ...v: unknown[]) => {
      if (!fait) {
        fait = true;
        await geste();
      }
      return client.$executeRawUnsafe(sql, ...v);
    },
  } as unknown as ClientRotation;
}
const rotation = (c: ClientRotation = client, mode: "essai" | "appliquer" = "appliquer") =>
  rotationJson({ client: c, colonnes: [SUBMISSION], mode }).then((r) => r[0]!);

describe.skipIf(!baseLocale)("rotation des JSON sur Postgres", () => {
  beforeAll(() => sousCle(NOUVELLE, ANCIENNE));
  afterEach(async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "submissions" WHERE "id" = ANY($1::uuid[])`,
      ids.splice(0),
    );
  });
  afterAll(async () => {
    await prisma.$executeRawUnsafe(`DELETE FROM "settings" WHERE "key" = $1`, cleReglage);
    delete process.env["PII_ENCRYPTION_KEY"];
    delete process.env["PII_ENCRYPTION_KEYS_LECTURE"];
    await prisma.$disconnect();
  });

  it("nominal : seules les feuilles changent ; grand entier et updated_at intacts", async () => {
    const a = chiffre(ANCIENNE, "Prenom");
    const b = chiffre(ANCIENNE, "0600000000");
    const id = await semer(
      `{"grand":12345678901234567890,"identite":{"prenom":"${a}"},"retoursVsl":[{"le":"x","telephone":"${b}"}]}`,
    );
    const avant = await lire(id);
    const essai = await rotation(client, "essai");
    expect(essai).toMatchObject({ lecture: 2, reecrites: 0 });
    expect(await lire(id)).toEqual(avant);

    const r = await rotation();
    expect(r).toMatchObject({ lecture: 2, reecrites: 2, conflits: 0 });
    const apres = await lire(id);
    expect(apres.maj).toBe(avant.maj);
    expect(apres.texte).toContain("12345678901234567890");
    const doc = JSON.parse(apres.texte) as {
      identite: { prenom: string };
      retoursVsl: Array<{ telephone: string }>;
    };
    expect(cleQuiDechiffre(doc.identite.prenom)).toBe("courante");
    expect(decryptPii(doc.identite.prenom)).toBe("Prenom");
    expect(decryptPii(doc.retoursVsl[0]!.telephone)).toBe("0600000000");
    expect(
      apres.texte.replace(doc.identite.prenom, a).replace(doc.retoursVsl[0]!.telephone, b),
    ).toBe(avant.texte);
  });

  it("déjà à la nouvelle clé : aucune écriture ; illisible : gardée à l'octet près et comptée", async () => {
    const id = await semer(
      `{"identite":{"prenom":"${chiffre(NOUVELLE, "P")}","nomFamille":"${chiffre(AUTRE, "N")}"}}`,
    );
    const avant = await lire(id);
    const r = await rotation();
    expect(r).toMatchObject({ courante: 1, illisibles: 1, reecrites: 0 });
    expect(r.idsIllisibles).toEqual([`${id} identite.nomFamille`]);
    expect(await lire(id)).toEqual(avant);
  });

  it("arrêt après un lot puis reprise : même résultat final", async () => {
    for (let i = 0; i < 205; i += 1) {
      await semer(`{"identite":{"prenom":"${chiffre(ANCIENNE, `P${i}`)}"}}`);
    }
    let n = 0;
    const casse = {
      $queryRawUnsafe: client.$queryRawUnsafe.bind(client),
      $executeRawUnsafe: async (sql: string, ...v: unknown[]) => {
        if (++n === 203) throw new Error("arrêt");
        return client.$executeRawUnsafe(sql, ...v);
      },
    } as unknown as ClientRotation;
    await expect(rotation(casse)).rejects.toThrow("arrêt");
    expect(await rotation()).toMatchObject({ courante: 202, lecture: 3, reecrites: 3 });
    expect(await rotation()).toMatchObject({ courante: 205, lecture: 0, reecrites: 0 });
  });

  it("concurrence : valeur changée entre lecture et écriture : reprise sur la nouvelle", async () => {
    const id = await semer(`{"identite":{"prenom":"${chiffre(ANCIENNE, "Avant")}"}}`);
    const neuf = chiffre(ANCIENNE, "Apres");
    const r = await rotation(
      avecGeste(() =>
        prisma.$executeRawUnsafe(
          `UPDATE "submissions" SET "details" = jsonb_set("details", '{identite,prenom}', to_jsonb($2::text)) WHERE "id" = $1::uuid`,
          id,
          neuf,
        ),
      ),
    );
    expect(r).toMatchObject({ reprises: 1, conflits: 0, reecrites: 1 });
    const doc = JSON.parse((await lire(id)).texte) as { identite: { prenom: string } };
    expect(decryptPii(doc.identite.prenom)).toBe("Apres");
  });

  it("concurrence : liste décalée : rien d'écrasé ; ligne effacée : rien de recréé", async () => {
    const a = chiffre(ANCIENNE, "1");
    const b = chiffre(ANCIENNE, "2");
    const id = await semer(`{"retoursVsl":[{"telephone":"${a}"},{"telephone":"${b}"}]}`);
    await rotation(
      avecGeste(() =>
        prisma.$executeRawUnsafe(
          `UPDATE "submissions" SET "details" = "details" #- '{retoursVsl,0}' WHERE "id" = $1::uuid`,
          id,
        ),
      ),
    );
    const doc = JSON.parse((await lire(id)).texte) as { retoursVsl: Array<{ telephone: string }> };
    expect(doc.retoursVsl).toHaveLength(1);
    expect(decryptPii(doc.retoursVsl[0]!.telephone)).toBe("2");

    const efface = await semer(`{"identite":{"prenom":"${chiffre(ANCIENNE, "P")}"}}`);
    await rotation(
      avecGeste(() =>
        prisma.$executeRawUnsafe(`DELETE FROM "submissions" WHERE "id" = $1::uuid`, efface),
      ),
    );
    expect(await lire(efface)).toBeUndefined();
  });

  it("ancien chiffré remis par l'application : le second passage le reprend", async () => {
    const ancien = chiffre(ANCIENNE, "P");
    const id = await semer(`{"identite":{"prenom":"${ancien}"}}`);
    await rotation();
    await prisma.$executeRawUnsafe(
      `UPDATE "submissions" SET "details" = jsonb_set("details", '{identite,prenom}', to_jsonb($2::text)) WHERE "id" = $1::uuid`,
      id,
      ancien,
    );
    expect(await rotation()).toMatchObject({ lecture: 1, reecrites: 1 });
  });

  it("`settings` : clé texte", async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "settings" ("key","value","updated_at") VALUES ($1, jsonb_build_object('chiffre', $2::text), now())`,
      cleReglage,
      chiffre(ANCIENNE, "temoin"),
    );
    const [r] = await rotationJson({ client, colonnes: [SETTING], mode: "appliquer" });
    expect(r).toMatchObject({ reecrites: 1, conflits: 0 });
  });
});
