import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import {
  Briefcase,
  Mic,
  FolderOpen,
  CheckCircle,
  BarChart3,
  MessageSquare,
  ArrowRight,
  Shield,
  Volume2,
  Code2,
} from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { motion } from "framer-motion";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.1, ease: "easeOut" as const },
  }),
};

export default function Home() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const profileQuery = trpc.profile.get.useQuery(undefined, { enabled: !!user });

  const handleStart = () => {
    if (!user) {
      window.location.href = getLoginUrl();
      return;
    }
    if (profileQuery.data?.interviewCompleted) {
      setLocation("/dashboard");
    } else {
      setLocation("/interview");
    }
  };

  const features = [
    { icon: Mic, title: "Voice Interview", desc: "AI-powered behavioral interview with voice TTS and real-time transcription" },
    { icon: FolderOpen, title: "Virtual OS Workspace", desc: "Desktop-style environment with file manager, code editor, and window management" },
    { icon: CheckCircle, title: "Task Management", desc: "Prioritized tasks with deadlines, linked files, and acceptance criteria" },
    { icon: BarChart3, title: "Rubric Evaluation", desc: "AI-driven scoring across correctness, structure, reasoning, completeness, and professionalism" },
    { icon: MessageSquare, title: "Team Communication", desc: "Multi-channel chat with AI manager, client, and senior consultant" },
    { icon: Shield, title: "Progress Tracking", desc: "Readiness progression from Not Ready to Intern Ready to COOP Ready" },
  ];

  const steps = [
    { num: "01", title: "Sign In & Interview", desc: "Complete a 5-question behavioral interview evaluated by AI" },
    { num: "02", title: "Enter Workspace", desc: "Access your virtual desktop with project files and tasks" },
    { num: "03", title: "Complete Tasks", desc: "Edit files, fix bugs, write docs — submit for AI review" },
    { num: "04", title: "Get Evaluated", desc: "Receive rubric-based scores and advance your readiness level" },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 sticky top-0 z-50 bg-background/80 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center">
              <Briefcase className="h-4 w-4 text-primary" />
            </div>
            <span className="font-semibold text-sm tracking-tight text-foreground">
              Virtual Work Environment
            </span>
          </div>
          {user ? (
            <Button variant="outline" size="sm" onClick={() => setLocation("/dashboard")}>
              Go to Dashboard
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => { window.location.href = getLoginUrl(); }}>
              Sign in
            </Button>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="py-24 px-4 relative overflow-hidden">
        {/* Subtle grid background */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(59,130,246,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(59,130,246,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
        <div className="max-w-[800px] mx-auto text-center relative">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium mb-6"
          >
            <Briefcase className="h-3 w-3" />
            Apex Consulting Group — CS Track
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground leading-tight mb-4"
          >
            Experience a Real
            <br />
            <span className="text-primary">Consulting Workplace</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-lg text-muted-foreground max-w-[600px] mx-auto mb-8 leading-relaxed"
          >
            A simulated professional environment where you complete a voice AI interview,
            manage project files in a virtual OS, receive tasks from your manager, submit deliverables,
            and get rubric-based feedback — just like a real consulting engagement.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex items-center justify-center gap-3"
          >
            <Button size="lg" onClick={handleStart} className="gap-2 group">
              {user && profileQuery.data?.interviewCompleted ? "Continue Working" : "Begin Simulation"}
              <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
            </Button>
          </motion.div>

          {/* Floating badges */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="flex items-center justify-center gap-3 mt-8 flex-wrap"
          >
            {[
              { icon: Volume2, label: "Voice AI" },
              { icon: Code2, label: "Code Editor" },
              { icon: BarChart3, label: "AI Evaluation" },
            ].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + i * 0.1 }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted/50 text-xs text-muted-foreground border border-border/50"
              >
                <item.icon className="h-3 w-3" />
                {item.label}
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 px-4 border-t border-border/50 bg-muted/20">
        <div className="max-w-[900px] mx-auto">
          <motion.h2
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            custom={0}
            variants={fadeUp}
            className="text-xl font-semibold text-center text-foreground mb-10"
          >
            How It Works
          </motion.h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((step, i) => (
              <motion.div
                key={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={i + 1}
                variants={fadeUp}
                className="relative p-5 rounded-xl border border-border bg-card/80"
              >
                <div className="text-3xl font-bold text-primary/15 mb-2">{step.num}</div>
                <h3 className="text-sm font-medium text-foreground mb-1">{step.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{step.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-16 px-4 border-t border-border/50">
        <div className="max-w-[1000px] mx-auto">
          <motion.h2
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            custom={0}
            variants={fadeUp}
            className="text-xl font-semibold text-center text-foreground mb-10"
          >
            Platform Capabilities
          </motion.h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f, i) => (
              <motion.div
                key={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={i + 1}
                variants={fadeUp}
                className="p-5 rounded-xl border border-border bg-card/50 hover:bg-card hover:border-primary/20 transition-all duration-300 group"
              >
                <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center mb-3 group-hover:bg-primary/20 transition-colors">
                  <f.icon className="h-4.5 w-4.5 text-primary" />
                </div>
                <h3 className="text-sm font-medium text-foreground mb-1">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 border-t border-border/50 bg-muted/20">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          custom={0}
          variants={fadeUp}
          className="max-w-[600px] mx-auto text-center"
        >
          <h2 className="text-2xl font-bold text-foreground mb-3">Ready to Start?</h2>
          <p className="text-muted-foreground mb-6">
            Begin your consulting simulation and develop real-world workplace skills through AI-driven practice.
          </p>
          <Button size="lg" onClick={handleStart} className="gap-2 group">
            {user && profileQuery.data?.interviewCompleted ? "Continue Working" : "Start Your Interview"}
            <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
          </Button>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-4 border-t border-border/50">
        <div className="max-w-[1000px] mx-auto text-center">
          <p className="text-xs text-muted-foreground">
            Virtual Work Environment — A senior project simulation platform for CS students
          </p>
        </div>
      </footer>
    </div>
  );
}
