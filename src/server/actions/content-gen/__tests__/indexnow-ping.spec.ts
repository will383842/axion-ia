import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => vi.fn());
const signalerMock = vi.hoisted(() => vi.fn());
const envMock = vi.hoisted(() => ({ INDEXNOW_KEY: "cle-factice-indexnow" as string | undefined }));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/lib/indexnow", () => ({ signalerAuxMoteurs: signalerMock }));

import { CHEMINS_NOTIFIES } from "@/lib/indexnow-chemins";
import { SITE_URL } from "@/lib/seo";
import { pingIndexNowAction } from "../indexnow-ping";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  envMock.INDEXNOW_KEY = "cle-factice-indexnow";
  authMock.mockResolvedValue({ user: { role: "admin" } });
  signalerMock.mockResolvedValue({
    indexnow: { accepted: "https://api.indexnow.org/indexnow", attempts: [], echecs: [] },
    bing: null,
  });
  vi.stubGlobal("fetch", fetchMock);
});

describe("pingIndexNowAction", () => {
  it("appelle signalerAuxMoteurs avec CHEMINS_NOTIFIES, sans appel HTTP vers /api/indexnow", async () => {
    const r = await pingIndexNowAction();
    const urls = CHEMINS_NOTIFIES.map((p) => `${SITE_URL}${p}`);
    expect(signalerMock).toHaveBeenCalledTimes(1);
    const [host, key, urlList] = signalerMock.mock.calls[0] as [string, string, string[]];
    expect(host).toBe(new URL(SITE_URL).host);
    expect(key).toBe("cle-factice-indexnow");
    expect(urlList).toEqual(urls);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, status: 200, urlsPinged: urls.length });
  });

  it("rôle lecteur : refusé, rien n'est envoyé", async () => {
    authMock.mockResolvedValue({ user: { role: "viewer" } });
    const r = await pingIndexNowAction();
    expect(r).toMatchObject({ ok: false, status: 403, urlsPinged: 0 });
    expect(signalerMock).not.toHaveBeenCalled();
  });

  it("sans session : 401", async () => {
    authMock.mockResolvedValue(null);
    const r = await pingIndexNowAction();
    expect(r).toMatchObject({ ok: false, status: 401 });
    expect(signalerMock).not.toHaveBeenCalled();
  });

  it("INDEXNOW_KEY absente : erreur 400 propre", async () => {
    envMock.INDEXNOW_KEY = undefined;
    const r = await pingIndexNowAction();
    expect(r).toMatchObject({ ok: false, status: 400, urlsPinged: 0 });
    expect(r.message).toContain("INDEXNOW_KEY");
    expect(signalerMock).not.toHaveBeenCalled();
  });

  it("aucune porte n'accepte : échec, 0 URL notifiée", async () => {
    signalerMock.mockResolvedValue({
      indexnow: { accepted: null, attempts: ["403"], echecs: [] },
      bing: null,
    });
    const r = await pingIndexNowAction();
    expect(r).toMatchObject({ ok: false, urlsPinged: 0 });
  });

  it("signalerAuxMoteurs qui lève : message métier fixe, pas de fuite", async () => {
    signalerMock.mockRejectedValue(new Error("secret interne"));
    const r = await pingIndexNowAction();
    expect(r).toMatchObject({ ok: false, status: 0, urlsPinged: 0 });
    expect(r.message).not.toContain("secret interne");
  });
});
