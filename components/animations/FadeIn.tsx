"use client";

import { motion, type Variants } from "framer-motion";
import type { ReactNode } from "react";

interface FadeInProps {
  children: ReactNode;
  delay?: number;
  duration?: number;
  direction?: "up" | "down" | "left" | "right";
  className?: string;
  once?: boolean;
}

const directions = {
  up: {
    y: 40,
    x: 0,
  },
  down: {
    y: -40,
    x: 0,
  },
  left: {
    x: 40,
    y: 0,
  },
  right: {
    x: -40,
    y: 0,
  },
};

export default function FadeIn({
  children,
  delay = 0,
  duration = 0.6,
  direction = "up",
  className = "",
  once = true,
}: FadeInProps) {
  const animation: Variants = {
    hidden: {
      opacity: 0,
      ...directions[direction],
    },

    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      transition: {
        duration,
        delay,
        ease: "easeOut",
      },
    },
  };

  return (
    <motion.div
      variants={animation}
      initial="hidden"
      whileInView="visible"
      viewport={{
        once,
        amount: 0.2,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}