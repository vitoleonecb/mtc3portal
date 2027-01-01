import React, { useEffect, useMemo, useState } from "react";
import { MainNavCard } from "../Buttons.jsx";
import { TroupeCardFigure, selectTroupeCast } from "../components/TroupeFigure.jsx";
import { createRng, pickFrom } from "../utils/random.js";
import { useLocation } from "react-router-dom";

const placements = [
  "cardDecoration-top-right",
  "cardDecoration-top-left",
  "cardDecoration-edge-right",
  "cardDecoration-edge-left",
];

export function NavPage() {

    const { key: locationKey } = useLocation();
    const [canReadActivity, setCanReadActivity] = useState(false);
    const token = localStorage.getItem('accessToken');
    useEffect(() => {
      if (!token) return;
      const controller = new AbortController();
      // The backend checks the current database role, not a cached JWT flag.
      fetch(`${import.meta.env.VITE_API_URL}/admin/activity?limit=1`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal,
      }).then(response => { if (!controller.signal.aborted) setCanReadActivity(response.ok); })
        .catch(() => { if (!controller.signal.aborted) setCanReadActivity(false); });
      return () => controller.abort();
    }, [token]);

    const navItems = useMemo(() => ([
        { id: "showcases",     text: "Showcases",     link: "/showcases",     color: "#994242" },
        { id: "membership",    text: "Membership",    link: "/membership",    color: "#D2A478" },
        { id: "analytics",     text: "Analytics",     link: "/analytics",     color: "#D2A478" },
        { id: "documentation", text: "Documentation", link: "/documentation", color: "#57A15E" },
        { id: "home",          text: "Home",          link: "/",             color: "#D9D9D9" },
        { id: "account",       text: "Account",       link: "/settings",      color: "#D9D9D9" },
        { id: "contact",       text: "Contact",       link: "/contact",       color: "#D9D9D9" },
    ]), []);

    const decoratedNavItems = useMemo(() => {
      let castCount = 0;
      return navItems.map((item) => {
        const rng = createRng(`nav-${item.id}-${locationKey}`);
        const DECORATION_PROB = 0.35; // about 1 in 3 cards gets a character

        let decoration = null;
        if (rng() < DECORATION_PROB) {
          const placement = pickFrom(rng, placements);
          const cast = selectTroupeCast(rng);
          if (placement && castCount < 3) {
            castCount += 1;

            decoration = (
              <div
                className={`cardDecoration ${placement} mtc-troupe-depth-${cast.depth}`}
                style={{
                  transform: "none",
                  transformOrigin: "center center",
                }}
              >
                <TroupeCardFigure cast={cast} />
              </div>
            );
          }
        }

        return { ...item, decoration };
      });
    }, [navItems, locationKey]);

    return (
        <>
            <div className='navOptions'>
                {decoratedNavItems.map((item) => (
                  <MainNavCard
                    key={item.id}
                    text={item.text}
                    link={item.link}
                    color={item.color}
                    decoration={item.decoration}
                  />
                ))}
                {token && canReadActivity && <MainNavCard text="Activity log" link="/admin/activity" color="#D2A478" />}
            </div>
        </>
    );
}
