"use client";

import { motion } from "framer-motion";

import Container from "@/components/common/Container";
import SectionTitle from "@/components/common/SectionTitle";


const testimonials = [
  {
    quote:
      "The training experience has completely changed the way we approach our goals. The team provides excellent guidance and support.",
    name: "Daniel Roberts",
    role: "Member",
  },
  {
    quote:
      "Professional, organized, and focused on real results. Every session delivers value and helps us improve consistently.",
    name: "Sarah Mitchell",
    role: "Premium Member",
  },
  {
    quote:
      "A great environment with knowledgeable trainers and a community that keeps you motivated throughout the journey.",
    name: "Michael Johnson",
    role: "Member",
  },
];


export default function Testimonials() {

  return (

    <section
      className="
        relative
        overflow-hidden
        bg-[#08090b]
        py-24
      "
    >


      {/* Neon Background */}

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
          bg-blue-600/10
          blur-[100px]
        "
      />



      <Container>


        <SectionTitle
          title="What Our Members Say"
          subtitle="Real experiences from people who have grown, improved, and achieved their goals with us."
        />




        <div
          className="
            mt-16
            grid
            gap-8
            md:grid-cols-2
            lg:grid-cols-3
          "
        >



          {testimonials.map((testimonial,index)=>(


            <motion.div


              key={testimonial.name}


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
                amount:.2,
              }}


              transition={{
                duration:.5,
                delay:index*.15,
              }}



              className="
                relative
                rounded-3xl
                border
                border-white/10
                bg-[#11151c]
                p-8
                backdrop-blur-xl
                transition-all
                duration-300
                hover:-translate-y-3
                hover:border-cyan-400/40
                hover:shadow-[0_20px_60px_rgba(0,229,255,.15)]
              "

            >




              {/* Quote Icon */}

              <div
                className="
                  text-6xl
                  font-serif
                  text-cyan-400
                "
              >
                “
              </div>






              {/* Quote */}


              <p
                className="
                  mt-4
                  leading-relaxed
                  text-gray-300
                "
              >

                {testimonial.quote}

              </p>






              {/* User */}


              <div
                className="
                  mt-8
                  border-t
                  border-white/10
                  pt-5
                "
              >


                <h3
                  className="
                    font-semibold
                    text-white
                  "
                >

                  {testimonial.name}

                </h3>



                <p
                  className="
                    mt-1
                    text-sm
                    text-cyan-300
                  "
                >

                  {testimonial.role}

                </p>


              </div>




            </motion.div>


          ))}



        </div>


      </Container>


    </section>

  );

}