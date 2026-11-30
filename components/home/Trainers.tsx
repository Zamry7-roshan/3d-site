"use client";

import Image from "next/image";
import { motion } from "framer-motion";

import Container from "@/components/common/Container";
import SectionTitle from "@/components/common/SectionTitle";


const trainers = [
  {
    name: "James Anderson",
    role: "Senior Fitness Coach",
    image: "/images/trainer-1.jpg",
  },
  {
    name: "Michael Carter",
    role: "Strength & Conditioning Expert",
    image: "/images/trainer-2.jpg",
  },
  {
    name: "David Wilson",
    role: "Performance Consultant",
    image: "/images/trainer-3.jpg",
  },
];



export default function Trainers() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-white
        py-24
      "
    >


      {/* Neon Glow */}

      <div
        className="
          absolute
          left-0
          top-0
          h-[400px]
          w-[400px]
          rounded-full
          bg-cyan-400/10
          blur-[120px]
        "
      />


      <Container>


        <SectionTitle

          title="Our Trainers"

          subtitle="Experienced professionals dedicated to sharing knowledge, expertise, and industry-leading practices."

        />




        <div
          className="
            mt-16
            grid
            gap-8
            sm:grid-cols-2
            lg:grid-cols-3
          "
        >


          {trainers.map((trainer,index)=>(


            <motion.div

              key={trainer.name}


              initial={{
                opacity:0,
                y:50
              }}


              whileInView={{
                opacity:1,
                y:0
              }}


              viewport={{
                once:true,
                amount:.2
              }}


              transition={{
                duration:.5,
                delay:index*.15
              }}



              className="
                group
                overflow-hidden
                rounded-3xl
                border
                border-neutral-200
                bg-white
                transition-all
                duration-300
                hover:-translate-y-3
                hover:border-cyan-400/40
                hover:shadow-[0_20px_60px_rgba(0,229,255,.15)]
              "


            >



              {/* Image */}


              <div
                className="
                  relative
                  aspect-[4/5]
                  overflow-hidden
                  bg-neutral-100
                "
              >


                <Image

                  src={trainer.image}

                  alt={trainer.name}

                  fill

                  className="
                    object-cover
                    transition
                    duration-700
                    group-hover:scale-110
                  "

                />




                {/* Blue Overlay */}


                <div

                  className="
                    absolute
                    inset-0
                    bg-gradient-to-t
                    from-cyan-500/40
                    via-transparent
                    to-transparent
                    opacity-0
                    transition
                    duration-500
                    group-hover:opacity-100
                  "

                />


              </div>







              {/* Content */}


              <div
                className="
                  p-6
                "
              >


                <h3

                  className="
                    text-xl
                    font-semibold
                    text-neutral-900
                  "

                >

                  {trainer.name}

                </h3>




                <p

                  className="
                    mt-2
                    text-sm
                    text-neutral-500
                  "

                >

                  {trainer.role}

                </p>





                {/* Accent Line */}


                <div

                  className="
                    mt-5
                    h-[2px]
                    w-0
                    bg-cyan-500
                    transition-all
                    duration-500
                    group-hover:w-full
                  "

                />



              </div>



            </motion.div>


          ))}


        </div>


      </Container>


    </section>

  );

}