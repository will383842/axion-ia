// @vitest-environment node
/** Espace client (ADR 0086, lot L10) : la liste des personnes, son droit, ses bornes et la revue annuelle. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ membres: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { espaceClientMembre: { findMany: d.membres } } }));

import { empreinteDeLaListe } from "../acces/regles";
import { lirePersonnes, listeARevoir, plusDeDouzeMois } from "../lecture/personnes";

const T = new Date("2026-12-27T12:00:00Z");
const le = (iso: string) => new Date(iso);
const moi = (role = "responsable") =>
  ({ membreId: "a", clientId: "FICHE", role }) as Parameters<typeof lirePersonnes>[0];
const ligne = (id: string, plus: object = {}) => ({
  id,
  role: "lecteur",
  emailHash: `h-${id}`,
  inviteLe: le("2026-06-01T10:00:00Z"),
  derniereConnexionLe: le("2026-12-01T10:00:00Z"),
  listeConfirmeeLe: null,
  contact: { nom: `Personne ${id}` },
  liens: [],
  ...plus,
});

beforeEach(() => d.membres.mockReset());

describe("lirePersonnes", () => {
  it.each(["facturation", "formation_rh", "lecteur"])("%s : `null`, sans requête", async (role) => {
    expect(await lirePersonnes(moi(role), T)).toBeNull();
    expect(d.membres).not.toHaveBeenCalled();
  });

  it("SA fiche, les accès vivants, 200 au plus, et rien de trop dans la sélection", async () => {
    d.membres.mockResolvedValue([ligne("a", { role: "responsable" })]);
    await lirePersonnes(moi(), T);
    expect(d.membres).toHaveBeenCalledTimes(1);
    const { where, take, select } = d.membres.mock.calls[0]![0];
    expect(where).toEqual({ clientId: "FICHE", retireLe: null });
    expect(take).toBe(200);
    expect(Object.keys(select).sort()).toEqual([
      "contact",
      "derniereConnexionLe",
      "emailHash",
      "id",
      "inviteLe",
      "liens",
      "listeConfirmeeLe",
      "role",
    ]);
    expect(select.contact).toEqual({ select: { nom: true } });
    expect(select.liens.select).toEqual({ id: true });
  });

  it("l'adresse invitée ne se lit que pour une invitation en attente", async () => {
    const attente = { derniereConnexionLe: null };
    d.membres
      .mockResolvedValueOnce([
        ligne("a", { role: "responsable" }),
        ligne("b", { ...attente, liens: [{ id: "l" }] }),
        ligne("c", attente),
      ])
      .mockResolvedValueOnce([
        {
          id: "b",
          emailHash: "h-b",
          contact: {
            adresses: [
              { email: "autre@example.org", emailHash: "h-c" },
              { email: "b@example.org", emailHash: "h-b" },
            ],
          },
        },
        { id: "c", emailHash: "h-c", contact: { adresses: [] } },
      ]);
    const lu = await lirePersonnes(moi(), T);
    expect(d.membres.mock.calls[1]![0].where).toEqual({
      id: { in: ["b", "c"] },
      clientId: "FICHE",
      retireLe: null,
    });
    expect(lu?.personnes.map((p) => [p.nom, p.etat, p.vous])).toEqual([
      ["Personne a", "active", true],
      ["b@example.org", "invitee", false],
      ["Personne c", "a_renvoyer", false],
    ]);
    expect(JSON.stringify(lu)).not.toMatch(/autre@|h-[abc]|FICHE/);
  });

  it("un nom provisoire de nos fiches n'est jamais montré", async () => {
    d.membres.mockResolvedValue([ligne("a", { contact: { nom: "Nom à compléter" } })]);
    expect((await lirePersonnes(moi(), T))?.personnes[0]?.nom).toBe("Nom non renseigné");
  });

  it("l'empreinte est celle de la liste lue ; à 200 lignes, la liste se dit tronquée", async () => {
    const lignes = Array.from({ length: 200 }, (_, i) => ligne(`m${i}`));
    d.membres.mockResolvedValueOnce(lignes.slice(1)).mockResolvedValueOnce(lignes);
    const [court, plein] = [await lirePersonnes(moi(), T), await lirePersonnes(moi(), T)];
    expect([court?.tronque, plein?.tronque]).toEqual([false, true]);
    expect(plein?.vue).toBe(empreinteDeLaListe(lignes));
    expect(court?.vue).not.toBe(plein?.vue);
  });

  it("une panne ou un rôle inconnu lève : jamais une liste vide", async () => {
    d.membres.mockRejectedValueOnce(new Error("base"));
    await expect(lirePersonnes(moi(), T)).rejects.toThrow("base");
    d.membres.mockResolvedValueOnce([ligne("a", { role: "administrateur" })]);
    await expect(lirePersonnes(moi(), T)).rejects.toThrow("rôle inconnu");
  });
});

describe("la revue annuelle, au calendrier de Paris", () => {
  it.each([
    ["2025-12-28T12:00Z", "2026-12-27T12:00Z", false],
    ["2025-12-27T12:00Z", "2026-12-27T12:00Z", false],
    ["2025-12-26T12:00Z", "2026-12-27T12:00Z", true],
    // 23 h 30 UTC le 26 : déjà le 27 à Paris, donc pas encore plus de 12 mois.
    ["2025-12-26T23:30Z", "2026-12-27T12:00Z", false],
    ["2025-12-27T12:00Z", "2026-12-27T23:30Z", true],
    ["2028-02-29T12:00Z", "2029-02-28T12:00Z", false],
    ["2028-02-29T12:00Z", "2029-03-01T12:00Z", true],
  ])("depuis %s, le %s : %s", (depuis, maintenant, attendu) => {
    expect(plusDeDouzeMois(le(depuis), le(maintenant))).toBe(attendu);
  });

  const dates = (role: string, inviteLe: string, confirmee?: string) => ({
    role,
    inviteLe: le(inviteLe),
    listeConfirmeeLe: confirmee ? le(confirmee) : null,
  });
  it("la plus récente confirmation d'un Responsable, sinon la plus ancienne invitation", () => {
    const vieux = dates("responsable", "2024-01-01T10:00Z");
    expect(listeARevoir([vieux, dates("lecteur", "2026-12-01T10:00Z")], T)).toBe(true);
    const confirmee = dates("responsable", "2024-01-01T10:00Z", "2026-02-01T10:00Z");
    expect(listeARevoir([vieux, confirmee], T)).toBe(false);
    const ancienne = dates("responsable", "2024-01-01T10:00Z", "2025-02-01T10:00Z");
    expect(listeARevoir([ancienne, confirmee], T)).toBe(false);
    expect(listeARevoir([ancienne], T)).toBe(true);
    // Un ancien Responsable devenu lecteur : sa confirmation ne compte plus.
    expect(listeARevoir([{ ...confirmee, role: "lecteur" }], T)).toBe(true);
    expect(listeARevoir([], T)).toBe(false);
  });
});
