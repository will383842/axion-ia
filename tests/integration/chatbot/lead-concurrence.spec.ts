// Deux envois simultanés de la même session : les deux réussissent, un seul lead.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as leadPOST } from "@/app/api/chatbot/lead/route";
import { prisma } from "@/lib/prisma";
import { preparerChatbot } from "./preparer";

/** Forge une requête vers la route lead. */
async function postLead(payload: Record<string, unknown>): Promise<Response> {
  const url = "http://localhost:3000/api/chatbot/lead";
  const req = new NextRequest(url, {
    method: "POST",
    headers: new Headers({ "Content-Type": "application/json", host: "localhost:3000" }),
    body: JSON.stringify(payload),
  });
  return leadPOST(req);
}

describe("Lead chatbot — concurrence", () => {
  beforeAll(preparerChatbot);

  it("S9.bis — Idempotence sous CONCURRENCE réelle : 2 requêtes en course → 1 Submission", async () => {
    const session = randomUUID();
    const email = `race-${session.slice(0, 8)}@example.com`;
    const payload = {
      nom: "Paul Race",
      email,
      besoin: "Audit IA concurrent",
      consentement: true,
      sessionUuid: session,
    };
    // Lancement RÉELLEMENT concurrent (Promise.all, pas séquentiel).
    const [a, b] = await Promise.all([postLead(payload), postLead(payload)]);
    const [ja, jb] = (await Promise.all([a.json(), b.json()])) as [
      { submissionId: string; idempotent: boolean },
      { submissionId: string; idempotent: boolean },
    ];
    expect(ja.submissionId).toBe(jb.submissionId);
    // Un seul Submission malgré la course (contrainte chat_action_idempotency + P2002).
    const count = await prisma.submission.count({ where: { contactEmail: email } });
    expect(count).toBe(1);
    // Exactement un gagnant (idempotent=false) et un perdant (idempotent=true).
    expect([ja.idempotent, jb.idempotent].sort()).toEqual([false, true]);
  });
});
