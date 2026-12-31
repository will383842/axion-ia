/**
 * Le dépôt d'un montage de BOUT EN BOUT : le composant du candidat, les vraies
 * routes, le vrai jeton signé et le vrai disque. Seules la base et l'antivirus
 * sont simulés, et le réseau est abîmé à la demande.
 *
 * Signalement du 2026-12-26 : « le lien de dépôt ne fonctionne pas », lien valable.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const racine = mkdtempSync(join(tmpdir(), "circuit-videos-"));
process.env.CV_STORAGE_PATH = racine;
process.env.AUTH_SECRET = "a".repeat(40);

type Ligne = Record<string, unknown> & { id: string; statut: string; octetsRecus: number };
const base = vi.hoisted(() => ({
  lignes: new Map<string, unknown>(),
  n: 0,
  verrou: Promise.resolve() as Promise<void>,
}));
const lignes = base.lignes as Map<string, Ligne>;

vi.mock("@/lib/prisma", () => {
  type L = Record<string, unknown>;
  const toutes = () => [...base.lignes.values()] as L[];
  const correspond = (l: L, w: L) =>
    Object.entries(w).every(([k, v]) => {
      if (v && typeof v === "object" && "in" in v)
        return (v as { in: unknown[] }).in.includes(l[k]);
      if (v && typeof v === "object" && "lt" in v) return (l[k] as Date) < (v as { lt: Date }).lt;
      return l[k] === v;
    });
  const jobApplicationVideo = {
    create: async ({ data }: { data: L }) => {
      base.n += 1;
      const id = `22222222-2222-4222-8222-${String(base.n).padStart(12, "0")}`;
      const l = { id, octetsRecus: 0, motifRejet: null, createdAt: new Date(), ...data };
      base.lignes.set(id, l);
      return { ...l };
    },
    findUnique: async ({ where }: { where: { id: string } }) => {
      const l = base.lignes.get(where.id) as L | undefined;
      return l ? { ...l } : null;
    },
    findMany: async ({ where }: { where: L }) =>
      toutes()
        .filter((l) => correspond(l, where))
        .map((l) => ({ ...l })),
    count: async ({ where }: { where: L }) => {
      // Le temps d'un aller-retour : sans verrou, une autre annonce passe ici.
      const n = toutes().filter((l) => correspond(l, where)).length;
      await new Promise((r) => setTimeout(r, 10));
      return n;
    },
    update: async ({ where, data }: { where: { id: string }; data: L }) => {
      Object.assign(base.lignes.get(where.id) as L, data);
    },
    updateMany: async ({ where, data }: { where: L; data: L }) => {
      const c = toutes().filter((l) => correspond(l, where));
      c.forEach((l) => Object.assign(l, data));
      return { count: c.length };
    },
    deleteMany: async ({ where }: { where: L }) => {
      const c = toutes().filter((l) => correspond(l, where));
      c.forEach((l) => base.lignes.delete(l.id as string));
      return { count: c.length };
    },
    delete: async ({ where }: { where: { id: string } }) => void base.lignes.delete(where.id),
  };
  const prisma = {
    jobApplicationVideo,
    jobApplication: { findUnique: async () => ({ id: "x" }), update: async () => ({}) },
    // Le verrou `pg_advisory_xact_lock` : tenu jusqu'à la fin de SA transaction.
    $transaction: async (f: (tx: unknown) => unknown) => {
      let rendre = () => {};
      const tx = {
        ...prisma,
        $executeRaw: async () => {
          const precedent = base.verrou;
          base.verrou = new Promise<void>((r) => (rendre = r));
          await precedent;
          return 1;
        },
      };
      try {
        return await f(tx);
      } finally {
        rendre();
      }
    },
  };
  return { prisma };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/server/careers/clamav", () => ({ analyserFichier: async () => ({ issue: "sain" }) }));
vi.mock("@/features/admin-job-applications/journal", () => ({ consignerEvenement: vi.fn() }));

import { GET, POST } from "@/app/api/candidature/video/route";
import { DELETE, PUT } from "@/app/api/candidature/video/[videoId]/route";
import { POST as FIN } from "@/app/api/candidature/video/[videoId]/fin/route";
import { VIDEO_MORCEAU_OCTETS } from "@/lib/careers/videos";
import { signerJetonComplement } from "@/server/recrutement/jeton-complement";

import { DeposerVideos } from "../DeposerVideos";

const APP = "11111111-1111-4111-8111-111111111111";

type Suite = () => Promise<Response>;
/** Ce que le « réseau » fait d'un appel : passer, couper avant, perdre la réponse, refuser. */
let reseau: (methode: string, url: string, suite: Suite) => Promise<Response>;
let appels: { methode: string; url: string; a: number }[] = [];

const octetsDe = (b: Blob) =>
  new Promise<ArrayBuffer>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as ArrayBuffer);
    r.onerror = () => ko(r.error);
    r.readAsArrayBuffer(b);
  });
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function () {
    return octetsDe(this);
  };
}

async function serveur(url: string, init: RequestInit = {}): Promise<Response> {
  const methode = init.method ?? "GET";
  const corps = init.body instanceof Blob ? await octetsDe(init.body) : init.body;
  const req = new Request(`https://site.invalid${url}`, {
    method: methode,
    headers: init.headers as HeadersInit,
    ...(corps ? { body: corps instanceof ArrayBuffer ? Buffer.from(corps) : corps } : {}),
  }) as never;
  const params = Promise.resolve({ videoId: url.split("/")[4]?.split("?")[0] ?? "" });
  if (url.endsWith("/fin")) return FIN(req, { params });
  if (methode === "PUT") return PUT(req, { params });
  if (methode === "DELETE") return DELETE(req, { params });
  return methode === "POST" ? POST(req) : GET(req);
}

function montage(nom: string, taille: number, marque = "ftypqt  "): File {
  const b = Buffer.alloc(taille, 7);
  Buffer.from([0, 0, 0, 0x14]).copy(b, 0);
  Buffer.from(marque, "latin1").copy(b, 4);
  return new File([b], nom, { type: "video/quicktime" });
}
const choisir = (f: File) =>
  fireEvent.change(document.getElementById("deposer-video")!, { target: { files: [f] } });
const coupure = () => Promise.reject(new TypeError("Failed to fetch"));
const seule = () => [...lignes.values()][0]!;

beforeEach(async () => {
  cleanup();
  lignes.clear();
  rmSync(join(racine, "videos"), { recursive: true, force: true });
  appels = [];
  reseau = (_m, _u, suite) => suite();
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit = {}) => {
      const methode = init.method ?? "GET";
      appels.push({ methode, url, a: Date.now() });
      return reseau(methode, url, () => serveur(url, init));
    }),
  );
  render(<DeposerVideos jeton={await signerJetonComplement(APP, "offre")} />);
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

const ATTENTE = { timeout: 8000 };

describe("dépôt d'un montage, de bout en bout", () => {
  it("MOV de téléphone, extension en majuscules, plusieurs morceaux : reçu à l'identique", async () => {
    const f = montage("IMG_0042.MOV", VIDEO_MORCEAU_OCTETS + 1000);
    choisir(f);
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
    const recu = readFileSync(join(racine, "videos", APP, seule().id));
    expect(recu.equals(Buffer.from(await octetsDe(f)))).toBe(true);
    expect(seule().mime).toBe("video/quicktime");
  });

  it("morceau reçu, réponse perdue : la reprise aboutit, sans double écriture", async () => {
    let perdue = false;
    reseau = async (m, _u, suite) => {
      const r = await suite();
      if (m === "PUT" && !perdue) {
        perdue = true;
        return coupure();
      }
      return r;
    };
    choisir(montage("a.mov", VIDEO_MORCEAU_OCTETS + 1000));
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
    expect(seule().octetsRecus).toBe(VIDEO_MORCEAU_OCTETS + 1000);
  }, 15_000);

  it("🔴 FIN reçue, réponse perdue : le candidat ne lit pas un échec", async () => {
    let perdue = false;
    reseau = async (_m, u, suite) => {
      const r = await suite();
      if (u.endsWith("/fin") && !perdue) {
        perdue = true;
        return coupure();
      }
      return r;
    };
    choisir(montage("a.mov", 1000));
    await waitFor(() => expect(perdue).toBe(true), ATTENTE);
    await waitFor(() => expect(screen.getByText(/Reçue/)).toBeTruthy(), ATTENTE);
    expect(screen.queryByRole("alert")).toBeNull();
  }, 15_000);

  it("🔴 coupure de deux secondes : l'envoi attend et aboutit", async () => {
    let debut = 0;
    reseau = (m, _u, suite) => {
      if (m !== "PUT") return suite();
      debut ||= Date.now();
      return Date.now() - debut < 2000 ? coupure() : suite();
    };
    choisir(montage("a.mov", 1000));
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
  }, 15_000);

  it("🔴 un refus du serveur est dit tel quel, et n'est pas relancé", async () => {
    reseau = async (m, _u, suite) =>
      m === "PUT"
        ? new Response(
            JSON.stringify({ ok: false, error: "Trop d'essais, réessayez plus tard." }),
            {
              status: 429,
            },
          )
        : suite();
    choisir(montage("a.mov", 1000));
    expect((await screen.findByRole("alert", {}, ATTENTE)).textContent).toContain("Trop d'essais");
    expect(appels.filter((x) => x.methode === "PUT")).toHaveLength(1);
  }, 15_000);

  it("🔴 un refus sans message (pare-feu, page HTML) dit son code, pas « connexion »", async () => {
    reseau = async (m, _u, suite) =>
      m === "PUT" ? new Response("<html>Blocked</html>", { status: 403 }) : suite();
    choisir(montage("a.mov", 1000));
    const texte = (await screen.findByRole("alert", {}, ATTENTE)).textContent!;
    expect(texte).toContain("403");
    expect(texte).not.toMatch(/connexion a coupé/i);
  }, 15_000);

  it("🔴 un envoi interrompu se voit et se retire : trois échecs ne ferment pas le dépôt", async () => {
    reseau = async (m, _u, suite) => (m === "PUT" ? new Response("", { status: 403 }) : suite());
    for (let i = 1; i <= 3; i++) {
      choisir(montage(`essai-${i}.mov`, 1000));
      await waitFor(() => expect(lignes.size).toBe(i), ATTENTE);
      await waitFor(() => expect(document.getElementById("deposer-video")).not.toBeNull(), ATTENTE);
      await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy(), ATTENTE);
    }
    // La place est prise : le candidat doit savoir par quoi, et pouvoir la libérer.
    choisir(montage("essai-4.mov", 1000));
    await waitFor(
      () => expect(screen.getByRole("alert").textContent).toMatch(/interrompu/),
      ATTENTE,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Retirer essai-1.mov" }));
    await waitFor(() => expect(lignes.size).toBe(2), ATTENTE);
    reseau = (_m, _u, suite) => suite();
    choisir(montage("essai-4.mov", 1000));
    await waitFor(
      () => expect([...lignes.values()].some((l) => l.statut === "disponible")).toBe(true),
      ATTENTE,
    );
  }, 30_000);

  it("🔴 après une longue coupure, « Reprendre » repart du morceau manquant, sur le même envoi", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let coupe = true;
      reseau = (m, u, suite) => (m === "PUT" && u.includes("i=1") && coupe ? coupure() : suite());
      const f = montage("a.mov", VIDEO_MORCEAU_OCTETS + 1000);
      choisir(f);
      await waitFor(
        () => expect(appels.some((x) => x.methode === "PUT" && x.url.endsWith("i=1"))).toBe(true),
        ATTENTE,
      );
      // Toutes les attentes entre les essais, sans les vivre.
      for (let s = 0; s < 25; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
      const reprendre = await screen.findByRole("button", { name: /Reprendre/ }, ATTENTE);
      expect(screen.getByRole("alert").textContent).toMatch(/connexion a coupé/);
      coupe = false;
      appels = [];
      act(() => void fireEvent.click(reprendre));
      await waitFor(() => expect(seule().statut).toBe("disponible"), ATTENTE);
      expect(lignes.size).toBe(1);
      expect(appels.filter((x) => x.methode === "PUT").every((x) => x.url.endsWith("i=1"))).toBe(
        true,
      );
    } finally {
      vi.useRealTimers();
    }
  }, 20_000);

  it("🔴 choisir ensuite un mauvais fichier n'efface pas la reprise", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let coupe = true;
      reseau = (m, u, suite) => (m === "PUT" && u.includes("i=1") && coupe ? coupure() : suite());
      choisir(montage("a.mov", VIDEO_MORCEAU_OCTETS + 1000));
      await waitFor(
        () => expect(appels.some((x) => x.methode === "PUT" && x.url.endsWith("i=1"))).toBe(true),
        ATTENTE,
      );
      for (let s = 0; s < 25; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
      await screen.findByRole("button", { name: /Reprendre/ }, ATTENTE);
      choisir(new File(["x"], "notes.txt"));
      expect(screen.getByRole("alert").textContent).toMatch(/Formats acceptés/);
      coupe = false;
      const reprendre = await screen.findByRole("button", { name: /Reprendre/ }, ATTENTE);
      act(() => void fireEvent.click(reprendre));
      await waitFor(() => expect(seule().statut).toBe("disponible"), ATTENTE);
      expect(lignes.size).toBe(1);
      expect(screen.queryByRole("button", { name: /Reprendre/ })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  }, 20_000);

  it("🔴 un fichier vide (raccourci du nuage) n'est pas annoncé « trop gros »", async () => {
    choisir(new File([], "nuage.mp4"));
    const texte = (await screen.findByRole("alert", {}, ATTENTE)).textContent!;
    expect(texte).toMatch(/vide/);
    expect(texte).not.toMatch(/200 Mo/);
  });

  it("🔴 un fichier que l'appareil ne laisse pas lire n'est pas une coupure", async () => {
    const f = montage("a.mov", 1000);
    f.slice = () =>
      ({ arrayBuffer: () => Promise.reject(new DOMException("x", "NotReadableError")) }) as Blob;
    choisir(f);
    expect((await screen.findByRole("alert", {}, ATTENTE)).textContent).toMatch(/lire ce fichier/);
  }, 15_000);

  it("🔴 un vrai MOV sans en-tête « ftyp » (ancien QuickTime) est accepté", async () => {
    choisir(montage("ancien.mov", 1000, "moov"));
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
  });

  it("un faux fichier reste refusé, et effacé", async () => {
    choisir(new File([Buffer.from("MZ ceci n'est pas une vidéo du tout")], "faux.mp4"));
    expect((await screen.findByRole("alert", {}, ATTENTE)).textContent).toMatch(
      /n'est pas une vidéo/,
    );
    expect(existsSync(join(racine, "videos", APP, seule().id))).toBe(false);
  });
});

const HEURE = 3_600_000;
const entete = async () => ({ "x-jeton": await signerJetonComplement(APP, "offre") });
const chemin = (id: string) => join(racine, "videos", APP, id);
const annoncer = async (nom = "a.mov", taille = 1000) =>
  serveur("/api/candidature/video", {
    method: "POST",
    headers: await entete(),
    body: JSON.stringify({ nom, taille }),
  });
/** Un envoi commencé ailleurs : la ligne, son premier morceau, et l'âge de chacun. */
async function envoiAilleurs(ageLigne: number, ageMorceau: number, taille?: number) {
  const total = taille ?? VIDEO_MORCEAU_OCTETS + 1000;
  const { id } = (await (await annoncer("ailleurs.mov", total)).json()) as { id: string };
  const r = await serveur(`/api/candidature/video/${id}?i=0`, {
    method: "PUT",
    headers: await entete(),
    body: Buffer.alloc(Math.min(total, VIDEO_MORCEAU_OCTETS), 7) as never,
  });
  expect(r.status).toBe(200);
  lignes.get(id)!.createdAt = new Date(Date.now() - ageLigne);
  const quand = new Date(Date.now() - ageMorceau);
  utimesSync(`${chemin(id)}.part`, quand, quand);
  return id;
}
const remonter = async () => {
  cleanup();
  render(<DeposerVideos jeton={await signerJetonComplement(APP, "offre")} />);
};

describe("un seul envoi à la fois", () => {
  it("🔴 un second choix pendant l'annonce ne crée pas de second envoi", async () => {
    let repondre = () => {};
    const attente = new Promise<void>((r) => (repondre = r));
    reseau = async (m, u, suite) => {
      if (m === "POST" && !u.endsWith("/fin")) await attente;
      return suite();
    };
    const champ = document.getElementById("deposer-video")!;
    fireEvent.change(champ, { target: { files: [montage("un.mov", 1000)] } });
    fireEvent.change(champ, { target: { files: [montage("deux.mov", 1000)] } });
    expect(document.getElementById("deposer-video")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/un\.mov/);
    repondre();
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
    expect(lignes.size).toBe(1);
    expect(seule().nomOriginal).toBe("un.mov");
  });

  it("🔴 une annonce refusée rend le bouton d'ajout", async () => {
    reseau = async (m, _u, suite) => (m === "POST" ? new Response("", { status: 503 }) : suite());
    choisir(montage("un.mov", 1000));
    expect(document.getElementById("deposer-video")).toBeNull();
    await screen.findByRole("alert", {}, ATTENTE);
    await waitFor(() => expect(document.getElementById("deposer-video")).not.toBeNull(), ATTENTE);
  });
});

describe("annonce d'un envoi", () => {
  it("🔴 des annonces simultanées respectent le maximum", async () => {
    const statuts = (await Promise.all([1, 2, 3, 4, 5].map(() => annoncer()))).map((r) => r.status);
    expect(statuts.filter((s) => s === 200)).toHaveLength(3);
    expect(lignes.size).toBe(3);
  });

  it("🔴 un envoi inachevé et périmé part avec ses morceaux", async () => {
    const id = await envoiAilleurs(2 * HEURE, 2 * HEURE);
    expect((await annoncer()).status).toBe(200);
    expect(lignes.has(id)).toBe(false);
    expect(existsSync(`${chemin(id)}.part`)).toBe(false);
  });

  it("🔴 un envoi long mais encore vivant est gardé : « Reprendre l'envoi » reste possible", async () => {
    const id = await envoiAilleurs(2 * HEURE, HEURE / 2);
    expect((await annoncer()).status).toBe(200);
    expect(existsSync(`${chemin(id)}.part`)).toBe(true);
    const suite = await serveur(`/api/candidature/video/${id}?i=1`, {
      method: "PUT",
      headers: await entete(),
      body: Buffer.alloc(1000, 7) as never,
    });
    expect(suite.status).toBe(200);
  });

  it("🔴 une vidéo arrivée en entier n'est jamais retirée, même ancienne", async () => {
    const complete = await envoiAilleurs(2 * HEURE, 2 * HEURE, 1000);
    const recue = await envoiAilleurs(2 * HEURE, 2 * HEURE, 1000);
    Object.assign(lignes.get(recue)!, { statut: "disponible" });
    expect((await annoncer()).status).toBe(200);
    expect(existsSync(`${chemin(complete)}.part`)).toBe(true);
    expect(existsSync(`${chemin(recue)}.part`)).toBe(true);
    expect(lignes.has(complete) && lignes.has(recue)).toBe(true);
  });
});

describe("un envoi vu depuis un autre onglet", () => {
  it("🔴 actif : dit en cours ailleurs, sans bouton « Retirer »", async () => {
    await envoiAilleurs(10 * 60_000, 30_000);
    await remonter();
    expect(await screen.findByText(/en cours sur un autre appareil ou onglet/)).toBeTruthy();
    expect(screen.queryByText("Envoi interrompu")).toBeNull();
    expect(screen.queryByRole("button", { name: /Retirer/ })).toBeNull();
  });

  it("sans nouveau morceau depuis le délai : dit interrompu, et se retire", async () => {
    await envoiAilleurs(10 * 60_000, 5 * 60_000);
    await remonter();
    expect(await screen.findByText("Envoi interrompu")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Retirer/ })).toBeTruthy();
  });
});

describe("mesure d'un dépôt arrêté", () => {
  const evenements: { nom: string; props: Record<string, unknown>; adresse: string }[] = [];
  beforeEach(() => {
    evenements.length = 0;
    window.history.replaceState(null, "", "/fr/completer-ma-candidature?jeton=secret");
    (window as unknown as { plausible: unknown }).plausible = (
      nom: string,
      o: { props: Record<string, unknown> },
    ) => evenements.push({ nom, props: o.props, adresse: window.location.href });
  });
  const lourd = () => {
    const f = montage("mon-nom-prive.mov", 10);
    Object.defineProperty(f, "size", { value: 700 * 1024 * 1024 });
    return f;
  };

  it("🔴 fichier trop lourd : la tranche de taille, un conseil, et rien qui identifie", async () => {
    choisir(lourd());
    expect((await screen.findByRole("alert")).textContent).toMatch(/700 Mo.*200 Mo.*1080p/);
    expect(evenements).toHaveLength(1);
    expect(evenements[0]).toMatchObject({
      nom: "Depot Video Arrete",
      props: { etape: "choix", raison: "trop-lourd", taille: "500 Mo à 1 Go" },
    });
    // Ni nom de fichier, ni jeton : l'adresse est rendue telle quelle ensuite.
    expect(JSON.stringify(evenements)).not.toMatch(/prive|secret/);
    expect(window.location.search).toBe("?jeton=secret");
  });

  it("🔴 mauvaise extension, puis refus du serveur avec son code", async () => {
    choisir(new File(["x"], "a.avi"));
    await screen.findByRole("alert");
    reseau = async (m, _u, suite) => (m === "PUT" ? new Response("", { status: 403 }) : suite());
    choisir(montage("a.mov", 1000));
    await waitFor(() => expect(evenements).toHaveLength(2), ATTENTE);
    expect(evenements.map((e) => e.props)).toEqual([
      { etape: "choix", raison: "extension", taille: "moins de 50 Mo" },
      { etape: "morceau", raison: "refus-403", taille: "moins de 50 Mo" },
    ]);
  });

  it("🔴 coupure pendant l'annonce ; et un dépôt réussi ne mesure rien", async () => {
    reseau = (m, _u, suite) => (m === "POST" ? coupure() : suite());
    choisir(montage("a.mov", 1000));
    await waitFor(() => expect(evenements).toHaveLength(1), ATTENTE);
    expect(evenements[0]!.props).toMatchObject({ etape: "annonce", raison: "coupure" });
    reseau = (_m, _u, suite) => suite();
    await waitFor(() => expect(document.getElementById("deposer-video")).not.toBeNull(), ATTENTE);
    choisir(montage("a.mov", 1000));
    await waitFor(() => expect(seule()?.statut).toBe("disponible"), ATTENTE);
    expect(evenements).toHaveLength(1);
  });

  it("🔴 la taille maximale et le conseil se lisent AVANT le choix du fichier", () => {
    const aide = document.getElementById(
      document.getElementById("deposer-video")!.getAttribute("aria-describedby") ?? "absent",
    );
    expect(aide?.textContent).toMatch(/200 Mo.*1080p/);
  });
});
