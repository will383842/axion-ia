// Socle des essais : garde bac à sable, puits SMTP, faux Calendly (fetch), webhooks signés, fiches.
import { createHmac, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

export { prisma };
export const PUITS = "http://127.0.0.1:8026";
export const CLE_WEBHOOK = process.env["CALENDLY_WEBHOOK_SIGNING_KEY"] ?? "";
export const LIEN_APPORTEUR = process.env["CALENDLY_APPORTEUR_URL"] ?? "";
export const H = 3600_000;
export const J = 24 * H;

// ── Puits ──────────────────────────────────────────────────────────────────
export interface Mail {
  n: number;
  recu: string;
  de: string;
  a: string;
  objet: string;
}
export async function mails(): Promise<Mail[]> {
  return (await fetch(`${PUITS}/api/messages`)).json() as Promise<Mail[]>;
}
export async function htmlDe(n: number): Promise<string> {
  return (await fetch(`${PUITS}/m/${n}/html`)).text();
}
export function liens(html: string): string[] {
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
}
export const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Attend au moins `min` e-mails pour ce destinataire (le worker est un vrai processus). */
export async function attendreMails(email: string, min: number, ms = 45_000): Promise<Mail[]> {
  await remettreLimiteurAZero(); // le plafond du worker (40 e-mails/h) fausserait une longue campagne
  const fin = Date.now() + ms;
  let tous: Mail[] = [];
  while (Date.now() < fin) {
    tous = (await mails()).filter((m) => m.a.toLowerCase() === email.toLowerCase());
    if (tous.length >= min) break;
    await dormir(700);
  }
  return tous;
}
/** Laisse au worker le temps de ne RIEN envoyer, puis rend ce qui est arrivé. */
export async function silence(email: string, ms = 6000): Promise<Mail[]> {
  await dormir(ms);
  return (await mails()).filter((m) => m.a.toLowerCase() === email.toLowerCase());
}
/** Le plafond du worker (40/h) ne doit pas fausser un essai. */
export async function remettreLimiteurAZero(): Promise<void> {
  const { default: Redis } = await import("ioredis");
  const r = new Redis(process.env["REDIS_URL"]!);
  const cles = await r.keys("bull:emails:limiter*");
  if (cles.length) await r.del(...cles);
  r.disconnect();
}

// ── Fiches ─────────────────────────────────────────────────────────────────
let compteur = 0;
export function adresse(prefixe: string): string {
  return `${prefixe}-${Date.now().toString(36)}${compteur++}@essai-axion.example`;
}
export interface OptsFiche {
  email: string;
  nom?: string;
  /** Il y a combien de temps la fiche a été reçue. */
  age?: number;
  details?: Record<string, unknown>;
  statut?: "new" | "in_progress" | "processed";
  archivee?: boolean;
}
export const DOSSIER = "/devenir-commercial-ia/candidature";
export async function creerFiche(o: OptsFiche): Promise<string> {
  const f = await prisma.submission.create({
    data: {
      type: "contact",
      status: o.statut ?? "new",
      locale: "fr",
      companyName: "—",
      contactName: encryptPii(o.nom ?? "Camille Essai")!,
      contactEmail: encryptPii(o.email)!,
      contactEmailHash: hashEmailForLookup(o.email),
      contactPhone: encryptPii("0612345678") ?? null,
      submittedAt: new Date(Date.now() - (o.age ?? 0)),
      archivedAt: o.archivee ? new Date() : null,
      details: {
        unifiedType: "recrutement",
        subType: "candidature-commerciale",
        source: DOSSIER,
        ...o.details,
      },
    },
  });
  return f.id;
}
export function vsl(e2Ago: number): Record<string, unknown> {
  return {
    source: "/apporteur-affaires/video",
    etape: 2,
    vsl: {
      etapeAtteinte: 2,
      atteinte: {
        e1: new Date(Date.now() - e2Ago - 60_000).toISOString(),
        e2: new Date(Date.now() - e2Ago).toISOString(),
      },
    },
  };
}

// ── Faux Calendly ──────────────────────────────────────────────────────────
interface Rdv {
  uuid: string;
  nom: string;
  email: string;
  debut: Date;
  statut: "active" | "canceled";
  invitee: string;
  noShow?: boolean;
  annule?: { par: string; type: "host" | "invitee"; motif: string };
  ancien?: string;
}
export const rdvs = new Map<string, Rdv>();
const B = "https://api.calendly.com";
export function creerRdv(
  email: string,
  debutDans: number,
  nom = "Échange apporteur d'affaires (15 min)",
): Rdv {
  const uuid = randomUUID();
  const r: Rdv = {
    uuid,
    nom,
    email,
    debut: new Date(Date.now() + debutDans),
    statut: "active",
    invitee: randomUUID(),
  };
  rdvs.set(uuid, r);
  return r;
}
export const uriEvt = (r: Rdv) => `${B}/scheduled_events/${r.uuid}`;
export const uriInv = (r: Rdv) => `${uriEvt(r)}/invitees/${r.invitee}`;
function jsonInv(r: Rdv) {
  return {
    uri: uriInv(r),
    name: "Camille Essai",
    email: r.email,
    status: r.statut,
    timezone: "Europe/Paris",
    event: uriEvt(r),
    cancel_url: `https://calendly.com/cancellations/${r.invitee}`,
    reschedule_url: `https://calendly.com/reschedulings/${r.invitee}`,
    no_show: r.noShow
      ? { uri: `${B}/invitee_no_shows/${r.invitee}`, created_at: new Date().toISOString() }
      : null,
    cancellation: r.annule
      ? { canceled_by: r.annule.par, reason: r.annule.motif, canceler_type: r.annule.type }
      : null,
    questions_and_answers: [{ question: "Téléphone", answer: "+33612345678", position: 0 }],
    old_invitee: r.ancien ?? null,
  };
}
function jsonEvt(r: Rdv) {
  return {
    uri: uriEvt(r),
    name: r.nom,
    status: r.statut,
    start_time: r.debut.toISOString(),
    end_time: new Date(r.debut.getTime() + 15 * 60_000).toISOString(),
    event_type: `${B}/event_types/${randomUUID().slice(0, 8)}`,
    location: {
      type: "google_conference",
      join_url: `https://meet.google.com/essai-${r.uuid.slice(0, 8)}`,
    },
  };
}
/** Nombre de prochaines lectures de l'invitee qui échouent (500) : l'API Calendly a un hoquet. */
export const panne = { invitee: 0 };
const fetchReel = globalThis.fetch;
export function brancherFauxCalendly(): void {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(B)) return fetchReel(input, init);
    const rep = (corps: unknown) =>
      new Response(JSON.stringify(corps), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const p = new URL(url);
    if (p.pathname === "/users/me") return rep({ resource: { uri: `${B}/users/ESSAI` } });
    if (p.pathname === "/scheduled_events") {
      const statut = p.searchParams.get("status");
      const liste = [...rdvs.values()].filter((r) => !statut || r.statut === statut);
      return rep({ collection: liste.map(jsonEvt), pagination: { next_page: null } });
    }
    let m = p.pathname.match(/^\/scheduled_events\/([^/]+)\/invitees\/([^/]+)$/);
    if (m) {
      if (panne.invitee > 0) {
        panne.invitee--;
        return new Response("{}", { status: 500 });
      }
      const r = rdvs.get(m[1]!);
      return r ? rep({ resource: jsonInv(r) }) : new Response("{}", { status: 404 });
    }
    m = p.pathname.match(/^\/scheduled_events\/([^/]+)\/invitees$/);
    if (m) {
      const r = rdvs.get(m[1]!);
      return r
        ? rep({ collection: [jsonInv(r)], pagination: {} })
        : new Response("{}", { status: 404 });
    }
    m = p.pathname.match(/^\/scheduled_events\/([^/]+)$/);
    if (m) {
      const r = rdvs.get(m[1]!);
      return r ? rep({ resource: jsonEvt(r) }) : new Response("{}", { status: 404 });
    }
    return new Response(JSON.stringify({ title: "inconnu (faux Calendly)" }), { status: 404 });
  }) as typeof fetch;
}

// ── Webhook signé ──────────────────────────────────────────────────────────
export async function webhook(
  event: string,
  r: Rdv,
  cle = CLE_WEBHOOK,
  ts = Math.floor(Date.now() / 1000),
): Promise<{ status: number; corps: string }> {
  const { POST } = await import("@/app/api/calendly/webhook/route");
  const { NextRequest } = await import("next/server");
  const corps = JSON.stringify({
    event,
    created_at: new Date().toISOString(),
    payload: { uri: uriInv(r), event: uriEvt(r), email: r.email },
  });
  const sig = createHmac("sha256", cle).update(`${ts}.${corps}`).digest("hex");
  const res = await POST(
    new NextRequest("http://127.0.0.1:3000/api/calendly/webhook", {
      method: "POST",
      body: corps,
      headers: {
        "Calendly-Webhook-Signature": `t=${ts},v1=${sig}`,
        "content-type": "application/json",
        "x-forwarded-for": "10.0.0.1",
      },
    }),
  );
  return { status: res.status, corps: await res.text() };
}

/** Base locale d'essai : on repart d'un agenda vide (jamais la production : la garde est en tête de fichier). */
export async function viderAgenda(): Promise<void> {
  await prisma.calendlyEvent.deleteMany({});
}

// ── Registre des résultats ─────────────────────────────────────────────────
export interface Ligne {
  id: string;
  scenario: string;
  statut: "RÉUSSI" | "DÉFAUT" | "NON TESTABLE";
  attendu: string;
  obtenu: string;
  preuve: string;
}
export const resultats: Ligne[] = [];

// ── Un scénario = des contrôles ; un contrôle raté = DÉFAUT (on continue, on ne s'arrête pas) ──
export class NonTestable extends Error {}
export async function scenario(
  id: string,
  titre: string,
  attendu: string,
  corps: (c: {
    verifier: (cond: boolean, msg: string) => void;
    preuve: (s: string) => void;
  }) => Promise<void>,
): Promise<void> {
  const fautes: string[] = [];
  const preuves: string[] = [];
  let statut: Ligne["statut"] = "RÉUSSI";
  try {
    await corps({
      verifier: (c, m) => {
        if (!c) fautes.push(m);
      },
      preuve: (s) => preuves.push(s),
    });
    if (fautes.length) statut = "DÉFAUT";
  } catch (e) {
    if (e instanceof NonTestable) {
      statut = "NON TESTABLE";
      fautes.push(e.message);
    } else {
      statut = "DÉFAUT";
      fautes.push(`exception : ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`);
    }
  }
  resultats.push({
    id,
    scenario: titre,
    statut,
    attendu,
    obtenu: fautes.length ? fautes.join(" ; ") : "conforme",
    preuve: preuves.join(" ; "),
  });
  const { appendFileSync } = await import("node:fs");
  appendFileSync(
    process.env["RESULTATS_JSONL"] ?? "/tmp/claude-0/resultats.jsonl",
    JSON.stringify(resultats.at(-1)) + "\n",
  );
}
export const resume = (ms: Mail[]) => ms.map((m) => `« ${m.objet} »`).join(" + ") || "aucun e-mail";
