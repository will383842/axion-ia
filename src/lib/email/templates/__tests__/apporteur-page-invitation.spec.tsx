// B3a1 : le worker connaît l'e-mail « Votre page sur le site » (invitation, rappels, accord à renouveler).
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { apporteurPageInvitationSubject, COPY_PAGE_INVITATION } from "../apporteur-page-invitation";
import { EMAIL_LEGAL } from "../../legal-footer";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const NOM = "apporteur-page-invitation";
const ESPACE = "https://axion-ia.com/apporteur/dossier/abc123/";
const EXEMPLE = "https://axion-ia.com/fr/equipe/exemple";

const rendre = (payload: Record<string, unknown>) =>
  renderEmailTemplate(NOM as never, "fr", payload);
const plat = (s: string) => s.replace(/\s+/g, " ");

const CAS = [
  {
    nom: "#1 invitation",
    payload: { prenom: "Camille", variante: "invitation", rappel: 0 },
    objet: "Votre page sur Axion-IA.com : on la prépare ensemble ?",
    corps: [
      "Bonjour Camille,",
      "Votre contrat est signé des deux côtés, et nous sommes heureux de vous compter parmi les collaborateurs et collaboratrices d'Axion-IA.com.",
      "Si vous le souhaitez, vous pouvez dès maintenant créer votre page sur le site : votre photo, votre parcours, les secteurs que vous connaissez, et deux boutons pour que les dirigeants écrivent à Axion-IA.com ou réservent un appel. Une page, c'est plus de visibilité auprès des dirigeants, donc plus d'occasions de recevoir des demandes, et de là, plus de commissions. Nous ne promettons aucun résultat, mais une personne que l'on voit et que l'on comprend est plus facile à contacter.",
      "Comptez une vingtaine de minutes.",
      "Vous pourrez la retirer à tout moment.",
      "Créer ma page",
      "Cette page est facultative : ne pas la demander n'a aucune conséquence, ni sur votre contrat, ni sur vos commissions. Si vous n'en voulez pas, dites-le en un clic depuis le même écran (« Je ne souhaite pas de page ») : nous ne vous en reparlerons plus.",
    ],
    exemple: true,
  },
  {
    nom: "#2 rappel 1",
    payload: { prenom: "Camille", variante: "invitation", rappel: 1 },
    objet: "Votre page sur le site, si vous le souhaitez toujours",
    corps: [
      "Il y a quelques jours, nous vous avons proposé une page à votre prénom sur le site d'Axion-IA.com. Nous vous en reparlons une fois, simplement au cas où notre message vous aurait échappé.",
      "Cette page reste facultative, et ne pas la demander n'a aucune conséquence.",
      "Créer ma page",
      "Si vous ne souhaitez pas de page, dites-le en un clic depuis le même écran : nous ne vous en reparlerons plus.",
    ],
    exemple: true,
  },
  {
    nom: "#2 rappel 2",
    payload: { prenom: "Camille", variante: "invitation", rappel: 2 },
    objet: "Votre page sur le site : notre dernier message à ce sujet",
    corps: [
      "C'est notre dernier message au sujet de votre page sur le site d'Axion-IA.com. Si vous la souhaitez un jour, elle reste possible depuis votre espace, rubrique « Ma page », sans limite de date.",
      "Elle est facultative : ne pas la demander n'a aucune conséquence.",
      "Ouvrir Ma page",
    ],
    exemple: true,
  },
  {
    nom: "#5 accord à renouveler",
    payload: { prenom: "Camille", variante: "accord_v2", rappel: 2 },
    objet: "Votre page sur le site : un nouvel accord, si vous le souhaitez",
    corps: [
      "Merci pour les réponses de votre page. Avant de la mettre en ligne, nous avons fait évoluer les pages et l'accord qui les accompagne : votre page est présentée dans la rubrique « Collaborateurs », votre photo porte un petit logo Axion-IA.com, et votre page peut être présentée sur les réseaux sociaux d'Axion-IA.com.",
      "Nous ne publions rien sans votre nouvel accord. Vos réponses sont gardées. Quelques questions nouvelles complètent la page ; vous la voyez ensuite telle qu'elle sera publiée, avant de l'envoyer.",
      "Cette page reste facultative. Si vous ne la souhaitez plus, dites-le en un clic depuis le même écran.",
      "Revoir ma page",
    ],
    exemple: false,
  },
] as const;

describe(NOM, () => {
  it("est connu du worker", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
  });

  describe.each(CAS)("$nom", ({ payload, objet, corps, exemple }) => {
    it("(a) rend l'objet et le corps du texte validé", async () => {
      const r = await rendre({ ...payload, lienEspace: ESPACE });
      const t = plat(r.text);
      expect(r.subject).toBe(objet);
      for (const morceau of corps) expect(t).toContain(morceau);
    });

    it("(b) dit « facultative »", async () => {
      const t = plat((await rendre({ ...payload, lienEspace: ESPACE })).text);
      expect(t).toContain("facultative");
      if (payload.variante === "invitation") expect(t).toContain("aucune conséquence");
    });

    it("(c) le bouton pointe vers …/ma-page", async () => {
      const r = await rendre({ ...payload, lienEspace: ESPACE });
      expect(r.html).toContain('href="https://axion-ia.com/apporteur/dossier/abc123/ma-page"');
    });

    it("(d) sans lienEspace : aucun lien vers /apporteur/ et aucun bouton", async () => {
      const r = await rendre(payload);
      expect(r.html).not.toMatch(/href="[^"]*\/apporteur\//);
      expect(plat(r.text)).toContain(
        "Ouvrez votre espace depuis le dernier e-mail que nous vous avons envoyé, rubrique « Ma page ».",
      );
    });

    it("(f) formulesInterdites est vide sur l'objet et sur le texte", async () => {
      const r = await rendre({ ...payload, lienEspace: ESPACE, lienExemple: EXEMPLE });
      expect(formulesInterdites(r.subject)).toEqual([]);
      // L'adresse du siège (pied légal) est la seule occurrence admise de « Grenoble ».
      expect(formulesInterdites(r.text.replaceAll(EMAIL_LEGAL.address, ""))).toEqual([]);
    });

    it("lien d'exemple : seulement si la charge le porte, et jamais dans #5", async () => {
      const sans = await rendre({ ...payload, lienEspace: ESPACE });
      expect(plat(sans.text)).not.toContain("Voir un exemple de page");
      const avec = await rendre({ ...payload, lienEspace: ESPACE, lienExemple: EXEMPLE });
      const t = plat(avec.text);
      if (exemple) {
        expect(t).toContain("Pour voir à quoi ressemble une page :");
        expect(t).toContain("Voir un exemple de page");
        expect(avec.html).toContain(`href="${EXEMPLE}"`);
      } else {
        expect(t).not.toContain("Voir un exemple de page");
      }
    });
  });

  it("(e) valeurs inconnues → rendu « invitation » simple", async () => {
    const ref = await rendre({ prenom: "Camille", lienEspace: ESPACE });
    for (const p of [
      { rappel: 7 },
      { rappel: "x" },
      { variante: "inconnue" },
      { variante: "inconnue", rappel: 2 },
    ]) {
      const r = await rendre({ prenom: "Camille", lienEspace: ESPACE, ...p });
      if ("variante" in p && p.rappel === 2) {
        // variante inconnue + rappel 2 valide : le rappel garde son sens
        expect(r.subject).toBe(apporteurPageInvitationSubject("fr", { rappel: 2 }));
      } else {
        expect(r.subject).toBe(COPY_PAGE_INVITATION.invitation.subject);
        expect(plat(r.text)).toBe(plat(ref.text));
      }
    }
    expect(apporteurPageInvitationSubject("fr", { rappel: 7 as never })).toBe(
      COPY_PAGE_INVITATION.invitation.subject,
    );
  });

  it("ne porte que le prénom (jamais un nom de famille)", async () => {
    const t = (await rendre({ prenom: "Camille Durand", lienEspace: ESPACE })).text;
    expect(t).toContain("Camille");
    expect(t).not.toContain("Durand");
  });

  describe("bloc « Optimisez votre photo » (rang 0 seulement)", () => {
    const PROMPT =
      "Améliore cette photo de profil professionnelle : garde mon visage et mes traits STRICTEMENT identiques, ne change ni mes traits ni mon âge ; tenue professionnelle indispensable (veste ou chemise), fond neutre et lumineux, cadrage buste, lumière douce, rendu naturel.";

    it("porte le prompt ChatGPT mot pour mot, entre guillemets français", async () => {
      const t = plat(
        (await rendre({ prenom: "Camille", variante: "invitation", rappel: 0, lienEspace: ESPACE }))
          .text,
      );
      expect(t).toContain("Optimisez votre photo");
      expect(t).toContain(`« ${PROMPT} »`);
      expect(t).toContain("vous pouvez l'améliorer gratuitement avec ChatGPT");
      expect(t).toContain("Si vous préférez garder votre photo d'origine, c'est tout aussi bien.");
    });

    it("ni dans les rappels, ni dans l'accord à renouveler", async () => {
      for (const p of [
        { variante: "invitation", rappel: 1 },
        { variante: "invitation", rappel: 2 },
        { variante: "accord_v2", rappel: 0 },
      ]) {
        const t = plat((await rendre({ prenom: "Camille", ...p, lienEspace: ESPACE })).text);
        expect(t).not.toContain("Optimisez votre photo");
      }
    });

    it("aucun point d'exclamation, jamais « indépendant », « Axion-IA » toujours suivi de .com", async () => {
      const r = await rendre({ prenom: "Camille", rappel: 0, lienEspace: ESPACE });
      expect(r.subject).not.toContain("!");
      const rang0 =
        JSON.stringify(COPY_PAGE_INVITATION.invitation) +
        JSON.stringify(COPY_PAGE_INVITATION.photo);
      expect(rang0).not.toContain("!");
      expect(rang0.toLowerCase()).not.toContain("indépendant");
      expect(rang0).not.toMatch(/Axion-IA(?!\.com)/);
      expect(r.subject).toMatch(/Axion-IA\.com/);
    });
  });
});
