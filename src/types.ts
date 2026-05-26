export interface Message {
  id: string;
  sender: 'customer' | 'ai' | 'agent' | 'system';
  text: string;
  timestamp: string;
  media?: {
    file_id: string;
    media_type: 'photo' | 'document' | 'video' | 'voice' | 'audio' | 'sticker';
    caption?: string;
    analysis?: {
      detectedIssue: string;
      aiAnalysis: string;
      suggestedFix: string;
      containsSensitiveData?: boolean;
    };
  };
}

export interface SupportAgent {
  id: string;
  name: string;
  status: 'online' | 'offline' | 'away';
  lastActive?: string;
}

export interface ResolvedTicket {
  ticketId: string;
  customerChatId: string;
  customerName: string;
  issue: string;
  resolution: string;
  closedAt: string;
  agentName?: string;
}

export interface Conversation {
  customerChatId: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  handoverActive: boolean;
  messages: Message[];
  lastActivity: string;
  priority?: 'urgent' | 'normal' | 'muted';
  tags?: string[];
  muted?: boolean;
  assignedAgentId?: string;
  notes?: string;
  csatRating?: number; // 1-5 customer feedback rating
  summarizedIssue?: string;
}

export interface AIProviderConfig {
  apiKey?: string;
  keys?: string[]; // array for Gemini rotation
  model: string;
  endpoint?: string; // used for Ollama
}

export interface AIProviderStatus {
  status: 'online' | 'offline';
  latency: number;
  lastCheck: string;
  errorMsg?: string;
  quotaStatus: 'Active' | 'Exceeded';
}

export interface AppConfig {
  geminiConnected: boolean;
  telegramConnected: boolean;
  telegramBotToken?: string;
  telegramChatId?: string; // core/fallback agent chat ID
  agentChatIds?: string;   // comma-separated extra agent chat IDs (legacy)
  agentStatus: 'online' | 'offline' | 'away';
  handoverActive: boolean; // default/global handover trigger state
  personalityMode: 'Professional' | 'Friendly' | 'Fast Support' | 'Premium VIP' | 'Technical Expert';
  geminiKeys: string[]; // multi key rotation array
  agents: SupportAgent[]; // dynamic enterprise support agents
  aiMemoryTags: Record<string, string>; // learned resolution patterns
  bannedUsers: string[]; // list of banned telegram user ids
  // New Version 3.01 Multi-AI switching properties
  activeAiProvider: string;
  aiPriorityOrder: string[];
  aiProviders: Record<string, AIProviderConfig>;
  aiProviderStatuses?: Record<string, AIProviderStatus>;
  autoFailoverEnabled: boolean;
}

export interface SystemLog {
  id: string;
  text: string;
  timestamp: string;
  type: 'info' | 'success' | 'warn' | 'error' | 'webhook';
}

export interface DashboardResponse {
  config: AppConfig;
  conversations: Record<string, Conversation>;
  logs: SystemLog[];
  resolvedTickets: ResolvedTicket[];
  metrics: {
    totalCustomers: number;
    activeHandovers: number;
    totalMessages: number;
    pendingCount: number;
    onlineAgentsCount: number;
    resolvedTicketsCount: number;
    averageCsat: number;
  };
}
