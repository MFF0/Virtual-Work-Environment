import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Mic,
  MicOff,
  Send,
  Briefcase,
  Loader2,
  CheckCircle,
  ArrowRight,
  User,
  Bot,
  Volume2,
  VolumeX,
  RotateCcw,
} from "lucide-react";
import { useState, useRef, useCallback, useEffect } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

// ─── Voice TTS Hook ───
function useVoiceTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const speak = useCallback((text: string) => {
    if (!voiceEnabled || !window.speechSynthesis) return;

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Try to pick a professional-sounding English voice
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      v.lang.startsWith("en") && (v.name.includes("Google") || v.name.includes("Samantha") || v.name.includes("Karen") || v.name.includes("Daniel") || v.name.includes("Microsoft"))
    ) || voices.find(v => v.lang.startsWith("en"));
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [voiceEnabled]);

  const stop = useCallback(() => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const toggleVoice = useCallback(() => {
    if (voiceEnabled) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    setVoiceEnabled(prev => !prev);
  }, [voiceEnabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => { window.speechSynthesis.cancel(); };
  }, []);

  // Load voices (some browsers load them async)
  useEffect(() => {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
  }, []);

  return { speak, stop, isSpeaking, voiceEnabled, toggleVoice };
}

// ─── Speaking Indicator ───
function SpeakingIndicator() {
  return (
    <div className="flex items-center gap-1 ml-1">
      {[0, 1, 2, 3].map(i => (
        <motion.div
          key={i}
          className="w-[3px] bg-primary rounded-full"
          animate={{ height: [4, 14, 4] }}
          transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

// ─── Typing Indicator ───
function TypingIndicator() {
  return (
    <div className="flex gap-1 items-center px-1">
      {[0, 1, 2].map(i => (
        <motion.div
          key={i}
          className="h-2 w-2 rounded-full bg-muted-foreground/50"
          animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1, 0.8] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }}
        />
      ))}
    </div>
  );
}

export default function Interview() {
  const { user, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const latestInterview = trpc.interview.getLatest.useQuery(undefined, { enabled: !!user });

  const startMutation = trpc.interview.start.useMutation();
  const submitMutation = trpc.interview.submitAnswer.useMutation();
  const uploadMutation = trpc.interview.uploadAudio.useMutation();
  const transcribeMutation = trpc.interview.transcribe.useMutation();

  const [interviewId, setInterviewId] = useState<number | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<string>("");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(5);
  const [answer, setAnswer] = useState("");
  const [transcript, setTranscript] = useState<Array<{ role: string; content: string }>>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [scores, setScores] = useState<any>(null);
  const [feedback, setFeedback] = useState("");
  const [started, setStarted] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { speak, stop, isSpeaking, voiceEnabled, toggleVoice } = useVoiceTTS();

  // Redirect if not logged in
  useEffect(() => {
    if (!authLoading && !user) {
      window.location.href = getLoginUrl();
    }
  }, [authLoading, user]);

  // Check if interview already completed
  useEffect(() => {
    if (latestInterview.data?.status === "completed") {
      setCompleted(true);
      setScores(latestInterview.data.scores);
      setFeedback(latestInterview.data.feedback || "");
      const t = latestInterview.data.transcript;
      if (Array.isArray(t)) {
        setTranscript(t.map((item: any) => ({ role: item.role, content: item.content })));
      }
    }
  }, [latestInterview.data]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, 100);
  }, []);

  const handleStart = async () => {
    setShowWelcome(false);
    const result = await startMutation.mutateAsync();
    setInterviewId(result.interviewId);
    setCurrentQuestion(result.question);
    setQuestionIndex(result.questionIndex);
    setTotalQuestions(result.totalQuestions);
    setStarted(true);
    setTranscript([{ role: "interviewer", content: result.question }]);
    scrollToBottom();

    // Speak the first question
    speak(result.question);
  };

  const startRecording = async () => {
    // Stop TTS if speaking
    if (isSpeaking) stop();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stream.getTracks().forEach(t => t.stop());

        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(",")[1];
          try {
            const { url } = await uploadMutation.mutateAsync({ audioBase64: base64, mimeType: "audio/webm" });
            const { text } = await transcribeMutation.mutateAsync({ audioUrl: url });
            setAnswer(text);
          } catch (err) {
            console.error("Transcription failed:", err);
            toast.error("Voice transcription failed. Please type your answer instead.");
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone access denied:", err);
      toast.error("Microphone access denied. Please allow microphone access or type your answer.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!answer.trim() || !interviewId) return;

    const userAnswer = answer.trim();
    setAnswer("");
    setTranscript(prev => [...prev, { role: "user", content: userAnswer }]);
    scrollToBottom();

    const result = await submitMutation.mutateAsync({
      interviewId,
      answer: userAnswer,
    });

    if (result.acknowledgment) {
      setTranscript(prev => [...prev, { role: "interviewer", content: result.acknowledgment! }]);
      speak(result.acknowledgment!);
    }

    if (result.completed) {
      setCompleted(true);
      setScores(result.scores);
      setFeedback(result.feedback || "");
      // Speak the completion message
      setTimeout(() => speak("Thank you for completing the interview. Welcome to Apex Consulting Group."), 2000);
    } else if (result.nextQuestion) {
      setCurrentQuestion(result.nextQuestion);
      setQuestionIndex(result.questionIndex);
      setTranscript(prev => [...prev, { role: "interviewer", content: result.nextQuestion! }]);
      // Speak the next question after a brief pause
      setTimeout(() => speak(result.nextQuestion!), 1500);
    }
    scrollToBottom();
  };

  if (authLoading || latestInterview.isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // ─── Completed State ───
  if (completed && scores) {
    const dims = [
      { label: "Communication", score: scores.communication, color: "bg-chart-1" },
      { label: "Reasoning", score: scores.reasoning, color: "bg-chart-2" },
      { label: "Professionalism", score: scores.professionalism, color: "bg-chart-3" },
    ];

    return (
      <div className="min-h-screen bg-background">
        <header className="h-14 border-b border-border bg-card/80 backdrop-blur-sm">
          <div className="h-full max-w-[1000px] mx-auto px-4 flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center">
              <Briefcase className="h-4 w-4 text-primary" />
            </div>
            <span className="font-semibold text-sm text-foreground">Interview Complete</span>
          </div>
        </header>

        <div className="max-w-[900px] mx-auto px-4 py-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-8"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
              className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-green-500/10 mb-4"
            >
              <CheckCircle className="h-8 w-8 text-green-500" />
            </motion.div>
            <h1 className="text-2xl font-bold text-foreground mb-2">Interview Completed</h1>
            <p className="text-muted-foreground">Welcome to Apex Consulting Group, Junior Consultant.</p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Scores */}
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}>
              <Card className="bg-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Candidate Profile</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-center p-4 rounded-lg bg-primary/5 border border-primary/10">
                    <div className="text-3xl font-bold text-primary mb-1">{scores.overall}/4</div>
                    <div className="text-xs text-muted-foreground">Overall Score</div>
                  </div>
                  {dims.map((d, i) => (
                    <motion.div key={d.label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.15 }}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-muted-foreground">{d.label}</span>
                        <span className="font-medium text-foreground">{d.score}/4</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${d.color}`}
                          initial={{ width: 0 }}
                          animate={{ width: `${(d.score / 4) * 100}%` }}
                          transition={{ duration: 1, delay: 0.6 + i * 0.15 }}
                        />
                      </div>
                    </motion.div>
                  ))}
                </CardContent>
              </Card>
            </motion.div>

            {/* Feedback */}
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }}>
              <Card className="bg-card border-border">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Interviewer Feedback</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feedback}</p>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Transcript */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
            <Card className="bg-card border-border mt-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Interview Transcript</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] overflow-auto pr-2">
                  <div className="space-y-3">
                    {transcript.map((msg, i) => (
                      <div key={i} className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                        <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${
                          msg.role === "user" ? "bg-primary/20" : "bg-muted"
                        }`}>
                          {msg.role === "user" ? <User className="h-3.5 w-3.5 text-primary" /> : <Bot className="h-3.5 w-3.5 text-muted-foreground" />}
                        </div>
                        <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground"
                        }`}>
                          {msg.content}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <div className="text-center mt-6">
            <Button onClick={() => setLocation("/dashboard")} className="gap-2">
              Enter Workspace <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Interview In Progress or Not Started ───
  return (
    <div className="min-h-screen bg-background">
      <header className="h-14 border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="h-full max-w-[1000px] mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center">
              <Briefcase className="h-4 w-4 text-primary" />
            </div>
            <span className="font-semibold text-sm text-foreground">Candidate Interview</span>
            {isSpeaking && (
              <Badge variant="secondary" className="text-xs gap-1 animate-pulse">
                <Volume2 className="h-3 w-3" /> Speaking
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {started && (
              <Badge variant="secondary" className="text-xs">
                Question {questionIndex + 1} of {totalQuestions}
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleVoice}
              title={voiceEnabled ? "Mute interviewer voice" : "Unmute interviewer voice"}
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-[700px] mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          {!started ? (
            /* Pre-interview screen */
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -30 }}
              transition={{ duration: 0.5 }}
              className="text-center py-16"
            >
              <motion.div
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="inline-flex items-center justify-center h-20 w-20 rounded-full bg-primary/10 mb-6 relative"
              >
                <Mic className="h-10 w-10 text-primary" />
                <motion.div
                  className="absolute inset-0 rounded-full border-2 border-primary/30"
                  animate={{ scale: [1, 1.4], opacity: [0.6, 0] }}
                  transition={{ duration: 2, repeat: Infinity }}
                />
              </motion.div>
              <h1 className="text-2xl font-bold text-foreground mb-3">
                Behavioral Interview
              </h1>
              <p className="text-muted-foreground mb-2 max-w-md mx-auto">
                You will be asked {totalQuestions} behavioral questions by our HR team.
                The interviewer will speak each question aloud — answer using voice recording or text input.
              </p>
              <p className="text-xs text-muted-foreground mb-4 max-w-md mx-auto">
                Your responses will be evaluated on Communication, Reasoning, and Professionalism.
              </p>
              <div className="flex items-center justify-center gap-3 mb-8">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/50 text-xs text-muted-foreground">
                  <Mic className="h-3 w-3" /> Voice Input
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/50 text-xs text-muted-foreground">
                  <Volume2 className="h-3 w-3" /> AI Voice
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/50 text-xs text-muted-foreground">
                  <Bot className="h-3 w-3" /> AI Evaluation
                </div>
              </div>
              <Button size="lg" onClick={handleStart} disabled={startMutation.isPending} className="gap-2">
                {startMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                Start Interview
              </Button>
            </motion.div>
          ) : (
            /* Active interview */
            <motion.div
              key="interview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="space-y-4"
            >
              {/* Progress */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span>{questionIndex + 1} / {totalQuestions}</span>
                </div>
                <Progress value={((questionIndex) / totalQuestions) * 100} className="h-1.5" />
              </div>

              {/* Transcript */}
              <Card className="bg-card border-border">
                <CardContent className="p-0">
                  <div ref={scrollRef} className="h-[400px] overflow-y-auto p-4">
                    <div className="space-y-3">
                      <AnimatePresence>
                        {transcript.map((msg, i) => (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.3 }}
                            className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                          >
                            <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${
                              msg.role === "user" ? "bg-primary/20" : "bg-muted"
                            }`}>
                              {msg.role === "user" ? <User className="h-3.5 w-3.5 text-primary" /> : <Bot className="h-3.5 w-3.5 text-muted-foreground" />}
                            </div>
                            <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                              msg.role === "user"
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-foreground"
                            }`}>
                              <div className="flex items-start gap-2">
                                <span className="flex-1">{msg.content}</span>
                                {msg.role === "interviewer" && i === transcript.length - 1 && isSpeaking && (
                                  <SpeakingIndicator />
                                )}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {(submitMutation.isPending || uploadMutation.isPending || transcribeMutation.isPending) && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex gap-2.5"
                        >
                          <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                            <Bot className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <div className="bg-muted rounded-lg px-4 py-2.5">
                            <TypingIndicator />
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Input area */}
              <div className="flex gap-2 items-end">
                {/* Voice button */}
                <Button
                  variant={isRecording ? "destructive" : "outline"}
                  size="icon"
                  className="shrink-0 h-10 w-10 relative"
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={uploadMutation.isPending || transcribeMutation.isPending}
                >
                  {isRecording ? (
                    <>
                      <motion.span
                        className="absolute inset-0 rounded-md bg-destructive/30"
                        animate={{ opacity: [0.3, 0.7, 0.3] }}
                        transition={{ duration: 1.5, repeat: Infinity }}
                      />
                      <MicOff className="h-4 w-4 relative z-10" />
                    </>
                  ) : uploadMutation.isPending || transcribeMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </Button>

                <Textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={isRecording ? "Recording... click the mic button to stop" : "Type your answer or use voice recording..."}
                  className="flex-1 min-h-[40px] max-h-[120px] resize-none"
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitAnswer();
                    }
                  }}
                />

                <Button
                  size="icon"
                  className="shrink-0 h-10 w-10"
                  onClick={handleSubmitAnswer}
                  disabled={!answer.trim() || submitMutation.isPending}
                >
                  {submitMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {/* Recording indicator */}
              <AnimatePresence>
                {isRecording && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center justify-center gap-2 py-2"
                  >
                    <motion.div
                      className="h-2 w-2 rounded-full bg-destructive"
                      animate={{ opacity: [1, 0.3, 1] }}
                      transition={{ duration: 1, repeat: Infinity }}
                    />
                    <span className="text-xs text-destructive font-medium">Recording in progress...</span>
                    <div className="flex items-center gap-0.5">
                      {[0, 1, 2, 3, 4].map(i => (
                        <motion.div
                          key={i}
                          className="w-[2px] bg-destructive/60 rounded-full"
                          animate={{ height: [3, 12, 3] }}
                          transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.1 }}
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
