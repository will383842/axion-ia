// API GET /api/verifier-domaine-email?d=<domaine> — « ce domaine reçoit-il des e-mails ? »
//
// Sert l'AVERTISSEMENT à la saisie (formulaires apporteur et candidature) : une faute dans le
// domaine (`gmial.com`) produit un rebond dur, puis des rappels qui ne partent plus. La réponse ne
// ferme JAMAIS la porte : « non » n'est rendu que si le DNS prouve l'absence ; délai, panne ou
// domaine illisible = « inconnu », et le formulaire s'envoie quand même.
//
// Ne reçoit que le DOMAINE (jamais l'adresse entière), ne journalise rien, limite de débit par IP.
import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { domaineRecoitDesEmails } from "@/server/guide-ia/mx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DOMAINE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

function reponse(verdict: "oui" | "non" | "inconnu"): NextResponse {
  return NextResponse.json(
    { verdict },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const domaine = (req.nextUrl.searchParams.get("d") ?? "").trim().toLowerCase();
  if (!DOMAINE.test(domaine)) return reponse("inconnu");
  try {
    const rl = await checkRateLimit(`verif-domaine:${ipDepuisEntetes(req.headers)}`, {
      limit: 30,
      windowSec: 60,
    });
    if (!rl.allowed) return reponse("inconnu");
    return reponse(await domaineRecoitDesEmails(`x@${domaine}`));
  } catch {
    return reponse("inconnu");
  }
}
