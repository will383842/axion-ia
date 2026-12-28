/**
 * Fiche apporteur — section « E-mails envoyés » (lecture seule) : 0, 1 et plusieurs envois,
 * échec visible, lecture par rattachement (dossier + fiche équipe), 20 maximum.
 * Aucune adresse réelle ; base doublée en mémoire.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  lignes: [] as any[],
  membre: null as string | null,
  dernier: null as any,
  wheres: [] as any[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: async () => (bd.membre ? { id: bd.membre } : null) },
    emailLog: {
      findMany: async (arg: any) => {
        bd.dernier = arg;
        bd.wheres.push(arg.where);
        return bd.lignes.slice(0, arg.take);
      },
      count: async (arg: any) => {
        bd.wheres.push(arg.where);
        return 0;
      },
      groupBy: async (arg: any) => {
        bd.wheres.push(arg.where);
        return [];
      },
    },
  },
}));

import { EmailsEnvoyesApporteur } from "@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur";
import { chargerEmails } from "../query";
import { clauseEmailsApporteur, lireEmailsEnvoyesDeLApporteur } from "../emails-de-l-apporteur";

const rendre = (p: Partial<React.ComponentProps<typeof EmailsEnvoyesApporteur>>) =>
  renderToStaticMarkup(
    <EmailsEnvoyesApporteur emails={[]} apporteurId="app-1" base="/fr/adm" {...p} />,
  );

const mail = (i: number, o: Record<string, any> = {}) => ({
  id: `m${i}`,
  template: "apporteur-page-en-ligne",
  objet: "Votre page web est en ligne sur Axion-IA.com",
  status: "sent" as const,
  bounceType: null,
  motif: null,
  date: new Date("2026-12-10T12:30:00Z"),
  ...o,
});

describe("section « E-mails envoyés » de la fiche apporteur", () => {
  it("0 envoi : la section est là et le dit", () => {
    const h = rendre({});
    expect(h).toContain("E-mails envoyés (0)");
    expect(h).toContain("Aucun e-mail envoyé");
    expect(h).toContain("/fr/adm/emails-envoyes?fenetre=0&amp;apporteur=app-1");
  });

  it("1 envoi : objet, date Paris, statut et lien vers la copie", () => {
    const h = rendre({ emails: [mail(1)] });
    expect(h).toContain("E-mails envoyés (1)");
    expect(h).toContain("Votre page web est en ligne sur Axion-IA.com");
    expect(h).toContain("13:30"); // 12:30 UTC en hiver = 13:30 à Paris
    expect(h).toContain("Envoyé");
    expect(h).toContain('href="/fr/adm/emails-envoyes/m1"');
  });

  it("plusieurs envois : échec, rebond, annulé et motif visibles ; aucun bouton", () => {
    const h = rendre({
      emails: [
        mail(1),
        mail(2, { status: "failed", motif: "Relais indisponible" }),
        mail(3, { status: "bounced", bounceType: "hard" }),
        mail(4, { status: "cancelled", motif: "Réponse reçue" }),
        mail(5, { status: "pending", objet: null, template: "apporteur-kbis-a-deposer" }),
      ],
      tronque: true,
    });
    expect(h).toContain("E-mails envoyés (5+)");
    expect(h).toContain("Échec");
    expect(h).toContain("Relais indisponible");
    expect(h).toContain("Rebond définitif");
    expect(h).toContain("Annulé");
    expect(h).toContain("Réponse reçue");
    expect(h).toContain("En attente");
    expect(h).toContain("Kbis à déposer");
    expect(h).not.toContain("<button");
    expect(h).not.toContain("<form");
  });

  it("panne de lecture : dite, pas une boîte vide", () => {
    expect(rendre({ panne: true })).toContain("illisible");
  });
});

describe("lecture par rattachement", () => {
  beforeEach(() => {
    bd.lignes = [];
    bd.membre = null;
    bd.dernier = null;
  });

  it("clause : dossier + fiche équipe quand elle existe", () => {
    expect(clauseEmailsApporteur("a", null).OR).toHaveLength(1);
    expect(clauseEmailsApporteur("a", "t").OR).toEqual([
      { entityType: "ApporteurReseau", entityId: "a" },
      { entityType: "TeamMember", entityId: "t" },
    ]);
  });

  it("lit 20 au plus (21 demandées pour savoir qu'on tronque), alertes internes comprises", async () => {
    bd.membre = "t1";
    bd.lignes = Array.from({ length: 25 }, (_, i) => ({
      id: `l${i}`,
      template: "x",
      status: "sent",
      bounceType: null,
      bounceReason: null,
      error: null,
      createdAt: new Date(),
      sentAt: null,
      contenu: null,
    }));
    const r = await lireEmailsEnvoyesDeLApporteur("a1");
    expect(r.emails).toHaveLength(20);
    expect(r.tronque).toBe(true);
    expect(bd.dernier.take).toBe(21);
    expect(bd.dernier.where.OR).toContainEqual({ entityType: "ApporteurReseau", entityId: "a1" });
    expect(bd.dernier.where.OR).toContainEqual({ entityType: "TeamMember", entityId: "t1" });
    expect(bd.dernier.where.template).toBeUndefined();
  });
});

describe("filtre `apporteur` du journal (chargerEmails)", () => {
  const filtres = (o: Record<string, unknown> = {}) =>
    ({ jours: 0, page: 1, statut: null, gabarit: null, sessionId: null, ...o }) as any;

  beforeEach(() => {
    bd.lignes = [];
    bd.membre = null;
    bd.wheres = [];
  });

  it("apporteurId fourni : chaque lecture porte la clause OR du rattachement", async () => {
    bd.membre = "t1";
    await chargerEmails(filtres({ apporteurId: "a1" }), "admin");
    expect(bd.wheres.length).toBeGreaterThan(0);
    for (const w of bd.wheres) {
      expect(w.OR).toContainEqual({ entityType: "ApporteurReseau", entityId: "a1" });
      expect(w.OR).toContainEqual({ entityType: "TeamMember", entityId: "t1" });
    }
  });

  it("sans apporteurId : aucune clause OR (sinon « Voir tout » ne filtrerait rien sans que rien ne rougisse)", async () => {
    await chargerEmails(filtres(), "admin");
    expect(bd.wheres.length).toBeGreaterThan(0);
    for (const w of bd.wheres) expect(w.OR).toBeUndefined();
  });
});
