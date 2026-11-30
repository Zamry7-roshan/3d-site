"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import Container from "@/components/common/Container";

import DesktopNav from "./DesktopNav";
import MobileNav from "./MobileNav";
import Logo from "./Logo";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  const [hidden, setHidden] = useState(false);

  const [lastScroll, setLastScroll] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const current = window.scrollY;

      setScrolled(current > 40);

      if (current > lastScroll && current > 150) {
        setHidden(true);
      } else {
        setHidden(false);
      }

      setLastScroll(current);
    };

    window.addEventListener("scroll", handleScroll);

    return () =>
      window.removeEventListener("scroll", handleScroll);
  }, [lastScroll]);

  return (
    <AnimatePresence>
      <motion.header
        initial={{ y: -120 }}
        animate={{
          y: hidden ? -120 : 0,
        }}
        transition={{
          duration: 0.45,
          ease: [0.22, 1, 0.36, 1],
        }}
        className={`
          fixed
          top-0
          left-0
          right-0
          z-50
          transition-all
          duration-500
          ${
            scrolled
              ? "border-b border-white/10 bg-black/70 backdrop-blur-xl"
              : "bg-transparent"
          }
        `}
      >
        <Container>
          <div className="flex h-[90px] items-center justify-between">

            <Logo />

            <DesktopNav />

            <MobileNav />

          </div>
        </Container>
      </motion.header>
    </AnimatePresence>
  );
}