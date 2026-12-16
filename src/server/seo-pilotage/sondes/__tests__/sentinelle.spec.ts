import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { alertesSentinelle } from "../../alertes/detecteurs";
import {
  HOTES_SCRIPTS_AUTORISES,
  UA_GOOGLEBOT,
  analyserPage,
  detourneRetour,
  sondeSentinelle,
} from "../sentinelle";

const SITE = "axion-ia.com";
const PROPRE = `<html><head><title>Accueil</title><script src="/_next/static/a.js"></script>
<script src="https://plausible.axion-ia.com/js/p.js"></script></head>
<body><a href="/fr/contact">Contact</a><a href="https://www.axion-ia.com/fr">Site</a></body></html>`;

describe("sentinelle : page saine", () => {
  it("ne signale rien", () => {
    expect(
      analyserPage({ chemin: "/fr", site: SITE, htmlNavigateur: PROPRE, htmlGooglebot: PROPRE }),
    ).toEqual([]);
  });
});

describe("sentinelle : fixtures injectées", () => {
  const codes = (html: string, bot: string | null = null) =>
    analyserPage({ chemin: "/fr", site: SITE, htmlNavigateur: html, htmlGooglebot: bot }).map(
      (c) => c.code,
    );

  it("lien sortant hors liste", () => {
    expect(
      codes(PROPRE.replace("</body>", '<a href="https://pirate.example">x</a></body>')),
    ).toEqual(["lien_hors_liste"]);
  });
  it("script hors liste", () => {
    expect(
      codes(PROPRE.replace("</head>", '<script src="https://evil.example/x.js"></script></head>')),
    ).toContain("script_hors_liste");
  });
  it("mot de spam", () => {
    expect(codes(PROPRE.replace("</body>", "<p>Buy cheap viagra</p></body>"))).toContain("spam");
  });
  it("cloaking : empreinte différente selon l'user-agent", () => {
    const bot = PROPRE.replace("Accueil", "Casino");
    expect(codes(PROPRE, bot)).toEqual(["cloaking"]);
  });
  it("retour détourné sans action de l'utilisateur", () => {
    const html = PROPRE.replace(
      "</body>",
      '<script>history.pushState({}, "", location.href);window.addEventListener("popstate",()=>history.pushState({}, "", location.href));</script></body>',
    );
    expect(codes(html)).toEqual(["retour_detourne"]);
  });
  it("donne une alerte GRAVE, sans correction", () => {
    const a = alertesSentinelle([{ chemin: "/fr", code: "spam", detail: "poker" }]);
    expect(a).toHaveLength(1);
    expect(a[0]?.titre).toMatch(/^GRAVE/);
    expect(alertesSentinelle(null)).toEqual([]);
  });
});

describe("sentinelle : VslFormulaire est légitime", () => {
  it("n'est pas un détournement (pushState à l'action de l'utilisateur)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/recrutement/VslFormulaire.tsx"),
      "utf8",
    );
    expect(src).toContain("pushState");
    expect(src).toContain("popstate");
    expect(detourneRetour(src)).toBe(false);
  });
});

describe("sentinelle : liste blanche et sonde", () => {
  it("la liste blanche reprend tous les hôtes de script-src de la CSP", () => {
    const csp = readFileSync(join(process.cwd(), "src/lib/csp.ts"), "utf8");
    const bloc = csp.slice(csp.indexOf("const scriptSrc"), csp.indexOf("ORIGINES STRIPE"));
    const hotes = [...bloc.matchAll(/"https:\/\/([^"]+)"/g)].map((m) => m[1]);
    expect(hotes.length).toBeGreaterThan(3);
    for (const h of hotes) expect(HOTES_SCRIPTS_AUTORISES).toContain(h);
  });

  it("la sonde lit chaque page avec les deux user-agents et alerte sur une page piratée", async () => {
    const vus: string[] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      const ua = String((init?.headers as Record<string, string>)["user-agent"]);
      vus.push(ua);
      const html =
        ua === UA_GOOGLEBOT ? PROPRE : PROPRE.replace("</body>", "<p>online casino</p></body>");
      return new Response(html, { status: String(url).endsWith("/ok") ? 200 : 200 });
    }) as typeof fetch;
    const r = await sondeSentinelle({ fetcher, hote: SITE, chemins: ["/fr"] });
    expect(vus).toHaveLength(2);
    expect(r.statut).toBe("signale");
    expect(r.constats.map((c) => c.code)).toEqual(["spam"]);
  });
});
