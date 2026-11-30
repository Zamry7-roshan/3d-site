"use client";

import { useEffect, useState } from "react";

interface ScrollState {
  scrollY: number;
  scrollX: number;
  direction: "up" | "down" | null;
  progress: number;
}

export default function useScroll(): ScrollState {
  const [scroll, setScroll] = useState<ScrollState>({
    scrollY: 0,
    scrollX: 0,
    direction: null,
    progress: 0,
  });

  useEffect(() => {
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      const documentHeight =
        document.documentElement.scrollHeight - window.innerHeight;

      const progress =
        documentHeight > 0
          ? currentScrollY / documentHeight
          : 0;

      setScroll({
        scrollY: currentScrollY,
        scrollX: window.scrollX,
        direction:
          currentScrollY > lastScrollY
            ? "down"
            : currentScrollY < lastScrollY
            ? "up"
            : null,
        progress,
      });

      lastScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return scroll;
}