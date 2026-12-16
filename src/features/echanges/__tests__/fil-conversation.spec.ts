// Lot L5b : le fil de la conversation — l'ordre, les doublons, « Reçue » sur preuve, la source en
// panne annoncée, le texte réservé, l'app qui atterrit avant la migration (P2022).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));

import {
  fusionnerFil,
  filAReponseRecue,
  lireFilConversation,
  type EntreeFil,
  type GroupeFil,
} from "../fil-conversation";

const t = (iso: string) => new Date(iso);

function entree(
  p: Partial<EntreeFil> & Pick<EntreeFil, "cle" | "source" | "sens" | "date">,
): EntreeFil {
  return {
    titre: "Objet",
    texte: null,
    citation: null,
    automatique: false,
    autreExpediteur: false,
    pieceJointe: false,
    lienZoho: null,
    ...p,
  };
}

describe("fusionnerFil : l'ordre et les doublons", () => {
  it("du plus ancien au plus récent, sources mêlées ; à égalité, la demande d'abord", () => {
    const fil = fusionnerFil([
      {
        source: "recues",
        entrees: [
          entree({ cle: "r1", source: "recues", sens: "recu", date: t("2026-12-10T09:00:00Z") }),
        ],
      },
      {
        source: "demande",
        entrees: [
          entree({ cle: "d", source: "demande", sens: "recu", date: t("2026-12-01T10:00:00Z") }),
        ],
      },
      {
        source: "automatiques",
        entrees: [
          entree({
            cle: "a",
            source: "automatiques",
            sens: "envoye",
            date: t("2026-12-01T10:00:00Z"),
          }),
        ],
      },
      {
        source: "console",
        entrees: [
          entree({
            cle: "c",
            source: "console",
            sens: "envoye",
            idReponse: "R",
            date: t("2026-12-05T10:00:00Z"),
          }),
        ],
      },
    ]);
    expect(fil.entrees.map((e) => e.cle)).toEqual(["d", "a", "c", "r1"]);
    expect(fil.enPanne).toEqual([]);
  });

  it("une clé en double n'apparaît qu'une fois", () => {
    const e = entree({ cle: "x", source: "zoho", sens: "envoye", date: t("2026-12-02T10:00:00Z") });
    const fil = fusionnerFil([
      { source: "zoho", entrees: [e, e] },
      { source: "console", entrees: [{ ...e, source: "console" }] },
    ]);
    expect(fil.entrees).toHaveLength(1);
  });

  it("une source en panne est ANNONCÉE, jamais prise pour une source vide", () => {
    const fil = fusionnerFil([
      { source: "demande", entrees: [] },
      { source: "recues", entrees: null },
      { source: "console", entrees: null },
    ]);
    expect(fil.enPanne).toEqual(["console", "recues"]);
  });
});

describe("fusionnerFil : « Reçue » seulement sur preuve (C31)", () => {
  const console1 = entree({
    cle: "c1",
    source: "console",
    sens: "envoye",
    idReponse: "R1",
    date: t("2026-12-02T10:00:00Z"),
  });
  const console2 = entree({
    cle: "c2",
    source: "console",
    sens: "envoye",
    idReponse: "R2",
    date: t("2026-12-04T10:00:00Z"),
  });
  const marque = (groupes: GroupeFil[]) =>
    Object.fromEntries(
      fusionnerFil(groupes)
        .entrees.filter((e) => e.source === "console")
        .map((e) => [e.idReponse, !!e.recue]),
    );

  it("par en-tête : seule la réponse désignée est « Reçue »", () => {
    const recue = entree({
      cle: "r",
      source: "recues",
      sens: "recu",
      rattachement: "entete",
      reponseAId: "R1",
      date: t("2026-12-05T10:00:00Z"),
    });
    expect(
      marque([
        { source: "console", entrees: [console1, console2] },
        { source: "recues", entrees: [recue] },
      ]),
    ).toEqual({ R1: true, R2: false });
  });

  it("sans en-tête (adresse) : les réponses parties AVANT le message sont « Reçues », pas celles d'après", () => {
    const recue = entree({
      cle: "r",
      source: "recues",
      sens: "recu",
      rattachement: "adresse",
      date: t("2026-12-03T10:00:00Z"),
    });
    expect(
      marque([
        { source: "console", entrees: [console1, console2] },
        { source: "recues", entrees: [recue] },
      ]),
    ).toEqual({ R1: true, R2: false });
  });

  it("une réponse automatique ne prouve rien", () => {
    const auto = entree({
      cle: "r",
      source: "recues",
      sens: "recu",
      automatique: true,
      rattachement: "adresse",
      date: t("2026-12-09T10:00:00Z"),
    });
    expect(
      marque([
        { source: "console", entrees: [console1] },
        { source: "recues", entrees: [auto] },
      ]),
    ).toEqual({ R1: false });
  });

  it("aucune réponse reçue : rien n'est « Reçue » et le fil ne se montre pas", () => {
    const fil = fusionnerFil([{ source: "console", entrees: [console1] }]);
    expect(fil.entrees[0]!.recue).toBeUndefined();
    expect(filAReponseRecue(fil)).toBe(false);
  });
});

// ── Les lectures ─────────────────────────────────────────────────────────────

const CLE_PII = "cd".repeat(32);
const HASH = "e".repeat(64);

interface Faux {
  recues: Array<Record<string, unknown>>;
  erreurRecues?: unknown;
  erreurAccuse?: unknown;
  ancienneSeulement?: boolean;
  statutReponse?: string;
  zoho?: Array<Record<string, unknown>>;
}

function creerPrisma(f: Faux) {
  return {
    submission: {
      findUnique: vi.fn(async () => ({
        submittedAt: t("2026-12-01T10:00:00Z"),
        contactEmailHash: HASH,
        details: { message: "Bonjour, une question." },
      })),
    },
    emailLog: {
      findMany: vi.fn(async () => {
        if (f.erreurAccuse) throw f.erreurAccuse;
        return [
          {
            id: "log1",
            createdAt: t("2026-12-01T10:00:05Z"),
            sentAt: t("2026-12-01T10:00:06Z"),
            contenu: { subject: "Bien reçu" },
          },
        ];
      }),
    },
    submissionReply: {
      findMany: vi.fn(async () => [
        {
          id: "R1",
          repliedAt: t("2026-12-02T10:00:00Z"),
          sentAt: t("2026-12-02T10:00:03Z"),
          subject: "Re: votre demande",
          bodyText: "Bonjour, voici ma réponse.",
          deliveryStatus: f.statutReponse ?? "sent",
          failedAt: null,
        },
      ]),
    },
    emailZohoEnvoye: { findMany: vi.fn(async () => f.zoho ?? []) },
    submissionInboundReply: {
      findMany: vi.fn(
        async (a: {
          select: Record<string, boolean>;
          orderBy?: { receivedAt: "asc" | "desc" };
          take?: number;
        }) => {
          if (f.erreurRecues) throw f.erreurRecues;
          if (f.ancienneSeulement && a.select["corpsChiffre"]) {
            throw Object.assign(new Error("colonne"), { code: "P2022" });
          }
          // Comme la base : tri demandé, puis plafond.
          const sens = a.orderBy?.receivedAt === "desc" ? -1 : 1;
          const triees = [...f.recues].sort(
            (x, y) =>
              sens * ((x["receivedAt"] as Date).getTime() - (y["receivedAt"] as Date).getTime()),
          );
          return triees
            .slice(0, a.take ?? triees.length)
            .map((l) =>
              a.select["corpsChiffre"]
                ? l
                : { ...l, corpsChiffre: undefined, rattachement: undefined },
            );
        },
      ),
    },
  };
}

const ligneRecue = (p: Record<string, unknown> = {}) => ({
  id: "ir1",
  receivedAt: t("2026-12-03T09:00:00Z"),
  fromEmailHash: HASH,
  subject: "Re: votre demande",
  excerpt: encryptPii("Oui, jeudi."),
  zohoMessageId: "zm1",
  auto: false,
  corpsChiffre: encryptPii("Oui, jeudi me convient.\n\nLe 2 déc. 2026, Axion a écrit :\n> Bonjour"),
  rattachement: "entete",
  reponseAId: "R1",
  piecesJointes: 1,
  ...p,
});

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = CLE_PII;
});

describe("lireFilConversation", () => {
  it("réunit message, accusé, réponse de la console et réponse reçue ; texte entier, citation à part", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue()] });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    expect(fil.entrees.map((e) => e.source)).toEqual([
      "demande",
      "automatiques",
      "console",
      "recues",
    ]);
    const recue = fil.entrees.find((e) => e.source === "recues")!;
    expect(recue.texte).toBe("Oui, jeudi me convient.");
    expect(recue.citation).toMatch(/^Le 2 déc\. 2026/);
    expect(recue.pieceJointe).toBe(true);
    expect(recue.autreExpediteur).toBe(false);
    expect(recue.lienZoho).toMatch(/^https:\/\/mail\.zoho\./);
    expect(fil.entrees.find((e) => e.source === "console")!.recue).toBe(true);
    expect(filAReponseRecue(fil)).toBe(true);
  });

  it("🔴 plus de 200 réponses reçues : le plafond coupe les plus anciennes, jamais la dernière (L5b2)", async () => {
    const recues = Array.from({ length: 205 }, (_, i) =>
      ligneRecue({
        id: `ir${i}`,
        zohoMessageId: `zm${i}`,
        receivedAt: new Date(Date.parse("2026-12-03T00:00:00Z") + i * 60_000),
      }),
    );
    h.prisma = creerPrisma({ recues });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    const recuesDuFil = fil.entrees.filter((e) => e.source === "recues");
    expect(recuesDuFil).toHaveLength(200);
    // La plus récente est là, la plus ancienne est partie, et l'ordre reste du plus ancien au plus récent.
    expect(recuesDuFil.some((e) => e.cle === "recue:ir204")).toBe(true);
    expect(recuesDuFil.some((e) => e.cle === "recue:ir0")).toBe(false);
    expect(recuesDuFil[0]!.cle).toBe("recue:ir5");
    expect(recuesDuFil[199]!.cle).toBe("recue:ir204");
  });

  it("une réponse venue d'une autre adresse est marquée « autre expéditeur »", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue({ fromEmailHash: "f".repeat(64) })] });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    expect(fil.entrees.find((e) => e.source === "recues")!.autreExpediteur).toBe(true);
  });

  it("🔴 sans le droit de lire les e-mails : le texte n'est ni déchiffré ni rendu", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue()] });
    const fil = await lireFilConversation("s1", { voitCorps: false });
    const recue = fil.entrees.find((e) => e.source === "recues")!;
    expect(recue.texte).toBeNull();
    expect(recue.citation).toBeNull();
    expect(recue.texteReserve).toBe(true);
    expect(JSON.stringify(fil)).not.toContain("jeudi");
    expect(JSON.stringify(fil)).not.toContain("voici ma réponse");
  });

  it("l'app atterrit avant la migration (P2022) : retombe sur l'extrait, sans casser", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue()], ancienneSeulement: true });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    const recue = fil.entrees.find((e) => e.source === "recues")!;
    expect(recue.texte).toBe("Oui, jeudi.");
    expect(recue.extraitSeul).toBe(true);
    expect(fil.enPanne).toEqual([]);
  });

  it("une source qui échoue est annoncée et remontée, les autres restent", async () => {
    h.prisma = creerPrisma({ recues: [], erreurRecues: new Error("panne") });
    const erreurs: string[] = [];
    const fil = await lireFilConversation("s1", { voitCorps: true }, (s) => erreurs.push(s));
    expect(fil.enPanne).toEqual(["recues"]);
    expect(erreurs).toEqual(["recues"]);
    expect(fil.entrees.map((e) => e.source)).toEqual(["demande", "automatiques", "console"]);
  });

  it("la demande illisible : le fil le dit, ne lève pas", async () => {
    h.prisma = {
      submission: {
        findUnique: vi.fn(async () => {
          throw new Error("panne");
        }),
      },
    };
    const fil = await lireFilConversation("s1", { voitCorps: true });
    expect(fil.enPanne).toEqual(["demande"]);
    expect(fil.entrees).toEqual([]);
  });
});

describe("🔴 état d'envoi : « Reçue » seulement pour une réponse PARTIE", () => {
  it("réponse en échec + réponse reçue rattachée par adresse après elle : pas « Reçue », et dite non partie", async () => {
    h.prisma = creerPrisma({
      recues: [ligneRecue({ rattachement: "adresse", reponseAId: null })],
      statutReponse: "failed",
    });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    const c = fil.entrees.find((e) => e.source === "console")!;
    expect(c.nonPartie).toBe(true);
    expect(c.recue).toBeUndefined();
  });

  it("réponse en attente ou rejetée : jamais « Reçue » non plus, même désignée par en-tête", async () => {
    for (const statut of ["pending", "bounced", "complained"]) {
      h.prisma = creerPrisma({ recues: [ligneRecue()], statutReponse: statut });
      const c = (await lireFilConversation("s1", { voitCorps: true })).entrees.find(
        (e) => e.source === "console",
      )!;
      expect(c.nonPartie).toBe(true);
      expect(c.recue).toBeUndefined();
    }
  });

  it("réponse partie : « Reçue » comme avant", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue()] });
    const c = (await lireFilConversation("s1", { voitCorps: true })).entrees.find(
      (e) => e.source === "console",
    )!;
    expect(c.nonPartie).toBe(false);
    expect(c.recue).toBe(true);
  });
});

describe("🔴 aucun objet ni lien rendu sans le droit de lire les e-mails", () => {
  it("source Zoho non lue, objets des réponses reçues neutres", async () => {
    const p = creerPrisma({
      recues: [ligneRecue({ subject: "Re: SECRET-OBJET" })],
      zoho: [
        {
          id: "z1",
          zohoMessageId: "zm9",
          envoyeLe: t("2026-12-02T12:00:00Z"),
          objet: "SECRET-ZOHO",
          extraitChiffre: null,
        },
      ],
    });
    h.prisma = p;
    const fil = await lireFilConversation("s1", { voitCorps: false });
    expect(p.emailZohoEnvoye.findMany).not.toHaveBeenCalled();
    const sortie = JSON.stringify(
      fil.entrees.filter((e) => e.source === "zoho" || e.source === "recues"),
    );
    expect(sortie).not.toMatch(/SECRET/);
    expect(fil.entrees.find((e) => e.source === "recues")!.titre).toBe("Réponse de la personne");
  });
});

describe("dossier Spam", () => {
  it("une réponse rangée « +spam » est marquée indésirable", async () => {
    h.prisma = creerPrisma({ recues: [ligneRecue({ rattachement: "adresse+spam" })] });
    const fil = await lireFilConversation("s1", { voitCorps: true });
    expect(fil.entrees.find((e) => e.source === "recues")!.indesirable).toBe(true);
  });
});
