// Outils de test du circuit « photo de l'apporteur » (A0-01, PR 2) : une base en mémoire qui sait faire
// ce que le circuit lui demande (et rien d'autre), des images fictives, des dossiers temporaires.
// Aucune donnée réelle : photos fabriquées par Sharp ou fixtures du dépôt.
import { randomUUID } from "node:crypto";
import { mkdtempSync, existsSync, readdirSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

type Ligne = Record<string, unknown>;

function egal(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function correspond(ligne: Ligne, where: Ligne | undefined): boolean {
  if (!where) return true;
  for (const [cle, attendu] of Object.entries(where)) {
    const v = ligne[cle];
    if (attendu !== null && typeof attendu === "object" && !(attendu instanceof Date)) {
      const op = attendu as Record<string, unknown>;
      if ("in" in op && !(op["in"] as unknown[]).some((x) => egal(x, v))) return false;
      if ("gte" in op && !(v instanceof Date && v.getTime() >= (op["gte"] as Date).getTime()))
        return false;
      if ("lt" in op && !(v instanceof Date && v.getTime() < (op["lt"] as Date).getTime()))
        return false;
      if ("not" in op && egal(v, op["not"])) return false;
    } else if (!egal(v, attendu)) return false;
  }
  return true;
}

export interface FauxEtat {
  members: Ligne[];
  photos: Ligne[];
  events: Ligne[];
  logs: Ligne[];
  ledger: Ligne[];
  consentements: Ligne[];
  reglages: Record<string, boolean>;
  verrous: number;
}

export function creerFaux() {
  const etat: FauxEtat = {
    members: [],
    photos: [],
    events: [],
    logs: [],
    ledger: [],
    consentements: [],
    reglages: {},
    verrous: 0,
  };
  let file: Promise<unknown> = Promise.resolve();

  const table = (rows: () => Ligne[], defauts: () => Ligne, avecMaj = false) => ({
    create: async ({ data }: { data: Ligne }) => {
      const ligne: Ligne = { id: randomUUID(), ...defauts(), ...data };
      if (avecMaj) ligne["updatedAt"] = ligne["updatedAt"] ?? new Date();
      rows().push(ligne);
      return { ...ligne };
    },
    findMany: async ({ where }: { where?: Ligne } = {}) =>
      rows()
        .filter((l) => correspond(l, where))
        .map((l) => ({ ...l })),
    findFirst: async ({ where }: { where?: Ligne } = {}) => {
      const l = rows().find((x) => correspond(x, where));
      return l ? { ...l } : null;
    },
    findUnique: async ({ where }: { where: Ligne }) => {
      const l = rows().find((x) => correspond(x, where));
      return l ? { ...l } : null;
    },
    count: async ({ where }: { where?: Ligne } = {}) =>
      rows().filter((l) => correspond(l, where)).length,
    update: async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const l = rows().find((x) => correspond(x, where));
      if (!l) throw new Error("introuvable");
      Object.assign(l, data);
      if (avecMaj)
        l["updatedAt"] = new Date(Math.max(Date.now(), (l["updatedAt"] as Date).getTime() + 1));
      return { ...l };
    },
    updateMany: async ({ where, data }: { where?: Ligne; data: Ligne }) => {
      const cibles = rows().filter((l) => correspond(l, where));
      for (const l of cibles) {
        Object.assign(l, data);
        if (avecMaj)
          l["updatedAt"] = new Date(Math.max(Date.now(), (l["updatedAt"] as Date).getTime() + 1));
      }
      return { count: cibles.length };
    },
  });

  const prisma = {
    teamMember: table(
      () => etat.members,
      () => ({}),
      true,
    ),
    teamMemberPhoto: table(
      () => etat.photos,
      () => ({
        etat: "en_examen",
        origine: "espace",
        jeton: null,
        originalPath: null,
        examenCodes: [],
        examenVerdict: null,
        refusMotif: null,
        raisonNonPublication: null,
        examenAt: null,
        publieeAt: null,
        remplaceeAt: null,
        retireeAt: null,
        retraitOrigine: null,
        retireePar: null,
        retraitMotif: null,
        creeAt: new Date(),
        majAt: new Date(),
      }),
    ),
    teamMemberEvent: table(
      () => etat.events,
      () => ({ createdAt: new Date() }),
    ),
    activityLog: table(
      () => etat.logs,
      () => ({}),
    ),
    costLedger: table(
      () => etat.ledger,
      () => ({}),
    ),
    consentEvent: table(
      () => etat.consentements,
      () => ({}),
    ),
    siteSetting: {
      findMany: async ({ where }: { where: { key: { in: string[] } } }) =>
        where.key.in
          .filter((k) => k in etat.reglages)
          .map((k) => ({
            key: k,
            value: etat.reglages[k]
              ? { actif: true, depuis: "2026-12-10T00:00:00.000Z" }
              : { actif: false, depuis: null },
            updatedAt: new Date(),
            updatedByAdminId: null,
          })),
    },
    $queryRaw: async (..._args: unknown[]) => {
      etat.verrous += 1;
      return [];
    },
    // La transaction réelle verrouille la ligne (FOR UPDATE) : ici, une file d'attente fait la même chose.
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
      const precedent = file;
      let relacher!: () => void;
      file = new Promise<void>((r) => (relacher = r));
      await precedent;
      try {
        return await cb(prisma);
      } finally {
        relacher();
      }
    },
  };
  return { prisma, etat };
}

export const ID_FICHE = "11111111-1111-4111-8111-111111111111";
export const ID_DOSSIER = "22222222-2222-4222-8222-222222222222";

export function fiche(over: Ligne = {}): Ligne {
  return {
    id: ID_FICHE,
    slug: "eloise",
    status: "publie",
    firstName: "Éloïse",
    apporteurReseauId: ID_DOSSIER,
    photoKind: "avatar",
    photoStoragePath: null,
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoEtat: "aucune",
    photoValideeAt: null,
    photoValideeParAdminId: null,
    photoRefusMotif: null,
    photoConsentAt: null,
    photoConsentVersion: null,
    consentSource: null,
    photoEffaceeAt: null,
    erasureRequestedAt: null,
    categoryAnswers: null,
    updatedAt: new Date("2026-12-01T10:00:00Z"),
    ...over,
  };
}

export const DOSSIER = { id: ID_DOSSIER, prenom: "Éloïse", nom: "Lefèvre" };

export function dossiersTemporaires() {
  const racine = mkdtempSync(join(tmpdir(), "photo-auto-"));
  process.env["TEAM_PHOTO_PRIVATE_PATH"] = join(racine, "prive");
  process.env["TEAM_PHOTO_PUBLIC_PATH"] = join(racine, "public");
  return { racine, prive: join(racine, "prive"), pub: join(racine, "public") };
}

/** Une photo « nette » fictive : bruit détaillé, carré 800 px. */
export async function imageNette(cote = 800, avecExif = false): Promise<Buffer> {
  const bruit = Buffer.alloc(cote * cote * 3);
  for (let i = 0; i < bruit.length; i++) bruit[i] = (i * 7919 + ((i >> 3) ^ (i * 31))) & 255;
  let p = sharp(bruit, { raw: { width: cote, height: cote, channels: 3 } });
  if (avecExif)
    p = p.withExif({ IFD0: { Copyright: "secret-copyright" }, IFD3: { GPSLatitudeRef: "N" } });
  return p.jpeg({ quality: 90 }).toBuffer();
}

export function fixture(nom: string): Buffer {
  return readFileSync(join(process.cwd(), "src/server/equipe/__tests__/fixtures", nom));
}

export function fichiersDe(dossier: string): string[] {
  return existsSync(dossier) ? readdirSync(dossier) : [];
}

export function vider(etat: FauxEtat): void {
  etat.members.length = 0;
  etat.photos.length = 0;
  etat.events.length = 0;
  etat.logs.length = 0;
  etat.ledger.length = 0;
  etat.consentements.length = 0;
  etat.verrous = 0;
  for (const k of Object.keys(etat.reglages)) delete etat.reglages[k];
}

/** Réglages du circuit : `photoAuto` et `vision` allumés ou éteints (éteints par défaut, comme en production). */
export function allumer(etat: FauxEtat, photoAuto: boolean, vision: boolean): void {
  etat.reglages["equipe.photo_auto"] = photoAuto;
  etat.reglages["equipe.photo_auto.vision"] = vision;
}

export const IMG_OK = '{"codes":[]}';
