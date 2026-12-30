// Fiche 4 (#2464) : contrôle et réécriture des fichiers chiffrés dans R2. Clés et contenus FICTIFS ;
// faux stockage en mémoire avec etags, aucune connexion.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { cleFactureRecue } from "@/features/apporteurs-reseau/facture-recue";
import { CAS_SPECIAUX } from "@/lib/pii-colonnes-chiffrees";
import {
  chiffrerOctetsPii,
  cleQuiDechiffreOctets,
  dechiffrerOctetsPii,
  encryptPii,
} from "@/lib/pii-crypto";
import { FICHIERS_CHIFFRES } from "@/lib/pii-fichiers-chiffres";
import { cleR2Morceau } from "@/server/visio/stockage-audio";
import { CLE_REGLAGE_TEMOIN, TEXTE_TEMOIN } from "@/server/visio/temoin-cle";

import {
  conclusionR2,
  executer,
  inventaireAxb1,
  portR2,
  rotationR2,
  TAILLE_MAX_FACTURE_CHIFFREE,
  type BaseR2,
  type FonctionsR2,
  type PortR2,
} from "../rotation-cle-r2";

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

beforeEach(() => {
  cles(NOUVELLE, ANCIENNE);
  // Phase A de R30 : posé avec l'ancienne clé ; exigé par le script.
  process.env.PII_EMPREINTE_SECRET = ANCIENNE;
});
afterEach(() => {
  delete process.env.PII_ENCRYPTION_KEY;
  delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
  delete process.env.PII_EMPREINTE_SECRET;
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
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(),
      clesEnBase: async () => [facture(1)],
    });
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

// ─── Relecture de #5772 : gardes de clés, verdict strict, adaptateur réel ────────────────────────────────────

describe("verdict strict pour les fichiers réécrits", () => {
  async function verdict(
    preparer: (s: ReturnType<typeof fauxStockage>) => void,
    enBase: string[],
    port: (s: ReturnType<typeof fauxStockage>) => PortR2 = (s) => s.port,
  ) {
    const s = fauxStockage();
    preparer(s);
    const lignes: string[] = [];
    const r = await rotationR2({
      port: port(s),
      empreinteAttendue: attendue(),
      clesEnBase: async () => enBase,
      mode: "appliquer",
      journal: (l) => lignes.push(l),
    });
    return { s, r, c: conclusionR2({ ...r, inventaire: {} }), journal: lignes.join("\n") };
  }

  it("refuse 0 objet (mauvais compartiment)", async () => {
    const { c } = await verdict(() => undefined, []);
    expect(c).toMatchObject({ complet: false, anomalie: false });
  });

  it.each([
    ["vide", Buffer.alloc(0)],
    ["en clair", PDF],
    ["abîmé", Buffer.from("AXB1abc")],
  ])("refuse un objet %s", async (_n, octets) => {
    const { c, journal } = await verdict((s) => s.poser(facture(1), octets), [facture(1)]);
    expect(c).toMatchObject({ complet: false, anomalie: true });
    expect(journal).toContain(facture(1));
  });

  it("refuse et nomme un objet disparu entre la liste et la lecture", async () => {
    const { c, r } = await verdict(
      (s) => s.poser(facture(1), sous(NOUVELLE, PDF)),
      [facture(1)],
      (s) => ({ ...s.port, entete: async () => null }),
    );
    expect(factures(r).cas.disparus).toEqual([facture(1)]);
    expect(c).toMatchObject({ complet: false, anomalie: true });
    expect(c.lignes.join("\n")).toContain(facture(1));
  });

  it("refuse et nomme une facture de la base absente du stockage", async () => {
    const { c, r, journal } = await verdict(
      (s) => s.poser(facture(1), sous(NOUVELLE, PDF)),
      [facture(1), facture(2)],
    );
    expect(factures(r)).toMatchObject({ absents: 1 });
    expect(factures(r).cas.absents).toEqual([facture(2)]);
    expect(c).toMatchObject({ complet: false, anomalie: true });
    expect(journal).toContain(facture(2));
  });

  it("refuse sans comparaison avec la base", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(NOUVELLE, PDF));
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue() });
    expect(conclusionR2({ ...r, inventaire: {} }).complet).toBe(false);
  });

  it("lit les clés de la base AVANT la liste (un dépôt pendant le passage n'est pas « absent »)", async () => {
    const ordre: string[] = [];
    const s = fauxStockage();
    await rotationR2({
      port: {
        ...s.port,
        lister: async (p, suite) => {
          ordre.push("liste");
          return s.port.lister(p, suite);
        },
      },
      empreinteAttendue: attendue(),
      clesEnBase: async () => {
        ordre.push("base");
        return [];
      },
    });
    expect(ordre[0]).toBe("base");
  });

  it("au-delà de 11 Mo, l'objet n'est pas lu : compté, nommé, verdict refusé", async () => {
    let lectures = 0;
    const { c, r, s } = await verdict(
      (st) => st.poser(facture(1), Buffer.alloc(TAILLE_MAX_FACTURE_CHIFFREE + 1)),
      [facture(1)],
      (st) => ({
        ...st.port,
        lire: async (...a) => {
          lectures += 1;
          return st.port.lire(...a);
        },
      }),
    );
    expect(TAILLE_MAX_FACTURE_CHIFFREE).toBe(11 * 1024 * 1024);
    expect(lectures).toBe(0);
    expect(s.ecritures).toEqual([]);
    expect(factures(r)).toMatchObject({ tropGros: 1, nonAxb1: 0 });
    expect(factures(r).cas.tropGros).toEqual([facture(1)]);
    expect(c.complet).toBe(false);
  });
});

describe("facture déjà sous la clé courante : le contenu est comparé à la base", () => {
  it.each(["essai", "appliquer"] as const)(
    "%s, contenu conforme : compté comme avant",
    async (mode) => {
      const s = fauxStockage();
      s.poser(facture(1), sous(NOUVELLE, PDF));
      const r = await rotationR2({
        port: s.port,
        empreinteAttendue: attendue(),
        clesEnBase: async () => [facture(1)],
        mode,
      });
      expect(factures(r)).toMatchObject({ courante: 1, empreinteDifferente: 0, sansLigne: 0 });
      expect(conclusionR2({ ...r, inventaire: {} })).toMatchObject({
        complet: true,
        anomalie: false,
      });
      expect(s.ecritures).toEqual([]);
    },
  );

  it("contenu différent : anomalie nommée, code 1, aucune écriture", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(NOUVELLE, Buffer.from("autre contenu")));
    const r = await lancer(["--appliquer", "--inventaire"], s);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain(`à instruire [empreinteDifferente] ${facture(1)}`);
    expect(r.sortie).toContain("1 à empreinte différente de la base");
    expect(r.sortie).toContain("VERDICT R2 : REFUSÉ");
    expect(r.sortie).not.toContain("autre contenu");
    expect(s.ecritures).toEqual([]);
  });

  it("ne masque pas un objet encore sous l'ancienne clé", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(NOUVELLE, Buffer.from("autre contenu")));
    s.poser(facture(2), sous(ANCIENNE, PDF));
    const r = await rotationR2({ port: s.port, empreinteAttendue: attendue() });
    expect(conclusionR2(r).lignes.join("\n")).toContain("1 objet(s) encore sous l'ancienne clé");
  });
});

describe("réponse de l'écriture perdue, pannes, affichage", () => {
  it("un 412 sur un objet déjà bien réécrit compte « réécrit », pas « conflit »", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(ANCIENNE, PDF));
    const port: PortR2 = {
      ...s.port,
      // Le SDK réessaie : le premier envoi a écrit, le second reçoit 412.
      remplacer: async (...a) => {
        await s.port.remplacer(...a);
        return s.port.remplacer(...a);
      },
    };
    const r = await rotationR2({ port, empreinteAttendue: attendue(), mode: "appliquer" });
    expect(factures(r)).toMatchObject({ reecrits: 1, conflits: 0 });
  });

  it("une panne nomme l'objet, et les cas déjà relevés sont déjà imprimés", async () => {
    const s = fauxStockage();
    s.poser(facture(1), sous(AUTRE, PDF));
    s.poser(facture(2), sous(ANCIENNE, PDF));
    const lignes: string[] = [];
    const port: PortR2 = {
      ...s.port,
      lire: async (cle, etag, plage) => {
        if (cle === facture(2)) throw new Error("panne réseau");
        return s.port.lire(cle, etag, plage);
      },
    };
    await expect(
      rotationR2({ port, empreinteAttendue: attendue(), journal: (l) => lignes.push(l) }),
    ).rejects.toThrow("panne réseau");
    expect(lignes).toContain(`à instruire [illisibles] ${facture(1)}`);
    expect(lignes).toContain(`ÉCHEC sur l'objet ${facture(2)}`);
  });

  it("son : des totaux et les 10 premiers noms seulement", async () => {
    const s = fauxStockage();
    for (let n = 1; n <= 25; n += 1) s.poser(son(n), sous(ANCIENNE, Buffer.from("son")));
    const lignes: string[] = [];
    const r = await rotationR2({
      port: s.port,
      empreinteAttendue: attendue(),
      journal: (l) => lignes.push(l),
    });
    expect(sons(r).lecture).toBe(25);
    for (const sortie of [lignes, conclusionR2(r).lignes]) {
      expect(sortie.filter((l) => l.includes(".bin"))).toHaveLength(10);
      expect(sortie.join("\n")).toContain("25");
    }
    expect(conclusionR2(r).lignes.join("\n")).toContain("15 autre(s)");
  });
});

/** Faux module de stockage, aux mêmes signatures que `@/lib/r2-storage`, posé sur le faux stockage. */
class Modifie extends Error {}
function fauxModuleR2(s: ReturnType<typeof fauxStockage>, surcharge: Partial<FonctionsR2> = {}) {
  const appels: string[] = [];
  async function* flux(o: Buffer) {
    yield o;
  }
  const brut: FonctionsR2 = {
    isR2Configured: () => true,
    ObjetR2Modifie: Modifie as unknown as FonctionsR2["ObjetR2Modifie"],
    listerObjetsR2: (p, suite) => s.port.lister(p, suite),
    enteteObjetR2: (cle) => s.port.entete(cle),
    lirePlageObjetR2: async (cle, plage, etag) => {
      const o = await s.port.lire(cle, etag, plage);
      if (!o) throw new Modifie();
      return o;
    },
    fluxObjetGeneralR2: async (cle, etag) => {
      const o = await s.port.lire(cle, etag);
      if (!o) throw new Modifie();
      return flux(o);
    },
    remplacerObjetR2SiInchange: (cle, octets, etag, type) =>
      s.port.remplacer(cle, octets, etag, type),
    ...surcharge,
  };
  // Liste BLANCHE : toute autre fonction demandée au module fait échouer le test.
  const mandataire = new Proxy(brut, {
    get: (cible, nom: string) => {
      if (nom === "then") return undefined;
      if (!(nom in cible)) throw new Error(`fonction de stockage non admise : ${nom}`);
      appels.push(nom);
      return cible[nom as keyof FonctionsR2];
    },
  });
  return { module: mandataire, appels };
}

function fauxBase(
  o: { temoin?: string | null; factures?: string[]; sha256?: string } = {},
): BaseR2 {
  const temoin = o.temoin === undefined ? temoinSous(NOUVELLE) : o.temoin;
  return {
    setting: {
      findUnique: async (a) =>
        a.where.key === CLE_REGLAGE_TEMOIN && temoin !== null
          ? { value: { chiffre: temoin } }
          : null,
    },
    apporteurFactureRecue: {
      findMany: async () => (o.factures ?? [facture(1)]).map((cleR2) => ({ cleR2 })),
      findFirst: async () => ({ sha256: o.sha256 ?? sha(PDF) }),
    },
  };
}
function temoinSous(cle: string): string {
  const avant = [process.env.PII_ENCRYPTION_KEY, process.env.PII_ENCRYPTION_KEYS_LECTURE];
  cles(cle);
  const v = encryptPii(TEXTE_TEMOIN);
  cles(avant[0] as string, avant[1]);
  return v;
}

async function lancer(
  args: string[],
  s: ReturnType<typeof fauxStockage>,
  base: () => BaseR2 = () => fauxBase(),
  surcharge: Partial<FonctionsR2> = {},
) {
  const sortie: string[] = [];
  const erreurs: string[] = [];
  const faux = fauxModuleR2(s, surcharge);
  let ouvertures = 0;
  const code = await executer(
    args,
    {
      r2: async () => {
        ouvertures += 1;
        return faux.module;
      },
      base: async () => base(),
    },
    (l) => sortie.push(l),
    (l) => erreurs.push(l),
  );
  return {
    code,
    ouvertures,
    appels: faux.appels,
    sortie: sortie.join("\n"),
    refus: erreurs.join("\n"),
  };
}

const uneFacture = (cle = ANCIENNE) => {
  const s = fauxStockage();
  s.poser(facture(1), sous(cle, PDF));
  return s;
};

describe("executer : gardes de clés avant toute écriture", () => {
  it.each([
    ["clé courante absente", () => delete process.env.PII_ENCRYPTION_KEY],
    ["clé courante mal formée", () => cles("abc", ANCIENNE)],
    ["sans clé de lecture", () => cles(NOUVELLE)],
    ["clé de lecture mal formée", () => cles(NOUVELLE, "abc")],
    ["clés identiques", () => cles(NOUVELLE, NOUVELLE)],
  ])("--appliquer, %s : code 2, stockage non ouvert", async (_n, poser) => {
    const s = uneFacture();
    poser();
    const r = await lancer(["--appliquer"], s);
    expect(r).toMatchObject({ code: 2, ouvertures: 0 });
    expect(s.ecritures).toEqual([]);
  });

  it.each([
    ["absent", () => null],
    ["sous l'ancienne clé (phase B absente du site)", () => temoinSous(ANCIENNE)],
    ["sous une clé inconnue (nouvelle clé mal recopiée)", () => temoinSous(AUTRE)],
    ["en clair", () => TEXTE_TEMOIN],
  ])("--appliquer, témoin %s : code 2, rien d'écrit", async (_n, temoin) => {
    const s = uneFacture();
    const r = await lancer(["--appliquer"], s, () => fauxBase({ temoin: temoin() }));
    expect(r.code).toBe(2);
    expect(r.refus).toContain("témoin");
    expect(s.ecritures).toEqual([]);
  });

  it("clés inversées (la courante est la valeur de PII_EMPREINTE_SECRET) : code 2", async () => {
    const s = uneFacture(NOUVELLE);
    cles(ANCIENNE, NOUVELLE);
    process.env.PII_EMPREINTE_SECRET = ANCIENNE;
    const r = await lancer(["--appliquer"], s, () => fauxBase({ temoin: temoinSous(ANCIENNE) }));
    expect(r.code).toBe(2);
    expect(s.ecritures).toEqual([]);
  });

  it("--appliquer sans PII_EMPREINTE_SECRET : code 2, rien d'ouvert ni d'écrit", async () => {
    const s = uneFacture();
    delete process.env.PII_EMPREINTE_SECRET;
    const r = await lancer(["--appliquer"], s);
    expect(r).toMatchObject({ code: 2, ouvertures: 0 });
    expect(r.refus).toContain("PII_EMPREINTE_SECRET absente");
    expect(s.ecritures).toEqual([]);
  });

  it("essai sans PII_EMPREINTE_SECRET : compte, mais refuse de conclure (code 3)", async () => {
    delete process.env.PII_EMPREINTE_SECRET;
    const r = await lancer(["--inventaire"], uneFacture(NOUVELLE));
    expect(r.code).toBe(3);
    expect(r.sortie).toContain("PII_EMPREINTE_SECRET absente");
  });

  it("essai sans clé de lecture : compte, mais refuse de conclure (code 3)", async () => {
    cles(NOUVELLE);
    const r = await lancer(["--inventaire"], uneFacture(NOUVELLE));
    expect(r.code).toBe(3);
    expect(r.sortie).toContain("PII_ENCRYPTION_KEYS_LECTURE");
    expect(r.sortie).toContain("VERDICT R2 : REFUSÉ");
  });

  it("essai sans témoin : refuse de conclure (code 3)", async () => {
    const r = await lancer(["--inventaire"], uneFacture(NOUVELLE), () =>
      fauxBase({ temoin: null }),
    );
    expect(r.code).toBe(3);
    expect(r.sortie).toContain("témoin");
  });
});

describe("executer : codes de sortie 2 > 1 > 3 > 0", () => {
  it("0 : témoin sous la clé courante, tout réécrit, base et inventaire concordants", async () => {
    const s = uneFacture();
    const r = await lancer(["--appliquer", "--inventaire"], s);
    expect(r.code).toBe(0);
    expect(r.sortie).toContain("VERDICT R2 : complet");
    expect(s.ecritures).toEqual([facture(1)]);
  });

  it.each([
    [["--tout"]],
    [["--limite"]],
    [["--limite", "0"]],
    [["--limite=1"]],
    [["--appliquer", "x"]],
  ])("2 : arguments %j refusés avant toute ouverture", async (args) => {
    expect(await lancer(args, uneFacture())).toMatchObject({ code: 2, ouvertures: 0 });
  });

  it("2 : stockage non configuré", async () => {
    const r = await lancer([], uneFacture(), () => fauxBase(), { isR2Configured: () => false });
    expect(r.code).toBe(2);
  });

  it("--limite 1 est comprise : une seule réécriture, code 3", async () => {
    const s = uneFacture();
    s.poser(facture(2), sous(ANCIENNE, PDF));
    const r = await lancer(["--appliquer", "--inventaire", "--limite", "1"], s, () =>
      fauxBase({ factures: [facture(1), facture(2)] }),
    );
    expect(r.code).toBe(3);
    expect(s.ecritures).toHaveLength(1);
  });

  it("1 passe avant 3 : une anomalie et une limite", async () => {
    const s = uneFacture();
    s.poser(facture(2), sous(AUTRE, PDF));
    const r = await lancer(["--limite", "1"], s, () =>
      fauxBase({ factures: [facture(1), facture(2)] }),
    );
    expect(r.code).toBe(1);
  });

  it("1 : panne, sans message ni contenu affiché", async () => {
    const r = await lancer([], uneFacture(), () => fauxBase(), {
      enteteObjetR2: async () => {
        throw new Error("détail secret");
      },
    });
    expect(r.code).toBe(1);
    expect(r.sortie + r.refus).not.toContain("détail secret");
    expect(r.sortie).toContain(facture(1));
  });
});

describe("adaptateur réel du stockage", () => {
  const port = (surcharge: Partial<FonctionsR2>) =>
    portR2(fauxModuleR2(fauxStockage(), surcharge).module);
  const jeter = (e: unknown) => async (): Promise<never> => {
    throw e;
  };

  it.each([
    ["412 (objet modifié)", new Modifie()],
    ["404", { $metadata: { httpStatusCode: 404 } }],
    ["NoSuchKey", { name: "NoSuchKey" }],
  ])("lecture refusée %s : null", async (_n, erreur) => {
    const p = port({ fluxObjetGeneralR2: jeter(erreur), lirePlageObjetR2: jeter(erreur) });
    expect(await p.lire("a", '"e"')).toBeNull();
    expect(await p.lire("a", '"e"', "bytes=0-3")).toBeNull();
  });

  it("une panne EN COURS de lecture remonte, jamais un contenu tronqué", async () => {
    const p = port({
      fluxObjetGeneralR2: async () =>
        (async function* () {
          yield new Uint8Array([1]);
          throw new Error("coupure");
        })(),
    });
    await expect(p.lire("a", '"e"')).rejects.toThrow("coupure");
  });

  it("assemble les morceaux et transmet l'etag à l'écriture conditionnelle", async () => {
    const vus: unknown[][] = [];
    const p = port({
      fluxObjetGeneralR2: async () =>
        (async function* () {
          yield new Uint8Array([1]);
          yield new Uint8Array([2]);
        })(),
      remplacerObjetR2SiInchange: async (...a) => {
        vus.push(a);
        return false;
      },
    });
    expect(await p.lire("a", '"e"')).toEqual(Buffer.from([1, 2]));
    expect(await p.remplacer("a", Buffer.from([3]), '"e"', "t")).toBe(false);
    expect(vus).toEqual([["a", Buffer.from([3]), '"e"', "t"]]);
  });
});

describe("liste blanche des appels de stockage", () => {
  const source = readFileSync(
    resolve(process.cwd(), "scripts/securite/rotation-cle-r2.ts"),
    "utf8",
  );
  const ADMIS = [
    "listerObjetsR2", // lister
    "enteteObjetR2", // entête
    "lirePlageObjetR2", // lecture
    "fluxObjetGeneralR2", // lecture
    "remplacerObjetR2SiInchange", // remplacement conditionnel
    "isR2Configured", // ne touche pas au stockage
    "ObjetR2Modifie", // classe d'erreur
  ];

  it("le script n'appelle que ces fonctions de stockage", () => {
    const appels = [...source.matchAll(/(?<![-\w/])r2\.(\w+)/g)].map((m) => m[1]!);
    expect(appels).toContain("remplacerObjetR2SiInchange");
    expect(appels.filter((a) => !ADMIS.includes(a))).toEqual([]);
  });

  it("aucun autre accès au stockage : un seul import, sans destructuration ni SDK", () => {
    expect(source.match(/import\("@\/lib\/r2-storage"\)/g)).toHaveLength(2); // le type, puis l'ouverture
    expect(source).not.toMatch(/from "@\/lib\/r2-storage"/);
    expect(source).not.toMatch(/\br2\[|\}\s*=\s*r2\b|\.\.\.r2\b|@aws-sdk/);
  });

  it("un passage complet ne demande au module rien d'autre", async () => {
    const r = await lancer(["--appliquer", "--inventaire"], uneFacture());
    expect(r.appels.length).toBeGreaterThan(5);
    expect(r.appels.filter((a) => !ADMIS.includes(a))).toEqual([]);
  });
});
