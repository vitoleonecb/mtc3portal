import React, { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import Troupe from "./troupe/troupe.esm.mjs";
import "./troupe/troupe.css";
import "./troupe-integration.css";

const pick = (rng, items) => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
const CARD_ACTIVITIES = ["idle", "idle", "wave", "rehearse", "sit", "write"];
const WALL_ACTIVITIES = ["idle", "rehearse", "climb", "sit", "write", "squat", "raise", "hop"];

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
  const html = useMemo(() => {
    const markup = Troupe.figure(cast.id, { activity: cast.activity, prop: cast.prop, flip: !svg && cast.flip });
    const w = height * cast.width / 262;
    // The vendor renderer accepts only trusted bundled rig data; never pass user input.
    return markup.replace("<svg ", `<svg width="${w}" height="${height}" ${svg ? `x="${-w / 2}" y="${-height * 250 / 262}" ` : ""} `);
  }, [cast.id, cast.activity, cast.prop, cast.flip, cast.width, height, svg]);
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

// Size the actual SVG, not a large invisible box scaled around its center.
export function TroupeCardFigure({ cast }) {
  const { ref, html } = useFigure(cast, 280 * cast.scale * cast.cardScale, false);
  return <span ref={ref} aria-hidden="true" className="mtc-troupe-card" dangerouslySetInnerHTML={{ __html: html }} />;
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
