/**
 * CHAÎNE E-MAILS — lien de réservation personnel d'une déclaration, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/chaine-emails-lien-reservation-postgres.spec.ts
 *
 * La chaîne entière : déclaration (vraie action), lien lu dans la VRAIE page de l'espace, vraie route `/rdv`, repère
 * reporté dans l'adresse Calendly, réception par la vraie route `client-event` puis enrichissement et rapprochement.
 * Simulés : BullMQ, SMTP, en-têtes de la requête, et l'API Calendly (réseau). Sans base jetable : SAUTÉ.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  baseJetable,
  couperLeReseau,
  demarrerWorker,
  faireLesDeparts,
  poserEnvironnement,
  viderLaFile,
} from "./outillage-chaine-emails";
import { creerSemence, type Semence } from "./semence-chaine-emails";

vi.mock("@/lib/redis", async (importOriginal) =>
  (await import("./outillage-chaine-emails")).redisSimule(
    await importOriginal<typeof import("@/lib/redis")>(),
  ),
);
vi.mock("bullmq", async () => (await import("./outillage-chaine-emails")).bullmqSimule());
vi.mock("@/server/queue/connection", async () =>
  (await import("./outillage-chaine-emails")).connexionSimulee(),
);
vi.mock("nodemailer", async () => (await import("./outillage-chaine-emails")).nodemailerSimule());
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("page introuvable");
  },
  redirect: (u: string) => {
    throw new Error(`redirection ${u}`);
  },
  usePathname: () => "/",
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

const CALENDLY = "https://api.calendly.com";

describe.skipIf(!baseJetable)("lien de réservation d'une déclaration sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let semence: Semence;
  let page: typeof import("@/app/apporteur/dossier/[id]/[jeton]/entreprises/page");
  let route: typeof import("@/app/rdv/[[...code]]/route");
  let choix: typeof import("@/server/calendly/choix-rendez-vous");
  let reception: typeof import("@/app/api/calendly/client-event/route");
  let site: string;

  /** Ce que l'API Calendly (simulée) répond, par adresse. */
  const calendly = new Map<string, unknown>();
  const evenements: string[] = [];

  async function rendrePage(a: { id: string; jeton: string }): Promise<string> {
    const arbre = await page.default({
      params: Promise.resolve({ id: a.id, jeton: a.jeton }),
      searchParams: Promise.resolve({}),
    } as never);
    return renderToStaticMarkup(arbre as never);
  }

  /** Le lien montré dans l'espace pour chaque déclaration : lu dans la page rendue. */
  async function lienMontre(a: { id: string; jeton: string }): Promise<string[]> {
    const html = await rendrePage(a);
    return [...new Set(html.match(/https?:\/\/[^"<\s]+\/rdv\/[0-9a-z]+/g) ?? [])];
  }

  const suivre = (code: string[]) =>
    route.GET(new Request(`${site}/rdv/${code.join("/")}`), {
      params: Promise.resolve({ code }),
    });

  /** Le repère que Calendly reçoit, depuis l'adresse où la route a redirigé (mêmes fonctions que la page /appel). */
  function repereCalendly(location: string): string | null {
    const depuis = choix.lireDepuis(new URL(location).searchParams.get("depuis"));
    const chez = choix.avecUtmContent(
      "https://calendly.com/essai/diagnostic",
      depuis ? { depuis } : null,
    );
    return new URL(chez).searchParams.get("utm_term");
  }

  /** La personne réserve : le navigateur signale la réservation, l'API (simulée) la confirme. */
  async function reserver(utmTerm: string | null) {
    const n = randomUUID();
    const eventUri = `${CALENDLY}/scheduled_events/${n}`;
    const inviteeUri = `${eventUri}/invitees/${n}`;
    const debut = new Date(Date.now() + 3 * 86_400_000).toISOString();
    calendly.set(inviteeUri, {
      resource: {
        uri: inviteeUri,
        // Domaine et adresse DIFFÉRENTS de ceux des personnes présentées : seul le repère peut rattacher.
        email: `visiteur@${n.slice(0, 8)}.exemple.invalid`,
        name: "Personne Fictive",
        status: "active",
        created_at: new Date(Date.now() + 1_000).toISOString(),
        timezone: "Europe/Paris",
        ...(utmTerm ? { tracking: { utm_term: utmTerm } } : {}),
      },
    });
    calendly.set(eventUri, {
      resource: {
        uri: eventUri,
        name: "Diagnostic",
        status: "active",
        start_time: debut,
        end_time: debut,
      },
    });
    const reponse = await reception.POST(
      new NextRequest(`${site}/api/calendly/client-event`, {
        method: "POST",
        headers: { origin: site, host: new URL(site).host, "content-type": "application/json" },
        body: JSON.stringify({
          eventName: "calendly.event_scheduled",
          eventTypeSlug: "diagnostic",
          payload: { event: { uri: eventUri }, invitee: { uri: inviteeUri } },
          ...(utmTerm ? { utmTerm } : {}),
          pageUrl: `${site}/fr/appel`,
        }),
      }),
    );
    expect(reponse.status).toBe(200);
    const ev = await prisma.calendlyEvent.findUniqueOrThrow({ where: { inviteeUri } });
    evenements.push(ev.id);
    expect(ev.enrichedAt).not.toBeNull();
    return {
      propositions: await prisma.propositionRendezVousPresentation.findMany({
        where: { rendezVousCle: `calendly:${ev.id}` },
        select: { presentationId: true, motif: true },
      }),
    };
  }

  beforeAll(async () => {
    poserEnvironnement();
    process.env["CALENDLY_API_TOKEN"] = "jeton-d-essai";
    couperLeReseau((url) => calendly.get(url));
    ({ prisma } = await import("@/lib/prisma"));
    ({ SITE_URL: site } = await import("@/lib/site-url"));
    site = site.replace(/\/+$/, "");
    semence = await creerSemence(prisma);
    page = await import("@/app/apporteur/dossier/[id]/[jeton]/entreprises/page");
    route = await import("@/app/rdv/[[...code]]/route");
    choix = await import("@/server/calendly/choix-rendez-vous");
    reception = await import("@/app/api/calendly/client-event/route");
    await demarrerWorker();
  });

  beforeEach(() => {
    viderLaFile();
    process.env["APPORTEURS_VALIDATION_RDV"] = "true";
    process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"] = "true";
    process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"] = "true";
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.propositionRendezVousPresentation.deleteMany({
      where: { rendezVousCle: { in: evenements.map((id) => `calendly:${id}`) } },
    });
    await prisma.calendlyEvent.deleteMany({ where: { id: { in: evenements } } });
    await semence.nettoyer();
    await prisma.$disconnect();
  });

  it("le lien montré mène au calendrier avec le bon repère, et le rendez-vous revient à la bonne présentation", async () => {
    const a = await semence.apporteur();
    const b = await semence.apporteur();
    const pa = await semence.declarer(a);
    const pb = await semence.declarer(b);
    await faireLesDeparts();

    const [lienA, ...autresA] = await lienMontre(a);
    const [lienB] = await lienMontre(b);
    expect(autresA).toHaveLength(0);
    expect(lienA).toBeDefined();
    expect(lienB).not.toBe(lienA);
    const code = lienA!.split("/rdv/")[1]!;
    expect(lienA).toBe(`${site}/rdv/${code}`);
    expect(
      (await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id: pa.id } }))
        .codeReservation,
    ).toBe(code);

    const r = await suivre([code]);
    expect(r.status).toBe(302);
    const location = r.headers.get("location")!;
    expect(new URL(location).pathname).toBe("/fr/appel");
    const repere = repereCalendly(location);
    expect(repere).toBe(`decl-${code}`);

    const recu = await reserver(repere);
    expect(recu.propositions).toEqual([{ presentationId: pa.id, motif: "lien_declaration" }]);
    expect(recu.propositions.map((p) => p.presentationId)).not.toContain(pb.id);
    await faireLesDeparts();
  });

  it("code inconnu, falsifié ou absent : même calendrier, aucun rattachement, aucune erreur", async () => {
    const a = await semence.apporteur();
    await semence.declarer(a);
    const [lien] = await lienMontre(a);
    const code = lien!.split("/rdv/")[1]!;
    const autre = `${code.slice(0, -1)}${code.endsWith("0") ? "1" : "0"}`;

    for (const segments of [[autre], ["pas-un-code"], [`${code}x`], [code, "en-trop"], []]) {
      const r = await suivre(segments);
      expect(r.status, segments.join("/")).toBe(302);
      const location = new URL(r.headers.get("location")!);
      expect(location.pathname).toBe("/fr/appel");
      // Seul un code bien formé porte un repère ; il ne correspond alors à rien.
      expect(location.searchParams.get("depuis")).toBe(
        segments.length === 1 && segments[0] === autre ? `decl-${autre}` : null,
      );
    }
    for (const repere of [`decl-${autre}`, `decl-${code}x`, "decl-", `dec-${code}`, null]) {
      expect((await reserver(repere)).propositions, String(repere)).toEqual([]);
    }
  });

  describe("espace « V10 » (apporteur pilote)", () => {
    let a: Awaited<ReturnType<Semence["apporteur"]>>;
    let entreprise: string;
    beforeAll(async () => {
      process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"] = "true";
      process.env["APPORTEURS_VALIDATION_RDV"] = "true";
      a = await semence.apporteur();
      entreprise = (await semence.declarer(a)).entreprise;
    });
    beforeEach(() => void (process.env["APPORTEUR_ESPACE_V10_PILOTES"] = a.id));
    afterAll(() => void delete process.env["APPORTEUR_ESPACE_V10_PILOTES"]);

    it("la page rend bien la déclaration", async () => {
      expect(await rendrePage(a)).toContain(entreprise);
    });

    it("le lien de réservation de la déclaration y est montré", async () => {
      expect(await lienMontre(a)).toHaveLength(1);
    });

    it("deux apporteurs : la page de A ne montre jamais le lien de B", async () => {
      const b = await semence.apporteur();
      await semence.declarer(b);
      const [lienA, ...autres] = await lienMontre(a);
      const [lienB] = await lienMontre(b); // B n'est pas pilote : espace actuel
      expect(autres).toHaveLength(0);
      expect(lienB).toBeDefined();
      expect(lienA).not.toBe(lienB);
      expect(await rendrePage(a)).not.toContain(lienB);
    });
  });

  it.each([undefined, "1", "TRUE"])(
    "interrupteur = %j : 404, aucun lien montré, le repère d'un ancien lien ne rattache rien",
    async (valeur) => {
      const a = await semence.apporteur();
      await semence.declarer(a);
      const [lien] = await lienMontre(a);
      const code = lien!.split("/rdv/")[1]!;
      if (valeur === undefined) delete process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"];
      else process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"] = valeur;

      expect((await suivre([code])).status).toBe(404);
      expect(await lienMontre(a)).toEqual([]);
      expect((await reserver(`decl-${code}`)).propositions).toEqual([]);
    },
  );
});
