/**
 * Écrans de l'espace client entreprise (composants purs, aucune route) : chaque état se rend, rien d'interdit n'est
 * écrit, aucun chiffre ni nom sous 5 personnes, et chaque rôle ne voit que ce que l'ADR 0086 lui ouvre.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Compte } from "@/components/espace-client/v2027/Compte";
import { Documents, PHRASE_LIEN_ENVOYE } from "@/components/espace-client/v2027/Documents";
import {
  BORNES_PRESENCE,
  BORNES_SATISFACTION,
  PHRASE_MASQUEE,
  SEUIL_AFFICHAGE,
  valeurAffichable,
  type RestitutionSession,
} from "@/components/espace-client/v2027/Restitution";
import {
  LIBELLE_ROLE,
  MAX_AFFICHES,
  ROLES,
  type RoleEspace,
} from "@/components/espace-client/v2027/types";

import { doublons, feuillesDe } from "../refonte/outils/eteint-allume";
import { cadre, ETATS, formationTerminee, sessionRealisee } from "./jeu-visuel";

const RACINE = resolve(__dirname, "../../..");
const DOSSIER = "src/components/espace-client/v2027";
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const rendre = (n: ReactElement) => renderToStaticMarkup(n);
const corps = (n: ReactElement) => rendre(n).replace(/<style\b[\s\S]*?<\/style>/g, "");
/** Le texte et les attributs lus (libellés), sans balises. */
const lu = (n: ReactElement) =>
  corps(n)
    .replace(/aria-label="([^"]*)"/g, ">$1<")
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&#x27;", "'");
const etat = (cle: string): ReactElement => {
  const e = ETATS[cle];
  if (!e) throw new Error(`état inconnu : ${cle}`);
  return e;
};

const FICHIERS = readdirSync(resolve(RACINE, DOSSIER)).filter((f) => /\.tsx?$/.test(f));

describe("chaque état", () => {
  it("les quatre pages sont couvertes", () => {
    const pages = new Set(Object.keys(ETATS).map((k) => k.split("-")[0]));
    expect([...pages].sort()).toEqual(["accueil", "compte", "documents", "prestation"]);
    expect(Object.keys(ETATS).length).toBeGreaterThanOrEqual(30);
  });

  it.each(Object.keys(ETATS))(
    "%s : un H1, pas de <main>, une feuille de chaque, un menu",
    (cle) => {
      const html = corps(etat(cle));
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).not.toMatch(/<main\b/);
      const feuilles = feuillesDe(rendre(etat(cle)));
      expect(feuilles).toContain("/refonte/pages/espace-client.css");
      expect(doublons(feuilles)).toEqual([]);
      // En-tête et onglets : la même entrée est marquée dans les deux.
      expect(html.match(/class="(?:ni|tb)"[^>]*aria-current="(?:page|true)"/g)).toHaveLength(2);
    },
  );

  it.each(Object.keys(ETATS))("%s : aucun mot, signe ni avancement interdit", (cle) => {
    // « N° » n'est jamais écrit sans son numéro.
    const texte = lu(etat(cle));
    expect(texte).not.toMatch(/N°\u00a0\s/);
    // Une seule exception, exacte : le « certificat de réalisation » est un type de pièce servi.
    expect(texte.replace(/certificats? de réalisation/gi, "")).not.toMatch(
      /garanti|offert|certifi|qualiopi|diagnostic ia|abonnement|jours ouvrés|bras droit/i,
    );
    expect(texte).not.toMatch(/attestation/i);
    expect(texte).not.toMatch(/[\u2014\uFE0F\p{Emoji_Presentation}]/u);
    // Hors V1 : signer, prendre rendez-vous ou envoyer une liste depuis l'espace.
    expect(texte).not.toMatch(/Lire et signer|Demander un rendez-vous|Confirmer la liste|Collègue/);
    expect(texte).not.toContain("undefined");
  });

  it.each(Object.keys(ETATS))(
    "%s : tout lien et tout bouton a un nom, tout champ un libellé",
    (cle) => {
      const html = corps(etat(cle));
      for (const m of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
        const nom = /aria-label="[^"]+"/.test(m[2]!) || m[3]!.replace(/<[^>]*>/g, "").trim() !== "";
        expect(nom, m[0]).toBe(true);
      }
      for (const m of html.matchAll(/<input\b([^>]*)>/g)) {
        const id = /\bid="([^"]+)"/.exec(m[1]!)?.[1];
        const nomme = id ? html.includes(`for="${id}"`) : /type="radio"/.test(m[1]!);
        expect(nomme, m[0]).toBe(true);
      }
    },
  );
});

describe("seuil de 5 personnes", () => {
  const seule = (p: Partial<RestitutionSession>, plus: object = {}) =>
    lu(formationTerminee({ restitutions: [sessionRealisee(p)], ...plus }));
  const avec = (effectif: number, plus: object = {}) =>
    seule(
      { tauxPresence: { effectif, valeur: 62 }, satisfactionSur5: { effectif, valeur: 2.8 } },
      plus,
    );

  it.each([0, 1, 2, 3, 4, Number.NaN])("%s personne(s) : aucun chiffre, la phrase", (n) => {
    const texte = avec(n);
    expect(texte).toContain("Formation réalisée");
    expect(texte).toContain(PHRASE_MASQUEE);
    expect(texte).not.toMatch(/2,8|2\.8|62|%|sur 5/);
  });

  it("à partir de 5 : les deux moyennes, jamais l'effectif", () => {
    const texte = avec(5);
    expect(texte).toMatch(/Formation réalisée\s+62\u00a0% de présence en moyenne/);
    expect(texte).toMatch(/2,8\s+sur 5 en moyenne/);
    expect(texte).not.toContain(PHRASE_MASQUEE);
    expect(avec(17)).not.toMatch(/\b17\b/);
  });

  it("à la borne : « ou plus », « ou moins », jamais un résultat parfait", () => {
    const de = (taux: number, note: number) =>
      seule({
        tauxPresence: { effectif: 6, valeur: taux },
        satisfactionSur5: { effectif: 6, valeur: note },
      });
    // 100 et 5 ne peuvent pas être en base : s'ils arrivaient, l'écran ne les dirait pas.
    for (const haut of [de(95, 4.8), de(100, 5)]) {
      expect(haut).toMatch(/95\u00a0% ou plus de présence en moyenne/);
      expect(haut).toMatch(/4,8 ou plus\s+sur 5 en moyenne/);
      expect(haut).not.toMatch(/100|5,0/);
    }
    expect(de(5, 1.2)).toMatch(/ 5\u00a0% ou moins de présence.*1,2 ou moins/s);
    expect(de(94, 4.7)).not.toMatch(/ou plus|ou moins/);
  });

  it("deux sessions : leurs dates et leurs chiffres ; une seule : pas de dates en double", () => {
    const deux = lu(etat("prestation-formation-deux-sessions"));
    const bloc = deux.slice(deux.indexOf("En résumé"));
    expect(bloc).toMatch(/95\u00a0% ou plus.*Du 8 au 9 février 2027/s);
    expect(bloc.match(/Formation réalisée/g)).toHaveLength(2);
    const une = seule({ dates: "DATES-DE-LA-SESSION" });
    expect(une).not.toContain("DATES-DE-LA-SESSION");
  });

  it("un nom de participant glissé par erreur dans les données n'est jamais rendu", () => {
    const participants = [{ nom: "NOM-INTERDIT", email: "interdit@example.org", tauxPct: 12 }];
    expect(avec(4, { participants, inscrits: participants })).not.toMatch(/INTERDIT|interdit@/);
    const dansLaSession = seule({ participants, tauxPresence: null, tauxPct: 73 } as object);
    expect(dansLaSession).not.toMatch(/INTERDIT|interdit@|73/);
  });

  it("une mesure absente est masquée, une satisfaction pas encore publiée n'est pas annoncée", () => {
    expect(valeurAffichable(null)).toBeNull();
    const texte = seule({ tauxPresence: null, satisfactionSur5: undefined });
    expect(texte).toContain("Formation réalisée");
    expect(texte).not.toMatch(/Satisfaction|%/);
  });

  it("rien avant la fin de la formation, rien pour la facturation, rien pour un coaching", () => {
    expect(lu(formationTerminee())).toContain("En résumé");
    expect(lu(formationTerminee({ statut: "en_cours" }))).not.toContain("En résumé");
    expect(lu(formationTerminee({ cadre: cadre("facturation") }))).not.toContain("En résumé");
    expect(lu(formationTerminee({ type: "coaching" }))).not.toContain("En résumé");
  });
});

describe("coaching : aucun avancement", () => {
  it.each(["accueil-terminees", "prestation-coaching"])("%s", (cle) => {
    expect(corps(etat(cle))).not.toContain("SEANCE-INTERDITE");
  });
});

describe("ce que chaque rôle voit", () => {
  const AUTRES = ROLES.filter((r) => r !== "responsable");
  const compte = etat("compte-retirer") as ReactElement<Parameters<typeof Compte>[0]>;
  const partis = etat("documents-contact-parti") as ReactElement<Parameters<typeof Documents>[0]>;
  const aSigner = etat("documents-a-signer") as ReactElement<Parameters<typeof Documents>[0]>;

  it("le Responsable voit les personnes, leur dernière connexion, l'invitation et le retrait", () => {
    const texte = lu(<Compte {...compte.props} />);
    for (const t of ["Prénom2 N.", "Dernière connexion", "Inviter un collègue", "Retirer"]) {
      expect(texte).toContain(t);
    }
  });

  it.each(AUTRES)("%s : ni la liste, ni la feuille, ni la confirmation", (role: RoleEspace) => {
    const texte = lu(
      <Compte
        {...compte.props}
        cadre={cadre(role)}
        confirmation={{ genre: "retrait", nom: "Prénom2 N." }}
        avis={{ ton: "err", titre: "AVIS-RESERVE" }}
        actionRevue={<button type="submit">La liste est à jour</button>}
      />,
    );
    expect(texte).not.toMatch(/Prénom2|prenom3@|Dernière connexion|Inviter un collègue|Garder/);
    expect(texte).not.toMatch(/AVIS-RESERVE|La liste est à jour/);
    expect(texte).toContain(LIBELLE_ROLE[role]);
  });

  it.each(AUTRES)(
    "%s : ni le contact parti, ni le signataire, ni le renvoi",
    (role: RoleEspace) => {
      expect(lu(<Documents {...partis.props} cadre={cadre(role)} />)).not.toContain(
        "n’a plus accès",
      );
      const texte = lu(<Documents {...aSigner.props} cadre={cadre(role)} />);
      expect(texte).not.toMatch(/Signataire|Renvoyer le lien/);
      expect(texte).toContain("Le lien de signature a été envoyé par e-mail");
    },
  );
});

describe("feuilles et documents", () => {
  it("une feuille ouverte rend la page inerte ; « Garder » vient avant « Retirer » et prend le focus", () => {
    const html = corps(etat("compte-retirer"));
    expect(html).toMatch(/<div inert=""><div class="p27"/);
    expect(html).toMatch(/role="dialog" aria-modal="true" aria-labelledby="ec-feuille-titre"/);
    const feuille = html.slice(html.indexOf('role="dialog"'));
    expect(feuille).toMatch(/autofocus=""[^>]*>Garder/i);
    expect(feuille.indexOf("Garder")).toBeLessThan(feuille.lastIndexOf("Retirer"));
    expect(corps(etat("compte-responsable"))).not.toContain("inert");
  });

  it("le dernier responsable ne peut pas se retirer", () => {
    const html = corps(etat("compte-dernier"));
    const feuille = html.slice(html.indexOf('role="dialog"'));
    expect(feuille).toContain("Invitez d’abord un autre responsable.");
    expect(feuille).not.toContain("Retirer");
  });

  it("invitation : rôle le plus étroit coché par défaut, erreur reliée au champ", () => {
    const html = corps(etat("compte-inviter-erreur"));
    expect(html).toMatch(
      /<input[^>]*checked=""[^>]*value="lecteur"|value="lecteur"[^>]*checked=""/,
    );
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain('aria-describedby="ec-email-erreur"');
  });

  it("quitter soi-même : la feuille parle à la personne ; un seul Responsable déjà entré ne suffit pas", () => {
    const partir = lu(etat("compte-partir"));
    expect(partir).toContain("Quitter cet espace\u00a0?");
    expect(partir).toContain("Votre lien cesse de fonctionner");
    expect(partir).not.toMatch(/Retirer Prénom|Son lien|Ses signatures/);
  });

  it("invitation à renvoyer : un mot et un picto, pas la couleur seule ; le refus propose d'écrire", () => {
    const html = corps(etat("compte-a-renvoyer"));
    expect(lu(etat("compte-a-renvoyer"))).toContain("Invitation à renvoyer");
    expect(html).toMatch(/role="alert"[\s\S]*?L’invitation n’a pas pu partir\.[\s\S]*?Nous écrire/);
    expect(lu(etat("compte-contact-parti"))).toContain("L’accès est retiré.");
  });

  it("facture adressée à l'OPCO : la ligne, sans fichier ; pièce annulée : barrée et remplacée", () => {
    const html = corps(etat("documents-pieces-particulieres"));
    expect(html).toContain("Facturé à l’OPCO");
    expect(html).not.toContain("Télécharger la facture FAC-EXEMPLE-0004");
    expect(html).toContain("<s>Devis DEV-EXEMPLE-0001</s>");
    expect(html).toContain("Pièce annulée");
    expect(html).toContain("Remplacée par N°\u00a0DEV-EXEMPLE-0003");
  });

  it("page d’une prestation : une pièce annulée y est aussi barrée et remplacée", () => {
    const annulee = {
      cle: "annulee",
      famille: "conventions" as const,
      titre: "Convention de formation",
      titreAvecArticle: "la convention de formation",
      format: "PDF",
      remplaceePar: "CONV-EXEMPLE-0002",
    };
    const html = corps(formationTerminee({ documents: [annulee] }));
    expect(html).toContain("<s>Convention de formation</s>");
    expect(html).toContain("Pièce annulée");
    expect(html).toContain("Remplacée par N°\u00a0CONV-EXEMPLE-0002");
  });

  it("le vrai format est lu avec « Télécharger », dans la liste et sur la prestation", () => {
    const nom = 'aria-label="Télécharger le compte rendu du 21 janvier 2027, Word"';
    for (const cle of [
      "documents-livrables",
      "prestation-compte-rendu",
      "prestation-comptes-rendus-finaux",
    ]) {
      expect(corps(etat(cle)), cle).toContain(nom);
    }
    for (const f of FICHIERS) expect(lire(`${DOSSIER}/${f}`), f).not.toMatch(/, PDF[`"]/);
  });

  it("prochaines dates : absentes si vides, même sans autre étape", () => {
    expect(lu(etat("accueil-dates-sans-etape"))).toContain("Prochaines dates");
    expect(lu(etat("accueil-dates-sans-prestation"))).toContain("Prochaines dates");
    expect(lu(etat("accueil-signature"))).not.toContain("Prochaines dates");
    // Ni le nom de la marque, ni un numéro ne se coupe à un tiret.
    const html = corps(etat("accueil-dates"));
    expect(html).toContain('<span class="ref">Axion-IA.com</span>');
    expect(html).toContain('<span class="ref">N°\u00a0SES-EXEMPLE-0001</span>');
  });

  it("au-delà de quatre prestations ouvertes, un lien vers toutes", () => {
    const html = corps(etat("accueil-nombreuses"));
    expect(html).toContain("Voir toutes les prestations (5)");
    expect(html.match(/<article/g)).toHaveLength(5); // 4 ouvertes + 1 terminée
  });

  it("toutes les prestations : les cinq, sans le lien", () => {
    const html = corps(etat("accueil-toutes"));
    expect(html.match(/<article/g)).toHaveLength(5);
    expect(html).not.toContain("Voir toutes les prestations");
    expect(html).toContain("À venir");
  });

  it("listes tronquées : la phrase, et jamais un total", () => {
    const accueil = lu(etat("accueil-tronque"));
    expect(accueil).toContain("Les 200 prestations les plus récentes sont affichées.");
    expect(accueil).not.toMatch(/\(\d+\)/);
    const documents = lu(etat("documents-tronque"));
    expect(documents).toContain("Les 200 plus récents sont affichés.");
    expect(documents).not.toMatch(/\d+ documents(?! les plus)/);
    expect(lu(etat("documents-tronque-filtre-vide"))).toContain(
      "Aucune facture parmi les 200 documents les plus récents.",
    );
    expect(lu(etat("prestation-v1"))).toContain("Aucun document parmi les 200");
    const manque = "Des documents plus anciens peuvent manquer.";
    expect(lu(formationTerminee({ documents: [], tronque: true }))).toContain(manque);
    expect(lu(formationTerminee({ documents: [] }))).not.toContain(manque);
  });

  it("un numéro de pièce ne se coupe pas à un tiret", () => {
    expect(lire("public/refonte/pages/espace-client.css")).toContain(
      ".esp .ref{white-space:nowrap}",
    );
  });

  it("le lien de signature n'est dit envoyé que s'il l'est", () => {
    expect(lu(etat("documents-a-signer"))).toContain(
      "Le lien de signature a été envoyé par e-mail",
    );
    const sans = lu(etat("documents-sans-lien"));
    expect(sans).not.toContain("envoyé");
    expect(sans).toContain("Pour recevoir le lien de signature");
  });

  it("un rôle sans document : c'est dit, sans filtre ni « aucun document »", () => {
    const texte = lu(etat("documents-lecteur"));
    expect(texte).toContain("Votre rôle ne donne pas accès aux documents.");
    expect(texte).not.toMatch(/Aucun document|Tous/);
  });

  it("sans contact connu, sans étape prouvée : ni nom, ni frise, mais « Nous écrire »", () => {
    const html = corps(etat("prestation-v1"));
    expect(html).not.toMatch(/Votre contact|aria-label="Les étapes"/);
    expect(html).toContain("Une question sur cette prestation");
  });

  it("compte : la même phrase pour tous, et une personne sans lien quand rien ne se gère", () => {
    for (const role of ROLES) {
      const compte = etat("compte-retirer") as ReactElement<Parameters<typeof Compte>[0]>;
      expect(lu(<Compte {...compte.props} cadre={cadre(role)} />)).toMatch(
        /Vous suivez une autre entreprise\u00a0\?\s+Demandez un lien\./,
      );
    }
    expect(lu(etat("compte-v1"))).not.toMatch(/Les personnes de l’espace|Inviter/);
    const seule = corps(etat("compte-lecture-seule"));
    expect(seule).toContain('<div class="pers">');
    expect(seule).not.toContain(", gérer");
  });
});

describe("code et feuille de style", () => {
  it("composants serveur purs : ni « use client », ni base, ni action, ni lecture du domaine", () => {
    expect(FICHIERS.length).toBeGreaterThan(8);
    for (const f of FICHIERS) {
      const source = lire(`${DOSSIER}/${f}`);
      expect(source, f).not.toMatch(/^["']use (?:client|server)["']/m);
      expect(source, f).not.toMatch(/from "(?:@\/server|@\/lib\/prisma|@prisma|next\/headers)/);
    }
  });

  it("seul l'habillage de l'espace client importe ces composants, jamais une page ni un autre espace", () => {
    const pages = readdirSync(resolve(RACINE, "src/app"), { recursive: true, encoding: "utf8" });
    const fautives = pages
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => lire(`src/app/${f}`).includes("components/espace-client/"));
    expect(fautives.map((f) => f.split("\\").join("/")).sort()).toEqual([
      "[locale]/espace-client/_v2027/CompteEspace.tsx",
      "[locale]/espace-client/_v2027/Espace.tsx",
    ]);
  });

  it("la limite d'affichage est celle du serveur", () => {
    expect(lire("src/server/espace-client/lecture/types.ts")).toContain(
      `export const MAX_AFFICHES = ${MAX_AFFICHES};`,
    );
  });

  it("un seul en-tête et un seul pied : ceux du site sont masqués, comme sur le portail 2027", () => {
    const css = lire("public/refonte/pages/espaces-connectes.css");
    const regle =
      /body:has\(\.p27\[data-page="espace-client"\]\) :is\(([^{]*)\)\{display:none !important\}/.exec(
        css,
      )?.[1] ?? "";
    for (const s of [
      '[data-chrome="entete-public"]',
      '[data-chrome="pied-public"]',
      ".nv-drawer",
      ".nv-scrim",
      "[data-cookies-2027]",
      "[data-bulle-discussion]",
      ".barre-mobile",
    ]) {
      expect(regle.split(","), s).toContain(s);
    }
    for (const [cle, vue] of Object.entries(ETATS)) {
      const html = corps(vue);
      expect(html, cle).toContain('data-page="espace-client"');
      expect(html.match(/class="logo-img"/g), cle).toHaveLength(1);
      expect(html.match(/<footer\b/g), cle).toHaveLength(1);
    }
  });

  it("rôles, seuil, bornes et phrase : les mêmes que la règle du serveur", () => {
    const serveur = "src/server/qualiopi/espace-client";
    const acces = lire(`${serveur}/acces-membre.ts`);
    const liste = /ROLES_ESPACE_CLIENT = \[([^\]]+)\]/.exec(acces)?.[1] ?? "";
    expect([...liste.matchAll(/"([a-z_]+)"/g)].map((m) => m[1])).toEqual([...ROLES]);
    for (const r of ROLES) expect(acces).toContain(`${r}: "${LIBELLE_ROLE[r]}"`);
    const agregats = lire(`${serveur}/agregats.ts`);
    expect(agregats).toContain(`SEUIL_AGREGAT = ${SEUIL_AFFICHAGE};`);
    expect(agregats).toContain(`"${PHRASE_MASQUEE}"`);
    expect(agregats).toContain(`BORNES_PRESENCE_PCT = [${BORNES_PRESENCE.join(", ")}] as const`);
    const dixiemes = BORNES_SATISFACTION.map((n) => Math.round(n * 10)).join(", ");
    expect(agregats).toContain(`BORNES_SATISFACTION_DIXIEMES = [${dixiemes}] as const`);
  });

  it("feuille : jetons seulement, aucun bleu, tout sous .esp, aucune animation", () => {
    const css = lire("public/refonte/pages/espace-client.css").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).not.toMatch(/--color-primary|--color-info|--color-accent-/);
    expect(css).not.toMatch(/animation|transition/);
    const selecteurs = [...css.matchAll(/(?:^|[}{])\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    expect(selecteurs.length).toBeGreaterThan(100);
    for (const bloc of selecteurs) {
      for (const s of bloc.split(/,(?![^()]*\))/)) expect(s.trim()).toMatch(/^\.esp\b/);
    }
  });
});

describe("finitions d'affichage", () => {
  const css = lire("public/refonte/pages/espace-client.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it("accueil vide : le pictogramme suit le texte, aligné à gauche", () => {
    expect(css).toContain(".esp .etat.neu.vide-e .ico{margin-left:0}");
  });

  it("écran de panne : « Réessayer » garde une largeur normale sur grand écran", () => {
    const grand = css.slice(css.indexOf("@media (min-width:1024px)"));
    expect(grand).toContain(".esp .etat.err.vide-e .et-a{align-items:center}");
    expect(grand).toContain(".esp .etat.err.vide-e .et-a .btn{width:auto;min-width:240px}");
  });
});

describe("phrase du lien de signature", () => {
  it("ne dit pas à la fois « vous » et « la personne désignée »", () => {
    expect(PHRASE_LIEN_ENVOYE).toBe(
      "Le lien de signature a été envoyé par e-mail à la personne désignée pour signer.",
    );
  });
});
