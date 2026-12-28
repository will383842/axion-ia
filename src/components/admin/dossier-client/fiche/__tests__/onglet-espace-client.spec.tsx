/**
 * Onglet « Espace client » (ADR 0086, lot L5) : le droit précède toute lecture, l'espace fermé garde ses
 * listes et n'offre aucun geste qui envoie un e-mail, les mots restent simples. Les règles des gestes sont
 * prouvées sur Postgres : `tests/integration/emails-manuels/espace-client-console.spec.ts`.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ espace: vi.fn(), rapports: vi.fn(), journal: vi.fn() }));
vi.mock("@/server/espace-client/acces/console", () => ({
  CHOIX_DE_ROLE: [
    { value: "responsable", label: "Responsable" },
    { value: "lecteur", label: "Lecteur" },
  ],
  lireEspaceDeLaFiche: d.espace,
  lireJournalDeLaFiche: d.journal,
}));
vi.mock("@/server/qualiopi/crm/rapports-espace-client", () => ({
  lireRapportsEspaceClient: d.rapports,
}));
vi.mock("@/features/dossier-client/fiche/actions-espace-client", () => ({
  changerAdresseEspaceClientFormAction: "/adresse",
  changerRoleEspaceClientFormAction: "/role",
  couperAccesEspaceClientFormAction: "/couper",
  inviterEspaceClientFormAction: "/inviter",
  renvoyerLienEspaceClientFormAction: "/renvoyer",
  retirerAccesEspaceClientFormAction: "/retirer",
}));

import {
  ADRESSE_RETENUE,
  PHRASE_AVERTISSEMENT,
  PHRASE_DU_REFUS,
  phraseDuDoute,
} from "@/features/dossier-client/fiche/messages-espace-client";
import type { EspaceDeLaFiche } from "@/server/espace-client/acces/console";

import type { ContexteFiche } from "../contexte";
import { ongletEspaceClient } from "../OngletEspaceClient";

const JOUR = new Date("2026-12-20T10:00:00Z");
const OUVERT: EspaceDeLaFiche = {
  etat: "ouvert",
  ficheOuvrable: true,
  aUnResponsable: true,
  membres: [
    {
      id: "m1",
      nom: "Camille Dupré",
      role: "responsable",
      roleLibelle: "Responsable",
      etat: "active",
      inviteLe: JOUR,
      derniereConnexionLe: JOUR,
      email: "camille@exemple.invalid",
      avertissement: null,
    },
    {
      id: "m2",
      nom: "Service comptable",
      role: "facturation",
      roleLibelle: "Facturation",
      etat: "invitee",
      inviteLe: JOUR,
      derniereConnexionLe: null,
      email: "compta@exemple.invalid",
      avertissement: "boite_partagee",
    },
  ],
  retires: [
    {
      id: "m3",
      nom: "Alix Martin",
      roleLibelle: "Lecteur",
      motif: "A quitté l'entreprise",
      retireLe: JOUR,
      derniereConnexionLe: null,
    },
  ],
  aRouvrir: [],
  invitables: [
    { adresseId: "a1", nom: "Noa Petit", email: "noa@exemple.invalid", avertissement: null },
    { adresseId: "a2", nom: "Lou Roy", email: "lou@exemple.invalid", avertissement: null },
  ],
  propose: "a2",
};
const VIDE = { lignes: [], total: 0, borne: false, plafond: 10_000 };
const RAPPORTS = {
  inscriptions: {
    lignes: [
      {
        id: "i1",
        personne: "Sam Leroy",
        sessionId: "s1",
        sessionNumero: "SES-1",
        dateDebut: JOUR,
        raison: "nom d'entreprise identique",
      },
    ],
    total: 24,
    borne: true,
    plafond: 10_000,
  },
  pieces: {
    lignes: [{ id: "f1", genre: "facture", numero: "FAC-1", date: JOUR, raison: "même SIREN" }],
    total: 1,
    borne: false,
    plafond: 10_000,
  },
};

const JOURNAL = [
  {
    id: "j2",
    le: JOUR,
    action: "Accès fermé",
    precision: "Fiche archivée",
    personne: "Alix Martin",
    auteur: "automatique",
  },
  {
    id: "j1",
    le: JOUR,
    action: "Tous les accès coupés",
    precision: null,
    personne: null,
    auteur: "compte supprimé",
  },
];

const rendre = async (plus: Partial<ContexteFiche> = {}): Promise<string> => {
  const e = await ongletEspaceClient({
    clientId: "c1",
    qBase: "/fr/console/qualiopi",
    role: "admin",
    message: null,
    erreur: null,
    sp: {},
    ...plus,
  } as ContexteFiche);
  return e === null ? "" : renderToStaticMarkup(e);
};
const page = (html: string): Document => new DOMParser().parseFromString(html, "text/html");

beforeEach(() => {
  d.espace.mockReset().mockResolvedValue(OUVERT);
  d.rapports.mockReset().mockResolvedValue(RAPPORTS);
  d.journal.mockReset().mockResolvedValue(JOURNAL);
});

describe("onglet Espace client", () => {
  it.each(["responsable_qualite", "secretaire", "editor", "reader"] as const)(
    "rôle « %s » : rien n'est rendu, rien n'est lu",
    async (role) => {
      expect(await rendre({ role })).toBe("");
      expect(d.espace).not.toHaveBeenCalled();
      expect(d.rapports).not.toHaveBeenCalled();
      expect(d.journal).not.toHaveBeenCalled();
    },
  );

  it("ouvert : états, motif, dernière connexion, et tous les gestes", async () => {
    const html = await rendre({ message: "Rôle changé." });
    const doc = page(html);
    const texte = doc.body.textContent ?? "";
    for (const attendu of [
      "Active",
      "Invitée",
      "Dernière connexion le",
      "Jamais connectée",
      "adresse partagée",
      "A quitté l'entreprise",
      "Rôle changé.",
      "Et 23 autres.",
      "il peut en manquer",
    ]) {
      expect(texte.replace(/\s+/g, " ")).toContain(attendu);
    }
    const gestes = new Set([...doc.querySelectorAll("form")].map((f) => f.getAttribute("action")));
    expect([...gestes].sort()).toEqual(
      ["/adresse", "/couper", "/inviter", "/renvoyer", "/retirer", "/role"].sort(),
    );
    // Le plafond de sécurité est écrit, en clair.
    expect(texte.replace(/\s+/g, " ")).toContain("aux 10 000 lignes les plus récentes");
    expect(doc.querySelector('a[href="/fr/console/qualiopi/sessions/s1"]')).not.toBeNull();
    expect(doc.querySelector('a[href="/fr/console/qualiopi/facturation/f1"]')).not.toBeNull();
    expect(doc.querySelector<HTMLInputElement>('[name="confirme"]')?.required).toBe(true);
  });

  it("chaque champ visible a son libellé, chaque bouton son nom", async () => {
    const doc = page(await rendre());
    const champs = [...doc.querySelectorAll("input:not([type=hidden]), select")];
    expect(champs.length).toBeGreaterThan(5);
    for (const c of champs) expect(c.closest("label")?.textContent?.trim()).toBeTruthy();
    for (const b of doc.querySelectorAll("button")) expect(b.textContent?.trim()).toBeTruthy();
    const noms = [...doc.querySelectorAll("details summary")].map((s) => s.textContent);
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("adresse : deux saisies ; la case « j'ai vérifié » n'apparaît qu'avec un sceau, pour SA personne", async () => {
    const [id1, id2] = [1, 2].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [
      string,
      string,
    ];
    const membres = OUVERT.membres.map((m, i) => ({ ...m, id: i === 0 ? id1 : id2 }));
    d.espace.mockResolvedValue({ ...OUVERT, membres });
    const cases = (doc: Document) =>
      [...doc.querySelectorAll('form[action="/adresse"]')].map((f) => [
        f.querySelector('[name="membreId"]')?.getAttribute("value"),
        f.querySelectorAll('input[type="email"][required]').length,
        f.querySelector('[name="verifiee"]') !== null,
        f.closest("details")?.hasAttribute("open"),
      ]);
    const sans = page(await rendre());
    expect(cases(sans)).toEqual([
      [id1, 2, false, false],
      [id2, 2, false, false],
    ]);
    const sceau = `${id2}.1798000000000.${"A".repeat(43)}`;
    const avec = page(await rendre({ sp: { verifier: sceau } }));
    expect(cases(avec)).toEqual([
      [id1, 2, false, false],
      [id2, 2, true, true],
    ]);
    expect(avec.querySelector('[name="confirmation"]')?.getAttribute("value")).toBe(sceau);
    expect(avec.querySelector<HTMLInputElement>('[name="verifiee"]')?.required).toBe(true);
    // Une valeur forgée, ou répétée dans l'adresse de la page, n'affiche rien.
    for (const verifier of ["<b>x</b>", `${id2}.1.x`, [sceau, sceau]]) {
      expect(cases(page(await rendre({ sp: { verifier } as never })))).toEqual(cases(sans));
    }
  });

  it.each([true, false])(
    "accès à rouvrir : visible ; le geste suit l'interrupteur (%s)",
    async (ouvert) => {
      d.espace.mockResolvedValue({
        ...OUVERT,
        etat: ouvert ? "ouvert" : "ferme",
        aRouvrir: [{ id: "m9", nom: "Maud Blanc", roleLibelle: "Responsable" }],
      });
      const doc = page(await rendre());
      expect(doc.body.textContent).toContain("Maud Blanc");
      expect(doc.body.textContent).toContain("sans adresse sur la fiche");
      expect(doc.querySelector('[name="membreId"][value="m9"]') !== null).toBe(ouvert);
      // « rouvrir » n'existe que là : le formulaire d'un accès vivant ne peut pas en rouvrir un.
      const rouvrent = [...doc.querySelectorAll('[name="rouvrir"][value="oui"]')].map((c) =>
        c.closest("form")?.querySelector('[name="membreId"]')?.getAttribute("value"),
      );
      expect(rouvrent).toEqual(ouvert ? ["m9"] : []);
    },
  );

  it("premier Responsable : le contact de facturation est proposé, le rôle ne se choisit pas", async () => {
    d.espace.mockResolvedValue({ ...OUVERT, aUnResponsable: false, membres: [] });
    const doc = page(await rendre());
    expect(doc.body.textContent).toContain("Désigner le Responsable");
    expect(doc.querySelector("option[selected]")?.getAttribute("value")).toBe("a2");
    expect(doc.querySelector('input[name="role"]')?.getAttribute("value")).toBe("responsable");
    expect(doc.querySelector('select[name="role"]')).toBeNull();
  });

  it.each(["ferme", "essai"] as const)(
    "« %s » : phrase claire, listes lisibles, aucun geste qui envoie un e-mail",
    async (etat) => {
      d.espace.mockResolvedValue({ ...OUVERT, etat });
      const doc = page(await rendre());
      expect(doc.body.textContent).toContain("L'espace client est fermé");
      expect(doc.body.textContent).toContain("Camille Dupré");
      expect(doc.body.textContent).toContain("Sam Leroy");
      const gestes = [...doc.querySelectorAll("form")].map((f) => f.getAttribute("action"));
      expect(gestes).not.toContain("/inviter");
      expect(gestes).not.toContain("/renvoyer");
      expect(doc.querySelector('[name="inviter"]')).toBeNull();
      expect(gestes).toContain("/retirer");
      expect(gestes).toContain("/couper");
    },
  );

  it("rapport en panne : dit, et la liste des accès reste", async () => {
    d.rapports.mockRejectedValue(new Error("panne"));
    const texte = page(await rendre()).body.textContent;
    expect(texte).toContain("Lecture impossible");
    expect(texte).toContain("Camille Dupré");
  });

  it("journal : date, geste, personne et auteur ; une fiche particulier le montre aussi", async () => {
    d.espace.mockResolvedValue({ ...OUVERT, ficheOuvrable: false });
    const texte = (page(await rendre()).body.textContent ?? "").replace(/\s+/g, " ");
    expect(d.journal).toHaveBeenCalledWith("c1");
    expect(texte).toContain("Voir les 2 derniers gestes");
    expect(texte).toContain(
      "20/12/2026 à 11:00 : Accès fermé (Fiche archivée), Alix Martin · automatique",
    );
    expect(texte).toContain("Tous les accès coupés · compte supprimé");
  });

  it("un Responsable retiré par un autre membre se voit sans déplier le journal", async () => {
    d.journal.mockResolvedValue([{ ...JOURNAL[0], auteur: "Zoé Petit", aSignaler: true }]);
    const vue = page(await rendre());
    vue.querySelectorAll("details").forEach((x) => x.remove());
    expect((vue.body.textContent ?? "").replace(/\s+/g, " ")).toContain(
      "Responsable retiré par un autre membre : Alix Martin, par Zoé Petit, le 20/12/2026.",
    );
  });

  it("journal vide ou en panne : deux phrases différentes, et la liste des accès reste", async () => {
    d.journal.mockResolvedValue([]);
    expect(page(await rendre()).body.textContent).toContain("Aucun geste enregistré.");
    d.journal.mockRejectedValue(new Error("panne"));
    const texte = page(await rendre()).body.textContent;
    expect(texte).toContain("Lecture impossible");
    expect(texte).not.toContain("Aucun geste enregistré.");
    expect(texte).toContain("Camille Dupré");
  });

  it("mots simples : ni tiret long, ni mot technique, à l'écran comme dans les messages", async () => {
    d.rapports.mockResolvedValue({ inscriptions: VIDE, pieces: VIDE });
    const textes = [
      page(await rendre()).body.textContent ?? "",
      ...Object.values(PHRASE_DU_REFUS),
      ...Object.values(PHRASE_AVERTISSEMENT),
      ADRESSE_RETENUE,
      phraseDuDoute(["autre_fiche", "autre_domaine"]),
    ].join("\n");
    expect(textes).not.toMatch(/—|token|jeton|révoqu|interrupteur|\bmembre/i);
  });
});
