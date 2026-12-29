/** « Apporteurs au CRM » : éteint la page ne change pas ; allumée, des nombres, jamais un nom. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BlocSyncCrm } from "@/components/admin/apporteurs/fiche/BlocSyncCrm";
import { ETAPES_CRM } from "@/lib/commercial-application/etapes-crm";

const d = vi.hoisted(() => ({
  gardePage: vi.fn(),
  calculer: vi.fn(),
  ecartes: vi.fn(),
}));

vi.mock("@/server/auth/garde-page", () => ({ gardePage: d.gardePage }));
vi.mock("@/server/crm-sync/health", () => ({
  getCrmSyncHealth: vi.fn(async () => ({
    enabled: false,
    candidatesEnabled: false,
    guideEnabled: false,
    configured: false,
    backlog: 0,
    backlogThreshold: 100,
    lastSentAt: null,
    sent24h: 0,
    failures24h: 0,
    counts: { gave_up: 0 },
    oldestPendingMinutes: null,
    oldestPendingAt: null,
    reconciliation: { enabled: false, windowDays: 7, since: null, families: [] },
    inbound: { total: 0, last24h: 0, lastAt: null },
    errors: [],
  })),
}));
vi.mock("@/server/crm-sync/table-reseau", () => ({
  lireEtatTableReseau: vi.fn(async () => "presente"),
}));
vi.mock("@/server/crm-sync/suivi-reseau", () => ({ compterSuiviReseau: vi.fn(async () => null) }));
vi.mock("@/server/crm-sync/bilan-etapes", () => ({
  calculerBilanEtapes: d.calculer,
  compterEcartesSousContrat: d.ecartes,
}));
vi.mock("@/server/actions/crm-sync/replay", () => ({ rejouerLigneCrmSyncAction: vi.fn() }));

import SynchroCrmPage from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await SynchroCrmPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "console" }) }),
  );

const bilan = (x: Record<string, unknown> = {}) => ({
  lignes: Object.fromEntries(
    ETAPES_CRM.map((e) => [
      e,
      e === "actif"
        ? { console: 5, aJour: 2, aEnvoyer: 1, refuses: 1, nonEnvoyes: 1 }
        : { console: 0, aJour: 0, aEnvoyer: 0, refuses: 0, nonEnvoyes: 0 },
    ]),
  ),
  motifs: { non_informe: 1, sans_adresse: 0 },
  ignores: 1,
  clotures: 2,
  detailEnvoi: true,
  ...x,
});

const allumer = () => vi.stubEnv("CRM_RESEAU_ETAPES_CONSOLE_ENABLED", "true");

beforeEach(() => {
  vi.clearAllMocks();
  d.gardePage.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
  d.calculer.mockResolvedValue(bilan());
  d.ecartes.mockResolvedValue(3);
});
afterEach(() => vi.unstubAllEnvs());

describe("Synchro CRM — Apporteurs au CRM", () => {
  it("éteint : la page est celle d'avant, rien n'est compté", async () => {
    const avant = await rendre();
    expect(avant).not.toContain("Apporteurs au CRM");
    expect(d.calculer).not.toHaveBeenCalled();
    expect(d.ecartes).not.toHaveBeenCalled();
  });

  it("allumé : les nombres par étape, les motifs et la trace d'effacement", async () => {
    allumer();
    const html = await rendre();
    expect(html).toContain("Apporteurs au CRM");
    expect(html).toContain("Contrat signé, à contresigner");
    expect(html).toContain("pas encore informés 1");
    expect(html).not.toContain("sans adresse 0");
    expect(html).toContain("ignorés par le CRM : 1");
    expect(html).toContain("anciennes fiches à clore au CRM : 2");
    expect(html).toMatch(/trace d&#x27;effacement sur une adresse : <\/span>3/);
    expect(html).toContain("ceux du worker, qui envoie, peuvent différer");
  });

  it.each(["reader", "editor"])("rôle %s : les nombres, sans la trace d'effacement", async (r) => {
    allumer();
    d.gardePage.mockResolvedValue({ autorise: true, role: r, peutEcrire: false });
    const html = await rendre();
    expect(html).toContain("Apporteurs au CRM");
    expect(html).not.toContain("trace d&#x27;effacement");
    expect(d.ecartes).not.toHaveBeenCalled();
  });

  it("lecture en panne : « non disponible », jamais 0", async () => {
    allumer();
    d.calculer.mockRejectedValue(new Error("panne"));
    d.ecartes.mockRejectedValue(new Error("panne"));
    const html = await rendre();
    expect(html).toContain("Comptage non disponible.");
    expect(html).toContain("</span>non disponible");
    expect(html).not.toContain('<table class="w-full border-collapse"><thead');
  });

  it("aucun apporteur ; canal non configuré : à jour, à envoyer et refusés en tirets", async () => {
    allumer();
    const vide = bilan();
    for (const e of ETAPES_CRM)
      vide.lignes[e] = { console: 0, aJour: 0, aEnvoyer: 0, refuses: 0, nonEnvoyes: 0 };
    d.calculer.mockResolvedValue(vide);
    expect(await rendre()).toContain("Aucun apporteur à compter.");
    d.calculer.mockResolvedValue(bilan({ detailEnvoi: false }));
    const html = await rendre();
    expect(html).toContain("ne peuvent");
    // Trois colonnes sur cinq, pour chaque étape, en tableau et en cartes ; jamais « 0 refusé ».
    expect(html.match(/tabular-nums">—</g)).toHaveLength(3 * 2 * ETAPES_CRM.length);
    expect(html).not.toContain("ignorés par le CRM");
    expect(html).not.toContain("à clore au CRM");
  });
});

describe("fiche apporteur — ligne CRM Pro", () => {
  const acquitteLe = new Date("2027-01-12T10:00:00Z");
  it("dit l'étape reçue quand elle est connue, sinon la ligne habituelle", () => {
    expect(
      renderToStaticMarkup(
        <BlocSyncCrm suivi={{ etat: "synchronise", acquitteLe, etape: "Contrat envoyé" }} />,
      ),
    ).toContain("CRM Pro : Contrat envoyé, reçu le 12 janvier 2027");
    expect(
      renderToStaticMarkup(<BlocSyncCrm suivi={{ etat: "synchronise", acquitteLe }} />),
    ).toContain("CRM Pro : synchronisé le 12 janvier 2027");
  });
});
