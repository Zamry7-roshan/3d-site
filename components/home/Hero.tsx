"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import MagneticButton from "@/components/common/MagneticButton";


export default function Hero() {

  return (

    <section
      className="
        relative
        flex
        min-h-screen
        items-center
        overflow-hidden
        bg-[#05070b]
      "
    >

  <div
    className="
      absolute
      inset-0
      bg-cover
      bg-center
      bg-no-repeat
    "
    style={{
      backgroundImage: "url('/images/12372.jpg')",
    }}
  />

  {/* Dark Overlay */}
  <div className="absolute inset-0 bg-[#05070b]/75" />
      {/* Background Grid */}

      <div
        className="
          absolute
          inset-0
          bg-[linear-gradient(to_right,rgba(0,229,255,0.06)_1px,transparent_1px),
          linear-gradient(to_bottom,rgba(0,229,255,0.06)_1px,transparent_1px)]
          bg-[size:60px_60px]
        "
      />



      {/* Neon Glow */}

      <div
        className="
          absolute
          left-1/2
          top-1/2
          h-[600px]
          w-[600px]
          -translate-x-1/2
          -translate-y-1/2
          rounded-full
          bg-cyan-400/20
          blur-[120px]
        "
      />



      {/* Secondary Glow */}

      <div
        className="
          absolute
          right-0
          top-0
          h-[400px]
          w-[400px]
          rounded-full
          bg-blue-600/20
          blur-[120px]
        "
      />



      <div
        className="
          relative
          mx-auto
          flex
          max-w-7xl
          flex-col
          items-center
          px-6
          text-center
          lg:px-8
        "
      >



        {/* Badge */}

        <motion.div

          initial={{
            opacity:0,
            y:20
          }}

          animate={{
            opacity:1,
            y:0
          }}

          transition={{
            duration:.6
          }}

          className="
            mb-8
            rounded-full
            border
            border-cyan-400/30
            bg-white/5
            px-6
            py-2
            text-sm
            text-gray-300
            backdrop-blur-xl
          "
        >

          Premium Fitness • Modern Performance

        </motion.div>





        {/* Heading */}


        <motion.h1

          initial={{
            opacity:0,
            y:40
          }}

          animate={{
            opacity:1,
            y:0
          }}

          transition={{
            duration:.8,
            delay:.1
          }}

          className="
            max-w-5xl
            text-5xl
            font-black
            uppercase
            tracking-tight
            text-white
            sm:text-6xl
            lg:text-8xl
          "

        >

          Build Your

          <br/>

          <span
            className="
              bg-gradient-to-r
              from-cyan-300
              via-cyan-400
              to-blue-500
              bg-clip-text
              text-transparent
            "
          >

            Stronger Future

          </span>


        </motion.h1>





        {/* Description */}


        <motion.p

          initial={{
            opacity:0,
            y:30
          }}

          animate={{
            opacity:1,
            y:0
          }}

          transition={{
            duration:.7,
            delay:.3
          }}

          className="
            mt-8
            max-w-2xl
            text-base
            leading-8
            text-gray-400
            sm:text-lg
          "

        >

          Transform your body with premium training,
          advanced equipment, and a performance-focused
          environment designed for champions.

        </motion.p>





        {/* Buttons */}


        <motion.div

          initial={{
            opacity:0,
            y:30
          }}

          animate={{
            opacity:1,
            y:0
          }}

          transition={{
            duration:.7,
            delay:.5
          }}

          className="
            mt-10
            flex
            flex-col
            gap-4
            sm:flex-row
          "

        >


          <MagneticButton href="/contact">

            Join Now

          </MagneticButton>




          <Link

            href="/about"

            className="
              flex
              h-12
              items-center
              justify-center
              rounded-full
              border
              border-white/20
              px-8
              text-sm
              font-semibold
              text-white
              transition
              hover:border-cyan-400
              hover:bg-cyan-400/10
            "

          >

            Explore

          </Link>


        </motion.div>





        {/* Floating Info Card */}


        <motion.div


          initial={{
            opacity:0,
            scale:.9
          }}

          animate={{
            opacity:1,
            scale:1
          }}

          transition={{
            duration:.8,
            delay:.8
          }}


          className="
            mt-20
            rounded-3xl
            border
            border-cyan-400/20
            bg-white/5
            px-10
            py-5
            backdrop-blur-xl
            shadow-[0_0_40px_rgba(0,229,255,0.15)]
          "

        >


          <p
            className="
              text-sm
              text-gray-400
            "
          >

            Premium Equipment • Expert Trainers • Elite Performance

          </p>


        </motion.div>



      </div>


    </section>

  );

}