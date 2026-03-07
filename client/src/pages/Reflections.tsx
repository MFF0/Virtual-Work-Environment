import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, BookOpen, Loader2, CheckCircle2, PenLine, Clock, Brain, HelpCircle } from "lucide-react";

function RatingButtons({ value, onChange, max = 5, labels }: { value: number; onChange: (v: number) => void; max?: number; labels?: string[] }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => i + 1).map(v => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`w-10 h-10 rounded-lg text-sm font-medium transition-all border ${
            value === v
              ? "bg-blue-600 text-white border-blue-500"
              : "bg-zinc-800/50 text-zinc-400 border-zinc-700 hover:border-zinc-500"
          }`}
          title={labels?.[v - 1]}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

function ReflectionForm({ tasks, onSuccess }: { tasks: any[]; onSuccess: () => void }) {
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [form, setForm] = useState({
    whatHappened: "", whatWentWell: "", whatWasChallenging: "", whatWouldChange: "", actionPlan: "",
    selfScoreEffort: 0, selfScoreQuality: 0, selfScoreLearning: 0,
    timeSpentMinutes: "", difficultyRating: 0, helpSeeking: "none" as "none" | "agent_only" | "external" | "both",
  });

  const submitMutation = trpc.reflections.submit.useMutation({ onSuccess });
  const set = (key: string, val: any) => setForm(prev => ({ ...prev, [key]: val }));

  const completedTasks = tasks.filter(t => t.status === "completed" || t.status === "submitted");
  const canSubmit = form.whatHappened.length >= 10 && form.whatWentWell.length >= 10 &&
    form.whatWasChallenging.length >= 10 && form.whatWouldChange.length >= 10 && form.actionPlan.length >= 10 &&
    form.selfScoreEffort > 0 && form.selfScoreQuality > 0 && form.selfScoreLearning > 0;

  const handleSubmit = () => {
    submitMutation.mutate({
      taskId: selectedTaskId || undefined,
      whatHappened: form.whatHappened,
      whatWentWell: form.whatWentWell,
      whatWasChallenging: form.whatWasChallenging,
      whatWouldChange: form.whatWouldChange,
      actionPlan: form.actionPlan,
      selfScoreEffort: form.selfScoreEffort,
      selfScoreQuality: form.selfScoreQuality,
      selfScoreLearning: form.selfScoreLearning,
      timeSpentMinutes: form.timeSpentMinutes ? parseInt(form.timeSpentMinutes) : undefined,
      difficultyRating: form.difficultyRating || undefined,
      helpSeeking: form.helpSeeking,
    });
  };

  return (
    <Card className="bg-zinc-900 border-zinc-800">
      <CardHeader>
        <CardTitle className="text-xl text-zinc-100 flex items-center gap-2">
          <PenLine className="w-5 h-5 text-blue-400" />
          New Reflection
        </CardTitle>
        <CardDescription className="text-zinc-400">
          Reflect on your recent work using the Gibbs Reflective Cycle framework.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Task Selection */}
        {completedTasks.length > 0 && (
          <div className="space-y-2">
            <Label className="text-zinc-300">Link to a task (optional)</Label>
            <Select onValueChange={(v) => setSelectedTaskId(parseInt(v))}>
              <SelectTrigger className="bg-zinc-800 border-zinc-700 text-zinc-200">
                <SelectValue placeholder="Select a task..." />
              </SelectTrigger>
              <SelectContent className="bg-zinc-800 border-zinc-700">
                {completedTasks.map(t => (
                  <SelectItem key={t.id} value={String(t.id)} className="text-zinc-200">{t.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Gibbs Cycle Questions */}
        <div className="space-y-4">
          <div className="text-sm font-medium text-zinc-300 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-400" /> Structured Reflection
          </div>

          <div className="space-y-2">
            <Label className="text-zinc-400 text-sm">1. Description — What did you work on?</Label>
            <Textarea value={form.whatHappened} onChange={e => set("whatHappened", e.target.value)}
              placeholder="Describe the task, what you were asked to do, and what you produced..."
              className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]" />
          </div>

          <div className="space-y-2">
            <Label className="text-zinc-400 text-sm">2. Evaluation — What went well?</Label>
            <Textarea value={form.whatWentWell} onChange={e => set("whatWentWell", e.target.value)}
              placeholder="What aspects of your work are you proud of? What skills did you apply effectively?"
              className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]" />
          </div>

          <div className="space-y-2">
            <Label className="text-zinc-400 text-sm">3. Analysis — What was challenging?</Label>
            <Textarea value={form.whatWasChallenging} onChange={e => set("whatWasChallenging", e.target.value)}
              placeholder="What difficulties did you encounter? What took longer than expected?"
              className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]" />
          </div>

          <div className="space-y-2">
            <Label className="text-zinc-400 text-sm">4. Conclusion — What would you do differently?</Label>
            <Textarea value={form.whatWouldChange} onChange={e => set("whatWouldChange", e.target.value)}
              placeholder="If you could redo this task, what would you change about your approach?"
              className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]" />
          </div>

          <div className="space-y-2">
            <Label className="text-zinc-400 text-sm">5. Action Plan — What specific steps will you take next?</Label>
            <Textarea value={form.actionPlan} onChange={e => set("actionPlan", e.target.value)}
              placeholder="List concrete actions you'll take to improve on your next task..."
              className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]" />
          </div>
        </div>

        {/* Self-Assessment Scores */}
        <div className="border-t border-zinc-800 pt-6 space-y-4">
          <div className="text-sm font-medium text-zinc-300 flex items-center gap-2">
            <Brain className="w-4 h-4 text-purple-400" /> Self-Assessment
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Effort (1=Minimal, 5=Maximum)</Label>
              <RatingButtons value={form.selfScoreEffort} onChange={v => set("selfScoreEffort", v)} />
            </div>
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Quality (1=Poor, 5=Excellent)</Label>
              <RatingButtons value={form.selfScoreQuality} onChange={v => set("selfScoreQuality", v)} />
            </div>
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Learning (1=Nothing, 5=A lot)</Label>
              <RatingButtons value={form.selfScoreLearning} onChange={v => set("selfScoreLearning", v)} />
            </div>
          </div>
        </div>

        {/* Metacognitive Indicators */}
        <div className="border-t border-zinc-800 pt-6 space-y-4">
          <div className="text-sm font-medium text-zinc-300 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" /> Metacognitive Indicators (Optional)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Time spent (minutes)</Label>
              <input type="number" value={form.timeSpentMinutes} onChange={e => set("timeSpentMinutes", e.target.value)}
                placeholder="e.g., 45"
                className="w-full px-3 py-2 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm" />
            </div>
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Difficulty (1-5)</Label>
              <RatingButtons value={form.difficultyRating} onChange={v => set("difficultyRating", v)} />
            </div>
            <div className="space-y-2">
              <Label className="text-zinc-400 text-xs">Help-Seeking</Label>
              <Select value={form.helpSeeking} onValueChange={v => set("helpSeeking", v)}>
                <SelectTrigger className="bg-zinc-800 border-zinc-700 text-zinc-200 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-zinc-800 border-zinc-700">
                  <SelectItem value="none" className="text-zinc-200">No help needed</SelectItem>
                  <SelectItem value="agent_only" className="text-zinc-200">Asked AI agents</SelectItem>
                  <SelectItem value="external" className="text-zinc-200">Used external resources</SelectItem>
                  <SelectItem value="both" className="text-zinc-200">Both agents + external</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {submitMutation.isError && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
            {submitMutation.error.message}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button onClick={handleSubmit} disabled={!canSubmit || submitMutation.isPending} className="bg-blue-600 hover:bg-blue-700">
            {submitMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Submit Reflection
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ReflectionCard({ reflection }: { reflection: any }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Card className="bg-zinc-900 border-zinc-800">
      <CardContent className="pt-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-sm text-zinc-300 font-medium">
              {reflection.taskId ? `Task #${reflection.taskId}` : "General"} Reflection
            </div>
            <div className="text-xs text-zinc-500 mt-1">{new Date(reflection.createdAt).toLocaleDateString()}</div>
          </div>
          <div className="flex gap-2">
            <div className="text-center px-2">
              <div className="text-xs text-zinc-500">Effort</div>
              <div className="text-sm font-bold text-blue-400">{reflection.selfScoreEffort}/5</div>
            </div>
            <div className="text-center px-2">
              <div className="text-xs text-zinc-500">Quality</div>
              <div className="text-sm font-bold text-green-400">{reflection.selfScoreQuality}/5</div>
            </div>
            <div className="text-center px-2">
              <div className="text-xs text-zinc-500">Learning</div>
              <div className="text-sm font-bold text-purple-400">{reflection.selfScoreLearning}/5</div>
            </div>
          </div>
        </div>

        <button onClick={() => setExpanded(!expanded)} className="mt-3 text-xs text-blue-400 hover:text-blue-300">
          {expanded ? "Show less" : "Show full reflection"}
        </button>

        {expanded && (
          <div className="mt-4 space-y-3 text-sm">
            <div><span className="text-zinc-500 font-medium">What happened:</span> <span className="text-zinc-300">{reflection.whatHappened}</span></div>
            <div><span className="text-zinc-500 font-medium">What went well:</span> <span className="text-zinc-300">{reflection.whatWentWell}</span></div>
            <div><span className="text-zinc-500 font-medium">Challenges:</span> <span className="text-zinc-300">{reflection.whatWasChallenging}</span></div>
            <div><span className="text-zinc-500 font-medium">Would change:</span> <span className="text-zinc-300">{reflection.whatWouldChange}</span></div>
            <div><span className="text-zinc-500 font-medium">Action plan:</span> <span className="text-zinc-300">{reflection.actionPlan}</span></div>
            {reflection.timeSpentMinutes && (
              <div className="text-xs text-zinc-500">Time: {reflection.timeSpentMinutes} min | Difficulty: {reflection.difficultyRating}/5 | Help: {reflection.helpSeeking}</div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function Reflections() {
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const reflections = trpc.reflections.getAll.useQuery(undefined, { enabled: !!user });
  const tasks = trpc.tasks.list.useQuery(undefined, { enabled: !!user });
  const utils = trpc.useUtils();

  if (!user) return null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="container max-w-3xl py-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-zinc-100">Reflective Journal</h1>
            <p className="text-zinc-400 text-sm mt-1">Structured self-assessment using Gibbs' Reflective Cycle</p>
          </div>
          <Button onClick={() => setShowForm(!showForm)} className="bg-blue-600 hover:bg-blue-700">
            {showForm ? "Cancel" : "New Reflection"}
          </Button>
        </div>

        {showForm && (
          <div className="mb-8">
            <ReflectionForm
              tasks={tasks.data || []}
              onSuccess={() => {
                setShowForm(false);
                utils.reflections.getAll.invalidate();
              }}
            />
          </div>
        )}

        {/* Reflection History */}
        {reflections.isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-blue-500" /></div>
        ) : reflections.data && reflections.data.length > 0 ? (
          <div className="space-y-4">
            <div className="text-sm text-zinc-400 font-medium">{reflections.data.length} reflection{reflections.data.length !== 1 ? "s" : ""}</div>
            {reflections.data.map((r: any) => <ReflectionCard key={r.id} reflection={r} />)}
          </div>
        ) : (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="py-12 text-center">
              <HelpCircle className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
              <div className="text-zinc-400 text-sm">No reflections yet. Complete a task and write your first reflection.</div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
