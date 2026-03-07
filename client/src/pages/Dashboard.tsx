import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Briefcase,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  User,
  Building2,
  Target,
  TrendingUp,
  ListTodo,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { toast } from "sonner";

function formatDeadline(date: Date | string | null): string {
  if (!date) return "No deadline";
  const d = new Date(date);
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  if (days < 0) return "Overdue";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${days} days remaining`;
}

const readinessLabels: Record<string, { label: string; color: string; percent: number }> = {
  not_ready: { label: "Not Ready", color: "text-muted-foreground", percent: 10 },
  intern_ready: { label: "Intern Ready", color: "text-yellow-500", percent: 50 },
  coop_ready: { label: "COOP Ready", color: "text-green-500", percent: 100 },
};

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [isResetting, setIsResetting] = useState(false);
  const utils = trpc.useUtils();
  const profile = trpc.profile.get.useQuery();
  const stats = trpc.profile.stats.useQuery();
  const tasksList = trpc.tasks.list.useQuery();
  const resetMutation = trpc.profile.reset.useMutation({
    onSuccess: () => {
      utils.invalidate();
      toast.success("All progress has been reset. Redirecting to interview...");
      setTimeout(() => setLocation("/interview"), 1500);
    },
    onError: () => {
      toast.error("Failed to reset. Please try again.");
      setIsResetting(false);
    },
  });

  // Redirect to interview if not completed
  useEffect(() => {
    if (profile.data && !profile.data.interviewCompleted) {
      setLocation("/interview");
    }
  }, [profile.data, setLocation]);

  const readiness = readinessLabels[profile.data?.readinessLevel || "not_ready"];
  const nextTask = tasksList.data?.find(t => t.status === "pending" || t.status === "in_progress");
  const urgentDeadline = tasksList.data
    ?.filter(t => t.deadlineAt && t.status !== "completed")
    .sort((a, b) => new Date(a.deadlineAt!).getTime() - new Date(b.deadlineAt!).getTime())[0];

  return (
    <AppLayout>
      <div className="max-w-[1200px] mx-auto px-4 py-6 space-y-6">
        {/* Welcome Banner */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {profile.data?.companyName || "Apex Consulting Group"} — {profile.data?.track || "CS"} Track
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 text-muted-foreground hover:text-destructive hover:border-destructive">
                  <RotateCcw className="h-3.5 w-3.5" /> Restart as New Student
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start Over as a New Student?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete all your progress including interview results, tasks, workspace files, messages, and evaluation scores. You will be taken back to the interview screen to start fresh.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => { setIsResetting(true); resetMutation.mutate(); }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-2"
                    disabled={isResetting}
                  >
                    {isResetting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                    Reset Everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button onClick={() => setLocation("/orchestrator")} size="sm" variant="outline" className="gap-2 border-blue-500/30 text-blue-300 hover:bg-blue-500/10">
              Orchestrator <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button onClick={() => setLocation("/reflections")} size="sm" variant="outline" className="gap-2 border-purple-500/30 text-purple-300 hover:bg-purple-500/10">
              Reflections <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button onClick={() => setLocation("/analytics")} size="sm" variant="outline" className="gap-2 border-green-500/30 text-green-300 hover:bg-green-500/10">
              Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button onClick={() => setLocation("/workspace")} size="sm" className="gap-2">
              Open Workspace <ArrowRight className="h-3.5 w-3.5" />  
            </Button>
          </div>
        </div>

        {/* Profile Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <User className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Role</p>
                  <span className="text-sm font-medium text-foreground block">
                    {profile.isLoading ? <Skeleton className="h-4 w-24" /> : profile.data?.roleName || "Junior Consultant"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-chart-2/10 flex items-center justify-center">
                  <Building2 className="h-4 w-4 text-chart-2" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Manager</p>
                  <span className="text-sm font-medium text-foreground block">
                    {profile.isLoading ? <Skeleton className="h-4 w-24" /> : profile.data?.managerName || "David Park"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-chart-3/10 flex items-center justify-center">
                  <Target className="h-4 w-4 text-chart-3" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Project</p>
                  <span className="text-sm font-medium text-foreground truncate max-w-[140px] block">
                    {profile.isLoading ? <Skeleton className="h-4 w-24" /> : profile.data?.clientProject || "DataFlow Analytics"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-chart-4/10 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4 text-chart-4" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Readiness</p>
                  <span className={`text-sm font-medium block ${readiness?.color || "text-foreground"}`}>
                    {profile.isLoading ? <Skeleton className="h-4 w-24" /> : readiness?.label || "Not Ready"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Stats + Readiness */}
          <div className="space-y-4">
            {/* Task Stats */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <ListTodo className="h-4 w-4 text-muted-foreground" />
                  Task Overview
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {stats.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Total Tasks</span>
                      <span className="font-medium text-foreground">{stats.data?.totalTasks || 0}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Completed</span>
                      <span className="font-medium text-green-500">{stats.data?.completedTasks || 0}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">In Progress</span>
                      <span className="font-medium text-yellow-500">{stats.data?.pendingTasks || 0}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Under Review</span>
                      <span className="font-medium text-primary">{stats.data?.submittedTasks || 0}</span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Readiness Progress */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                  Readiness Progress
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <Progress value={readiness?.percent || 10} className="h-2" />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Not Ready</span>
                    <span>Intern Ready</span>
                    <span>COOP Ready</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Center Column - Next Task */}
          <div className="lg:col-span-2 space-y-4">
            {/* Deadline Alert */}
            {urgentDeadline && (
              <Card className="bg-card border-border border-l-2 border-l-yellow-500">
                <CardContent className="p-4 flex items-center gap-3">
                  <Clock className="h-5 w-5 text-yellow-500 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{urgentDeadline.title}</p>
                    <p className="text-xs text-muted-foreground">{formatDeadline(urgentDeadline.deadlineAt)}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setLocation("/workspace")}>
                    View
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Current Task */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Current Assignment</CardTitle>
              </CardHeader>
              <CardContent>
                {tasksList.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                ) : nextTask ? (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-foreground">{nextTask.title}</h3>
                      <Badge variant={nextTask.priority === "high" || nextTask.priority === "critical" ? "destructive" : "secondary"} className="text-xs shrink-0">
                        {nextTask.priority}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground line-clamp-3">{nextTask.description}</p>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Briefcase className="h-3 w-3" />
                        Assigned by {nextTask.assignedBy}
                      </span>
                      {nextTask.deadlineAt && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDeadline(nextTask.deadlineAt)}
                        </span>
                      )}
                    </div>
                    <Button size="sm" onClick={() => setLocation("/workspace")} className="gap-2">
                      Start Working <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">All tasks completed!</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Tasks List */}
            <Card className="bg-card border-border">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">All Tasks</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => setLocation("/workspace")} className="text-xs gap-1">
                    View All <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {tasksList.isLoading ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {tasksList.data?.map((task) => (
                      <div key={task.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-accent/50 transition-colors">
                        <div className={`h-2 w-2 rounded-full shrink-0 ${
                          task.status === "completed" ? "bg-green-500" :
                          task.status === "in_progress" ? "bg-yellow-500" :
                          task.status === "under_review" || task.status === "submitted" ? "bg-primary" :
                          task.status === "revision_needed" ? "bg-destructive" :
                          "bg-muted-foreground"
                        }`} />
                        <span className="text-sm text-foreground flex-1 truncate">{task.title}</span>
                        <Badge variant="outline" className="text-xs capitalize">
                          {task.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                    ))}
                    {(!tasksList.data || tasksList.data.length === 0) && (
                      <p className="text-sm text-muted-foreground text-center py-4">No tasks yet</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Performance Scores */}
            {stats.data?.averageScores && (
              <Card className="bg-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Performance Scores</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {Object.entries(stats.data.averageScores).map(([key, value]) => (
                      <div key={key} className="text-center p-3 rounded-lg bg-muted/50">
                        <div className="text-lg font-bold text-primary">{(value as number).toFixed(1)}</div>
                        <div className="text-xs text-muted-foreground capitalize">{key}</div>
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
