
"use client";

import { ReactNode, useRef, MouseEvent } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";

interface MagneticButtonProps {
  children: ReactNode;
  strength?: number;
  href?: string;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}

export default function MagneticButton({
  children,
  className,
  strength = 40,
  onClick,
  type = "button",
  disabled = false,
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const springX = useSpring(x, {
    stiffness: 180,
    damping: 15,
    mass: 0.3,
  });

  const springY = useSpring(y, {
    stiffness: 180,
    damping: 15,
    mass: 0.3,
  });

  function handleMouseMove(e: MouseEvent<HTMLButtonElement>) {
    if (!ref.current || disabled) return;

    const rect = ref.current.getBoundingClientRect();

    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const dx = mx - rect.width / 2;
    const dy = my - rect.height / 2;

    x.set((dx / rect.width) * strength);
    y.set((dy / rect.height) * strength);
  }

  function handleMouseLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        x: springX,
        y: springY,
      }}
      whileTap={{
        scale: 0.95,
      }}
      whileHover={
        disabled
          ? undefined
          : {
              scale: 1.04,
            }
      }
      transition={{
        duration: 0.25,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={twMerge(
        clsx(
          "inline-flex items-center justify-center",
          "rounded-full",
          "bg-lime-400",
          "px-8 py-4",
          "font-semibold",
          "text-black",
          "shadow-[0_0_40px_rgba(180,255,57,.18)]",
          "transition-colors duration-300",
          "hover:bg-lime-300",
          "focus:outline-none",
          "focus:ring-2",
          "focus:ring-lime-400/50",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )
      )}
    >
      <motion.span
        style={{
          x: springX.get() * 0.25,
          y: springY.get() * 0.25,
        }}
      >
        {children}
      </motion.span>
    </motion.button>
  );
}
