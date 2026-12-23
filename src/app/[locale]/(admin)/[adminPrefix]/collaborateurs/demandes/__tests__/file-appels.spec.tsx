/**
 * @vitest-environment node
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ErreurAppels,
  FileAppels,
  TEXTE_ERREUR,
  TEXTE_VIDE,
} from "@/components/admin/collaborateurs/FileAppels";
import {
  MESSAGE_TRONQUEE,
  type CarteAppel,
  type FileAppels as Donnees,
} from "@/server/equipe/demandes/file-appels";

const BASE = "/fr/admin/collaborateurs";

function carte(over: Partial<CarteAppel> = {}): CarteAppel {
  return {
    id: "d1",
    section: "a_appeler",
    entreprise: "Atelier Test",
    ville: "Lyon",
    recueLe: "08/12 à 09 h 30",
    delai: { texte: "Appel promis avant 18 h · encore 1 h 20", depasse: false },
    cause: "Marie n'a pas pris la demande à temps.",
    souhait: null,
    chez: null,
    essais: 0,
    telephone: "01 02 03 04 05",
    telephoneIllisible: false,
    test: false,
    demandes: 1,
    ...over,
  };
}

function file(over: Partial<Donnees> = {}): Donnees {
  return {
    aAppeler: [],
    chezApporteur: [],
    tronquee: false,
    nombreAAppeler: 0,
    nombreDepasses: 0,
    ...over,
  };
}

const rendre = (f: Donnees) => renderToStaticMarkup(<FileAppels file={f} base={BASE} />);

describe("écran « À appeler maintenant » : rendu", () => {
  it("vide : la phrase, aucune section", () => {
    const h = rendre(file());
    expect(h).toContain(TEXTE_VIDE);
    expect(TEXTE_VIDE).toBe("Aucun client à appeler. Les nouvelles demandes arriveront ici.");
    expect(h).not.toContain("À appeler maintenant");
  });

  it("erreur : message exact et « Réessayer », jamais la phrase de la liste vide", () => {
    const h = renderToStaticMarkup(<ErreurAppels base={BASE} />);
    expect(TEXTE_ERREUR).toBe("La liste n'a pas pu être chargée. Ce n'est pas une liste vide.");
    expect(h).toContain("La liste n&#x27;a pas pu être chargée. Ce n&#x27;est pas une liste vide.");
    expect(h).toContain("Réessayer");
    expect(h).toContain('role="alert"');
    expect(h).not.toContain("Aucun client à appeler");
  });

  it("carte à appeler : délai, entreprise · ville, réception, cause, appel, UN bouton plein, fiche", () => {
    const h = rendre(file({ aAppeler: [carte({ essais: 2 })] }));
    expect(h).toContain("À appeler maintenant");
    expect(h).toContain("Appel promis avant 18 h · encore 1 h 20");
    expect(h).toContain("Atelier Test · Lyon");
    expect(h).toContain("Reçue le 08/12 à 09 h 30");
    expect(h).toContain("Pourquoi nous : Marie n&#x27;a pas pris la demande à temps.");
    expect(h).toContain("Essais : 2");
    expect(h).toContain('href="tel:0102030405"');
    expect(h).toContain(">Appeler<");
    expect(h).toContain("Noter l&#x27;appel");
    expect(h).toContain('href="/fr/admin/collaborateurs/demandes/d1#appel"');
    expect(h).toContain("Voir la fiche");
    expect(h).toContain('href="/fr/admin/collaborateurs/demandes/d1"');
    // Un seul bouton plein par carte : « Noter l'appel » ; l'appel est contouré.
    expect(h.match(/class="admin-button /g)?.length ?? 0).toBe(1);
    expect(h.match(/admin-button-secondary/g)?.length ?? 0).toBe(1);
  });

  it("délai dépassé : rouge ET pictogramme", () => {
    const h = rendre(
      file({
        aAppeler: [
          carte({ delai: { texte: "Promis avant 18 h · dépassé de 40 min", depasse: true } }),
        ],
      }),
    );
    expect(h).toContain("Promis avant 18 h · dépassé de 40 min");
    expect(h).toContain("--color-admin-destructive-fg");
    expect(h).toContain("lucide-triangle-alert");
  });

  it("sans téléphone : pas de lien d'appel, mais « Noter l'appel » reste", () => {
    const h = rendre(file({ aAppeler: [carte({ telephone: null })] }));
    expect(h).not.toContain("tel:");
    expect(h).toContain("Noter l&#x27;appel");
  });

  it("téléphone illisible : le texte, aucun lien d'appel, la carte reste", () => {
    const h = rendre(file({ aAppeler: [carte({ telephone: null, telephoneIllisible: true })] }));
    expect(h).toContain("Téléphone illisible");
    expect(h).not.toContain("tel:");
    expect(h).toContain("Noter l&#x27;appel");
  });

  it("demande de test marquée « Test » ; plusieurs demandes de la même entreprise", () => {
    const h = rendre(file({ aAppeler: [carte({ test: true, demandes: 2 })] }));
    expect(h).toContain(">Test<");
    expect(h).toContain("2 demandes de cette entreprise");
    expect(rendre(file({ aAppeler: [carte()] }))).not.toContain(">Test<");
  });

  it("suite demandée par le client", () => {
    const h = rendre(
      file({
        aAppeler: [carte({ cause: null, souhait: "Le client souhaite : un rendez-vous." })],
      }),
    );
    expect(h).toContain("Le client souhaite : un rendez-vous.");
    expect(h).not.toContain("Pourquoi nous");
  });

  it("chez un apporteur : aucun bouton plein, ni appel, ni « Noter l'appel »", () => {
    const h = rendre(
      file({
        chezApporteur: [
          carte({
            section: "chez_apporteur",
            chez: "Chez Marie · jusqu'à 13 h 31",
            delai: null,
            cause: null,
            telephone: null,
          }),
        ],
      }),
    );
    expect(h).toContain("Chez un apporteur");
    expect(h).toContain("Chez Marie · jusqu&#x27;à 13 h 31");
    expect(h).toContain("Voir la fiche");
    expect(h).not.toContain("admin-button");
    expect(h).not.toContain("Noter l&#x27;appel");
    // Rien à appeler : la phrase du vide reste sous le titre de la première section.
    expect(h).toContain(TEXTE_VIDE);
  });

  it("plus de 500 : la phrase", () => {
    expect(rendre(file({ aAppeler: [carte()], tronquee: true }))).toContain(MESSAGE_TRONQUEE);
    expect(rendre(file({ aAppeler: [carte()] }))).not.toContain(MESSAGE_TRONQUEE);
  });

  it("aucun formulaire, aucun JavaScript, aucun total", () => {
    const h = rendre(
      file({
        aAppeler: [carte()],
        chezApporteur: [carte({ id: "d2", section: "chez_apporteur" })],
      }),
    );
    expect(h).not.toContain("<form");
    expect(h).not.toContain("<script");
    expect(h).not.toContain("<input");
    expect(h).not.toMatch(/\b\d+ (client|demande)s? à appeler/);
  });

  it("cibles de 44 px et pas de couleur codée en dur", () => {
    const h = rendre(file({ aAppeler: [carte()] }));
    expect(h).toContain("min-h-11");
    expect(h).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
});

describe("demandes de test : repliées, jamais perdues", () => {
  const vraie = carte({ id: "v", entreprise: "Vraie Société" });
  const essai = carte({ id: "t", entreprise: "Société Essai", test: true });

  it("les vraies restent dans la liste ; les tests sont dans un bloc replié, avec leur nombre et leur nom", () => {
    const h = rendre(file({ aAppeler: [essai, vraie] }));
    const [liste, repli = ""] = h.split("<details");
    expect(liste).toContain("Vraie Société");
    expect(liste).not.toContain("Société Essai");
    expect(repli).toContain("Demandes de test (1) : Société Essai");
    expect(repli).toContain("Voir la fiche");
    expect(h).not.toContain("<details open");
  });

  it("seulement des tests : la phrase de liste vide, et le bloc replié", () => {
    const h = rendre(file({ chezApporteur: [{ ...essai, section: "chez_apporteur" }] }));
    expect(h).toContain("Aucun client à appeler");
    expect(h).toContain("Demandes de test (1)");
    expect(h).not.toContain("Chez un apporteur");
  });

  const retard = { texte: "Promis avant 18 h · dépassé de 40 min", depasse: true };

  it("un test en retard : le bloc est ouvert et le résumé le dit (singulier)", () => {
    const h = rendre(
      file({ aAppeler: [{ ...essai, delai: retard }, carte({ id: "t2", test: true })] }),
    );
    expect(h).toMatch(/<details[^>]* open=""/);
    expect(h).toContain("Demandes de test (2), dont 1 en retard : ");
  });

  it("deux tests en retard : pluriel", () => {
    const h = rendre(
      file({
        aAppeler: [{ ...essai, delai: retard }, carte({ id: "t2", test: true, delai: retard })],
      }),
    );
    expect(h).toContain("Demandes de test (2), dont 2 en retard : ");
  });

  it("aucun test en retard (même si une vraie l'est) : replié, sans compteur", () => {
    const h = rendre(file({ aAppeler: [essai, { ...vraie, delai: retard }] }));
    expect(h).not.toMatch(/<details[^>]* open/);
    expect(h).not.toContain("en retard");
  });

  it("aucun test : aucun bloc", () => {
    expect(rendre(file({ aAppeler: [vraie] }))).not.toContain("<details");
  });
});
