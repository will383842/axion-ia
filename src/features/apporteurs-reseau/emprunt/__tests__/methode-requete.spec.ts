// @vitest-environment node
/**
 * « VOIR EN TANT QUE » — B1 de l'audit de sécurité du 2026-12-11 : la méthode HTTP attestée par le
 * proxy. On exécute le VRAI `proxy` (Auth.js et next-intl doublés, comme les autres specs du proxy) :
 *
 *   · sur l'espace emprunté, il ÉCRASE l'en-tête interne (une valeur forgée par le client est perdue)
 *     avec une attestation signée de `req.method`, puis rend la main (aucune redirection) ;
 *   · une attestation se vérifie (méthode, signature, âge) ; forgée, maquillée ou expirée : `null` ;
 *   · le `matcher` voit l'espace emprunté, et toujours PAS le lien personnel d'un apporteur.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));

import proxy, { config } from "@/proxy";

import {
  attesterMethode,
  ENTETE_METHODE_EMPRUNT,
  estCheminEmprunt,
  methodeAttestee,
  VALIDITE_ATTESTATION_S,
} from "../methode-requete";

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ESPACE = `/apporteur/dossier/${A}/voir-en-tant-que`;
const ev = { waitUntil: () => undefined } as never;

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
});

/** L'en-tête de requête que le proxy transmet au rendu (`NextResponse.next({ request })`). */
function transmis(res: Response): string | null {
  return res.headers.get(`x-middleware-request-${ENTETE_METHODE_EMPRUNT}`);
}

async function passer(chemin: string, init: ConstructorParameters<typeof NextRequest>[1] = {}) {
  return (await proxy(new NextRequest(`https://axion-ia.com${chemin}`, init), ev)) as Response;
}

describe("le proxy atteste la méthode sur l'espace emprunté", () => {
  it("POST multipart avec `rsc: 1` et une attestation « GET » forgée : le serveur lit POST", async () => {
    const res = await passer(`${ESPACE}/ma-page`, {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=----x",
        rsc: "1",
        [ENTETE_METHODE_EMPRUNT]: `GET.${Math.floor(Date.now() / 1000)}.${"A".repeat(43)}`,
      },
      body: "------x--",
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("x-middleware-override-headers")).toContain(ENTETE_METHODE_EMPRUNT);
    expect(await methodeAttestee(transmis(res))).toBe("POST");
  });

  it("GET (page, PDF, et le GET interne qui suit une action redirigée) : attesté GET", async () => {
    for (const chemin of [ESPACE, `${ESPACE}/supports`, `${ESPACE}/contrat`]) {
      const res = await passer(chemin, { headers: { rsc: "1" } });
      expect(await methodeAttestee(transmis(res))).toBe("GET");
    }
  });

  it("sans secret en production : l'en-tête est RETIRÉ (le serveur classe alors en écriture)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "");
    try {
      const res = await passer(ESPACE, { headers: { [ENTETE_METHODE_EMPRUNT]: "GET.1.x" } });
      expect(res.headers.get("x-middleware-override-headers")).not.toContain(
        ENTETE_METHODE_EMPRUNT,
      );
      expect(transmis(res)).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("attestation", () => {
  const T = 1_800_000_000;
  it("rend la méthode, dans sa fenêtre de validité", async () => {
    const v = (await attesterMethode("get", T))!;
    expect(v.startsWith("GET.")).toBe(true);
    expect(await methodeAttestee(v, T)).toBe("GET");
    expect(await methodeAttestee(v, T + VALIDITE_ATTESTATION_S)).toBe("GET");
  });
  it("expirée, datée du futur, maquillée, tronquée ou absente : null", async () => {
    const v = (await attesterMethode("POST", T))!;
    expect(await methodeAttestee(v, T + VALIDITE_ATTESTATION_S + 1)).toBeNull();
    expect(await methodeAttestee(v, T - 60)).toBeNull();
    expect(await methodeAttestee(v.replace(/^POST/, "GET"), T)).toBeNull();
    expect(await methodeAttestee(v.slice(0, -1), T)).toBeNull();
    expect(await methodeAttestee(null, T)).toBeNull();
    expect(await methodeAttestee("GET", T)).toBeNull();
  });
  it("signée avec un autre secret : null", async () => {
    const v = (await attesterMethode("GET", T))!;
    process.env["AUTH_SECRET"] = "un-autre-secret-de-plus-de-trente-deux-caracteres";
    expect(await methodeAttestee(v, T)).toBeNull();
  });
});

describe("le matcher et le chemin de l'emprunt", () => {
  it("le matcher porte les deux motifs de l'espace emprunté", () => {
    expect(config.matcher).toContain("/apporteur/dossier/:id/voir-en-tant-que");
    expect(config.matcher).toContain("/apporteur/dossier/:id/voir-en-tant-que/:path*");
  });
  it("le motif principal exclut toujours le lien personnel d'un apporteur", () => {
    const motif = new RegExp(`^${config.matcher[0]}$`);
    expect(motif.test(`/apporteur/dossier/${A}/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd`)).toBe(
      false,
    );
  });
  it("estCheminEmprunt : l'espace emprunté seulement", () => {
    expect(estCheminEmprunt(ESPACE)).toBe(true);
    expect(estCheminEmprunt(`${ESPACE}/supports/fiche/x/pdf`)).toBe(true);
    expect(estCheminEmprunt(`/apporteur/dossier/${A}/voir-en-tant-que-bis`)).toBe(false);
    expect(estCheminEmprunt(`/apporteur/dossier/${A}/AbCdEf`)).toBe(false);
    expect(estCheminEmprunt("/fr/apporteurs")).toBe(false);
  });
});
