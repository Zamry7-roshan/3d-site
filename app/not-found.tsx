"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Dumbbell } from "lucide-react";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050505] px-6 text-white">
      {/* Background Glow */}
      <div className="absolute inset-0">
        <div className="absolute left-1/2 top-1/2 h-[700px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime-400/10 blur-[180px]" />
        <div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-white/5 blur-[120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.8,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="relative z-10 flex max-w-3xl flex-col items-center text-center"
      >
        <div className="mb-8 flex h-24 w-24 items-center justify-center rounded-full border border-white/10 bg-white/5 backdrop-blur-xl">
          <Dumbbell className="h-10 w-10 text-lime-400" />
        </div>

        <h1
          className="font-[var(--font-bebas)] text-[8rem] leading-none md:text-[12rem]"
        >
          404
        </h1>

        <h2 className="mt-4 text-4xl font-bold md:text-5xl">
          Page Not Found
        </h2>

        <p className="mt-6 max-w-xl text-lg text-zinc-400">
          Looks like you&apos;ve taken a wrong turn. The page you&apos;re looking for
          doesn&apos;t exist or has been moved.
        </p>

        <Link
          href="/"
          className="mt-12 inline-flex items-center gap-3 rounded-full bg-lime-400 px-8 py-4 font-semibold text-black transition-all duration-300 hover:scale-105 hover:shadow-[0_0_50px_rgba(180,255,57,0.35)]"
        >
          <ArrowLeft size={20} />
          Back to Home
        </Link>
      </motion.div>
    </main>
  );
}