import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot, Brain, Shield, Users, Briefcase, Activity, Loader2,
  ChevronDown, ChevronUp, Clock, Search, Filter, BookOpen,
  Lightbulb, ArrowRight, Sparkles, Network, Download, FileText,
  BarChart3, Award, TrendingUp, AlertTriangle, CheckCircle, Cog,
  Cpu, Zap, XCircle
} from "lucide-react";
import { useState, useMemo, useCallback, useRef } from "react";
import { Link } from "wouter";
import { Streamdown } from "streamdown";
import { toast } from "sonner";

// ─── Agent Config ───────────────────────────────────────────────────────────

const AGENT_CONFIG: Record<string, { color: string; bg: string; border: string; gradient: string; icon: typeof Bot; label: string; name: string }> = {
  hr_agent: { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", gradient: "from-emerald-500/20 to-emerald-500/5", icon: Users, label: "HR Agent", name: "Sarah Chen" },
  reviewer_agent: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", gradient: "from-purple-500/20 to-purple-500/5", icon: Brain, label: "Sr. Consultant", name: "Dr. Alex Rivera" },
  manager_agent: { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", gradient: "from-blue-500/20 to-blue-500/5", icon: Briefcase, label: "Manager", name: "David Park" },
  policy_agent: { color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", gradient: "from-orange-500/20 to-orange-500/5", icon: Cog, label: "Policy Engine", name: "Policy Engine" },
  client_agent: { color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", gradient: "from-amber-500/20 to-amber-500/5", icon: Shield, label: "Client", name: "James Morrison" },
  senior_consultant_agent: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", gradient: "from-purple-500/20 to-purple-500/5", icon: Brain, label: "Sr. Consultant", name: "Dr. Alex Rivera" },
};

function getAgentConfig(id: string) {
  return AGENT_CONFIG[id] || { color: "text-gray-400", bg: "bg-gray-500/10", border: "border-gray-500/30", gradient: "from-gray-500/20 to-gray-500/5", icon: Bot, label: id, name: id };
}

// ─── Action Category Mapping ────────────────────────────────────────────────

function categorizeAction(action: string): { category: string; color: string; icon: typeof Bot } {
  const lower = action.toLowerCase();
  if (lower.includes("create_profile") || lower.includes("hire") || lower.includes("assign_initial_level")) {
    return { category: "Hiring Decision", color: "text-green-400 bg-green-500/10 border-green-500/30", icon: Users };
  }
  if (lower.includes("interview") || lower.includes("observation")) {
    return { category: "Interview", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30", icon: BookOpen };
  }
  if (lower.includes("create_task") || lower.includes("update_task") || lower.includes("task")) {
    return { category: "Task Management", color: "text-blue-400 bg-blue-500/10 border-blue-500/30", icon: Briefcase };
  }
  if (lower.includes("accept") || lower.includes("request_revision") || lower.includes("review")) {
    return { category: "Review", color: "text-purple-400 bg-purple-500/10 border-purple-500/30", icon: Brain };
  }
  if (lower.includes("escalat") || lower.includes("emit_warning") || lower.includes("deadline")) {
    return { category: "Escalation", color: "text-red-400 bg-red-500/10 border-red-500/30", icon: Shield };
  }
  if (lower.includes("send_message") || lower.includes("notify") || lower.includes("update_readiness")) {
    return { category: "Communication", color: "text-amber-400 bg-amber-500/10 border-amber-500/30", icon: Network };
  }
  return { category: "Other", color: "text-gray-400 bg-gray-500/10 border-gray-500/30", icon: Activity };
}

// ─── Decision Stats ─────────────────────────────────────────────────────────

function DecisionStats({ entries }: { entries: any[] }) {
  const stats = useMemo(() => {
    const agentCounts: Record<string, number> = {};
    let deterministicCount = 0;
    let llmCount = 0;
    let escalations = 0;
    let acceptances = 0;

    entries.forEach(e => {
      agentCounts[e.agentId] = (agentCounts[e.agentId] || 0) + 1;
      if (e.deterministic) deterministicCount++;
      else llmCount++;
      const at = (e.actionType || e.action || "").toLowerCase();
      if (at.includes("escalat")) escalations++;
      if (at.includes("accept")) acceptances++;
    });

    return { agentCounts, deterministicCount, llmCount, escalations, acceptances, total: entries.length };
  }, [entries]);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Total Decisions</div>
        <div className="text-2xl font-bold text-white">{stats.total}</div>
      </div>
      <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3">
        <div className="text-[10px] uppercase tracking-wider text-orange-400 mb-1 flex items-center gap-1">
          <Cog className="w-3 h-3" /> Deterministic
        </div>
        <div className="text-2xl font-bold text-orange-300">{stats.deterministicCount}</div>
        <div className="text-[10px] text-muted-foreground">
          {stats.total > 0 ? Math.round(stats.deterministicCount / stats.total * 100) : 0}% of decisions
        </div>
      </div>
      <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-3">
        <div className="text-[10px] uppercase tracking-wider text-purple-400 mb-1 flex items-center gap-1">
          <Brain className="w-3 h-3" /> LLM-Driven
        </div>
        <div className="text-2xl font-bold text-purple-300">{stats.llmCount}</div>
        <div className="text-[10px] text-muted-foreground">
          {stats.total > 0 ? Math.round(stats.llmCount / stats.total * 100) : 0}% of decisions
        </div>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Escalations</div>
        <div className="text-2xl font-bold text-red-400">{stats.escalations}</div>
        <div className="text-[10px] text-muted-foreground">{stats.acceptances} acceptances</div>
      </div>
    </div>
  );
}

// ─── Decision Card ──────────────────────────────────────────────────────────

function DecisionCard({ entry, index }: { entry: any; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = getAgentConfig(entry.agentId);
  const Icon = cfg.icon;
  const catInfo = categorizeAction(entry.actionType || entry.action);
  const CatIcon = catInfo.icon;
  const isDeterministic = entry.deterministic;
  const actionType = entry.actionType || entry.action?.replace(" [DETERMINISTIC]", "").replace(" [LLM]", "") || "";

  const timeStr = new Date(entry.timestamp).toLocaleString([], {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit"
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.3) }}
      className={`rounded-xl border ${cfg.border} bg-gradient-to-r ${cfg.gradient} overflow-hidden`}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full p-4 flex items-start gap-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className={`w-9 h-9 rounded-lg ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0`}>
          <Icon className={`w-4 h-4 ${cfg.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`font-medium text-sm ${cfg.color}`}>{cfg.name}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${catInfo.color}`}>
              {catInfo.category}
            </span>
            {isDeterministic ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded border bg-orange-500/10 border-orange-500/30 text-orange-300 flex items-center gap-0.5">
                <Cog className="w-2.5 h-2.5" /> DETERMINISTIC
              </span>
            ) : (
              <span className="text-[10px] px-1.5 py-0.5 rounded border bg-purple-500/10 border-purple-500/30 text-purple-300 flex items-center gap-0.5">
                <Brain className="w-2.5 h-2.5" /> LLM
              </span>
            )}
            {entry.status === "executed" && <CheckCircle className="w-3 h-3 text-green-400" />}
            {entry.status === "failed" && <XCircle className="w-3 h-3 text-red-400" />}
          </div>
          <div className="text-sm text-gray-200 mt-1 font-mono">{actionType}</div>
          <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{entry.reasoning}</div>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[10px] text-muted-foreground block">{timeStr}</span>
          <span className="text-[10px] text-muted-foreground block mt-0.5">{entry.triggeredBy}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground mt-1 ml-auto" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground mt-1 ml-auto" />}
        </div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3">
              {/* Full reasoning */}
              <div className="bg-black/20 border border-white/5 rounded-lg p-3">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Full Reasoning</span>
                <div className="text-sm text-gray-300">{entry.reasoning}</div>
              </div>

              {/* Decision type explanation */}
              <div className={`rounded-lg border p-3 ${isDeterministic ? "border-orange-500/20 bg-orange-500/5" : "border-purple-500/20 bg-purple-500/5"}`}>
                <span className={`text-[10px] uppercase tracking-wider mb-1 block ${isDeterministic ? "text-orange-400" : "text-purple-400"}`}>
                  Decision Source
                </span>
                <div className="text-xs text-gray-300">
                  {isDeterministic
                    ? "This decision was made by the Policy Engine using deterministic business rules. No LLM was involved. Rules are applied consistently regardless of context."
                    : "This decision was made by an LLM-powered agent using contextual reasoning. The agent analyzed the situation and produced this action based on its role and goals."
                  }
                </div>
              </div>

              {/* Payload */}
              {entry.payload && (
                <div className="bg-black/20 border border-white/5 rounded-lg p-3">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Action Payload</span>
                  <pre className="text-xs text-gray-400 font-mono overflow-x-auto">
                    {typeof entry.payload === 'string' ? entry.payload : JSON.stringify(entry.payload, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Scoring Report Panel ───────────────────────────────────────────────────

function ScoringReportPanel() {
  const [showReport, setShowReport] = useState(false);
  const [reportContent, setReportContent] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const generateReport = trpc.report.generate.useMutation({
    onMutate: () => {
      setIsGenerating(true);
      setShowReport(true);
      setReportContent("");
    },
    onSuccess: (data: any) => {
      setReportContent(data.report);
      setIsGenerating(false);
    },
    onError: () => {
      setIsGenerating(false);
      toast.error("Failed to generate report");
    },
  });

  return (
    <div className="mb-6">
      <Button
        variant="outline"
        size="sm"
        className="text-xs gap-1.5 border-purple-500/30 text-purple-300 hover:bg-purple-500/10 mb-3"
        onClick={() => generateReport.mutate()}
        disabled={isGenerating}
      >
        {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BarChart3 className="w-3.5 h-3.5" />}
        Generate Performance Report
      </Button>

      <AnimatePresence>
        {showReport && (
          <motion.div
            ref={reportRef}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-purple-400" />
                  <h3 className="font-semibold text-white">Performance Scoring Report</h3>
                </div>
                <button
                  onClick={() => setShowReport(false)}
                  className="text-muted-foreground hover:text-white text-xs"
                >
                  Close
                </button>
              </div>
              {isGenerating ? (
                <div className="flex items-center gap-3 py-6 justify-center">
                  <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
                  <span className="text-sm text-muted-foreground">Generating performance report...</span>
                </div>
              ) : reportContent ? (
                <div className="prose prose-invert prose-sm max-w-none">
                  <Streamdown>{reportContent}</Streamdown>
                </div>
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function DecisionLog() {
  const { loading: authLoading, isAuthenticated } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterAgent, setFilterAgent] = useState<string | undefined>(undefined);
  const [filterCategory, setFilterCategory] = useState<string | undefined>(undefined);
  const [filterSource, setFilterSource] = useState<"all" | "deterministic" | "llm">("all");

  const decisionLogQuery = trpc.agentSystem.decisionLog.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 5000 });

  const entries = useMemo(() => {
    let data = decisionLogQuery.data || [];

    if (filterAgent) {
      data = data.filter((e: any) => e.agentId === filterAgent);
    }
    if (filterCategory) {
      data = data.filter((e: any) => categorizeAction(e.actionType || e.action).category === filterCategory);
    }
    if (filterSource === "deterministic") {
      data = data.filter((e: any) => e.deterministic);
    } else if (filterSource === "llm") {
      data = data.filter((e: any) => !e.deterministic);
    }
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      data = data.filter((e: any) =>
        (e.action || "").toLowerCase().includes(lower) ||
        (e.actionType || "").toLowerCase().includes(lower) ||
        (e.reasoning || "").toLowerCase().includes(lower) ||
        (e.triggeredBy && e.triggeredBy.toLowerCase().includes(lower))
      );
    }

    return [...data].reverse();
  }, [decisionLogQuery.data, filterAgent, filterCategory, filterSource, searchTerm]);

  const allEntries = decisionLogQuery.data || [];
  const categories = useMemo(() => {
    const cats = new Set<string>();
    allEntries.forEach((e: any) => cats.add(categorizeAction(e.actionType || e.action).category));
    return Array.from(cats);
  }, [allEntries]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Brain className="w-12 h-12 text-purple-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Sign in to view Decision Log</h2>
          <Button asChild><a href={getLoginUrl()}>Sign In</a></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-background/80 backdrop-blur-xl">
        <div className="container flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-3">
            <Link href="/agent-activity" className="text-muted-foreground hover:text-white transition-colors text-sm">
              &larr; Agent Activity
            </Link>
            <div className="w-px h-5 bg-white/10" />
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-purple-400" />
              <h1 className="font-bold text-white">Decision Log</h1>
            </div>
            <span className="text-xs text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full">
              {allEntries.length} entries
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard">
              <Button variant="outline" size="sm" className="text-xs gap-1.5 border-white/10 hover:bg-white/5">
                Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <div className="container px-4 py-6 max-w-5xl mx-auto">
        {/* Scoring Report Panel */}
        <ScoringReportPanel />

        {/* Stats */}
        <DecisionStats entries={allEntries} />

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search decisions, reasoning, triggers..."
              className="w-full bg-white/[0.03] border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-blue-500/50 transition-colors"
            />
          </div>
        </div>

        {/* Decision Source Filter */}
        <div className="flex gap-1.5 mb-4 flex-wrap items-center">
          <Zap className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-[10px] text-muted-foreground mr-1">Source:</span>
          <button
            onClick={() => setFilterSource("all")}
            className={`text-[10px] px-2 py-1 rounded-full border transition-colors ${filterSource === "all" ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
          >
            All
          </button>
          <button
            onClick={() => setFilterSource("deterministic")}
            className={`text-[10px] px-2 py-1 rounded-full border transition-colors flex items-center gap-1 ${filterSource === "deterministic" ? "bg-orange-500/10 border-orange-500/30 text-orange-300" : "border-white/5 text-muted-foreground hover:text-white"}`}
          >
            <Cog className="w-2.5 h-2.5" /> Deterministic
          </button>
          <button
            onClick={() => setFilterSource("llm")}
            className={`text-[10px] px-2 py-1 rounded-full border transition-colors flex items-center gap-1 ${filterSource === "llm" ? "bg-purple-500/10 border-purple-500/30 text-purple-300" : "border-white/5 text-muted-foreground hover:text-white"}`}
          >
            <Brain className="w-2.5 h-2.5" /> LLM
          </button>
        </div>

        {/* Agent Filter */}
        <div className="flex gap-1.5 mb-4 flex-wrap items-center">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <button
            onClick={() => setFilterAgent(undefined)}
            className={`text-[10px] px-2 py-1 rounded-full border transition-colors ${!filterAgent ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
          >
            All Agents
          </button>
          {Object.entries(AGENT_CONFIG).map(([id, cfg]) => (
            <button
              key={id}
              onClick={() => setFilterAgent(filterAgent === id ? undefined : id)}
              className={`text-[10px] px-2 py-1 rounded-full border transition-colors ${filterAgent === id ? `${cfg.bg} ${cfg.border} ${cfg.color}` : "border-white/5 text-muted-foreground hover:text-white"}`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        {/* Category filter */}
        {categories.length > 0 && (
          <div className="flex gap-1.5 mb-6 flex-wrap">
            <button
              onClick={() => setFilterCategory(undefined)}
              className={`text-[10px] px-2 py-1 rounded border transition-colors ${!filterCategory ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
            >
              All Categories
            </button>
            {categories.map(cat => {
              const catInfo = categorizeAction(cat);
              return (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(filterCategory === cat ? undefined : cat)}
                  className={`text-[10px] px-2 py-1 rounded border transition-colors ${filterCategory === cat ? catInfo.color : "border-white/5 text-muted-foreground hover:text-white"}`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Decision entries */}
        <div className="space-y-3">
          {entries.length === 0 ? (
            <div className="text-center py-20">
              <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
              <div className="text-sm text-muted-foreground">
                {searchTerm || filterAgent || filterCategory || filterSource !== "all"
                  ? "No decisions match your filters."
                  : "No agent decisions recorded yet."}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                Complete the interview or submit a task to see agent decisions here.
              </div>
            </div>
          ) : (
            entries.map((entry: any, i: number) => (
              <DecisionCard key={`${entry.agentId}-${entry.timestamp}-${i}`} entry={entry} index={i} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
