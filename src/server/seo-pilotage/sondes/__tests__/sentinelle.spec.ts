import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { alertesSentinelle, constatsSentinelleFrais } from "../../alertes/detecteurs";
import {
  HOTES_SCRIPTS_AUTORISES,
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

  it("lien hors liste dans le pied de page", () => {
    expect(
      codes(
        PROPRE.replace("</body>", '<footer><a href="https://pirate.example">x</a></footer></body>'),
      ),
    ).toEqual(["lien_hors_liste"]);
  });
  it("lien hors liste masqué par un style", () => {
    expect(
      codes(
        PROPRE.replace(
          "</body>",
          '<a style="position:absolute;left:-9999px" href="https://pirate.example">x</a></body>',
        ),
      ),
    ).toEqual(["lien_hors_liste"]);
  });
  it("lien vers un hôte à motif de spam", () => {
    expect(
      codes(PROPRE.replace("</body>", '<p><a href="https://best-casino-1.xyz">x</a></p></body>')),
    ).toEqual(["lien_hors_liste"]);
  });
  it("source inconnue citée dans un article : pas d'alerte (faux positif évité)", () => {
    expect(
      codes(
        PROPRE.replace("</body>", '<p><a href="https://etude-rare.example/a">src</a></p></body>'),
      ),
    ).toEqual([]);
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
  it("se tait sur un relevé figé, non daté ou futur (pas d'alerte GRAVE rejouée chaque jour)", () => {
    const maintenant = new Date("2026-03-10T08:00:00Z");
    const constats = [{ chemin: "/fr", code: "spam", detail: "poker" }];
    const releve = (releveLe: unknown) => ({ releveLe, sentinelle: { constats } });
    expect(constatsSentinelleFrais(releve("2026-03-09T06:00:00Z"), maintenant)).toEqual(constats);
    expect(constatsSentinelleFrais(releve("2026-03-01T06:00:00Z"), maintenant)).toBeNull();
    expect(constatsSentinelleFrais(releve("2026-03-11T06:00:00Z"), maintenant)).toBeNull();
    expect(constatsSentinelleFrais(releve(undefined), maintenant)).toBeNull();
    expect(constatsSentinelleFrais(releve("pas une date"), maintenant)).toBeNull();
    expect(constatsSentinelleFrais(null, maintenant)).toBeNull();
    expect(
      constatsSentinelleFrais(
        {
          releveLe: "2026-03-10T06:00:00Z",
          sentinelle: { constats: [{ chemin: 1 }, ...constats] },
        },
        maintenant,
      ),
    ).toEqual(constats);
  });
});

describe("sentinelle : pied de page réel", () => {
  const src = readFileSync(join(process.cwd(), "src/components/nav/Footer.tsx"), "utf8");
  const externes = [...src.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1] ?? "");
  const page = `<html><head><title>Accueil</title></head><body><main><a href="https://eur-lex.europa.eu/x">UE</a>
<a href="https://unsplash.com/photos/a">photo</a><a href="https://calendly.com/axion">rdv</a></main>
<footer><a href="/fr/contact">Contact</a>${externes.map((u) => `<a href="${u}">r</a>`).join("")}</footer></body></html>`;

  it("le pied de page contient bien des liens externes (linkedin, facebook)", () => {
    expect(externes.length).toBeGreaterThanOrEqual(2);
  });
  it("ne déclenche aucun faux positif sur le pied de page et les sources habituelles", () => {
    expect(analyserPage({ chemin: "/fr", site: SITE, htmlNavigateur: page })).toEqual([]);
  });
  it("signale un hôte inconnu ajouté au pied de page réel", () => {
    const piratee = page.replace("</footer>", '<a href="https://pirate.example">x</a></footer>');
    expect(
      analyserPage({ chemin: "/fr", site: SITE, htmlNavigateur: piratee }).map((c) => c.detail),
    ).toEqual(["pirate.example"]);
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

  it("réutilise les corps de l'exploration et ne relit en Googlebot que les pages stratégiques", async () => {
    const vus: string[] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      vus.push(`${String((init?.headers as Record<string, string>)["user-agent"])} ${url}`);
      return new Response(PROPRE, { status: 200 });
    }) as typeof fetch;
    const corps = new Map([
      ["/fr", PROPRE.replace("</body>", "<p>online casino</p></body>")],
      ["/fr/a", PROPRE],
    ]);
    const r = await sondeSentinelle({
      fetcher,
      hote: SITE,
      chemins: ["/fr", "/fr/a"],
      corps,
      strategiques: ["/fr"],
    });
    expect(vus).toHaveLength(1);
    expect(vus[0]).toContain("Googlebot");
    expect(r.statut).toBe("signale");
    expect(r.constats.map((c) => c.code)).toEqual(["spam"]);
    expect(r.googlebotLues).toBe(1);
  });

  it("Googlebot illisible partout : état « indisponible », pas « ok »", async () => {
    const fetcher = (async (_u: string, init?: RequestInit) =>
      String((init?.headers as Record<string, string>)["user-agent"]).includes("Googlebot")
        ? new Response("", { status: 403 })
        : new Response(PROPRE, { status: 200 })) as typeof fetch;
    const r = await sondeSentinelle({
      fetcher,
      hote: SITE,
      chemins: ["/fr"],
      corps: new Map([["/fr", PROPRE]]),
      strategiques: ["/fr"],
    });
    expect(r.statut).toBe("indisponible");
    expect(r.googlebotTentees).toBe(1);
    expect(r.googlebotLues).toBe(0);
  });

  it("sans pages lues : « indisponible »", async () => {
    const fetcher = (async () => new Response("", { status: 500 })) as typeof fetch;
    const r = await sondeSentinelle({ fetcher, hote: SITE, chemins: ["/fr"] });
    expect(r.statut).toBe("indisponible");
  });
});
