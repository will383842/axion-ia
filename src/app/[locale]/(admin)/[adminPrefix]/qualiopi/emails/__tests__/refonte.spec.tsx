import { readFileSync } from "node:fs";
import { beforeAll, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// S6-SORTIE : composant serveur asynchrone, testé à part ; jsdom ne sait pas le rendre.
vi.mock("@/components/admin/qualiopi/EmailsIssueInconnue", () => ({
  EmailsIssueInconnue: () => null,
}));

import { EmailOutboxItem } from "@/components/admin/qualiopi/EmailOutboxItem";
import { EmailAutomationSettings } from "@/components/admin/qualiopi/EmailAutomationSettings";
import { DroitsPiecesEmails } from "@/components/admin/qualiopi/droits-pieces-emails";

const ok = async () => ({ data: { id: "x", envoye: true } });
const apercuOk = async () => ({ data: { html: "<p>Aperçu</p>" } });

// Cas joués par un administrateur : le droit sur les PDF réservés est accordé.
const commeAdmin = {
  wrapper: ({ children }: { children: React.ReactNode }) => (
    <DroitsPiecesEmails peutOuvrirPdf>{children}</DroitsPiecesEmails>
  ),
};

function item() {
  return render(
    <EmailOutboxItem
      id="e1"
      template="relance-impaye"
      destinataire="paie@client.fr"
      sujet="Rappel de facture"
      clientNom="Société Test"
      creeLe="12/11/2026"
      apercu={[
        { label: "Attention", valeur: "le formateur a répondu" },
        { label: "Facture", valeur: "F-001" },
      ]}
      nbPiecesJointes={2}
      accepteMessagePersonnalise
      approuverAction={ok}
      apercuAction={apercuOk}
      refuserAction={async () => ({ data: { id: "e1" } })}
    />,
  );
}

describe("EmailOutboxItem — refonte visuelle", () => {
  it("affiche les badges, l'aide et aucun <iframe>", () => {
    const { container } = item();
    expect(screen.getByText("Société Test")).toBeTruthy();
    expect(screen.getByText(/En attente depuis le 12\/11\/2026/)).toBeTruthy();
    expect(screen.getByText(/2 pièces jointes/)).toBeTruthy();
    expect(screen.getByText("Message personnalisé (facultatif)")).toBeTruthy();
    expect(screen.getByText(/Attention :/)).toBeTruthy();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("dl")).not.toBeNull();
  });

  it("« Approuver et envoyer » reste désactivé tant que la case n'est pas cochée", async () => {
    item();
    const bouton = screen.getByRole("button", { name: "Approuver et envoyer" });
    expect((bouton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Voir l.e-mail/ }));
    await waitFor(() =>
      expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(false),
    );
    // L'aperçu seul ne suffit pas : la case reste à cocher.
    expect((bouton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect((bouton as HTMLButtonElement).disabled).toBe(false);
  });
});

const props = {
  clients: [{ id: "c1", raisonSociale: "Société Test" }],
  templates: ["relance-impaye"],
  definirAction: async () => ({ data: { id: "r" } }),
  supprimerAction: async () => ({ data: { id: "r" } }),
};

describe("EmailAutomationSettings — refonte visuelle", () => {
  it("liste les règles dans un tableau à 4 colonnes", () => {
    render(
      <EmailAutomationSettings
        {...props}
        reglages={[
          { id: "r1", scope: "global", clientNom: null, template: null, mode: "auto" },
          {
            id: "r2",
            scope: "client",
            clientNom: "Société Test",
            template: "relance-impaye",
            mode: "validation",
          },
        ]}
      />,
    );
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(4);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("Envoi automatique")).toBeTruthy();
    expect(within(table).getByText("Relecture requise")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Retirer la règle/ })).toHaveLength(2);
  });

  it("état vide : message inline, pas de tableau, champ Client toujours rendu", () => {
    render(<EmailAutomationSettings {...props} reglages={[]} />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText(/Aucune règle personnalisée/)).toBeTruthy();
    const client = screen.getByLabelText("Client") as HTMLSelectElement;
    expect(client.disabled).toBe(true);
  });

  it("choisir « Envoi automatique » puis enregistrer ouvre la confirmation", async () => {
    // jsdom n'implémente pas <dialog>.showModal.
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute("open", "");
    };
    render(<EmailAutomationSettings {...props} reglages={[]} />, commeAdmin);
    fireEvent.change(screen.getByLabelText("Mode"), { target: { value: "auto" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la règle" }));
    expect(await screen.findByText(/en envoi AUTOMATIQUE/)).toBeTruthy();
  });
});

// Garde de vocabulaire : aucune chaîne visible ajoutée ne contient les mots réservés.
const INTERDIT = /qualiopi|opco|financement|prise en charge|certification|cpf/i;
// Chaînes déjà présentes sur main (chemins d'import) — ni ajoutées ni retirées.
const LISTE_BLANCHE = new Set([
  "@/components/admin/qualiopi/EmailOutboxItem",
  "@/components/admin/qualiopi/EmailsIssueInconnue",
  "@/components/admin/qualiopi/EmailAutomationSettings",
  // Chemins d'import des droits sur les PDF réservés : jamais affichés.
  "@/components/admin/qualiopi/droits-pieces-emails",
  "@/server/qualiopi/emails/outbox-piece-pdf",
  "@/server/actions/qualiopi/email-outbox",
  "@/components/admin/qualiopi/emails-devis-details",
  "@/server/qualiopi/devis/relance-devis-sans-objet",
]);
const FICHIERS = [
  "src/components/admin/qualiopi/EmailOutboxItem.tsx",
  "src/components/admin/qualiopi/EmailAutomationSettings.tsx",
  "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/emails/page.tsx",
];

function chainesVisibles(src: string): string[] {
  const sansCommentaires = src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  const out: string[] = [];
  for (const m of sansCommentaires.matchAll(/"([^"\n]*)"|`([^`]*)`/g)) out.push(m[1] ?? m[2] ?? "");
  for (const m of sansCommentaires.matchAll(/>([^<>{}\n]+)</g)) out.push(m[1] ?? "");
  return out;
}

describe("garde de vocabulaire des fichiers refondus", () => {
  for (const f of FICHIERS) {
    it(`${f} : aucune chaîne visible ajoutée avec un mot réservé`, () => {
      const fautives = chainesVisibles(readFileSync(f, "utf8")).filter(
        (c) => INTERDIT.test(c) && !LISTE_BLANCHE.has(c),
      );
      expect(fautives).toEqual([]);
    });
  }
});

describe("correctifs après relecture", () => {
  const regle = {
    id: "r1",
    scope: "global" as const,
    clientNom: null,
    template: null,
    mode: "validation" as const,
  };

  it("erreur de « Retirer » visible hors du bloc replié", async () => {
    const { container } = render(
      <EmailAutomationSettings
        {...props}
        reglages={[regle]}
        supprimerAction={async () => ({ error: "Suppression impossible." })}
      />,
      commeAdmin,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Retirer la règle/ }));
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toContain("Suppression impossible.");
    expect(alerte.closest("details")).toBeNull();
    expect(container.contains(alerte)).toBe(true);
  });

  it("pièces jointes : « — non modifiable(s) » avec accord", () => {
    item();
    expect(screen.getByText(/2 pièces jointes — non modifiables/)).toBeTruthy();
  });

  it("pièce jointe unique : singulier", () => {
    render(
      <EmailOutboxItem
        id="e2"
        template="relance-impaye"
        destinataire="a@b.fr"
        sujet="S"
        clientNom={null}
        creeLe="12/11/2026"
        apercu={[]}
        nbPiecesJointes={1}
        accepteMessagePersonnalise={false}
        approuverAction={ok}
        apercuAction={apercuOk}
        refuserAction={async () => ({ data: { id: "e2" } })}
      />,
    );
    expect(screen.getByText(/1 pièce jointe — non modifiable$/)).toBeTruthy();
  });

  it("libellé du mode unifié : « Relecture requise »", () => {
    render(<EmailAutomationSettings {...props} reglages={[]} />);
    expect(screen.getByRole("option", { name: "Relecture requise" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Validation requise" })).toBeNull();
  });

  it("le titre de la carte suit l'objet saisi", () => {
    item();
    fireEvent.change(screen.getByLabelText("Objet"), { target: { value: "Nouvel objet" } });
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Nouvel objet");
  });

  it("état vide des règles : titre court + phrase en description", () => {
    render(<EmailAutomationSettings {...props} reglages={[]} />);
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.getByText("Aucune règle personnalisée")).toBeTruthy();
    expect(screen.getByText(/le comportement par défaut s'applique/)).toBeTruthy();
  });

  it("page : pas de mb-[…] sur AdminBloc, séparateurs sr-only dans le bandeau", () => {
    const src = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/emails/page.tsx",
      "utf8",
    );
    expect(src).not.toMatch(/<AdminBloc(?!Repliable)[^>]*className="mb-/);
    expect(src).not.toMatch(/titre=\{[^}]*\}\s*className="mb-/);
    expect(src).toContain(
      '<span className="sr-only">{i < naturesRetenues.length - 1 ? ", " : "."}</span>',
    );
  });
});

describe("page E-mails à valider — rendu visuel", () => {
  const ligne = (o: Record<string, unknown>) => ({
    id: "x",
    template: "devis-envoi",
    recipient: "a@b.fr",
    sujet: "Votre devis",
    statut: "envoye",
    refuseMotif: null,
    envoyeAt: null,
    refuseAt: null,
    ...o,
  });
  const traites = [
    ligne({
      id: "t1",
      sujet: "Devis AXI-DEV-2026-012 pour vous",
      envoyeAt: new Date("2026-11-18T09:00:00Z"),
    }),
    ligne({
      id: "t2",
      statut: "refuse",
      refuseMotif: "Montant à revoir",
      refuseAt: new Date("2026-11-18T13:30:00Z"),
    }),
    ligne({ id: "t3", statut: "refuse", refuseAt: new Date("2026-11-17T10:00:00Z") }),
  ];

  // Le premier import de la page transforme tout son graphe de modules (près de 10 s à froid, sur une
  // machine chargée) : fait ici, avec son propre délai, et non dans le délai de 5 s de l'essai.
  let enAttente: unknown[] = [];
  let Page: (typeof import("../page"))["default"];

  beforeAll(async () => {
    vi.resetModules();
    vi.doMock("@/auth", () => ({ auth: async () => ({ user: { id: "u" } }) }));
    vi.doMock("@/lib/prisma", () => ({
      prisma: {
        emailOutbox: {
          findMany: async (a: { where: { statut: unknown } }) =>
            typeof a.where.statut === "string" ? enAttente : traites,
        },
        emailAutomationSetting: { findMany: async () => [] },
        client: { findMany: async () => [] },
      },
    }));
    vi.doMock("@/server/relances/reponse-relance-garee", () => ({
      lireReponsesSurRelancesGarees: async () => new Map(),
    }));
    vi.doMock("@/components/admin/qualiopi/emails-devis-details", async (orig) => ({
      ...(await orig<object>()),
      lireDetailsDevis: async () => new Map(),
    }));
    ({ default: Page } = await import("../page"));
  }, 60_000);

  async function rendrePage(attente: unknown[]) {
    enAttente = attente;
    return render(await Page({ params: Promise.resolve({ locale: "fr", adminPrefix: "a" }) }));
  }

  it("tuiles, jours groupés, pastilles, motif, puce du devis, pas d'iframe", async () => {
    const { container } = await rendrePage([]);
    expect(screen.getByText("Rien à relire", { selector: "h2" })).toBeTruthy();
    expect(
      screen.getByText("Envoyés récemment").parentElement?.parentElement?.textContent,
    ).toContain("1");
    expect(
      screen.getByText("Refusés récemment").parentElement?.parentElement?.textContent,
    ).toContain("2");
    // 18 nov (2 e-mails) → un seul titre de jour ; 17 nov → un autre.
    expect(screen.getAllByText(/^Mercredi 18 novembre 2026$/)).toHaveLength(1);
    expect(screen.getAllByText(/^Mardi 17 novembre 2026$/)).toHaveLength(1);
    const refus = container.querySelector('li[data-statut="refuse"]') as HTMLElement;
    expect(
      within(refus).getByText("Refusé").closest(".admin-badge-plein--destructive"),
    ).not.toBeNull();
    expect(refus.querySelector("svg")).not.toBeNull();
    const motif = refus.querySelector("[data-motif]") as HTMLElement;
    expect(motif.textContent).toBe("Motif : Montant à revoir");
    expect(screen.getByText("AXI-DEV-2026-012")).toBeTruthy();
    expect(container.querySelector("iframe")).toBeNull();
  });
});
