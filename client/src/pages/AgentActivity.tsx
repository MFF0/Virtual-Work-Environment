import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot, ArrowRight, ArrowLeftRight, Brain, Shield, Users, Briefcase,
  RefreshCw, Activity, MessageSquare, Target, AlertTriangle, Loader2,
  ChevronDown, ChevronUp, Zap, Radio, Network, Cpu, Clock, CheckCircle,
  XCircle, ArrowUpRight, Cog
} from "lucide-react";
import { useState, useMemo } from "react";
import { Link } from "wouter";

// ─── Agent Colors & Icons ──────────────────────────────────────────────────

const AGENT_CONFIG: Record<string, { color: string; bg: string; border: string; icon: typeof Bot; label: string }> = {
  hr_agent: { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: Users, label: "HR Agent" },
  reviewer_agent: { color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/30", icon: Brain, label: "Sr. Consultant" },
  manager_agent: { color: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-500/30", icon: Briefcase, label: "Manager" },
  policy_agent: { color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30", icon: Cog, label: "Policy Engine" },
  client_agent: { color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30", icon: Shield, label: "Client" },
  orchestrator: { color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30", icon: Cpu, label: "Orchestrator" },
};

function getAgentConfig(id: string) {
  return AGENT_CONFIG[id] || { color: "text-gray-400", bg: "bg-gray-500/10", border: "border-gray-500/30", icon: Bot, label: id };
}

// ─── Agent Profile Card ─────────────────────────────────────────────────────

function AgentProfileCard({ agent, isActive, actionCount }: { agent: any; isActive: boolean; actionCount: number }) {
  const cfg = getAgentConfig(agent.id);
  const Icon = cfg.icon;
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-xl border ${cfg.border} ${cfg.bg} p-4 transition-all hover:shadow-lg hover:shadow-black/20`}
    >
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-lg ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0`}>
          <Icon className={`w-5 h-5 ${cfg.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-white text-sm">{agent.name}</h3>
            {isActive && (
              <span className="flex items-center gap-1 text-[10px] text-green-400 bg-green-500/10 px-1.5 py-0.5 rounded-full">
                <Radio className="w-2.5 h-2.5 animate-pulse" /> Active
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{agent.role?.split('.')[0]}</p>
          {actionCount > 0 && (
            <span className="text-[10px] text-muted-foreground mt-1 inline-block">
              {actionCount} action{actionCount !== 1 ? "s" : ""} taken
            </span>
          )}
        </div>
        <button onClick={() => setExpanded(!expanded)} className="text-muted-foreground hover:text-white transition-colors">
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 pt-3 border-t border-white/5 space-y-2">
              {agent.goals && agent.goals.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Goals</span>
                  <ul className="space-y-0.5">
                    {agent.goals.map((g: string, i: number) => (
                      <li key={i} className="text-xs text-gray-300 flex items-start gap-1.5">
                        <Target className="w-3 h-3 mt-0.5 shrink-0 text-muted-foreground" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {agent.capabilities && agent.capabilities.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Capabilities</span>
                  <div className="flex flex-wrap gap-1">
                    {agent.capabilities.map((c: any, i: number) => (
                      <span key={i} className="text-[10px] bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-gray-400">
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {agent.canDelegateTo && agent.canDelegateTo.length > 0 && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ArrowRight className="w-3 h-3" />
                  <span>Delegates to: {agent.canDelegateTo.map((id: string) => getAgentConfig(id).label).join(", ")}</span>
                </div>
              )}
              {agent.canEscalateTo && agent.canEscalateTo.length > 0 && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Escalates to: {agent.canEscalateTo.map((id: string) => getAgentConfig(id).label).join(", ")}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Inter-Agent Message Card ───────────────────────────────────────────────

function InterAgentMessageCard({ message }: { message: any }) {
  const fromCfg = getAgentConfig(message.from);
  const toCfg = message.to === "broadcast"
    ? { color: "text-white", label: "All Agents", icon: Network, bg: "bg-white/10", border: "border-white/20" }
    : getAgentConfig(message.to);
  const FromIcon = fromCfg.icon;
  const ToIcon = toCfg.icon;
  const [expanded, setExpanded] = useState(false);

  const typeColors: Record<string, string> = {
    request: "bg-blue-500/20 text-blue-300 border-blue-500/30",
    response: "bg-green-500/20 text-green-300 border-green-500/30",
    notification: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    delegation: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    escalation: "bg-red-500/20 text-red-300 border-red-500/30",
  };

  const timeStr = new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      className="group relative"
    >
      {/* Timeline connector */}
      <div className="absolute left-5 top-10 bottom-0 w-px bg-white/5 group-last:hidden" />

      <div className="flex gap-3">
        {/* Timeline dot */}
        <div className={`w-10 h-10 rounded-full ${fromCfg.bg} border ${fromCfg.border} flex items-center justify-center shrink-0 z-10`}>
          <FromIcon className={`w-4 h-4 ${fromCfg.color}`} />
        </div>

        <div className="flex-1 min-w-0 pb-4">
          {/* Header */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`font-medium text-sm ${fromCfg.color}`}>{fromCfg.label}</span>
            <ArrowLeftRight className="w-3 h-3 text-muted-foreground" />
            <span className={`font-medium text-sm ${toCfg.color}`}>{toCfg.label}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${typeColors[message.type] || typeColors.notification}`}>
              {message.type}
            </span>
            <span className="text-[10px] text-muted-foreground ml-auto">{timeStr}</span>
          </div>

          {/* Subject */}
          <div className="text-sm text-gray-200 mt-1 font-medium">{message.subject}</div>

          {/* Payload preview */}
          {message.payload && (
            <div className="mt-2">
              <button
                onClick={() => setExpanded(!expanded)}
                className="text-xs text-muted-foreground hover:text-white flex items-center gap-1 transition-colors"
              >
                <Zap className="w-3 h-3" />
                {expanded ? "Hide payload" : "View payload"}
                {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              <AnimatePresence>
                {expanded && (
                  <motion.pre
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mt-1 text-xs bg-black/30 border border-white/5 rounded-lg p-3 overflow-x-auto text-gray-400 font-mono"
                  >
                    {typeof message.payload === 'string' ? message.payload : JSON.stringify(message.payload, null, 2)}
                  </motion.pre>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Shared State Panel ─────────────────────────────────────────────────────

function SharedStatePanel({ state }: { state: any }) {
  if (!state) return null;

  const candidate = state.candidateProfile;
  const project = state.project;

  const readinessColors: Record<string, string> = {
    onboarding: "text-yellow-400 bg-yellow-500/10",
    not_ready: "text-red-400 bg-red-500/10",
    intern_ready: "text-blue-400 bg-blue-500/10",
    coop_ready: "text-green-400 bg-green-500/10",
    developing: "text-blue-400 bg-blue-500/10",
    competent: "text-green-400 bg-green-500/10",
    proficient: "text-purple-400 bg-purple-500/10",
  };

  return (
    <div className="space-y-4">
      {/* Candidate Profile */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
        <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
          <Users className="w-3.5 h-3.5" /> Candidate Profile
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-[10px] text-muted-foreground block">Name</span>
            <span className="text-sm text-white block">{candidate?.name || "Unknown"}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Status</span>
            <span className="text-sm block">{candidate?.hired ? <span className="text-green-400">Hired</span> : <span className="text-yellow-400">Pending</span>}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Readiness</span>
            <span className={`text-xs px-2 py-0.5 rounded-full ${readinessColors[candidate?.readinessLevel] || "text-gray-400 bg-gray-500/10"}`}>
              {(candidate?.readinessLevel || "unknown").replace(/_/g, " ")}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Tasks Completed</span>
            <span className="text-sm text-white block">{candidate?.completedTaskCount || 0}</span>
          </div>
          {candidate?.interviewScores && (
            <div className="col-span-2">
              <span className="text-[10px] text-muted-foreground mb-1 block">Interview Scores</span>
              <div className="flex gap-2">
                {Object.entries(candidate.interviewScores).map(([key, val]) => (
                  <span key={key} className="text-[10px] bg-white/5 border border-white/10 rounded px-2 py-1 text-gray-300">
                    {key}: <span className="text-white font-medium">{String(val)}</span>/4
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Project State */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
        <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
          <Briefcase className="w-3.5 h-3.5" /> Project State
        </h4>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-[10px] text-muted-foreground block">Project</span>
            <span className="text-sm text-white block">{project?.name || "Unknown"}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Status</span>
            <span className="text-sm text-white capitalize block">{project?.status?.replace(/_/g, " ") || "Unknown"}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Client Satisfaction</span>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${(project?.clientSatisfaction || 0) >= 70 ? "bg-green-500" : (project?.clientSatisfaction || 0) >= 40 ? "bg-yellow-500" : "bg-red-500"}`}
                  style={{ width: `${project?.clientSatisfaction || 0}%` }}
                />
              </div>
              <span className="text-xs text-white font-medium">{project?.clientSatisfaction || 0}%</span>
            </div>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground block">Active Tasks</span>
            <span className="text-sm text-white block">{project?.activeTasks?.length || 0}</span>
          </div>
        </div>
        {project?.riskFlags && project.riskFlags.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/5">
            <span className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-red-400" /> Risk Flags
            </span>
            <div className="space-y-1">
              {project.riskFlags.map((flag: string, i: number) => (
                <div key={i} className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded px-2 py-1">{flag}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recent Agent Decisions */}
      {state.agentDecisionLog && state.agentDecisionLog.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
            <Activity className="w-3.5 h-3.5" /> Recent Agent Decisions
          </h4>
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {state.agentDecisionLog.slice(0, 10).map((d: any, i: number) => {
              const cfg = getAgentConfig(d.agentId);
              return (
                <div key={i} className="flex items-start gap-2 text-xs">
                  <div className={`w-5 h-5 rounded ${cfg.bg} border ${cfg.border} flex items-center justify-center shrink-0 mt-0.5`}>
                    <cfg.icon className={`w-3 h-3 ${cfg.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`font-medium ${cfg.color}`}>{cfg.label}</span>
                      <span className="text-muted-foreground">→</span>
                      <span className="text-gray-300 truncate">{d.action}</span>
                    </div>
                    <span className="text-muted-foreground line-clamp-1">{d.reasoning}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Event Log Panel ───────────────────────────────────────────────────────

function EventLogPanel() {
  const eventsQuery = trpc.orchestratorLog.events.useQuery({ limit: 30 });
  const [expandedEvent, setExpandedEvent] = useState<number | null>(null);
  const eventDetailQuery = trpc.orchestratorLog.eventDetail.useQuery(
    { eventId: expandedEvent! },
    { enabled: expandedEvent !== null }
  );

  const events = eventsQuery.data || [];

  const statusIcon = (status: string) => {
    if (status === "completed") return <CheckCircle className="w-3 h-3 text-green-400" />;
    if (status === "failed") return <XCircle className="w-3 h-3 text-red-400" />;
    if (status === "processing") return <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />;
    return <Clock className="w-3 h-3 text-muted-foreground" />;
  };

  const eventTypeColors: Record<string, string> = {
    InterviewCompleted: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    SubmissionCreated: "text-purple-400 bg-purple-500/10 border-purple-500/30",
    ReviewCompleted: "text-blue-400 bg-blue-500/10 border-blue-500/30",
    DeadlineMissed: "text-red-400 bg-red-500/10 border-red-500/30",
    EscalationTriggered: "text-orange-400 bg-orange-500/10 border-orange-500/30",
    StudentQuestion: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
    TaskGenerated: "text-amber-400 bg-amber-500/10 border-amber-500/30",
  };

  if (events.length === 0) {
    return (
      <div className="text-center py-12">
        <Cpu className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-30" />
        <div className="text-sm text-muted-foreground">No orchestrator events yet.</div>
        <div className="text-xs text-muted-foreground mt-1">Complete the interview or submit a task to trigger the orchestrator.</div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {events.map((evt: any) => {
        const isExpanded = expandedEvent === evt.id;
        const detail = isExpanded ? eventDetailQuery.data : null;
        const colorClass = eventTypeColors[evt.eventType] || "text-gray-400 bg-gray-500/10 border-gray-500/30";

        return (
          <div key={evt.id} className="rounded-lg border border-white/5 bg-white/[0.02] overflow-hidden">
            <button
              onClick={() => setExpandedEvent(isExpanded ? null : evt.id)}
              className="w-full p-3 flex items-center gap-3 text-left hover:bg-white/[0.02] transition-colors"
            >
              {statusIcon(evt.status)}
              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${colorClass}`}>
                {evt.eventType}
              </span>
              <span className="text-xs text-muted-foreground flex-1 truncate">
                {evt.sourceAction}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {new Date(evt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              {isExpanded ? <ChevronUp className="w-3 h-3 text-muted-foreground" /> : <ChevronDown className="w-3 h-3 text-muted-foreground" />}
            </button>

            <AnimatePresence>
              {isExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-3 pb-3 space-y-2">
                    {/* Event payload */}
                    <div className="bg-black/20 border border-white/5 rounded-lg p-3">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1 block">Event Payload</span>
                      <pre className="text-xs text-gray-400 font-mono overflow-x-auto">
                        {JSON.stringify(typeof evt.payload === 'string' ? JSON.parse(evt.payload) : evt.payload, null, 2)}
                      </pre>
                    </div>

                    {/* Actions taken */}
                    {detail?.actions && detail.actions.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Actions Taken ({detail.actions.length})</span>
                        {detail.actions.map((action: any) => {
                          const agentCfg = getAgentConfig(action.agentName);
                          return (
                            <div key={action.id} className={`rounded-lg border ${agentCfg.border} ${agentCfg.bg} p-2.5`}>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-xs font-medium ${agentCfg.color}`}>{agentCfg.label}</span>
                                <span className="text-[10px] bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-gray-300">
                                  {action.actionType}
                                </span>
                                {action.deterministic && (
                                  <span className="text-[10px] bg-orange-500/10 border border-orange-500/30 text-orange-300 rounded px-1.5 py-0.5">
                                    DETERMINISTIC
                                  </span>
                                )}
                                {!action.deterministic && (
                                  <span className="text-[10px] bg-purple-500/10 border border-purple-500/30 text-purple-300 rounded px-1.5 py-0.5">
                                    LLM
                                  </span>
                                )}
                                <span className={`text-[10px] ml-auto ${action.status === "executed" ? "text-green-400" : "text-red-400"}`}>
                                  {action.status}
                                </span>
                              </div>
                              {action.reasoningSummary && (
                                <div className="text-xs text-gray-400 mt-1.5 line-clamp-3">{action.reasoningSummary}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {eventDetailQuery.isLoading && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                        <Loader2 className="w-3 h-3 animate-spin" /> Loading event details...
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function AgentActivity() {
  const { user, loading: authLoading, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<"messages" | "state" | "events">("messages");
  const [filterAgent, setFilterAgent] = useState<string | undefined>(undefined);

  const profilesQuery = trpc.agentSystem.profiles.useQuery(undefined, { enabled: isAuthenticated });
  const sharedStateQuery = trpc.agentSystem.sharedState.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 5000 });
  const messagesQuery = trpc.agentSystem.interAgentMessages.useQuery(
    filterAgent ? { agentId: filterAgent as any, limit: 50 } : { limit: 50 },
    { enabled: isAuthenticated, refetchInterval: 3000 }
  );
  const actionsQuery = trpc.orchestratorLog.actions.useQuery({ limit: 100 }, { enabled: isAuthenticated, refetchInterval: 5000 });

  const utils = trpc.useUtils();
  const deadlineCheckMutation = trpc.orchestratorLog.checkDeadlines.useMutation({
    onSuccess: (result) => {
      utils.agentSystem.invalidate();
      utils.orchestratorLog.invalidate();
    },
  });

  // Count actions per agent
  const agentActionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (actionsQuery.data || []).forEach((a: any) => {
      counts[a.agentName] = (counts[a.agentName] || 0) + 1;
    });
    return counts;
  }, [actionsQuery.data]);

  // Determine which agents are "active" based on recent actions
  const activeAgents = useMemo(() => {
    const actions = actionsQuery.data || [];
    const recent = actions.filter((a: any) => Date.now() - new Date(a.createdAt).getTime() < 120000);
    const ids = new Set<string>();
    recent.forEach((a: any) => ids.add(a.agentName));
    return ids;
  }, [actionsQuery.data]);

  const messages = messagesQuery.data || [];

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
          <Bot className="w-12 h-12 text-blue-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Sign in to view Agent Activity</h2>
          <Button asChild><a href={getLoginUrl()}>Sign In</a></Button>
        </div>
      </div>
    );
  }

  const profiles = profilesQuery.data || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-background/80 backdrop-blur-xl">
        <div className="container flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="text-muted-foreground hover:text-white transition-colors text-sm">
              ← Dashboard
            </Link>
            <div className="w-px h-5 bg-white/10" />
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-400" />
              <h1 className="font-bold text-white">Agent Activity</h1>
            </div>
            <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Radio className="w-2.5 h-2.5 animate-pulse" /> Live
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 border-orange-500/30 text-orange-300 hover:bg-orange-500/10"
              onClick={() => deadlineCheckMutation.mutate()}
              disabled={deadlineCheckMutation.isPending}
            >
              {deadlineCheckMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              Check Deadlines
            </Button>
            <Link href="/decision-log">
              <Button variant="outline" size="sm" className="text-xs gap-1.5 border-white/10 hover:bg-white/5">
                <Brain className="w-3.5 h-3.5" /> Decision Log
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              className="text-xs gap-1.5 border-white/10 hover:bg-white/5"
              onClick={() => {
                utils.agentSystem.invalidate();
                utils.orchestratorLog.invalidate();
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </Button>
          </div>
        </div>
      </header>

      <div className="container px-4 py-6">
        {/* Deadline check result */}
        {deadlineCheckMutation.data && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 rounded-xl border border-orange-500/30 bg-orange-500/10 p-4"
          >
            <div className="flex items-center gap-2 text-sm text-orange-300">
              <AlertTriangle className="w-4 h-4" />
              <span className="font-medium">Deadline Check Complete</span>
            </div>
            <div className="text-xs text-orange-200/70 mt-1">
              Checked {deadlineCheckMutation.data.checkedTasks} tasks.{" "}
              {deadlineCheckMutation.data.overdueTasks} overdue.{" "}
              {deadlineCheckMutation.data.eventsFired.length} new DeadlineMissed events fired.
              {deadlineCheckMutation.data.eventsFired.map((e: any) => (
                <span key={e.taskId} className="block mt-0.5">
                  → {e.taskTitle} (Event #{e.eventId}, {e.actionsExecuted} actions)
                </span>
              ))}
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Agent Profiles */}
          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2 mb-2">
              <Network className="w-3.5 h-3.5" /> Agent Registry ({profiles.length})
            </h2>
            {profiles.map((agent: any) => (
              <AgentProfileCard
                key={agent.id}
                agent={agent}
                isActive={activeAgents.has(agent.id)}
                actionCount={agentActionCounts[agent.id] || 0}
              />
            ))}
          </div>

          {/* Center: Inter-Agent Messages */}
          <div className="lg:col-span-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5" /> Inter-Agent Communication
                </h2>
                <span className="text-[10px] bg-white/5 text-muted-foreground px-1.5 py-0.5 rounded">
                  {messages.length} messages
                </span>
              </div>
            </div>

            {/* Agent Filter */}
            <div className="flex gap-1.5 mb-4 flex-wrap">
              <button
                onClick={() => setFilterAgent(undefined)}
                className={`text-[10px] px-2 py-1 rounded-full border transition-colors ${!filterAgent ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white hover:border-white/10"}`}
              >
                All
              </button>
              {Object.entries(AGENT_CONFIG).map(([id, cfg]) => (
                <button
                  key={id}
                  onClick={() => setFilterAgent(filterAgent === id ? undefined : id)}
                  className={`text-[10px] px-2 py-1 rounded-full border transition-colors flex items-center gap-1 ${filterAgent === id ? `${cfg.bg} ${cfg.border} ${cfg.color}` : "border-white/5 text-muted-foreground hover:text-white hover:border-white/10"}`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>

            {/* Messages Timeline */}
            <div className="space-y-0">
              {messages.length === 0 ? (
                <div className="text-center py-16">
                  <MessageSquare className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-30" />
                  <div className="text-sm text-muted-foreground">No inter-agent messages yet.</div>
                  <div className="text-xs text-muted-foreground mt-1">Complete the interview or submit a task to trigger agent communication.</div>
                </div>
              ) : (
                messages.slice().reverse().map((msg: any, i: number) => (
                  <InterAgentMessageCard key={msg.id || i} message={msg} />
                ))
              )}
            </div>
          </div>

          {/* Right: Shared State + Event Log */}
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2 mb-4">
              <h2 className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Brain className="w-3.5 h-3.5" /> System State
              </h2>
            </div>

            <div className="flex gap-1.5 mb-4">
              <button
                onClick={() => setActiveTab("state")}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${activeTab === "state" ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
              >
                Shared State
              </button>
              <button
                onClick={() => setActiveTab("events")}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${activeTab === "events" ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
              >
                Event Log
              </button>
              <button
                onClick={() => setActiveTab("messages")}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${activeTab === "messages" ? "bg-white/10 border-white/20 text-white" : "border-white/5 text-muted-foreground hover:text-white"}`}
              >
                Raw JSON
              </button>
            </div>

            {activeTab === "state" ? (
              <SharedStatePanel state={sharedStateQuery.data} />
            ) : activeTab === "events" ? (
              <EventLogPanel />
            ) : (
              <pre className="text-xs bg-black/30 border border-white/5 rounded-xl p-4 overflow-auto max-h-[600px] text-gray-400 font-mono">
                {sharedStateQuery.data ? JSON.stringify(sharedStateQuery.data, null, 2) : "Loading..."}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
