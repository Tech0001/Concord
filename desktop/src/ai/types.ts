export type ChatContext = "archive" | "recording" | "help" | "none";
export type AiTask = "embedding" | "chat" | "summary";
export type Provider = {
  enabled: boolean;
  kind: "builtin" | "local" | "openrouter" | "custom" | "chatgpt" | "codex" | "claude-code";
  baseUrl: string;
  model: string;
  accountId?: string;
  connected?: boolean;
  cliInstalled?: boolean;
  hasKey: boolean;
  local: boolean;
};
export type AiConfig = { embedding: Provider; chat: Provider; summary: Provider };
export type AiBalance = {
  supported: boolean;
  hasKey?: boolean;
  provider?: string;
  currency?: string;
  account?: { totalCredits: number; totalUsage: number; remaining: number } | null;
  key?: {
    limit: number | null;
    remaining: number | null;
    limitReset: string | null;
    usage: number | null;
    usageDaily: number | null;
    usageWeekly: number | null;
    usageMonthly: number | null;
    isFreeTier: boolean;
  } | null;
  manageUrl?: string;
};
export type SearchFilter = {
  category?: string;
  exact: boolean;
  kind: string;
  channel: string;
  speaker: string;
  from: string;
  to: string;
  tag: string;
  mediaId: string;
};
export const EMPTY_FILTER: SearchFilter = {
  exact: false,
  kind: "",
  channel: "",
  speaker: "",
  from: "",
  to: "",
  tag: "",
  mediaId: "",
};
export type ResearchHit = {
  marked?: string | null;
  speaker?: string | null;
  speaker_name?: string | null;
  speaker_color?: string | null;
  kind: "recording" | "document" | "note";
  id: string;
  title: string;
  channel: string;
  date: string;
  text: string;
  start: number | null;
  end: number | null;
  score: number;
};
export type FilterOptions = {
  channels: { channel: string }[];
  speakers: { id: string; name: string }[];
  tags: { tag: string }[];
};
export type IndexStatus = {
  device?: string | null;
  modelReady: boolean;
  indexed: number;
  total: number;
  chunks: number;
  dimensions: number | null;
  job: {
    id: string;
    status: string;
    message: string;
    done: number;
    total: number;
  } | null;
};
export type Conversation = {
  id: string;
  title: string;
  pinned: number;
  updated_at: string;
  messages: number;
};
export type ChatMessage = {
  context_kind?: ChatContext;
  context_media_id?: string;
  context_status?: string;
  id: string;
  role: "user" | "assistant";
  content: string;
  model: string;
  sources: ResearchHit[];
  starred: number;
  error: number;
  created_at: string;
};
export type ChatDetail = {
  conversation: Conversation;
  messages: ChatMessage[];
};
export type Summary = {
  media_id: string;
  content: string;
  model: string;
  created_at: string;
};
export const chatReady = (p?: Provider) =>
  !!p?.enabled && !!p.model && (p.kind !== "openrouter" || p.hasKey) && (p.kind !== "chatgpt" || !!p.connected) && (p.cliInstalled !== false);
export const summaryProvider = (c?: AiConfig): Provider | undefined =>
  c?.summary.enabled ? c.summary : c?.chat;

export type SummaryJob = {id:string;media_id:string;model:string;status:string;message:string;done:number;total:number;created_at:string};
export type SummaryState = {summary:Summary|null;job:SummaryJob|null};

export type ChatGPTAccount = { id:string; label:string; email:string; connected:boolean; planEnabled:boolean; welcomeSeen:boolean };
export type ChatGPTStatus = { accounts:ChatGPTAccount[]; pending:{attemptId:string;running:boolean;message:string;error:string;accountId:string} };
