import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Send,
  Loader2,
  User,
  Briefcase,
  GraduationCap,
  Building2,
} from "lucide-react";
import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { Streamdown } from "streamdown";

type Channel = "manager" | "client" | "senior_consultant";

const channels: Array<{
  id: Channel;
  name: string;
  role: string;
  icon: typeof Briefcase;
  color: string;
  initials: string;
}> = [
  { id: "manager", name: "David Park", role: "Project Manager", icon: Briefcase, color: "bg-primary/20 text-primary", initials: "DP" },
  { id: "client", name: "James Morrison", role: "VP of Product, DataFlow", icon: Building2, color: "bg-chart-4/20 text-chart-4", initials: "JM" },
  { id: "senior_consultant", name: "Dr. Alex Rivera", role: "Senior Consultant", icon: GraduationCap, color: "bg-chart-2/20 text-chart-2", initials: "AR" },
];

export default function Messages() {
  const params = useParams<{ channel?: string }>();
  const [, setLocation] = useLocation();
  const [activeChannel, setActiveChannel] = useState<Channel>(
    (params.channel as Channel) || "manager"
  );
  const [message, setMessage] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();

  const messagesQuery = trpc.messages.getChannel.useQuery(
    { channel: activeChannel },
    { refetchInterval: 10000 }
  );
  const sendMutation = trpc.messages.send.useMutation({
    onSuccess: () => {
      utils.messages.getChannel.invalidate({ channel: activeChannel });
    },
  });

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messagesQuery.data, scrollToBottom]);

  const handleSend = async () => {
    if (!message.trim()) return;
    const text = message.trim();
    setMessage("");
    await sendMutation.mutateAsync({ channel: activeChannel, content: text });
    scrollToBottom();
  };

  const switchChannel = (ch: Channel) => {
    setActiveChannel(ch);
    setLocation(`/messages/${ch}`);
  };

  const currentChannel = channels.find(c => c.id === activeChannel)!;

  return (
    <AppLayout>
      <div className="h-[calc(100vh-3.5rem)] flex">
        {/* Channel Sidebar */}
        <div className="w-64 border-r border-border bg-card/30 flex flex-col shrink-0">
          <div className="p-3 border-b border-border">
            <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Channels</h2>
          </div>
          <div className="p-2 space-y-1">
            {channels.map(ch => {
              const isActive = ch.id === activeChannel;
              return (
                <button
                  key={ch.id}
                  onClick={() => switchChannel(ch.id)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-lg transition-colors ${
                    isActive ? "bg-primary/10 border border-primary/20" : "hover:bg-accent/50 border border-transparent"
                  }`}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className={`text-xs font-medium ${ch.color}`}>
                      {ch.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="text-left min-w-0">
                    <p className={`text-sm font-medium truncate ${isActive ? "text-primary" : "text-foreground"}`}>
                      {ch.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">{ch.role}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Chat Header */}
          <div className="h-12 border-b border-border bg-card/30 flex items-center gap-3 px-4">
            <Avatar className="h-7 w-7">
              <AvatarFallback className={`text-xs font-medium ${currentChannel.color}`}>
                {currentChannel.initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-sm font-medium text-foreground">{currentChannel.name}</p>
              <p className="text-[10px] text-muted-foreground">{currentChannel.role}</p>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4">
            <div className="max-w-[700px] mx-auto space-y-4">
              {messagesQuery.isLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : messagesQuery.data?.length === 0 ? (
                <div className="text-center py-12">
                  <currentChannel.icon className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Start a conversation with {currentChannel.name}
                  </p>
                </div>
              ) : (
                messagesQuery.data?.map((msg) => {
                  const isUser = msg.isFromUser;
                  return (
                    <div key={msg.id} className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}>
                      <Avatar className="h-7 w-7 shrink-0">
                        <AvatarFallback className={`text-xs font-medium ${
                          isUser ? "bg-primary/20 text-primary" : currentChannel.color
                        }`}>
                          {isUser ? <User className="h-3.5 w-3.5" /> : currentChannel.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className={`max-w-[75%] rounded-lg px-3 py-2 ${
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground"
                      }`}>
                        <div className="text-sm">
                          <Streamdown>{msg.content}</Streamdown>
                        </div>
                        <p className={`text-[10px] mt-1 ${isUser ? "text-primary-foreground/60" : "text-muted-foreground"}`}>
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              {sendMutation.isPending && (
                <div className="flex gap-2.5">
                  <Avatar className="h-7 w-7 shrink-0">
                    <AvatarFallback className={`text-xs font-medium ${currentChannel.color}`}>
                      {currentChannel.initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="bg-muted rounded-lg px-3 py-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Input */}
          <div className="border-t border-border p-3">
            <div className="max-w-[700px] mx-auto flex gap-2 items-end">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`Message ${currentChannel.name}...`}
                className="flex-1 min-h-[40px] max-h-[120px] resize-none"
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
              <Button
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={handleSend}
                disabled={!message.trim() || sendMutation.isPending}
              >
                {sendMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
