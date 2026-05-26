import React, { useState, useEffect, useRef, FormEvent, useCallback } from "react";
import {
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Shield,
  Activity,
  Cpu,
  Globe,
  RefreshCw,
  AlertTriangle,
  Check,
  CheckCheck,
  User,
  Clock,
  ArrowUpRight,
  ArrowLeft,
  Ban,
  BookOpen,
  Sparkles,
  Download,
  LayoutDashboard,
  Play,
  Send,
  Terminal,
  Users,
  Sliders,
  UserPlus,
  X,
  FileText,
  HelpCircle,
  ThumbsUp,
  Award
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Conversation, Message, AppConfig, SystemLog, ResolvedTicket } from "./types";

const TAG_COLORS: Record<string, string> = {
  urgent: "bg-red-500/20 text-red-400 border-red-500/30",
  refund: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  payment: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  bug: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30",
  "account issue": "bg-cyan-500/20 text-cyan-400 border-cyan-500/30",
  abuse: "bg-rose-500/20 text-rose-400 border-rose-500/30",
  spam: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
  scam: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  "VIP customer": "bg-yellow-500/20 text-yellow-500 border-yellow-500/30"
};

export default function App() {
  // Navigation & States
  const [activeTab, setActiveTab] = useState<"onboarding" | "monitoring" | "conversations" | "pipeline" | "diagnostics">("monitoring");
  const [conversations, setConversations] = useState<Record<string, Conversation>>({});
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [metrics, setMetrics] = useState({
    totalCustomers: 0,
    activeHandovers: 0,
    totalMessages: 0,
    pendingCount: 0,
    onlineAgentsCount: 0,
    resolvedTicketsCount: 0,
    averageCsat: 4.8
  });
  const [config, setConfig] = useState<Partial<AppConfig>>({
    geminiConnected: false,
    telegramConnected: false,
    telegramBotTokenMasked: "",
    agentChatIds: "",
    telegramChatId: "",
    agentStatus: "online",
    handoverActive: false,
    personalityMode: "Professional",
    geminiKeys: [],
    agents: [],
    bannedUsers: [],
    aiMemoryTags: {},
    activeAiProvider: "gemini",
    aiPriorityOrder: ["gemini", "groq", "openrouter", "deepseek", "huggingface", "ollama"],
    aiProviders: {
      gemini: { keys: [""], model: "gemini-3.5-flash" },
      groq: { apiKey: "", model: "llama-3.3-70b-versatile" },
      openrouter: { apiKey: "", model: "meta-llama/llama-3-8b-instruct:free" },
      deepseek: { apiKey: "", model: "deepseek-chat" },
      ollama: { endpoint: "http://localhost:11434", model: "llama3" },
      huggingface: { apiKey: "", model: "meta-llama/Meta-Llama-3-8B-Instruct" }
    },
    aiProviderStatuses: {},
    autoFailoverEnabled: true
  });

  const [resolvedTickets, setResolvedTickets] = useState<ResolvedTicket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");

  // Input bindings
  const [replyText, setReplyText] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [filterSearch, setFilterSearch] = useState("");

  // Simulator controls
  const [simChatId, setSimChatId] = useState("12345678");
  const [simName, setSimName] = useState("John Doe");
  const [simText, setSimText] = useState("");
  const [isSimulating, setIsSimulating] = useState(false);

  // Suggested quick replies
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  // Setup Wizard / Onboarding state
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardToken, setWizardToken] = useState("");
  const [wizardChatId, setWizardChatId] = useState("");
  const [wizardGeminiKeys, setWizardGeminiKeys] = useState<string[]>([""]);
  const [wizardAgents, setWizardAgents] = useState<{ id: string; name: string; status: "online" | "offline" }[]>([
    { id: "4488339", name: "Super Admin", status: "online" }
  ]);
  const [wizardPersonality, setWizardPersonality] = useState<string>("Professional");
  const [wizardErrorMessage, setWizardErrorMessage] = useState("");

  // Dynamic Support Agents manager rows in Dashboard Monitoring segment
  const [dashboardAgentId, setDashboardAgentId] = useState("");
  const [dashboardAgentName, setDashboardAgentName] = useState("");
  const [dashboardAgentAdding, setDashboardAgentAdding] = useState(false);

  // V3.01 Multi-AI Control states
  const [editingProvider, setEditingProvider] = useState<string>("gemini");
  const [localAiProviders, setLocalAiProviders] = useState<any>(null);
  const [localPriorityOrder, setLocalPriorityOrder] = useState<string[]>([]);
  const [isTestingProviders, setIsTestingProviders] = useState(false);
  const [testResultFeedback, setTestResultFeedback] = useState("");
  const [isSavingAiConfig, setIsSavingAiConfig] = useState(false);
  const [aiSuccessMessage, setAiSuccessMessage] = useState("");
  const [aiErrorMessage, setAiErrorMessage] = useState("");

  // Typing states from WS
  const [typingStatus, setTypingStatus] = useState<Record<string, { agent: boolean; customer: boolean }>>({});
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isRunningSelfTest, setIsRunningSelfTest] = useState(false);
  const [selfTestFeedback, setSelfTestFeedback] = useState("");

  const socketRef = useRef<WebSocket | null>(null);
  const lastSentAgentTypingRef = useRef(false);
  const lastSentCustomerTypingRef = useRef(false);
  const agentTypingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const customerTypingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // WebSocket support
  const sendWebSocketMessage = useCallback((payload: any) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const initWebSocket = useCallback(() => {
    // Determine dynamic websocket secure protocol structure
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsUrl = `${proto}//${host}/`;

    console.log(`[WebSocket] Activating support hub tunnel pipeline via: ${wsUrl}`);
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "typing_init") {
          const map: Record<string, { agent: boolean; customer: boolean }> = {};
          payload.states.forEach((s: any) => {
            map[s.customerChatId] = { agent: s.agent, customer: s.customer };
          });
          setTypingStatus(map);
        } else if (payload.type === "typing_broadcast") {
          const { customerChatId, sender, isTyping } = payload;
          setTypingStatus((prev) => {
            const next = { ...prev };
            if (!next[customerChatId]) {
              next[customerChatId] = { agent: false, customer: false };
            }
            if (sender === "agent") next[customerChatId].agent = isTyping;
            else next[customerChatId].customer = isTyping;
            return next;
          });
        } else if (payload.type === "state_update_broadcast") {
          // Live hot update - trigger state refresh inside dashboard instantly
          fetchState(true);
        }
      } catch (err) {
        console.error("Failed to digest raw WebSocket message payload", err);
      }
    };

    ws.onclose = () => {
      console.warn("[WebSocket] Lost dashboard tunnel. Retrying auto-reconnection in 3s...");
      setTimeout(() => initWebSocket(), 3000);
    };

    ws.onerror = (err) => {
      console.error("[WebSocket] Live channel error caught:", err);
    };
  }, []);

  // Fetch state parameters
  const fetchState = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch("/api/dashboard/state");
      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          console.warn("[Dashboard] Expected JSON but received HTML/Plaintext. Server might be restarting or rebuilding:", contentType);
          return;
        }
        const data = await res.json();
        setConversations(data.conversations || {});
        setLogs(data.logs || []);
        setMetrics(data.metrics || {
          totalCustomers: 0,
          activeHandovers: 0,
          totalMessages: 0,
          pendingCount: 0,
          onlineAgentsCount: 0,
          resolvedTicketsCount: 0,
          averageCsat: 4.8
        });
        const incomingConf = data.config || {};
        setConfig(incomingConf);
        if (incomingConf.aiProviders) {
          setLocalAiProviders((prev: any) => {
            // Only update if not already set or we want fresh sweep
            return JSON.parse(JSON.stringify(incomingConf.aiProviders));
          });
        }
        if (incomingConf.aiPriorityOrder) {
          setLocalPriorityOrder([...incomingConf.aiPriorityOrder]);
        }
        setResolvedTickets(data.resolvedTickets || []);

        const customerIds = Object.keys(data.conversations || {});
        if (customerIds.length > 0 && !selectedCustomerId) {
          setSelectedCustomerId(customerIds[0]);
        }
      }
    } catch (err) {
      console.error("Failed to query API state:", err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchState();
    initWebSocket();
    
    // Auto refresh telemetry indices softly every 3 seconds for persistent polling updates safely
    const poller = setInterval(() => {
      fetchState(true);
    }, 3000);

    return () => {
      clearInterval(poller);
      if (socketRef.current) socketRef.current.close();
    };
  }, []);

  // Dynamic Routing auto-detection: If not configured, force "onboarding" display tab!
  useEffect(() => {
    if (config && !config.telegramConnected && !isLoading) {
      setActiveTab("onboarding");
    }
  }, [config?.telegramConnected, isLoading]);

  // Loaders for agent suggestions in real-time
  const loadSuggestions = useCallback(async (customerId: string) => {
    if (!customerId) return;
    setSuggestionsLoading(true);
    try {
      const resp = await fetch("/api/chat/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId })
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && Array.isArray(data.suggestions)) {
          setSuggestions(data.suggestions);
        }
      }
    } catch (err) {
      console.error("Failed to load smart replies suggestions:", err);
    } finally {
      setSuggestionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCustomerId) {
      loadSuggestions(selectedCustomerId);
    }
  }, [selectedCustomerId, conversations[selectedCustomerId]?.messages?.length]);

  // Handle typing state declarations for agents
  const handleReplyChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setReplyText(val);

    if (val.trim().length > 0) {
      if (!lastSentAgentTypingRef.current) {
        lastSentAgentTypingRef.current = true;
        sendWebSocketMessage({
          type: "typing",
          sender: "agent",
          customerChatId: selectedCustomerId,
          isTyping: true
        });
      }
      if (agentTypingTimeoutRef.current) clearTimeout(agentTypingTimeoutRef.current);
      agentTypingTimeoutRef.current = setTimeout(() => {
        lastSentAgentTypingRef.current = false;
        sendWebSocketMessage({
          type: "typing",
          sender: "agent",
          customerChatId: selectedCustomerId,
          isTyping: false
        });
      }, 1500);
    } else {
      if (lastSentAgentTypingRef.current) {
        lastSentAgentTypingRef.current = false;
        sendWebSocketMessage({
          type: "typing",
          sender: "agent",
          customerChatId: selectedCustomerId,
          isTyping: false
        });
      }
    }
  };

  // Submit actual agent replies to Telegram api
  const handleSendAgentReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId || !replyText.trim() || isSendingReply) return;

    setIsSendingReply(true);
    try {
      const response = await fetch("/api/chat/agent-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerChatId: selectedCustomerId,
          text: replyText.trim()
        })
      });

      if (response.ok) {
        setReplyText("");
        if (agentTypingTimeoutRef.current) clearTimeout(agentTypingTimeoutRef.current);
        lastSentAgentTypingRef.current = false;
        sendWebSocketMessage({
          type: "typing",
          sender: "agent",
          customerChatId: selectedCustomerId,
          isTyping: false
        });
        fetchState(true);
      }
    } catch (error) {
      console.error("Failed to post agent reply:", error);
    } finally {
      setIsSendingReply(false);
    }
  };

  // Handover state toggle trigger
  const toggleHandoverManual = async (customerId: string, toggleOn: boolean) => {
    const route = toggleOn ? "/api/chat/handover" : "/api/chat/resume";
    try {
      const res = await fetch(route, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId })
      });
      if (res.ok) {
        fetchState(true);
      }
    } catch (err) {
      console.error("Action error:", err);
    }
  };

  // Post new priority level and logs immediately
  const handleSetPriority = async (customerId: string, nextLevel: "urgent" | "normal" | "muted") => {
    try {
      const res = await fetch("/api/chat/priority", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId, priority: nextLevel })
      });
      if (res.ok) {
        fetchState(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Record custom notes content persistently
  const handleSaveNotes = async (customerId: string, noteVal: string) => {
    try {
      await fetch("/api/chat/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId, notes: noteVal })
      });
      fetchState(true);
    } catch (e) {
       console.error("Failed to persistent write notes:", e);
    }
  };

  // Assign agent lock manually
  const handleAssignAgent = async (customerId: string, agentId: string) => {
    try {
      await fetch("/api/chat/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId, agentId })
      });
      fetchState(true);
    } catch (e) {
      console.error("Assignment issue:", e);
    }
  };

  // Persistent banning
  const handleSetBanStatus = async (customerId: string, status: boolean) => {
    try {
      await fetch("/api/users/ban", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId, banned: status })
      });
      fetchState(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Force close tickets + Run automatic AI Learning & CSAT rating
  const handleCloseTicket = async (customerId: string) => {
    if (!window.confirm("Mark conversation resolved? This auto-archives the chats and launches the Gemini AI context training.")) return;
    try {
      const res = await fetch("/api/chat/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerChatId: customerId })
      });
      if (res.ok) {
        fetchState();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Onboarding Wizard Config Save
  const handleSaveWizard = async () => {
    if (!wizardToken.trim()) {
      setWizardErrorMessage("Please input your Telegram Bot API Token to boot credentials.");
      return;
    }
    const filteredKeys = wizardGeminiKeys.filter(k => k && k.trim());
    if (filteredKeys.length === 0) {
      setWizardErrorMessage("At least one active Gemini API Key required to run cognitive responders.");
      return;
    }

    setWizardErrorMessage("");
    setIsLoading(true);

    try {
      // Connect bot and keys jointly via config update route
      const res = await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: wizardToken.trim(),
          chatId: wizardChatId.trim(),
          geminiKeys: filteredKeys,
          agents: wizardAgents,
          personalityMode: wizardPersonality
        })
      });

      if (res.ok) {
        // Trigger verification connect endpoint to load the bot loop into container
        const connRes = await fetch("/api/telegram/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: wizardToken.trim(),
            chatId: wizardChatId.trim()
          })
        });

        if (connRes.ok) {
          await fetchState();
          setActiveTab("monitoring");
        } else {
          setWizardErrorMessage("Telegram connect failed. Please check bot token legitimacy on BotFather.");
        }
      } else {
        setWizardErrorMessage("Failed to write persistence configuration to backend datastore.");
      }
    } catch (err: any) {
      setWizardErrorMessage(`Onboarding network interruption: ${err.message || err}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Add agent persistently from dashboard row
  const handleDashboardAddAgent = async () => {
    if (!dashboardAgentId.trim() || !dashboardAgentName.trim()) return;
    const cleanId = dashboardAgentId.trim();
    const cleanName = dashboardAgentName.trim();

    const currentAgents = config.agents || [];
    if (currentAgents.some((a: any) => String(a.id) === cleanId)) {
      alert("This Agent ID is already registered in roster.");
      return;
    }

    const updated = [...currentAgents, { id: cleanId, name: cleanName, status: "online" }];
    
    try {
      const res = await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agents: updated })
      });
      if (res.ok) {
        setDashboardAgentId("");
        setDashboardAgentName("");
        setDashboardAgentAdding(false);
        fetchState(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Delete agent from dashboard
  const handleDashboardRemoveAgent = async (id: string) => {
    const currentAgents = config.agents || [];
    const updated = currentAgents.filter((a: any) => String(a.id) !== String(id));
    try {
      const res = await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agents: updated })
      });
      if (res.ok) {
        fetchState(true);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Update overall presence status toggler
  const handleUpdateStatus = async (status: "online" | "away" | "offline") => {
    try {
      await fetch("/api/telegram/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      fetchState(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Adjust personality routing
  const handleUpdatePersonality = async (mode: string) => {
    try {
       await fetch("/api/config/update", {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify({ personalityMode: mode })
       });
       fetchState(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Switch Active Multi-AI Provider Live
  const handleUpdateActiveAiProvider = async (provider: string) => {
    try {
      await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activeAiProvider: provider })
      });
      await fetchState(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Toggle Auto-Failover Logic
  const handleToggleAutoFailover = async (enabled: boolean) => {
    try {
      await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoFailoverEnabled: enabled })
      });
      await fetchState(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Save current dynamic local AI providers properties
  const handleSaveAiSettings = async (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    setIsSavingAiConfig(true);
    setAiSuccessMessage("");
    setAiErrorMessage("");

    try {
      const res = await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeAiProvider: config.activeAiProvider,
          autoFailoverEnabled: config.autoFailoverEnabled,
          aiPriorityOrder: localPriorityOrder,
          aiProviders: localAiProviders
        })
      });

      if (res.ok) {
        setAiSuccessMessage("Enterprise AI provider configurations saved permanently and loaded live!");
        await fetchState(true);
      } else {
        const bodyY = await res.json();
        setAiErrorMessage(bodyY.error || "Failed to update configurations.");
      }
    } catch (saveErr: any) {
      setAiErrorMessage(saveErr?.message || String(saveErr));
    } finally {
      setIsSavingAiConfig(false);
    }
  };

  // Run immediate multi-AI test diagnosis
  const handleRunImmediateDiagnosis = async () => {
    setIsTestingProviders(true);
    setTestResultFeedback("");
    try {
      const res = await fetch("/api/config/test-providers", { method: "POST" });
      if (res.ok) {
        setTestResultFeedback("All health diagnostics passed! Latency telemetry captured.");
        await fetchState(true);
      } else {
        const responseData = await res.json();
        setTestResultFeedback(`Diagnostics failure: ${responseData.error}`);
      }
    } catch (err: any) {
      setTestResultFeedback(`Diagnostics failure: ${err?.message || String(err)}`);
    } finally {
      setIsTestingProviders(false);
    }
  };

  // Simulation customer messaging webhook utility
  const handleSendSimulationWebhook = async (e: FormEvent) => {
    e.preventDefault();
    if (!simText.trim()) return;
    setIsSimulating(true);

    try {
      const res = await fetch("/api/telegram/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          update_id: Math.floor(100000 + Math.random() * 900000),
          message: {
            message_id: Math.floor(10000 + Math.random() * 90000),
            from: {
              id: Number(simChatId),
              is_bot: false,
              first_name: simName,
              username: simName.toLowerCase().replace(/\s+/g, "_")
            },
            chat: {
              id: Number(simChatId),
              first_name: simName,
              type: "private"
            },
            date: Math.floor(Date.now() / 1000),
            text: simText
          }
        })
      });
      if (res.ok) {
        setSimText("");
        setSelectedCustomerId(simChatId);
        fetchState(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSimulating(false);
    }
  };

  // Clear system-wide datastore
  const handleClearHistory = async () => {
    if (!confirm("Are you absolutely sure you want to completely clear databases? This deletes all client history and system logs records persistently.")) return;
    try {
      const res = await fetch("/api/chat/clear", { method: "POST" });
      if (res.ok) {
        setSelectedCustomerId("");
        fetchState();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Run intelligence and connectivity self test manually
  const handleRunSelfTest = async () => {
    setIsRunningSelfTest(true);
    setSelfTestFeedback("");
    try {
      const res = await fetch("/api/config/run-self-test", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        fetchState(true);
        if (data.selfTestResults?.hasFailures) {
          setSelfTestFeedback("Self-test completed with alerts.");
        } else {
          setSelfTestFeedback("All integrity self-tests passed successfully!");
        }
      } else {
        setSelfTestFeedback("Failed to trigger self-test pipeline.");
      }
    } catch (e: any) {
      setSelfTestFeedback(`Run error: ${e.message || String(e)}`);
    } finally {
      setIsRunningSelfTest(false);
    }
  };

  // Derive target list
  const conversationsList = Object.values(conversations) as Conversation[];
  const customerList = conversationsList.filter((c: Conversation) => {
    const term = filterSearch.toLowerCase().trim();
    if (!term) return true;
    const nameStr = `${c.firstName || ""} ${c.lastName || ""}`.toLowerCase();
    return nameStr.includes(term) || c.customerChatId.includes(term) || (c.username || "").toLowerCase().includes(term);
  });

  // Sort: Urgent rise above normal list
  customerList.sort((a, b) => {
    const au = a.priority === "urgent";
    const bu = b.priority === "urgent";
    if (au && !bu) return -1;
    if (!au && bu) return 1;
    return new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime();
  });

  const activeConv = conversations[selectedCustomerId];

  // Auto Scroll Chat box
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConv?.messages?.length, activeTab]);

  return (
    <div className="flex h-screen w-screen bg-[#070914] text-slate-100 overflow-hidden font-sans antialiased relative">
      {/* Background Ambience Lines */}
      <div className="absolute top-0 left-0 right-0 h-[45vh] bg-gradient-to-b from-indigo-950/15 via-transparent to-transparent pointer-events-none z-0" />
      <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-indigo-500/5 blur-[120px] pointer-events-none z-0" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-cyan-500/5 blur-[120px] pointer-events-none z-0" />

      {/* Primary Sidebar Navigation Menu */}
      <aside className={`fixed md:static inset-y-0 left-0 w-64 bg-[#0a0d22] border-r border-[#151a3a] flex flex-col justify-between z-40 transition-transform duration-300 md:translate-x-0 ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
        <div>
          {/* Sidebar Brand Header */}
          <div className="p-5 border-b border-[#151a3a] flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xs font-bold uppercase tracking-widest text-[#f8fafc]">GATEWAY V3</h1>
                <p className="text-[10px] font-mono text-cyan-400 font-semibold uppercase">Enterprise Mode</p>
              </div>
            </div>
            <button className="md:hidden p-1 text-slate-400 hover:text-white" onClick={() => setMobileSidebarOpen(false)}>
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Core Configuration Indicators Mini Panel */}
          <div className="p-4 mx-4 my-3 bg-[#0c102c] rounded-xl border border-[#161c47] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center space-x-1.5 font-mono text-[11px]">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>Gemini API</span>
              </span>
              <span className={`px-2 py-0.5 rounded text-[9px] font-mono leading-none font-bold ${config.geminiConnected ? "bg-cyan-950/80 text-cyan-400 border border-cyan-500/20" : "bg-red-950/50 text-red-400 border border-red-500/20"}`}>
                {config.geminiConnected ? `ACTIVE [x${config.geminiKeys?.length || 1}]` : "MISSING"}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 flex items-center space-x-1.5 font-mono text-[11px]">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span>Telegram Bot</span>
              </span>
              <span className={`px-2 py-0.5 rounded text-[9px] font-mono leading-none font-bold ${config.telegramConnected ? "bg-emerald-950 text-emerald-400 border border-emerald-500/20" : "bg-red-950/50 text-red-500 border border-red-500/20"}`}>
                {config.telegramConnected ? "ONLINE" : "OFFLINE"}
              </span>
            </div>

            {/* Quick Agent Presence Status Selector */}
            <div className="pt-2 border-t border-[#1a1f4a] flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">My Status:</span>
              <div className="flex space-x-1">
                {(["online", "away", "offline"] as const).map((s) => (
                  <button
                    key={s}
                    id={`btn-presence-${s}`}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase font-bold border transition ${config.agentStatus === s ? "bg-indigo-600 text-white border-indigo-500" : "bg-[#11163b] text-slate-400 border-transparent hover:text-slate-200"}`}
                    onClick={() => handleUpdateStatus(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            <button
              onClick={() => { setActiveTab("monitoring"); setMobileSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${activeTab === "monitoring" ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/30" : "text-slate-400 hover:bg-[#111535] hover:text-slate-200"}`}
            >
              <span className="flex items-center space-x-3">
                <LayoutDashboard className="w-4 h-4 text-indigo-400" />
                <span>Monitoring Hub</span>
              </span>
              <span className="text-[10px] font-mono bg-[#14183d] px-2 py-0.5 rounded-md text-[#6366f1] border border-[#232a68]">
                {metrics.totalCustomers}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab("conversations"); setMobileSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${activeTab === "conversations" ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/30" : "text-slate-400 hover:bg-[#111535] hover:text-slate-200"}`}
            >
              <span className="flex items-center space-x-3">
                <MessageSquare className="w-4 h-4 text-cyan-400" />
                <span>Live Helpdesk CRM</span>
              </span>
              {metrics.activeHandovers > 0 && (
                <span className="text-[10px] font-mono bg-red-950 px-2 py-0.5 rounded-md text-red-400 border border-red-500/20 animate-pulse font-bold">
                  {metrics.activeHandovers}
                </span>
              )}
            </button>

            <button
              onClick={() => { setActiveTab("pipeline"); setMobileSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${activeTab === "pipeline" ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/30" : "text-slate-400 hover:bg-[#111535] hover:text-slate-200"}`}
            >
              <span className="flex items-center space-x-3">
                <Play className="w-4 h-4 text-emerald-400" />
                <span>Simulator Sandbox</span>
              </span>
            </button>

            <button
              onClick={() => { setActiveTab("ai"); setMobileSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${activeTab === "ai" ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/30" : "text-slate-400 hover:bg-[#111535] hover:text-slate-200"}`}
            >
              <span className="flex items-center space-x-3">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span>Multi-AI Control</span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#102d3c] border border-cyan-500/20 text-cyan-300 font-mono text-[9px] font-bold">
                V3.01
              </span>
            </button>

            <button
              onClick={() => { setActiveTab("diagnostics"); setMobileSidebarOpen(false); }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${activeTab === "diagnostics" ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/30" : "text-slate-400 hover:bg-[#111535] hover:text-slate-200"}`}
            >
              <span className="flex items-center space-x-3">
                <Terminal className="w-4 h-4 text-[#fb7185]" />
                <span>Portal Diagnostics</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer Developer details */}
        <div className="p-4 border-t border-[#121633] space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-[10px] text-slate-500 font-mono select-text">
              SESSION: <code>{config.sessionId || "SES-LOCKED"}</code>
            </div>
            {isRefreshing && <RefreshCw className="w-3.5 h-3.5 text-cyan-400 animate-spin" />}
          </div>
          <button
            onClick={() => setActiveTab("onboarding")}
            className="w-full text-center px-3 py-1.5 bg-[#12163b] hover:bg-indigo-950 border border-indigo-500/20 rounded-lg text-[10px] font-bold tracking-widest uppercase text-indigo-300 block transition"
          >
            Launch Setup Wizard
          </button>
        </div>
      </aside>

      {/* Main Container Core Box */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative z-10">
        {/* Top Header Bar */}
        <header className="h-16 border-b border-[#14183d] px-5 flex items-center justify-between bg-[#080b20]/90 backdrop-blur-subtle">
          <div className="flex items-center space-x-3">
            <button className="md:hidden p-1.5 text-slate-400 hover:text-white" onClick={() => setMobileSidebarOpen(true)}>
              <Activity className="w-5 h-5 text-indigo-400" />
            </button>
            <div className="flex flex-col">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-mono tracking-widest uppercase text-slate-400">TELEGRAM AI AGENT PORTAL</span>
                <span className="px-1.5 py-0.5 rounded bg-indigo-500 text-slate-100 text-[8px] font-mono leading-none">v3.0.0</span>
              </div>
              <span className="text-[10px] text-slate-500">Live persistence CRM and cognitive multi-agent rotating core.</span>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {/* Active Personality Pill */}
            <div className="bg-[#0b0e27] border border-[#192257] pl-3 pr-2 py-1 rounded-xl flex items-center space-x-2 text-xs">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Tone:</span>
              <select
                id="personality-select"
                value={config.personalityMode || "Professional"}
                onChange={(e) => handleUpdatePersonality(e.target.value)}
                className="bg-transparent text-cyan-400 text-xs focus:outline-none cursor-pointer font-bold leading-none"
              >
                <option value="Professional">💼 Professional</option>
                <option value="Friendly">🌸 Friendly</option>
                <option value="Fast Support">⚡ Fast Support</option>
                <option value="Premium VIP">⚜️ Premium VIP</option>
                <option value="Technical Expert">🤖 Technical Expert</option>
              </select>
            </div>

            <button
              onClick={() => fetchState()}
              className="p-2 bg-[#0c102c] border border-[#171d47] hover:border-indigo-500 text-slate-400 hover:text-white rounded-xl transition"
              title="Manual Telemetry Flush"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Tab Views Delivery */}
        <div className="flex-1 overflow-auto p-5 relative">
          <AnimatePresence mode="wait">
            {/* VIEW A: ONBOARDING SETUP WIZARD */}
            {activeTab === "onboarding" && (
              <motion.div
                key="wizard"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="max-w-3xl mx-auto py-6"
              >
                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl overflow-hidden shadow-2xl shadow-black/60">
                  <div className="bg-gradient-to-r from-indigo-900/40 to-cyan-900/40 p-6 border-b border-[#1b235e] flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Sparkles className="w-6 h-6 text-cyan-400" />
                      <div>
                        <h2 className="text-sm font-bold tracking-wider uppercase">Enterprise Setup & Onboarding Wizard</h2>
                        <p className="text-[11px] text-slate-400">Initialize persistent telemetry, multiple Gemini API credentials, and telegram automation routing.</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#1c2965] border border-cyan-500/20 text-cyan-300 font-mono text-xs">
                      Step {wizardStep} of 3
                    </span>
                  </div>

                  {wizardErrorMessage && (
                    <div className="m-5 p-3.5 bg-red-950/40 border border-red-500/30 rounded-xl flex items-start space-x-3">
                      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                      <div className="text-[11px] text-red-300">
                        <strong className="block text-red-200">Registration Error:</strong>
                        {wizardErrorMessage}
                      </div>
                    </div>
                  )}

                  <div className="p-6 min-h-[300px]">
                    {/* WIZARD STEP 1: Telegram Bot Credentials */}
                    {wizardStep === 1 && (
                      <div className="space-y-5">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-300 uppercase block tracking-wider">Telegram Bot Token (via @BotFather)</label>
                          <input
                            type="text"
                            placeholder="123456789:ABCdefGhIJKLMNOP_qrstUVw..."
                            value={wizardToken}
                            onChange={(e) => setWizardToken(e.target.value)}
                            className="w-full px-4 py-3 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">
                            Use @BotFather on Telegram to generate a brand new bot and acquire its token secret first.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-300 uppercase block tracking-wider">Master Agent Chat ID (Optional)</label>
                            <input
                              type="text"
                              placeholder="12345678"
                              value={wizardChatId}
                              onChange={(e) => setWizardChatId(e.target.value)}
                              className="w-full px-4 py-3 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs font-mono placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                            />
                            <p className="text-[10px] text-slate-500 mt-1">
                              Your master Telegram account numeric ID. If specified, the bot will forward new customer questions straight to this Telegram chat.
                            </p>
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-300 uppercase block tracking-wider">Default Personality Mode</label>
                            <select
                              value={wizardPersonality}
                              onChange={(e) => setWizardPersonality(e.target.value)}
                              className="w-full px-4 py-3 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                            >
                              <option value="Professional">💼 Professional (Default)</option>
                              <option value="Friendly">🌸 Friendly</option>
                              <option value="Fast Support">⚡ Fast Support</option>
                              <option value="Premium VIP">⚜️ Premium VIP</option>
                              <option value="Technical Expert">🤖 Technical Expert</option>
                            </select>
                            <p className="text-[10px] text-slate-500 mt-1">
                              The tone of the smart auto-responder when communicating with customers. This can be adapted later.
                            </p>
                          </div>
                        </div>

                        <div className="p-4 bg-[#0a0f30] border border-[#1e275f] rounded-xl text-xs space-y-1">
                          <span className="font-bold text-cyan-400 block uppercase tracking-wide text-[10px]">💡 Pro Setup Tip:</span>
                          <span className="text-slate-400 block">
                            If you don't have a Telegram account ID, use the <b>Simulator Sandbox</b> tab later to send message updates via simulation seamlessly!
                          </span>
                        </div>
                      </div>
                    )}

                    {/* WIZARD STEP 2: Gemini API Key Rotation Module */}
                    {wizardStep === 2 && (
                      <div className="space-y-5">
                        <div className="flex items-center justify-between pb-2 border-b border-[#1b235e]">
                          <div>
                            <span className="font-bold text-xs uppercase block text-slate-300">Rotate Multiple Gemini API Credentials</span>
                            <span className="text-[10px] text-slate-500">Provide multiple keys for automatic failover load-balancing and quota error rotation!</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setWizardGeminiKeys([...wizardGeminiKeys, ""])}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs flex items-center space-x-1 transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Key Slot</span>
                          </button>
                        </div>

                        <div className="space-y-3 max-h-[250px] overflow-auto pr-1">
                          {wizardGeminiKeys.map((keyVal, idx) => (
                            <div key={idx} className="flex items-center space-x-2">
                              <span className="font-mono text-xs text-slate-400 w-8 text-right font-bold">#{idx + 1}</span>
                              <input
                                type="password"
                                placeholder={`AIzaSy... (Gemini Key Slot #${idx + 1})`}
                                value={keyVal}
                                onChange={(e) => {
                                  const c = [...wizardGeminiKeys];
                                  c[idx] = e.target.value;
                                  setWizardGeminiKeys(c);
                                }}
                                className="flex-1 px-4 py-2.5 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs font-mono focus:outline-none focus:border-indigo-500"
                              />
                              {wizardGeminiKeys.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setWizardGeminiKeys(wizardGeminiKeys.filter((_, i) => i !== idx))}
                                  className="p-2.5 bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-500/10 rounded-xl transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        <div className="p-3 bg-indigo-950/20 border border-indigo-500/20 rounded-xl text-xs text-slate-400">
                          We balance client-oriented model querying seamlessly across all active credentials provided. If any key reports resource limits, we lock it temporarily and bypass to the next one automatically.
                        </div>
                      </div>
                    )}

                    {/* WIZARD STEP 3: Multi-Agent Support Team Setup */}
                    {wizardStep === 3 && (
                      <div className="space-y-5">
                        <div className="flex items-center justify-between pb-2 border-b border-[#1b235e]">
                          <div>
                            <span className="font-bold text-xs uppercase block text-slate-300">Authorized Support Representatives</span>
                            <span className="text-[10px] text-slate-500">Unlocks simultaneous agent access. Assign chats, lock conversations, and log active responders custom.</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setWizardAgents([...wizardAgents, { id: "", name: "", status: "online" }])}
                            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs flex items-center space-x-1 transition"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Add Agent Row</span>
                          </button>
                        </div>

                        <div className="space-y-3 max-h-[250px] overflow-auto pr-1">
                          {wizardAgents.map((ag, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                              <span className="col-span-1 font-mono text-[11px] text-slate-400 text-right"><b>[{idx + 1}]</b></span>
                              
                              <input
                                type="text"
                                placeholder="Agent ID (e.g., 4488339)"
                                value={ag.id}
                                onChange={(e) => {
                                  const c = [...wizardAgents];
                                  c[idx].id = e.target.value;
                                  setWizardAgents(c);
                                }}
                                className="col-span-5 px-3 py-2 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs font-mono focus:outline-none focus:border-indigo-500"
                              />

                              <input
                                type="text"
                                placeholder="Display Name (e.g., Jane Agent)"
                                value={ag.name}
                                onChange={(e) => {
                                  const c = [...wizardAgents];
                                  c[idx].name = e.target.value;
                                  setWizardAgents(c);
                                }}
                                className="col-span-5 px-3 py-2 bg-[#070b1d] border border-[#1d265e] rounded-xl text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                              />

                              <div className="col-span-1">
                                {wizardAgents.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setWizardAgents(wizardAgents.filter((_, i) => i !== idx))}
                                    className="p-2 bg-red-950/30 hover:bg-red-900/40 text-red-500 border border-red-500/10 rounded-xl transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="bg-[#0b0e27] p-5 border-t border-[#1b235e] flex items-center justify-between">
                    <button
                      type="button"
                      disabled={wizardStep === 1}
                      onClick={() => setWizardStep(prev => Math.max(1, prev - 1))}
                      className="px-4 py-2 bg-[#141b49] hover:bg-indigo-950 disabled:opacity-30 border border-indigo-500/10 hover:border-indigo-500 text-slate-300 font-semibold rounded-xl text-xs transition"
                    >
                      Back
                    </button>

                    {wizardStep < 3 ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (wizardStep === 1 && !wizardToken.trim()) {
                            setWizardErrorMessage("Telegram bot token required before moving on.");
                            return;
                          }
                          setWizardErrorMessage("");
                          setWizardStep(prev => prev + 1);
                        }}
                        className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs shadow transition"
                      >
                        Next
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSaveWizard}
                        className="px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-100 font-extrabold rounded-xl text-xs shadow-lg shadow-emerald-950/30 transition-all uppercase tracking-wider"
                      >
                        Launch Setup Complete V3
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* VIEW B: MONITORING HUB & STATISTIC BOARD */}
            {activeTab === "monitoring" && (
              <motion.div
                key="monitoring"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                {/* Bento CRM KPI Metrics Displays */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#0c102c] border border-[#171c47] p-4 rounded-2xl flex items-center space-x-3 shadow shadow-indigo-950/20">
                    <div className="h-10 w-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">Unresolved Tickets</span>
                      <strong className="text-lg font-extrabold tracking-tight text-slate-100">{metrics.activeHandovers}</strong>
                    </div>
                  </div>

                  <div className="bg-[#0c102c] border border-[#171c47] p-4 rounded-2xl flex items-center space-x-3 shadow shadow-indigo-950/20">
                    <div className="h-10 w-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                      <Users className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">Active Agents</span>
                      <strong className="text-lg font-extrabold tracking-tight text-slate-100">{metrics.onlineAgentsCount}</strong>
                    </div>
                  </div>

                  <div className="bg-[#0c102c] border border-[#171c47] p-4 rounded-2xl flex items-center space-x-3 shadow shadow-indigo-950/20">
                    <div className="h-10 w-10 rounded-xl bg-[#fb7185]/10 border border-[#fb7185]/20 flex items-center justify-center">
                      <CheckCheck className="w-5 h-5 text-[#fb7185]" />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">Solved Tickets</span>
                      <strong className="text-lg font-extrabold tracking-tight text-slate-100">{metrics.resolvedTicketsCount}</strong>
                    </div>
                  </div>

                  <div className="bg-[#0c102c] border border-[#171c47] p-4 rounded-2xl flex items-center space-x-3 shadow shadow-indigo-950/20">
                    <div className="h-10 w-10 rounded-xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center">
                      <Award className="w-4 h-4 text-yellow-400" />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">Average CSAT Star</span>
                      <div className="flex items-center space-x-1.5 mt-0.5">
                        <strong className="text-md font-black tracking-tight text-yellow-500">{metrics.averageCsat}</strong>
                        <span className="text-[10px] text-yellow-600 font-semibold leading-none">★★★★★</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  {/* Interactive Dynamic CSAT Custom SVG Chart (7 Columns) */}
                  <div className="md:col-span-8 bg-[#0c102c] border border-[#171c47] rounded-3xl p-5 shadow-xl shadow-black/40">
                    <div className="flex items-center justify-between pb-4 border-b border-[#18204d] mb-4">
                      <div>
                        <span className="text-xs uppercase font-bold tracking-wider text-slate-300 block">Interactive Customer Satisfaction Score Grid</span>
                        <span className="text-[10px] text-slate-500">Live SVG tracking showing cumulative score averages.</span>
                      </div>
                    </div>

                    <div className="relative h-64 w-full flex items-center justify-center bg-[#070b1c] rounded-2xl border border-[#141d40] overflow-hidden">
                      <svg className="w-full h-full p-4" viewBox="0 0 500 200" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        {/* Grid lines */}
                        <line x1="0" y1="40" x2="500" y2="40" stroke="#11193d" strokeWidth="1" />
                        <line x1="0" y1="90" x2="500" y2="90" stroke="#11193d" strokeWidth="1" />
                        <line x1="0" y1="140" x2="500" y2="140" stroke="#11193d" strokeWidth="1" />
                        
                        {/* Line chart path mock data */}
                        <path
                          d="M0,150 Q100,60 200,90 T400,30 T500,50"
                          fill="none"
                          stroke="#6366f1"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                        <path
                          d="M0,150 Q100,60 200,90 T400,30 T500,50 L500,200 L0,200 Z"
                          fill="url(#chartGradient)"
                        />

                        {/* Interactive Data dots */}
                        <circle cx="200" cy="90" r="5" className="fill-cyan-400 stroke-indigo-950 stroke-2" />
                        <circle cx="400" cy="30" r="5" className="fill-emerald-400 stroke-indigo-950 stroke-2 animate-ping" />
                        <circle cx="400" cy="30" r="5" className="fill-emerald-400 stroke-indigo-950 stroke-2" />
                      </svg>
                      {/* Live metrics indicator tags */}
                      <span className="absolute bottom-4 left-4 text-[10px] font-mono text-slate-500">08:00 AM</span>
                      <span className="absolute bottom-4 right-4 text-[10px] font-mono text-slate-400">05:00 PM (LIVE)</span>
                      <div className="absolute top-5 right-5 bg-emerald-950 border border-emerald-500/20 px-2 py-0.5 rounded text-[9px] text-emerald-400 font-mono font-bold">
                        CSAT MAX 5.0 TARGET ACHIEVED
                      </div>
                    </div>
                  </div>

                  {/* Configured Multi-Agent Operations segment (4 Columns) */}
                  <div className="md:col-span-4 bg-[#0c102c] border border-[#171c47] rounded-3xl p-5 flex flex-col justify-between shadow-xl shadow-black/40">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-[#18204d]">
                        <div>
                          <span className="text-xs uppercase font-bold tracking-wider text-slate-300 block">Support Agents Roster</span>
                          <span className="text-[10px] text-slate-500">Add or manage authorized agent chatIDs.</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDashboardAgentAdding(!dashboardAgentAdding)}
                          className="px-2 py-1 bg-[#191e4b] hover:bg-indigo-600 rounded-lg text-xs font-bold transition flex items-center space-x-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>

                      {dashboardAgentAdding && (
                        <div className="p-3 bg-[#0a0f30] border border-[#1e275f] rounded-xl space-y-2">
                          <input
                            type="text"
                            placeholder="Telegram Chat ID (e.g., 448833)"
                            value={dashboardAgentId}
                            onChange={(e) => setDashboardAgentId(e.target.value)}
                            className="w-full px-3 py-1.5 bg-[#070b1d] border border-[#232d6f] rounded-lg text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                          />
                          <input
                            type="text"
                            placeholder="Agent Name (e.g., Emily Carter)"
                            value={dashboardAgentName}
                            onChange={(e) => setDashboardAgentName(e.target.value)}
                            className="w-full px-3 py-1.5 bg-[#070b1d] border border-[#232d6f] rounded-lg text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                          />
                          <div className="flex space-x-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setDashboardAgentAdding(false)}
                              className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleDashboardAddAgent}
                              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 font-bold rounded-lg text-xs text-white"
                            >
                              Add Agent
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2 max-h-[160px] overflow-auto pr-1">
                        {config.agents && config.agents.length > 0 ? (
                          config.agents.map((ag: any, i) => (
                            <div key={i} className="flex items-center justify-between p-2.5 bg-[#070b1d] rounded-xl border border-[#11193d]">
                              <div className="flex items-center space-x-2.5">
                                <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                <div>
                                  <span className="text-xs font-bold text-slate-300 block">{ag.name}</span>
                                  <span className="text-[9px] text-slate-500 font-mono block">ID: {ag.id}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDashboardRemoveAgent(ag.id)}
                                className="p-1.5 text-slate-600 hover:text-red-400 transition"
                                title="Remove agent permissions"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        ) : (
                          <span className="text-xs text-slate-500 block text-center py-4">No secondary support agents configured.</span>
                        )}
                      </div>
                    </div>

                    {/* Persistently Banned List Section */}
                    <div className="pt-3 border-t border-[#18204d] mt-3">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block mb-2">Blacklisted / Banned users ({config.bannedUsers?.length || 0})</span>
                      <div className="flex flex-wrap gap-1.5 max-h-[70px] overflow-auto">
                        {config.bannedUsers && config.bannedUsers.length > 0 ? (
                          config.bannedUsers.map((bId) => (
                            <div key={bId} className="px-2 py-0.5 bg-red-950/40 border border-red-500/20 rounded-md text-[9px] font-mono text-red-400 flex items-center space-x-1">
                              <span>{bId}</span>
                              <button type="button" className="text-red-500 hover:text-red-300 font-bold" onClick={() => handleSetBanStatus(bId, false)}>×</button>
                            </div>
                          ))
                        ) : (
                          <span className="text-[10px] text-slate-600 font-mono">No customers are banned.</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sub row: Solved Tickets & Cognitive AI Learn Matrix (Persistent learning display) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-[#0c102c] border border-[#171c47] rounded-3xl p-5 shadow font-sans">
                    <span className="text-xs uppercase font-bold tracking-wider text-slate-300 block pb-3 border-b border-[#18204d] mb-4">
                      📋 Resolved Tickets CRM Log ({resolvedTickets.length})
                    </span>

                    <div className="space-y-3.5 max-h-[300px] overflow-auto pr-1">
                      {resolvedTickets && resolvedTickets.length > 0 ? (
                        resolvedTickets.map((t) => (
                          <div key={t.ticketId} className="p-3 bg-[#0a0f2b] border border-[#141b49] rounded-2xl space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono text-cyan-400 font-semibold">{t.ticketId}</span>
                              <span className="text-slate-500">{new Date(t.closedAt).toLocaleDateString()}</span>
                            </div>
                            <div className="text-xs">
                              <span className="text-slate-400 block"><b className="text-slate-300">Issue:</b> {t.issue}</span>
                              <span className="text-slate-400 block mt-1"><b className="text-slate-300">Resolution:</b> {t.resolution}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center justify-between border-t border-[#131a47] pt-1.5">
                              <span>Customer ID: <code>{t.customerChatId}</code></span>
                              <span className="text-indigo-400 font-semibold">Done by: {t.agentName || "Supervisor"}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <span className="text-xs text-slate-500 block text-center py-8">Resolved tickets list is empty. Solved cases will archive here.</span>
                      )}
                    </div>
                  </div>

                  <div className="bg-[#0c102c] border border-[#171c47] rounded-3xl p-5 shadow text-sans">
                    <div className="flex items-center justify-between pb-3 border-b border-[#18204d] mb-4">
                      <span className="text-xs uppercase font-bold tracking-wider text-slate-300">
                        🧠 Cognitive AI Trained Learnings Memory
                      </span>
                      <span className="text-[9px] bg-indigo-500/10 px-2 py-0.5 text-indigo-400 border border-indigo-500/20 font-mono rounded">
                        Persistent Learning
                      </span>
                    </div>

                    <div className="space-y-3 max-h-[300px] overflow-auto pr-1 col-span-2">
                      {config.aiMemoryTags && Object.keys(config.aiMemoryTags).length > 0 ? (
                        Object.entries(config.aiMemoryTags).map(([key, val]) => (
                          <div key={key} className="p-3 bg-[#0a0f2b] border border-cyan-500/10 rounded-2xl flex items-start space-x-3">
                            <div className="h-6 w-6 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-mono text-[10px] text-cyan-400 font-bold shrink-0 mt-0.5">
                              AI
                            </div>
                            <div className="text-xs space-y-1">
                              <span className="font-bold text-slate-300 block uppercase tracking-wider text-[10px]">
                                Scenario: {key.replace(/_/g, " ")}
                              </span>
                              <p className="text-slate-400">
                                <b className="text-cyan-400/80">Autonomous Resolution Guidelines:</b> {val}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-6 bg-[#0a0f2b] border border-[#151d4b] rounded-2xl text-center text-slate-500 text-xs">
                          Your cognitive helper has not recorded dynamic learnings yet. Close support interactions to trigger automated Gemini AI training on representative behaviors.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* VIEW C: LIVE HELPDESK CRM */}
            {activeTab === "conversations" && (
              <motion.div
                key="conversations"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="h-[calc(100vh-140px)] md:h-[calc(100vh-165px)] grid grid-cols-12 gap-5"
              >
                {/* Left Queue (4 Columns) */}
                <div className={`col-span-12 md:col-span-4 bg-[#0c102c] border border-[#171c47] rounded-3xl flex flex-col overflow-hidden shadow ${selectedCustomerId ? "hidden md:flex" : "flex"}`}>
                  <div className="p-4 border-b border-[#141b3f] space-y-3">
                    <div className="flex items-center space-x-2.5">
                      {/* Back to Monitoring Dashboard Button for Mobile */}
                      <button
                        type="button"
                        onClick={() => setActiveTab("monitoring")}
                        className="inline-flex md:hidden items-center justify-center h-8 w-8 hover:bg-[#151c4a] rounded-lg text-slate-400 hover:text-slate-200 transition shrink-0 border border-[#1e275f]"
                        title="Back to Monitoring Hub"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs uppercase font-bold tracking-wider text-slate-300 block">Conversations Queue</span>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                      <input
                        id="customer-search-input"
                        type="text"
                        placeholder="Search name, chatID, or tag..."
                        value={filterSearch}
                        onChange={(e) => setFilterSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-[#080c21] border border-[#1a2353] rounded-xl text-xs text-slate-150 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Customer row roster list */}
                  <div className="flex-1 overflow-auto divide-y divide-[#131a42]">
                    {customerList.length > 0 ? (
                      customerList.map((c) => {
                        const isSelected = selectedCustomerId === c.customerChatId;
                        const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ") || "Client ID: " + c.customerChatId;
                        const lastMsg = c.messages && c.messages.length > 0 ? c.messages[c.messages.length - 1] : null;
                        
                        return (
                          <button
                            key={c.customerChatId}
                            onClick={() => setSelectedCustomerId(c.customerChatId)}
                            className={`w-full p-4 flex items-start space-x-3 text-left transition ${isSelected ? "bg-[#141b49]" : "hover:bg-[#0c102c]/50"}`}
                          >
                            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-950 to-cyan-950 border border-indigo-500/20 flex items-center justify-center font-bold text-xs shrink-0 select-none text-slate-300">
                              {c.firstName ? c.firstName[0].toUpperCase() : "C"}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-1">
                                <span className={`text-xs font-bold font-sans truncate ${isSelected ? "text-cyan-400" : "text-slate-300"}`}>
                                  {fullName}
                                </span>
                                {c.priority === "urgent" && (
                                  <span className="px-1.5 py-0.5 rounded text-[8px] font-extrabold bg-red-950 text-red-400 border border-red-500/30 font-mono uppercase">
                                    Urgent
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">{lastMsg ? lastMsg.text : "Empty logs."}</p>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {c.tags && c.tags.slice(0, 3).map((tg) => (
                                  <span key={tg} className={`px-1.5 py-0.2 px-1 text-[8px] font-medium border rounded-md leading-none ${TAG_COLORS[tg] || "bg-slate-900 border-slate-700"}`}>
                                    {tg}
                                  </span>
                                ))}
                                {typingStatus[c.customerChatId]?.customer && (
                                  <span className="text-[8px] text-cyan-400 font-bold animate-pulse">Typing...</span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <span className="text-xs text-slate-500 block text-center py-12">No active customer conversations match.</span>
                    )}
                  </div>
                </div>

                {/* Right Chatroom Container (8 Columns) */}
                <div className={`col-span-12 md:col-span-8 bg-[#0c102c] border border-[#171c47] rounded-3xl flex flex-col overflow-hidden shadow h-full ${selectedCustomerId ? "flex" : "hidden md:flex"}`}>
                  {activeConv ? (
                    <div className="flex-1 flex flex-col h-full overflow-hidden">
                      {/* Chat Top Banner Info */}
                      <div className="p-4 border-b border-[#141b3f] bg-[#090b20] flex flex-col md:flex-row md:items-center justify-between shrink-0 gap-3">
                        <div className="flex items-center space-x-3.5">
                          {/* Back Button for Mobile */}
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId("")}
                            className="inline-flex md:hidden items-center justify-center h-8 w-8 hover:bg-[#151c4a] rounded-lg text-slate-400 hover:text-slate-200 transition shrink-0 border border-[#1e275f]"
                            title="Back to queue"
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>

                          <div className="h-10 w-10 rounded-xl bg-[#141b49] border border-indigo-500/30 flex items-center justify-center font-bold text-xs select-none text-cyan-400">
                            {activeConv.firstName ? activeConv.firstName[0].toUpperCase() : "C"}
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <strong className="text-xs font-bold text-slate-200">
                                {[activeConv.firstName, activeConv.lastName].filter(Boolean).join(" ") || "Client"}
                              </strong>
                              {activeConv.username && (
                                <span className="text-[10px] text-slate-500 font-mono">@{activeConv.username}</span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">ID: <code>{activeConv.customerChatId}</code></span>
                          </div>
                        </div>

                        {/* CRM Meta Controller Panel Row */}
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Assignment Agent Picker selector */}
                          <div className="flex items-center space-x-1.5">
                            <span className="text-[9px] text-slate-500 font-mono">LOCK AGENT:</span>
                            <select
                              id="assign-agent-select"
                              value={activeConv.assignedAgentId || ""}
                              onChange={(e) => handleAssignAgent(activeConv.customerChatId, e.target.value)}
                              className="bg-[#0c102c] border border-[#192150] px-2 py-1 rounded text-[10px] text-indigo-300 focus:outline-none focus:border-indigo-500 font-bold"
                            >
                              <option value="">🔓 Auto Assign (Unlock)</option>
                              {config.agents?.map((a: any) => (
                                <option key={a.id} value={a.id}>🔒 {a.name}</option>
                              ))}
                            </select>
                          </div>

                          {/* Handover manual routing trigger indicator */}
                          <button
                            type="button"
                            onClick={() => toggleHandoverManual(activeConv.customerChatId, !activeConv.handoverActive)}
                            className={`px-2 py-1 rounded text-[9px] font-mono leading-none uppercase font-bold border transition ${activeConv.handoverActive ? "bg-red-950 text-red-400 border-red-500/20" : "bg-cyan-950 text-cyan-400 border-cyan-500/10"}`}
                            title="Deactivate/Activate automatic responses on this customer"
                          >
                            {activeConv.handoverActive ? "⏸ AI PAUSED" : "🤖 AI AUTO-ACTIVE"}
                          </button>

                          {/* Force solve ticket direct click */}
                          <button
                            type="button"
                            onClick={() => handleCloseTicket(activeConv.customerChatId)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-lg text-[9px] uppercase tracking-wide transition flex items-center space-x-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Solve Ticket</span>
                          </button>
                        </div>
                      </div>

                      {/* Middle row: Priority and notes persistent bars */}
                      <div className="px-4 py-2 bg-[#090b20]/50 border-b border-[#141b3f] flex flex-col md:flex-row md:items-center justify-between shrink-0 gap-2">
                        {/* Priority toolbars */}
                        <div className="flex items-center space-x-1.5">
                          <span className="text-[9px] text-slate-500 font-mono">PRIORITY:</span>
                          {(["normal", "urgent", "muted"] as const).map((lvl) => (
                            <button
                              key={lvl}
                              id={`prio-btn-${lvl}`}
                              onClick={() => handleSetPriority(activeConv.customerChatId, lvl)}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase font-black transition ${activeConv.priority === lvl ? "bg-[#182a5a] text-cyan-400 border border-cyan-500/10" : "bg-transparent text-slate-500 hover:text-slate-350"}`}
                            >
                              {lvl}
                            </button>
                          ))}
                        </div>

                        {/* Customer CSR notes inline inputs */}
                        <div className="flex-1 md:max-w-xs flex items-center space-x-2">
                          <span className="text-[9px] text-slate-500 font-mono shrink-0">CRM NOTES:</span>
                          <input
                            id="crm-notes-input"
                            type="text"
                            placeholder="Type persistent user notes here..."
                            defaultValue={activeConv.notes || ""}
                            onBlur={(e) => handleSaveNotes(activeConv.customerChatId, e.target.value)}
                            className="w-full bg-transparent border-b border-[#161c47] focus:border-indigo-500 text-slate-200 text-xs py-0.5 focus:outline-none placeholder-slate-600 font-sans"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleSaveNotes(activeConv.customerChatId, (e.target as HTMLInputElement).value);
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                          />
                        </div>
                      </div>

                      {/* Chat Transcript Area */}
                      <div className="flex-1 overflow-auto p-4 space-y-3.5 bg-[#070914]/40">
                        {activeConv.messages && activeConv.messages.length > 0 ? (
                          activeConv.messages.map((m: Message) => {
                            const isAgent = m.sender === "agent";
                            const isAi = m.sender === "ai";
                            const isSystem = m.sender === "system";

                            if (isSystem) {
                              return (
                                <div key={m.id} className="flex justify-center">
                                  <span className="bg-[#0b102b] border border-indigo-950 px-3 py-1 rounded-full text-[10px] text-slate-400 font-mono">
                                    {m.text}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={m.id}
                                className={`flex ${isAgent || isAi ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[75%] rounded-2xl p-3.5 border text-xs shadow-md space-y-1 ${
                                    isAgent
                                      ? "bg-indigo-600 border-indigo-500 text-slate-100 rounded-tr-none"
                                      : isAi
                                      ? "bg-[#0f142e] border-indigo-500/20 text-indigo-200 rounded-tr-none"
                                      : "bg-[#0b0e27] border-[#181d45] text-slate-300 rounded-tl-none"
                                  }`}
                                >
                                  {/* Message sender tags */}
                                  <div className="flex items-center justify-between mb-1 text-[10px] font-mono tracking-wide">
                                    <span className="font-bold uppercase text-slate-500">
                                      {isAgent ? "SUPPORT REPRESENTATIVE" : isAi ? "COGNITIVE BOT" : "CUSTOMER"}
                                    </span>
                                    <span className="text-slate-600">{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                  </div>

                                  {/* Media rendering router if present on message card */}
                                  {m.media && (
                                    <div className="mb-2 rounded-xl overflow-hidden bg-black/40 border border-[#161d47]">
                                      {m.media.media_type === "photo" ? (
                                        <div className="relative group">
                                          <img
                                            src={`/api/tg-image/${m.media.file_id}`}
                                            alt="Telegram customer media"
                                            className="max-h-72 object-contain w-full"
                                            referrerPolicy="no-referrer"
                                          />
                                          {m.media.analysis && (
                                            <div className="p-2 bg-[#0c102c] border-t border-[#131b4b] text-[10px] text-slate-400 space-y-1">
                                              <span className="font-extrabold text-cyan-400 uppercase tracking-widest text-[8px] block mt-0.5">🧠 AI Visual Scan Results:</span>
                                              <p>• Issue: {m.media.analysis.detectedIssue}</p>
                                              <p>• Analysis: {m.media.analysis.aiAnalysis}</p>
                                              <p className="text-emerald-400 font-semibold">• Suggested Fix: {m.media.analysis.suggestedFix}</p>
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="p-3.5 flex items-center space-x-3 text-cyan-400">
                                          <FileText className="w-5 h-5 flex-shrink-0" />
                                          <div className="text-[10px] font-mono">
                                            <span>Document ID: {m.media.file_id.slice(0, 10)}...</span>
                                            <span className="block text-slate-500">Type: {m.media.media_type}</span>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Message Text markup parsing safe html */}
                                  <div
                                    className="leading-relaxed select-text font-sans break-words text-slate-200"
                                    dangerouslySetInnerHTML={{ __html: m.text }}
                                  />

                                  {/* Delivery Seen checkbox indicators */}
                                  {(isAgent || isAi) && (
                                    <div className="flex justify-end pt-0.5 text-[9px] text-[#818cf8] font-mono leading-none">
                                      <CheckCheck className="w-3.5 h-3.5 text-cyan-400" />
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                            Conversation records empty. Customer questions will deliver here dynamically.
                          </div>
                        )}

                        <div ref={chatBottomRef} />
                      </div>

                      {/* Live typing indicator alerts */}
                      {typingStatus[selectedCustomerId]?.customer && (
                        <div className="px-5 py-1 bg-[#0b0e27]/40 text-[9px] text-cyan-300 font-mono animate-pulse">
                          ✍️ Customer is typing an update...
                        </div>
                      )}

                      {/* AI Quick Reply Suggestions Panel Row */}
                      <div className="px-3.5 py-2.5 bg-[#090b20] border-t border-[#141b42] flex items-center space-x-2 shrink-0 overflow-auto whitespace-nowrap scrollbar-hide">
                        <span className="text-[9px] text-indigo-400 font-bold tracking-widest uppercase flex items-center space-x-1 shrink-0 font-mono">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>AI Ideas:</span>
                        </span>
                        {suggestionsLoading ? (
                          <span className="text-[10px] text-slate-500 font-mono tracking-wider animate-pulse pl-2">Synthesizing reply suggestions...</span>
                        ) : suggestions && suggestions.length > 0 ? (
                          suggestions.map((suggestion, index) => (
                            <button
                              key={index}
                              onClick={() => setReplyText(suggestion)}
                              className="px-3.5 py-1 text-[11px] bg-[#0c102c] hover:bg-indigo-950 border border-[#1e275f] hover:border-indigo-500 rounded-xl text-slate-300 select-none cursor-pointer text-ellipsis overflow-hidden max-w-[280px] transition shrink-0 inline-block font-sans"
                              title="Click to inject suggestion directly to reply window"
                            >
                              {suggestion}
                            </button>
                          ))
                        ) : (
                          <span className="text-[10px] text-slate-600 font-mono">No suggested ideas in buffer. Choose customer or wait incoming chats.</span>
                        )}
                      </div>

                      {/* Bottom Agent Reply Entry Form */}
                      <form
                        onSubmit={handleSendAgentReply}
                        className="p-3 bg-[#0a0d24] border-t border-[#14183a] shrink-0 flex items-center space-x-2.5"
                      >
                        <textarea
                          id="agent-reply-textbox"
                          placeholder={activeConv.handoverActive ? "Type response directly..." : "Note: AI helper active. Typing here overrides AI..."}
                          value={replyText}
                          onChange={handleReplyChange}
                          rows={1}
                          className="flex-1 bg-[#070b1d] border border-[#1b2353] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-slate-100 text-xs rounded-xl px-4 py-2.5 resize-none focus:outline-none min-h-[40px] font-sans"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendAgentReply(e);
                            }
                          }}
                        />
                        <button
                          type="submit"
                          disabled={!replyText.trim() || isSendingReply}
                          className="h-10 w-10 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl flex items-center justify-center shadow shadow-indigo-950/20 shrink-0 transition"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs text-center p-6 bg-[#070a1a]/50">
                      <HelpCircle className="w-10 h-10 text-slate-700 mb-3" />
                      <strong>No Customer Record Selected</strong>
                      <p className="text-[10px] text-slate-600 max-w-xs mt-1">Select a customer segment from the left helpdesk list or emit simulated customer webhook events inside the simulator sandbox.</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* VIEW D: SIMULATOR SANDBOX */}
            {activeTab === "pipeline" && (
              <motion.div
                key="pipeline"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="max-w-2xl mx-auto py-4"
              >
                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl overflow-hidden shadow-2xl">
                  <div className="bg-gradient-to-r from-teal-950/40 to-indigo-950/40 p-5 border-b border-[#1b235e] flex items-center space-x-3">
                    <Play className="w-5 h-5 text-emerald-400" />
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-widest text-[#f8fafc]">Live Simulation Webhook sandbox</h2>
                      <span className="text-[10px] text-slate-500">Emit realistic simulated Telegram webhook payloads to test system actions.</span>
                    </div>
                  </div>

                  <form onSubmit={handleSendSimulationWebhook} className="p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Customer Chat ID</label>
                        <input
                          type="text"
                          value={simChatId}
                          onChange={(e) => setSimChatId(e.target.value)}
                          className="w-full px-3 py-2 bg-[#070b1d] border border-[#1b2353] rounded-xl text-xs font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Full Name</label>
                        <input
                          type="text"
                          value={simName}
                          onChange={(e) => setSimName(e.target.value)}
                          className="w-full px-3 py-2 bg-[#070b1d] border border-[#1b2353] rounded-xl text-xs text-slate-100 placeholder-slate-700 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Message text update</label>
                      <textarea
                        rows={3}
                        placeholder="Type custom customer question (e.g. 'I want a refund' or Hinglish phrases)..."
                        value={simText}
                        onChange={(e) => setSimText(e.target.value)}
                        className="w-full px-3 py-2 bg-[#070b1d] border border-[#1b2353] rounded-xl text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSimulating || !simText.trim()}
                      className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 font-extrabold rounded-xl text-xs uppercase tracking-widest text-white shadow-lg shadow-emerald-950/20 flex items-center justify-center space-x-2 transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isSimulating ? "Dispatching..." : "Simulate Customer Send"}</span>
                    </button>
                  </form>
                </div>
              </motion.div>
            )}

            {/* VIEW E: PORTAL DIAGNOSTICS & SYSTEM LOGS */}
            {activeTab === "diagnostics" && (
              <motion.div
                key="diagnostics"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* 1. Startup & Manual Self-Test Suite Container */}
                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl space-y-4">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-[#1b235e] pb-4">
                    <div className="flex items-center space-x-3.5">
                      <div className="h-11 w-11 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center shrink-0">
                        <Activity className="w-6 h-6 text-rose-400" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black uppercase tracking-wider text-slate-100">Automated Integrity Self-Test Suite</h2>
                        <p className="text-[11px] text-slate-400">Validate real-time Telegram gateways, AI models, local databases, and autonomous reply pipelines.</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 self-end md:self-auto">
                      {selfTestFeedback && (
                        <span className={`text-[11px] font-medium font-sans px-3 py-1 rounded-lg border ${config.selfTestResults?.hasFailures ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"}`}>
                          {selfTestFeedback}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleRunSelfTest}
                        disabled={isRunningSelfTest}
                        className="px-4 py-2 bg-gradient-to-r from-rose-600 to-pink-500 hover:from-rose-500 hover:to-pink-400 text-white font-extrabold rounded-xl text-xs uppercase tracking-widest transition duration-150 shadow shadow-rose-950/20 flex items-center space-x-2"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRunningSelfTest ? "animate-spin" : ""}`} />
                        <span>{isRunningSelfTest ? "Testing..." : "Trigger Self-Test"}</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. System Red Alert Banner if Failures Detected */}
                  {config.selfTestResults?.hasFailures && (
                    <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start space-x-3 animate-pulse">
                      <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="text-xs font-extrabold uppercase tracking-wide text-red-400">System Integrity Alerts Active (RED ALERT)</h3>
                        <p className="text-[11px] text-slate-300">One or more enterprise checks did not validate correctly. Automated service fallback measures have been paged. Diagnostics outputs:</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-slate-400">
                          {config.selfTestResults.failureDetails?.map((detail: string, idx: number) => (
                            <li key={idx} className="break-words">{detail}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {/* 3. Diagnostic Metrics Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                    <div className="p-4 rounded-xl bg-[#090b20] border border-[#1b235e]/60 flex flex-col justify-between space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Telegram Bot API</span>
                      <div className="flex items-center space-x-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${config.selfTestResults?.telegramConnected ? "bg-emerald-500 shadow-md shadow-emerald-500/40" : "bg-red-500 shadow-md shadow-red-500/40"}`} />
                        <span className="text-xs font-bold text-slate-200">{config.selfTestResults?.telegramConnected ? "VALIDATED" : "OFFLINE"}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#090b20] border border-[#1b235e]/60 flex flex-col justify-between space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Gemini API Connection</span>
                      <div className="flex items-center space-x-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${config.selfTestResults?.geminiConnected ? "bg-emerald-500 shadow-md shadow-emerald-500/40" : "bg-red-500 shadow-md shadow-red-500/40"}`} />
                        <span className="text-xs font-bold text-slate-200">{config.selfTestResults?.geminiConnected ? "STABLE" : "UNCONFIGURED"}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#090b20] border border-[#1b235e]/60 flex flex-col justify-between space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Webhook Ingress Route</span>
                      <div className="flex items-center space-x-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${config.selfTestResults?.webhookActive ? "bg-emerald-500 shadow-md shadow-emerald-500/40" : "bg-red-500 shadow-md shadow-red-500/40"}`} />
                        <span className="text-xs font-bold text-slate-200">{config.selfTestResults?.webhookActive ? "LISTENING" : "ERR_PORT_3000"}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#090b20] border border-[#1b235e]/60 flex flex-col justify-between space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Smart AI Auto Responses</span>
                      <div className="flex items-center space-x-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${config.selfTestResults?.aiReplyPassed ? "bg-emerald-500 shadow-md shadow-emerald-500/40" : "bg-orange-500 shadow-md shadow-orange-500/40"}`} />
                        <span className="text-xs font-bold text-slate-200">{config.selfTestResults?.aiReplyPassed ? "ONLINE" : "LOCAL FALLBACK"}</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#090b20] border border-[#1b235e]/60 flex flex-col justify-between space-y-2 col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Customer Routing</span>
                      <div className="flex items-center space-x-2">
                        <div className={`h-2.5 w-2.5 rounded-full ${config.selfTestResults?.customerRoutingPassed ? "bg-emerald-500 shadow-md shadow-emerald-500/40" : "bg-red-500 shadow-md shadow-red-500/40"}`} />
                        <span className="text-xs font-bold text-slate-200">{config.selfTestResults?.customerRoutingPassed ? "HEALTHY" : "DB_ERR"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl overflow-hidden shadow">
                  <div className="p-4 border-b border-[#1b235e] bg-[#090b20] flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Terminal className="w-5 h-5 text-rose-500" />
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-widest text-[#f8fafc]">System Diagnostic Stream Console</h2>
                        <span className="text-[10px] text-slate-500">Live background system activity and route diagnostics logs.</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="px-3 py-1 bg-red-950 hover:bg-red-900 border border-red-500/10 rounded-xl text-xs font-bold text-red-500 transition"
                    >
                      Format Database
                    </button>
                  </div>

                  {/* Logs list render */}
                  <div className="p-4 bg-slate-950 text-slate-400 font-mono text-[10px] h-[300px] overflow-auto space-y-2 select-text">
                    {logs && logs.length > 0 ? (
                      logs.map((log) => {
                        let col = "text-slate-400";
                        if (log.type === "success") col = "text-emerald-400";
                        else if (log.type === "warn") col = "text-amber-500";
                        else if (log.type === "error") col = "text-red-400";
                        else if (log.type === "webhook") col = "text-cyan-400";

                        return (
                          <div key={log.id} className="flex space-x-2 items-start py-0.5 border-b border-indigo-950/40">
                            <span className="text-slate-600 shrink-0">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                            <span className={`${col} shrink-0`}>[{log.type.toUpperCase()}]</span>
                            <span className="text-[#94a3b8] break-all">{log.text}</span>
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-slate-600 block text-center py-12">Diagnostics console log streams are empty. Activites will output here.</span>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* VIEW F: MULTI-AI SWITCHER & CONTROL CENTER */}
            {activeTab === "ai" && (
              <motion.div
                key="ai"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6 max-w-5xl mx-auto py-4"
              >
                {/* Header overview banner */}
                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-center space-x-3.5">
                    <div className="h-11 w-11 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center shrink-0">
                      <Cpu className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div>
                      <h2 className="text-sm font-black uppercase tracking-wider text-slate-100">Enterprise Multi-AI Switching Control Center</h2>
                      <p className="text-[11px] text-slate-400">Manage 6 distinct cognitive providers with priority ordering, health check telemetry, and live failover.</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3 self-end md:self-auto">
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">Auto Failover:</span>
                    <button
                      id="btn-toggle-failover"
                      onClick={() => handleToggleAutoFailover(!config.autoFailoverEnabled)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${config.autoFailoverEnabled ? "bg-cyan-500" : "bg-slate-800"}`}
                    >
                      <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${config.autoFailoverEnabled ? "translate-x-5" : "translate-x-0"}`} />
                    </button>
                  </div>
                </div>

                {/* Sub grid layout: Providers & Priorities */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left segment (5 Columns) - Select Active & Priorities */}
                  <div className="lg:col-span-5 space-y-5">
                    {/* Select Active Dropdown block */}
                    <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl">
                      <span className="text-xs uppercase font-extrabold pb-3 block border-b border-[#1b235d] mb-4 text-slate-300">
                        🎯 Select Active AI Engine
                      </span>
                      
                      <div className="space-y-2">
                        <label className="text-[10px] text-slate-400 uppercase tracking-wide block font-semibold">Cognitive Agent Provider:</label>
                        <select
                          id="active-ai-select"
                          value={config.activeAiProvider || "gemini"}
                          onChange={(e) => handleUpdateActiveAiProvider(e.target.value)}
                          className="w-full px-4 py-2 bg-[#070b1d] border border-[#1a245f] rounded-xl text-xs text-cyan-400 font-bold focus:outline-none focus:border-cyan-500"
                        >
                          <option value="gemini">Gemini AI (Google Studio)</option>
                          <option value="groq">Groq AI (Ultra-fast Inference)</option>
                          <option value="openrouter">OpenRouter AI (Any open-source models)</option>
                          <option value="deepseek">DeepSeek AI (Super Cost Efficient)</option>
                          <option value="ollama">Ollama Local AI (GPU/CPU Offline Private)</option>
                          <option value="huggingface">HuggingFace API (Serverless weights)</option>
                        </select>
                        <p className="text-[10px] text-slate-500 leading-normal mt-1">
                          All helpdesk classification, vision screenshots, and chatbot loops will pass through the active engine first.
                        </p>
                      </div>
                    </div>

                    {/* Routing Failover Priority block */}
                    <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl">
                      <span className="text-xs uppercase font-extrabold pb-3 block border-b border-[#1b235d] mb-4 text-slate-300">
                        🔄 AI Failover Priority Sequencer
                      </span>
                      <p className="text-[10px] text-slate-500 mb-3">
                        Drag or sort providers below. If any active model encounters rate limits or quotas, the system instantly cascades to the next healthy provider.
                      </p>

                      <div className="space-y-2">
                        {localPriorityOrder && localPriorityOrder.map((prov, i) => {
                          const status = config.aiProviderStatuses?.[prov];
                          const isOnline = status?.status === "online";
                          
                          return (
                            <div key={prov} className="flex items-center justify-between p-2.5 bg-[#070b1d] border border-[#172052] rounded-xl">
                              <div className="flex items-center space-x-2.5">
                                <span className="font-mono text-xs text-slate-500 font-bold">#{i + 1}</span>
                                <div className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-red-500"}`} />
                                <span className="text-xs font-bold text-slate-200 capitalize">{prov === "gemini" ? "Gemini AI" : prov}</span>
                              </div>

                              <div className="flex items-center space-x-1">
                                <button
                                  type="button"
                                  disabled={i === 0}
                                  onClick={() => {
                                    const newList = [...localPriorityOrder];
                                    const swapIdx = i - 1;
                                    const temp = newList[i];
                                    newList[i] = newList[swapIdx];
                                    newList[swapIdx] = temp;
                                    setLocalPriorityOrder(newList);
                                  }}
                                  className="p-1 px-1.5 bg-[#0f1437] hover:bg-slate-800 disabled:opacity-20 text-slate-400 hover:text-white rounded-lg text-[10px]"
                                  title="Move Up priority"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  disabled={i === localPriorityOrder.length - 1}
                                  onClick={() => {
                                    const newList = [...localPriorityOrder];
                                    const swapIdx = i + 1;
                                    const temp = newList[i];
                                    newList[i] = newList[swapIdx];
                                    newList[swapIdx] = temp;
                                    setLocalPriorityOrder(newList);
                                  }}
                                  className="p-1 px-1.5 bg-[#0f1437] hover:bg-slate-800 disabled:opacity-20 text-slate-400 hover:text-white rounded-lg text-[10px]"
                                  title="Move Down priority"
                                >
                                  ▼
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveAiSettings()}
                        disabled={isSavingAiConfig}
                        className="w-full mt-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-slate-100 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 transition"
                      >
                        {isSavingAiConfig ? "Saving Seq..." : "✓ Apply Priority Sequence"}
                      </button>
                    </div>
                  </div>

                  {/* Right segment (7 Columns) - Provider Credentials Custom forms & Guide Panel */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Providers selector bar */}
                    <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl">
                      <div className="flex flex-wrap gap-1.5 pb-3 border-b border-[#1b235e] mb-4">
                        {["gemini", "groq", "openrouter", "deepseek", "ollama", "huggingface"].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setEditingProvider(p)}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-mono tracking-wider font-bold uppercase transition border ${editingProvider === p ? "bg-indigo-600/30 text-indigo-300 border-indigo-500" : "bg-[#070b1d] text-slate-500 border-transparent hover:text-slate-300"}`}
                          >
                            {p === "huggingface" ? "HF Weights" : p}
                          </button>
                        ))}
                      </div>

                      {/* Config Form for editingProvider */}
                      {localAiProviders && localAiProviders[editingProvider] && (
                        <div className="space-y-4">
                          <div className="p-3.5 bg-[#070b1d] border border-[#182158] rounded-xl flex items-center justify-between">
                            <div>
                              <span className="text-[10px] text-slate-400 uppercase tracking-widest block font-bold">Configuring Engine:</span>
                              <strong className="text-xs uppercase text-slate-200 capitalize">{editingProvider === "gemini" ? "Gemini AI" : editingProvider}</strong>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-[#10294e] border border-cyan-500/20 text-cyan-300 font-mono text-[9px]">ACTIVE FORM</span>
                          </div>

                          <div className="space-y-3">
                            {editingProvider !== "ollama" ? (
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Secret API Token / Key:</label>
                                <input
                                  type="password"
                                  placeholder={editingProvider === "gemini" ? "APIzaSy... (Rotating keys configured on onboarding wizard)" : `Secret key for ${editingProvider}`}
                                  value={localAiProviders[editingProvider].apiKey || ""}
                                  onChange={(e) => {
                                    const cloned = { ...localAiProviders };
                                    cloned[editingProvider].apiKey = e.target.value;
                                    setLocalAiProviders(cloned);
                                  }}
                                  className="w-full px-4 py-2.5 bg-[#070b1d] border border-[#1a245f] rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500 placeholder-slate-600"
                                />
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <label className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Local Ollama API Endpoint Port URL:</label>
                                <input
                                  type="text"
                                  placeholder="http://localhost:11434"
                                  value={localAiProviders[editingProvider].endpoint || ""}
                                  onChange={(e) => {
                                    const cloned = { ...localAiProviders };
                                    cloned[editingProvider].endpoint = e.target.value;
                                    setLocalAiProviders(cloned);
                                  }}
                                  className="w-full px-4 py-2.5 bg-[#070b1d] border border-[#1a245f] rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                                />
                              </div>
                            )}

                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Default Model Designation / Engine Alias:</label>
                              <input
                                type="text"
                                value={localAiProviders[editingProvider].model || ""}
                                onChange={(e) => {
                                  const cloned = { ...localAiProviders };
                                  cloned[editingProvider].model = e.target.value;
                                  setLocalAiProviders(cloned);
                                }}
                                className="w-full px-4 py-2.5 bg-[#070b1d] border border-[#1a245f] rounded-xl text-xs text-slate-100 font-mono focus:outline-none focus:border-indigo-500 placeholder-slate-705"
                              />
                            </div>
                          </div>

                          {/* Dynamic Guide panel for each provider */}
                          <div className="p-4 bg-slate-950/50 border border-slate-900 rounded-xl space-y-2 text-xs text-slate-400">
                            <span className="font-bold text-[#fb7185] block uppercase text-[10px] tracking-widest">Setup Instructions:</span>
                            {editingProvider === "gemini" && (
                              <p>
                                Visit <b>Google AI Studio</b> dashboard to claim free Gemini credentials. Supports native multi-key failover arrays. Check onboarding wizard to add more rotating keys.
                              </p>
                            )}
                            {editingProvider === "groq" && (
                              <p>
                                Generate a key inside <b>Console Groq</b>. High-throughput models like <code>llama-3.3-70b-versatile</code> handles complex classification tasks super fast.
                              </p>
                            )}
                            {editingProvider === "openrouter" && (
                              <p>
                                Connect with your keys at <b>OpenRouter.ai</b>. Explore hundred open-source weights. Free-tier models like <code>meta-llama/llama-3-8b-instruct:free</code> are robust.
                              </p>
                            )}
                            {editingProvider === "deepseek" && (
                              <p>
                                Create credentials at <b>platform.deepseek.com</b>. The <code>deepseek-chat</code> API (DeepSeek V3 model) gives top-notch cognitive support at fraction of standard cloud fees.
                              </p>
                            )}
                            {editingProvider === "ollama" && (
                              <p>
                                Run <code>ollama serve</code> background helper on your machine GPU/CPU. Local port `11434` exposes a complete standalone OpenAI compatible endpoint. No API keys are needed!
                              </p>
                            )}
                            {editingProvider === "huggingface" && (
                              <p>
                                Claim Read scope tickets in your <b>HuggingFace profile keys</b> and write complete repository models mapping (e.g. <code>mistralai/Mistral-7B-Instruct-v0.2</code>).
                              </p>
                            )}
                          </div>

                          {/* Dynamic Action Buttons */}
                          <div className="pt-2 flex justify-between items-center">
                            <button
                              type="button"
                              onClick={() => {
                                if (editingProvider === "gemini") window.open("https://aistudio.google.com/", "_blank");
                                else if (editingProvider === "groq") window.open("https://console.groq.com/", "_blank");
                                else if (editingProvider === "openrouter") window.open("https://openrouter.ai/", "_blank");
                                else if (editingProvider === "deepseek") window.open("https://platform.deepseek.com/", "_blank");
                                else if (editingProvider === "huggingface") window.open("https://huggingface.co/settings/tokens", "_blank");
                                else window.open("https://ollama.com/", "_blank");
                              }}
                              className="px-3 py-1.5 bg-[#12163b] hover:bg-indigo-950 text-indigo-400 border border-indigo-500/10 hover:border-indigo-500 rounded-lg text-xs font-semibold transition flex items-center space-x-1"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                              <span>How to get API key?</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSaveAiSettings()}
                              disabled={isSavingAiConfig}
                              className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow transition"
                            >
                              {isSavingAiConfig ? "Saving..." : "✓ Save Configurations"}
                            </button>
                          </div>

                          {aiSuccessMessage && (
                            <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-[11px] text-emerald-300">
                              {aiSuccessMessage}
                            </div>
                          )}
                          {aiErrorMessage && (
                            <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-xl text-[11px] text-red-300">
                              {aiErrorMessage}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Latency & Diagnostic dashboard bar */}
                <div className="bg-[#0c102c] border border-[#1a2254] rounded-2xl p-5 shadow-xl font-sans">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 pb-3 border-b border-[#1b235e] mb-4">
                    <div>
                      <span className="text-xs uppercase font-extrabold text-slate-300 block">🩺 Live API Health Diagnostics Dashboard</span>
                      <span className="text-[10px] text-slate-500">Telemetry tracking across 6 providers. Verify response times and quota constraints securely.</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleRunImmediateDiagnosis}
                      disabled={isTestingProviders}
                      className="px-4 py-2 bg-[#171d47] hover:bg-cyan-950 border border-indigo-500/15 hover:border-cyan-500 text-xs font-bold text-slate-200 rounded-xl flex items-center space-x-1.5 transition self-end md:self-auto"
                    >
                      {isTestingProviders ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                          <span>Sweeping...</span>
                        </>
                      ) : (
                        <>
                          <Activity className="w-3.5 h-3.5 text-rose-500" />
                          <span>Run Diagnostics sweep</span>
                        </>
                      )}
                    </button>
                  </div>

                  {testResultFeedback && (
                    <div className="mb-4 p-3 bg-indigo-950/30 border border-indigo-500/20 rounded-xl text-xs text-indigo-300 font-sans">
                      {testResultFeedback}
                    </div>
                  )}

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-3 pt-2">
                    {["gemini", "groq", "openrouter", "deepseek", "ollama", "huggingface"].map((provKey) => {
                      const status = config.aiProviderStatuses?.[provKey];
                      const isOnline = status?.status === "online";
                      const latency = status?.latency || 0;
                      const quota = status?.quotaStatus || "Active";
                      const isCurrent = config.activeAiProvider === provKey;

                      return (
                        <div key={provKey} className={`p-3 rounded-2xl border transition-all ${isCurrent ? "bg-cyan-950/20 border-cyan-500/40" : "bg-[#070b1d] border-[#131a47]"}`}>
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-900 mb-2 font-bold">
                            <span className="text-[10px] uppercase text-slate-200 block truncate">{provKey === "gemini" ? "Gemini AI" : provKey}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.2 rounded bg-cyan-600 text-[8px] font-mono text-white leading-none uppercase shrink-0">ACTIVE</span>
                            )}
                          </div>

                          <div className="space-y-1 font-mono text-[10px]">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Status:</span>
                              <strong className={isOnline ? "text-emerald-400" : "text-rose-500"}>{isOnline ? "ONLINE" : "OFFLINE"}</strong>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Latency:</span>
                              <strong className={isOnline ? "text-slate-300" : "text-slate-500"}>{isOnline ? `${latency}ms` : "—"}</strong>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">Quota:</span>
                              <strong className={quota === "Active" ? "text-cyan-400" : "text-[#fb7185]"}>{quota}</strong>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
