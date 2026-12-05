import { beforeEach, describe, expect, it, vi } from "vitest";

import { ajouterJours } from "@/lib/reviews/demandes-avis";
import { verifierInvitation } from "@/lib/reviews/jeton-invitation";
import { passerBalayageInvitations } from "@/server/reviews/balayage-invitations";
import { creerInvitation, demanderAvisCollaborateur } from "@/server/reviews/invitations";
import type { DemandeEnvoiAvis, StatutEnvoiAvis } from "@/server/reviews/envoi-avis";
import type { InterrupteursDemandes } from "@/server/reviews/interrupteurs-demandes";
import { fausseBase, type FausseBase } from "./avis-l8-fausse-base";

const T0 = new Date("2026-12-10T09:00:00Z");
const DEPUIS = new Date("2026-12-01T00:00:00Z");
const ALLUME: InterrupteursDemandes = {
  collaborateurs: { actif: true, depuis: DEPUIS },
  clients: { actif: true, depuis: DEPUIS },
};
const ETEINT: InterrupteursDemandes = {
  collaborateurs: { actif: false, depuis: null },
  clients: { actif: false, depuis: null },
};

let base: FausseBase;
let envois: DemandeEnvoiAvis[];
let statut: StatutEnvoiAvis;
const envoyer = async (d: DemandeEnvoiAvis): Promise<StatutEnvoiAvis> => {
  if (statut === "envoye") envois.push(d);
  return statut;
};
const dans = (j: number) => ajouterJours(T0, j);
const deps = (i: InterrupteursDemandes, maintenant = T0) => ({
  maintenant: () => maintenant,
  envoyer,
  interrupteurs: async () => i,
  // Réserve 2 (#2996) : la lecture réelle passe par le `prisma` global ; ici la fausse base
  // joue le rôle de la table (collaborateur contresigné = sollicitable).
  collaborateurSollicitable: async (id: string) =>
    (await base.apporteurReseau.findFirst({ where: { id }, select: { id: true } })) !== null,
});

async function client(email: string, creeAt: Date, entiteId: string) {
  const r = (await creerInvitation(
    base,
    {
      publicCible: "client",
      motif: "prestation_livree",
      entiteType: "devis",
      entiteId,
      email,
      prenom: "Camille",
      offre: "journee_ia",
    },
    creeAt,
  ))!;
  return base.lignes.find((l) => l.id === r.id)!;
}

beforeEach(() => {
  base = fausseBase();
  envois = [];
  statut = "envoye";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

describe("balayage — clients (C10 : automatique, sans corbeille)", () => {
  it("interrupteurs éteints ⇒ rien", async () => {
    await client("a@exemple.fr", dans(-5), ID1);
    const b = await passerBalayageInvitations(base, deps(ETEINT));
    expect(b.etat).toBe("eteint");
    expect(envois).toHaveLength(0);
  });

  it("n'envoie qu'à J+3, jamais avant", async () => {
    await client("a@exemple.fr", dans(-2), ID1);
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(0);
    await passerBalayageInvitations(base, deps(ALLUME, dans(1.5)));
    expect(envois).toHaveLength(1);
    expect(envois[0]!.gabarit).toBe("avis-demande-client");
    expect(envois[0]!.payload["etape"]).toBe("demande");
  });

  it("deux passages = un seul e-mail (idempotent) ; jobId déterministe", async () => {
    await client("a@exemple.fr", dans(-5), ID1);
    await passerBalayageInvitations(base, deps(ALLUME));
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(1);
    expect(envois[0]!.jobId).toMatch(/^avis-invit-/);
  });

  it("le lien porte un jeton valide pour l'invitation, sans adresse dedans", async () => {
    const l = await client("secret@exemple.fr", dans(-5), ID1);
    await passerBalayageInvitations(base, deps(ALLUME));
    const lien = String(envois[0]!.payload["lien"]);
    expect(lien).toContain(`/fr/avis/donner/${l.id}/`);
    expect(lien).not.toContain("secret");
    const jeton = lien.split("/").pop()!;
    expect(verifierInvitation(l.id, jeton, Math.floor(T0.getTime() / 1000))).toBe(true);
    expect(envois[0]!.to).toBe("secret@exemple.fr");
  });

  it("UNE relance à J+10, avec un NOUVEAU jeton et l'échéance repoussée", async () => {
    const l = await client("a@exemple.fr", dans(-5), ID1);
    await passerBalayageInvitations(base, deps(ALLUME));
    const premier = String(envois[0]!.payload["lien"]).split("/").pop();
    const avant = l.expireAt.getTime();
    await passerBalayageInvitations(base, deps(ALLUME, dans(5)));
    expect(envois).toHaveLength(1); // 5 jours après la demande : trop tôt
    await passerBalayageInvitations(base, deps(ALLUME, dans(11)));
    expect(envois).toHaveLength(2);
    expect(envois[1]!.payload["etape"]).toBe("relance");
    expect(envois[1]!.jobId).toMatch(/^avis-relance-/);
    expect(String(envois[1]!.payload["lien"]).split("/").pop()).not.toBe(premier);
    expect(l.expireAt.getTime()).toBeGreaterThan(avant);
    await passerBalayageInvitations(base, deps(ALLUME, dans(40)));
    expect(envois).toHaveLength(2); // jamais une deuxième relance
  });

  it("utilisée, révoquée ou expirée ⇒ ni demande ni relance", async () => {
    const a = await client("a@exemple.fr", dans(-5), ID1);
    const b = await client("b@exemple.fr", dans(-5), ID2);
    const c = await client("c@exemple.fr", dans(-5), "33333333-3333-4333-8333-333333333333");
    a.utiliseeAt = T0;
    b.revoqueeAt = T0;
    c.expireAt = dans(-1);
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(0);
  });

  it("jamais rétroactif : créée avant la date `depuis` ⇒ rien", async () => {
    await client("a@exemple.fr", new Date("2026-11-20T00:00:00Z"), ID1);
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(0);
  });

  it("une demande par adresse sur 90 jours : la seconde est retirée du balayage", async () => {
    const a = await client("a@exemple.fr", dans(-8), ID1);
    a.envoyeeAt = dans(-6);
    a.relanceCount = 1; // pas de relance en jeu
    a.relanceAt = dans(-1.5);
    const b = await client("a@exemple.fr", dans(-5), ID2);
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(0);
    expect(b.revoqueeAt).not.toBeNull();
  });

  it("jamais deux sollicitations à la même adresse le même jour : reprise au passage suivant", async () => {
    const a = await client("a@exemple.fr", dans(-8), ID1);
    a.envoyeeAt = dans(-0.2);
    a.relanceCount = 1;
    const b = await client("a@exemple.fr", dans(-5), ID2);
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(0);
    expect(b.revoqueeAt).toBeNull();
  });

  it("opposition (envoi retenu) : la ligne reste prise, pas de nouvelle tentative", async () => {
    statut = "retenu";
    const l = await client("a@exemple.fr", dans(-5), ID1);
    const b = await passerBalayageInvitations(base, deps(ALLUME));
    expect(b.retenues).toBe(1);
    expect(l.envoyeeAt).not.toBeNull();
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(b.echecs).toBe(0);
  });

  it("file indisponible : la prise est rendue, le passage suivant réessaie", async () => {
    statut = "echec";
    const l = await client("a@exemple.fr", dans(-5), ID1);
    const b = await passerBalayageInvitations(base, deps(ALLUME));
    expect(b.echecs).toBe(1);
    expect(l.envoyeeAt).toBeNull();
    statut = "envoye";
    await passerBalayageInvitations(base, deps(ALLUME));
    expect(envois).toHaveLength(1);
  });
});

describe("demande à la contresignature + relance J+60 (C6)", () => {
  const demande = (depuis = T0) => ({
    role: "apporteur" as const,
    entiteId: ID1,
    email: "collab@exemple.fr",
    prenom: "Sam",
    depuis,
  });

  it("interrupteur éteint ⇒ aucune invitation, aucun envoi", async () => {
    const r = await demanderAvisCollaborateur(base, demande(), deps(ETEINT));
    expect(r).toBe("interrupteur_eteint");
    expect(base.lignes).toHaveLength(0);
    expect(envois).toHaveLength(0);
  });

  it("contrat contresigné avant `depuis` ⇒ rien (aucune demande rétroactive)", async () => {
    const r = await demanderAvisCollaborateur(
      base,
      demande(new Date("2026-11-30T00:00:00Z")),
      deps(ALLUME),
    );
    expect(r).toBe("anterieure_a_la_date");
    expect(base.lignes).toHaveLength(0);
  });

  it("contresignature ⇒ 1 invitation + 1 envoi ; rejeu / renvoi du contrat ⇒ toujours 1", async () => {
    base.apporteursSignes.add(ID1);
    expect(await demanderAvisCollaborateur(base, demande(), deps(ALLUME))).toBe("envoyee");
    expect(await demanderAvisCollaborateur(base, demande(), deps(ALLUME))).toBe("deja_demandee");
    expect(await demanderAvisCollaborateur(base, demande(), deps(ALLUME))).toBe("deja_demandee");
    expect(base.lignes).toHaveLength(1);
    expect(envois).toHaveLength(1);
    expect(envois[0]!.gabarit).toBe("apporteur-demande-avis");
    expect(String(envois[0]!.payload["lien"])).toContain("/fr/avis/collaborateur/");
    // expiration à 90 jours (M09)
    expect(base.lignes[0]!.expireAt.getTime()).toBe(ajouterJours(T0, 90).getTime());
  });

  it("le rôle `formateur` est déclaré mais non branché", async () => {
    const r = await demanderAvisCollaborateur(
      base,
      { ...demande(), role: "formateur" },
      deps(ALLUME),
    );
    expect(r).toBe("role_non_branche");
    expect(base.lignes).toHaveLength(0);
  });

  it("une erreur dans la demande ne lève jamais (échec doux)", async () => {
    base.migrationAbsente = true;
    await expect(demanderAvisCollaborateur(base, demande(), deps(ALLUME))).resolves.toBe("erreur");
  });

  it("une seule relance à J+60 si le collaborateur est toujours `signe` et n'a pas répondu", async () => {
    base.apporteursSignes.add(ID1);
    await demanderAvisCollaborateur(base, demande(), deps(ALLUME));
    await passerBalayageInvitations(base, deps(ALLUME, dans(30)));
    expect(envois).toHaveLength(1); // pas encore
    await passerBalayageInvitations(base, deps(ALLUME, dans(61)));
    expect(envois).toHaveLength(2);
    expect(envois[1]!.payload["etape"]).toBe("relance");
    await passerBalayageInvitations(base, deps(ALLUME, dans(80)));
    expect(envois).toHaveLength(2);
  });

  it("collaborateur non contresigné (ou retiré) ⇒ ni demande ni relance (réserve 2, #2996)", async () => {
    expect(await demanderAvisCollaborateur(base, demande(), deps(ALLUME))).toBe("retenue");
    expect(envois).toHaveLength(0);
  });

  it("collaborateur plus `signe` (résilié, effacé) ⇒ pas de relance", async () => {
    base.apporteursSignes.add(ID1);
    await demanderAvisCollaborateur(base, demande(), deps(ALLUME));
    base.apporteursSignes.delete(ID1); // résilié ou effacé entre la demande et la relance
    await passerBalayageInvitations(base, deps(ALLUME, dans(61)));
    expect(envois).toHaveLength(1);
  });

  it("avis déjà donné (invitation utilisée) ⇒ pas de relance", async () => {
    base.apporteursSignes.add(ID1);
    await demanderAvisCollaborateur(base, demande(), deps(ALLUME));
    base.lignes[0]!.utiliseeAt = dans(10);
    await passerBalayageInvitations(base, deps(ALLUME, dans(61)));
    expect(envois).toHaveLength(1);
  });

  it("rattrape une demande initiale restée sans envoi (file indisponible)", async () => {
    base.apporteursSignes.add(ID1);
    statut = "echec";
    await demanderAvisCollaborateur(base, demande(), deps(ALLUME));
    expect(base.lignes[0]!.envoyeeAt).toBeNull();
    statut = "envoye";
    await passerBalayageInvitations(base, deps(ALLUME, dans(1)));
    expect(envois).toHaveLength(1);
    expect(envois[0]!.payload["etape"]).toBe("demande");
  });

  it("interrupteur collaborateurs éteint ⇒ aucune relance, même due", async () => {
    base.apporteursSignes.add(ID1);
    await demanderAvisCollaborateur(base, demande(), deps(ALLUME));
    await passerBalayageInvitations(
      base,
      deps({ ...ALLUME, collaborateurs: { actif: false, depuis: null } }, dans(61)),
    );
    expect(envois).toHaveLength(1);
  });
});

describe("balayage — robustesse", () => {
  it("table absente (P2021) ⇒ « en attente de migration », aucun envoi, aucune exception", async () => {
    base.migrationAbsente = true;
    const b = await passerBalayageInvitations(base, deps(ALLUME));
    expect(b.etat).toBe("en_attente_migration");
    expect(envois).toHaveLength(0);
  });

  it("le bilan ne contient que des nombres (aucune adresse)", async () => {
    await client("a@exemple.fr", dans(-5), ID1);
    const b = await passerBalayageInvitations(base, deps(ALLUME));
    expect(JSON.stringify(b)).not.toContain("@");
  });
});

describe("invitation manuelle sans entité : règle des 90 jours par adresse (C11)", () => {
  const manuelle = (email: string, quand: Date) =>
    creerInvitation(base, { publicCible: "client", motif: "manuel", email, prenom: "Léa" }, quand);

  it("deux demandes à la même adresse en 90 jours → une seule ligne", async () => {
    const a = (await manuelle("lea@exemple.fr", T0))!;
    const b = (await manuelle("LEA@exemple.fr", dans(30)))!;
    expect(a.creee).toBe(true);
    expect(b).toEqual({ id: a.id, creee: false });
    expect(base.lignes).toHaveLength(1);
  });

  it("au-delà de 90 jours → nouvelle ligne ; adresse différente → nouvelle ligne", async () => {
    await manuelle("lea@exemple.fr", T0);
    expect((await manuelle("lea@exemple.fr", dans(91)))!.creee).toBe(true);
    expect((await manuelle("autre@exemple.fr", dans(1)))!.creee).toBe(true);
    expect(base.lignes).toHaveLength(3);
  });

  it("une invitation révoquée ne bloque pas la suivante", async () => {
    const a = (await manuelle("lea@exemple.fr", T0))!;
    base.lignes.find((l) => l.id === a.id)!.revoqueeAt = T0;
    expect((await manuelle("lea@exemple.fr", dans(5)))!.creee).toBe(true);
  });
});
