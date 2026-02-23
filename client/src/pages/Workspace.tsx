import AppLayout from "@/components/AppLayout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FileText,
  FileCode,
  FileSpreadsheet,
  Save,
  Trash2,
  Clock,
  CheckCircle,
  AlertTriangle,
  Send,
  Loader2,
  Play,
  Eye,
  Link2,
  ArrowRight,
  RotateCcw,
  Minus,
  Maximize2,
  X,
  Monitor,
  ListTodo,
  Wifi,
  Battery,
  Volume2,
  Search,
  Grid3X3,
  ArrowUp,
  ArrowDown,
  Edit3,
  Table,
  Code2,
  FileType,
  Plus,
  Target,
  BookOpen,
  Lightbulb,
  ClipboardCheck,
  CircleDot,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import css from "highlight.js/lib/languages/css";
import json from "highlight.js/lib/languages/json";
import markdownLang from "highlight.js/lib/languages/markdown";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import bash from "highlight.js/lib/languages/bash";

hljs.registerLanguage("python", python);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("css", css);
hljs.registerLanguage("json", json);
hljs.registerLanguage("markdown", markdownLang);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("html", xml);
hljs.registerLanguage("yaml", yaml);
hljs.registerLanguage("bash", bash);

// ─── Helpers ───

function formatDeadline(date: Date | string | null): string {
  if (!date) return "No deadline";
  const d = new Date(date);
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  if (days < 0) return "Overdue";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${days}d remaining`;
}

function getTimeString(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getDateString(): string {
  return new Date().toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function getLanguageFromFilename(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    py: "python", js: "javascript", ts: "typescript", tsx: "typescript",
    jsx: "javascript", css: "css", json: "json", md: "markdown",
    html: "html", xml: "xml", yml: "yaml", yaml: "yaml", sh: "bash", bash: "bash",
  };
  return map[ext] || "plaintext";
}

function parseCSV(content: string): { headers: string[]; rows: string[][] } {
  const lines = content.trim().split("\n");
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(",").map(h => h.trim().replace(/^"|"$/g, ""));
  const rows = lines.slice(1).map(line => {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (const char of line) {
      if (char === '"') { inQuotes = !inQuotes; }
      else if (char === "," && !inQuotes) { cells.push(current.trim()); current = ""; }
      else { current += char; }
    }
    cells.push(current.trim());
    return cells;
  });
  return { headers, rows };
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const priorityConfig: Record<string, { label: string; color: string; bg: string }> = {
  low: { label: "Low", color: "text-slate-400", bg: "bg-slate-500/20" },
  medium: { label: "Medium", color: "text-yellow-400", bg: "bg-yellow-500/20" },
  high: { label: "High", color: "text-orange-400", bg: "bg-orange-500/20" },
  critical: { label: "Critical", color: "text-red-400", bg: "bg-red-500/20" },
};

const statusConfig: Record<string, { icon: typeof CheckCircle; label: string; color: string; bg: string }> = {
  pending: { icon: Clock, label: "Not Started", color: "text-slate-400", bg: "bg-slate-500/10" },
  in_progress: { icon: Play, label: "In Progress", color: "text-blue-400", bg: "bg-blue-500/10" },
  submitted: { icon: Send, label: "Submitted", color: "text-emerald-400", bg: "bg-emerald-500/10" },
  under_review: { icon: Eye, label: "Under Review", color: "text-purple-400", bg: "bg-purple-500/10" },
  revision_needed: { icon: AlertTriangle, label: "Needs Revision", color: "text-orange-400", bg: "bg-orange-500/10" },
  completed: { icon: CheckCircle, label: "Completed", color: "text-green-400", bg: "bg-green-500/10" },
};

// ─── CSV Table Viewer ───

function CSVViewer({ content, fileName }: { content: string; fileName: string }) {
  const { headers, rows } = useMemo(() => parseCSV(content), [content]);
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const sortedRows = useMemo(() => {
    let filtered = rows;
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      filtered = rows.filter(row => row.some(cell => cell.toLowerCase().includes(lower)));
    }
    if (sortCol === null) return filtered;
    return [...filtered].sort((a, b) => {
      const va = a[sortCol] || "";
      const vb = b[sortCol] || "";
      const na = parseFloat(va);
      const nb = parseFloat(vb);
      if (!isNaN(na) && !isNaN(nb)) return sortAsc ? na - nb : nb - na;
      return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    });
  }, [rows, sortCol, sortAsc, searchTerm]);

  const handleSort = (col: number) => {
    if (sortCol === col) setSortAsc(!sortAsc);
    else { setSortCol(col); setSortAsc(true); }
  };

  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#21262d] bg-[#161b22]">
        <Table className="h-4 w-4 text-blue-400" />
        <span className="text-xs font-medium text-slate-300">{fileName}</span>
        <span className="text-xs text-slate-500">({rows.length} rows, {headers.length} cols)</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="h-3 w-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter rows..."
              className="h-7 pl-7 pr-2 text-xs bg-[#0d1117] border border-[#30363d] rounded-md text-slate-300 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 w-44"
            />
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#161b22]">
              <th className="px-3 py-2 text-left text-slate-500 font-medium border-b border-[#21262d] w-10">#</th>
              {headers.map((h, i) => (
                <th key={i} onClick={() => handleSort(i)} className="px-3 py-2 text-left font-medium border-b border-[#21262d] cursor-pointer hover:bg-[#1c2128] transition-colors group">
                  <div className="flex items-center gap-1 text-slate-300">
                    <span>{h}</span>
                    {sortCol === i ? (sortAsc ? <ArrowUp className="h-3 w-3 text-blue-400" /> : <ArrowDown className="h-3 w-3 text-blue-400" />) : (
                      <ArrowUp className="h-3 w-3 text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row, ri) => (
              <tr key={ri} className="hover:bg-[#161b22] transition-colors border-b border-[#21262d]/50">
                <td className="px-3 py-1.5 text-slate-600 font-mono">{ri + 1}</td>
                {row.map((cell, ci) => {
                  const isNum = !isNaN(parseFloat(cell)) && cell.trim() !== "";
                  return (
                    <td key={ci} className={`px-3 py-1.5 ${isNum ? "text-emerald-400 font-mono tabular-nums text-right" : "text-slate-300"}`}>
                      {cell || <span className="text-slate-600 italic">empty</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {sortedRows.length === 0 && (
          <div className="flex items-center justify-center h-32 text-slate-500 text-xs">
            {searchTerm ? "No matching rows found" : "No data"}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Code Viewer ───

function CodeViewer({ content, fileName, onEdit }: { content: string; fileName: string; onEdit: () => void }) {
  const lang = getLanguageFromFilename(fileName);
  const highlighted = useMemo(() => {
    try {
      if (lang === "plaintext") return content.split("\n").map(line => escapeHtml(line));
      const result = hljs.highlight(content, { language: lang });
      return result.value.split("\n");
    } catch {
      return content.split("\n").map(line => escapeHtml(line));
    }
  }, [content, lang]);

  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#21262d] bg-[#161b22]">
        <Code2 className="h-4 w-4 text-orange-400" />
        <span className="text-xs font-medium text-slate-300">{fileName}</span>
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-slate-600 text-slate-400">{lang}</Badge>
        <span className="text-xs text-slate-500">{content.split("\n").length} lines</span>
        <div className="ml-auto">
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-slate-400 hover:text-slate-200" onClick={onEdit}>
            <Edit3 className="h-3 w-3" /> Edit
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <div className="font-mono text-[13px] leading-[1.6]">
          {highlighted.map((line, i) => (
            <div key={i} className="flex hover:bg-[#161b22] transition-colors">
              <span className="w-12 shrink-0 text-right pr-4 text-slate-600 select-none text-xs leading-[1.6] py-[1px]">{i + 1}</span>
              <span className="flex-1 pr-4 py-[1px] whitespace-pre-wrap break-all" dangerouslySetInnerHTML={{ __html: line || "&nbsp;" }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Markdown Viewer ───

function MarkdownViewer({ content, fileName, onEdit }: { content: string; fileName: string; onEdit: () => void }) {
  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#21262d] bg-[#161b22]">
        <FileType className="h-4 w-4 text-blue-400" />
        <span className="text-xs font-medium text-slate-300">{fileName}</span>
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-slate-600 text-slate-400">Preview</Badge>
        <div className="ml-auto">
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-slate-400 hover:text-slate-200" onClick={onEdit}>
            <Edit3 className="h-3 w-3" /> Edit
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <div className="p-6 max-w-3xl mx-auto prose-invert">
          <Streamdown>{content}</Streamdown>
        </div>
      </div>
    </div>
  );
}

// ─── Text Editor ───

function TextEditor({
  content, fileName, isDirty, onContentChange, onSave, isSaving, onDelete, isLinked,
}: {
  content: string; fileName: string; isDirty: boolean;
  onContentChange: (val: string) => void; onSave: () => void; isSaving: boolean;
  onDelete: () => void; isLinked: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lang = getLanguageFromFilename(fileName);

  return (
    <div className="h-full flex flex-col bg-[#0d1117]">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#21262d] bg-[#161b22]">
        <Edit3 className="h-4 w-4 text-green-400" />
        <span className="text-xs font-medium text-slate-300">{fileName}</span>
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-slate-600 text-slate-400">{lang}</Badge>
        {isDirty && <Badge className="text-[10px] px-1.5 py-0 h-4 bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Unsaved</Badge>}
        {isLinked && (
          <Badge className="text-[10px] px-1.5 py-0 h-4 bg-blue-500/20 text-blue-400 border-blue-500/30">
            <Link2 className="h-2.5 w-2.5 mr-0.5" />Task File
          </Badge>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-slate-400 hover:text-green-400" onClick={onSave} disabled={!isDirty || isSaving}>
            {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
          </Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-slate-400 hover:text-red-400" onClick={onDelete}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
      <div className="flex-1 relative">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => onContentChange(e.target.value)}
          className="absolute inset-0 w-full h-full bg-[#0d1117] text-slate-300 p-4 pl-16 resize-none focus:outline-none font-mono text-[13px] leading-[1.6] border-none"
          spellCheck={false}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); onSave(); }
            if (e.key === "Tab") {
              e.preventDefault();
              const ta = e.currentTarget;
              const start = ta.selectionStart;
              const end = ta.selectionEnd;
              const val = ta.value;
              onContentChange(val.substring(0, start) + "  " + val.substring(end));
              requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2; });
            }
          }}
        />
        <div className="absolute left-0 top-0 w-12 h-full pointer-events-none overflow-hidden">
          <div className="pt-4 pr-2 text-right font-mono text-xs text-slate-600 leading-[1.6]">
            {content.split("\n").map((_, i) => (<div key={i}>{i + 1}</div>))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Window Component ───

type WindowId = "files" | "editor" | "tasks";

interface WindowState {
  id: WindowId;
  title: string;
  icon: React.ReactNode;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function OSWindow({
  win, children, onFocus, onMinimize, onMaximize, onClose, onDragStart,
}: {
  win: WindowState; children: React.ReactNode; onFocus: () => void;
  onMinimize: () => void; onMaximize: () => void; onClose: () => void;
  onDragStart: (e: React.MouseEvent) => void;
}) {
  if (win.isMinimized) return null;

  const style: React.CSSProperties = win.isMaximized
    ? { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: win.zIndex }
    : { position: "absolute", top: win.y, left: win.x, width: win.w, height: win.h, zIndex: win.zIndex };

  return (
    <div style={style} className="flex flex-col rounded-lg overflow-hidden border border-[#30363d] shadow-2xl shadow-black/50" onMouseDown={onFocus}>
      <div className="h-9 bg-[#161b22] border-b border-[#21262d] flex items-center px-3 gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none" onMouseDown={(e) => { onFocus(); onDragStart(e); }}>
        <div className="flex items-center gap-1.5 mr-2">
          <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="h-3 w-3 rounded-full bg-[#f85149] hover:bg-[#ff6b6b] transition-colors flex items-center justify-center group">
            <X className="h-2 w-2 text-[#f85149] group-hover:text-[#1c1c1c] transition-colors" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onMinimize(); }} className="h-3 w-3 rounded-full bg-[#d29922] hover:bg-[#e8b84a] transition-colors flex items-center justify-center group">
            <Minus className="h-2 w-2 text-[#d29922] group-hover:text-[#1c1c1c] transition-colors" />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onMaximize(); }} className="h-3 w-3 rounded-full bg-[#3fb950] hover:bg-[#56d364] transition-colors flex items-center justify-center group">
            <Maximize2 className="h-1.5 w-1.5 text-[#3fb950] group-hover:text-[#1c1c1c] transition-colors" />
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          {win.icon}
          <span>{win.title}</span>
        </div>
      </div>
      <div className="flex-1 bg-[#0d1117] overflow-auto">{children}</div>
    </div>
  );
}

// ─── Main Workspace ───

export default function Workspace() {
  const filesQuery = trpc.files.list.useQuery();
  const tasksQuery = trpc.tasks.list.useQuery();
  const utils = trpc.useUtils();

  const updateFileMutation = trpc.files.update.useMutation({
    onSuccess: () => { utils.files.list.invalidate(); toast.success("File saved"); },
  });
  const createFileMutation = trpc.files.create.useMutation({
    onSuccess: () => { utils.files.list.invalidate(); toast.success("File created"); },
  });
  const deleteFileMutation = trpc.files.delete.useMutation({
    onSuccess: () => { utils.files.list.invalidate(); toast.success("File deleted"); },
  });
  const updateTaskMutation = trpc.tasks.updateStatus.useMutation({
    onSuccess: () => { utils.tasks.list.invalidate(); },
  });
  const submitMutation = trpc.submissions.submit.useMutation({
    onSuccess: () => { utils.tasks.list.invalidate(); utils.profile.stats.invalidate(); },
  });
  const generateTaskMutation = trpc.tasks.generateNew.useMutation({
    onSuccess: () => { utils.tasks.list.invalidate(); utils.files.list.invalidate(); toast.success("New task assigned by Sarah Chen"); },
  });

  // ─── State ───
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [editorContent, setEditorContent] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [submitNotes, setSubmitNotes] = useState("");
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [showReviewDialog, setShowReviewDialog] = useState(false);
  const [reviewResult, setReviewResult] = useState<any>(null);
  const [currentTime, setCurrentTime] = useState(getTimeString());
  const [taskDetailTab, setTaskDetailTab] = useState<"instructions" | "files">("instructions");

  // Window manager state
  const [windows, setWindows] = useState<WindowState[]>([
    { id: "tasks", title: "Task Manager", icon: <ListTodo className="h-3.5 w-3.5" />, isMinimized: false, isMaximized: false, zIndex: 1, x: 16, y: 16, w: 380, h: 520 },
    { id: "editor", title: "Editor", icon: <Code2 className="h-3.5 w-3.5" />, isMinimized: false, isMaximized: false, zIndex: 2, x: 410, y: 16, w: 560, h: 520 },
    { id: "files", title: "Task Files", icon: <FileText className="h-3.5 w-3.5" />, isMinimized: false, isMaximized: false, zIndex: 3, x: 984, y: 16, w: 280, h: 520 },
  ]);
  const [topZ, setTopZ] = useState(4);
  const dragRef = useRef<{ id: WindowId; startX: number; startY: number; winX: number; winY: number } | null>(null);
  const desktopRef = useRef<HTMLDivElement>(null);

  // Clock
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(getTimeString()), 30000);
    return () => clearInterval(interval);
  }, []);

  // Computed
  const selectedFile = useMemo(
    () => filesQuery.data?.find(f => f.id === selectedFileId),
    [filesQuery.data, selectedFileId]
  );
  const selectedTask = useMemo(
    () => tasksQuery.data?.find(t => t.id === selectedTaskId),
    [tasksQuery.data, selectedTaskId]
  );
  const linkedFiles = useMemo(() => {
    if (!selectedTask) return [] as string[];
    return Array.isArray(selectedTask.linkedFiles) ? selectedTask.linkedFiles as string[] : [];
  }, [selectedTask]);

  // Only show files linked to the selected task
  const taskFiles = useMemo(() => {
    if (!filesQuery.data || linkedFiles.length === 0) return [];
    return filesQuery.data.filter(f => !f.isDirectory && linkedFiles.includes(f.path));
  }, [filesQuery.data, linkedFiles]);

  // Auto-select first non-completed task
  useEffect(() => {
    if (tasksQuery.data && !selectedTaskId) {
      const first = tasksQuery.data.find(t => t.status !== "completed");
      if (first) setSelectedTaskId(first.id);
    }
  }, [tasksQuery.data, selectedTaskId]);

  // Load file content
  useEffect(() => {
    if (selectedFile && !selectedFile.isDirectory) {
      setEditorContent(selectedFile.content || "");
      setIsDirty(false);
      setEditMode(false);
    }
  }, [selectedFile]);

  // Window management
  const focusWindow = useCallback((id: WindowId) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, zIndex: topZ + 1 } : w));
    setTopZ(prev => prev + 1);
  }, [topZ]);

  const minimizeWindow = useCallback((id: WindowId) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, isMinimized: true } : w));
  }, []);

  const maximizeWindow = useCallback((id: WindowId) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, isMaximized: !w.isMaximized } : w));
  }, []);

  const restoreWindow = useCallback((id: WindowId) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, isMinimized: false, zIndex: topZ + 1 } : w));
    setTopZ(prev => prev + 1);
  }, [topZ]);

  const closeWindow = useCallback((id: WindowId) => {
    setWindows(prev => prev.map(w => w.id === id ? { ...w, isMinimized: true } : w));
  }, []);

  const handleDragStart = useCallback((id: WindowId, e: React.MouseEvent) => {
    const win = windows.find(w => w.id === id);
    if (!win || win.isMaximized) return;
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, winX: win.x, winY: win.y };
  }, [windows]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const { id, startX, startY, winX, winY } = dragRef.current;
      setWindows(prev => prev.map(w => w.id === id ? { ...w, x: winX + (e.clientX - startX), y: Math.max(0, winY + (e.clientY - startY)) } : w));
    };
    const handleMouseUp = () => { dragRef.current = null; };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => { window.removeEventListener("mousemove", handleMouseMove); window.removeEventListener("mouseup", handleMouseUp); };
  }, []);

  // File operations
  const handleSaveFile = () => {
    if (!selectedFileId) return;
    updateFileMutation.mutate({ id: selectedFileId, content: editorContent });
    setIsDirty(false);
  };

  const handleStartTask = (taskId: number) => {
    updateTaskMutation.mutate({ id: taskId, status: "in_progress" });
    toast.success("Task started — edit the linked files and submit when ready");
  };

  const handleSubmitTask = () => {
    if (!selectedTaskId) return;
    submitMutation.mutate(
      { taskId: selectedTaskId, notes: submitNotes },
      {
        onSuccess: (data) => {
          setShowSubmitDialog(false);
          setSubmitNotes("");
          setReviewResult(data.review);
          setShowReviewDialog(true);
        },
        onError: () => { toast.error("Submission failed. Please try again."); },
      }
    );
  };

  const openFileInEditor = useCallback((filePath: string) => {
    if (!filesQuery.data) return;
    const file = filesQuery.data.find(f => f.path === filePath);
    if (file) {
      setSelectedFileId(file.id);
      setWindows(prev => prev.map(w => w.id === "editor" ? { ...w, isMinimized: false, zIndex: topZ + 1 } : w));
      setTopZ(prev => prev + 1);
    } else {
      toast.error(`File not found: ${filePath}`);
    }
  }, [filesQuery.data, topZ]);

  const getFileIcon = (name: string) => {
    if (name.endsWith(".py") || name.endsWith(".js") || name.endsWith(".ts")) return FileCode;
    if (name.endsWith(".csv")) return FileSpreadsheet;
    return FileText;
  };

  const getFileColor = (name: string) => {
    if (name.endsWith(".py")) return "text-yellow-400";
    if (name.endsWith(".js") || name.endsWith(".ts")) return "text-blue-400";
    if (name.endsWith(".csv")) return "text-emerald-400";
    if (name.endsWith(".md")) return "text-purple-400";
    return "text-slate-400";
  };

  // Parse task description into structured sections
  const parseTaskInstructions = (task: typeof selectedTask) => {
    if (!task) return null;
    const desc = task.description || "";
    // Split by double newline to get paragraphs
    const paragraphs = desc.split(/\n\n+/).filter(Boolean);

    // Extract numbered steps if present
    const steps: string[] = [];
    const context: string[] = [];
    paragraphs.forEach(p => {
      const lines = p.split("\n");
      lines.forEach(line => {
        const stepMatch = line.match(/^\d+\.\s+(.+)/);
        if (stepMatch) {
          steps.push(stepMatch[1]);
        }
      });
    });

    // Context is the first paragraph(s) before any numbered list
    let hitStep = false;
    paragraphs.forEach(p => {
      if (p.match(/^\d+\.\s+/m)) { hitStep = true; return; }
      if (!hitStep) context.push(p);
    });

    return { context, steps };
  };

  // ─── Render Editor Content ───
  const renderEditorContent = () => {
    if (!selectedFile || selectedFile.isDirectory) {
      return (
        <div className="h-full flex items-center justify-center bg-[#0d1117]">
          <div className="text-center max-w-sm px-4">
            <Monitor className="h-12 w-12 text-slate-700 mx-auto mb-3" />
            <p className="text-sm text-slate-500 mb-1">No file open</p>
            <p className="text-xs text-slate-600 mb-4">Select a file from Task Files to begin editing</p>
            {taskFiles.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">Quick Open</p>
                {taskFiles.map(f => {
                  const Icon = getFileIcon(f.name);
                  return (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFileId(f.id)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/5 hover:bg-blue-500/10 border border-blue-500/10 transition-colors text-xs text-blue-400"
                    >
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${getFileColor(f.name)}`} />
                      <span className="truncate">{f.name}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 ml-auto opacity-60" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    const ext = selectedFile.name.split(".").pop()?.toLowerCase() || "";
    if (ext === "csv") return <CSVViewer content={editorContent} fileName={selectedFile.name} />;
    if (editMode) {
      return (
        <TextEditor
          content={editorContent} fileName={selectedFile.name} isDirty={isDirty}
          onContentChange={(val) => { setEditorContent(val); setIsDirty(true); }}
          onSave={handleSaveFile} isSaving={updateFileMutation.isPending}
          onDelete={() => { if (confirm("Delete this file?")) { deleteFileMutation.mutate({ id: selectedFile.id }); setSelectedFileId(null); } }}
          isLinked={true}
        />
      );
    }
    if (ext === "md") return <MarkdownViewer content={editorContent} fileName={selectedFile.name} onEdit={() => setEditMode(true)} />;
    if (["py", "js", "ts", "tsx", "jsx", "css", "json", "html", "xml", "yml", "yaml", "sh"].includes(ext)) {
      return <CodeViewer content={editorContent} fileName={selectedFile.name} onEdit={() => setEditMode(true)} />;
    }
    return (
      <TextEditor
        content={editorContent} fileName={selectedFile.name} isDirty={isDirty}
        onContentChange={(val) => { setEditorContent(val); setIsDirty(true); }}
        onSave={handleSaveFile} isSaving={updateFileMutation.isPending}
        onDelete={() => { if (confirm("Delete this file?")) { deleteFileMutation.mutate({ id: selectedFile.id }); setSelectedFileId(null); } }}
        isLinked={true}
      />
    );
  };

  const parsed = parseTaskInstructions(selectedTask);

  // ─── Window content ───
  const windowContent: Record<WindowId, React.ReactNode> = {
    // ── Task Manager: Now the primary window with clear instructions ──
    tasks: (
      <div className="h-full flex flex-col">
        {/* Task selector */}
        <div className="border-b border-[#21262d] bg-[#161b22]">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="text-xs text-slate-400 flex-1 font-medium">Your Tasks</span>
            <Button
              variant="ghost" size="sm"
              className="h-6 text-xs gap-1 text-slate-400 hover:text-slate-200"
              onClick={() => generateTaskMutation.mutate()}
              disabled={generateTaskMutation.isPending}
            >
              {generateTaskMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
              New Task
            </Button>
          </div>
          {/* Horizontal task tabs */}
          <div className="flex gap-1 px-2 pb-2 overflow-x-auto">
            {tasksQuery.isLoading ? (
              <div className="p-2"><Loader2 className="h-3 w-3 animate-spin text-slate-500" /></div>
            ) : tasksQuery.data?.map(task => {
              const isSelected = task.id === selectedTaskId;
              const config = statusConfig[task.status] || statusConfig.pending;
              const StatusIcon = config.icon;
              const pConfig = priorityConfig[task.priority] || priorityConfig.medium;
              return (
                <button
                  key={task.id}
                  onClick={() => { setSelectedTaskId(task.id); setTaskDetailTab("instructions"); setSelectedFileId(null); }}
                  className={`shrink-0 text-left px-3 py-2 rounded-lg transition-all text-xs max-w-[200px] ${
                    isSelected
                      ? "bg-blue-500/10 ring-1 ring-blue-500/30 text-slate-200"
                      : "hover:bg-[#1c2128] text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <StatusIcon className={`h-3 w-3 shrink-0 ${config.color}`} />
                    <span className={`truncate font-medium ${task.status === "completed" ? "line-through text-slate-600" : ""}`}>
                      {task.title.length > 25 ? task.title.slice(0, 25) + "..." : task.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[10px] ${pConfig.color}`}>{pConfig.label}</span>
                    {task.deadlineAt && (
                      <span className={`text-[10px] ${formatDeadline(task.deadlineAt) === "Overdue" ? "text-red-400" : "text-slate-500"}`}>
                        · {formatDeadline(task.deadlineAt)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Task Detail */}
        {selectedTask ? (
          <div className="flex-1 overflow-hidden flex flex-col">
            {/* Task header */}
            <div className="px-4 pt-4 pb-3 border-b border-[#21262d]/50">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Badge className={`text-[10px] px-2 py-0.5 ${priorityConfig[selectedTask.priority]?.bg || ""} ${priorityConfig[selectedTask.priority]?.color || ""} border-0`}>
                  {priorityConfig[selectedTask.priority]?.label || selectedTask.priority}
                </Badge>
                <Badge className={`text-[10px] px-2 py-0.5 ${statusConfig[selectedTask.status]?.bg || ""} ${statusConfig[selectedTask.status]?.color || ""} border-0`}>
                  {statusConfig[selectedTask.status]?.label || selectedTask.status}
                </Badge>
                {selectedTask.deadlineAt && (
                  <span className={`text-[10px] flex items-center gap-1 ${formatDeadline(selectedTask.deadlineAt) === "Overdue" ? "text-red-400" : "text-slate-500"}`}>
                    <Clock className="h-3 w-3" />
                    {formatDeadline(selectedTask.deadlineAt)}
                  </span>
                )}
                {selectedTask.assignedBy && (
                  <span className="text-[10px] text-slate-500 ml-auto">From: {selectedTask.assignedBy}</span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-slate-100 leading-snug">{selectedTask.title}</h3>
            </div>

            {/* Tab switcher */}
            <div className="flex border-b border-[#21262d] bg-[#0d1117]">
              <button
                onClick={() => setTaskDetailTab("instructions")}
                className={`flex-1 py-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border-b-2 ${
                  taskDetailTab === "instructions" ? "border-blue-500 text-blue-400" : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                <BookOpen className="h-3 w-3" /> Instructions
              </button>
              <button
                onClick={() => setTaskDetailTab("files")}
                className={`flex-1 py-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border-b-2 ${
                  taskDetailTab === "files" ? "border-blue-500 text-blue-400" : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                <FileText className="h-3 w-3" /> Files ({linkedFiles.length})
              </button>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto">
              {taskDetailTab === "instructions" ? (
                <div className="p-4 space-y-4">
                  {/* Context / Overview */}
                  {parsed && parsed.context.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Target className="h-3.5 w-3.5 text-blue-400" />
                        <span className="text-[11px] text-blue-400 uppercase tracking-wider font-semibold">Overview</span>
                      </div>
                      <div className="bg-[#161b22] rounded-lg p-3 border border-[#21262d]">
                        {parsed.context.map((p, i) => (
                          <p key={i} className="text-xs text-slate-300 leading-relaxed mb-2 last:mb-0">{p}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Steps to complete */}
                  {parsed && parsed.steps.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Lightbulb className="h-3.5 w-3.5 text-yellow-400" />
                        <span className="text-[11px] text-yellow-400 uppercase tracking-wider font-semibold">Steps to Complete</span>
                      </div>
                      <div className="space-y-1.5">
                        {parsed.steps.map((step, i) => (
                          <div key={i} className="flex items-start gap-2.5 bg-[#161b22] rounded-lg p-2.5 border border-[#21262d]">
                            <div className="h-5 w-5 rounded-full bg-yellow-500/10 flex items-center justify-center shrink-0 mt-0.5">
                              <span className="text-[10px] font-bold text-yellow-400">{i + 1}</span>
                            </div>
                            <p className="text-xs text-slate-300 leading-relaxed">{step}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* What you need to deliver */}
                  {selectedTask.deliverables && Array.isArray(selectedTask.deliverables) && (selectedTask.deliverables as string[]).length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-[11px] text-emerald-400 uppercase tracking-wider font-semibold">What to Deliver</span>
                      </div>
                      <div className="space-y-1">
                        {(selectedTask.deliverables as string[]).map((d, i) => (
                          <div key={i} className="flex items-start gap-2 px-3 py-2 bg-emerald-500/5 rounded-lg border border-emerald-500/10">
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-400" />
                            <p className="text-xs text-slate-300 leading-relaxed">{d}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* How you'll be graded */}
                  {selectedTask.acceptanceCriteria && Array.isArray(selectedTask.acceptanceCriteria) && (selectedTask.acceptanceCriteria as string[]).length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <CircleDot className="h-3.5 w-3.5 text-purple-400" />
                        <span className="text-[11px] text-purple-400 uppercase tracking-wider font-semibold">How You'll Be Graded</span>
                      </div>
                      <div className="bg-[#161b22] rounded-lg border border-[#21262d] divide-y divide-[#21262d]">
                        {(selectedTask.acceptanceCriteria as string[]).map((c, i) => (
                          <div key={i} className="flex items-start gap-2.5 px-3 py-2">
                            <div className="h-4 w-4 rounded border border-purple-500/30 flex items-center justify-center shrink-0 mt-0.5">
                              <span className="text-[9px] font-bold text-purple-400">{i + 1}</span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{c}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Files tab */
                <div className="p-3 space-y-1.5">
                  {taskFiles.length === 0 ? (
                    <div className="text-center py-8">
                      <FileText className="h-8 w-8 text-slate-700 mx-auto mb-2" />
                      <p className="text-xs text-slate-500">No files linked to this task</p>
                    </div>
                  ) : (
                    <>
                      <p className="text-[10px] text-slate-500 px-1 mb-2">Click a file to open it in the editor. Edit and save your changes, then submit.</p>
                      {taskFiles.map(file => {
                        const Icon = getFileIcon(file.name);
                        const isSelected = file.id === selectedFileId;
                        return (
                          <button
                            key={file.id}
                            onClick={() => {
                              setSelectedFileId(file.id);
                              setWindows(prev => prev.map(w => w.id === "editor" ? { ...w, isMinimized: false, zIndex: topZ + 1 } : w));
                              setTopZ(prev => prev + 1);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${
                              isSelected
                                ? "bg-blue-500/10 ring-1 ring-blue-500/30"
                                : "hover:bg-[#1c2128] border border-transparent hover:border-[#30363d]"
                            }`}
                          >
                            <Icon className={`h-5 w-5 shrink-0 ${getFileColor(file.name)}`} />
                            <div className="flex-1 text-left min-w-0">
                              <p className="text-xs font-medium text-slate-200 truncate">{file.name}</p>
                              <p className="text-[10px] text-slate-500 truncate">{file.path}</p>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Action bar */}
            <div className="border-t border-[#21262d] p-3 bg-[#0d1117]">
              {selectedTask.status === "pending" && (
                <Button size="sm" className="w-full h-9 text-xs gap-2 bg-blue-600 hover:bg-blue-700" onClick={() => handleStartTask(selectedTask.id)}>
                  <Play className="h-3.5 w-3.5" /> Start Working on This Task
                </Button>
              )}
              {(selectedTask.status === "in_progress" || selectedTask.status === "revision_needed") && (
                <Dialog open={showSubmitDialog} onOpenChange={setShowSubmitDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="w-full h-9 text-xs gap-2 bg-emerald-600 hover:bg-emerald-700">
                      <Send className="h-3.5 w-3.5" /> Submit for Review
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md">
                    <DialogHeader><DialogTitle>Submit Task for Review</DialogTitle></DialogHeader>
                    <div className="space-y-3 py-2">
                      <p className="text-sm text-muted-foreground">The following files will be reviewed by your manager:</p>
                      <div className="space-y-1 bg-muted/30 rounded-lg p-2.5">
                        {linkedFiles.map(path => {
                          const fileName = path.split("/").pop() || path;
                          const Icon = getFileIcon(fileName);
                          return (
                            <div key={path} className="flex items-center gap-2 text-xs text-foreground">
                              <Icon className={`h-3.5 w-3.5 ${getFileColor(fileName)}`} />
                              <span className="truncate">{path}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Notes for reviewer (optional)</label>
                        <Textarea value={submitNotes} onChange={(e) => setSubmitNotes(e.target.value)} placeholder="Describe what you did..." rows={3} />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setShowSubmitDialog(false)}>Cancel</Button>
                      <Button onClick={handleSubmitTask} disabled={submitMutation.isPending} className="gap-2">
                        {submitMutation.isPending ? (<><Loader2 className="h-4 w-4 animate-spin" />Reviewing...</>) : (<><Send className="h-4 w-4" />Submit</>)}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
              {selectedTask.status === "completed" && (
                <div className="flex items-center gap-2 text-xs text-green-400 w-full justify-center py-1">
                  <CheckCircle className="h-3.5 w-3.5" /><span>Task completed — well done!</span>
                </div>
              )}
              {(selectedTask.status === "submitted" || selectedTask.status === "under_review") && (
                <div className="flex items-center gap-2 text-xs text-purple-400 w-full justify-center py-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /><span>Under review by your manager...</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center px-4">
              <ListTodo className="h-10 w-10 text-slate-700 mx-auto mb-3" />
              <p className="text-sm text-slate-500 mb-1">No task selected</p>
              <p className="text-xs text-slate-600">Select a task above to see instructions</p>
            </div>
          </div>
        )}
      </div>
    ),

    editor: renderEditorContent(),

    // ── Task Files: Only shows files linked to the current task ──
    files: (
      <div className="h-full flex flex-col">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-[#21262d] bg-[#161b22]">
          <span className="text-xs text-slate-400 flex-1 font-medium">
            {selectedTask ? `Files for: ${selectedTask.title.slice(0, 20)}...` : "Task Files"}
          </span>
        </div>
        <ScrollArea className="flex-1">
          {!selectedTask ? (
            <div className="p-6 text-center">
              <FileText className="h-8 w-8 text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-500">Select a task to see its files</p>
            </div>
          ) : taskFiles.length === 0 ? (
            <div className="p-6 text-center">
              <FileText className="h-8 w-8 text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No files linked to this task</p>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {taskFiles.map(file => {
                const Icon = getFileIcon(file.name);
                const isSelected = file.id === selectedFileId;
                const ext = file.name.split(".").pop()?.toLowerCase() || "";
                const typeLabel = ext === "csv" ? "Data" : ext === "md" ? "Document" : ext === "py" ? "Python" : "File";
                return (
                  <button
                    key={file.id}
                    onClick={() => {
                      setSelectedFileId(file.id);
                      setWindows(prev => prev.map(w => w.id === "editor" ? { ...w, isMinimized: false, zIndex: topZ + 1 } : w));
                      setTopZ(prev => prev + 1);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${
                      isSelected
                        ? "bg-blue-500/10 ring-1 ring-blue-500/30"
                        : "hover:bg-[#1c2128]"
                    }`}
                  >
                    <Icon className={`h-5 w-5 shrink-0 ${getFileColor(file.name)}`} />
                    <div className="flex-1 text-left min-w-0">
                      <p className={`text-xs font-medium truncate ${isSelected ? "text-blue-300" : "text-slate-200"}`}>{file.name}</p>
                      <p className="text-[10px] text-slate-500">{typeLabel}</p>
                    </div>
                    <ArrowRight className={`h-3 w-3 shrink-0 ${isSelected ? "text-blue-400" : "text-slate-600"}`} />
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>
    ),
  };

  return (
    <AppLayout>
      <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden" style={{ background: "linear-gradient(135deg, #0a0e17 0%, #0d1525 30%, #0f1a2e 60%, #0a1628 100%)" }}>
        <div ref={desktopRef} className="flex-1 relative overflow-hidden">
          {/* Desktop Icons */}
          <div className="absolute top-4 right-4 flex flex-col gap-3 z-0">
            {[
              { id: "tasks" as WindowId, icon: <ListTodo className="h-8 w-8 text-emerald-400" />, label: "Tasks" },
              { id: "editor" as WindowId, icon: <Code2 className="h-8 w-8 text-orange-400" />, label: "Editor" },
              { id: "files" as WindowId, icon: <FileText className="h-8 w-8 text-blue-400" />, label: "Files" },
            ].map(item => (
              <button key={item.id} onDoubleClick={() => restoreWindow(item.id)} className="flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-white/5 transition-colors w-16">
                {item.icon}
                <span className="text-[10px] text-slate-400">{item.label}</span>
              </button>
            ))}
          </div>

          {/* Grid pattern */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: "radial-gradient(circle, #ffffff 1px, transparent 1px)", backgroundSize: "32px 32px" }} />

          {/* Windows */}
          {windows.map(win => (
            <OSWindow key={win.id} win={win} onFocus={() => focusWindow(win.id)} onMinimize={() => minimizeWindow(win.id)} onMaximize={() => maximizeWindow(win.id)} onClose={() => closeWindow(win.id)} onDragStart={(e) => handleDragStart(win.id, e)}>
              {windowContent[win.id]}
            </OSWindow>
          ))}
        </div>

        {/* Taskbar */}
        <div className="h-11 bg-[#0d1117]/95 backdrop-blur-xl border-t border-[#21262d] flex items-center px-3 gap-1 shrink-0 z-50">
          <Tooltip>
            <TooltipTrigger asChild>
              <button className="h-8 w-8 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 flex items-center justify-center transition-colors mr-1">
                <Grid3X3 className="h-4 w-4 text-blue-400" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top"><p className="text-xs">Applications</p></TooltipContent>
          </Tooltip>

          <div className="w-px h-6 bg-[#21262d] mx-1" />

          {windows.map(win => {
            const isActive = !win.isMinimized;
            return (
              <Tooltip key={win.id}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => win.isMinimized ? restoreWindow(win.id) : focusWindow(win.id)}
                    className={`h-8 px-3 rounded-lg flex items-center gap-2 text-xs transition-all relative ${
                      isActive ? "bg-[#1c2128] text-slate-200 ring-1 ring-[#30363d]" : "text-slate-500 hover:bg-[#161b22] hover:text-slate-300"
                    }`}
                  >
                    {win.icon}
                    <span className="hidden sm:inline">{win.title}</span>
                    {isActive && <div className="h-0.5 w-4 bg-blue-500 rounded-full absolute bottom-0.5 left-1/2 -translate-x-1/2" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top"><p className="text-xs">{win.title}</p></TooltipContent>
              </Tooltip>
            );
          })}

          <div className="flex-1" />

          <div className="flex items-center gap-3 text-slate-500">
            <Wifi className="h-3.5 w-3.5" />
            <Volume2 className="h-3.5 w-3.5" />
            <Battery className="h-3.5 w-3.5" />
            <div className="w-px h-4 bg-[#21262d]" />
            <div className="flex flex-col items-end">
              <span className="text-[11px] text-slate-300 font-medium leading-tight">{currentTime}</span>
              <span className="text-[9px] text-slate-500 leading-tight">{getDateString()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Review Result Dialog */}
      <Dialog open={showReviewDialog} onOpenChange={setShowReviewDialog}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {reviewResult?.status === "accepted" ? (
                <><CheckCircle className="h-5 w-5 text-green-400" /><span>Submission Accepted</span></>
              ) : (
                <><RotateCcw className="h-5 w-5 text-orange-400" /><span>Revisions Requested</span></>
              )}
            </DialogTitle>
          </DialogHeader>
          {reviewResult && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Correctness", score: reviewResult.correctness },
                  { label: "Structure", score: reviewResult.structure },
                  { label: "Reasoning", score: reviewResult.reasoning },
                  { label: "Completeness", score: reviewResult.completeness },
                  { label: "Professionalism", score: reviewResult.professionalism },
                  { label: "Overall", score: reviewResult.overallScore },
                ].map(item => (
                  <div key={item.label} className="bg-muted/30 rounded-lg p-2 text-center">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">{item.label}</p>
                    <p className={`text-lg font-bold ${item.score >= 3 ? "text-green-400" : item.score >= 2 ? "text-yellow-400" : "text-destructive"}`}>{item.score}/4</p>
                  </div>
                ))}
              </div>
              <div>
                <p className="text-xs font-medium text-foreground mb-1.5">Reviewer Feedback</p>
                <div className="bg-muted/30 rounded-lg p-3 text-sm text-foreground leading-relaxed">
                  <Streamdown>{reviewResult.feedback}</Streamdown>
                </div>
              </div>
              {reviewResult.dimensionFeedback && Object.keys(reviewResult.dimensionFeedback).some((k: string) => reviewResult.dimensionFeedback[k]) && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-foreground">Detailed Feedback</p>
                  {Object.entries(reviewResult.dimensionFeedback).map(([dim, fb]) => {
                    if (!fb) return null;
                    return (
                      <div key={dim} className="bg-muted/20 rounded-lg p-2.5">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5 capitalize">{dim}</p>
                        <p className="text-xs text-foreground leading-relaxed">{fb as string}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setShowReviewDialog(false)}>
              {reviewResult?.status === "accepted" ? "Great!" : "Back to Work"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
