import { useLayoutEffect } from "react";

// Keep the ordinary glyphs black. A transparent SVG mask reveals a white copy
// only inside black background tiles, without relying on browser blend modes.
export function HeadingContrast() {
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;
    let frame = 0;
    let disposed = false;
    const observed = new Set();

    const schedule = () => {
      if (!frame && !disposed) frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(schedule);

    function update() {
      cancelAnimationFrame(frame);
      frame = 0;
      const copies = [...root.querySelectorAll(".heading-contrast-copy")];
      const headings = new Set(copies.map(copy => copy.parentElement));
      for (const heading of observed) {
        if (!headings.has(heading)) {
          resize.unobserve(heading);
          observed.delete(heading);
        }
      }
      for (const heading of headings) {
        if (!observed.has(heading)) {
          resize.observe(heading);
          observed.add(heading);
        }
      }
      const tiles = [...root.querySelectorAll('[data-heading-ink="true"]')].map(tile => ({
        tile, bounds: tile.getBoundingClientRect(), matrix: tile.getScreenCTM(),
      }));
      for (const copy of copies) {
        const heading = copy.parentElement;
        const bounds = copy.getBoundingClientRect();
        let covered = false;
        // Headings inside opaque cards/dialogs cannot see the background tiles.
        for (let parent = heading; parent && parent !== root; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          const fill = style.backgroundColor;
          if ((fill !== "transparent" && fill !== "rgba(0, 0, 0, 0)") || style.backgroundImage !== "none") {
            covered = true;
            break;
          }
        }
        const parts = [];
        if (!covered && bounds.width && bounds.height && bounds.bottom > 0 && bounds.top < innerHeight) {
          for (const { tile, bounds: ink, matrix: m } of tiles) {
            if (!m || ink.right <= bounds.left || ink.left >= bounds.right || ink.bottom <= bounds.top || ink.top >= bounds.bottom) continue;
            const geometry = ["x", "y", "width", "height", "rx", "ry"]
              .map(name => `${name}="${Number(tile.getAttribute(name) || (name === "ry" ? tile.getAttribute("rx") : 0))}"`).join(" ");
            parts.push(`<rect ${geometry} fill="white" transform="matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e - bounds.left} ${m.f - bounds.top})"/>`);
          }
        }
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.width}" height="${bounds.height}" viewBox="0 0 ${bounds.width} ${bounds.height}">${parts.join("")}</svg>`;
        const mask = parts.length ? `url("data:image/svg+xml,${encodeURIComponent(svg)}")` : "none";
        if (copy.style.getPropertyValue("mask-image") !== mask) {
          copy.style.setProperty("mask-image", mask);
          copy.style.setProperty("-webkit-mask-image", mask);
        }
        copy.style.opacity = parts.length ? "1" : "0";
      }
    }

    const mutations = new MutationObserver(schedule);
    mutations.observe(root, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ["transform", "viewBox", "class", "x", "y", "width", "height", "rx", "ry"] });
    resize.observe(root);
    document.addEventListener("troupe-background-layout", update);
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    document.fonts?.addEventListener("loadingdone", schedule);
    schedule();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      document.removeEventListener("troupe-background-layout", update);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, []);
  return null;
}
