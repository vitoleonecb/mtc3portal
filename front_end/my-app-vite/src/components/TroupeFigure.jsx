import React, { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import Troupe from "./troupe/troupe.esm.mjs";
import "./troupe/troupe.css";
import "./troupe-integration.css";

const pick = (rng, items) => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
const STAGE_WORK_ACTIVITIES = ["place", "cart", "strike", "sweep", "hang"];
const CARD_ACTIVITIES = ["idle", "idle", "wave", "rehearse", "sit", "write", ...STAGE_WORK_ACTIVITIES];
const WALL_ACTIVITIES = ["idle", "rehearse", "climb", "sit", "write", "squat", "raise", "hop", ...STAGE_WORK_ACTIVITIES];

// Size bands are independent of the character's inherent proportions.
// One seeded draw selects the band; only medium figures randomize depth.
export function selectCardSize(rng) {
  const roll = rng();
  const t = rng();
  if (roll < .08) return { cardScale: .25 + t * .25, depth: "front", sizeBand: "small" };
  if (roll >= .92) return { cardScale: 1.9 + t * .7, depth: "behind", sizeBand: "large" };
  return { cardScale: .8 + t * .65, depth: rng() < .5 ? "front" : "behind", sizeBand: "medium" };
}

// The existing route/item seed remains the authority for all casting choices.
export function selectTroupeCast(rng, context = "card") {
  const character = pick(rng, Troupe.characters);
  const activity = pick(rng, context === "card" ? CARD_ACTIVITIES : WALL_ACTIVITIES);
  const choices = Troupe.props[activity];
  return { id: character.id, activity, prop: choices ? pick(rng, Object.keys(choices)) : undefined,
    scale: character.scale, width: character.w, flip: rng() < .35,
    ...(context === "card" ? selectCardSize(rng) : {}) };
}

function useFigure(cast, height, svg) {
  const ref = useRef(null);
  // Rebuild cached SVG when Vite replaces the generated renderer during edits.
  const renderFigure = Troupe.figure;
  const html = useMemo(() => {
    const markup = renderFigure(cast.id, { activity: cast.activity, prop: cast.prop, flip: !svg && cast.flip });
    // Work scenes include equipment beyond the character's original bounds.
    const viewBox = markup.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
    const w = height * viewBox[2] / viewBox[3];
    // The vendor renderer accepts only trusted bundled rig data; never pass user input.
    return markup.replace("<svg ", `<svg width="${w}" height="${height}" ${svg ? `x="${-w / 2}" y="${-height * 250 / 262}" ` : ""} `);
  }, [renderFigure, cast.id, cast.activity, cast.prop, cast.flip, height, svg]);
  useLayoutEffect(() => { Troupe.ensureDefs(); }, []);
  useEffect(() => {
    const node = ref.current;
    if (svg || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => node.classList.toggle("tr-paused", !entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, [svg]);
  return { ref, html };
}

// Measure the actual card and scene; never infer gutter space from a breakpoint.
function useCardPlacement(ref, html) {
  useLayoutEffect(() => {
    const node = ref.current;
    const decoration = node?.parentElement;
    const card = decoration?.offsetParent;
    if (!card || !decoration.classList.contains("cardDecoration")) return;
    card.classList.add("mtc-troupe-host");
    let frame;
    const place = () => {
      const bounds = card.getBoundingClientRect();
      const figure = node.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      const leftSide = /-left/.test(decoration.className);
      const gutter = leftSide ? bounds.left : viewport - bounds.right;
      const compact = window.matchMedia("(max-width: 760px)").matches || gutter - 24 < figure.width * .65;
      card.classList.toggle("mtc-troupe-compact", compact);
      const spread = Math.max(0, Math.min(48, (viewport - 900) * .06));
      const preferred = leftSide ? bounds.left - figure.width * .82 - spread : bounds.right - figure.width * .18 + spread;
      // Leave room for strokes and animated hands outside the SVG view box.
      const inset = compact ? 12 : 32;
      const x = Math.max(inset, Math.min(viewport - figure.width - inset, preferred));
      decoration.style.setProperty("--troupe-left", `${x - bounds.left - card.clientLeft}px`);
      card.style.setProperty("--troupe-height", `${figure.height}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(card);
    observer.observe(node);
    window.addEventListener("resize", schedule);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      card.classList.remove("mtc-troupe-host", "mtc-troupe-compact");
      card.style.removeProperty("--troupe-height");
      decoration.style.removeProperty("--troupe-left");
    };
  }, [ref, html]);
}

export function TroupeCardFigure({ cast }) {
  const height = 280 * cast.scale * cast.cardScale;
  const { ref, html } = useFigure(cast, height, false);
  useCardPlacement(ref, html);
  return <span ref={ref} aria-hidden="true" className="mtc-troupe-card"
    style={{ "--troupe-natural-height": `${height}px` }} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Existing wallpaper coordinates are retained; the figure's feet sit at the tile origin.
// Scroll updates only move the containing tile, never replace its animated SVG.
// The wallpaper has at most two actors; don't observe a nested SVG <g>, whose
// intersection geometry can be misleading, especially with transformed limbs.
export const TroupeWallpaperFigure = memo(function TroupeWallpaperFigure({ cast }) {
  const { html } = useFigure(cast, 22 * cast.scale, true);
  return (
    <g aria-hidden="true" className="mtc-troupe-wall">
      <g transform={cast.flip ? "scale(-1 1)" : undefined} dangerouslySetInnerHTML={{ __html: html }} />
    </g>
  );
});
