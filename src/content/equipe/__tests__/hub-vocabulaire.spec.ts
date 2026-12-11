/** [HUB-1a] Textes du hub `/fr/equipe` : vocabulaire « collaborateur », libellés exacts. */
import { describe, expect, it } from "vitest";
import * as hub from "../hub";

function toutesLesChaines(valeur: unknown, sortie: string[] = []): string[] {
  if (typeof valeur === "string") sortie.push(valeur);
  else if (Array.isArray(valeur)) valeur.forEach((v) => toutesLesChaines(v, sortie));
  else if (valeur && typeof valeur === "object")
    // Les identifiants (`id`) sont des clés de code, inchangées par la fiche : hors texte visible.
    Object.entries(valeur).forEach(([cle, v]) => {
      if (cle !== "id") toutesLesChaines(v, sortie);
    });
  return sortie;
}

describe("hub — vocabulaire public", () => {
  it.each(["apporteur", "commercial", "salarié", "recrut", "freelance"])(
    "aucune constante exportée ne contient « %s »",
    (mot) => {
      const trouvees = toutesLesChaines(Object.values(hub)).filter((t) =>
        t.toLowerCase().includes(mot),
      );
      expect(trouvees).toEqual([]);
    },
  );

  it("décision n° 63 : aucune constante visible ne dit « indépendant » ; le statut tient dans HUB_STATUT_LIGNE", () => {
    const visibles = toutesLesChaines(Object.values(hub)).filter((t) => t !== hub.HUB_STATUT_LIGNE);
    expect(visibles.filter((t) => /ind[ée]pendant/i.test(t))).toEqual([]);
    expect(hub.HUB_STATUT_LIGNE).toBe(
      "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.",
    );
  });

  it("libellés mot pour mot", () => {
    expect(hub.HUB_REJOINDRE_TITRE).toBe("Rejoindre l'équipe d'Axion-IA.com");
    expect(hub.HUB_APPORTEURS_LIEN).toBe("Rejoindre le réseau");
    expect(hub.HUB_REJOINDRE_TEXTE).toBe(
      "Vous connaissez des dirigeants de TPE ou de PME que l'IA pourrait aider ? Des collaboratrices et collaborateurs partout en France font connaître Axion-IA.com ; Axion-IA.com établit le devis et réalise la mission.",
    );
    const faq = Object.fromEntries(hub.HUB_FAQ.map((f) => [f.id, f]));
    expect(faq["apporteur-ou-consultant"]?.question).toBe(
      "Que fait un collaborateur d'Axion-IA.com ?",
    );
    expect(faq["apporteur-ou-consultant"]?.answer).toBe(
      "Il fait connaître Axion-IA.com à un dirigeant ; il ne vend pas, ne négocie pas et ne signe rien au nom d'Axion-IA.com. Axion-IA.com établit le devis et réalise la mission avec ses équipes.",
    );
    expect(faq["rejoindre"]?.answer).toBe(
      "Les offres ouvertes sont sur la page Carrières. Si vous connaissez des dirigeants de TPE ou de PME, vous pouvez aussi rejoindre les collaborateurs d'Axion-IA.com.",
    );
  });

  it("ids de FAQ inchangés, titres de recherche inchangés", () => {
    expect(hub.HUB_FAQ.map((f) => f.id)).toEqual([
      "qui-travaille",
      "qui-a-fonde",
      "partout-en-france",
      "interlocuteurs",
      "apporteur-ou-consultant",
      "rejoindre",
    ]);
    expect(hub.HUB_TITRE).toBe("L'équipe d'Axion-IA.com");
    expect(hub.HUB_META_TITRE).toBe("L’équipe d’Axion-IA.com : le fondateur et les collaborateurs");
    expect(hub.HUB_META_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it("date de mise à jour = jour de la fiche", () => {
    expect(hub.HUB_DATE_MAJ).toBe("2026-12-05");
  });

  it("interlocuteur Axion-IA.com : texte exact, phrases courtes", () => {
    expect(hub.HUB_TRAVAIL_INTRO).toContain(
      "Votre interlocuteur Axion-IA.com est la personne qui répond à votre premier échange et suit votre dossier, toujours la même.",
    );
    expect(hub.HUB_TRAVAIL_INTRO).not.toContain(" ; nous ");
    const faq = hub.HUB_FAQ.find((f) => f.id === "interlocuteurs");
    expect(faq?.answer).toContain(
      "Votre interlocuteur Axion-IA.com : la personne qui répond à votre premier échange et suit votre dossier, toujours la même",
    );
  });

  it("aucun texte du hub ne parle de relais ou de mise en relation", () => {
    const textes = toutesLesChaines(Object.values(hub));
    expect(textes.join("\n")).not.toMatch(
      /relais inutile|sans intermédiaire inutile|met en relation|mettons en relation/i,
    );
  });
});

describe("hub principal : vocabulaire côté clients", () => {
  it("« réseau » seulement dans le libellé de lien ; jamais indépendant ni « Axion-IA » seul", () => {
    const textes = toutesLesChaines(Object.values(hub).filter((v) => typeof v !== "function"));
    const sansLien = textes.filter((x) => x !== hub.HUB_APPORTEURS_LIEN);
    expect(sansLien.filter((x) => /r[ée]seau|ind[ée]pendant/i.test(x))).toEqual([]);
    expect(textes.filter((x) => /Axion-IA(?!\.com)/.test(x))).toEqual([]);
  });
});

describe("F2 : textes communs des hubs par type (maquette v10b)", () => {
  it("« réseau » seulement dans le lien « Rejoindre le réseau » ; jamais apporteur, indépendant, prix", async () => {
    const t = await import("../hub-type");
    const textes = toutesLesChaines(Object.values(t).filter((v) => typeof v !== "function"));
    expect(t.HUB_TYPE_REJOINDRE_LIEN).toBe("Rejoindre le réseau");
    const sansLien = textes.filter((x) => x !== t.HUB_TYPE_REJOINDRE_LIEN);
    expect(sansLien.filter((x) => /r[ée]seau|apporteu|ind[ée]pendant|€/i.test(x))).toEqual([]);
    expect(textes.filter((x) => /Axion-IA(?!\.com)/.test(x))).toEqual([]);
  });
});
