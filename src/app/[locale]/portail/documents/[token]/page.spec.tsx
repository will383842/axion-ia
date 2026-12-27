// @vitest-environment node
/**
 * Page de documents du devis. La vérification du jeton est la VRAIE (`verifierTokenDocument` et la signature
 * HMAC) : seule la base est simulée. Un test qui simulerait la vérification ne prouverait rien d'elle.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  reglage: vi.fn(),
  jeton: vi.fn(),
  jetonMaj: vi.fn(),
  devis: vi.fn(),
  ficheEssai: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: { findUnique: m.reglage },
    documentSignatureToken: { findUnique: m.jeton, updateMany: m.jetonMaj },
    devis: { findFirst: m.devis },
    clientTestInterne: { findUnique: m.ficheEssai },
  },
}));

import { routing } from "@/i18n/routing";
import { urlPorteUnSecret } from "@/lib/analytics/routes-privees";
import { signMagicToken } from "@/lib/magic-token";
import { PIECES_ESSAI } from "@/server/qualiopi/devis/documents-devis";

import DocumentsDevisPage, * as modulePage from "./page";

const DOC = "11111111-1111-4111-8111-111111111111";
const JOUR = 24 * 60 * 60 * 1000;
const EMAIL = "signataire@client.test";
const NOM = "Signataire Fictif";

function emettre(ttlMs = JOUR): Promise<string> {
  return signMagicToken({
    scope: "document_signature",
    resourceId: DOC,
    email: EMAIL,
    ttlMs,
  });
}
const ligneJeton = (over: Record<string, unknown> = {}) => ({
  id: "22222222-2222-4222-8222-222222222222",
  documentGenereId: DOC,
  partie: "client",
  signataireNom: NOM,
  signataireEmail: EMAIL,
  signataireQualite: null,
  expiresAt: new Date(Date.now() + JOUR),
  revokedAt: null,
  usedAt: new Date(),
  ...over,
});
const ligneDevis = (over: Record<string, unknown> = {}, piece: Record<string, unknown> = {}) => ({
  numero: "AXI-DEV-0000-000",
  statut: "envoye",
  sentAt: new Date("2027-01-04T09:00:00Z"),
  clientId: "33333333-3333-4333-8333-333333333333",
  documentGenere: {
    type: "devis",
    pdfUrl: "https://stockage.test/cle-secrete.pdf",
    createdAt: new Date("2027-01-03T09:00:00Z"),
    annuleeAt: null,
    ...piece,
  },
  ...over,
});

async function rendu(token: string, locale = "fr"): Promise<string> {
  const el = await DocumentsDevisPage({ params: Promise.resolve({ locale, token }) });
  return renderToStaticMarkup(el as never);
}

beforeEach(() => {
  vi.resetAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db:5432/x";
  process.env["AUTH_SECRET"] = "secret-de-test-sans-valeur-0123456789";
  m.reglage.mockResolvedValue({ value: { etat: "actif" } });
  m.jeton.mockResolvedValue(ligneJeton());
  m.jetonMaj.mockResolvedValue({ count: 0 });
  m.devis.mockResolvedValue(ligneDevis());
  m.ficheEssai.mockResolvedValue(null);
});

describe("interrupteur", () => {
  it.each([
    ["clé absente", null],
    ["éteint", { value: { etat: "eteint" } }],
    ["valeur inconnue", { value: { etat: "oui" } }],
  ])("%s : page introuvable, le jeton n'est pas lu", async (_, reglage) => {
    m.reglage.mockResolvedValue(reglage);
    await expect(rendu(await emettre())).rejects.toThrow("NOT_FOUND");
    expect(m.jeton).not.toHaveBeenCalled();
    expect(m.devis).not.toHaveBeenCalled();
  });
  it("base illisible : page introuvable", async () => {
    m.reglage.mockRejectedValue(new Error("base"));
    await expect(rendu(await emettre())).rejects.toThrow("NOT_FOUND");
  });
  it("lit la clé `qualiopi.devis_documents.actif`", async () => {
    await rendu(await emettre());
    expect(m.reglage.mock.calls[0]?.[0]).toMatchObject({
      where: { key: "qualiopi.devis_documents.actif" },
    });
  });
});

describe("refus : un seul écran, sans motif", () => {
  async function ecranInconnu(): Promise<string> {
    m.jeton.mockResolvedValue(null);
    return rendu(await emettre());
  }

  it("inconnu : « Ce lien n’est plus valable », aucune lecture du devis", async () => {
    const html = await ecranInconnu();
    expect(html).toContain("Ce lien n’est plus valable");
    expect(html).not.toMatch(/expir|révoqu|désactiv|annul|refus|inconnu|jours/i);
    expect(m.devis).not.toHaveBeenCalled();
  });

  const jetonsRefuses: ReadonlyArray<[string, () => Promise<string>]> = [
    ["expiré (signature)", () => emettre(-1000)],
    [
      "expiré (base)",
      () => {
        m.jeton.mockResolvedValue(ligneJeton({ expiresAt: new Date(Date.now() - 1000) }));
        return emettre();
      },
    ],
    [
      "révoqué",
      () => {
        m.jeton.mockResolvedValue(ligneJeton({ revokedAt: new Date() }));
        return emettre();
      },
    ],
    ["falsifié", async () => `${await emettre()}AAAA`],
    ["mal formé", async () => "nimporte-quoi"],
    [
      "émis pour un autre usage",
      () => signMagicToken({ scope: "presence_confirmation", resourceId: DOC }),
    ],
    [
      "émis pour une autre partie que le client",
      () => {
        m.jeton.mockResolvedValue(ligneJeton({ partie: "axionia" }));
        return emettre();
      },
    ],
  ];
  it.each(jetonsRefuses)("%s : écran identique à celui d'un jeton inconnu", async (_, preparer) => {
    const reference = await ecranInconnu();
    m.jeton.mockResolvedValue(ligneJeton());
    expect(await rendu(await preparer())).toBe(reference);
    expect(m.devis).not.toHaveBeenCalled();
  });

  it.each([
    ["aucun devis", null],
    ["devis refusé", ligneDevis({ statut: "refuse" })],
    ["devis expiré", ligneDevis({ statut: "expire" })],
    ["devis brouillon", ligneDevis({ statut: "brouillon" })],
    ["pièce annulée", ligneDevis({}, { annuleeAt: new Date() })],
    ["pièce d'un autre type", ligneDevis({}, { type: "convention" })],
  ])("jeton valide, %s : même écran", async (_, devis) => {
    const reference = await ecranInconnu();
    m.jeton.mockResolvedValue(ligneJeton());
    m.devis.mockResolvedValue(devis);
    expect(await rendu(await emettre())).toBe(reference);
  });
});

describe("liste des documents", () => {
  it.each(["envoye", "accepte", "transforme_convention"])(
    "devis %s : intitulé, type, date et bouton vers la route existante",
    async (statut) => {
      m.devis.mockResolvedValue(ligneDevis({ statut }));
      const token = await emettre();
      const html = await rendu(token);
      expect(html).toContain("Devis AXI-DEV-0000-000");
      expect(html).toContain("Devis · 04/01/2027");
      expect(html).toContain(`href="/fr/portail/signer/${token}/pdf"`);
      expect(html).toContain("Télécharger");
    },
  );
  it("la route de téléchargement visée existe", () => {
    expect(existsSync("src/app/[locale]/portail/signer/[token]/pdf/route.ts")).toBe(true);
  });
  it("sans PDF : la pièce est listée, sans bouton", async () => {
    m.devis.mockResolvedValue(ligneDevis({}, { pdfUrl: null }));
    const html = await rendu(await emettre());
    expect(html).toContain("Devis AXI-DEV-0000-000");
    expect(html).not.toContain("Télécharger");
  });
  it("lecture seule : ni formulaire, ni bouton d'action, ni script", async () => {
    expect(await rendu(await emettre())).not.toMatch(/<(form|button|input|script)\b/);
  });
});

describe("essai", () => {
  beforeEach(() => m.reglage.mockResolvedValue({ value: { etat: "essai" } }));

  it("client réel : page introuvable", async () => {
    await expect(rendu(await emettre())).rejects.toThrow("NOT_FOUND");
  });
  it("fiche d'essai : jeu d'exemple seulement, sans bouton ni donnée du devis", async () => {
    m.ficheEssai.mockResolvedValue({ clientId: "x" });
    const html = await rendu(await emettre());
    for (const p of PIECES_ESSAI) expect(html).toContain(p.intitule);
    expect(html).toContain("Page d’essai");
    expect(html).not.toContain("AXI-DEV-0000-000");
    expect(html).not.toContain("Télécharger");
  });
  it("jeton refusé : même écran neutre", async () => {
    m.jeton.mockResolvedValue(ligneJeton({ revokedAt: new Date() }));
    expect(await rendu(await emettre())).toContain("Ce lien n’est plus valable");
  });
});

describe("premier usage du lien : écrit seulement quand la page montre les documents", () => {
  beforeEach(() => m.jeton.mockResolvedValue(ligneJeton({ usedAt: null })));

  it("essai, client réel : refusé sans aucune écriture", async () => {
    m.reglage.mockResolvedValue({ value: { etat: "essai" } });
    await expect(rendu(await emettre())).rejects.toThrow("NOT_FOUND");
    expect(m.ficheEssai).toHaveBeenCalledTimes(1);
    expect(m.jetonMaj).not.toHaveBeenCalled();
  });
  it.each([
    ["devis refusé", () => m.devis.mockResolvedValue(ligneDevis({ statut: "refuse" }))],
    [
      "autre partie que le client",
      () => m.jeton.mockResolvedValue(ligneJeton({ usedAt: null, partie: "axionia" })),
    ],
  ])("%s : aucune écriture", async (_, preparer) => {
    preparer();
    expect(await rendu(await emettre())).toContain("Ce lien n’est plus valable");
    expect(m.jetonMaj).not.toHaveBeenCalled();
  });
  it("essai, fiche d'essai : écrit une fois, après le contrôle", async () => {
    m.reglage.mockResolvedValue({ value: { etat: "essai" } });
    m.ficheEssai.mockResolvedValue({ clientId: "x" });
    await rendu(await emettre());
    expect(m.jetonMaj).toHaveBeenCalledTimes(1);
    expect(m.ficheEssai.mock.invocationCallOrder[0]!).toBeLessThan(
      m.jetonMaj.mock.invocationCallOrder[0]!,
    );
  });
  it("actif : écrit une fois, sans écraser une date déjà posée", async () => {
    await rendu(await emettre());
    expect(m.jetonMaj).toHaveBeenCalledTimes(1);
    expect(m.jetonMaj).toHaveBeenCalledWith({
      where: { id: ligneJeton().id, usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
  });
});

describe("langue de l'adresse", () => {
  it.each(["de", "xx", "FR", "", "videos"])(
    "« %s » inconnue : page introuvable, rien n'est lu",
    async (locale) => {
      await expect(rendu(await emettre(), locale)).rejects.toThrow("NOT_FOUND");
      for (const lecture of [m.reglage, m.jeton, m.jetonMaj, m.devis]) {
        expect(lecture).not.toHaveBeenCalled();
      }
    },
  );
  it.each(routing.locales)("« %s » connue : la page s'affiche", async (locale) => {
    expect(await rendu(await emettre(), locale)).toContain("Devis AXI-DEV-0000-000");
  });
});

describe("adresse et confidentialité", () => {
  it("la page n'ajoute aucune donnée à l'adresse : le jeton seul, sans paramètre", async () => {
    const token = await emettre();
    const html = await rendu(token);
    const adresses = [...html.matchAll(/href="([^"]+)"/g)].map((x) => x[1] ?? "");
    const aJeton = adresses.filter((a) => a.includes(token));
    expect(aJeton).toEqual([`/fr/portail/signer/${token}/pdf`]);
    for (const a of adresses) {
      expect(a).not.toMatch(/@|AXI-DEV|signataire/i);
      expect(a.replace(/\?v=[\w-]+$/, "")).not.toContain("?");
    }
  });
  it("ni nom, ni e-mail, ni adresse de stockage dans la page", async () => {
    const html = await rendu(await emettre());
    for (const secret of [NOM, EMAIL, "stockage.test", "cle-secrete"]) {
      expect(html).not.toContain(secret);
    }
  });
  it("noindex, nofollow, titre sans donnée", () => {
    expect(modulePage.metadata.robots).toEqual({ index: false, follow: false });
    expect(modulePage.metadata.title).toBe("Documents de votre devis");
  });
  it("no-store : rendu forcé à la demande, comme la page de signature, sans cache déclaré", () => {
    expect(modulePage.dynamic).toBe("force-dynamic");
    const source = readFileSync(PAGE, "utf8");
    expect(source).not.toMatch(/\brevalidate\b|generateStaticParams|unstable_cache|"use cache"/);
  });
  it("absente de `pathnames` (donc du plan du site) et coupée de la mesure d'audience", () => {
    const declarees = JSON.stringify(routing.pathnames);
    expect(declarees).not.toContain("/portail/documents");
    expect(urlPorteUnSecret("/fr/portail/documents/jeton")).toBe(true);
  });
});

/* ───────────── Garde statique ───────────── */

const RACINE = process.cwd();
const PAGE = join(RACINE, "src/app/[locale]/portail/documents/[token]/page.tsx");
/** Composeur, file d'envoi, gabarits d'e-mail, actions serveur, envoi des devis. */
const INTERDITS =
  /^src\/(?:server\/email-manuel|server\/email|server\/queue|server\/actions|lib\/email|components\/admin)\/|^src\/server\/qualiopi\/devis\/(?:email-devis|contenu-email|marquer-devis-envoye|assistant\/)|\/emettre-lien-signature|\/lien-a-l-envoi/;

function resoudre(depuis: string, cible: string): string | null {
  const base = cible.startsWith("@/")
    ? join(RACINE, "src", cible.slice(2))
    : cible.startsWith(".")
      ? resolve(dirname(depuis), cible)
      : null;
  if (base === null) return null;
  const essais = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((s) => base + s);
  return essais.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

/** Tous les fichiers du dépôt atteints par les imports, de proche en proche. */
function fermeture(entree: string): string[] {
  const vus = new Set<string>();
  const file = [entree];
  while (file.length > 0) {
    const f = file.pop()!;
    if (vus.has(f)) continue;
    vus.add(f);
    if (!/\.tsx?$/.test(f)) continue;
    const source = readFileSync(f, "utf8");
    for (const x of source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const suivant = resoudre(f, x[1]!);
      if (suivant !== null) file.push(suivant);
    }
  }
  return [...vus].map((f) => relative(RACINE, f));
}

describe("garde statique : rien du composeur ni de l'envoi", () => {
  it("la page n'atteint aucun module interdit, même indirectement", () => {
    const atteints = fermeture(PAGE);
    expect(atteints).toContain("src/server/qualiopi/documents/signature/token-document.ts");
    expect(atteints).toContain("src/server/qualiopi/devis/documents-devis.ts");
    expect(atteints.filter((f) => INTERDITS.test(f))).toEqual([]);
  });
  it("la garde mord : l'action d'envoi des devis est bien reconnue comme interdite", () => {
    const envoi = join(RACINE, "src/server/actions/qualiopi/facturation-emails.ts");
    expect(fermeture(envoi).some((f) => INTERDITS.test(f))).toBe(true);
  });
  it("le jeton est vérifié par la fonction de la page de signature, sans copie", () => {
    const appel =
      /import \{[^}]*\bverifierTokenDocument\b[^}]*\} from "@\/server\/qualiopi\/documents\/signature\/token-document"/;
    const signer = join(RACINE, "src/app/[locale]/portail/signer/[token]/page.tsx");
    for (const f of [PAGE, signer]) expect(readFileSync(f, "utf8")).toMatch(appel);
    expect(readFileSync(PAGE, "utf8")).not.toMatch(/verifyMagicToken|documentSignatureToken/);
  });
  it("aucun mot interdit, emoji ni tiret long dans les textes de la page", () => {
    const vue = readFileSync(
      join(RACINE, "src/app/[locale]/portail/_v2027/DocumentsDevis.tsx"),
      "utf8",
    );
    const textes = vue + JSON.stringify(PIECES_ESSAI);
    expect(textes).not.toMatch(
      /garanti|offert|certifi|qualiopi|diagnostic ia|—|–|\p{Extended_Pictographic}/iu,
    );
  });
});
