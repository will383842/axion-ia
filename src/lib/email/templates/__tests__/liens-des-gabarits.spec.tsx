/**
 * @vitest-environment node
 */
// Chaque lien interne d'un e-mail mène à une route qui existe, et aucun lien de
// désabonnement ne passe par une page qui ignore le jeton de l'adresse.
//
// Portée : les adresses fabriquées par les GABARITS (rendus avec les charges d'exemple).
// Celles que l'émetteur pose dans la charge se prouvent dans les essais de l'émetteur.

import { existsSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

import { routing } from "@/i18n/routing";
import { NewsletterConfirmOptinEmail } from "@/lib/email/templates/newsletter-confirm-optin";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "@/lib/email/templates";
import { segmentConsole } from "@/lib/prefixe-admin";
import { reglesDeRedirection } from "@/lib/redirections/regles-next";
import { PAYLOAD_EXEMPLE, VARIANTES_EXEMPLE } from "@/server/email/apercu/payloads-exemple";

const APP = join(process.cwd(), "src/app");
const PUBLIC = join(process.cwd(), "public");
const HOTE = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com").host;
const HOTES = new Set([HOTE, "axion-ia.com"]);

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? fichiers(join(dossier, e.name)) : [join(dossier, e.name)],
  );
}

/** Les routes de l'application, en expressions régulières. Le fourre-tout 404 ne compte pas. */
const ROUTES: RegExp[] = fichiers(APP)
  .filter((f) => /[\\/](page|route)\.tsx?$/.test(f))
  .map((f) => relative(APP, f).split(sep).slice(0, -1))
  .filter((s) => !s.some((x) => x.startsWith("_")) && !s.some((x) => x.includes("[...catchall]")))
  .map((s) => {
    const motif = s
      .filter((x) => !/^\(.*\)$/.test(x))
      .map((x) => {
        if (x === "[locale]") return "/(?:fr|en)";
        // La console a UN préfixe : sans cela, elle accepterait n'importe quelle adresse.
        if (x === "[adminPrefix]") return `/${segmentConsole()}`;
        if (x.startsWith("[[...")) return "(?:/.+)?";
        if (x.startsWith("[...")) return "/.+";
        if (x.startsWith("[")) return "/[^/]+";
        return `/${x.replace(/[.*+?^${}()|\\]/g, "\\$&")}`;
      })
      .join("");
    return new RegExp(`^${motif || "/"}$`);
  });

/** Adresses anciennes encore servies : une redirection permanente, sans condition. */
const REDIRIGEES = new Set(
  reglesDeRedirection([])
    .filter((r) => !("has" in r) && !r.source.includes(":"))
    .map((r) => r.source),
);

/** `/en/privacy-policy` → `/en/politique-confidentialite` (le dossier porte le nom français). */
function cheminInterne(chemin: string): string {
  const m = chemin.match(/^\/en(\/.*)$/);
  if (!m) return chemin;
  for (const [interne, v] of Object.entries(routing.pathnames ?? {})) {
    const en = typeof v === "string" ? v : v.en;
    if (en === m[1]) return `/en${interne}`;
  }
  return chemin;
}

function existe(chemin: string): boolean {
  const c = chemin.replace(/(?<=.)\/$/, "");
  // `/` et `/fr` : l'accueil.
  return (
    c === "/" ||
    existsSync(join(PUBLIC, decodeURIComponent(c))) ||
    REDIRIGEES.has(c) ||
    ROUTES.some((r) => r.test(cheminInterne(c)))
  );
}

function liensInternes(html: string): URL[] {
  return [...html.matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1]!.replace(/&amp;/g, "&"))
    .filter((h) => /^https?:\/\//.test(h))
    .map((h) => new URL(h))
    .filter((u) => HOTES.has(u.host) || u.hostname === "localhost");
}

async function tousLesLiens(): Promise<Array<{ gabarit: string; url: URL }>> {
  const vus: Array<{ gabarit: string; url: URL }> = [];
  for (const nom of EMAIL_TEMPLATE_NAMES) {
    const charges = [
      PAYLOAD_EXEMPLE,
      ...Object.values((VARIANTES_EXEMPLE as Record<string, unknown>)[nom] ?? {}),
    ];
    for (const charge of charges) {
      for (const langue of ["fr", "en"] as const) {
        const payload = {
          ...PAYLOAD_EXEMPLE,
          ...(charge as Record<string, unknown>),
          unsubscribeToken: "jeton-de-demonstration",
          bookingId: "reservation-de-demonstration",
        };
        const r = await renderEmailTemplate(nom, langue, payload, {
          destinataire: "personne@example.invalid",
        }).catch(() => null);
        if (r === null) continue;
        for (const url of liensInternes(r.html)) vus.push({ gabarit: nom, url });
      }
    }
  }
  return vus;
}

describe("liens des e-mails", () => {
  it("le contrôle sait refuser une adresse inconnue", () => {
    expect(existe("/fr/mes-donnees/booking/x")).toBe(false);
    expect(existe("/fr/mes-donnees")).toBe(true);
    expect(existe("/fr/n-existe-pas")).toBe(false);
  });

  it("tout lien interne d'un gabarit du registre mène à une route ; aucun désabonnement ne perd son jeton", async () => {
    const liens = await tousLesLiens();
    expect(new Set(liens.map((l) => l.gabarit)).size).toBeGreaterThan(50);

    const morts = liens
      .filter((l) => !existe(l.url.pathname))
      .map((l) => `${l.gabarit} → ${l.url.pathname}`);
    expect([...new Set(morts)]).toEqual([]);

    const jetonPerdu = liens
      .filter((l) => /\/(desabonnement|unsubscribe)$/.test(l.url.pathname))
      .filter((l) => l.url.pathname !== "/api/unsubscribe" && l.url.searchParams.has("token"))
      .map((l) => `${l.gabarit} → ${l.url.pathname}`);
    expect([...new Set(jetonPerdu)]).toEqual([]);
    // Et l'e-mail du guide ouvre bien la porte qui lit le jeton.
    expect(
      liens.some((l) => l.gabarit === "guide-ia-envoi" && l.url.pathname === "/api/unsubscribe"),
    ).toBe(true);
  }, 120_000);

  // Famille A : le châssis n'affiche pas ce lien, mais le gabarit le passe.
  it("la confirmation de la lettre passe l'adresse de la route, pas celle de la page", () => {
    const el = NewsletterConfirmOptinEmail({
      locale: "fr",
      payload: { confirmToken: "c", unsubscribeToken: "u" },
    }) as { props: { unsubscribeHref: string } };
    expect(el.props.unsubscribeHref).toMatch(/\/api\/unsubscribe\?token=u$/);
  });
});
