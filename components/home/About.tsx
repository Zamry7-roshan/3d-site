"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import Container from "@/components/common/Container";

export default function About() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-white
        py-24
        lg:py-32
      "
    >

      {/* Neon Glow */}

      <div
        className="
          absolute
          right-0
          top-0
          h-[450px]
          w-[450px]
          rounded-full
          bg-cyan-400/10
          blur-[120px]
        "
      />

      <div
        className="
          absolute
          left-0
          bottom-0
          h-[300px]
          w-[300px]
          rounded-full
          bg-blue-500/10
          blur-[100px]
        "
      />


      <Container>

        <div
          className="
            grid
            gap-12
            lg:grid-cols-2
            lg:items-center
          "
        >


          {/* CONTENT */}

          <motion.div

            initial={{
              opacity:0,
              x:-40
            }}

            whileInView={{
              opacity:1,
              x:0
            }}

            viewport={{
              once:true
            }}

            transition={{
              duration:.7
            }}

          >

            <span
              className="
                text-sm
                font-semibold
                uppercase
                tracking-[0.3em]
                text-cyan-600
              "
            >
              About Us
            </span>



            <h2
              className="
                mt-6
                max-w-xl
                text-4xl
                font-black
                uppercase
                leading-tight
                tracking-tight
                text-neutral-900
                sm:text-5xl
              "
            >

              Creating

              <span
                className="
                  bg-gradient-to-r
                  from-cyan-500
                  to-blue-600
                  bg-clip-text
                  text-transparent
                "
              >

                {" "}better solutions

              </span>

              through innovation.

            </h2>



            <p
              className="
                mt-6
                max-w-xl
                text-base
                leading-8
                text-neutral-500
              "
            >

              We focus on delivering modern solutions with
              quality, reliability, and attention to every detail.
              Our approach combines creativity, technology,
              and experience to create meaningful results.

            </p>




            <div
              className="
                mt-8
                flex
                flex-col
                gap-4
                sm:flex-row
              "
            >


              <Link
                href="/about"
                className="
                  inline-flex
                  h-12
                  items-center
                  justify-center
                  rounded-full
                  bg-cyan-500
                  px-8
                  text-sm
                  font-semibold
                  text-black
                  transition
                  hover:bg-cyan-400
                  hover:shadow-[0_0_40px_rgba(0,229,255,.35)]
                "
              >

                Learn More

              </Link>




              <div
                className="
                  flex
                  items-center
                  gap-3
                  rounded-full
                  border
                  border-neutral-200
                  bg-neutral-50
                  px-6
                  py-3
                "
              >

                <span
                  className="
                    h-2
                    w-2
                    rounded-full
                    bg-cyan-500
                    shadow-[0_0_15px_#00e5ff]
                  "
                />

                <span
                  className="
                    text-sm
                    text-neutral-600
                  "
                >
                  Quality First
                </span>


              </div>


            </div>


          </motion.div>





          {/* VISUAL */}


          <motion.div

            initial={{
              opacity:0,
              scale:.9
            }}

            whileInView={{
              opacity:1,
              scale:1
            }}

            viewport={{
              once:true
            }}

            transition={{
              duration:.8
            }}

            className="
              flex
              justify-center
            "

          >


            <div

              className="
                relative
                h-[420px]
                w-full
                overflow-hidden
                rounded-[40px]
                border
                border-neutral-200
                bg-neutral-100
                shadow-xl
              "

            >


              {/* Image */}

              <div
                className="
                  absolute
                  inset-0
                  flex
                  items-center
                  justify-center
                  text-neutral-400
                "
              >

                About Image

              </div>





              {/* Floating Card */}


              <motion.div

                animate={{
                  y:[0,-12,0]
                }}

                transition={{
                  duration:4,
                  repeat:Infinity,
                  ease:"easeInOut"
                }}

                className="
                  absolute
                  bottom-8
                  left-8
                  rounded-2xl
                  border
                  border-neutral-200
                  bg-white/90
                  px-6
                  py-5
                  shadow-xl
                  backdrop-blur-xl
                "

              >

                <p
                  className="
                    text-2xl
                    font-bold
                    text-neutral-900
                  "
                >
                  Premium
                </p>


                <p
                  className="
                    text-sm
                    text-neutral-500
                  "
                >
                  Quality & Innovation
                </p>


              </motion.div>


            </div>


          </motion.div>


        </div>

      </Container>


    </section>

  );

}