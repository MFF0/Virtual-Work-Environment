import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2, TrendingUp, TrendingDown, Minus, BarChart3, Target, Clock, Brain, Shield, Award, ArrowUpRight, ArrowDownRight } from "lucide-react";

function KPICard({ label, value, unit, icon: Icon, color, description }: {
  label: string; value: string | number; unit?: string; icon: any; color: string; description: string;
}) {
  return (
    <Card className="bg-zinc-900 border-zinc-800">
      <CardContent className="pt-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs text-zinc-500 uppercase tracking-wide">{label}</div>
            <div className={`text-2xl font-bold mt-1 ${color}`}>
              {value}{unit && <span className="text-sm font-normal text-zinc-500 ml-1">{unit}</span>}
            </div>
            <div className="text-xs text-zinc-500 mt-1">{description}</div>
          </div>
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color.replace("text-", "bg-").replace("400", "500/10")}`}>
            <Icon className={`w-5 h-5 ${color}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TrendChart({ data, label, color = "blue" }: { data: { task: number; score: number }[]; label: string; color?: string }) {
  if (data.length === 0) return null;
  const max = Math.max(...data.map(d => d.score), 4);
  const min = 0;
  const range = max - min || 1;

  return (
    <div className="space-y-2">
      <div className="text-xs text-zinc-400 font-medium">{label}</div>
      <div className="flex items-end gap-1 h-20">
        {data.map((d, i) => {
          const height = ((d.score - min) / range) * 100;
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <div className="text-[10px] text-zinc-500">{d.score}</div>
              <div
                className={`w-full rounded-t-sm bg-${color}-500/60`}
                style={{ height: `${Math.max(height, 5)}%`, backgroundColor: `oklch(0.7 0.15 ${color === "blue" ? 250 : color === "green" ? 150 : color === "purple" ? 300 : color === "amber" ? 80 : 250} / 0.6)` }}
              />
              <div className="text-[10px] text-zinc-600">T{d.task}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PrePostComparison({ data }: { data: any }) {
  if (!data) return null;

  const dimensionLabels: Record<string, string> = {
    technicalConfidence: "Technical",
    debuggingConfidence: "Debugging",
    architectureConfidence: "Architecture",
    communicationConfidence: "Communication",
    deadlineConfidence: "Deadlines",
    feedbackConfidence: "Feedback",
    teamworkConfidence: "Teamwork",
    workplaceReadiness: "Workplace",
    interviewReadiness: "Interview",
    coopReadiness: "Co-op",
  };

  return (
    <Card className="bg-zinc-900 border-zinc-800">
      <CardHeader>
        <CardTitle className="text-lg text-zinc-100">Pre/Post Self-Efficacy Comparison</CardTitle>
        <CardDescription className="text-zinc-400">
          Change in self-reported confidence levels (1-7 Likert scale)
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3">
          {data.deltas.map((d: any) => {
            const pct = d.pre > 0 ? ((d.delta / d.pre) * 100).toFixed(0) : "N/A";
            return (
              <div key={d.dimension} className="flex items-center gap-3">
                <div className="w-28 text-xs text-zinc-400 truncate">{dimensionLabels[d.dimension] || d.dimension}</div>
                <div className="flex-1 flex items-center gap-2">
                  {/* Pre bar */}
                  <div className="flex-1 h-4 bg-zinc-800 rounded-full overflow-hidden relative">
                    <div className="absolute inset-0 flex">
                      <div className="h-full bg-zinc-600 rounded-full" style={{ width: `${(d.pre / 7) * 100}%` }} />
                    </div>
                    <div className="absolute inset-0 flex">
                      <div className="h-full bg-blue-500/70 rounded-full" style={{ width: `${(d.post / 7) * 100}%` }} />
                    </div>
                  </div>
                </div>
                <div className="w-16 text-right">
                  <span className="text-xs text-zinc-500">{d.pre}→{d.post}</span>
                </div>
                <div className={`w-12 text-right text-xs font-medium ${d.delta > 0 ? "text-green-400" : d.delta < 0 ? "text-red-400" : "text-zinc-500"}`}>
                  {d.delta > 0 ? "+" : ""}{d.delta}
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div className="mt-6 grid grid-cols-3 gap-4 pt-4 border-t border-zinc-800">
          <div className="text-center">
            <div className="text-xs text-zinc-500">Pre Average</div>
            <div className="text-lg font-bold text-zinc-400">{data.avgPreScore}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-zinc-500">Post Average</div>
            <div className="text-lg font-bold text-blue-400">{data.avgPostScore}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-zinc-500">Improvement</div>
            <div className={`text-lg font-bold ${data.overallDelta > 0 ? "text-green-400" : "text-red-400"}`}>
              {data.overallDelta > 0 ? "+" : ""}{data.percentImprovement}%
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LearningAnalytics() {
  const { user } = useAuth();
  const analytics = trpc.analytics.getDashboard.useQuery(undefined, { enabled: !!user });

  if (!user) return null;

  if (analytics.isLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const data = analytics.data;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="container max-w-5xl py-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        <div className="mb-8">
          <h1 className="text-2xl font-bold text-zinc-100">Learning Analytics</h1>
          <p className="text-zinc-400 text-sm mt-1">
            Measurable performance trends, KPIs, and pre/post comparison data
          </p>
        </div>

        {!data?.hasData ? (
          <Card className="bg-zinc-900 border-zinc-800">
            <CardContent className="py-16 text-center">
              <BarChart3 className="w-16 h-16 text-zinc-700 mx-auto mb-4" />
              <div className="text-zinc-400 text-lg font-medium mb-2">No Analytics Data Yet</div>
              <div className="text-zinc-500 text-sm max-w-md mx-auto">
                Complete tasks and submit your work to generate performance data. Analytics will appear here once you have evaluation results.
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-8">
            {/* KPI Grid */}
            <div>
              <h2 className="text-lg font-semibold text-zinc-200 mb-4">Key Performance Indicators</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <KPICard
                  label="Skill Growth"
                  value={data.kpis!.skillGrowthDelta > 0 ? `+${data.kpis!.skillGrowthDelta}` : String(data.kpis!.skillGrowthDelta)}
                  unit="pts"
                  icon={data.kpis!.skillGrowthDelta >= 0 ? TrendingUp : TrendingDown}
                  color={data.kpis!.skillGrowthDelta >= 0 ? "text-green-400" : "text-red-400"}
                  description="Score change from first to latest task"
                />
                <KPICard
                  label="Revision Reduction"
                  value={data.kpis!.revisionReductionRate}
                  unit="%"
                  icon={data.kpis!.revisionReductionRate >= 0 ? ArrowDownRight : ArrowUpRight}
                  color={data.kpis!.revisionReductionRate >= 0 ? "text-green-400" : "text-amber-400"}
                  description="Fewer revisions in recent tasks vs early tasks"
                />
                <KPICard
                  label="Autonomy Index"
                  value={data.kpis!.autonomyIndex}
                  unit="%"
                  icon={Shield}
                  color={data.kpis!.autonomyIndex >= 0 ? "text-blue-400" : "text-amber-400"}
                  description="Decreasing reliance on agent help over time"
                />
                <KPICard
                  label="Time Efficiency"
                  value={data.kpis!.timeEfficiencyDelta}
                  unit="%"
                  icon={Clock}
                  color={data.kpis!.timeEfficiencyDelta >= 0 ? "text-green-400" : "text-amber-400"}
                  description="Improvement in time-to-completion"
                />
                <KPICard
                  label="Self-Assessment Calibration"
                  value={data.kpis!.calibrationAccuracy}
                  unit="%"
                  icon={Brain}
                  color="text-purple-400"
                  description="How closely self-scores match actual scores"
                />
                <KPICard
                  label="Deadline Compliance"
                  value={data.kpis!.deadlineComplianceRate}
                  unit="%"
                  icon={Target}
                  color={data.kpis!.deadlineComplianceRate >= 80 ? "text-green-400" : "text-amber-400"}
                  description="Percentage of tasks completed on time"
                />
                <KPICard
                  label="Average Score"
                  value={data.kpis!.avgScore}
                  unit="/4"
                  icon={Award}
                  color="text-blue-400"
                  description="Mean evaluation score across all tasks"
                />
                <KPICard
                  label="Total Revisions"
                  value={data.kpis!.totalRevisions}
                  icon={Minus}
                  color="text-zinc-400"
                  description="Total revision cycles across all tasks"
                />
                <KPICard
                  label="Tasks Completed"
                  value={data.taskCount}
                  icon={BarChart3}
                  color="text-blue-400"
                  description="Number of tasks completed in the simulation"
                />
              </div>
            </div>

            {/* Score Trends */}
            {data.trends && data.trends.overall.length > 0 && (
              <Card className="bg-zinc-900 border-zinc-800">
                <CardHeader>
                  <CardTitle className="text-lg text-zinc-100">Performance Trends</CardTitle>
                  <CardDescription className="text-zinc-400">Score trajectories across task cycles</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    <TrendChart data={data.trends.overall} label="Overall Score" color="blue" />
                    <TrendChart data={data.trends.correctness} label="Correctness" color="green" />
                    <TrendChart data={data.trends.structure} label="Structure" color="purple" />
                    <TrendChart data={data.trends.reasoning} label="Reasoning" color="amber" />
                    <TrendChart data={data.trends.completeness} label="Completeness" color="blue" />
                    <TrendChart data={data.trends.professionalism} label="Professionalism" color="green" />
                  </div>

                  {data.trends.revisions.length > 0 && (
                    <div className="mt-6 pt-6 border-t border-zinc-800">
                      <TrendChart
                        data={data.trends.revisions.map((r: any) => ({ task: r.task, score: r.count }))}
                        label="Revisions Per Task (lower is better)"
                        color="amber"
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Pre/Post Comparison */}
            {data.prePost && <PrePostComparison data={data.prePost} />}

            {/* Raw Snapshots Table */}
            {data.snapshots.length > 0 && (
              <Card className="bg-zinc-900 border-zinc-800">
                <CardHeader>
                  <CardTitle className="text-lg text-zinc-100">Task-by-Task Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-zinc-800">
                          <th className="text-left py-2 px-2 text-zinc-500 font-medium">Task</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Score</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Corr</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Struct</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Reason</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Comp</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Prof</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Revisions</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Deadline</th>
                          <th className="text-center py-2 px-2 text-zinc-500 font-medium">Level</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.snapshots.map((sn: any) => (
                          <tr key={sn.id} className="border-b border-zinc-800/50">
                            <td className="py-2 px-2 text-zinc-300">#{sn.taskNumber}</td>
                            <td className="py-2 px-2 text-center font-bold text-blue-400">{sn.overallScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.correctnessScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.structureScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.reasoningScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.completenessScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.professionalismScore}</td>
                            <td className="py-2 px-2 text-center text-zinc-400">{sn.revisionCount}</td>
                            <td className="py-2 px-2 text-center">
                              {sn.deadlineMet ? <span className="text-green-400">Met</span> : <span className="text-red-400">Missed</span>}
                            </td>
                            <td className="py-2 px-2 text-center text-xs text-zinc-500">{sn.readinessLevel.replace("_", " ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Methodology Note */}
            <Card className="bg-zinc-900/50 border-zinc-800/50">
              <CardContent className="pt-4">
                <div className="text-xs text-zinc-500 space-y-2">
                  <div className="font-medium text-zinc-400">Methodology Notes</div>
                  <div><strong>Skill Growth Delta:</strong> Difference between first and latest task overall score (0-4 scale).</div>
                  <div><strong>Revision Reduction Rate:</strong> Percentage decrease in average revisions per task, comparing first half vs second half of completed tasks.</div>
                  <div><strong>Autonomy Index:</strong> Percentage decrease in agent interaction frequency, comparing first half vs second half of task cycles.</div>
                  <div><strong>Self-Assessment Calibration:</strong> Accuracy of self-reported quality scores vs actual evaluation scores (100% = perfect match).</div>
                  <div><strong>Pre/Post Comparison:</strong> Paired self-efficacy scores on 7-point Likert scales, suitable for paired t-test analysis (n ≥ 30 recommended for statistical significance).</div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
