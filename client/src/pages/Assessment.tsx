import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useLocation, Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ArrowLeft, ClipboardCheck, CheckCircle2, Loader2 } from "lucide-react";

const LIKERT_LABELS_7 = ["1 — Strongly Disagree", "2", "3", "4 — Neutral", "5", "6", "7 — Strongly Agree"];
const LIKERT_LABELS_10 = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];

const SELF_EFFICACY_QUESTIONS = [
  { key: "technicalConfidence", label: "I can write working code to solve a given problem." },
  { key: "debuggingConfidence", label: "I can identify and fix bugs in code." },
  { key: "architectureConfidence", label: "I can design a well-structured software solution." },
  { key: "communicationConfidence", label: "I can explain technical decisions to non-technical stakeholders." },
  { key: "deadlineConfidence", label: "I can manage my time and meet deadlines." },
  { key: "feedbackConfidence", label: "I can incorporate feedback to improve my work." },
  { key: "teamworkConfidence", label: "I can collaborate effectively in a professional team." },
] as const;

const READINESS_QUESTIONS = [
  { key: "workplaceReadiness", label: "I feel ready to work in a professional software team." },
  { key: "interviewReadiness", label: "I feel prepared for technical interviews." },
  { key: "coopReadiness", label: "I feel ready for a co-op/internship placement." },
] as const;

function LikertScale({ value, onChange, labels = LIKERT_LABELS_7 }: { value: number; onChange: (v: number) => void; labels?: string[] }) {
  return (
    <div className="flex gap-1 flex-wrap">
      {labels.map((lbl, i) => {
        const val = i + 1;
        return (
          <button
            key={val}
            type="button"
            onClick={() => onChange(val)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all border ${
              value === val
                ? "bg-blue-600 text-white border-blue-500"
                : "bg-zinc-800/50 text-zinc-400 border-zinc-700 hover:border-zinc-500 hover:text-zinc-200"
            }`}
          >
            {lbl}
          </button>
        );
      })}
    </div>
  );
}

function CompletedView({ type, data }: { type: "pre" | "post"; data: any }) {
  const allQuestions = [...SELF_EFFICACY_QUESTIONS, ...READINESS_QUESTIONS];
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="container max-w-3xl py-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <Card className="bg-zinc-900 border-zinc-800">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-500" />
            </div>
            <CardTitle className="text-2xl text-zinc-100">
              {type === "pre" ? "Pre" : "Post"}-Simulation Assessment Completed
            </CardTitle>
            <CardDescription className="text-zinc-400">
              Submitted on {new Date(data.createdAt).toLocaleDateString()}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allQuestions.map(q => (
                <div key={q.key} className="bg-zinc-800/50 rounded-lg p-3">
                  <div className="text-xs text-zinc-400 mb-1">{q.label}</div>
                  <div className="text-lg font-bold text-blue-400">{(data as any)[q.key]} / 7</div>
                </div>
              ))}
            </div>
            {data.biggestStrength && (
              <div className="bg-zinc-800/50 rounded-lg p-4">
                <div className="text-xs text-zinc-400 mb-1">Biggest Strength</div>
                <div className="text-zinc-200">{data.biggestStrength}</div>
              </div>
            )}
            {data.biggestWeakness && (
              <div className="bg-zinc-800/50 rounded-lg p-4">
                <div className="text-xs text-zinc-400 mb-1">Area to Improve</div>
                <div className="text-zinc-200">{data.biggestWeakness}</div>
              </div>
            )}
            {data.expectations && (
              <div className="bg-zinc-800/50 rounded-lg p-4">
                <div className="text-xs text-zinc-400 mb-1">{type === "pre" ? "Expectations" : "What You Learned"}</div>
                <div className="text-zinc-200">{data.expectations}</div>
              </div>
            )}
            {type === "post" && data.simulationRealism && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-zinc-800/50 rounded-lg p-3 text-center">
                  <div className="text-xs text-zinc-400 mb-1">Simulation Realism</div>
                  <div className="text-lg font-bold text-blue-400">{data.simulationRealism}/7</div>
                </div>
                <div className="bg-zinc-800/50 rounded-lg p-3 text-center">
                  <div className="text-xs text-zinc-400 mb-1">Agent Helpfulness</div>
                  <div className="text-lg font-bold text-blue-400">{data.agentHelpfulness}/7</div>
                </div>
                <div className="bg-zinc-800/50 rounded-lg p-3 text-center">
                  <div className="text-xs text-zinc-400 mb-1">Would Recommend</div>
                  <div className="text-lg font-bold text-blue-400">{data.wouldRecommend}/10</div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function Assessment({ type }: { type: "pre" | "post" }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [step, setStep] = useState(0); // 0=intro, 1=self-efficacy, 2=readiness, 3=open-ended, 4=post-only
  const [values, setValues] = useState<Record<string, any>>({
    technicalConfidence: 0, debuggingConfidence: 0, architectureConfidence: 0,
    communicationConfidence: 0, deadlineConfidence: 0, feedbackConfidence: 0,
    teamworkConfidence: 0, workplaceReadiness: 0, interviewReadiness: 0, coopReadiness: 0,
    biggestStrength: "", biggestWeakness: "", expectations: "",
    simulationRealism: 0, agentHelpfulness: 0, wouldRecommend: 0,
    mostValuableAspect: "", suggestedImprovement: "",
  });

  const existingAssessment = trpc.assessments.get.useQuery({ type });
  const submitMutation = trpc.assessments.submit.useMutation({
    onSuccess: () => navigate("/dashboard"),
  });

  if (!user) return null;
  if (existingAssessment.isLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }
  if (existingAssessment.data) {
    return <CompletedView type={type} data={existingAssessment.data} />;
  }

  const set = (key: string, val: any) => setValues(prev => ({ ...prev, [key]: val }));

  const totalSteps = type === "post" ? 4 : 3;

  const canAdvance = () => {
    if (step === 1) return SELF_EFFICACY_QUESTIONS.every(q => values[q.key] > 0);
    if (step === 2) return READINESS_QUESTIONS.every(q => values[q.key] > 0);
    if (step === 3 && type === "post") return values.simulationRealism > 0 && values.agentHelpfulness > 0 && values.wouldRecommend > 0;
    return true;
  };

  const handleSubmit = () => {
    const payload: any = {
      type,
      technicalConfidence: values.technicalConfidence,
      debuggingConfidence: values.debuggingConfidence,
      architectureConfidence: values.architectureConfidence,
      communicationConfidence: values.communicationConfidence,
      deadlineConfidence: values.deadlineConfidence,
      feedbackConfidence: values.feedbackConfidence,
      teamworkConfidence: values.teamworkConfidence,
      workplaceReadiness: values.workplaceReadiness,
      interviewReadiness: values.interviewReadiness,
      coopReadiness: values.coopReadiness,
      biggestStrength: values.biggestStrength || undefined,
      biggestWeakness: values.biggestWeakness || undefined,
      expectations: values.expectations || undefined,
    };
    if (type === "post") {
      payload.simulationRealism = values.simulationRealism;
      payload.agentHelpfulness = values.agentHelpfulness;
      payload.wouldRecommend = values.wouldRecommend;
      payload.mostValuableAspect = values.mostValuableAspect || undefined;
      payload.suggestedImprovement = values.suggestedImprovement || undefined;
    }
    submitMutation.mutate(payload);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="container max-w-3xl py-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        {/* Progress */}
        <div className="flex items-center gap-2 mb-8">
          {Array.from({ length: totalSteps + 1 }, (_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full transition-all ${i <= step ? "bg-blue-500" : "bg-zinc-800"}`} />
          ))}
        </div>

        {/* Step 0: Introduction */}
        {step === 0 && (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-4">
                <ClipboardCheck className="w-8 h-8 text-blue-500" />
              </div>
              <CardTitle className="text-2xl text-zinc-100">
                {type === "pre" ? "Pre" : "Post"}-Simulation Self-Assessment
              </CardTitle>
              <CardDescription className="text-zinc-400 max-w-lg mx-auto">
                {type === "pre"
                  ? "Before you begin the simulation, please rate your current confidence levels. This helps us measure your growth throughout the experience. There are no right or wrong answers — be honest about where you are right now."
                  : "Now that you've completed the simulation, please rate your confidence levels again. This helps us measure what you've gained. Additionally, we'd like your feedback on the simulation experience itself."}
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center">
              <div className="bg-zinc-800/50 rounded-lg p-4 mb-6 text-sm text-zinc-400">
                <div className="font-medium text-zinc-300 mb-2">What this assessment covers:</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-left">
                  <div>• Technical self-efficacy (7 items)</div>
                  <div>• Professional readiness (3 items)</div>
                  <div>• Open-ended self-reflection</div>
                  {type === "post" && <div>• Simulation feedback (3 items)</div>}
                </div>
                <div className="mt-3 text-xs text-zinc-500">Estimated time: {type === "pre" ? "3-5" : "5-7"} minutes</div>
              </div>
              <Button onClick={() => setStep(1)} className="bg-blue-600 hover:bg-blue-700">
                Begin Assessment
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Step 1: Self-Efficacy */}
        {step === 1 && (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-xl text-zinc-100">Technical Self-Efficacy</CardTitle>
              <CardDescription className="text-zinc-400">
                Rate how confident you are in each of the following areas. (1 = Strongly Disagree, 7 = Strongly Agree)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {SELF_EFFICACY_QUESTIONS.map(q => (
                <div key={q.key} className="space-y-2">
                  <Label className="text-zinc-200 text-sm font-medium">{q.label}</Label>
                  <LikertScale value={values[q.key]} onChange={(v) => set(q.key, v)} />
                </div>
              ))}
              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={() => setStep(0)} className="border-zinc-700 text-zinc-300">Back</Button>
                <Button onClick={() => setStep(2)} disabled={!canAdvance()} className="bg-blue-600 hover:bg-blue-700">
                  Continue
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Professional Readiness */}
        {step === 2 && (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-xl text-zinc-100">Professional Readiness</CardTitle>
              <CardDescription className="text-zinc-400">
                Rate how ready you feel for professional work. (1 = Strongly Disagree, 7 = Strongly Agree)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {READINESS_QUESTIONS.map(q => (
                <div key={q.key} className="space-y-2">
                  <Label className="text-zinc-200 text-sm font-medium">{q.label}</Label>
                  <LikertScale value={values[q.key]} onChange={(v) => set(q.key, v)} />
                </div>
              ))}

              <div className="border-t border-zinc-800 pt-6 space-y-4">
                <div className="text-sm font-medium text-zinc-300 mb-2">Open-Ended Reflection</div>
                <div className="space-y-2">
                  <Label className="text-zinc-400 text-sm">What do you consider your biggest technical strength?</Label>
                  <Textarea
                    value={values.biggestStrength}
                    onChange={(e) => set("biggestStrength", e.target.value)}
                    placeholder="e.g., Problem-solving, Python programming, data analysis..."
                    className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-400 text-sm">What area do you most want to improve?</Label>
                  <Textarea
                    value={values.biggestWeakness}
                    onChange={(e) => set("biggestWeakness", e.target.value)}
                    placeholder="e.g., Code architecture, time management, communication..."
                    className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-400 text-sm">
                    {type === "pre" ? "What do you hope to learn from this simulation?" : "What did you learn from this simulation?"}
                  </Label>
                  <Textarea
                    value={values.expectations}
                    onChange={(e) => set("expectations", e.target.value)}
                    placeholder={type === "pre" ? "e.g., How to work in a professional team, handle deadlines..." : "e.g., I learned how to handle code reviews, manage revisions..."}
                    className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={() => setStep(1)} className="border-zinc-700 text-zinc-300">Back</Button>
                {type === "post" ? (
                  <Button onClick={() => setStep(3)} disabled={!canAdvance()} className="bg-blue-600 hover:bg-blue-700">
                    Continue
                  </Button>
                ) : (
                  <Button onClick={handleSubmit} disabled={!canAdvance() || submitMutation.isPending} className="bg-blue-600 hover:bg-blue-700">
                    {submitMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Submit Assessment
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 3: Post-only — Simulation Feedback */}
        {step === 3 && type === "post" && (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardHeader>
              <CardTitle className="text-xl text-zinc-100">Simulation Feedback</CardTitle>
              <CardDescription className="text-zinc-400">
                Help us improve by sharing your experience with the simulation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label className="text-zinc-200 text-sm font-medium">How realistic was the simulation? (1-7)</Label>
                <LikertScale value={values.simulationRealism} onChange={(v) => set("simulationRealism", v)} />
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-200 text-sm font-medium">How helpful was the AI feedback? (1-7)</Label>
                <LikertScale value={values.agentHelpfulness} onChange={(v) => set("agentHelpfulness", v)} />
              </div>
              <div className="space-y-2">
                <Label className="text-zinc-200 text-sm font-medium">How likely are you to recommend this to a peer? (1-10)</Label>
                <LikertScale value={values.wouldRecommend} onChange={(v) => set("wouldRecommend", v)} labels={LIKERT_LABELS_10} />
              </div>

              <div className="border-t border-zinc-800 pt-6 space-y-4">
                <div className="space-y-2">
                  <Label className="text-zinc-400 text-sm">What was the most valuable part of the simulation?</Label>
                  <Textarea
                    value={values.mostValuableAspect}
                    onChange={(e) => set("mostValuableAspect", e.target.value)}
                    className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-zinc-400 text-sm">What would you improve about the simulation?</Label>
                  <Textarea
                    value={values.suggestedImprovement}
                    onChange={(e) => set("suggestedImprovement", e.target.value)}
                    className="bg-zinc-800 border-zinc-700 text-zinc-200 min-h-[80px]"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-4">
                <Button variant="outline" onClick={() => setStep(2)} className="border-zinc-700 text-zinc-300">Back</Button>
                <Button onClick={handleSubmit} disabled={!canAdvance() || submitMutation.isPending} className="bg-blue-600 hover:bg-blue-700">
                  {submitMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Submit Assessment
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {submitMutation.isError && (
          <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
            {submitMutation.error.message}
          </div>
        )}
      </div>
    </div>
  );
}
