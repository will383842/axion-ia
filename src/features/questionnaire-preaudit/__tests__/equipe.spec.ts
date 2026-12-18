// @vitest-environment node
/**
 * PR 1b — invitations des collaborateurs par le dirigeant (`POST ./equipe`), RETENUES jusqu'à la
 * validation de Will. Le VRAI `equipe.ts`, `route-equipe.ts` et `serveur.ts` sur une base en
 * mémoire ; seuls Prisma, la file et le limiteur sont remplacés. Décision de Will du 18/12/2026.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const base = vi.hoisted(() => ({
  q: [] as Ligne[],
  courriers: [] as Ligne[],
  enqueue: vi.fn(),
  limite: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    questionnaireAvantAudit: {
      findUnique: async ({ where }: { where: Ligne }) =>
        base.q.find((l) => l["id"] === where["id"]) ?? null,
    },
    questionnaireAvantAuditBrouillon: { findUnique: async () => null },
    questionnaireAvantAuditCourrier: {
      // Contrainte UNIQUE sur `cle`, vérifiée et appliquée sans point d'attente (comme la base).
      create: async ({ data }: { data: Ligne }) => {
        if (base.courriers.some((c) => c["cle"] === data["cle"])) {
          throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
        }
        const l = { id: String(base.courriers.length + 1), ...data };
        base.courriers.push(l);
        return l;
      },
      update: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        const l = base.courriers.find((c) => c["cle"] === where["cle"]);
        if (l === undefined) throw new Error("introuvable");
        Object.assign(l, data);
        return l;
      },
    },
  },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: base.enqueue }));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: base.limite }));
vi.mock("@/auth", () => ({ auth: vi.fn() }));

import {
  EMAILS_AUTOMATIQUES_PAR_DEFAUT,
  LIBELLE_TEMPLATE_EMAIL,
} from "@/server/email/outbox-policy";
import { estSollicitationSoumiseAOpposition } from "@/server/email/verdict-envoi";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  codeCollaborateurPreaudit,
  codeDirigeantPreaudit,
  jetonPreaudit,
} from "@/server/visio/questionnaire-en-ligne/jeton";
import { urlCollaborateurPreaudit } from "../liens";
import { OPTIONS, POST } from "../../../app/questionnaire/preaudit/[id]/[jeton]/equipe/route";
import { POST as POST_API } from "../../../app/api/questionnaire-preaudit/[id]/[jeton]/equipe/route";
import { cleInvitationCollaborateur, EQUIPE_MAX } from "../equipe";

const QID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DIRIGEANT = "patron@exemple.fr";
const JETON = jetonPreaudit(QID) as string;
const MEMBRE = codeDirigeantPreaudit(QID) as string;

const personne = (n: number) => ({
  prenom: `Prenom${n}`,
  nom: `Nom${n}`,
  role: "Comptable",
  email: `salarie${n}@exemple.fr`,
});
const corps = (equipe: unknown[], plus: Record<string, unknown> = {}) => ({
  membre: MEMBRE,
  decideur: true,
  prevenus: true,
  equipe,
  ...plus,
});

function requete(c: unknown, query = ""): Request {
  return new Request(`http://localhost/questionnaire/preaudit/${QID}/${JETON}/equipe${query}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "null" },
    body: typeof c === "string" ? c : JSON.stringify(c),
  });
}
const appeler = (c: unknown, opts: { jeton?: string; query?: string } = {}) =>
  POST(requete(c, opts.query), {
    params: Promise.resolve({ id: QID, jeton: opts.jeton ?? JETON }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  base.courriers = [];
  base.q = [
    {
      id: QID,
      clientId: null,
      envoyeLe: new Date(Date.now() - 3600_000),
      closLe: null,
      expireLe: new Date(Date.now() + 86_400_000),
      destinataire: null,
      destinataireHash: hashEmailForLookup(DIRIGEANT),
      rencontre: { clientId: "c1", client: { raisonSociale: "Société Test" } },
    },
  ];
  base.limite.mockResolvedValue({ allowed: true });
  base.enqueue.mockResolvedValue({ enqueued: false, garePourValidation: true, outboxId: "o1" });
  vi.stubEnv("QUESTIONNAIRE_AVANT_AUDIT_ENABLED", "true");
});

describe("404 neutre", () => {
  it("jeton faux", async () => {
    const r = await appeler(corps([personne(1)]), { jeton: "x".repeat(43) });
    expect(r.status).toBe(404);
    expect(base.enqueue).not.toHaveBeenCalled();
  });
  it("interrupteur éteint", async () => {
    vi.stubEnv("QUESTIONNAIRE_AVANT_AUDIT_ENABLED", "");
    expect((await appeler(corps([personne(1)]))).status).toBe(404);
    expect(base.enqueue).not.toHaveBeenCalled();
    expect(base.courriers).toHaveLength(0);
  });
  it("questionnaire non envoyé", async () => {
    base.q[0]!["envoyeLe"] = null;
    expect((await appeler(corps([personne(1)]))).status).toBe(404);
    expect(base.enqueue).not.toHaveBeenCalled();
  });
  it("questionnaire clos", async () => {
    base.q[0]!["closLe"] = new Date();
    expect((await appeler(corps([personne(1)]))).status).toBe(404);
    expect(base.enqueue).not.toHaveBeenCalled();
  });
});

describe("refus (400, rien n'est écrit ni mis en file)", () => {
  const refus = async (c: unknown, motif: string) => {
    const r = await appeler(c);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { motif: string }).motif).toBe(motif);
    expect(base.enqueue).not.toHaveBeenCalled();
    expect(base.courriers).toHaveLength(0);
  };
  it("code dirigeant invalide", async () => {
    await refus(corps([personne(1)], { membre: "A".repeat(24) }), "code_dirigeant_invalide");
  });
  it("le code d'un collaborateur n'est pas celui du dirigeant", async () => {
    const code = codeCollaborateurPreaudit(QID, "salarie1@exemple.fr") as string;
    await refus(corps([personne(1)], { membre: code }), "code_dirigeant_invalide");
  });
  it("decideur absent ou faux", async () => {
    const { decideur: _d, ...sans } = corps([personne(1)]);
    await refus(sans, "decideur_requis");
    await refus(corps([personne(1)], { decideur: false }), "decideur_requis");
  });
  it("prevenus absent", async () => {
    await refus(corps([personne(1)], { prevenus: false }), "prevenus_requis");
  });
  it("plus de 60 personnes", async () => {
    const trop = Array.from({ length: EQUIPE_MAX + 1 }, (_, i) => personne(i));
    await refus(corps(trop), "equipe_trop_grande");
  });
  it("sans e-mail", async () => {
    await refus(corps([{ prenom: "A", nom: "B", role: "C" }]), "email_manquant");
    await refus(corps([{ prenom: "A", email: "  " }]), "email_manquant");
  });
  it("e-mail invalide", async () => {
    await refus(corps([{ prenom: "A", email: "pas-une-adresse" }]), "email_invalide");
  });
  it("e-mail du dirigeant (casse ignorée)", async () => {
    await refus(
      corps([personne(1), { ...personne(2), email: " Patron@Exemple.fr " }]),
      "email_du_dirigeant",
    );
  });
  it("corps illisible", async () => {
    await refus("pas du json", "illisible");
  });
  it("exactement 60 personnes : accepté", async () => {
    const soixante = Array.from({ length: EQUIPE_MAX }, (_, i) => personne(i));
    expect((await appeler(corps(soixante))).status).toBe(200);
  });
});

describe("mode essai", () => {
  it("rend les codes, ne met rien en file et n'écrit rien", async () => {
    const r = await appeler(corps([personne(1), personne(2)]), { query: "?essai=1" });
    expect(r.status).toBe(200);
    const j = (await r.json()) as { essai: boolean; equipe: { email: string; id: string }[] };
    expect(j.essai).toBe(true);
    expect(j.equipe.map((e) => e.email)).toEqual(["salarie1@exemple.fr", "salarie2@exemple.fr"]);
    expect(j.equipe[0]!.id).toBe(codeCollaborateurPreaudit(QID, "salarie1@exemple.fr"));
    expect(base.enqueue).not.toHaveBeenCalled();
    expect(base.courriers).toHaveLength(0);
  });
  it("l'essai valide aussi (code dirigeant faux = refus)", async () => {
    const r = await appeler(corps([personne(1)], { membre: "B".repeat(24) }), {
      query: "?essai=1",
    });
    expect(r.status).toBe(400);
  });
  it("l'essai reste permis avant l'envoi réel, mais pas sur un lien clos", async () => {
    base.q[0]!["envoyeLe"] = null;
    expect((await appeler(corps([personne(1)]), { query: "?essai=1" })).status).toBe(200);
    base.q[0]!["closLe"] = new Date();
    expect((await appeler(corps([personne(1)]), { query: "?essai=1" })).status).toBe(404);
  });
});

describe("invitations retenues", () => {
  it("un courrier et une mise en file par collaborateur, RETENUS (exigerValidation, jamais bypass)", async () => {
    const r = await appeler(corps([personne(1), personne(2), personne(3)]));
    expect(r.status).toBe(200);
    expect(base.courriers).toHaveLength(3);
    expect(base.enqueue).toHaveBeenCalledTimes(3);
    for (const c of base.courriers) {
      expect(c).toMatchObject({
        nature: "invitation_collaborateur",
        canal: "email",
        statut: "retenu",
        questionnaireId: QID,
      });
      expect((c["nature"] as string).length).toBeLessThanOrEqual(28);
      expect(c["cle"] as string).not.toContain(":");
      expect(c["destinataireHash"]).toMatch(/^[0-9a-f]{64}$/);
    }
    const [gabarit, a, , payload, options] = base.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("questionnaire-avant-audit-collaborateur");
    expect(a).toBe("salarie1@exemple.fr");
    expect(payload.lien).toBe(urlCollaborateurPreaudit(QID, "salarie1@exemple.fr"));
    expect(payload.lien).toContain("&p=c");
    expect(options.exigerValidation).toBe(true);
    expect(options.bypassValidation).toBeUndefined();
    expect(options.jobId).toBe(
      cleInvitationCollaborateur(
        QID,
        codeCollaborateurPreaudit(QID, "salarie1@exemple.fr") as string,
      ),
    );
    // le destinataireHash du courrier est celui de l'adresse invitée
    expect(base.courriers[0]!["destinataireHash"]).toBe(hashEmailForLookup("salarie1@exemple.fr"));
  });

  it("le destinataire n'est jamais écrit en clair dans le courrier", async () => {
    await appeler(corps([personne(1)]));
    expect(JSON.stringify(base.courriers)).not.toContain("salarie1@exemple.fr");
  });

  it("rejeu identique : aucun envoi de plus, mêmes codes rendus", async () => {
    const premier = await (await appeler(corps([personne(1), personne(2)]))).json();
    base.enqueue.mockClear();
    const second = await appeler(corps([personne(1), personne(2)]));
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(premier);
    expect(base.enqueue).not.toHaveBeenCalled();
    expect(base.courriers).toHaveLength(2);
  });

  it("deux appels simultanés : exactement un envoi par personne", async () => {
    const liste = [personne(1), personne(2), personne(3)];
    const [a, b] = await Promise.all([appeler(corps(liste)), appeler(corps(liste))]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(base.enqueue).toHaveBeenCalledTimes(3);
    expect(base.courriers).toHaveLength(3);
  });

  it("un 4e collaborateur ajouté plus tard : un seul envoi de plus", async () => {
    await appeler(corps([personne(1), personne(2), personne(3)]));
    base.enqueue.mockClear();
    await appeler(corps([personne(1), personne(2), personne(3), personne(4)]));
    expect(base.enqueue).toHaveBeenCalledTimes(1);
    expect(base.enqueue.mock.calls[0]![1]).toBe("salarie4@exemple.fr");
    expect(base.courriers).toHaveLength(4);
  });

  it("une adresse listée deux fois (casse différente) n'est invitée qu'une fois", async () => {
    await appeler(corps([personne(1), { ...personne(1), email: "SALARIE1@exemple.fr " }]));
    expect(base.enqueue).toHaveBeenCalledTimes(1);
  });

  it("échec de mise en file : statut échec, aucun nouvel essai automatique", async () => {
    base.enqueue.mockResolvedValueOnce({ enqueued: false });
    base.enqueue.mockRejectedValueOnce(new Error("redis"));
    const r = await appeler(corps([personne(1), personne(2), personne(3)]));
    expect(r.status).toBe(200);
    expect(base.courriers.map((c) => c["statut"])).toEqual(["echec", "echec", "retenu"]);
    base.enqueue.mockClear();
    await appeler(corps([personne(1), personne(2), personne(3)]));
    expect(base.enqueue).not.toHaveBeenCalled();
  });

  it("corbeille indisponible : échec, jamais un envoi direct", async () => {
    base.enqueue.mockResolvedValueOnce({ enqueued: false, corbeilleIndisponible: true });
    await appeler(corps([personne(1)]));
    expect(base.courriers[0]!["statut"]).toBe("echec");
  });

  it("adresse opposée : retenue à l'enfilage, rien ne part", async () => {
    base.enqueue.mockResolvedValueOnce({ enqueued: false, retenu: "opposition" });
    await appeler(corps([personne(1)]));
    expect(base.courriers[0]).toMatchObject({ statut: "retenu" });
    expect(String(base.courriers[0]!["motif"])).toContain("opposition");
    // …et l'opposition s'applique à ce gabarit (sollicitation à un tiers)
    expect(estSollicitationSoumiseAOpposition("questionnaire-avant-audit-collaborateur", {})).toBe(
      true,
    );
  });

  it("gabarit en validation par défaut : jamais dans la liste « auto », libellé présent", () => {
    expect(EMAILS_AUTOMATIQUES_PAR_DEFAUT).not.toContain("questionnaire-avant-audit-collaborateur");
    expect(LIBELLE_TEMPLATE_EMAIL["questionnaire-avant-audit-collaborateur"]).toBeTruthy();
  });

  it("l'alias de l'API sert le même gestionnaire", async () => {
    const r = await POST_API(requete(corps([personne(1)])), {
      params: Promise.resolve({ id: QID, jeton: JETON }),
    });
    expect(r.status).toBe(200);
    expect(base.enqueue).toHaveBeenCalledTimes(1);
  });

  it("débit dépassé : 429, rien n'est mis en file", async () => {
    base.limite.mockResolvedValue({ allowed: false });
    expect((await appeler(corps([personne(1)]))).status).toBe(429);
    expect(base.enqueue).not.toHaveBeenCalled();
  });

  it("corps trop gros : 413", async () => {
    const r = await appeler(corps([{ ...personne(1), role: "x".repeat(70_000) }]));
    expect(r.status).toBe(413);
  });

  it("CORS : OPTIONS répond à l'origine « null » (bac à sable)", () => {
    const r = OPTIONS();
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("null");
    expect(r.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("la réponse porte le CORS et no-store", async () => {
    const r = await appeler(corps([personne(1)]));
    expect(r.headers.get("access-control-allow-origin")).toBe("null");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
});

describe("codes collaborateurs", () => {
  it("déterministes, insensibles à la casse et aux espaces, 24 caractères base64url", () => {
    const a = codeCollaborateurPreaudit(QID, "Jean.Dupont@Exemple.fr") as string;
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(codeCollaborateurPreaudit(QID, "  jean.dupont@exemple.FR ")).toBe(a);
    expect(codeCollaborateurPreaudit(QID.toUpperCase(), "jean.dupont@exemple.fr")).toBe(a);
  });
  it("≠ code du dirigeant, ≠ d'un autre collaborateur, ≠ d'un autre questionnaire", () => {
    const a = codeCollaborateurPreaudit(QID, "a@exemple.fr");
    expect(a).not.toBe(codeDirigeantPreaudit(QID));
    expect(a).not.toBe(codeCollaborateurPreaudit(QID, "b@exemple.fr"));
    expect(a).not.toBe(
      codeCollaborateurPreaudit("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "a@exemple.fr"),
    );
  });
  it("identifiant invalide ou adresse vide : null", () => {
    expect(codeCollaborateurPreaudit("pas-un-uuid", "a@exemple.fr")).toBeNull();
    expect(codeCollaborateurPreaudit(QID, "   ")).toBeNull();
  });
  it("le lien personnel porte ?m=<code>&p=c", () => {
    const u = urlCollaborateurPreaudit(QID, "a@exemple.fr") as string;
    expect(u).toContain(
      `/questionnaire/preaudit/${QID}/${JETON}?m=${codeCollaborateurPreaudit(QID, "a@exemple.fr")}&p=c`,
    );
  });
});
