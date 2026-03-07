import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Interview from "./pages/Interview";
import Dashboard from "./pages/Dashboard";
import Workspace from "./pages/Workspace";
import Messages from "./pages/Messages";
import Profile from "./pages/Profile";
import AgentActivity from "./pages/AgentActivity";
import DecisionLog from "./pages/DecisionLog";
import OrchestratorDashboard from "./pages/OrchestratorDashboard";
import Assessment from "./pages/Assessment";
import Reflections from "./pages/Reflections";
import LearningAnalytics from "./pages/LearningAnalytics";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/interview" component={Interview} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/workspace" component={Workspace} />
      <Route path="/messages" component={Messages} />
      <Route path="/messages/:channel" component={Messages} />
      <Route path="/profile" component={Profile} />
      <Route path="/agent-activity" component={AgentActivity} />
      <Route path="/decision-log" component={DecisionLog} />
      <Route path="/orchestrator" component={OrchestratorDashboard} />
      <Route path="/assessment/pre">{() => <Assessment type="pre" />}</Route>
      <Route path="/assessment/post">{() => <Assessment type="post" />}</Route>
      <Route path="/reflections" component={Reflections} />
      <Route path="/analytics" component={LearningAnalytics} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
