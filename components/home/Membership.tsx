"use client";

import { motion } from "framer-motion";
import Link from "next/link";

import Container from "@/components/common/Container";
import SectionTitle from "@/components/common/SectionTitle";

const memberships = [
  {
    title: "Basic Membership",
    price: "$49",
    description:
      "Perfect for individuals starting their journey with access to essential resources and training.",
    features: [
      "Access to basic programs",
      "Monthly guidance sessions",
      "Community access",
      "Progress tracking",
    ],
  },
  {
    title: "Premium Membership",
    price: "$99",
    popular: true,
    description:
      "A complete experience with advanced training, support, and exclusive benefits.",
    features: [
      "All basic benefits",
      "Personalized programs",
      "Expert consultations",
      "Priority support",
    ],
  },
  {
    title: "Enterprise Membership",
    price: "$199",
    description:
      "Designed for organizations looking for professional solutions and dedicated support.",
    features: [
      "Custom programs",
      "Team management",
      "Dedicated specialist",
      "Advanced reporting",
    ],
  },
];

export default function Membership() {
  return (
    <section className="relative overflow-hidden bg-white py-24">

      {/* Blue Glow */}
      <div
        className="
          absolute
          right-0
          top-0
          h-[400px]
          w-[400px]
          rounded-full
          bg-cyan-400/10
          blur-3xl
        "
      />

      <Container>

        <SectionTitle
          title="Membership Plans"
          subtitle="Choose the right plan and unlock exclusive programs, support, and professional resources."
        />


        <div className="mt-16 grid gap-8 lg:grid-cols-3">

          {memberships.map((membership, index) => (

            <motion.div

              key={membership.title}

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
                amount:0.2,
              }}

              transition={{
                duration:0.5,
                delay:index * 0.15,
              }}

              className={`
                relative
                rounded-3xl
                border
                p-8
                transition-all
                duration-300
                hover:-translate-y-2
                hover:shadow-xl

                ${
                  membership.popular
                    ? "border-cyan-400 bg-neutral-900"
                    : "border-neutral-200 bg-white"
                }
              `}

            >


              {membership.popular && (

                <span
                  className="
                    absolute
                    right-6
                    top-6
                    rounded-full
                    bg-cyan-400
                    px-4
                    py-1
                    text-xs
                    font-semibold
                    text-black
                  "
                >
                  Popular
                </span>

              )}



              <h3
                className={`
                  text-2xl
                  font-semibold

                  ${
                    membership.popular
                    ? "text-white"
                    : "text-neutral-900"
                  }
                `}
              >
                {membership.title}
              </h3>



              <div className="mt-6 flex items-end gap-2">

                <span
                  className={`
                    text-5xl
                    font-bold

                    ${
                      membership.popular
                      ? "text-white"
                      : "text-neutral-900"
                    }
                  `}
                >
                  {membership.price}
                </span>


                <span
                  className={`
                    mb-2

                    ${
                      membership.popular
                      ? "text-neutral-400"
                      : "text-neutral-500"
                    }
                  `}
                >
                  /month
                </span>

              </div>




              <p
                className={`
                  mt-6
                  leading-relaxed

                  ${
                    membership.popular
                    ? "text-neutral-400"
                    : "text-neutral-600"
                  }
                `}
              >
                {membership.description}
              </p>




              <ul className="mt-8 space-y-4">

                {membership.features.map((feature)=>(

                  <li
                    key={feature}
                    className={`
                      flex
                      items-center
                      gap-3
                      text-sm

                      ${
                        membership.popular
                        ? "text-neutral-300"
                        : "text-neutral-700"
                      }
                    `}
                  >

                    <span
                      className="
                        flex
                        h-5
                        w-5
                        items-center
                        justify-center
                        rounded-full
                        bg-cyan-100
                        text-xs
                        text-cyan-600
                      "
                    >
                      ✓
                    </span>

                    {feature}

                  </li>

                ))}

              </ul>




              <Link
                href="/contact"
                className={`
                  mt-8
                  block
                  rounded-full
                  px-6
                  py-3
                  text-center
                  text-sm
                  font-semibold
                  transition

                  ${
                    membership.popular
                    ? "bg-cyan-400 text-black hover:bg-cyan-300"
                    : "bg-neutral-900 text-white hover:bg-neutral-800"
                  }
                `}
              >
                Join Now
              </Link>



            </motion.div>

          ))}

        </div>

      </Container>

    </section>
  );
}