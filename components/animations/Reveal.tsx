"use client";

import { motion, type Variants } from "framer-motion";
import type { ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  delay?: number;
  duration?: number;
  className?: string;
  once?: boolean;
  blur?: boolean;
}

export default function Reveal({
  children,
  delay = 0,
  duration = 0.8,
  className = "",
  once = true,
  blur = true,
}: RevealProps) {
  const variants: Variants = {
    hidden: {
      opacity: 0,
      y: 60,
      filter: blur ? "blur(10px)" : "blur(0px)",
    },

    visible: {
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      transition: {
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{
        once,
        amount: 0.25,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}