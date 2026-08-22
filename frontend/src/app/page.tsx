"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BookOpen,
  Bot,
  ClipboardList,
  FileSearch,
  Languages,
  MessageCircle,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

import { Navbar } from "@/components/shared/navbar";
import { Footer } from "@/components/shared/footer";
import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/use-lang";

const EXAMPLE_QUERIES = [
  "I'm a farmer from Uttar Pradesh. Which schemes can I apply for?",
  "Explain PMAY in Hindi",
  "What documents do I need for a PM-Kisan application?",
  "मेरी बेटी के लिए कौन सी छात्रवृत्ति योजना है?",
  "Am I eligible for Ayushman Bharat with ₹2 lakh income?",
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.5, ease: [0.25, 1, 0.5, 1] as const },
  }),
};

function Hero() {
  const { t } = useLang();
  const [queryIndex, setQueryIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const reduced = useReducedMotion();

  useEffect(() => {
    const current = EXAMPLE_QUERIES[queryIndex];
    if (reduced) {
      setTyped(current);
      return;
    }
    let char = 0;
    setTyped("");
    const typer = setInterval(() => {
      char += 1;
      setTyped(current.slice(0, char));
      if (char >= current.length) {
        clearInterval(typer);
        setTimeout(() => setQueryIndex((i) => (i + 1) % EXAMPLE_QUERIES.length), 2600);
      }
    }, 32);
    return () => clearInterval(typer);
  }, [queryIndex, reduced]);

  return (
    <section className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary-light/30 via-transparent to-lightblue-light/30 dark:from-primary/10 dark:to-ai/10"
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-2 lg:pb-24 lg:pt-20">
        <motion.div initial="hidden" animate="visible" custom={0} variants={fadeUp}>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary-light bg-surface px-3 py-1 text-xs font-semibold text-primary-deep">
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden />
            {t("hero.badge")}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            {t("hero.title1")} <span className="text-primary">{t("hero.title2")}</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-foreground-muted">
            {t("hero.tagline")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/register">
              <Button variant="accent" size="lg" className="w-full sm:w-auto">
                <MessageCircle className="h-5 w-5" aria-hidden />
                {t("hero.askJanmitra")}
              </Button>
            </Link>
            <Link href="/schemes">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                {t("hero.exploreSchemes")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3">
            {[
              { value: "1,500+", label: t("stats.schemes") },
              { value: "10", label: t("stats.languages") },
              { value: "24×7", label: t("stats.aiPowered") },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-2xl font-extrabold text-primary-deep dark:text-primary-light">
                  {s.value}
                </p>
                <p className="text-xs font-medium text-foreground-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Chat preview card */}
        <motion.div
          initial="hidden"
          animate="visible"
          custom={1}
          variants={fadeUp}
          className="relative"
        >
          <div className="rounded-2xl border border-border bg-surface p-5 shadow-pop">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ai text-sm font-bold text-white">
                <Bot className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold">JanMitra Assistant</p>
                <p className="text-xs text-primary">● Online · 10 languages</p>
              </div>
            </div>
            <div className="space-y-4 py-4">
              <div className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary-dark px-4 py-2.5 text-sm text-[#f6f6f6]">
                  I&apos;m a farmer from Uttar Pradesh. Which schemes can I apply for?
                </p>
              </div>
              <div className="flex gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ai/15 text-ai-deep">
                  <Bot className="h-4 w-4" aria-hidden />
                </span>
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-border bg-surface-alt px-4 py-2.5 text-sm">
                  <p className="font-medium">
                    Based on your profile, you may qualify for:
                  </p>
                  <ul className="mt-2 space-y-1 text-foreground-muted">
                    <li>🌾 PM-Kisan Samman Nidhi — ₹6,000/year</li>
                    <li>🏠 PM Awas Yojana (Grameen)</li>
                    <li>🏥 Ayushman Bharat PM-JAY — ₹5L cover</li>
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["PM-Kisan", "PMAY-G", "PM-JAY"].map((s) => (
                      <span
                        key={s}
                        className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-info-navy"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-border bg-input px-3 py-2.5">
              <Search className="h-4 w-4 text-grey-deep" aria-hidden />
              <span className="flex-1 truncate text-sm text-foreground-muted">
                {typed}
                <span className="animate-pulse text-primary">|</span>
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-[#161616]">
                <Mic className="h-4 w-4" aria-hidden />
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: MessageCircle, title: "AI Chat", desc: "Ask anything about schemes — answers grounded in official documents with citations.", color: "text-ai-deep bg-ai/10" },
  { icon: BadgeCheck, title: "Eligibility Engine", desc: "Deterministic rule-matching against your profile explains exactly why you qualify.", color: "text-primary-deep bg-primary-light/40" },
  { icon: FileSearch, title: "Document Analyzer", desc: "OCR extracts key fields from Aadhaar, PAN and certificates automatically.", color: "text-info-navy bg-lightblue-light/50" },
  { icon: Mic, title: "Voice Assistant", desc: "Speak in your language — speech-to-text and read-aloud answers built in.", color: "text-accent-deep bg-accent/10" },
  { icon: Languages, title: "Multilingual", desc: "10 Indian languages with real-time translation across every feature.", color: "text-pink-deep bg-pink-light/60" },
  { icon: ClipboardList, title: "Form Assistant", desc: "Auto-filled application forms using your profile and vault documents.", color: "text-lime-deep bg-lime-light/50" },
  { icon: ShieldCheck, title: "Officer Dashboard", desc: "Analytics, trending schemes and user management for admin & officers.", color: "text-[#301e14] bg-brown-light/50" },
  { icon: Bell, title: "Notifications", desc: "Deadline alerts and scheme updates so you never miss an application window.", color: "text-yellow-deep bg-yellow-light/50" },
  { icon: BookOpen, title: "Knowledge Base", desc: "A curated RAG index of official scheme guidelines, always up to date.", color: "text-primary-deep bg-primary-light/40" },
];

function Features() {
  const { t } = useLang();
  return (
    <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={fadeUp}
        custom={0}
        className="mx-auto max-w-2xl text-center"
      >
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("features.title")}</h2>
        <p className="mt-3 text-foreground-muted">{t("features.subtitle")}</p>
      </motion.div>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            custom={(i % 3) + 1}
            variants={fadeUp}
            className="group rounded-xl border border-border bg-surface p-6 shadow-card transition-shadow hover:shadow-pop"
          >
            <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${f.color}`}>
              <f.icon className="h-5 w-5" aria-hidden />
            </span>
            <h3 className="mt-4 text-base font-semibold">{f.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-foreground-muted">{f.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const { t } = useLang();
  const steps = [
    { icon: MessageCircle, title: t("how.step1.title"), desc: t("how.step1.desc") },
    { icon: BadgeCheck, title: t("how.step2.title"), desc: t("how.step2.desc") },
    { icon: FileSearch, title: t("how.step3.title"), desc: t("how.step3.desc") },
    { icon: ArrowRight, title: t("how.step4.title"), desc: t("how.step4.desc") },
  ];
  return (
    <section id="how-it-works" className="border-y border-border bg-surface-alt/60 py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          variants={fadeUp}
          custom={0}
          className="mx-auto max-w-2xl text-center"
        >
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t("how.title")}</h2>
          <p className="mt-3 text-foreground-muted">{t("how.subtitle")}</p>
        </motion.div>
        <ol className="mt-12 grid gap-8 md:grid-cols-4">
          {steps.map((s, i) => (
            <motion.li
              key={s.title}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-40px" }}
              custom={i + 1}
              variants={fadeUp}
              className="relative"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-[#faf9f7] font-bold">
                  {i + 1}
                </span>
                {i < steps.length - 1 && (
                  <span className="hidden h-px flex-1 bg-border md:block" aria-hidden />
                )}
              </div>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-foreground-muted">{s.desc}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Cta() {
  const { t } = useLang();
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-80px" }}
        variants={fadeUp}
        custom={0}
        className="relative overflow-hidden rounded-2xl bg-primary-dark px-6 py-14 text-center shadow-pop sm:px-12"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#273f27] via-[#273f27] to-[#301e14]"
          aria-hidden
        />
        <div className="relative">
          <Users className="mx-auto h-10 w-10 text-primary-light" aria-hidden />
          <h2 className="mt-4 text-3xl font-bold text-[#f6f6f6] sm:text-4xl">{t("cta.title")}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[#c4af93]">{t("cta.subtitle")}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/register">
              <Button variant="accent" size="lg">
                {t("cta.button")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </Link>
            <Link href="/login" className="text-sm font-medium text-primary-light hover:text-[#f6f6f6]">
              {t("cta.login")}
            </Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}
