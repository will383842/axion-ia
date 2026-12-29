// ESPACE COUV 2 : états avant réponse (défaut 3), mot unique (EN-B8), « Déclarer » filtré par apporteur
// (EN-B19, deux apporteurs) et panne du compte bancaire (AC-B12).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cookie: "" as string,
  demandes: [] as Array<{ id: string; apporteurId: string; siret: string | null }>,
  compte: "ok" as "ok" | "panne",
  email: null as string | null,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (h.cookie ? { value: h.cookie } : undefined) }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findFirst: async ({ where }: { where: { id: string; apporteurId: string } }) =>
        h.demandes.find((d) => d.id === where.id && d.apporteurId === where.apporteurId) ?? null,
      findMany: async ({ where }: { where: { id: { in: string[] }; apporteurId: string } }) =>
        h.demandes.filter((d) => where.id.in.includes(d.id) && d.apporteurId === where.apporteurId),
    },
  },
}));
vi.mock("../../demandes/lecture", () => ({
  lireDemandesPourEspace: async () => [
    {
      id: DEMANDE,
      entreprise: "Atelier Inventé",
      contactNom: null,
      email: h.email,
      telephone: null,
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => {
    if (h.compte === "panne") throw new Error("base");
    return { etat: { etat: "absente" }, fin4: null, demandeId: null };
  },
}));

import { etatAvantReponse } from "@/features/apporteurs-reseau/declaration-regles";
import { lireDeclarables } from "@/features/apporteurs-reseau/demandes-declarables";

import { lireCompteV10 } from "../compte/lireCompteV10";
import { lirePreremplissage } from "../declarer/lire";
import { texteEtatAvecResteV10, texteEtatV10 } from "../textes-v10/etats";

const DEMANDE = "11111111-1111-4111-8111-111111111111";
const LUE = { id: DEMANDE, email: "client@exemple.invalid" };
const A = "apporteur-a";
const B = "apporteur-b";
const jour = (d: Date) => d.toISOString().slice(0, 10);
const terme = new Date("2027-02-25T10:00:00Z");

beforeEach(() => {
  h.cookie = "";
  h.compte = "ok";
  h.email = "client@exemple.invalid";
  h.demandes = [{ id: DEMANDE, apporteurId: A, siret: "12345678900012" }];
});

describe("tant que l'équipe n'a pas répondu", () => {
  it("la réservation devient « Reçue, en vérification » ; répondue ou rendez-vous pris : inchangée", () => {
    expect(etatAvantReponse("reservee", null, false)).toBe("a_l_etude");
    expect(etatAvantReponse("reservee", new Date(), false)).toBe("reservee");
    expect(etatAvantReponse("reservee", null, true)).toBe("reservee");
    expect(etatAvantReponse("confirmee", null, false)).toBe("confirmee");
  });

  it("la date et les jours du contrat restent dits, au conditionnel", () => {
    const t = texteEtatAvecResteV10("a_l_etude", terme, 59, jour);
    expect(t).toBe(
      "Reçue, en vérification · si la réservation vous revient, il reste 59 jours (jusqu'au 2027-02-25)",
    );
    expect(t).not.toContain("Réservée");
  });

  it("un seul mot pour une attribution : « Protégée »", () => {
    expect(texteEtatV10("confirmee", terme, jour)).toBe("Protégée jusqu'au 2027-02-25");
    expect(texteEtatV10("validee", terme, jour)).toBe("Protégée, à vous jusqu'au 2027-02-25");
  });
});

describe("« Déclarer » depuis une demande, deux apporteurs", () => {
  it("la demande de A ne pré-remplit rien chez B", async () => {
    h.cookie = JSON.stringify({ demandeId: DEMANDE });
    expect(await lirePreremplissage(B, "depuis")).toBeNull();
    expect((await lirePreremplissage(A, "depuis"))?.prerempli?.siret).toBe("12345678900012");
    expect([...(await lireDeclarables(B, [LUE]))]).toEqual([]);
    expect([...(await lireDeclarables(A, [LUE]))]).toEqual([DEMANDE]);
  });

  it("coordonnées masquées (demande pas encore prise) : ni bouton, ni SIRET", async () => {
    h.email = null;
    h.cookie = JSON.stringify({ demandeId: DEMANDE });
    expect(await lirePreremplissage(A, "depuis")).toBeNull();
    expect([...(await lireDeclarables(A, [{ id: DEMANDE, email: null }]))]).toEqual([]);
  });

  it("sans « ?declarer=depuis » ou avec un cookie illisible : rien", async () => {
    h.cookie = JSON.stringify({ siret: "12345678900012", denomination: "X" });
    expect(await lirePreremplissage(A, undefined)).toBeNull();
    h.cookie = "pas du json";
    expect(await lirePreremplissage(A, "depuis")).toBeNull();
  });
});

describe("compte bancaire", () => {
  it("une panne n'est pas une absence", async () => {
    expect(await lireCompteV10(A)).toBeNull();
    h.compte = "panne";
    expect(await lireCompteV10(A)).toBe("panne");
  });
});
