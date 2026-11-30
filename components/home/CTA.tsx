"use client";

import { motion } from "framer-motion";
import Link from "next/link";

import Container from "@/components/common/Container";


export default function CTA() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-[#05070b]
        py-24
      "
    >


      {/* Neon Glows */}


      <div
        className="
          absolute
          -left-20
          -top-20
          h-80
          w-80
          rounded-full
          bg-cyan-400/20
          blur-[120px]
        "
      />


      <div
        className="
          absolute
          -bottom-20
          -right-20
          h-80
          w-80
          rounded-full
          bg-blue-600/20
          blur-[120px]
        "
      />




      <Container>


        <motion.div


          initial={{
            opacity:0,
            y:40,
          }}


          whileInView={{
            opacity:1,
            y:0,
          }}


          viewport={{
            once:true,
            amount:.3,
          }}


          transition={{
            duration:.6,
          }}



          className="
            relative
            z-10
            mx-auto
            max-w-4xl
            text-center
          "

        >




          <h2
            className="
              text-4xl
              font-semibold
              uppercase
              tracking-tight
              text-white
              md:text-5xl
            "
          >

            Ready To Start Your Journey?

          </h2>





          <p
            className="
              mt-6
              text-sm
              leading-relaxed
              text-gray-400
              md:text-lg
                          "
          >

            Join our community and experience professional guidance,
            quality programs, and a system designed to help you achieve
            better results.

          </p>







          <div
            className="
              mt-10
              flex
              flex-col
              justify-center
              gap-4
              sm:flex-row
            "
          >



            <Link

              href="/contact"

              className="
                rounded-full
                bg-cyan-400
                px-8
                py-4
                text-sm
                font-semibold
                text-black
                transition
                hover:bg-cyan-300
                hover:shadow-[0_0_40px_rgba(0,229,255,.45)]
              "

            >

              Get Started

            </Link>





            <Link

              href="/programs"

              className="
                rounded-full
                border
                border-white/20
                px-8
                py-4
                text-sm
                font-semibold
                text-white
                transition
                hover:border-cyan-400
                hover:bg-cyan-400
                hover:text-black
              "

            >

              Explore Programs

            </Link>




          </div>





        </motion.div>


      </Container>


    </section>

  );

}