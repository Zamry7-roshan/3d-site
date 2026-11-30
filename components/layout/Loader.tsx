"use client";

import { motion } from "framer-motion";

interface LoaderProps {
  finishLoading: () => void;
}

export default function Loader({ finishLoading }: LoaderProps) {
  const letters = ["F", "U", "E", "L"];

  return (
    <motion.div
      className="
        fixed
        inset-0
        z-[9999]
        flex
        items-center
        justify-center
        bg-white
      "
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      onAnimationComplete={() => {
        setTimeout(() => {
          finishLoading();
        }, 500);
      }}
    >
      <div className="flex flex-col items-center">

        {/* Logo Animation */}
        <div className="flex overflow-hidden">
          {letters.map((letter, index) => (
            <motion.span
              key={letter}
              initial={{
                y: -80,
                opacity: 0,
              }}
              animate={{
                y: 0,
                opacity: 1,
              }}
              transition={{
                duration: 0.7,
                delay: index * 0.15,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="
                text-6xl
                font-black
                tracking-tight
                text-neutral-900
                md:text-8xl
              "
            >
              {letter}
            </motion.span>
          ))}
        </div>


        {/* Subtitle */}
        <motion.p
          initial={{
            opacity: 0,
            y: 20,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            delay: 0.8,
            duration: 0.5,
          }}
          className="
            mt-3
            text-xs
            uppercase
            tracking-[0.45em]
            text-neutral-500
          "
        >
          Fuel House
        </motion.p>


        {/* Loading Line */}
        <motion.div
          initial={{
            width: 0,
          }}
          animate={{
            width: "100%",
          }}
          transition={{
            delay: 1,
            duration: 1,
          }}
          className="
            mt-8
            h-[2px]
            w-32
            bg-green-600
          "
        />

      </div>
    </motion.div>
  );
}