// @vitest-environment node

/**
 * Verrou — le TEXTE d'un gabarit signable ne change pas sans qu'on tranche.
 *
 * ## Le défaut, et il vient d'arriver
 *
 * `gabarit-versions.ts` porte, depuis le 16/08, une règle d'usage écrite noir
 * sur blanc dans son propre en-tête :
 *
 * > **Toute modification du TEXTE RENDU d'une pièce de cette table impose
 * > d'incrémenter sa version.**
 *
 * Le 09/09, trois clauses de fond ont été ajoutées au contrat de sous-traitance
 * — délai de paiement, fait générateur, mandat de facturation — et la table
 * n'a pas bougé. La règle était à l'endroit exact où elle se lit, elle n'a
 * rien empêché.
 *
 * 🔑 **Un commentaire ne protège pas un autre fichier.** C'est le motif du
 * `server-only` qui tuait deux crons en silence : la consigne existait, et rien
 * ne l'EXÉCUTAIT. Ce fichier l'exécute.
 *
 * ## Ce que coûte l'oubli
 *
 * `exemplaire-signe.ts` rejoue l'instantané des données à travers le composant
 * de rendu D'AUJOURD'HUI. Si le texte a changé depuis la signature et que la
 * version n'a pas bougé, le système croit la pièce reproductible : il produit
 * une copie « signée » portant des clauses que le signataire n'a jamais lues,
 * dont l'empreinte scellée ne correspond plus. La version est la seule chose
 * qui le fait refuser.
 *
 * ## Pourquoi une EMPREINTE, et pas une lecture du texte
 *
 * Lire « le texte rendu » d'un composant react-pdf demanderait de l'exécuter,
 * avec ses données, ses conditions et ses variantes — un rendu par branche.
 * L'empreinte du SOURCE, commentaires retirés et espaces normalisés, répond à
 * une question plus modeste et suffisante : **est-ce que ce fichier a changé
 * depuis la dernière fois que quelqu'un a tranché ?**
 *
 * ⚠️ ELLE PEUT DONC ROUGIR SUR UN CHANGEMENT PUREMENT COSMÉTIQUE — un renommage
 * de variable, un import déplacé. C'est assumé, et c'est même le bon
 * compromis : le rouge n'est pas un verdict, c'est une QUESTION, et le message
 * porte les deux réponses possibles. Une garde qui pose une question à laquelle
 * on répond en une ligne coûte infiniment moins qu'une clause réécrite
 * rétroactivement sous la signature de quelqu'un.
 *
 * ⚠️ Les commentaires sont retirés AVANT de mesurer. Sans ça, documenter la
 * garde ferait rougir la garde — piège déjà payé deux fois dans ce dépôt.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GABARITS_ARCHIVES, GABARITS_ARCHIVES_FORMATION } from "./archives";
import { GABARIT_VERSIONS, type TypeGabaritSignable } from "./gabarit-versions";

/** Fichier source de chaque pièce signable. Miroir de `COMPOSANTS`. */
const SOURCE: Readonly<Record<TypeGabaritSignable, string>> = {
  devis: "devis.tsx",
  convention: "convention.tsx",
  convention_tripartite: "convention-tripartite.tsx",
  contrat_formation: "contrat-formation.tsx",
  contrat_sous_traitance: "contrat-sous-traitance.tsx",
  contrat_travail: "contrat-travail.tsx",
  releve_connexion: "releve-connexion.tsx",
  lettre_mission: "lettre-mission.tsx",
  mandat_opco: "mandat-opco.tsx",
  autorisation_captation: "autorisation-captation.tsx",
  facture: "facture.tsx",
};

/**
 * Empreinte ATTENDUE de chaque gabarit, avec la version sous laquelle elle a
 * été relevée.
 *
 * ⚠️ CE QU'IL FAUT FAIRE QUAND CE TEST ROUGIT — les deux réponses, et une seule
 * est correcte selon le cas :
 *
 *   · le texte a changé pour de bon (clause ajoutée, mention reformulée,
 *     section renumérotée — tout ce qu'un SIGNATAIRE verrait autrement) :
 *     incrémenter la version dans `GABARIT_VERSIONS`, ajouter sa ligne
 *     d'historique, PUIS reporter la nouvelle empreinte ici ;
 *
 *   · le changement est cosmétique (style, commentaire, renommage, import) :
 *     reporter la nouvelle empreinte ici SANS toucher à la version. Une version
 *     qui bouge sans raison refuse des exemplaires parfaitement fidèles, et une
 *     garde qui refuse à tort finit désarmée.
 *
 * ⛔ Ce qu'il ne faut JAMAIS faire : retirer une entrée de cette table pour
 * faire passer le test. Le contrôle deviendrait vert en ne regardant plus rien.
 */
const EMPREINTES: Readonly<
  Record<TypeGabaritSignable, { readonly sha: string; readonly version: number }>
> = {
  devis: {
    // v5 — 17/11/2026 : bloc « Conditions particulières » (devis classique), phrase de primauté
    // lue dans la photo (`data.phrasePrimaute`, nulle tant que le fondateur ne l'a pas validée,
    // sans changement de version à l'allumage), mention dans le « Bon pour accord » ; v4 archivée.
    // (v4 — 07/11/2026 : bloc « Formule retenue par le client » (choix scellé, totaux, récurrent,
    // empreinte du choix) imprimé sur l'exemplaire signé d'un devis à formules ; texte rendu
    // changé (branche de fond ajoutée) donc incrément ; v3 archivée.
    // (v3 — 06/11/2026 : devis à formules, formules A et B côte à côte, lot 3 ; v2 archivée.)
    // (v2 — 16/10/2026 : mention handicap, L15, NC12 ; v1 archivée.)
    // Mise en page seule (08/11/2026, texte rendu INCHANGÉ → version 4 conservée) : le bloc
    // « Formule retenue » sort du cadre insécable « Bon pour accord » (`choixBox`, sécable).
    // v6 — 18/11/2026 : refonte au style de la charte 2027 (`charte/v1`), libellés simplifiés,
    // phrases juridiques et montants repris mot pour mot ; v5 archivée (`archives/devis.v5.tsx`).
    // (v5 — 17/11/2026 : bloc « Conditions particulières », sha d6eb37c8… : voir EMPREINTES_ARCHIVES.)
    // Taux de TVA décimaux à la française (« 5,5 % », 18/11/2026) : v6 PAS ENCORE EN LIGNE,
    // aucun exemplaire signé sous v6 → empreinte reportée SANS incrément (version 6 conservée).
    // v7 — 29/12/2026 : formule de tête le slogan court (`SLOGAN_AXION_COURT`) au lieu du défaut
    // « Organisme de formation » ; v6 archivée (`archives/devis.v6.tsx`, sha 7177c2a2…).
    // v8 — 30/12/2026 : nouveau dessin (charte v2), « l'organisme » remplacé par la raison sociale ;
    // v7 archivée (`archives/devis.v7.tsx`).
    // v9 — 30/12/2026 : dessin accepté (charte v3, REFONTE-481), contenu inchangé ; v8 archivée
    // (`archives/devis.v8.tsx`).
    // Relevée de nouveau (REFONTE-490) : retouches de mise en page, v9 et v5 pas encore en service.
    // Empreinte relevée sans changer la version (REFONTE-467) : le total de ligne passe par
    // `htLigneCents`, comme les totaux. La v8 n'est pas encore en service (branche non
    // fusionnée) : aucune pièce signée ou émise ne la porte.
    sha: "d27d37084381146eca35ca948f4bd2d6d81e365d4e464c3abf364a213eeb2cd2",
    version: 9,
  },
  convention: {
    // v9 — 25/11/2026 : § 3, paragraphe de la garantie de remboursement de la Journée IA
    // (`TEXTE_GARANTIE_JOURNEE_IA`, CGV 47.10), imprimé seulement si `data.journeeIa === true` ;
    // v8 archivée.
    // (v8 — 19/11/2026 : clause financeur (§ 5), clause 5 bis et ligne Qualiopi imprimées seulement
    // si la certification est obtenue à la génération (`data.certificationObtenue`), texte des
    // clauses inchangé et gardé ; v7 archivée.
    // (v7 — 18/11/2026 : refonte au style de la charte 2027 (`charte/v1`), texte inchangé.
    // v6 — 16/10/2026 : mention handicap, L15, NC12. v5 — 04/10/2026 : clause de condition suspensive OPCO.)
    // v10 — 26/11/2026 : l'acompte versé reste acquis en cas d'annulation, sans condition de délai
    // (§ 4) ; dédit formation facturé à part, ni imputable ni pris en charge par un OPCO ; v9 archivée.
    // (v9 — 25/11/2026 : paragraphe de la garantie Journée IA, § 3.)
    // v11 — 26/11/2026 : la personne morale non professionnelle perd aussi l'acompte (§ 4), avec
    // clause réciproque (acompte rendu + indemnité égale si l'organisme annule hors force majeure) ;
    // v10 archivée.
    // v12 — 26/11/2026 : l'organisme REPORTE au lieu d'annuler (2 dates sous 3 mois, sans frais,
    // acompte reporté ; CGV 46.4) ; v11 archivée.
    // v13 — 11/12/2026 : le paragraphe Journée IA (`TEXTE_GARANTIE_JOURNEE_IA`, constante vivante)
    // passe à la règle des 10 000 € HT par an ; le SOURCE est inchangé (même empreinte), mais le
    // texte RENDU change : incrément, v12 archivée, archives v9 à v12 figées sur l'ancien paragraphe.
    // v14 — 30/12/2026 : dessin accepté (charte v3, REFONTE-486) ; v13 archivée.
    sha: "d98c4ca5a3c4de83c97b634a6ca7fbcf0eb0a4257ac7bd907eee081523009901",
    version: 14,
  },
  convention_tripartite: {
    // v7 — 18/11/2026 : refonte au style de la charte 2027, texte inchangé ; v6 archivée.
    // (v6 — 16/10/2026 : même mention handicap, mot pour mot.)
    // v8 — 26/11/2026 : même règle de l'acompte acquis (§ 4), mot pour mot ; v7 archivée.
    // v9 — 26/11/2026 : même règle de l'acompte et même clause réciproque (§ 4), mot pour mot ;
    // v8 archivée.
    // v10 — 26/11/2026 : même règle de report sans frais (§ 4), mot pour mot ; v9 archivée.
    // v11 — 30/12/2026 : même dessin ; v10 archivée.
    sha: "5063d4fb4fcd436a35228ab54132fb6e8345e4615114235e5a4fb5721881960c",
    version: 11,
  },
  contrat_formation: {
    // v3 — 18/11/2026 : refonte au style de la charte 2027, texte inchangé ; v2 archivée.
    // (v2 — 30/09/2026 : citations juridiques corrigées.)
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; v3 archivée.
    sha: "10eea6d467cf7a0b021ed73630a6aed0f146b9e6e7964c01aa83602cd5a39c38",
    version: 4,
  },
  contrat_sous_traitance: {
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; drapeau `dessin`, version 2 conservée (la 3 est arrêtée pour le contrat-cadre).
    sha: "f1063da8549cb31439c8087999e6bbd3a4e48f11aed3a63800379ef5f768bb38",
    version: 2,
  },
  contrat_travail: {
    // v2 — 13/09/2026 : la période d'essai porte son UNITÉ (cf. GABARIT_VERSIONS).
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; v2 archivée.
    sha: "90adcccdea6a6bf3ff5fd96c475b7bc013c7df8696fafc120d252b381225aaab",
    version: 3,
  },
  releve_connexion: {
    // v2 — 30/09/2026 : citations juridiques corrigées ; v1 archivée.
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; v2 archivée.
    sha: "75b697bea71f0785c61f1f06a35f2f2eb3db8d92e04e908331a1cd6254159cd9",
    version: 3,
  },
  lettre_mission: {
    // v4 — 01/01/2027, REFONTE-525 : dessin accepté (charte v3), textes inchangés ; v1 archivée.
    sha: "91d5d8523095b6a1dff56cc3b2597f56e7c92acec16114a5b9d025af551a6fdd",
    version: 4,
  },
  mandat_opco: {
    // v1 — 04/10/2026 : premier texte (INT-T66-A), avec les trois ajouts de la juriste
    // (issue 656, commentaire 5981375404) intégrés AVANT toute émission : reste en v1.
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; v1 archivée.
    sha: "4b390b2da306048d6a4a3d27a5dc7aed6d496c97a8b1749a861f9a778710c973",
    version: 2,
  },
  autorisation_captation: {
    // v1 — 10/10/2026 (S6a) : entrée dans la table, texte d'origine relevé tel quel.
    // REFONTE-513 (31/12/2026) : nouveau dessin (charte v3), textes inchangés ; v1 archivée.
    sha: "07ad91029eb06077888166540ecff3dd330fc4f38c4724f024ba613f22b09dd2",
    version: 2,
  },
  facture: {
    // v2 — 18/11/2026 : refonte au style de la charte 2027 (mise en page seule, intitulés,
    // montants et mentions inchangés ; facture ET avoir) ; v1 archivée (`archives/facture.v1.tsx`).
    // v3 — 29/12/2026 : même formule de tête, facture ET avoir ; v2 archivée.
    // v4 — 30/12/2026 : nouveau dessin (charte v2), facture ET avoir ; v3 archivée.
    // v5 — 30/12/2026 : dessin accepté (charte v3, REFONTE-481), facture ET avoir ; v4 archivée.
    // Empreinte relevée sans changer la version (REFONTE-467) : le total de ligne passe par
    // `htLigneCents`, comme les totaux. La v4 n'est pas encore en service (branche non
    // fusionnée) : aucune pièce signée ou émise ne la porte.
    // Relevée de nouveau (REFONTE-490) : retouches de mise en page, v5 pas encore en service.
    sha: "c9dbe54eaf2128f8e3585f0fc7527834adc07b85d9a9e9810989c8d02d6b24fc",
    version: 5,
  },
};

/**
 * Retire commentaires de bloc et de ligne, puis normalise les espaces.
 *
 * 🔑 Les deux moitiés comptent. Sans le retrait des commentaires, écrire la
 * documentation d'une clause ferait rougir la garde — on apprendrait à ne plus
 * documenter. Sans la normalisation des espaces, Prettier ferait rougir un
 * texte inchangé : ce dépôt a déjà payé deux fois un témoin qui dépendait du
 * formatage.
 */
function texteMesurable(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function empreinte(fichier: string): string {
  const chemin = join(
    process.cwd(),
    "src",
    "server",
    "qualiopi",
    "documents",
    "templates",
    fichier,
  );
  return createHash("sha256")
    .update(texteMesurable(readFileSync(chemin, "utf8")), "utf8")
    .digest("hex");
}

const TYPES = Object.keys(GABARIT_VERSIONS) as TypeGabaritSignable[];

describe("le texte d'un gabarit signable ne change pas sans qu'on tranche", () => {
  it("🔑 la table des sources couvre EXACTEMENT les pièces signables", () => {
    // Contre-témoin d'exhaustivité : une pièce ajoutée à `GABARIT_VERSIONS` et
    // oubliée ici échapperait entièrement au contrôle, en silence.
    expect(Object.keys(SOURCE).sort()).toEqual([...TYPES].sort());
    expect(Object.keys(EMPREINTES).sort()).toEqual([...TYPES].sort());
  });

  it("🔑 chaque source est LUE et rend un texte non vide", () => {
    // Sans ce témoin, un chemin devenu faux ferait lever `readFileSync` — ou,
    // pire, rendrait une chaîne vide dont l'empreinte serait stable et fausse.
    for (const type of TYPES) {
      const texte = texteMesurable(
        readFileSync(
          join(process.cwd(), "src", "server", "qualiopi", "documents", "templates", SOURCE[type]),
          "utf8",
        ),
      );
      expect(texte.length, `${SOURCE[type]} : source vide ou illisible`).toBeGreaterThan(500);
    }
  });

  it("🔴 aucun gabarit n'a changé depuis la dernière décision", () => {
    const derives = TYPES.filter(
      (t) => EMPREINTES[t].sha !== "" && empreinte(SOURCE[t]) !== EMPREINTES[t].sha,
    );
    expect(
      derives.map((t) => `${t} (${SOURCE[t]}) → ${empreinte(SOURCE[t])}`),
      "Le TEXTE d'un ou plusieurs gabarits signables a changé.\n" +
        "  · s'il s'agit d'une modification de FOND — clause ajoutée, mention " +
        "reformulée, section renumérotée, tout ce qu'un SIGNATAIRE verrait " +
        "autrement — incrémentez sa version dans `GABARIT_VERSIONS`, ajoutez sa " +
        "ligne d'historique, PUIS reportez l'empreinte ci-dessus dans `EMPREINTES`. " +
        "Sans l'incrément, les exemplaires déjà signés seront re-rendus avec des " +
        "clauses que leurs signataires n'ont jamais lues.\n" +
        "  · s'il s'agit d'un changement COSMÉTIQUE — style, commentaire, " +
        "renommage, import — reportez l'empreinte SANS toucher à la version.",
    ).toEqual([]);
  });

  it("🔴 l'empreinte relevée correspond à la version en vigueur", () => {
    // Le piège que ce test ferme : reporter une nouvelle empreinte SANS
    // incrémenter, sur un changement de fond. Les deux colonnes doivent bouger
    // ensemble, et cette assertion rend l'oubli visible à la relecture.
    for (const type of TYPES) {
      expect(
        EMPREINTES[type].version,
        `${type} : l'empreinte a été relevée sous la version ${EMPREINTES[type].version}, ` +
          `mais la table en vigueur dit ${GABARIT_VERSIONS[type]}. L'une des deux n'a pas été mise à jour.`,
      ).toBe(GABARIT_VERSIONS[type]);
    }
  });

  it("🔑 CONTRE-TÉMOIN : l'empreinte SAIT voir une modification", async () => {
    // Le test principal compare des valeurs égales. S'il cessait de mesurer —
    // chemin faux, normalisation qui avale tout — il resterait vert en ne
    // regardant plus rien. On FABRIQUE donc la modification qu'il prétend voir,
    // au lieu de l'emprunter au dépôt.
    const source = readFileSync(
      join(
        process.cwd(),
        "src",
        "server",
        "qualiopi",
        "documents",
        "templates",
        SOURCE.contrat_sous_traitance,
      ),
      "utf8",
    );
    const avant = createHash("sha256").update(texteMesurable(source), "utf8").digest("hex");
    const apres = createHash("sha256")
      .update(texteMesurable(source.replace("Délai de paiement", "Délai de règlement")), "utf8")
      .digest("hex");
    expect(apres, "changer un mot du contrat ne change pas son empreinte").not.toBe(avant);
  });

  it("🔑 CONTRE-TÉMOIN : un COMMENTAIRE ne change PAS l'empreinte", () => {
    // L'autre moitié, et elle est aussi importante : si documenter une clause
    // faisait rougir la garde, on apprendrait à ne plus documenter.
    const source = readFileSync(
      join(
        process.cwd(),
        "src",
        "server",
        "qualiopi",
        "documents",
        "templates",
        SOURCE.contrat_sous_traitance,
      ),
      "utf8",
    );
    const avecCommentaire = `// note ajoutée par le test\n${source}`;
    expect(texteMesurable(avecCommentaire)).toBe(texteMesurable(source));
  });
});

/**
 * Empreintes des gabarits ARCHIVÉS — une version déjà signée ne change JAMAIS.
 *
 * 🔴 2026-09-30. Ces fichiers rendent l'exemplaire signé de pièces DÉJÀ
 * signées (dont la convention `AXI-DOC-2026-039`, v2). Contrairement à la table
 * `EMPREINTES` ci-dessus, il n'y a ici qu'une seule réponse possible quand le
 * test rougit : **annuler la modification**. Il n'existe pas de retouche
 * « cosmétique » d'un texte déjà signé qu'on puisse accepter sans preuve — le
 * témoin octet pour octet est
 * `__tests__/pieces-signees-restent-reproductibles.spec.tsx`.
 *
 * ⛔ Ne jamais mettre à jour une empreinte de cette table, ni retirer une
 * entrée pour faire passer le test.
 */
const EMPREINTES_ARCHIVES: Readonly<Record<string, string>> = {
  "convention.v2.tsx": "3455697cb2369aa22b07547038910e3987533520891f184b68b170f2067c48cd",
  "convention-tripartite.v2.tsx":
    "7d742470ca75e388c089185b43ec39852744ac22bd36b411ebf6a1b33544982c",
  "convention.v3.tsx": "3dcbfec9920cd196164c5d91111044656f6c717709b294453780a57c6baccdc3",
  "convention-tripartite.v3.tsx":
    "72db3db385ee38f6172f44d52c04d3e5a3488af2212c46a27a655a8119f0772c",
  "convention.v4.tsx": "4f4a212643f49e4873bae2517b28dfaceab218057e6c9895287e4005798c4b1c",
  "convention-tripartite.v4.tsx":
    "fb7fa23dae608dc04921190e5e0538373fc94615bc228f145354c4cda53b154e",
  "convention.v5.tsx": "12e956e39f7a868b8bdf5ecddb599f0fe389add85c280469e1bbad74952560ee",
  "convention-tripartite.v5.tsx":
    "b46c9072efe9f2013c499629f2af2364e6d56a92a3c35f83c353c5dfb16817d4",
  "devis.v1.tsx": "bfd05ad0ef5d538342d23a8deeff1b69f10c8fb9acdad6f5dd88a1cb79fc1f90",
  // Copie conforme du gabarit courant du 06/11/2026 (empreinte identique à celle de la v2 courante).
  "devis.v2.tsx": "c702f29f1febb462cc3461591a8704b13c1512fa0e42b18219febccac6d4c811",
  // 07/11/2026 : copie conforme du gabarit courant d'avant le bloc « Formule retenue » (empreinte
  // identique à celle de l'ancienne v3 courante, 70f99c86…).
  "devis.v3.tsx": "70f99c862cad6bc0fa9b2f7473a06bc4d05b665e57b41e52d0a24f791d3815f9",
  // 17/11/2026 : copie conforme du gabarit courant d'avant le bloc « Conditions particulières »
  // (empreinte identique à celle de l'ancienne v4 courante, 29aaf995…).
  "devis.v4.tsx": "29aaf995b338ad278f5fe8a739737f0c13e9121cd3cbfec782b384ba5cec146b",
  // 18/11/2026 : copie conforme du gabarit courant d'avant la refonte charte 2027 (empreinte
  // identique à celle de l'ancienne v5 courante, d6eb37c8…).
  "devis.v5.tsx": "d6eb37c85d2826d7e4518ea54ec80b3ef5ac2908f87dd8c490d7201c2f72a141",
  // 29/12/2026 : copies conformes des gabarits courants d'avant la nouvelle formule de tête
  // (empreintes identiques à celles des anciennes v6 et v2 courantes).
  "devis.v6.tsx": "7177c2a2e65e795710c5c7621ec55fcc1400801a93ccffcd5a3b8d18793d57e5",
  "facture.v2.tsx": "1b610d823f1a3e64328eb021e61c698dcebccce5f5b4764d53c8181341d9ce6b",
  // 30/12/2026 : copies conformes des gabarits courants d'avant la charte v2 (slogan figé en
  // toutes lettres dans le fichier).
  "devis.v7.tsx": "2bb59b2cebf0b78cb14f4313a162d64949aff08391203da99bcc7324efa97635",
  "facture.v3.tsx": "5f7d4c10e5dd981bb0faed2e673221540bca9a43ce49d2ebfe70f683e70eb129",
  // 30/12/2026 (REFONTE-481) : copies conformes des gabarits v8 / v4 d'avant la charte v3.
  "devis.v8.tsx": "09c674a8e1fcb984c0522657ef205dc4f86f1050af80ff39a893de6b62b018ce",
  "facture.v4.tsx": "0d93db319ec64a7ca875b2fcfbc2aff64ca2a3cb5aa8df386e8133b976a806c9",
  // 18/11/2026 : copie conforme du gabarit courant d'avant la refonte charte 2027.
  "facture.v1.tsx": "457cd2272ed81f208e85388ba401a138dbb48a6b8454a817facdee3b91fc8d39",
  // 18/11/2026 : copies conformes des gabarits courants d'avant la refonte charte 2027 (seule
  // différence : la mention légale de tête est figée dans le fichier).
  "convention.v6.tsx": "ecfd0277704317e97b34c135203f42f246f7fa932d4bb9887c7e9bb3a2bc5218",
  // 19/11/2026 : copie conforme du gabarit courant du 18/11, mention figée.
  "convention.v7.tsx": "73047fbf99819d59ed81b2a7523e1c960b51c80921a085d14a24983b8cd2bf1c",
  // 25/11/2026 : copie conforme du gabarit courant du 19/11, mention figée.
  "convention.v8.tsx": "6f5bccb9116ff3846249fba85bc95369ab8b1f236c4bf650262a5bc8e159c86c",
  // 26/11/2026 : copies conformes des gabarits courants d'avant la règle de l'acompte acquis
  // (mention légale figée dans le fichier).
  // ⚠️ 11/12/2026 — SEULE mise à jour assumée de v9, v10 et v11 (relecture #3576, C1) : ces trois
  // archives importaient la constante VIVANTE `TEXTE_GARANTIE_JOURNEE_IA`, donc n'étaient figées
  // qu'en apparence ; la réécrire (règle des 10 000 €) aurait réécrit les conventions Journée IA
  // déjà signées. Elles lisent désormais `garantie-journee-ia-figee.ts` (ancien paragraphe en toutes
  // lettres) : le texte IMPRIMÉ redevient, mot pour mot, celui qui a été signé. Preuve par le rendu :
  // `__tests__/convention-garantie-journee-ia.spec.tsx`. Anciennes empreintes : v9 4bd0a3df…,
  // v10 58b6650e…, v11 5bddc282….
  "convention.v9.tsx": "f1bcfadd21cc19a0b6104c58c04594d40aca2d35491fdc0b024908efc414fbaf",
  // 26/11/2026 : copies conformes des gabarits courants d'avant la réciprocité non-professionnel
  // (mention légale figée dans le fichier).
  "convention.v10.tsx": "2753a43e970dccc48417693627e4ec730c2085c265210f6194cf524e6338e5f2",
  // 26/11/2026 : copies conformes des gabarits courants d'avant le report à l'initiative d'Axion-IA.
  "convention.v11.tsx": "b8889e845b56b2c2c6bd4077ab1288b7e4550676b8c61456a2be18b70c2e1d44",
  // 11/12/2026 : copie conforme du gabarit courant d'avant la règle des 10 000 € (v13), mention
  // légale et paragraphe Journée IA figés.
  "convention.v12.tsx": "4e82712ade135a59758787ca63229afe20ce6dfc40ac067c19067571b2a06b7e",
  "convention.v13.tsx": "25c09a294af171e6602d5afffe55c19b70aa38a7f2c059f3cdfbe1d9f1c3fd23",
  "convention-tripartite.v10.tsx":
    "a7d7c9152efa7ded6a5c4cc46f097004fc1c466be78ed79784b7e2c134cc6771",
  // REFONTE-486 : contrat-cadre v4 et lettre v3 gardent leur numéro ; la photo sans `dessin`
  // se rejoue avec ces copies du premier dessin.
  "contrat-cadre.v4-premier-dessin.tsx":
    "2c8a6ec6e91f2ba9f9f2f0c802301b445e726c5c9eeaf683aed2b19bfed4eba6",
  "lettre-mission-v2.v3-premier-dessin.tsx":
    "d36f90c00185f0e8696396628264afc469c8b0be8202d28ad68d96f8ca41f10e",
  "garantie-journee-ia-figee-v13.ts":
    "64bd24a28535859fa8e1da4b6ce2523952e85f27b56870f775975acf94bfcfd7",
  "convention-tripartite.v9.tsx":
    "434bb7584074d52abb58151cc783fbcd9a6b58ddf3efdc8d690ccefbbc45ef21",
  "convention-tripartite.v8.tsx":
    "d972d3180bbcea219ae21c3aebb3398486a333e185c02eea2d621a5d06445081",
  "convention-tripartite.v7.tsx":
    "1c9a167628836c062e5af9a11cf1f52998325b65682ece4efe6fe231bbc11ac5",
  "convention-tripartite.v6.tsx":
    "e994a458883987781d2b3b4b4d2d2c00dc782ee8248fe75d6846b4544f4a7660",
  "contrat-formation.v2.tsx": "50a48f4ac853f805ab112d463ae15a2a61c5548eb02231db18aee78b420b3fa3",
  "contrat-formation.v1.tsx": "4afe9d19dac33437e8970ecbad091af861e8a5bce4f01b35ac4fceaed264e4cd",
  "releve-connexion.v1.tsx": "958909a208a6f56c286c67f68694982e9668b48232872553c683ac68aee44ae7",
  // 18/11/2026 : copies conformes des cinq gabarits de formation d'avant la charte 2027
  // (programme, convocation, attestations, certificat : pièces non signables, v1 archivées).
  "programme-formation.v1.tsx": "b069b4582c5e5d697ffcc9e495a465a013aeb6cbfe0ca058710a66cfa07583c5",
  "convocation.v1.tsx": "bd97002b7b8f1133a50451bb28b7e2b91466b808e942f29fde694210c06ce0b6",
  // 28/12/2026 : copie conforme de la convocation d'avant l'information sur l'espace client (v3).
  "convocation.v2.tsx": "ac314a8db9c0fdc7550a22a05519ee202a92d304f98acc0414220991eb85bf66",
  "attestation.v1.tsx": "e4ea5ce69f7bd3e7dddd13df615544fd638c97202dd945dac5ec50c78de76e56",
  "attestation-partielle.v1.tsx":
    "1835ed08d7fda3ff9a19754ea6efcdafb9cae18302f81333a7bb45aca8c74aa8",
  "certificat-realisation.v1.tsx":
    "e6db1484b612ac9cf972b6e6f47e3552bcfd621d3ae3b13f7a73b7ea1ad5a107",
  // 30/12/2026 (REFONTE-483) : copies conformes des gabarits v2 d'avant le dessin « attestation et
  // certificat » (charte v3).
  "attestation.v2.tsx": "88b0b2a2a71b602b6b844d4014d6aa855395a8594e5430eae6779bcce9471d5f",
  "attestation-partielle.v2.tsx":
    "49761977fec64913f1d1d83e0f79e6bfd6583ea335c64170f1345898524ed092",
  "certificat-realisation.v2.tsx":
    "0d2bd1ef48d2364a9de2695cc2f5745a40abb7c6f7d1f7cff9bb5f7410ccf8d0",
  // 30/12/2026 : programme v2 et convocation v3, d'avant le dessin charte v3 (REFONTE-493).
  "programme-formation.v2.tsx": "21637ac32b6e3b484cba889ee6eb016993246f1825bc15f7b5233fadbc14d3ee",
  "programme-formation.v3.tsx": "70c35cfe6ed0335abd4729c2c1d216bd2900c3095a8dfe97ef8c5e95ca0c7585",
  "convocation.v4.tsx": "e4b4ed4ca5b5a92e46ca73094081eacd79e6f87d663c217c13fe8a0bf51cb410",
  "emargement.v1.tsx": "a44d2c1e95e1898c12952c792282dca945e3d4fef140b0b3be675cc144ab64ef",
  "convocation.v3.tsx": "18b5c8e97a64111097a2ca0773bc60d77b17869820b426248c784d2aabbce93c",
  "mentions-figees.ts": "6f570713a14786affb5a2a2bc2dd73f61e0ff1546dcf9ab896917ff03eb6f199",
  // 11/12/2026 : ancien paragraphe Journée IA des conventions v9 à v12, en toutes lettres.
  "garantie-journee-ia-figee.ts":
    "614bf844b89c03ede367edc652f0bcb0a85740a1101565399f37f9fe123454f8",
  // 31/12/2026 (REFONTE-513) : copie d'avant le nouveau dessin.
  "contrat-formation.v3.tsx": "a4152c2d5921b4db12534a01b79e562b3bc1f19197019919f9188bb274901890",
  // 31/12/2026 (REFONTE-513) : copie d'avant le nouveau dessin.
  "contrat-travail.v2.tsx": "ccf8d5714c07a539301e6173e467fddb7ba7f1cbbd4381479dbacf344107e8da",
  // 31/12/2026 (REFONTE-513) : copie d'avant le nouveau dessin.
  "releve-connexion.v2.tsx": "afec34464b9806a80bbccebe0821129c8bae402370209ab2f879a9f404197f8b",
  // 31/12/2026 (REFONTE-513) : copie d'avant le nouveau dessin.
  "autorisation-captation.v1.tsx":
    "6a15a48290dfd6fd336474e4148d41c46465b0a0c39a7b2523bb3e96e36bb687",
  // 31/12/2026 (REFONTE-513) : copie d'avant le nouveau dessin.
  "mandat-opco.v1.tsx": "4dd579e7482421bab92aabc49d9e2a0b76e987f5cad2bc7bc791b861d5b68945",
  // 31/12/2026 (REFONTE-513) : premier dessin, choisi par la photo (`dessin` absent).
  "contrat-sous-traitance.v2-premier-dessin.tsx":
    "826c87dd9c49c4d2424bfb8a9457e22bd6b99cbb8c14752e6588fb05a01136eb",
  // 01/01/2027 (REFONTE-525) : copie d'avant le nouveau dessin (empreinte de l'ancienne v1).
  "lettre-mission.v1.tsx": "5ecd3292d85abac664088d4ef4648748c63de2a3a6330f86f11cc6a09a96fd9c",
};

describe("⛔ le texte d'une version ARCHIVÉE ne change jamais", () => {
  const archive = (fichier: string): string =>
    createHash("sha256")
      .update(
        texteMesurable(
          readFileSync(
            join(
              process.cwd(),
              "src",
              "server",
              "qualiopi",
              "documents",
              "templates",
              "archives",
              fichier,
            ),
            "utf8",
          ),
        ),
        "utf8",
      )
      .digest("hex");

  it("🔑 chaque version inscrite au registre a son empreinte figée, et réciproquement", () => {
    const inscrits = Object.values(GABARITS_ARCHIVES).flatMap((parVersion) =>
      Object.values(parVersion ?? {}).map((a) => a.fichier),
    );
    const inscritsFormation = Object.values(GABARITS_ARCHIVES_FORMATION).flatMap((parVersion) =>
      Object.values(parVersion).map((a) => a.fichier),
    );
    expect(
      [
        ...inscrits,
        ...inscritsFormation,
        "mentions-figees.ts",
        "garantie-journee-ia-figee.ts",
        "garantie-journee-ia-figee-v13.ts",
        // Versions arrêtées dont le numéro est imprimé : le premier dessin se choisit par la
        // photo (`dessin` absent), pas par le registre.
        "contrat-cadre.v4-premier-dessin.tsx",
        "lettre-mission-v2.v3-premier-dessin.tsx",
        "contrat-sous-traitance.v2-premier-dessin.tsx",
      ].sort(),
    ).toEqual(Object.keys(EMPREINTES_ARCHIVES).sort());
  });

  it("🔴 aucun fichier archivé n'a changé", () => {
    const modifies = Object.entries(EMPREINTES_ARCHIVES)
      .filter(([fichier, sha]) => archive(fichier) !== sha)
      .map(([fichier]) => `${fichier} → ${archive(fichier)}`);
    expect(
      modifies,
      "Un gabarit ARCHIVÉ a changé. Il rend l'exemplaire de pièces DÉJÀ SIGNÉES : " +
        "annulez la modification. Pour faire évoluer le texte, retouchez le gabarit " +
        "COURANT et incrémentez sa version (cf. `gabarit-versions.ts`).",
    ).toEqual([]);
  });

  it("🔑 on n'archive que des versions ANTÉRIEURES à la version courante", () => {
    for (const [type, parVersion] of Object.entries(GABARITS_ARCHIVES)) {
      for (const v of Object.keys(parVersion ?? {}).map(Number)) {
        expect(v, `${type} v${v}`).toBeLessThan(GABARIT_VERSIONS[type as TypeGabaritSignable]);
        expect(Number.isInteger(v) && v >= 1, `${type} v${v}`).toBe(true);
      }
    }
  });

  it("🔑 CONTRE-TÉMOIN : l'empreinte d'une archive voit un mot changé", () => {
    const source = readFileSync(
      join(
        process.cwd(),
        "src",
        "server",
        "qualiopi",
        "documents",
        "templates",
        "archives",
        "mentions-figees.ts",
      ),
      "utf8",
    );
    expect(texteMesurable(source.replaceAll("L.6353-2", "D.6353-1"))).not.toBe(
      texteMesurable(source),
    );
  });
});

/**
 * 🔑 Module de style `charte/v1` — GELÉ.
 *
 * Les gabarits signables (le devis depuis la v6) s'appuient sur lui : changer une couleur, un
 * espace ou un composant change le rendu d'une pièce, y compris au re-rendu d'un exemplaire
 * courant. Même mesure que `EMPREINTES_ARCHIVES` (commentaires et espaces ignorés).
 *
 * ⛔ Ne jamais mettre à jour une empreinte de cette table. Une évolution de style crée un
 * dossier `charte/v2` (et, pour chaque gabarit qui l'adopte, une nouvelle version archivée).
 */
const EMPREINTES_CHARTES: Readonly<Record<string, string>> = {
  "composants.tsx": "3161ef5454705d13df3d8a584e858a4c803b1edc7b51b993ab409891214afc6c",
  "couleurs.ts": "2bf575a228ce03d7bcf027a692b2d22a055956d4f0be7f9cc87ccd0a60e8c4e3",
  "index.ts": "edcf9558e5c55aed54571c639ca78dbc097bc12bb171778fb6625c76a7ae9428",
};

describe("⛔ le module de style charte/v1 est gelé", () => {
  const dossier = join(process.cwd(), "src", "server", "qualiopi", "documents", "charte", "v1");
  const empreinteCharte = (fichier: string): string =>
    createHash("sha256")
      .update(texteMesurable(readFileSync(join(dossier, fichier), "utf8")), "utf8")
      .digest("hex");

  it("🔑 chaque fichier non-test du dossier a son empreinte, et réciproquement", () => {
    const fichiers = readdirSync(dossier)
      .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.spec\.(ts|tsx)$/.test(f))
      .sort();
    expect(fichiers).toEqual(Object.keys(EMPREINTES_CHARTES).sort());
  });

  it("🔴 aucun fichier de charte/v1 n'a changé", () => {
    const modifies = Object.entries(EMPREINTES_CHARTES)
      .filter(([fichier, sha]) => empreinteCharte(fichier) !== sha)
      .map(([fichier]) => `${fichier} → ${empreinteCharte(fichier)}`);
    expect(
      modifies,
      "charte/v1 est GELÉ : annulez la modification, ou créez charte/v2 pour un nouveau style.",
    ).toEqual([]);
  });

  it("🔑 CONTRE-TÉMOIN : l'empreinte voit une couleur changée, pas un commentaire", () => {
    const source = readFileSync(join(dossier, "couleurs.ts"), "utf8");
    expect(texteMesurable(source.replace("#B23F16", "#B23F17"))).not.toBe(texteMesurable(source));
    expect(texteMesurable(source.replace("FIGÉES", "figées"))).toBe(texteMesurable(source));
  });
});

/**
 * 🔑 Ce dont dépend le DESSIN des devis v8 et v9 et des factures v4 et v5 (`charte/v2` pour les
 * archives, `charte/v3` pour les pièces courantes). Changer une de ces sources peut changer une pièce DÉJÀ ÉMISE à sa
 * régénération, ou l'exemplaire d'un devis signé. Un fichier AJOUTÉ à `charte/v2` ne rougit pas.
 */
const EMPREINTES_DESSIN_V8: Readonly<Record<string, string>> = {
  "src/server/qualiopi/documents/templates/v2027/composition-pieces.tsx":
    "177e4f3cfbb15a59c61665125918244859bf6cf1841d8bf34188c4a4b2d9cb31",
  "src/lib/brand/couleurs-marque.ts":
    "11076f1d5617affb1e7ef23df69bdc2b77e91ade78ddff7be59bec4cf9301e0e",
  "src/server/qualiopi/documents/charte/v2/composants.tsx":
    "e370c1a031c1ec92c98c2adeb958c26346fd2ec7641ac2b136461ff5ae2bfb4e",
  "src/server/qualiopi/documents/charte/v2/couleurs.ts":
    "3f0def1de8db74088970128a900fda8587caacffce683130b0e0110d269f4656",
  "src/server/qualiopi/documents/charte/v2/typo.ts":
    "1f8ad353c3d899f6bc9ee088f9928fc5beaed79dd06480d958cb479eef4e3b09",
  // Relevée de nouveau le 30/12/2026 (REFONTE-454) : ajout de `faireSuivreLesCaracteres` (449) ;
  // devis, facture et avoir rendus seuls : mêmes octets avant et après, v8 et v4 pas encore en ligne.
  "src/server/qualiopi/documents/charte/v2/polices.ts":
    "8c816caf109b1e956e3dc96243165d09c258ab91f0f34b335a9a091442f1e5fe",
  "src/server/qualiopi/documents/charte/v2/logo.ts":
    "e520a52a9430a3225a788cb30c15d0b896c9ce193599a69ca8b302c8a9693b17",
  "src/server/qualiopi/documents/charte/v2/index.ts":
    "d0db4d9b6b492ec19d73087a106bdfa7f66fdc1e63d39cc8164140d7689050eb",
  // 30/12/2026 (REFONTE-481) : dessin des devis v9 et factures v5 (charte v3).
  // Relevés de nouveau le 31/12/2026 (REFONTE-500 et 505) : options facultatives de l'autofacture
  // (`serre`, `emetteur`) ; devis, factures et avoirs : mêmes octets qu'avec les sources de `main`.
  "src/server/qualiopi/documents/charte/v3/bandeau.tsx":
    "666a96418be1f34f31153aabb09e62a4f661ca191233e5249cc4e5bbcc015dfa",
  "src/server/qualiopi/documents/charte/v3/composants.tsx":
    "fb962cf827c99d057b9d2fd632a3c79b3f3cb4e6eeb54a932b25d97ccd1b7584",
  "src/server/qualiopi/documents/charte/v3/couleurs.ts":
    "cbd514c124919b81929f170f95267a9269830c3e53c1c246324f48c94c3f401f",
  "src/server/qualiopi/documents/charte/v3/typo.ts":
    "da56c0e663702c4fd492813e9d96ed2505b84324b98bea37cadaed948baf1d4f",
  "src/server/qualiopi/documents/charte/v3/index.ts":
    "bf65c4f6d6d3de64119c0e6eed2e0aeb56f22ff935ea741d23990ca0bec21b29",
  // Les zones de signature du devis viennent du socle (REFONTE-490).
  "src/server/qualiopi/documents/base-layout.tsx":
    "00cbb47125b52d38d8636b6a924031827d86ff7ed54de8ba679f35c0b4902806",
  // 01/01/2027 (REFONTE-528) : dessin de la lettre de mission v4. Ces deux sources servent aussi
  // à d'autres pièces (contrats, conventions, pièces du dossier) : la même règle s'y applique.
  "src/server/qualiopi/documents/charte/v3/contrat.tsx":
    "970eb908bd7e9e277d1ca2658e6a7df7006ea1248669b509495a5c461fe0cf0f",
  "src/server/qualiopi/documents/charte/v3/dossier.tsx":
    "59e7ddaf9b41a8b9bdf3f986d0d4b5ab860ddf73730701e9672400c663ff12ac",
};

describe("⛔ le dessin des devis (v8, v9), factures (v4, v5) et lettre (v4) ne change pas sans qu'on tranche", () => {
  const mesure = (chemin: string): string =>
    createHash("sha256")
      .update(texteMesurable(readFileSync(join(process.cwd(), chemin), "utf8")), "utf8")
      .digest("hex");

  it("🔴 aucune dépendance du dessin n'a changé", () => {
    const modifies = Object.entries(EMPREINTES_DESSIN_V8)
      .filter(([chemin, sha]) => mesure(chemin) !== sha)
      .map(([chemin]) => `${chemin} → ${mesure(chemin)}`);
    expect(
      modifies,
      "Une source du dessin des devis, factures ou lettres de mission émis a changé.\n" +
        "  · Si le rendu de ces pièces est INCHANGÉ (ajout d'un composant ou d'une propriété " +
        "facultative pour une autre famille, renommage, commentaire) : vérifiez-le en comparant le " +
        "PDF avant et après, puis reportez l'empreinte ci-dessus, sans changer de version.\n" +
        "  · Sinon : n'écrasez pas le rendu. Archivez la version courante avec son dessin " +
        "actuel (copie des dépendances comprise), puis montez les versions dans `GABARIT_VERSIONS`.",
    ).toEqual([]);
  });
});
