import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import {
  Gamepad2,
  ArrowRight,
  Trophy,
  Zap,
  Shield,
  Smartphone,
  Sparkles,
  Star,
} from "lucide-react";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.5, ease: "easeOut" as const },
  }),
};

const features = [
  {
    icon: Zap,
    title: "Lightning Fast",
    desc: "Smooth 60fps gameplay with increasing speed as you grow. Every millisecond counts.",
    color: "bg-primary/12 text-primary",
  },
  {
    icon: Trophy,
    title: "Beat Your Score",
    desc: "High scores saved locally. Challenge yourself to climb the leaderboard every round.",
    color: "bg-accent/12 text-accent",
  },
  {
    icon: Smartphone,
    title: "Play Anywhere",
    desc: "Touch controls with D-pad for mobile, keyboard for desktop. Fully responsive.",
    color: "bg-secondary/40 text-secondary-foreground/80",
  },
  {
    icon: Shield,
    title: "Classic & Timeless",
    desc: "The original snake game, reimagined with soft claymorphism aesthetics and modern polish.",
    color: "bg-primary/8 text-primary",
  },
];

const testimonials = [
  { name: "Alex", text: "The soft UI makes me want to play for hours!", stars: 5 },
  { name: "Sam", text: "Best looking snake game I've ever seen. So satisfying.", stars: 5 },
  { name: "Jordan", text: "The clay styling is so unique. Love the glow effects!", stars: 5 },
];

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground overflow-hidden">
      {/* Floating decorative blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div
          className="absolute -top-32 -right-32 w-96 h-96 rounded-full opacity-30 animate-float"
          style={{
            background:
              "radial-gradient(circle, oklch(0.82 0.12 155 / 0.6), transparent 70%)",
          }}
        />
        <div
          className="absolute top-1/3 -left-24 w-72 h-72 rounded-full opacity-25"
          style={{
            background:
              "radial-gradient(circle, oklch(0.82 0.12 350 / 0.5), transparent 70%)",
            animation: "float 5s ease-in-out infinite 1s",
          }}
        />
        <div
          className="absolute bottom-0 right-1/4 w-80 h-80 rounded-full opacity-20"
          style={{
            background:
              "radial-gradient(circle, oklch(0.80 0.14 40 / 0.5), transparent 70%)",
            animation: "float 4s ease-in-out infinite 0.5s",
          }}
        />
      </div>

      {/* Nav */}
      <nav className="px-6 py-5 flex items-center justify-between max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2.5"
        >
          <div className="clay-flat bg-primary/12 size-9 rounded-xl flex items-center justify-center">
            <Gamepad2 className="size-5 text-primary" />
          </div>
          <span className="text-lg font-bold tracking-tight">Snake</span>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex gap-3"
        >
          <button
            onClick={() =>
              navigate(isAuthenticated ? "/dashboard" : "/auth?returnTo=/game")
            }
            className="clay bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            {isAuthenticated ? "Play Now" : "Get Started"}
          </button>
        </motion.div>
      </nav>

      {/* Hero */}
      <section className="px-6 pt-16 pb-20 md:pt-24 md:pb-28 max-w-6xl mx-auto text-center">
        <motion.div
          custom={0}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="inline-flex items-center gap-2 clay-flat bg-card px-4 py-2 mb-8"
        >
          <Sparkles className="size-4 text-primary" />
          <span className="text-sm font-medium text-muted-foreground">
            Classic arcade, reimagined
          </span>
        </motion.div>

        <motion.h1
          custom={1}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.1]"
        >
          The{" "}
          <span className="text-primary">Snake</span>{" "}
          Game
          <br />
          <span className="text-muted-foreground/80">You'll Love</span>
        </motion.h1>

        <motion.p
          custom={2}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mt-6 text-lg text-muted-foreground max-w-xl mx-auto leading-relaxed"
        >
          A beautifully crafted snake game with soft claymorphism design.
          Smooth controls, glowing food, adorable snake eyes, and satisfying
          gameplay. Eat, grow, repeat.
        </motion.p>

        <motion.div
          custom={3}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
        >
          <button
            onClick={() =>
              navigate(isAuthenticated ? "/dashboard" : "/auth?returnTo=/game")
            }
            className="clay-lg bg-primary text-primary-foreground px-10 py-4 rounded-2xl text-base font-bold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2.5 justify-center"
          >
            Play Now
            <ArrowRight className="size-5" />
          </button>
          <button
            onClick={() =>
              navigate(isAuthenticated ? "/dashboard" : "/auth?returnTo=/game")
            }
            className="clay bg-card text-foreground px-8 py-4 rounded-2xl text-base font-semibold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            Try the Demo
          </button>
        </motion.div>

        {/* Hero game preview */}
        <motion.div
          custom={4}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mt-16 mx-auto max-w-md"
        >
          <div className="clay-xl bg-card p-4 relative">
            <div className="rounded-xl overflow-hidden bg-[oklch(0.96_0.015_60)] aspect-square relative">
              {/* Fake game grid */}
              <div className="absolute inset-0 grid grid-cols-5 grid-rows-5 opacity-10">
                {Array.from({ length: 25 }).map((_, i) => (
                  <div key={i} className="border border-[oklch(0.85_0.02_80)]" />
                ))}
              </div>
              {/* Fake snake */}
              <div className="absolute top-[40%] left-[20%] flex gap-0.5 animate-pulse-glow">
                <div className="w-5 h-5 rounded-md bg-primary relative">
                  <div className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-white/90" />
                  <div className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-white/90" />
                </div>
                <div className="w-5 h-5 rounded-md bg-primary/80" />
                <div className="w-5 h-5 rounded-md bg-primary/65" />
                <div className="w-5 h-5 rounded-md bg-primary/50" />
                <div className="w-5 h-5 rounded-md bg-primary/40" />
              </div>
              {/* Fake food */}
              <div
                className="absolute top-[25%] right-[25%] w-5 h-5 rounded-full animate-pulse-glow"
                style={{ background: FOOD_COLOR }}
              >
                <div className="absolute top-0.5 left-1 w-1.5 h-1.5 rounded-full bg-white/40" />
              </div>
              {/* Score */}
              <div className="absolute bottom-3 left-3 clay-flat bg-card/90 px-3 py-1.5 text-sm font-bold">
                Score: 40
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Features */}
      <section className="px-6 py-20 max-w-6xl mx-auto">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl md:text-4xl font-bold text-center mb-4"
        >
          Why You'll Love It
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-center text-muted-foreground mb-14 max-w-lg mx-auto"
        >
          Not just another snake game. Every detail has been carefully designed
          for maximum delight.
        </motion.p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              custom={i}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              className="clay bg-card p-6 flex gap-4"
            >
              <div
                className={`size-12 rounded-xl ${f.color} flex items-center justify-center shrink-0`}
              >
                <f.icon className="size-5" />
              </div>
              <div>
                <h3 className="font-bold text-base mb-1">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {f.desc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="px-6 py-20 max-w-4xl mx-auto">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl font-bold text-center mb-14"
        >
          What Players Say
        </motion.h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {testimonials.map((t, i) => (
            <motion.div
              key={t.name}
              custom={i}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              className="clay bg-card p-5 text-center"
            >
              <div className="flex justify-center gap-0.5 mb-3">
                {Array.from({ length: t.stars }).map((_, j) => (
                  <Star
                    key={j}
                    className="size-4 fill-primary text-primary"
                  />
                ))}
              </div>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed italic">
                "{t.text}"
              </p>
              <p className="text-sm font-bold">{t.name}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-20 max-w-3xl mx-auto text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="clay-xl bg-card p-10 md:p-14"
        >
          <div className="clay-flat bg-primary/10 size-14 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Gamepad2 className="size-7 text-primary" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Ready to Play?
          </h2>
          <p className="text-muted-foreground mb-8 max-w-md mx-auto">
            Jump into the most beautifully designed snake game. No downloads, no
            sign-ups required — just pure fun.
          </p>
          <button
            onClick={() =>
              navigate(isAuthenticated ? "/dashboard" : "/auth?returnTo=/game")
            }
            className="clay-lg bg-primary text-primary-foreground px-10 py-4 rounded-2xl text-base font-bold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer inline-flex items-center gap-2.5"
          >
            Start Playing
            <ArrowRight className="size-5" />
          </button>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-8 border-t border-border/50 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Gamepad2 className="size-4 text-primary" />
          <span className="text-sm font-semibold">Snake</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Built with claymorphism & React · Free to play
        </p>
      </footer>
    </div>
  );
}

const FOOD_COLOR = "oklch(0.65 0.22 25)";
