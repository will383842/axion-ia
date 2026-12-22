// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { GET } from "@/app/api/og/route";
import { rendreImage } from "@/lib/images";

const PNG = [0x89, 0x50, 0x4e, 0x47];

const octetsDe = async (r: Response): Promise<Buffer> => Buffer.from(await r.arrayBuffer());

describe("ancienne route /api/og?title=… : liens déjà indexés, carte neutre uniquement", () => {
  it("rend la carte « marque » neutre (200, image bornée), avec un cache long", async () => {
    const r = await GET();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/^image\/(png|jpeg)$/);
    expect(r.headers.get("cache-control")).toMatch(/max-age=\d{6,}/);
    expect(r.headers.get("cache-control")).toMatch(/s-maxage=\d{6,}/);
    const octets = await octetsDe(r);
    if (r.headers.get("content-type") === "image/png") expect([...octets.slice(0, 4)]).toEqual(PNG);
    expect(octets.byteLength).toBeLessThanOrEqual(300 * 1024);
  }, 30_000);

  it("deux titres différents (ou aucun) rendent exactement les mêmes octets que la carte neutre", async () => {
    const neutre = await octetsDe(await rendreImage("marque", {}, "partage"));
    // La route ne lit pas la requête : on lui passe pourtant des URL qui portent un titre.
    const appelee = GET as unknown as (req: Request) => Promise<Response>;
    const a = await octetsDe(
      await appelee(new Request("https://x.test/api/og?title=Comprendre%20votre%20audit")),
    );
    const b = await octetsDe(
      await appelee(new Request("https://x.test/api/og?title=Un%20tout%20autre%20titre&eyebrow=X")),
    );
    const sans = await octetsDe(await appelee(new Request("https://x.test/api/og")));
    expect(a.equals(neutre)).toBe(true);
    expect(b.equals(neutre)).toBe(true);
    expect(sans.equals(neutre)).toBe(true);
    expect(a.equals(b)).toBe(true);
  }, 60_000);

  it("le code de la route ne lit aucun paramètre et n'écrit plus l'ancien pied", () => {
    const src = readFileSync("src/app/api/og/route.tsx", "utf8");
    expect(src).not.toMatch(/searchParams|new URL\(|titre-libre|titreLibre/);
    expect(src).not.toMatch(/partout en France/);
    expect(src).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
