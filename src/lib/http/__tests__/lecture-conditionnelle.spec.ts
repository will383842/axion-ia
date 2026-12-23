import { describe, expect, it } from "vitest";

import {
  correspondEtag,
  etagFaible,
  modifieeDepuis,
  reponseConditionnelle,
} from "../lecture-conditionnelle";

const base = {
  headers: {
    "Content-Type": "text/markdown; charset=utf-8",
    "Cache-Control": "public, max-age=3600",
  },
};
const req = (methode: string, entetes: Record<string, string> = {}) => ({
  method: methode,
  headers: new Headers(entetes),
});

describe("etagFaible", () => {
  it("est stable pour un même corps et change dès qu'un caractère change", () => {
    expect(etagFaible("abc")).toBe(etagFaible("abc"));
    expect(etagFaible("abc")).not.toBe(etagFaible("abd"));
    expect(etagFaible("abc")).toMatch(/^W\/"[0-9a-f]{16}"$/);
  });
});

describe("correspondEtag", () => {
  const e = etagFaible("x");
  it("accepte l'étiquette exacte, forte ou faible, et la liste", () => {
    expect(correspondEtag(e, e)).toBe(true);
    expect(correspondEtag(e.slice(2), e)).toBe(true);
    expect(correspondEtag(`"autre", ${e}`, e)).toBe(true);
    expect(correspondEtag("*", e)).toBe(true);
  });
  it("refuse l'absence, une autre étiquette, une valeur vide", () => {
    expect(correspondEtag(null, e)).toBe(false);
    expect(correspondEtag('W/"autre"', e)).toBe(false);
    expect(correspondEtag("", e)).toBe(false);
  });
});

describe("modifieeDepuis", () => {
  const d = new Date("2026-12-01T10:00:00.500Z");
  it("compare à la seconde et traite une date illisible comme « modifiée »", () => {
    expect(modifieeDepuis(d.toUTCString(), d)).toBe(false);
    expect(modifieeDepuis("Mon, 30 Nov 2026 10:00:00 GMT", d)).toBe(true);
    expect(modifieeDepuis("n'importe quoi", d)).toBe(true);
    expect(modifieeDepuis(null, d)).toBe(true);
  });
});

describe("reponseConditionnelle", () => {
  const corps = "# Titre\n\ntexte";
  const date = new Date("2026-12-01T10:00:00Z");

  it("200 avec ETag et Last-Modified sans requête conditionnelle", async () => {
    const r = reponseConditionnelle(req("GET"), corps, { ...base, modifieeLe: date });
    expect(r.status).toBe(200);
    expect(r.headers.get("etag")).toBe(etagFaible(corps));
    expect(r.headers.get("last-modified")).toBe(date.toUTCString());
    expect(r.headers.get("content-type")).toContain("text/markdown");
    expect(await r.text()).toBe(corps);
  });

  it("304 sans corps quand If-None-Match correspond, et garde ETag et Cache-Control", async () => {
    const r = reponseConditionnelle(
      req("GET", { "If-None-Match": etagFaible(corps) }),
      corps,
      base,
    );
    expect(r.status).toBe(304);
    expect(await r.text()).toBe("");
    expect(r.headers.get("etag")).toBe(etagFaible(corps));
    expect(r.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("200 complet quand le corps a changé (étiquette périmée)", async () => {
    const r = reponseConditionnelle(
      req("GET", { "If-None-Match": etagFaible("ancien corps") }),
      corps,
      base,
    );
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(corps);
  });

  it("If-None-Match prime sur If-Modified-Since", () => {
    const r = reponseConditionnelle(
      req("GET", {
        "If-None-Match": etagFaible("ancien"),
        "If-Modified-Since": date.toUTCString(),
      }),
      corps,
      { ...base, modifieeLe: date, dateFiable: true },
    );
    expect(r.status).toBe(200);
  });

  it("If-Modified-Since est IGNORÉ tant que la date n'est pas déclarée fiable", () => {
    const entetes = { "If-Modified-Since": date.toUTCString() };
    expect(
      reponseConditionnelle(req("GET", entetes), corps, { ...base, modifieeLe: date }).status,
    ).toBe(200);
    expect(
      reponseConditionnelle(req("GET", entetes), corps, {
        ...base,
        modifieeLe: date,
        dateFiable: true,
      }).status,
    ).toBe(304);
  });

  it("HEAD est conditionnel, POST jamais", () => {
    const inm = { "If-None-Match": etagFaible(corps) };
    expect(reponseConditionnelle(req("HEAD", inm), corps, base).status).toBe(304);
    expect(reponseConditionnelle(req("POST", inm), corps, base).status).toBe(200);
  });
});
