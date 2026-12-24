/**
 * Fiche 147 — après une navigation interne très rapide, le <head> ne garde que les métadonnées de
 * la page affichée. Le premier cas rejoue le défaut avec le VRAI React : un `Suspense` hydraté en
 * retard, quitté avant son tour (voir `docs/seo/ENQUETE-147-METADONNEES.md`).
 */
import { Suspense } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MenageMetadonnees } from "../MenageMetadonnees";

const PARTAGEES = `
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width">
  <meta name="theme-color" content="x">
  <meta name="p:domain_verify" content="x">
  <link rel="icon" href="/favicon.ico">
  <link rel="apple-touch-icon" href="/apple.png">
  <link rel="stylesheet" href="/a.css">
  <link rel="preload" as="font" href="/f.woff2">
  <link rel="alternate" type="application/rss+xml" href="/rss.xml">
  <style>a{}</style>
  <script type="application/ld+json">{}</script>`;

const metadonnees = (page: string) => `
  <title>${page}</title>
  <meta name="description" content="${page}">
  <meta name="robots" content="index, follow">
  <meta property="og:title" content="${page}">
  <meta name="twitter:title" content="${page}">
  <link rel="canonical" href="https://exemple.test/${page}">
  <link rel="alternate" hreflang="fr" href="https://exemple.test/${page}">`;

function Metadonnees({ page }: { page: string }) {
  return (
    <>
      <title>{page}</title>
      <meta name="description" content={page} />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href={`https://exemple.test/${page}`} />
    </>
  );
}

const titres = () => [...document.head.querySelectorAll("title")].map((t) => t.textContent);
const compte = (s: string) => document.head.querySelectorAll(s).length;
const attendre = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

/** Pose sur un nœud la marque que React met sur ceux qu'il tient. */
const marquer = (n: Element) => Object.assign(n, { __reactFiber$essai: {} });

describe("MenageMetadonnees", () => {
  beforeEach(() => {
    document.head.innerHTML = PARTAGEES + metadonnees("depart");
  });
  afterEach(() => {
    cleanup();
    document.head.innerHTML = "";
  });

  it("retire les balises de départ que React n'a jamais reprises, et rien d'autre", async () => {
    render(<MenageMetadonnees />);
    const partageesAvant = document.head.querySelectorAll(
      "[charset],[name=viewport],[name=theme-color],[name='p:domain_verify'],[rel*=icon],[rel=stylesheet],[rel=preload],[type],style",
    );
    expect(partageesAvant).toHaveLength(11);

    // La nouvelle page arrive : ses métadonnées sont créées par le vrai React.
    render(<Metadonnees page="arrivee" />);
    await attendre();

    expect(titres()).toEqual(["arrivee"]);
    expect(compte("meta[name=description]")).toBe(1);
    expect(compte("meta[name=robots]")).toBe(1);
    expect(compte("link[rel=canonical]")).toBe(1);
    expect(document.head.querySelector("link[rel=canonical]")?.getAttribute("href")).toBe(
      "https://exemple.test/arrivee",
    );
    expect(compte("[property^='og:'],[name^='twitter:'],[hreflang]")).toBe(0);
    for (const n of partageesAvant) expect(n.isConnected).toBe(true);
  });

  it("vrai React : un Suspense quitté avant son hydratation laisse ses balises, le ménage les retire", async () => {
    const { hydrateRoot } = await import("react-dom/client");
    const { startTransition } = await import("react");
    document.head.innerHTML = metadonnees("depart");
    const hote = document.createElement("div");
    hote.innerHTML = '<div hidden=""><!--$--><!--/$--></div>';
    document.body.append(hote);

    const jamais = new Promise<never>(() => {});
    const Bloque = (): never => {
      throw jamais;
    };
    const App = ({ page }: { page: "depart" | "arrivee" }) => (
      <>
        <div hidden key={page}>
          <Suspense>{page === "depart" ? <Bloque /> : <Metadonnees page={page} />}</Suspense>
        </div>
        <MenageMetadonnees />
      </>
    );
    let racine!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      racine = hydrateRoot(hote, <App page="depart" />);
    });
    expect(titres()).toEqual(["depart"]);
    await act(async () => startTransition(() => racine.render(<App page="arrivee" />)));
    await attendre();

    expect(titres()).toEqual(["arrivee"]);
    expect(compte("link[rel=canonical]")).toBe(1);
    await act(async () => racine.unmount());
    hote.remove();
  });

  it("ne touche à rien tant qu'aucune autre page n'est arrivée", async () => {
    render(<MenageMetadonnees />);
    const avant = document.head.children.length;
    document.head.append(document.createElement("script"));
    await attendre();
    expect(document.head.children.length).toBe(avant + 1);
  });

  it("ne retire jamais une balise tenue par React", async () => {
    const canonique = marquer(document.head.querySelector("link[rel=canonical]")!);
    render(<MenageMetadonnees />);
    render(<title>arrivee</title>);
    await attendre();
    expect(titres()).toEqual(["arrivee"]);
    expect(canonique.isConnected).toBe(true);
  });

  it("sans la marque de React (si elle change de nom), ne retire rien", async () => {
    render(<MenageMetadonnees />);
    const titre = document.createElement("title");
    titre.textContent = "arrivee";
    document.head.append(titre);
    await attendre();
    expect(titres()).toEqual(["depart", "arrivee"]);
    expect(compte("link[rel=canonical]")).toBe(1);
  });
});
