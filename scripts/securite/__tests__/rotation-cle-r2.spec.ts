// Fiche 4 (#2464) : contrôle et réécriture des fichiers chiffrés dans R2. Clés et contenus FICTIFS ;
// faux stockage en mémoire avec etags, aucune connexion.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { cleFactureRecue } from "@/features/apporteurs-reseau/facture-recue";
import { CAS_SPECIAUX } from "@/lib/pii-colonnes-chiffrees";
import { chiffrerOctetsPii, cleQuiDechiffreOctets, dechiffrerOctetsPii } from "@/lib/pii-crypto";
import { FICHIERS_CHIFFRES } from "@/lib/pii-fichiers-chiffres";
import { cleR2Morceau } from "@/server/visio/stockage-audio";

import { conclusionR2, inventaireAxb1, rotationR2, type PortR2 } from "../rotation-cle-r2";

const ANCIENNE = randomBytes(32).toString("hex");
const NOUVELLE = randomBytes(32).toString("hex");
const AUTRE = randomBytes(32).toString("hex");

const UUID = "00000000-0000-4000-8000-000000000001";
const facture = (n: number): string => cleFactureRecue(UUID, `f${String(n).padStart(3, "0")}`);
const son = (n: number): string => cleR2Morceau(UUID, "client", 0, n);
const sha = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
const PDF = Buffer.from("%PDF-1.7 contenu fictif de facture");

function cles(courante: string, lecture?: string): void {
  process.env.PII_ENCRYPTION_KEY = courante;
  if (lecture) process.env.PII_ENCRYPTION_KEYS_LECTURE = lecture;
  else delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
}
function sous(cle: string, clair: Buffer): Buffer {
  const avant = [process.env.PII_ENCRYPTION_KEY, process.env.PII_ENCRYPTION_KEYS_LECTURE];
  cles(cle);
  const c = chiffrerOctetsPii(clair);
  cles(avant[0] as string, avant[1]);
  return c;
}

interface Objet {
  octets: Buffer;
  etag: string;
  modifieLe: Date;
}
/** Faux stockage : etag neuf à chaque écriture, lecture et écriture conditionnelles. */
function fauxStockage(taillePage = 1000) {
  const objets = new Map<string, Objet>();
  const ecritures: string[] = [];
  let compteur = 0;
  const poser = (cle: string, octets: Buffer, modifieLe = new Date("2026-12-01T00:00:00Z")) => {
    compteur += 1;
    objets.set(cle, { octets, etag: `"e${compteur}"`, modifieLe });
  };
  const port: PortR2 = {
    lister: async (prefixe, suite) => {
      const tout = [...objets.keys()].filter((k) => k.startsWith(prefixe)).sort();
      const reste = tout.filter((k) => suite === undefined || k > suite);
      const page = reste.slice(0, taillePage);
      return {
        objets: page.map((cle) => {
          const o = objets.get(cle) as Objet;
          return { cle, modifieLe: o.modifieLe, taille: o.octets.length, etag: o.etag };
        }),
        suite: reste.length > page.length ? (page[page.length - 1] as string) : null,
      };
    },
    entete: async (cle) => {
      const o = objets.get(cle);
      return o ? { taille: o.octets.length, etag: o.etag } : null;
    },
    lire: async (cle, etag, plage) => {
      const o = objets.get(cle);
      if (!o || o.etag !== etag) return null;
      const m = plage ? /^bytes=0-(\d+)$/.exec(plage) : null;
      return Buffer.from(m ? o.octets.subarray(0, Number(m[1]) + 1) : o.octets);
    },
    remplacer: async (cle, octets, etag) => {
      if (objets.get(cle)?.etag !== etag) return false;
      poser(cle, Buffer.from(octets));
      ecritures.push(cle);
      return true;
    },
  };
  return { port, objets, poser, ecritures };
}

const attendue =
  (clair: Buffer | null = PDF) =>
  async (): Promise<string | null> =>
    clair ? sha(clair) : null;
const factures = (r: Awaited<ReturnType<typeof rotationR2>>) =>
  r.prefixes.find((p) => p.mode === "reecrire")!;
const sons = (r: Awaited<ReturnType<typeof rotationR2>>) =>
  r.prefixes.find((p) => p.mode === "attendre-purge")!;
const lisibleSousNouvelle = (o: Objet, clair: Buffer): void => {
  expect(cleQuiDechiffreOctets(o.octets)).toBe("courante");
  expect(dechiffrerOctetsPii(o.octets)).toEqual(clair);
};

beforeEach(() => cles(NOUVELLE, ANCIENNE));
afterEach(() => {
  delete process.env.PII_ENCRYPTION_KEY;
  delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
});

describe("rotationR2 : factures", () => {
  it("n'écrit rien par défaut", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue() });
    expect(r.mode).toBe("essai");
    expect(factures(r)).toMatchObject({ objets: 1, lecture: 1, reecrits: 0 });
    expect(s.ecritures).toEqual([]);
  });

  it("réécrit sous la clé courante, clair identique, sans rien toucher au second passage", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const o = { port: s.port, empreinteAttendue: attendue(), mode: "appliquer" as const };
    const r = await rotationR2(o);
    expect(factures(r)).toMatchObject({ lecture: 1, reecrits: 1, conflits: 0 });
    lisibleSousNouvelle(s.objets.get(facture(1)) as Objet, PDF);
    const r2 = await rotationR2(o);
    expect(factures(r2)).toMatchObject({ courante: 1, lecture: 0, reecrits: 0 });
    expect(s.ecritures).toEqual([facture(1)]);
  });

  it("laisse intact un objet illisible ou non AXB1, et le signale", async () => {
    const s = fauxStockage();
    const illisible = sous(AUTRE, PDF);
    s.poser(facture(1), illisible);
    s.poser(facture(2), PDF);
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(factures(r)).toMatchObject({ illisibles: 1, nonAxb1: 1 });
    expect(factures(r).cas.illisibles).toEqual([facture(1)]);
    expect(factures(r).cas.nonAxb1).toEqual([facture(2)]);
    expect(s.objets.get(facture(1))?.octets).toEqual(illisible);
    expect(s.ecritures).toEqual([]);
    expect(conclusionR2(r).complet).toBe(false);
  });

  it("n'écrit pas quand l'empreinte diffère de la base", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(Buffer.from("autre")),
      mode: "appliquer",
    });
    expect(factures(r)).toMatchObject({ empreinteDifferente: 1, reecrits: 0 });
    expect(factures(r).cas.empreinteDifferente).toEqual([facture(1)]);
    expect(s.ecritures).toEqual([]);
    expect(conclusionR2(r).complet).toBe(false);
  });

  it("réécrit un fichier sans ligne en base et le compte", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(null),
      mode: "appliquer",
    });
    expect(factures(r)).toMatchObject({ sansLigne: 1, reecrits: 1 });
  });

  it("n'écrase pas un objet remplacé entre la lecture et l'écriture", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const neuf = sous(NOUVELLE, Buffer.from("remplaçant"));
    const port: PortR2 = {
      ...s.port,
      remplacer: async (cle, octets, etag, type) => {
        s.poser(cle, neuf);
        return s.port.remplacer(cle, octets, etag, type);
      },
    };
    const r = await rotationR2({ port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(factures(r)).toMatchObject({ conflits: 1, reecrits: 0 });
    expect(s.objets.get(facture(1))?.octets).toEqual(neuf);
    expect(conclusionR2(r).complet).toBe(false);
  });

  it("ne recrée pas un objet supprimé entre la lecture et l'écriture", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const port: PortR2 = {
      ...s.port,
      remplacer: async (cle, octets, etag, type) => {
        s.objets.delete(cle);
        return s.port.remplacer(cle, octets, etag, type);
      },
    };
    const r = await rotationR2({ port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(factures(r)).toMatchObject({ conflits: 1, reecrits: 0 });
    expect(s.objets.has(facture(1))).toBe(false);
  });

  it("ne prend jamais une panne pour un objet absent", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    for (const panne of ["entete", "lire", "remplacer"] as const) {
      const port: PortR2 = {
        ...s.port,
        [panne]: async () => {
          throw new Error("panne réseau");
        },
      };
      await expect(
        rotationR2({ port, empreinteAttendue: attendue(), mode: "appliquer" }),
      ).rejects.toThrow("panne réseau");
    }
    expect(s.ecritures).toEqual([]);
  });

  it("signale une liste incomplète au lieu de conclure", async () => {
    const s = fauxStockage();
    const port: PortR2 = {
      ...s.port,
      lister: async () => {
        throw new Error("panne réseau");
      },
    };
    const r = await rotationR2({ port, empreinteAttendue: attendue() });
    expect(r.listeComplete).toBe(false);
    expect(conclusionR2({ ...r, inventaire: {} }).complet).toBe(false);
  });

  it.each(["avant", "après"])("reprend après un arrêt %s l'écriture", async (quand) => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const port: PortR2 = {
      ...s.port,
      remplacer: async (cle, octets, etag, type) => {
        if (quand === "après") await s.port.remplacer(cle, octets, etag, type);
        throw new Error("arrêt");
      },
    };
    const o = { empreinteAttendue: attendue(), mode: "appliquer" as const };
    await expect(rotationR2({ ...o, port })).rejects.toThrow("arrêt");
    expect(dechiffrerOctetsPii((s.objets.get(facture(1)) as Objet).octets)).toEqual(PDF);
    const r = await rotationR2({ ...o, port: s.port });
    expect(factures(r).conflits).toBe(0);
    lisibleSousNouvelle(s.objets.get(facture(1)) as Objet, PDF);
  });

  it("parcourt toutes les pages de la liste", async () => {
    const s = fauxStockage(2);
    for (let n = 1; n <= 5; n += 1) s.poser(facture(n), sous(ANCIENNE, PDF));
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(factures(r)).toMatchObject({ objets: 5, reecrits: 5 });
    expect(r.listeComplete).toBe(true);
  });

  it("--limite borne les réécritures et empêche de conclure", async () => {
    const s = fauxStockage();
    for (let n = 1; n <= 3; n += 1) s.poser(facture(n), sous(ANCIENNE, PDF));
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(),
      mode: "appliquer",
      limite: 1,
    });
    expect(factures(r)).toMatchObject({ lecture: 3, reecrits: 1 });
    expect(conclusionR2({ ...r, inventaire: {} }).complet).toBe(false);
  });
});

describe("rotationR2 : son des visios", () => {
  it("n'est jamais réécrit, même avec --appliquer ; compté avec la date du plus ancien", async () => {
    const s = fauxStockage();
    const vieux = new Date("2026-11-20T08:00:00Z");
    s.poser(son(1), sous(ANCIENNE, Buffer.from("son 1")), new Date("2026-12-10T00:00:00Z"));
    s.poser(son(2), sous(NOUVELLE, Buffer.from("son 2")), vieux);
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(sons(r)).toMatchObject({ objets: 2, lecture: 1, courante: 1, reecrits: 0 });
    expect(sons(r).plusAncien).toEqual(vieux);
    expect(s.ecritures).toEqual([]);
    expect(conclusionR2({ ...r, inventaire: {} }).complet).toBe(false);
  });

  it("un morceau purgé entre la liste et la lecture n'est pas un conflit", async () => {
    const s = fauxStockage();
    s.poser(son(1), sous(ANCIENNE, Buffer.from("son")));
    const port: PortR2 = { ...s.port, entete: async () => null };
    const r = await rotationR2({ port, empreinteAttendue: attendue() });
    expect(sons(r)).toMatchObject({ disparus: 1, conflits: 0, lecture: 0 });
  });
});

describe("journal, inventaire et conclusion", () => {
  it("ne journalise ni contenu ni clé", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    s.poser(facture(2), sous(AUTRE, PDF));
    const lignes: string[] = [];
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(),
      mode: "appliquer",
      journal: (l) => lignes.push(l),
    });
    const tout = [...lignes, ...conclusionR2(r).lignes].join("\n");
    expect(tout).toContain(facture(2));
    for (const secret of [ANCIENNE, NOUVELLE, "contenu fictif", sha(PDF)])
      expect(tout).not.toContain(secret);
  });

  it("l'inventaire trouve un préfixe oublié, sans citer un nom de fichier à la racine", async () => {
    const s = fauxStockage(1);
    s.poser(facture(1), sous(NOUVELLE, PDF));
    s.poser("oubli/a.bin", sous(ANCIENNE, PDF));
    s.poser("personne-fictive.pdf", sous(ANCIENNE, PDF));
    s.poser("documents/x.pdf", PDF);
    s.poser("documents/vide.pdf", Buffer.alloc(0));
    const inventaire = await inventaireAxb1({ port: s.port });
    expect(inventaire).toEqual({
      "apporteurs/factures-recues/": 1,
      "oubli/": 1,
      "(racine)": 1,
    });
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue() });
    const c = conclusionR2({ ...r, inventaire });
    expect(c.complet).toBe(false);
    expect(c.lignes.join("\n")).toContain("oubli/");
    expect(c.lignes.join("\n")).not.toContain("personne-fictive");
  });

  it("n'est complet qu'avec l'inventaire et plus rien sous l'ancienne clé", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(NOUVELLE, PDF));
    s.poser(son(1), sous(NOUVELLE, Buffer.from("son")));
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue() });
    expect(conclusionR2(r).complet).toBe(false);
    const inventaire = await inventaireAxb1({ port: s.port });
    expect(conclusionR2({ ...r, inventaire }).complet).toBe(true);
  });
});

describe("gardes", () => {
  const source = readFileSync(
    resolve(process.cwd(), "scripts/securite/rotation-cle-r2.ts"),
    "utf8",
  );

  it("le script ne sait pas supprimer", () => {
    expect(source).not.toContain("deleteFromR2");
    expect(source).not.toContain("DeleteObject");
  });

  it("chaque cas R2 du registre a son préfixe, celui du code qui écrit", () => {
    const cas = CAS_SPECIAUX.filter((c) => c.genre === "r2").map((c) => c.nom);
    expect(FICHIERS_CHIFFRES.map((f) => f.nom).sort()).toEqual([...cas].sort());
    const prefixe = (mode: string) => FICHIERS_CHIFFRES.find((f) => f.mode === mode)!.prefixe;
    expect(cleR2Morceau(UUID, "axion", 0, 0).startsWith(prefixe("attendre-purge"))).toBe(true);
    expect(cleFactureRecue("a", "b").startsWith(prefixe("reecrire"))).toBe(true);
  });
});
