import { useState, useRef, useEffect } from "react";
import {
  Search, Send, Mic, FileText, Phone, Tag, X, Plus,
  ChevronDown, Bot, CheckCircle2, MessageSquare,
  TrendingUp, ExternalLink, Headphones, ImageIcon,
  Building2, Mail
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { addNotification } from "@/lib/notifications";
import { useNavigate } from "react-router-dom";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  id: number;
  lead_id: number;
  role: "user" | "assistant" | "system";
  content: string;
  type: "text" | "audio" | "image" | "document";
  created_at: string;
  read: number;
  source: string;
  media_url?: string;
}

interface LeadInsights {
  demographics: string;
  interests: string[];
  painPoints: string[];
  needs: string[];
  opportunities: string[];
  buyingIntent: string;
  platformParams: { meta: string; google: string; linkedin: string };
}

interface Lead {
  id: number;
  name: string;
  company: string;
  channel: string;
  status: string;
  score: number;
  phone_number?: string;
  email?: string;
  human_mode: number;
  humanMode: boolean;
  tags: string[];
  created_at: string;
  updated_at?: string;
  insights: LeadInsights | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CHANNEL_COLORS: Record<string, string> = {
  WhatsApp: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  Instagram: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  Webchat: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  TikTok: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400",
  Facebook: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
};

const STATUS_COLORS: Record<string, string> = {
  Nuevo: "bg-blue-100 text-blue-700",
  Contactado: "bg-violet-100 text-violet-700",
  Calificado: "bg-yellow-100 text-yellow-700",
  "En Negociación": "bg-orange-100 text-orange-700",
  "Cerrado Ganado": "bg-green-100 text-green-700",
  "Cerrado Perdido": "bg-red-100 text-red-700",
};

const STATUSES = [
  "Nuevo",
  "Contactado",
  "Calificado",
  "En Negociación",
  "Cerrado Ganado",
  "Cerrado Perdido",
];

const CHANNELS = ["WhatsApp", "Instagram", "Webchat", "TikTok", "Facebook"];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function getScoreColor(score: number): string {
  if (score >= 80) return "bg-green-500";
  if (score >= 50) return "bg-yellow-500";
  return "bg-red-500";
}

function getScoreTextColor(score: number): string {
  if (score >= 80) return "text-green-600";
  if (score >= 50) return "text-yellow-600";
  return "text-red-600";
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  if (diff < 86400000) {
    return date.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  }
  if (diff < 604800000) {
    return date.toLocaleDateString("es", { weekday: "short" });
  }
  return date.toLocaleDateString("es", { day: "2-digit", month: "2-digit" });
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Chats() {
  const navigate = useNavigate();

  // Dark mode
  const [darkMode, setDarkMode] = useState(false);

  // Data
  const [leads, setLeads] = useState<Lead[]>([]);
  const [chatMessages, setChatMessages] = useState<Record<number, Message[]>>({});
  const [activeChatId, setActiveChatId] = useState<number | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [channelFilter, setChannelFilter] = useState("Todos");

  // Message input
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  // Right panel editing
  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showHeaderStatusDropdown, setShowHeaderStatusDropdown] = useState(false);
  const [statusHistory, setStatusHistory] = useState<{ id: number; old_status: string | null; new_status: string; changed_by: string; created_at: string }[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  const activeChat = leads.find((l) => l.id === activeChatId) || null;
  const activeMessages = activeChatId ? chatMessages[activeChatId] || [] : [];

  // Dark mode sync
  useEffect(() => {
    const syncTheme = () => {
      const isDark =
        localStorage.getItem("theme") === "dark" ||
        document.documentElement.classList.contains("dark");
      setDarkMode(isDark);
    };
    syncTheme();
    window.addEventListener("storage", syncTheme);
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      window.removeEventListener("storage", syncTheme);
      observer.disconnect();
    };
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages]);

  // Close dropdowns on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
        setShowStatusDropdown(false);
        setShowHeaderStatusDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Initial load
  useEffect(() => {
    const loadData = async () => {
      try {
        const leadsData = await api.getLeads();
        const msgsMap: Record<number, Message[]> = {};
        const leadsOnly = leadsData.map((lead: any) => {
          msgsMap[lead.id] = lead.messages || [];
          const { messages: _msgs, ...rest } = lead;
          return { ...rest, humanMode: !!rest.human_mode };
        });
        setLeads(leadsOnly);
        setChatMessages(msgsMap);
        if (leadsData.length > 0) setActiveChatId(leadsData[0].id);
      } catch (err) {
        console.error("Error loading leads:", err);
      }
    };
    loadData();
  }, []);

  // Poll leads list every 5 seconds
  useEffect(() => {
    const poll = setInterval(async () => {
      try {
        const leadsData = await api.getLeads();
        setLeads((prev) => {
          let changed = false;
          const merged = leadsData.map((lead: any) => {
            const { messages: _msgs, ...meta } = lead;
            const existing = prev.find((l) => l.id === lead.id);
            const normalized = { ...meta, humanMode: !!meta.human_mode };
            if (!existing) {
              changed = true;
              return normalized;
            }
            if (
              existing.status !== meta.status ||
              existing.score !== meta.score ||
              existing.human_mode !== meta.human_mode ||
              existing.name !== meta.name
            ) {
              changed = true;
              return { ...existing, ...normalized };
            }
            return existing;
          });
          if (!changed && merged.length === prev.length) return prev;
          return merged;
        });
      } catch {}
    }, 5000);
    return () => clearInterval(poll);
  }, []);

  // Load messages + status history when active chat changes
  useEffect(() => {
    if (!activeChatId) return;
    const load = async () => {
      try {
        const [msgs, hist] = await Promise.all([
          api.getMessages(activeChatId),
          fetch(`/api/leads/${activeChatId}/status-history`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
          }).then(r => r.json()).catch(() => []),
        ]);
        setChatMessages(prev => ({ ...prev, [activeChatId]: msgs }));
        setStatusHistory(Array.isArray(hist) ? hist : []);
      } catch {}
    };
    load();
  }, [activeChatId]);

  // Poll messages for active chat every 3 seconds
  useEffect(() => {
    if (!activeChatId) return;
    const poll = setInterval(async () => {
      try {
        const msgs = await api.getMessages(activeChatId);
        setChatMessages((prev) => {
          const existing = prev[activeChatId];
          if (existing && JSON.stringify(existing) === JSON.stringify(msgs)) return prev;
          return { ...prev, [activeChatId]: msgs };
        });
      } catch {}
    }, 3000);
    return () => clearInterval(poll);
  }, [activeChatId]);

  // ─── Filtered & sorted leads ───────────────────────────────────────────────

  const filteredLeads = leads
    .filter((lead) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        (lead.phone_number || "").includes(q) ||
        (lead.company || "").toLowerCase().includes(q);
      const matchesStatus = statusFilter === "Todos" || lead.status === statusFilter;
      const matchesChannel = channelFilter === "Todos" || lead.channel === channelFilter;
      return matchesSearch && matchesStatus && matchesChannel;
    })
    .sort((a, b) => {
      const msgsA = chatMessages[a.id] || [];
      const msgsB = chatMessages[b.id] || [];
      const lastA = msgsA[msgsA.length - 1]?.created_at || a.created_at;
      const lastB = msgsB[msgsB.length - 1]?.created_at || b.created_at;
      return new Date(lastB).getTime() - new Date(lastA).getTime();
    });

  // ─── Mutations ────────────────────────────────────────────────────────────

  const updateLead = async (id: number, updates: Partial<Lead & { tags?: string[] }>) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...updates } : l))
    );
    try {
      await api.updateLead(id, updates);
    } catch (err) {
      console.error("Error updating lead:", err);
    }
  };

  const toggleHumanMode = async () => {
    if (!activeChat) return;
    const newMode = !activeChat.humanMode;
    setLeads((prev) =>
      prev.map((l) =>
        l.id === activeChat.id
          ? { ...l, humanMode: newMode, human_mode: newMode ? 1 : 0 }
          : l
      )
    );
    try {
      await api.setHumanMode(activeChat.id, newMode);
    } catch (err) {
      console.error("Error toggling human mode:", err);
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || !activeChat) return;
    const content = inputValue.trim();
    setInputValue("");
    setIsTyping(true);
    try {
      const msg = await api.addMessage(activeChat.id, {
        role: "assistant",
        content,
        source: "human",
      } as any);
      setChatMessages((prev) => ({
        ...prev,
        [activeChat.id]: [...(prev[activeChat.id] || []), msg],
      }));
      // Try WhatsApp delivery (best-effort)
      try {
        await api.sendWhatsappOperatorMessage(activeChat.id, content);
      } catch {}
    } catch (err) {
      console.error("Error sending message:", err);
    } finally {
      setIsTyping(false);
    }
  };

  const handleStatusChange = (status: string) => {
    if (!activeChat) return;
    updateLead(activeChat.id, { status } as any);
    setShowStatusDropdown(false);
    setShowHeaderStatusDropdown(false);
    if (status === "Cerrado Ganado") {
      addNotification({
        type: "success",
        title: "¡Cierre registrado!",
        message: `${activeChat.name} marcado como Cerrado Ganado.`,
      });
    }
  };

  const handleAddTag = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const tag = newTagInput.trim();
    if (!tag || !activeChat || activeChat.tags.includes(tag)) return;
    updateLead(activeChat.id, { tags: [...activeChat.tags, tag] } as any);
    setNewTagInput("");
    setShowTagInput(false);
  };

  const handleRemoveTag = (tag: string) => {
    if (!activeChat) return;
    updateLead(activeChat.id, {
      tags: activeChat.tags.filter((t) => t !== tag),
    } as any);
  };

  // ─── Style shorthands ─────────────────────────────────────────────────────

  const dm = darkMode;
  const border = dm ? "border-slate-700/60" : "border-slate-200";
  const inputCls = cn(
    "w-full px-4 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-500/40",
    dm
      ? "bg-slate-700/60 border-slate-600 text-white placeholder-slate-400"
      : "bg-white border-slate-200 text-slate-900 placeholder-slate-400"
  );

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div
      className={cn(
        "flex h-[calc(100vh-5rem)] overflow-hidden rounded-xl border",
        border,
        dm ? "bg-slate-900 text-white" : "bg-white text-slate-900"
      )}
    >
      {/* ── LEFT PANEL ─────────────────────────────────────────────────────── */}
      <div className={cn("w-80 flex flex-col border-r shrink-0", border)}>
        {/* Search bar */}
        <div className={cn("p-3 border-b", border)}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar nombre, número..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                "w-full pl-9 pr-3 py-2 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500/40",
                dm
                  ? "bg-slate-800 border-slate-600 text-white placeholder-slate-400"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400"
              )}
            />
          </div>
        </div>

        {/* Status filter chips */}
        <div className={cn("px-3 py-2 border-b flex gap-1 overflow-x-auto", border)}>
          {["Todos", "Nuevo", "Calificado", "En Negociación", "Cerrado Ganado", "Cerrado Perdido"].map(
            (s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "px-2.5 py-1 text-xs rounded-full whitespace-nowrap border transition-colors",
                  statusFilter === s
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : dm
                    ? "border-slate-600 text-slate-400 hover:border-slate-500"
                    : "border-slate-200 text-slate-500 hover:border-slate-300"
                )}
              >
                {s === "Cerrado Ganado"
                  ? "C. Ganado"
                  : s === "Cerrado Perdido"
                  ? "C. Perdido"
                  : s === "En Negociación"
                  ? "Negociación"
                  : s}
              </button>
            )
          )}
        </div>

        {/* Channel filter chips */}
        <div className={cn("px-3 py-2 border-b flex gap-1 overflow-x-auto", border)}>
          {["Todos", ...CHANNELS].map((c) => (
            <button
              key={c}
              onClick={() => setChannelFilter(c)}
              className={cn(
                "px-2.5 py-1 text-xs rounded-full whitespace-nowrap border transition-colors",
                channelFilter === c
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : dm
                  ? "border-slate-600 text-slate-400"
                  : "border-slate-200 text-slate-500"
              )}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Leads list */}
        <div className="flex-1 overflow-y-auto">
          {filteredLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2">
              <MessageSquare
                className={cn("w-10 h-10", dm ? "text-slate-600" : "text-slate-300")}
              />
              <p className={cn("text-sm", dm ? "text-slate-500" : "text-slate-400")}>
                Sin conversaciones
              </p>
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const msgs = chatMessages[lead.id] || [];
              const lastMsg = msgs[msgs.length - 1];
              const isActive = lead.id === activeChatId;
              const unread = msgs.filter((m) => m.role === "user" && !m.read).length;

              return (
                <button
                  key={lead.id}
                  onClick={() => setActiveChatId(lead.id)}
                  className={cn(
                    "w-full text-left px-4 py-3 flex gap-3 border-b transition-colors",
                    border,
                    isActive
                      ? dm
                        ? "bg-indigo-900/30"
                        : "bg-indigo-50"
                      : dm
                      ? "hover:bg-slate-800/40"
                      : "hover:bg-slate-50"
                  )}
                >
                  {/* Avatar */}
                  <div
                    className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0",
                      isActive
                        ? "bg-indigo-600 text-white"
                        : dm
                        ? "bg-slate-700 text-slate-300"
                        : "bg-slate-200 text-slate-600"
                    )}
                  >
                    {getInitials(lead.name)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "text-sm font-semibold truncate",
                          dm ? "text-white" : "text-slate-900"
                        )}
                      >
                        {lead.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {lastMsg && (
                          <span
                            className={cn(
                              "text-xs",
                              dm ? "text-slate-500" : "text-slate-400"
                            )}
                          >
                            {formatTime(lastMsg.created_at)}
                          </span>
                        )}
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 bg-indigo-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={cn(
                          "text-[10px] px-1.5 py-0.5 rounded-full font-semibold",
                          CHANNEL_COLORS[lead.channel] ||
                            "bg-slate-100 text-slate-600"
                        )}
                      >
                        {lead.channel}
                      </span>
                      {lead.humanMode && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">
                          Humano
                        </span>
                      )}
                    </div>

                    <p
                      className={cn(
                        "text-xs truncate mt-0.5",
                        dm ? "text-slate-500" : "text-slate-400"
                      )}
                    >
                      {lastMsg?.type === "audio"
                        ? "🎤 Nota de voz"
                        : lastMsg?.type === "image"
                        ? "🖼 Imagen"
                        : lastMsg?.type === "document"
                        ? "📄 Documento"
                        : lastMsg?.content || "Sin mensajes"}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ── CENTER PANEL ───────────────────────────────────────────────────── */}
      {!activeChat ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <MessageSquare
            className={cn("w-16 h-16", dm ? "text-slate-700" : "text-slate-200")}
          />
          <p className={cn("text-lg font-medium", dm ? "text-slate-400" : "text-slate-500")}>
            Selecciona una conversación
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div
            className={cn(
              "px-4 py-3 border-b flex items-center justify-between gap-3",
              border,
              dm ? "bg-slate-800/30" : "bg-white"
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
                {getInitials(activeChat.name)}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-semibold text-sm truncate",
                    dm ? "text-white" : "text-slate-900"
                  )}
                >
                  {activeChat.name}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className={cn(
                      "text-[10px] px-1.5 py-0.5 rounded-full font-semibold",
                      CHANNEL_COLORS[activeChat.channel] || "bg-slate-100 text-slate-600"
                    )}
                  >
                    {activeChat.channel}
                  </span>
                  {activeChat.phone_number && (
                    <span
                      className={cn(
                        "text-xs",
                        dm ? "text-slate-400" : "text-slate-500"
                      )}
                    >
                      {activeChat.phone_number}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0" ref={statusDropdownRef}>
              {/* Status dropdown */}
              <div className="relative">
                <button
                  onClick={() => setShowHeaderStatusDropdown(!showHeaderStatusDropdown)}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border-transparent transition-colors",
                    STATUS_COLORS[activeChat.status] || "bg-slate-100 text-slate-600"
                  )}
                >
                  {activeChat.status}
                  <ChevronDown className="w-3 h-3" />
                </button>
                {showHeaderStatusDropdown && (
                  <div
                    className={cn(
                      "absolute right-0 top-full mt-1 w-44 rounded-xl border shadow-xl z-20",
                      dm ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
                    )}
                  >
                    {STATUSES.map((s) => (
                      <button
                        key={s}
                        onClick={() => handleStatusChange(s)}
                        className={cn(
                          "w-full text-left px-3 py-2 text-xs transition-colors first:rounded-t-xl last:rounded-b-xl",
                          dm
                            ? "text-slate-300 hover:bg-slate-700"
                            : "text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Score badge */}
              <span
                className={cn(
                  "text-xs font-bold px-2 py-1 rounded-lg",
                  activeChat.score >= 80
                    ? "bg-green-100 text-green-700"
                    : activeChat.score >= 50
                    ? "bg-yellow-100 text-yellow-700"
                    : "bg-red-100 text-red-700"
                )}
              >
                {activeChat.score}pts
              </span>
            </div>
          </div>

          {/* Messages area */}
          <div
            className={cn(
              "flex-1 overflow-y-auto p-4 space-y-3",
              dm ? "bg-slate-900/50" : "bg-slate-50/50"
            )}
          >
            {activeMessages.length === 0 && (
              <div className="flex justify-center pt-8">
                <p className={cn("text-sm", dm ? "text-slate-600" : "text-slate-400")}>
                  Sin mensajes aún
                </p>
              </div>
            )}

            {activeMessages.map((msg) => {
              if (msg.role === "system") {
                return (
                  <div key={msg.id} className="flex justify-center">
                    <span
                      className={cn(
                        "text-xs px-3 py-1 rounded-full",
                        dm ? "bg-slate-700/60 text-slate-400" : "bg-slate-200 text-slate-500"
                      )}
                    >
                      {msg.content}
                    </span>
                  </div>
                );
              }

              const isUser = msg.role === "user";

              return (
                <div
                  key={msg.id}
                  className={cn("flex", isUser ? "justify-start" : "justify-end")}
                >
                  <div
                    className={cn(
                      "max-w-[75%] rounded-2xl px-4 py-2.5 shadow-sm",
                      isUser
                        ? dm
                          ? "bg-slate-700 text-white rounded-tl-sm"
                          : "bg-white text-slate-900 rounded-tl-sm shadow-md"
                        : "bg-indigo-600 text-white rounded-tr-sm"
                    )}
                  >
                    {/* Audio message */}
                    {msg.type === "audio" ? (
                      <div>
                        <div className="flex items-center gap-2 mb-1 opacity-70">
                          <Mic className="w-3.5 h-3.5" />
                          <span className="text-[10px] font-semibold uppercase tracking-wide">
                            Nota de voz transcrita
                          </span>
                        </div>
                        <p className="text-sm italic leading-relaxed">{msg.content}</p>
                      </div>
                    ) : msg.type === "image" ? (
                      /* Image message */
                      <div>
                        <div
                          className={cn(
                            "w-48 h-32 rounded-lg flex items-center justify-center mb-2",
                            dm ? "bg-slate-600" : "bg-slate-100"
                          )}
                        >
                          <ImageIcon className="w-8 h-8 opacity-30" />
                        </div>
                        {msg.content && (
                          <p className="text-sm">{msg.content}</p>
                        )}
                      </div>
                    ) : msg.type === "document" ? (
                      /* Document message */
                      <div className="flex items-center gap-2">
                        <FileText className="w-5 h-5 opacity-70 shrink-0" />
                        <p className="text-sm">{msg.content}</p>
                      </div>
                    ) : (
                      /* Text message */
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    )}

                    <p
                      className={cn(
                        "text-[10px] mt-1 opacity-60",
                        isUser ? "" : "text-right"
                      )}
                    >
                      {formatTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {isTyping && (
              <div className="flex justify-end">
                <div className="bg-indigo-600 rounded-2xl rounded-tr-sm px-4 py-3">
                  <div className="flex gap-1 items-center">
                    <span
                      className="w-1.5 h-1.5 bg-white/70 rounded-full animate-bounce"
                      style={{ animationDelay: "0ms" }}
                    />
                    <span
                      className="w-1.5 h-1.5 bg-white/70 rounded-full animate-bounce"
                      style={{ animationDelay: "150ms" }}
                    />
                    <span
                      className="w-1.5 h-1.5 bg-white/70 rounded-full animate-bounce"
                      style={{ animationDelay: "300ms" }}
                    />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input bar */}
          <div className={cn("p-3 border-t", border, dm ? "bg-slate-800/30" : "bg-white")}>
            {/* Human mode toggle */}
            <div className="flex items-center justify-between mb-2">
              <span className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                {activeChat.humanMode
                  ? "🟡 Modo Humano activo — IA pausada"
                  : "🤖 IA respondiendo automáticamente"}
              </span>
              <button
                onClick={toggleHumanMode}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors",
                  activeChat.humanMode
                    ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                    : dm
                    ? "bg-slate-700 text-slate-300 border-slate-600 hover:bg-slate-600"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                )}
              >
                {activeChat.humanMode ? (
                  <Headphones className="w-3 h-3" />
                ) : (
                  <Bot className="w-3 h-3" />
                )}
                {activeChat.humanMode ? "Modo Humano" : "IA activa"}
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && !e.shiftKey && handleSend()
                }
                placeholder={
                  activeChat.humanMode
                    ? "Escribe tu respuesta..."
                    : "IA activa — escribe para enviar mensaje manual"
                }
                className={inputCls}
              />
              <button
                onClick={handleSend}
                disabled={!inputValue.trim()}
                className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── RIGHT PANEL ────────────────────────────────────────────────────── */}
      {activeChat && (
        <div
          className={cn(
            "w-72 flex flex-col border-l overflow-y-auto shrink-0",
            border,
            dm ? "bg-slate-800/20" : "bg-slate-50/50"
          )}
        >
          {/* Profile header */}
          <div className={cn("p-4 border-b", border)}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-base shrink-0">
                {getInitials(activeChat.name)}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-semibold truncate",
                    dm ? "text-white" : "text-slate-900"
                  )}
                >
                  {activeChat.name}
                </p>
                <p
                  className={cn(
                    "text-xs truncate",
                    dm ? "text-slate-400" : "text-slate-500"
                  )}
                >
                  {activeChat.company || "Sin empresa"}
                </p>
              </div>
            </div>

            {/* Score bar */}
            <div className="mb-4">
              <div className="flex justify-between items-center mb-1.5">
                <span
                  className={cn(
                    "text-xs font-semibold",
                    dm ? "text-slate-400" : "text-slate-500"
                  )}
                >
                  Score de lead
                </span>
                <span
                  className={cn(
                    "text-sm font-bold",
                    getScoreTextColor(activeChat.score)
                  )}
                >
                  {activeChat.score}/100
                </span>
              </div>
              <div
                className={cn(
                  "w-full h-2 rounded-full",
                  dm ? "bg-slate-700" : "bg-slate-200"
                )}
              >
                <div
                  className={cn(
                    "h-2 rounded-full transition-all duration-300",
                    getScoreColor(activeChat.score)
                  )}
                  style={{ width: `${activeChat.score}%` }}
                />
              </div>
            </div>

            {/* Info */}
            <div className="space-y-2">
              {activeChat.phone_number && (
                <div className="flex items-center gap-2">
                  <Phone
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      dm ? "text-slate-400" : "text-slate-400"
                    )}
                  />
                  <span
                    className={cn(
                      "text-xs",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    {activeChat.phone_number}
                  </span>
                </div>
              )}
              {activeChat.email && (
                <div className="flex items-center gap-2">
                  <Mail
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      dm ? "text-slate-400" : "text-slate-400"
                    )}
                  />
                  <span
                    className={cn(
                      "text-xs truncate",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    {activeChat.email}
                  </span>
                </div>
              )}
              {activeChat.company && (
                <div className="flex items-center gap-2">
                  <Building2
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      dm ? "text-slate-400" : "text-slate-400"
                    )}
                  />
                  <span
                    className={cn(
                      "text-xs truncate",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    {activeChat.company}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Status selector */}
          <div className={cn("p-4 border-b", border)}>
            <p
              className={cn(
                "text-xs font-semibold uppercase tracking-wider mb-2",
                dm ? "text-slate-400" : "text-slate-500"
              )}
            >
              Estado
            </p>
            <div className="relative" ref={statusDropdownRef}>
              <button
                onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-2 rounded-lg border text-sm font-semibold transition-colors",
                  STATUS_COLORS[activeChat.status] || "bg-slate-100 text-slate-600",
                  dm ? "border-slate-600" : "border-transparent"
                )}
              >
                {activeChat.status}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showStatusDropdown && (
                <div
                  className={cn(
                    "absolute left-0 top-full mt-1 w-full rounded-xl border shadow-xl z-20",
                    dm ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200"
                  )}
                >
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleStatusChange(s)}
                      className={cn(
                        "w-full text-left px-3 py-2 text-xs transition-colors first:rounded-t-xl last:rounded-b-xl",
                        dm
                          ? "text-slate-300 hover:bg-slate-700"
                          : "text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tags */}
          <div className={cn("p-4 border-b", border)}>
            <p
              className={cn(
                "text-xs font-semibold uppercase tracking-wider mb-2",
                dm ? "text-slate-400" : "text-slate-500"
              )}
            >
              Etiquetas
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeChat.tags.map((tag) => (
                <span
                  key={tag}
                  className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded-full text-xs",
                    dm
                      ? "bg-slate-700 text-slate-300"
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  <Tag className="w-2.5 h-2.5 opacity-60" />
                  {tag}
                  <button
                    onClick={() => handleRemoveTag(tag)}
                    className="hover:text-red-500 transition-colors ml-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {showTagInput ? (
                <form onSubmit={handleAddTag} className="flex gap-1">
                  <input
                    autoFocus
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    placeholder="Nueva etiqueta"
                    className={cn(
                      "text-xs px-2 py-0.5 rounded-full border w-24 focus:outline-none",
                      dm
                        ? "bg-slate-700 border-slate-500 text-white"
                        : "bg-white border-slate-300 text-slate-900"
                    )}
                    onBlur={() => {
                      if (!newTagInput) setShowTagInput(false);
                    }}
                  />
                  <button type="submit">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  </button>
                </form>
              ) : (
                <button
                  onClick={() => setShowTagInput(true)}
                  className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border border-dashed transition-colors",
                    dm
                      ? "border-slate-600 text-slate-500 hover:border-indigo-500 hover:text-indigo-400"
                      : "border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500"
                  )}
                >
                  <Plus className="w-3 h-3" />
                  Agregar
                </button>
              )}
            </div>
          </div>

          {/* AI Insights */}
          {activeChat.insights && (
            <div className={cn("p-4 border-b", border)}>
              <p
                className={cn(
                  "text-xs font-semibold uppercase tracking-wider mb-3",
                  dm ? "text-slate-400" : "text-slate-500"
                )}
              >
                Insights de IA
              </p>

              {activeChat.insights.demographics &&
                activeChat.insights.demographics !== "Sin datos suficientes" && (
                  <div className="mb-3">
                    <p
                      className={cn(
                        "text-xs font-semibold mb-1",
                        dm ? "text-slate-300" : "text-slate-600"
                      )}
                    >
                      Demografía
                    </p>
                    <p className={cn("text-xs leading-relaxed", dm ? "text-slate-400" : "text-slate-500")}>
                      {activeChat.insights.demographics}
                    </p>
                  </div>
                )}

              {activeChat.insights.buyingIntent &&
                activeChat.insights.buyingIntent !== "Desconocida" && (
                  <div className="mb-3">
                    <p
                      className={cn(
                        "text-xs font-semibold mb-1",
                        dm ? "text-slate-300" : "text-slate-600"
                      )}
                    >
                      Intención de compra
                    </p>
                    <span
                      className={cn(
                        "text-xs px-2 py-0.5 rounded-full font-semibold",
                        activeChat.insights.buyingIntent.toLowerCase().includes("alta")
                          ? "bg-green-100 text-green-700"
                          : activeChat.insights.buyingIntent.toLowerCase().includes("media")
                          ? "bg-yellow-100 text-yellow-700"
                          : "bg-red-100 text-red-700"
                      )}
                    >
                      {activeChat.insights.buyingIntent}
                    </span>
                  </div>
                )}

              {activeChat.insights.painPoints?.length > 0 && (
                <div className="mb-3">
                  <p
                    className={cn(
                      "text-xs font-semibold mb-1.5",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    Puntos de dolor
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {activeChat.insights.painPoints.map((p, i) => (
                      <span
                        key={i}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-red-50 text-red-600"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeChat.insights.needs?.length > 0 && (
                <div className="mb-3">
                  <p
                    className={cn(
                      "text-xs font-semibold mb-1.5",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    Necesidades
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {activeChat.insights.needs.map((n, i) => (
                      <span
                        key={i}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-600"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeChat.insights.opportunities?.length > 0 && (
                <div>
                  <p
                    className={cn(
                      "text-xs font-semibold mb-1.5",
                      dm ? "text-slate-300" : "text-slate-600"
                    )}
                  >
                    Oportunidades
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {activeChat.insights.opportunities.map((o, i) => (
                      <span
                        key={i}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-600"
                      >
                        {o}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Status History */}
          {statusHistory.length > 0 && (
            <div className={cn("p-4 border-b", border)}>
              <p className={cn("text-xs font-semibold uppercase tracking-wider mb-3", dm ? "text-slate-400" : "text-slate-500")}>
                Historial de Estado
              </p>
              <div className="space-y-2">
                {statusHistory.map((h) => (
                  <div key={h.id} className="flex items-start gap-2">
                    <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", h.changed_by === 'ai' ? "bg-indigo-500" : "bg-amber-500")} />
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-xs", dm ? "text-slate-300" : "text-slate-700")}>
                        {h.old_status ? (
                          <><span className="opacity-60">{h.old_status}</span> → <strong>{h.new_status}</strong></>
                        ) : (
                          <strong>{h.new_status}</strong>
                        )}
                      </p>
                      <p className={cn("text-[10px]", dm ? "text-slate-500" : "text-slate-400")}>
                        {h.changed_by === 'ai' ? '🤖 IA' : '👤 Agente'} · {new Date(h.created_at).toLocaleDateString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="p-4 space-y-2">
            <button
              onClick={() => navigate("/pipeline")}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors text-sm font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              Ver en Pipeline
            </button>
            <button
              onClick={() =>
                updateLead(activeChat.id, {
                  score: Math.min(100, activeChat.score + 10),
                } as any)
              }
              className={cn(
                "w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border transition-colors text-sm font-semibold",
                dm
                  ? "border-slate-600 text-slate-300 hover:bg-slate-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              <TrendingUp className="w-4 h-4" />
              Aumentar Score +10
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
