// « Votre page web est en ligne » (#6), fiche F1a : le worker connaît le gabarit, rien ne l'envoie encore.
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "../../../../features/apporteurs-reseau/challenge-textes-interdits";
import { COPY_PAGE_EN_LIGNE } from "../apporteur-page-en-ligne";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "apporteur-page-en-ligne";
const ADRESSE = "https://axion-ia.com/fr/equipe/camille-lyon";
const ESPACE = "https://axion-ia.com/apporteur/dossier/abc/jeton-secret";

const rendre = (payload: Record<string, unknown>) =>
  renderEmailTemplate(NOM as never, "fr", payload);
const plat = (s: string): string => s.replace(/\s+/g, " ");

describe(NOM, () => {
  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });

  it("(a) affiche l'adresse en clair et en lien, avec le bouton « Voir ma page web »", async () => {
    const r = await rendre({ prenom: "Camille", adresse: ADRESSE, lienEspace: ESPACE });
    expect(r.subject).toBe("Votre page web est en ligne sur Axion-IA.com");
    expect(plat(r.text)).toContain("Votre page web est en ligne. La voici : " + ADRESSE);
    expect(r.html).toContain(`href="${ADRESSE}"`);
    expect(r.html).toContain("Voir ma page web");
    expect(plat(r.text)).toContain("Merci de votre confiance, et bienvenue parmi nous.");
  });

  it("2a : QR code et lien utilisables auprès des dirigeants (texte validé)", async () => {
    const t = plat((await rendre({ adresse: ADRESSE, lienEspace: ESPACE })).text);
    expect(t).toContain(
      "Vous pouvez les utiliser si vous le souhaitez, sur votre carte de visite, dans votre signature d'e-mail ou auprès des dirigeants que vous rencontrez.",
    );
  });

  it("liens « Signaler une correction » et « Retirer ma page web » vers l'espace", async () => {
    const r = await rendre({ adresse: ADRESSE, lienEspace: `${ESPACE}/` });
    expect(r.html).toContain(`href="${ESPACE}/aide?sujet=page"`);
    expect(r.html).toContain(`href="${ESPACE}/ma-page/retirer"`);
    expect(r.html).toContain("Signaler une correction");
    expect(r.html).toContain("Retirer ma page web");
  });

  it("sans lienEspace : aucun lien vers l'espace, « depuis votre espace » sans lien", async () => {
    const r = await rendre({ adresse: ADRESSE });
    expect(r.html).not.toContain("/aide?sujet=page");
    expect(r.html).not.toContain("/ma-page/retirer");
    expect(r.html).not.toContain("/apporteur/");
    expect(plat(r.text)).toContain("depuis votre espace, rubrique « Ma page web »");
  });

  it("(b) paragraphe « corrections de forme » seulement si modifieeSurLeFond === true", async () => {
    const motif = "corrections de forme";
    expect(plat((await rendre({ adresse: ADRESSE })).text)).not.toContain(motif);
    expect(plat((await rendre({ adresse: ADRESSE, modifieeSurLeFond: false })).text)).not.toContain(
      motif,
    );
    expect(plat((await rendre({ adresse: ADRESSE, modifieeSurLeFond: "oui" })).text)).not.toContain(
      motif,
    );
    const avec = plat((await rendre({ adresse: ADRESSE, modifieeSurLeFond: true })).text);
    expect(avec).toContain(
      "Avant la mise en ligne, nous avons fait quelques corrections de forme sur votre page, sans en changer le sens. Si quelque chose ne vous convient pas, signalez-le : nous corrigeons.",
    );
  });

  it("(c) paragraphe des demandes selon informationDemandes, jamais de date ni de « jusqu'au »", async () => {
    const base = "Si une entreprise écrit à Axion-IA.com depuis votre page";
    const avec = plat(
      (await rendre({ adresse: ADRESSE, informationDemandes: "avec_avenant" })).text,
    );
    expect(avec).toContain(base);
    expect(avec).toContain(
      "selon l'avenant « Demandes reçues par votre page ». C'est toujours facultatif.",
    );
    expect(avec).not.toMatch(/jusqu'au/);
    const sans = plat(
      (await rendre({ adresse: ADRESSE, informationDemandes: "sans_avenant" })).text,
    );
    expect(sans).toContain(base);
    expect(sans).toContain(
      "comme toute entreprise que vous avez jointe. C'est toujours facultatif.",
    );
    expect(sans).not.toContain("avenant « Demandes");
    for (const v of ["aucune", "inconnue", 3, null, undefined]) {
      const t = plat((await rendre({ adresse: ADRESSE, informationDemandes: v })).text);
      expect(t).not.toContain(base);
    }
  });

  it("(d) une adresse d'un autre hôte n'est jamais un lien", async () => {
    for (const mauvaise of [
      "https://exemple.invalid/fr/equipe/camille-lyon",
      "https://axion-ia.com.evil.test/fr/equipe/x",
      "http://axion-ia.com/fr/equipe/x",
      "javascript:alert(1)",
      "",
    ]) {
      const r = await rendre({ adresse: mauvaise, lienEspace: ESPACE });
      expect(r.html).not.toContain(`href="${mauvaise}"`);
      expect(r.html).not.toContain("Voir ma page web");
      expect(plat(r.text)).toContain("depuis votre espace");
    }
  });

  it("(e) aucune formule interdite, objet et texte, dans chaque cas", async () => {
    const cas: Array<Record<string, unknown>> = [
      { adresse: ADRESSE },
      {
        prenom: "Camille",
        adresse: ADRESSE,
        lienEspace: ESPACE,
        modifieeSurLeFond: true,
        informationDemandes: "avec_avenant",
      },
      { adresse: ADRESSE, informationDemandes: "sans_avenant" },
      { adresse: "https://autre.test/x" },
    ];
    for (const c of cas) {
      const r = await rendre(c);
      // Le pied commun du châssis donne l'adresse de la société (« Grenoble ») : retiré AVANT le contrôle.
      const pied = r.text.indexOf("AXION IA SAS ·");
      expect(pied).toBeGreaterThan(0);
      const corps = r.text.slice(0, pied);
      expect(formulesInterdites(`${r.subject}\n${corps}`)).toEqual([]);
    }
  });

  it("(f) le repli equipe-page-en-ligne, rendu avec la charge de #6 (sans lien), ne porte aucun lien à jeton", async () => {
    const r = await renderEmailTemplate("equipe-page-en-ligne" as never, "fr", {
      prenom: "Camille",
      adresse: ADRESSE,
      modifieeSurLeFond: false,
      informationDemandes: "aucune",
      gabaritRepli: "equipe-page-en-ligne",
      lienEspace: ESPACE,
    });
    expect(r.html).not.toMatch(/href="[^"]*\/retrait\//);
    expect(r.html).not.toMatch(/href="[^"]*\/apporteur\//);
    expect(r.text).not.toContain("jeton-secret");
    expect(plat(r.text)).toContain(
      "Votre page est maintenant en ligne sur le site d'Axion-IA.com.",
    );
  });

  it("règle d'or : nos textes disent « Axion-IA.com », jamais « Axion-IA » seul", () => {
    // Le bloc de signature du châssis n'est pas de nous : on contrôle donc nos propres textes.
    for (const t of Object.values(COPY_PAGE_EN_LIGNE)) {
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
});
