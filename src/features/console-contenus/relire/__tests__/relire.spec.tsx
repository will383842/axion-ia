// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../actions", () => ({
  approuverDepuisConsole: vi.fn(),
  demanderModifsDepuisConsole: vi.fn(),
  publierQuandMemeDepuisConsole: vi.fn(),
  ecarterDepuisConsole: vi.fn(),
  approuverEnForcantDepuisConsole: vi.fn(),
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));
vi.mock("@/components/admin/ui/ConfirmSubmitButton", () => ({
  ConfirmSubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));

import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { MESSAGE_FICHE_DEJA_TRAITEE } from "@/server/actions/content-gen/review-errors";
import { Bloques } from "../Bloques";
import { BandeauMessage, Liste } from "../Liste";
import {
  compterParFamille,
  ecritIlYa,
  estSousSeuil,
  ficheDepuisLigne,
  filtrer,
  lireFiltre,
  niveauNote,
  type LigneBrute,
} from "../donnees";
import {
  detailRefus,
  lireMessage,
  motifLisible,
  refusAfficheSousFiche,
  retenueLisible,
} from "../message";

const MAINTENANT = new Date("2026-12-20T12:00:00Z");

function ligne(id: string, type: string, note: number | null, ville: string | null = null) {
  return {
    id: `job${id}`,
    createdAt: new Date("2026-12-20T09:00:00Z"),
    completedAt: null,
    contentType: type,
    anchorVilleSlug: ville,
    qualityScore: note,
    outputJsonRaw: { title: `Titre ${id}`, bodyHtml: `<p>Corps ${id}</p>` },
    campaign: { name: `Camp ${id}` },
    reviewQueue: { id: `r${id}`, status: "pending" },
  } as LigneBrute;
}

const LIGNES = [
  ligne("1", "pillar_page", 90),
  ligne("2", "landing_ville", 75, "lyon"),
  ligne("3", "blog_from_rss", 50),
];
const FICHES = LIGNES.map(ficheDepuisLigne);

describe("filtres", () => {
  it("compte et filtre par famille", () => {
    expect(compterParFamille(FICHES)).toEqual({ tous: 3, guides: 1, villes: 1, actualites: 1 });
    expect(filtrer(FICHES, "villes").map((f) => f.jobId)).toEqual(["job2"]);
    expect(filtrer(FICHES, "actualites").map((f) => f.jobId)).toEqual(["job3"]);
    expect(filtrer(FICHES, "tous")).toHaveLength(3);
  });
  it("valeur inconnue : tous", () => {
    expect(lireFiltre("nimporte")).toBe("tous");
    expect(lireFiltre(["guides"])).toBe("guides");
  });
});

describe("sans relecture en attente", () => {
  it("« Lire » seulement : ni Approuver, ni consigne, ni Écarter", () => {
    const sans = ficheDepuisLigne({ ...ligne("9", "pillar_page", 40), reviewQueue: null });
    expect(sans.reviewId).toBeNull();
    const liste = renderToStaticMarkup(
      <Liste adminPrefix="px" fiches={[sans]} seuil={60} maintenant={MAINTENANT} peutEcrire />,
    );
    expect(liste).toContain("Lire");
    expect(liste).not.toContain("Approuver");
    expect(liste).not.toContain("Demander des modifications");
    const bloques = renderToStaticMarkup(
      <Bloques adminPrefix="px" fiches={[sans]} seuil={60} maintenant={MAINTENANT} peutEcrire />,
    );
    expect(bloques).toContain("Voir pourquoi");
    expect(bloques).not.toContain("Écarter");
  });
});

describe("ligne « Retenu par la porte qualité »", () => {
  const avec = (errorMessage: string | null) =>
    ficheDepuisLigne({ ...ligne("5", "blog_from_rss", 80), errorMessage } as LigneBrute);
  const rendre = (f: ReturnType<typeof avec>) =>
    renderToStaticMarkup(
      <Liste adminPrefix="px" fiches={[f]} seuil={60} maintenant={MAINTENANT} peutEcrire />,
    ) +
    renderToStaticMarkup(
      <Bloques adminPrefix="px" fiches={[f]} seuil={90} maintenant={MAINTENANT} peutEcrire />,
    );

  it("affiche la cause quand errorMessage commence par porte_", () => {
    const f = avec("porte_a_corriger:B07,B11,B11c");
    expect(f.retenuePorte).toBe(
      "Retenu par la porte qualité : B07 (apport original), B11 (complétude de la page), B11c (réponse sous le H1)",
    );
    const html = rendre(f);
    expect(html).toContain("cc-relire-porte");
    expect(html).toContain(
      "B07 : l&#x27;article n&#x27;apporte pas assez d&#x27;éléments originaux",
    );
    expect(html).toContain("B11c : la réponse doit venir juste sous le titre");
  });
  it("n'affiche rien sans errorMessage ni pour un autre message", () => {
    for (const m of [null, "plan365_auto_x"]) {
      const f = avec(m);
      expect(f.retenuePorte).toBeNull();
      expect(rendre(f)).not.toContain("cc-relire-porte");
    }
  });
  it("une ligne sans le champ (appelant ancien) reste lisible", () => {
    expect(ficheDepuisLigne(ligne("6", "blog_from_rss", 80)).retenuePorte).toBeNull();
  });
});

describe("seuil et note", () => {
  it("sous le seuil = strictement inférieur ; note inconnue = pas bloquée", () => {
    expect(estSousSeuil(69, 70)).toBe(true);
    expect(estSousSeuil(70, 70)).toBe(false);
    expect(estSousSeuil(null, 70)).toBe(false);
    expect(niveauNote(85, 70)).toBe("ok");
    expect(niveauNote(75, 70)).toBe("moy");
  });
  it("« écrit il y a… »", () => {
    expect(ecritIlYa(new Date("2026-12-20T09:00:00Z"), MAINTENANT)).toBe("il y a 3 h");
  });
});

describe("Liste", () => {
  const rendu = (peut: boolean) =>
    renderToStaticMarkup(
      <Liste
        adminPrefix="px"
        fiches={FICHES}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire={peut}
      />,
    );

  it("une ligne par fiche, lien « Lire » vers la fiche j-<jobId>, note en chiffres", () => {
    const html = rendu(true);
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html).toContain('href="/fr/px/contenus/article/j-job1"');
    expect(html).toContain("90<span");
    expect(html).not.toContain("Note 90/100");
    expect(html).toContain("Camp 1");
  });

  it("« Demander des modifications » : consigne obligatoire, caché sans peutEcrire", () => {
    expect(rendu(true)).toMatch(/name="consigne"[^>]*required|required[^>]*name="consigne"/);
    expect(rendu(false)).not.toContain("Demander des modifications");
  });

  it("boutons « Approuver » cachés sans peutEcrire, « Lire » reste", () => {
    const html = rendu(false);
    expect(html).not.toContain("Approuver");
    expect(html).toContain("Lire");
  });

  it("« Écarter » sur une fiche non bloquée, dans le même panneau que la consigne", () => {
    const html = rendu(true);
    // Un seul panneau par menu : deux formulaires posés directement se recouvraient.
    expect(html.match(/<div class="cc-fenetre">/g)).toHaveLength(3);
    expect(html.match(/name="motif"/g)).toHaveLength(3);
    expect(rendu(false)).not.toContain("Écarter");
  });

  it("l'empreinte envoyée est celle du texte affiché", () => {
    const html = rendu(true);
    const attendue = empreinteSortie(LIGNES[0]?.outputJsonRaw);
    expect(attendue).toMatch(/^[0-9a-f]{64}$/);
    expect(html).toContain(`name="empreinteTexte" value="${attendue}"`);
    expect(html).toContain('name="id" value="r1"');
  });
});

describe("Bloques : « Approuver quand même » (C52)", () => {
  it("raison sur place (un dépli, aucun nouvel onglet) et bouton pour qui peut écrire", () => {
    const html = renderToStaticMarkup(
      <Bloques
        adminPrefix="px"
        fiches={[FICHES[2]!]}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire
      />,
    );
    expect(html).toContain("Approuver quand même");
    expect(html).toContain("Oui, approuver et publier");
    expect(html).toMatch(/<textarea[^>]*name="motifForcage"[^>]*required[^>]*minLength="10"/i);
    expect(html).toContain("est sous le seuil de 60/100");
    expect(html).not.toContain("_blank");
  });
  it("lecture seule : pas de bouton", () => {
    const html = renderToStaticMarkup(
      <Bloques
        adminPrefix="px"
        fiches={[FICHES[2]!]}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire={false}
      />,
    );
    expect(html).not.toContain("Approuver quand même");
  });
});

describe("Bloques", () => {
  const rendu = (peut: boolean) =>
    renderToStaticMarkup(
      <Bloques
        adminPrefix="px"
        fiches={[FICHES[2]!]}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire={peut}
      />,
    );
  it("section #bloques, « Voir pourquoi », « Écarter » avec motif obligatoire", () => {
    const html = rendu(true);
    expect(html).toContain('id="bloques"');
    expect(html).toContain("Voir pourquoi");
    expect(html).toContain("Écarter");
    expect(html).toMatch(/name="motif"[^>]*required|required[^>]*name="motif"/);
    expect(html).not.toMatch(/>Approuver</);
  });
  it("« Écarter » caché sans peutEcrire", () => {
    const html = rendu(false);
    expect(html).not.toContain("Écarter");
    expect(html).toContain("Voir pourquoi");
  });
});

describe("message de retour", () => {
  it("rend tel quel le message « fiche déjà traitée »", () => {
    const m = lireMessage(JSON.stringify({ ok: false, message: MESSAGE_FICHE_DEJA_TRAITEE }));
    expect(m).toEqual({ ok: false, message: MESSAGE_FICHE_DEJA_TRAITEE });
    const html = renderToStaticMarkup(<BandeauMessage message={m!} />);
    expect(html).toContain(MESSAGE_FICHE_DEJA_TRAITEE);
    expect(html).toContain('role="alert"');
  });
  it("cookie illisible : ignoré", () => {
    expect(lireMessage("{pas du json")).toBeNull();
    expect(lireMessage(undefined)).toBeNull();
  });
});

describe("refus visible sous la fiche concernée (C39)", () => {
  const refus = {
    ok: false,
    id: "r1",
    message: "Retenue par la porte qualité : B07, B11c. B07 (apport original) : détail. Corrigez.",
  };
  const f1 = ficheDepuisLigne(ligne("1", "pillar_page", 80));
  const f2 = ficheDepuisLigne(ligne("2", "pillar_page", 80));
  const html = renderToStaticMarkup(
    <Liste
      adminPrefix="px"
      fiches={[f1, f2]}
      seuil={60}
      maintenant={MAINTENANT}
      peutEcrire
      message={refus}
    />,
  );

  it("lireMessage garde l'id et reste compatible sans id", () => {
    expect(lireMessage(JSON.stringify(refus))?.id).toBe("r1");
    expect(lireMessage(JSON.stringify({ ok: false, message: "x" }))).toEqual({
      ok: false,
      message: "x",
    });
  });
  it("le message apparaît une seule fois, dans la fiche r1, avec role=alert", () => {
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    const [avant, apres] = html.split('id="fiche-r2"');
    expect(avant).toContain('id="fiche-r1"');
    expect(avant).toContain('role="alert"');
    expect(apres).not.toContain('role="alert"');
  });
  it("le motif est en français simple", () => {
    expect(html).toContain(
      "B07 : l&#x27;article n&#x27;apporte pas assez d&#x27;éléments originaux",
    );
    expect(html).toContain("B11c : la réponse doit venir juste sous le titre");
    expect(motifLisible("Autre refus")).toBe("Autre refus");
  });
  it("un succès ou un autre id n'affiche rien sous les fiches", () => {
    const h = renderToStaticMarkup(
      <Liste
        adminPrefix="px"
        fiches={[f1]}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire
        message={{ ok: true, message: "ok", id: "r1" }}
      />,
    );
    expect(h).not.toContain('role="alert"');
  });
});

describe("C50 : un refus de fond s'affiche, jamais de « Publier quand même »", () => {
  const retenue = (code: string) => ({
    ...ligne("9", "blog_from_rss", 90),
    errorMessage: code,
  });
  const html = (code: string, peutEcrire = true) =>
    renderToStaticMarkup(
      <Liste
        adminPrefix="adm"
        fiches={[ficheDepuisLigne(retenue(code))]}
        seuil={75}
        maintenant={MAINTENANT}
        peutEcrire={peutEcrire}
      />,
    );

  it("retenue de FOND (B03) : la ligne est gardée, son motif se lit, aucun bouton de contournement", () => {
    const h = html("porte_bloque:B03");
    expect(h).toContain("cc-relire-porte");
    expect(h).toMatch(/prix|fait/i);
    expect(h).not.toContain("Publier quand même");
    // Pas de dérogation hors super_admin ; le champ `motif` présent est celui de « Écarter ».
    expect(h).not.toContain('name="derogation"');
  });
  it("aucune ligne, avec ou sans droit d'écrire, n'offre « Publier quand même »", () => {
    for (const peutEcrire of [true, false]) {
      expect(html("porte_a_corriger:B07,B11", peutEcrire)).not.toContain("Publier quand même");
    }
    expect(
      renderToStaticMarkup(
        <Liste adminPrefix="adm" fiches={FICHES} seuil={75} maintenant={MAINTENANT} peutEcrire />,
      ),
    ).not.toContain("Publier quand même");
  });
});

describe("refus lisible : codes inconnus, détail, un seul bandeau (C39r)", () => {
  const brut =
    "Retenue par la porte qualité : B07, B99. B07 (apport original) : trop court. Corrigez le texte (bouton « Demander des modifications ») puis approuvez de nouveau.";
  const f1 = ficheDepuisLigne(ligne("1", "pillar_page", 80));
  it("garde un code inconnu et le libellé du connu", () => {
    const t = motifLisible(brut);
    expect(t).toContain("B99");
    expect(t).toContain("B07 : l'article n'apporte pas assez d'éléments originaux");
    expect(t).not.toContain("menu «");
    expect(t).toContain("Plus d'actions");
  });
  it("retenueLisible garde aussi les codes inconnus", () => {
    const t = retenueLisible("Retenu par la porte qualité : B07 (apport original), B99");
    expect(t).toContain("B99");
    expect(t).toContain("B07 : l'article");
  });
  it("detailRefus rend la raison sans la consigne finale", () => {
    expect(detailRefus(brut)).toBe("B07 (apport original) : trop court.");
    expect(detailRefus("Autre")).toBeNull();
  });
  it("le détail est dans un <details> sous l'alerte de la fiche", () => {
    const h = renderToStaticMarkup(
      <Liste
        adminPrefix="px"
        fiches={[f1]}
        seuil={60}
        maintenant={MAINTENANT}
        peutEcrire
        message={{ ok: false, id: "r1", message: brut }}
      />,
    );
    expect(h).toContain("<summary>Détail</summary>");
    expect(h).toContain("trop court.");
    expect(h).toContain('tabindex="-1"');
  });
  it("un seul role=alert : le bandeau du haut est omis si la fiche est affichée", () => {
    const m = { ok: false, id: "r1", message: brut };
    expect(refusAfficheSousFiche(m, [f1])).toBe(true);
    expect(refusAfficheSousFiche(m, [])).toBe(false);
    expect(refusAfficheSousFiche({ ...m, id: "zz" }, [f1])).toBe(false);
    expect(refusAfficheSousFiche({ ok: true, message: "ok", id: "r1" }, [f1])).toBe(false);
    expect(refusAfficheSousFiche({ ok: false, message: "x" }, [f1])).toBe(false);
  });
  it("Bloques affiche le refus de sa fiche", () => {
    const h = renderToStaticMarkup(
      <Bloques
        adminPrefix="px"
        fiches={[f1]}
        seuil={90}
        maintenant={MAINTENANT}
        peutEcrire
        message={{ ok: false, id: "r1", message: brut }}
      />,
    );
    expect(h.match(/role="alert"/g)).toHaveLength(1);
    expect(h).toContain('id="fiche-r1"');
  });
});
