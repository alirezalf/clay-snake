import { motion } from "framer-motion";
import { useNavigate } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import {
  Gamepad2,
  ArrowRight,
  Trophy,
  Zap,
  CalendarDays,
  Clock,
  Palette,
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
    title: "Precision Gameplay",
    desc: "Smooth rendering with responsive controls. The snake accelerates as you progress — every decision matters.",
    color: "bg-primary/12 text-primary",
  },
  {
    icon: Trophy,
    title: "Personal Bests",
    desc: "Your scores are tracked locally. Set a target, beat it, and push further each session.",
    color: "bg-accent/12 text-accent",
  },
  {
    icon: CalendarDays,
    title: "Schedule Sessions",
    desc: "Plan your play sessions in advance. Pick a date, set a duration, and stay consistent.",
    color: "bg-secondary/40 text-secondary-foreground/80",
  },
  {
    icon: Palette,
    title: "Claymorphism Design",
    desc: "A tactile, depth-rich interface built on soft shadows and matte surfaces. Serious craft, quiet confidence.",
    color: "bg-primary/8 text-primary",
  },
];

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const cta = () =>
    navigate(isAuthenticated ? "/dashboard" : "/auth?returnTo=/game");

  return (
    <div className="min-h-screen bg-background text-foreground overflow-hidden">
      {/* Subtle background elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div
          className="absolute -top-32 -right-32 w-96 h-96 rounded-full opacity-20"
          style={{
            background:
              "radial-gradient(circle, oklch(0.82 0.12 155 / 0.5), transparent 70%)",
            animation: "float 6s ease-in-out infinite",
          }}
        />
        <div
          className="absolute top-1/3 -left-24 w-72 h-72 rounded-full opacity-15"
          style={{
            background:
              "radial-gradient(circle, oklch(0.82 0.12 350 / 0.4), transparent 70%)",
            animation: "float 5s ease-in-out infinite 1s",
          }}
        />
        <div
          className="absolute bottom-0 right-1/4 w-80 h-80 rounded-full opacity-10"
          style={{
            background:
              "radial-gradient(circle, oklch(0.80 0.14 40 / 0.4), transparent 70%)",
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
          <span className="text-lg font-bold tracking-tight">Clay Snake</span>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <button
            onClick={cta}
            className="clay bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          >
            {isAuthenticated ? "Open Dashboard" : "Get Started"}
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
          <Clock className="size-3.5 text-muted-foreground" />
          <span className="text-sm font-medium text-muted-foreground">
            A personal tool, built with care
          </span>
        </motion.div>

        <motion.h1
          custom={1}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="text-5xl md:text-7xl font-extrabold tracking-tight leading-[1.1]"
        >
          Clay{" "}
          <span className="text-primary">Snake</span>
        </motion.h1>

        <motion.p
          custom={2}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mt-6 text-lg text-muted-foreground max-w-xl mx-auto leading-relaxed"
        >
          A premium snake game with a tactile claymorphism interface. Plan your
          sessions, track your progress, and refine your reflexes — all in one
          place.
        </motion.p>

        <motion.div
          custom={3}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
        >
          <button
            onClick={cta}
            className="clay-lg bg-primary text-primary-foreground px-10 py-4 rounded-2xl text-base font-bold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2.5 justify-center"
          >
            Start Playing
            <ArrowRight className="size-5" />
          </button>
          <button
            onClick={cta}
            className="clay bg-card text-foreground px-8 py-4 rounded-2xl text-base font-semibold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2.5 justify-center"
          >
            <CalendarDays className="size-4.5" />
            Schedule a Session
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
              {/* Grid */}
              <div className="absolute inset-0 grid grid-cols-5 grid-rows-5 opacity-10">
                {Array.from({ length: 25 }).map((_, i) => (
                  <div
                    key={i}
                    className="border border-[oklch(0.85_0.02_80)]"
                  />
                ))}
              </div>
              {/* Snake */}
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
              {/* Food */}
              <div
                className="absolute top-[25%] right-[25%] w-5 h-5 rounded-full animate-pulse-glow"
                style={{ background: FOOD_COLOR }}
              >
                <div className="absolute top-0.5 left-1 w-1.5 h-1.5 rounded-full bg-white/40" />
              </div>
              {/* Score overlay */}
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
          Built for Focus
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-center text-muted-foreground mb-14 max-w-lg mx-auto"
        >
          Every element serves a purpose. No clutter, no distractions — just a
          refined experience designed around the game itself.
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

      {/* Scheduling highlight */}
      <section className="px-6 py-20 max-w-3xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="clay-xl bg-card p-10 md:p-14"
        >
          <div className="flex flex-col items-center text-center">
            <div className="clay-flat bg-accent/10 size-14 rounded-2xl flex items-center justify-center mb-6">
              <CalendarDays className="size-7 text-accent" />
            </div>
            <h2 className="text-2xl md:text-3xl font-bold mb-3">
              Schedule Your Next Session
            </h2>
            <p className="text-muted-foreground mb-8 max-w-md leading-relaxed">
              Set a date, choose a duration, and commit to your next play time.
              The scheduling tool keeps you consistent without any friction.
            </p>
            <button
              onClick={cta}
              className="clay bg-primary text-primary-foreground px-8 py-3.5 rounded-2xl text-sm font-bold
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer inline-flex items-center gap-2"
            >
              <CalendarDays className="size-4" />
              Open the Scheduler
            </button>
          </div>
        </motion.div>
      </section>

      {/* CTA */}
      <section className="px-6 pb-20 max-w-3xl mx-auto text-center">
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
            Ready to Begin?
          </h2>
          <p className="text-muted-foreground mb-8 max-w-md mx-auto">
            Step into a polished, distraction-free environment built around the
            classic snake game. Your next session is one click away.
          </p>
          <button
            onClick={cta}
            className="clay-lg bg-primary text-primary-foreground px-10 py-4 rounded-2xl text-base font-bold
                       hover:scale-105 active:scale-95 transition-transform cursor-pointer inline-flex items-center gap-2.5"
          >
            Enter Clay Snake
            <ArrowRight className="size-5" />
          </button>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-8 border-t border-border/50 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Gamepad2 className="size-4 text-primary" />
          <span className="text-sm font-semibold">Clay Snake</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Handcrafted with claymorphism · React · TypeScript
        </p>
      </footer>
    </div>
  );
}

const FOOD_COLOR = "oklch(0.65 0.22 25)";
