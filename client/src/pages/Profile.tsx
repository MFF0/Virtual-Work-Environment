import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  User,
  Briefcase,
  Building2,
  Target,
  TrendingUp,
  Award,
  BarChart3,
  Clock,
  CheckCircle,
  Star,
} from "lucide-react";

const readinessLabels: Record<string, { label: string; color: string; percent: number; badge: string }> = {
  not_ready: { label: "Not Ready", color: "text-muted-foreground", percent: 10, badge: "secondary" },
  intern_ready: { label: "Intern Ready", color: "text-yellow-500", percent: 50, badge: "default" },
  coop_ready: { label: "COOP Ready", color: "text-green-500", percent: 100, badge: "default" },
};

const dimensionLabels: Record<string, { label: string; icon: typeof Star }> = {
  correctness: { label: "Correctness", icon: CheckCircle },
  structure: { label: "Structure", icon: BarChart3 },
  reasoning: { label: "Reasoning", icon: Target },
  completeness: { label: "Completeness", icon: Award },
  professionalism: { label: "Professionalism", icon: Briefcase },
  overall: { label: "Overall", icon: Star },
};

export default function Profile() {
  const { user } = useAuth();
  const profile = trpc.profile.get.useQuery();
  const stats = trpc.profile.stats.useQuery();
  const interview = trpc.interview.getLatest.useQuery();

  const readiness = readinessLabels[profile.data?.readinessLevel || "not_ready"];

  return (
    <AppLayout>
      <div className="max-w-[1000px] mx-auto px-4 py-6 space-y-6">
        <h1 className="text-xl font-bold text-foreground">Student Profile</h1>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Profile Info */}
          <div className="space-y-4">
            {/* Identity Card */}
            <Card className="bg-card border-border">
              <CardContent className="p-5">
                <div className="flex flex-col items-center text-center">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-3">
                    <User className="h-8 w-8 text-primary" />
                  </div>
                  <h2 className="text-base font-semibold text-foreground">{user?.name || "Student"}</h2>
                  <p className="text-xs text-muted-foreground">{user?.email}</p>
                  <Badge variant="secondary" className="mt-2 text-xs">
                    {profile.data?.roleName || "Junior Consultant"}
                  </Badge>
                </div>
                <Separator className="my-4" />
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Company:</span>
                    <span className="text-foreground font-medium ml-auto">
                      {profile.isLoading ? <Skeleton className="h-4 w-20" /> : profile.data?.companyName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Briefcase className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Manager:</span>
                    <span className="text-foreground font-medium ml-auto">
                      {profile.isLoading ? <Skeleton className="h-4 w-20" /> : profile.data?.managerName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Target className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Project:</span>
                    <span className="text-foreground font-medium ml-auto text-right max-w-[140px] truncate">
                      {profile.isLoading ? <Skeleton className="h-4 w-20" /> : profile.data?.clientProject}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Track:</span>
                    <span className="text-foreground font-medium ml-auto">
                      {profile.isLoading ? <Skeleton className="h-4 w-20" /> : profile.data?.track}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Readiness */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Award className="h-4 w-4 text-muted-foreground" />
                  Readiness Level
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center mb-3">
                  <span className={`text-lg font-bold ${readiness?.color}`}>{readiness?.label}</span>
                </div>
                <Progress value={readiness?.percent || 10} className="h-2 mb-2" />
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>Not Ready</span>
                  <span>Intern</span>
                  <span>COOP</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Stats & Evaluations */}
          <div className="lg:col-span-2 space-y-4">
            {/* Task Stats */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Task Completion</CardTitle>
              </CardHeader>
              <CardContent>
                {stats.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="text-center p-3 rounded-lg bg-muted/50">
                      <div className="text-2xl font-bold text-foreground">{stats.data?.totalTasks || 0}</div>
                      <div className="text-xs text-muted-foreground">Total</div>
                    </div>
                    <div className="text-center p-3 rounded-lg bg-green-500/5">
                      <div className="text-2xl font-bold text-green-500">{stats.data?.completedTasks || 0}</div>
                      <div className="text-xs text-muted-foreground">Completed</div>
                    </div>
                    <div className="text-center p-3 rounded-lg bg-yellow-500/5">
                      <div className="text-2xl font-bold text-yellow-500">{stats.data?.pendingTasks || 0}</div>
                      <div className="text-xs text-muted-foreground">In Progress</div>
                    </div>
                    <div className="text-center p-3 rounded-lg bg-primary/5">
                      <div className="text-2xl font-bold text-primary">{stats.data?.submittedTasks || 0}</div>
                      <div className="text-xs text-muted-foreground">Under Review</div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Performance Scores */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                  Performance Scores
                </CardTitle>
              </CardHeader>
              <CardContent>
                {stats.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-6 w-full" />
                    <Skeleton className="h-6 w-full" />
                    <Skeleton className="h-6 w-full" />
                  </div>
                ) : stats.data?.averageScores ? (
                  <div className="space-y-3">
                    {Object.entries(stats.data.averageScores).map(([key, value]) => {
                      const dim = dimensionLabels[key];
                      if (!dim) return null;
                      const Icon = dim.icon;
                      const score = value as number;
                      return (
                        <div key={key}>
                          <div className="flex items-center justify-between text-sm mb-1">
                            <span className="flex items-center gap-2 text-muted-foreground">
                              <Icon className="h-3.5 w-3.5" />
                              {dim.label}
                            </span>
                            <span className="font-medium text-foreground">{score.toFixed(1)} / 4</span>
                          </div>
                          <div className="h-2 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${(score / 4) * 100}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <BarChart3 className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">No evaluations yet. Submit tasks to receive scores.</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Interview Results */}
            {interview.data?.status === "completed" && interview.data.scores && (
              <Card className="bg-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Award className="h-4 w-4 text-muted-foreground" />
                    Interview Results
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-4 mb-4">
                    {Object.entries(interview.data.scores as Record<string, number>)
                      .filter(([k]) => k !== "overall")
                      .map(([key, value]) => (
                        <div key={key} className="text-center p-3 rounded-lg bg-muted/50">
                          <div className="text-lg font-bold text-primary">{value}/4</div>
                          <div className="text-xs text-muted-foreground capitalize">{key}</div>
                        </div>
                      ))}
                  </div>
                  {interview.data.feedback && (
                    <p className="text-sm text-muted-foreground leading-relaxed">{interview.data.feedback}</p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Recent Evaluations */}
            {stats.data?.recentEvaluations && stats.data.recentEvaluations.length > 0 && (
              <Card className="bg-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Recent Evaluations</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {stats.data.recentEvaluations.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-lg bg-muted/30 border border-border">
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant="secondary" className="text-xs">
                            Task #{ev.taskId}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {new Date(ev.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <Star className="h-4 w-4 text-primary" />
                          <span className="text-sm font-medium text-foreground">
                            Overall: {ev.overallScore}/4
                          </span>
                        </div>
                        {ev.feedback && (
                          <p className="text-xs text-muted-foreground line-clamp-2">{ev.feedback}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
