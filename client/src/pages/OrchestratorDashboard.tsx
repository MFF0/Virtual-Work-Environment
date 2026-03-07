import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot, Brain, Shield, Users, Briefcase, Activity, Loader2,
  Clock, Network, Zap, Cog, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle, XCircle, ArrowRight,
  BarChart3, Timer, Cpu, RefreshCw, Play
} from "lucide-react";
import { useState, useMemo } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

// ─── Agent Config ───────────────────────────────────────────────────────────

const AGENT_CONFIG: Record<string, { color: string; bg: string; border: string; icon: typeof Bot; label: string; name: string }> = {
  hr_agent: { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: Users, label: "HR Agent", name: "Sarah Chen" },
  reviewer_agent: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", icon: Brain, label: "Reviewer", name: "Dr. Alex Rivera" },
  manager_agent: { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", icon: Briefcase, label: "Manager", name: "David Park" },
  policy_agent: { color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", icon: Cog, label: "Policy Engine", name: "Policy Engine" },
  client_agent: { color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", icon: Shield, label: "Client", name: "James Morrison" },
  senior_consultant_agent: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", icon: Brain, label: "Sr. Consultant", name: "Dr. Alex Rivera" },
};

function getAgentConfig(id: string) {
  return AGENT_CONFIG[id] || { color: "text-gray-400", bg: "bg-gray-500/10", border: "border-gray-500/30", icon: Bot, label: id, name: id };
}

const EVENT_COLORS: Record<string, { color: string; bg: string; border: string }> = {
  InterviewCompleted: { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30" },
  SubmissionCreated: { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30" },
  ReviewCompleted: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30" },
  DeadlineMissed: { color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/30" },
  EscalationTriggered: { color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30" },
  StudentQuestion: { color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30" },
  TaskGenerated: { color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30" },
};

function getEventStyle(eventType: string) {
  return EVENT_COLORS[eventType] || { color: "text-gray-400", bg: "bg-gray-500/10", border: "border-gray-500/30" };
}

// ─── Event Timeline Card ────────────────────────────────────────────────────

function EventCard({ event, index }: { event: any; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const style = getEventStyle(event.eventType);
  const timeStr = new Date(event.createdAt).toLocaleString([], {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit"
  });

  const statusIcon = event.status === "completed"
    ? <CheckCircle className="w-3.5 h-3.5 text-green-400" />
    : event.status === "failed"
    ? <XCircle className="w-3.5 h-3.5 text-red-400" />
    : event.status === "processing"
    ? <Loader2 className="w-3.5 h-3.5 text-yellow-400 animate-spin" />
    : <Clock className="w-3.5 h-3.5 text-gray-400" />;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.5) }}
      className={`rounded-xl border ${style.border} ${style.bg} overflow-hidden`}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full p-4 flex items-center gap-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        {/* Timeline dot */}
        <div className={`w-3 h-3 rounded-full ${style.bg} border-2 ${style.border} shrink-0`} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`font-semibold text-sm ${style.color}`}>{event.eventType}</span>
            {statusIcon}
            <span className="text-[10px] text-muted-foreground">{event.sourceAction}</span>
          </div>
        </div>

        <div className="text-right shrink-0 flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">{timeStr}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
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
              <div className="bg-black/20 border border-white/5 rounded-lg p-3">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Event Payload</span>
                <pre className="text-xs text-gray-400 font-mono overflow-x-auto whitespace-pre-wrap">
                  {typeof event.payload === 'string'
                    ? JSON.stringify(JSON.parse(event.payload), null, 2)
                    : JSON.stringify(event.payload, null, 2)}
                </pre>
              </div>
              {event.error && (
                <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                  <span className="text-[10px] uppercase tracking-wider text-red-400 mb-1 block">Error</span>
                  <div className="text-xs text-red-300">{event.error}</div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Agent Stats Panel ──────────────────────────────────────────────────────

function AgentStatsPanel({ actions }: { actions: any[] }) {
  const stats = useMemo(() => {
    const agentStats: Record<string, { total: number; deterministic: number; llm: number; types: Record<string, number> }> = {};

    actions.forEach(a => {
      if (!agentStats[a.agentId]) {
        agentStats[a.agentId] = { total: 0, deterministic: 0, llm: 0, types: {} };
      }
      const s = agentStats[a.agentId];
      s.total++;
      if (a.deterministic) s.deterministic++;
      else s.llm++;
      const at = a.actionType || "";
      s.types[at] = (s.types[at] || 0) + 1;
    });

    return agentStats;
  }, [actions]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {Object.entries(stats).map(([agentId, s]) => {
        const cfg = getAgentConfig(agentId);
        const Icon = cfg.icon;
        return (
          <div key={agentId} className={`rounded-xl border ${cfg.border} ${cfg.bg} p-4`}>
            <div className="flex items-center gap-2 mb-3">
              <div className={`w-8 h-8 rounded-lg ${cfg.bg} border ${cfg.border} flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${cfg.color}`} />
              </div>
              <div>
                <div className={`text-sm font-semibold ${cfg.color}`}>{cfg.name}</div>
                <div className="text-[10px] text-muted-foreground">{cfg.label}</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center mb-3">
              <div>
                <div className="text-lg font-bold text-white">{s.total}</div>
                <div className="text-[9px] text-muted-foreground">Total</div>
              </div>
              <div>
                <div className="text-lg font-bold text-orange-300">{s.deterministic}</div>
                <div className="text-[9px] text-orange-400/70">Rules</div>
              </div>
              <div>
                <div className="text-lg font-bold text-purple-300">{s.llm}</div>
                <div className="text-[9px] text-purple-400/70">LLM</div>
              </div>
            </div>
            <div className="space-y-1">
              {Object.entries(s.types).slice(0, 4).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between text-[10px]">
                  <span className="text-gray-400 font-mono truncate">{type}</span>
                  <span className="text-white font-medium ml-2">{count}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function OrchestratorDashboard() {
  const { loading: authLoading, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<"timeline" | "agents" | "actions">("timeline");

  const eventsQuery = trpc.orchestratorLog.events.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 5000 });
  const actionsQuery = trpc.orchestratorLog.actions.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 5000 });
  const checkDeadlines = trpc.orchestratorLog.checkDeadlines.useMutation({
    onSuccess: (data) => {
      toast.success(`Checked ${data.checkedTasks} tasks. ${data.overdueTasks} overdue. ${data.eventsFired.length} events fired.`);
      eventsQuery.refetch();
      actionsQuery.refetch();
    },
    onError: () => toast.error("Failed to check deadlines"),
  });

  const events = useMemo(() => [...(eventsQuery.data || [])].reverse(), [eventsQuery.data]);
  const actions = useMemo(() => [...(actionsQuery.data || [])].reverse(), [actionsQuery.data]);

  const summaryStats = useMemo(() => {
    const allActions = actionsQuery.data || [];
    const allEvents = eventsQuery.data || [];
    const deterministic = allActions.filter((a: any) => a.deterministic).length;
    const llm = allActions.filter((a: any) => !a.deterministic).length;
    const escalations = allActions.filter((a: any) => (a.actionType || "").includes("ESCALAT")).length;
    const negotiations = allActions.filter((a: any) =>
      (a.reasoningSummary || "").includes("negotiation") || (a.payload as any)?.warning === "borderline_score"
    ).length;
    return {
      totalEvents: allEvents.length,
      totalActions: allActions.length,
      deterministic,
      llm,
      escalations,
      negotiations,
    };
  }, [eventsQuery.data, actionsQuery.data]);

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
          <Cpu className="w-12 h-12 text-blue-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Sign in to view Orchestrator Dashboard</h2>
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
            <Link href="/dashboard" className="text-muted-foreground hover:text-white transition-colors text-sm">
              &larr; Dashboard
            </Link>
            <div className="w-px h-5 bg-white/10" />
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-blue-400" />
              <h1 className="font-bold text-white">Orchestrator Dashboard</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 border-red-500/30 text-red-300 hover:bg-red-500/10"
              onClick={() => checkDeadlines.mutate()}
              disabled={checkDeadlines.isPending}
            >
              {checkDeadlines.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Timer className="w-3.5 h-3.5" />}
              Check Deadlines
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 border-white/10 hover:bg-white/5"
              onClick={() => { eventsQuery.refetch(); actionsQuery.refetch(); }}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          </div>
        </div>
      </header>

      <div className="container px-4 py-6 max-w-6xl mx-auto">
        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-center">
            <Zap className="w-4 h-4 text-blue-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-white">{summaryStats.totalEvents}</div>
            <div className="text-[10px] text-muted-foreground">Events</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-center">
            <Play className="w-4 h-4 text-green-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-white">{summaryStats.totalActions}</div>
            <div className="text-[10px] text-muted-foreground">Actions</div>
          </div>
          <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 text-center">
            <Cog className="w-4 h-4 text-orange-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-orange-300">{summaryStats.deterministic}</div>
            <div className="text-[10px] text-orange-400/70">Deterministic</div>
          </div>
          <div className="rounded-xl border border-purple-500/20 bg-purple-500/5 p-3 text-center">
            <Brain className="w-4 h-4 text-purple-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-purple-300">{summaryStats.llm}</div>
            <div className="text-[10px] text-purple-400/70">LLM-Driven</div>
          </div>
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-center">
            <AlertTriangle className="w-4 h-4 text-red-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-red-300">{summaryStats.escalations}</div>
            <div className="text-[10px] text-red-400/70">Escalations</div>
          </div>
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-center">
            <Network className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
            <div className="text-2xl font-bold text-cyan-300">{summaryStats.negotiations}</div>
            <div className="text-[10px] text-cyan-400/70">Negotiations</div>
          </div>
        </div>

        {/* Navigation links */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <Link href="/agent-activity">
            <Button variant="outline" size="sm" className="text-xs gap-1.5 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10">
              <Activity className="w-3.5 h-3.5" /> Agent Activity
            </Button>
          </Link>
          <Link href="/decision-log">
            <Button variant="outline" size="sm" className="text-xs gap-1.5 border-purple-500/30 text-purple-300 hover:bg-purple-500/10">
              <BarChart3 className="w-3.5 h-3.5" /> Decision Log
            </Button>
          </Link>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-1 mb-6 bg-white/[0.03] border border-white/10 rounded-lg p-1 w-fit">
          {([
            { id: "timeline" as const, label: "Event Timeline", icon: Clock },
            { id: "agents" as const, label: "Agent Stats", icon: Users },
            { id: "actions" as const, label: "Action Log", icon: Zap },
          ]).map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors ${
                  activeTab === tab.id
                    ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === "timeline" && (
          <div className="space-y-3">
            {events.length === 0 ? (
              <div className="text-center py-20">
                <Clock className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
                <div className="text-sm text-muted-foreground">No orchestrator events yet.</div>
                <div className="text-xs text-muted-foreground mt-1">Complete the interview or submit a task to see events here.</div>
              </div>
            ) : (
              events.map((event: any, i: number) => (
                <EventCard key={event.id || i} event={event} index={i} />
              ))
            )}
          </div>
        )}

        {activeTab === "agents" && (
          <div>
            {actions.length === 0 ? (
              <div className="text-center py-20">
                <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
                <div className="text-sm text-muted-foreground">No agent activity yet.</div>
              </div>
            ) : (
              <AgentStatsPanel actions={actions} />
            )}
          </div>
        )}

        {activeTab === "actions" && (
          <div className="space-y-2">
            {actions.length === 0 ? (
              <div className="text-center py-20">
                <Zap className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-30" />
                <div className="text-sm text-muted-foreground">No actions executed yet.</div>
              </div>
            ) : (
              actions.map((action: any, i: number) => {
                const cfg = getAgentConfig(action.agentId);
                const Icon = cfg.icon;
                const isDeterministic = action.deterministic;
                const timeStr = new Date(action.createdAt).toLocaleString([], {
                  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit"
                });

                return (
                  <motion.div
                    key={action.id || i}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.02, 0.3) }}
                    className={`rounded-lg border ${cfg.border} ${cfg.bg} p-3 flex items-start gap-3`}
                  >
                    <div className={`w-7 h-7 rounded-md ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0 mt-0.5`}>
                      <Icon className={`w-3.5 h-3.5 ${cfg.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-medium ${cfg.color}`}>{cfg.name}</span>
                        <ArrowRight className="w-3 h-3 text-muted-foreground" />
                        <span className="text-xs font-mono text-white">{action.actionType}</span>
                        {isDeterministic ? (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-orange-500/10 border border-orange-500/30 text-orange-300">RULE</span>
                        ) : (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-purple-500/10 border border-purple-500/30 text-purple-300">LLM</span>
                        )}
                        {action.status === "executed" && <CheckCircle className="w-3 h-3 text-green-400" />}
                        {action.status === "failed" && <XCircle className="w-3 h-3 text-red-400" />}
                      </div>
                      <div className="text-[11px] text-gray-400 mt-0.5 line-clamp-2">{action.reasoningSummary}</div>
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">{timeStr}</span>
                  </motion.div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
