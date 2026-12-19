// @vitest-environment node
/**
 * Le moteur générique (PR 1a), joué dans jsdom : porte décideur, conditions, options dérivées,
 * maximum, équipe, charges `main` et `emp`, brouillon, et le contrat avec le suivi par personne.
 */

import { describe, expect, it } from "vitest";

import { validerCharge } from "../donnees";
import { suivreParPersonne } from "../personnes";
import {
  ENDPOINT,
  CODE_DIRIGEANT,
  accueil,
  ajouterPersonne,
  choisir,
  cliquer,
  dernierEnvoi,
  ecrire,
  entrees,
  erreurs,
  identite,
  jusquALEquipe,
  laisserPasser,
  lireFixture,
  monter,
  nbEnvois,
  partieB,
  questionsAffichees,
  texteDePage,
  titre,
  type Banc,
} from "./definition.harnais";

const LIEN_DIRIGEANT = `?m=${CODE_DIRIGEANT}`;
const PORTE =
  "Êtes-vous la personne qui décide, ou avez-vous reçu mandat du Bureau ou de la présidence pour ce projet ?";

async function aLaPorte(): Promise<Banc> {
  const b = await monter({ recherche: LIEN_DIRIGEANT });
  await accueil(b);
  return b;
}

describe("porte décideur", () => {
  it("est la première question, avec le texte exact, et bloque tant qu'on n'a pas répondu", async () => {
    const b = await aLaPorte();
    expect(b.doc.querySelector("legend")?.textContent).toBe(PORTE);
    await cliquer(b, "suivant");
    expect(b.doc.querySelector("legend")?.textContent).toBe(PORTE);
    expect(erreurs(b).join(" ")).toMatch(/Répondez/);
    expect(nbEnvois(b)).toBe(0);
  });

  it("n'apparaît pas avant l'accord de traitement", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    expect(b.doc.querySelector("legend")).toBeNull();
    await cliquer(b, "commencer");
    expect(erreurs(b).join(" ")).toMatch(/Cochez/);
    expect(b.doc.querySelector("legend")).toBeNull();
  });

  it("« Non » demande le nom et l'e-mail du décideur, les envoie, puis bloque la suite", async () => {
    const b = await aLaPorte();
    choisir(b, "decideur", "non");
    await laisserPasser();
    await cliquer(b, "suivant");
    expect(titre(b)).toMatch(/Qui décide/);

    await cliquer(b, "envoyer-non");
    expect(erreurs(b)).toHaveLength(2);
    expect(nbEnvois(b)).toBe(0);

    ecrire(b, "decideur-nom", "Camille Martin");
    ecrire(b, "decideur-email", "pas-un-mail");
    await cliquer(b, "envoyer-non");
    expect(erreurs(b)).toHaveLength(1);

    ecrire(b, "decideur-email", "camille@exemple.test");
    await cliquer(b, "envoyer-non");
    expect(nbEnvois(b)).toBe(1);

    const charge = dernierEnvoi(b);
    expect(charge["mode"]).toBe("main");
    expect(charge["membre"]).toBe(CODE_DIRIGEANT);
    expect(charge["donnees"]).toEqual({
      decideur: "non",
      decideur_nom: "Camille Martin",
      decideur_email: "camille@exemple.test",
    });
    expect(validerCharge(JSON.stringify(charge)).ok).toBe(true);

    expect(texteDePage(b)).toMatch(/reste bloquée/);
    expect(b.doc.querySelector('[data-act="suivant"]')).toBeNull();
    expect(b.doc.querySelector('[data-act="precedent"]')).toBeNull();
    expect(b.doc.querySelector("fieldset")).toBeNull();
  });

  it("« Oui » ouvre la partie A (identité d'abord)", async () => {
    const b = await aLaPorte();
    choisir(b, "decideur", "oui");
    await laisserPasser();
    await cliquer(b, "suivant");
    expect(titre(b)).toBe("Vous");
  });
});

describe("questions : conditions, options dérivées, maximum, « Je ne sais pas »", () => {
  async function auxOutils(): Promise<Banc> {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await accueil(b);
    choisir(b, "decideur", "oui");
    await laisserPasser();
    await cliquer(b, "suivant");
    await identite(b);
    choisir(b, "q_type_structure", "Association");
    await cliquer(b, "suivant");
    choisir(b, "q_nb_adherents", "20 à 50");
    await cliquer(b, "suivant");
    return b;
  }

  it("masque une question quand celle dont elle dépend vaut « Aucune »", async () => {
    const b = await auxOutils();
    expect(questionsAffichees(b)).toEqual(["outils_actuels", "qui_administre"]);
    choisir(b, "q_outils_actuels", "Aucune");
    expect(questionsAffichees(b)).toEqual(["outils_actuels"]);
    choisir(b, "q_outils_actuels", "Aucune", false);
    choisir(b, "q_outils_actuels", "Tableur partagé");
    expect(questionsAffichees(b)).toEqual(["outils_actuels", "qui_administre"]);
  });

  it("une question masquée ne part pas dans la charge (sa réponse est effacée)", async () => {
    const b = await auxOutils();
    choisir(b, "q_outils_actuels", "Tableur partagé");
    ecrire(b, "q-qui_administre", "La secrétaire");
    choisir(b, "q_outils_actuels", "Aucune");
    expect(questionsAffichees(b)).toEqual(["outils_actuels"]);
    await cliquer(b, "suivant");
    await cliquer(b, "suivant");
    await cliquer(b, "equipe-suivant");
    await partieB(b);
    await cliquer(b, "envoyer");
    const donnees = dernierEnvoi(b)["donnees"] as Record<string, unknown>;
    expect(donnees).not.toHaveProperty("qui_administre");
    expect(donnees["outils_actuels"]).toEqual(["Tableur partagé", "Aucune"]);
  });

  it("exige une réponse aux questions obligatoires, mais accepte « Je ne sais pas »", async () => {
    const b = await auxOutils();
    await cliquer(b, "suivant");
    expect(erreurs(b).join(" ")).toMatch(/outils/);
    expect(titre(b)).toBe("Votre association");
    choisir(b, "q_outils_actuels", "Je ne sais pas");
    await cliquer(b, "suivant");
    expect(erreurs(b)).toHaveLength(0);
  });

  it("« Je ne sais pas » est exclusif pour un choix multiple", async () => {
    const b = await auxOutils();
    choisir(b, "q_outils_actuels", "Tableur partagé");
    choisir(b, "q_outils_actuels", "Je ne sais pas");
    const coches = entrees(b, "q_outils_actuels")
      .filter((e) => e.checked)
      .map((e) => e.value);
    expect(coches).toEqual(["Je ne sais pas"]);
  });

  it("« Autre » ouvre un champ de texte et garde ce qui y est écrit", async () => {
    const b = await auxOutils();
    choisir(b, "q_outils_actuels", "Autre");
    ecrire(b, "q-outils_actuels-autre", "Un carnet papier");
    await cliquer(b, "suivant");
    await cliquer(b, "suivant");
    await cliquer(b, "equipe-suivant");
    await partieB(b);
    await cliquer(b, "envoyer");
    const donnees = dernierEnvoi(b)["donnees"] as Record<string, unknown>;
    expect(donnees["outils_actuels"]).toEqual(["Autre : Un carnet papier"]);
  });

  it("affiche la mention « aucun nom de patient ni information de santé » sous chaque texte libre", async () => {
    const b = await auxOutils();
    choisir(b, "q_outils_actuels", "Tableur partagé");
    const champ = b.doc.querySelector('fieldset[data-q="qui_administre"]');
    expect(champ?.querySelector(".mention")?.textContent).toMatch(
      /aucun nom de patient ni information de santé/,
    );
  });

  describe("partie B", () => {
    async function auxObjectifs(): Promise<Banc> {
      const b = await monter({ recherche: LIEN_DIRIGEANT });
      await jusquALEquipe(b);
      await cliquer(b, "equipe-suivant");
      return b;
    }

    it("ne propose, dans optionsDepuis, que les choix cochés (plus « Je ne sais pas »)", async () => {
      const b = await auxObjectifs();
      expect(questionsAffichees(b)).toEqual(["objectifs"]);
      choisir(b, "q_objectifs", "Communiquer vers l'extérieur");
      choisir(b, "q_objectifs", "Réduire les doubles saisies");
      await cliquer(b, "suivant");
      expect(questionsAffichees(b)).toEqual(["objectif_urgent"]);
      expect(entrees(b, "q_objectif_urgent").map((e) => e.value)).toEqual([
        "Communiquer vers l'extérieur",
        "Réduire les doubles saisies",
        "Je ne sais pas",
      ]);
      await cliquer(b, "suivant"); // obligatoire
      expect(erreurs(b).join(" ")).toMatch(/urgent/);
      choisir(b, "q_objectif_urgent", "Communiquer vers l'extérieur");
      await cliquer(b, "suivant");
      // la grille a une ligne par objectif coché
      expect(b.doc.querySelectorAll("fieldset[data-ligne]")).toHaveLength(2);
    });

    it("tient le maximum de 3 choix", async () => {
      const b = await auxObjectifs();
      const options = [
        "Gagner du temps sur les tâches administratives",
        "Mieux partager l'information entre les membres",
        "Préparer les réunions plus facilement",
        "Suivre l'avancement des actions",
      ];
      for (const o of options) {
        const e = entrees(b, "q_objectifs").find((x) => x.value === o);
        if (e !== undefined && !e.disabled) choisir(b, "q_objectifs", o);
      }
      const coches = entrees(b, "q_objectifs").filter((e) => e.checked);
      expect(coches).toHaveLength(3);
      // la 4e case est grisée ; même forcée, le moteur ne dépasse pas 3
      const quatrieme = entrees(b, "q_objectifs").find((e) => e.value === options[3]);
      expect(quatrieme?.disabled).toBe(true);
      if (quatrieme !== undefined) {
        quatrieme.disabled = false;
        choisir(b, "q_objectifs", options[3] as string);
      }
      expect(entrees(b, "q_objectifs").filter((e) => e.checked)).toHaveLength(3);
      // une case décochée libère une place
      choisir(b, "q_objectifs", options[0] as string, false);
      expect(entrees(b, "q_objectifs").find((e) => e.value === options[3])?.disabled).toBe(false);
    });
  });
});

describe("équipe", () => {
  it("exige l'e-mail de chaque personne", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b);
    expect(titre(b)).toBe("Votre équipe");
    await cliquer(b, "ajouter");
    ecrire(b, "eq-prenom-0", "Bruno");
    await cliquer(b, "equipe-suivant");
    expect(erreurs(b).join(" ")).toMatch(/e-mail est obligatoire/);
    expect(titre(b)).toBe("Votre équipe");
    ecrire(b, "eq-email-0", "bruno@exemple.test");
    await cliquer(b, "equipe-suivant");
    expect(titre(b)).toMatch(/Votre projet|Envoyer/);
  });

  it("retire les doublons d'e-mail et refuse l'adresse du décideur", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b, "dirigeante@exemple.test");
    await ajouterPersonne(b, 0, { prenom: "Bruno", nom: "A", email: "bruno@exemple.test" });
    await ajouterPersonne(b, 1, { prenom: "Brunette", nom: "B", email: "BRUNO@exemple.test" });
    await ajouterPersonne(b, 2, { prenom: "Moi", nom: "C", email: "Dirigeante@Exemple.test" });
    await cliquer(b, "equipe-suivant");
    expect(titre(b)).toBe("Votre équipe");
    expect(erreurs(b).join(" ")).toMatch(/la vôtre/);
    expect(texteDePage(b)).toMatch(/1 doublon d'adresse e-mail retiré/);
    expect(b.doc.querySelectorAll("[data-membre]")).toHaveLength(2);
    // on retire la personne refusée : le parcours reprend
    const retirer = b.doc.querySelectorAll<HTMLButtonElement>('[data-act="retirer"]');
    retirer[1]?.click();
    await laisserPasser();
    await cliquer(b, "equipe-suivant");
    expect(erreurs(b)).toHaveLength(0);
    await partieB(b);
    await cliquer(b, "envoyer");
    const equipe = (dernierEnvoi(b)["donnees"] as { equipe: Array<Record<string, string>> }).equipe;
    expect(equipe).toHaveLength(1);
    expect(equipe[0]).toMatchObject({ prenom: "Bruno", email: "bruno@exemple.test" });
  });

  it("limite l'équipe à 60 personnes", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b);
    for (let i = 0; i < 60; i++) await cliquer(b, "ajouter");
    expect(b.doc.querySelectorAll("[data-membre]")).toHaveLength(60);
    expect((b.doc.querySelector('[data-act="ajouter"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it("fabrique un code aléatoire par personne (envoi manuel), avec « Copier le lien » et « Écrire »", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b);
    await ajouterPersonne(b, 0, { prenom: "Bruno", nom: "A", email: "bruno@exemple.test" });
    await ajouterPersonne(b, 1, { prenom: "Cécile", nom: "B", email: "cecile@exemple.test" });
    const liens = Array.from(b.doc.querySelectorAll<HTMLInputElement>('[data-lien="1"]')).map(
      (i) => i.value,
    );
    expect(liens).toHaveLength(2);
    const codes = liens.map((l) => new URL(l).searchParams.get("m") ?? "");
    for (const c of codes) expect(c).toMatch(/^[0-9a-f]{16}$/);
    expect(new Set(codes).size).toBe(2);
    for (const l of liens) {
      expect(new URL(l).searchParams.get("p")).toBe("c");
      expect(new URL(l).pathname).toBe("/questionnaire/preaudit/ID/JETON");
    }
    expect(b.doc.querySelectorAll('[data-act="copier"]')).toHaveLength(2);
    const ecrireA = b.doc.querySelector<HTMLAnchorElement>('[data-act="ecrire"]');
    expect(ecrireA?.getAttribute("href")).toMatch(/^mailto:bruno@exemple\.test\?subject=/);
    expect(decodeURIComponent(ecrireA?.getAttribute("href") ?? "")).toContain(liens[0] as string);
    // le texte dit que répondre est facultatif, environ 10 minutes
    const href = decodeURIComponent(ecrireA?.getAttribute("href") ?? "");
    expect(href).toMatch(/facultatif/);
    expect(href).toMatch(/environ 10 minutes/);
    expect(texteDePage(b)).toMatch(/facultatif/);
    expect(texteDePage(b)).toMatch(/s'il le souhaite/);
    expect(nbEnvois(b)).toBe(0); // rien n'est posté tant que le dirigeant n'a pas envoyé
    expect(b.appels.some((a) => a.url.includes("/equipe"))).toBe(false);
  });

  it("envoi automatique (drapeau equipeEnvoiAuto) : POST ./equipe et codes renvoyés écrits dans equipe[].id", async () => {
    const def = { ...lireFixture(), equipeEnvoiAuto: true };
    const b = await monter({
      definition: def,
      recherche: LIEN_DIRIGEANT,
      reponseEquipe: {
        ok: true,
        equipe: [{ email: "bruno@exemple.test", id: "serveurcode00001" }],
      },
    });
    await jusquALEquipe(b);
    await ajouterPersonne(b, 0, { prenom: "Bruno", nom: "A", email: "bruno@exemple.test" });
    expect(b.doc.querySelector('[data-lien="1"]')).toBeNull();
    await cliquer(b, "equipe-suivant");
    const appel = b.appels.find((a) => a.url === `${ENDPOINT}/equipe`);
    expect(appel?.methode).toBe("POST");
    expect((appel?.corps?.["equipe"] as Array<{ email: string }>)[0]?.email).toBe(
      "bruno@exemple.test",
    );
    await partieB(b);
    await cliquer(b, "envoyer");
    const equipe = (dernierEnvoi(b)["donnees"] as { equipe: Array<{ id: string }> }).equipe;
    expect(equipe[0]?.id).toBe("serveurcode00001");
  });

  it("envoi automatique : si le serveur ne renvoie pas les codes, on reste sur l'écran", async () => {
    const def = { ...lireFixture(), equipeEnvoiAuto: true };
    const b = await monter({ definition: def, recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b);
    await ajouterPersonne(b, 0, { prenom: "Bruno", nom: "A", email: "bruno@exemple.test" });
    await cliquer(b, "equipe-suivant");
    expect(titre(b)).toBe("Votre équipe");
    expect(erreurs(b).join(" ")).toMatch(/pas pu être préparés/);
  });

  it("la position de l'écran équipe est une donnée (après la partie B)", async () => {
    const def = { ...lireFixture(), equipe: { apresPartie: "B" } };
    const b = await monter({ definition: def, recherche: LIEN_DIRIGEANT });
    await accueil(b);
    choisir(b, "decideur", "oui");
    await laisserPasser();
    await cliquer(b, "suivant");
    await identite(b);
    choisir(b, "q_type_structure", "Association");
    await cliquer(b, "suivant");
    choisir(b, "q_nb_adherents", "20 à 50");
    await cliquer(b, "suivant");
    choisir(b, "q_outils_actuels", "Messagerie e-mail");
    await cliquer(b, "suivant");
    await cliquer(b, "suivant");
    expect(questionsAffichees(b)).toEqual(["objectifs"]);
  });
});

async function envoyerDirigeant(b: Banc, equipe: Array<{ p: string; e: string }>): Promise<void> {
  await jusquALEquipe(b);
  for (const [i, m] of equipe.entries()) {
    await ajouterPersonne(b, i, { prenom: m.p, nom: "Nom", email: m.e });
  }
  await cliquer(b, "equipe-suivant");
  await partieB(b);
  await cliquer(b, "envoyer");
}

describe("charges", () => {
  it("la charge du dirigeant (main) passe validerCharge et porte identité, réponses, équipe", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await envoyerDirigeant(b, [{ p: "Bruno", e: "bruno@exemple.test" }]);
    const texte = JSON.stringify(dernierEnvoi(b));
    const v = validerCharge(texte);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.charge.mode).toBe("main");
    expect(v.charge.membre).toBe(CODE_DIRIGEANT);
    const c = dernierEnvoi(b);
    expect(c["schema"]).toBe(3);
    expect((c["consentements"] as Record<string, unknown>)["traitement"]).toBe(true);
    const d = c["donnees"] as Record<string, unknown>;
    expect(d).toMatchObject({
      decideur: "oui",
      id_prenom: "Alix",
      id_nom: "Durand",
      id_email: "dirigeante@exemple.test",
      type_structure: "Association",
      objectif_urgent: "Suivre l'avancement des actions",
    });
    expect(d["priorites"]).toEqual({
      "Mieux partager l'information entre les membres": "Haute",
      "Suivre l'avancement des actions": "Haute",
    });
    // la page se met dans l'état « reçu »
    expect(titre(b)).toMatch(/Merci/);
  });

  it("un échec réseau garde les réponses et permet de réessayer", async () => {
    const b = await monter({ recherche: LIEN_DIRIGEANT });
    await jusquALEquipe(b);
    await cliquer(b, "equipe-suivant");
    await partieB(b);
    const w = b.dom.window as unknown as { fetch: unknown };
    const ancien = w.fetch;
    w.fetch = () => Promise.reject(new Error("réseau"));
    await cliquer(b, "envoyer");
    expect(erreurs(b).join(" ")).toMatch(/Impossible de joindre/);
    w.fetch = ancien;
    await cliquer(b, "envoyer");
    expect(titre(b)).toMatch(/Merci/);
  });

  it("le collaborateur (p=c) ne voit que la partie C et envoie une charge emp avec son code", async () => {
    const code = "0123456789abcdef";
    const b = await monter({ recherche: `?m=${code}&p=c` });
    expect(texteDePage(b)).toMatch(/facultatif/);
    await accueil(b);
    expect(b.doc.querySelector('input[name="decideur"]')).toBeNull(); // pas de porte
    expect(titre(b)).toBe("Vous");
    ecrire(b, "ident-prenom", "Bruno");
    ecrire(b, "ident-nom", "Nom");
    await cliquer(b, "suivant");
    expect(questionsAffichees(b)).toEqual(["outils_quotidien"]);
    await cliquer(b, "suivant");
    expect(questionsAffichees(b)).toEqual(["temps_perdu"]);
    await cliquer(b, "suivant");
    expect(erreurs(b).join(" ")).toMatch(/temps/);
    choisir(b, "q_temps_perdu", "1 à 3 heures");
    await cliquer(b, "suivant");
    expect(questionsAffichees(b)).toEqual(["difficulte"]);
    await cliquer(b, "suivant");
    expect(questionsAffichees(b)).toEqual(["souhait"]);
    await cliquer(b, "suivant");
    expect(titre(b)).toBe("Envoyer vos réponses");
    await cliquer(b, "envoyer");
    const v = validerCharge(JSON.stringify(dernierEnvoi(b)));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.charge.mode).toBe("emp");
    expect(v.charge.membre).toBe(code);
    const d = dernierEnvoi(b)["donnees"] as Record<string, unknown>;
    expect(d).not.toHaveProperty("equipe");
    expect(d).not.toHaveProperty("type_structure");
    expect(d["temps_perdu"]).toBe("1 à 3 heures");
  });

  it("un lien collaborateur sans code est refusé avec un message clair", async () => {
    const b = await monter({ recherche: "?p=c" });
    expect(texteDePage(b)).toMatch(/lien est incomplet/);
    expect(b.doc.querySelector("button")).toBeNull();
  });
});

describe("reprise (brouillon serveur existant)", () => {
  it("lit le brouillon du bon parcours et remplit les champs", async () => {
    const brouillon = JSON.stringify({
      v: 1,
      etape: "identite",
      data: { decideur: "oui", id_prenom: "Alix", id_nom: "Durand", id_email: "a@exemple.test" },
    });
    const b = await monter({
      recherche: LIEN_DIRIGEANT,
      brouillon: { ok: true, recu: false, brouillon, horodatage: 1 },
    });
    const lecture = b.appels.find((a) => a.methode === "GET");
    expect(lecture?.url).toBe(`${ENDPOINT}/brouillon?mode=main&m=${CODE_DIRIGEANT}`);
    expect(titre(b)).toBe("Vous");
    expect((b.doc.getElementById("ident-prenom") as HTMLInputElement).value).toBe("Alix");
  });

  it("dit « déjà reçu » quand le serveur l'indique", async () => {
    const b = await monter({
      recherche: LIEN_DIRIGEANT,
      brouillon: { ok: true, recu: true, brouillon: null, horodatage: null },
    });
    expect(texteDePage(b)).toMatch(/déjà été reçues/);
  });

  it("le collaborateur lit son brouillon avec mode=emp", async () => {
    const b = await monter({ recherche: "?m=0123456789abcdef&p=c" });
    expect(b.appels.find((a) => a.methode === "GET")?.url).toBe(
      `${ENDPOINT}/brouillon?mode=emp&m=0123456789abcdef`,
    );
  });
});

describe("contrat avec le suivi par personne", () => {
  it("la charge produite rapproche chaque collaborateur par son code", async () => {
    const dir = await monter({ recherche: LIEN_DIRIGEANT });
    await envoyerDirigeant(dir, [
      { p: "Bruno", e: "bruno@exemple.test" },
      { p: "Cécile", e: "cecile@exemple.test" },
    ]);
    const chargeDir = dernierEnvoi(dir);
    const equipe = (chargeDir["donnees"] as { equipe: Array<{ id: string; prenom: string }> })
      .equipe;
    expect(equipe).toHaveLength(2);

    // Cécile (2e) ouvre SON lien : le code écrit dans equipe[].id par la page.
    const codeCecile = equipe[1]?.id ?? "";
    expect(codeCecile).toMatch(/^[0-9a-f]{16}$/);
    const emp = await monter({ recherche: `?m=${codeCecile}&p=c` });
    await accueil(emp);
    ecrire(emp, "ident-prenom", "Cécile");
    ecrire(emp, "ident-nom", "Nom");
    await cliquer(emp, "suivant");
    await cliquer(emp, "suivant");
    choisir(emp, "q_temps_perdu", "Moins d'une heure");
    await cliquer(emp, "suivant");
    await cliquer(emp, "suivant");
    await cliquer(emp, "suivant");
    await cliquer(emp, "envoyer");
    const chargeEmp = dernierEnvoi(emp);

    const recu = new Date("2026-12-18T10:00:00Z");
    const suivi = suivreParPersonne({
      reponses: [
        {
          id: "r1",
          mode: "main",
          membreColonne: null,
          recuLe: recu,
          ecartee: false,
          charge: chargeDir,
        },
        {
          id: "r2",
          mode: "emp",
          membreColonne: codeCecile,
          recuLe: recu,
          ecartee: false,
          charge: chargeEmp,
        },
      ],
      brouillons: [],
      ouvertures: null,
      estCodeDirigeant: (m) => m === CODE_DIRIGEANT,
      squelette: null,
      luLe: null,
    });

    expect(suivi.equipe.connue).toBe(true);
    expect(suivi.collaborateurs).toHaveLength(2);
    const bruno = suivi.collaborateurs.find((l) => l.nom?.startsWith("Bruno"));
    const cecile = suivi.collaborateurs.find((l) => l.nom?.startsWith("Cécile"));
    expect(cecile?.etat).toBe("recu");
    expect(cecile?.rapprochement).toBe("code");
    expect(cecile?.sourceNom).toBe("equipe");
    expect(cecile?.email).toBe("cecile@exemple.test");
    expect(bruno?.etat).not.toBe("recu");
    expect(suivi.dirigeant.etat).toBe("recu");
  });
});
