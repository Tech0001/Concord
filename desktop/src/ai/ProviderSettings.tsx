import { ChatGPTSettings } from "./ChatGPTSettings.tsx";
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  FileText,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  Wallet,
} from "lucide-react";
import { api } from "../lib/ipc.ts";
import { Button } from "../ui/Button.tsx";
import { Chip } from "../ui/Chip.tsx";
import { Select } from "../ui/Select.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useToast } from "../ui/Toasts.tsx";
import { formatUsd, isOpenRouterProvider } from "./balance.ts";
import { IndexControl } from "./IndexControl.tsx";
import type { AiBalance, AiConfig, AiTask, Provider } from "./types.ts";
import "./ai.css";

function AccountCredits({
  task,
  refreshKey,
}: {
  task: AiTask;
  refreshKey: number;
}) {
  const [balance, setBalance] = useState<AiBalance | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setBalance(await api.aiBalance(task));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [task]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (balance && (!balance.supported || !balance.hasKey)) return null;

  const account = balance?.account ?? null;
  const key = balance?.key ?? null;
  const hasAccountBalance = account != null && account.totalCredits > 0;
  const hasKeyLimit = key?.limit != null && key.limit > 0 && key.remaining != null;
  const primaryRemaining = account
    ? account.remaining
    : hasKeyLimit
      ? key!.remaining!
      : null;
  const primaryUsed = account
    ? account.totalUsage
    : hasKeyLimit
      ? Math.max(0, key!.limit! - key!.remaining!)
      : null;
  const primaryTotal = account
    ? account.totalCredits
    : hasKeyLimit
      ? key!.limit!
      : null;
  const stats = [
    key?.usageDaily != null ? ["Today", formatUsd(key.usageDaily)] : null,
    key?.usageWeekly != null ? ["This week", formatUsd(key.usageWeekly)] : null,
    key?.usageMonthly != null ? ["This month", formatUsd(key.usageMonthly)] : null,
    key?.usage != null ? ["All time", formatUsd(key.usage)] : null,
  ].filter((x): x is [string, string] => x !== null);

  return (
    <div className="ai-credits" aria-label="Account credits and usage">
      <div className="ai-credits-head">
        <div className="ai-credits-title">
          <Wallet size={15} aria-hidden />
          <strong>{balance?.provider || "OpenRouter"} credits &amp; usage</strong>
          {key?.isFreeTier && !hasAccountBalance && <Chip>Free tier</Chip>}
          {key?.limitReset && <Chip>Resets {key.limitReset}</Chip>}
        </div>
        <div className="ai-credits-actions">
          <Button
            size="sm"
            variant="ghost"
            icon={RefreshCw}
            disabled={loading}
            onClick={() => void load()}
          >
            {loading ? "Checking…" : "Refresh"}
          </Button>
          {balance?.manageUrl && (
            <Button
              size="sm"
              variant="ghost"
              icon={ExternalLink}
              onClick={() =>
                void api.openExternal(balance.manageUrl!).catch(toast.error)
              }
            >
              Credits
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <p className="ai-credits-note">{error}</p>
      ) : !balance ? (
        <p className="ai-credits-note">Checking balance…</p>
      ) : (
        <>
          {primaryRemaining != null && primaryTotal != null && primaryUsed != null && (
            <div className="ai-credits-main">
              <div className="ai-credits-summary">
                <span className="ai-credits-amount num">
                  {formatUsd(primaryRemaining)} left
                </span>
                <span className="ai-credits-sub num">
                  {formatUsd(primaryUsed)} used of {formatUsd(primaryTotal)}{" "}
                  {account ? "account credits" : "key limit"}
                </span>
              </div>
              {primaryTotal > 0 && (
                <progress
                  aria-label="Credits used"
                  max={primaryTotal}
                  value={Math.min(primaryTotal, primaryUsed)}
                />
              )}
              {account && hasKeyLimit && (
                <p className="ai-credits-note num">
                  Key limit: {formatUsd(key!.remaining!)} left of{" "}
                  {formatUsd(key!.limit!)}
                </p>
              )}
            </div>
          )}

          {stats.length > 0 && (
            <div className="ai-credits-stats">
              {stats.map(([label, amount]) => (
                <div className="ai-credits-stat" key={label}>
                  <span>{label}</span>
                  <strong className="num">{amount}</strong>
                </div>
              ))}
            </div>
          )}

          {primaryRemaining == null && (
            <p className="ai-credits-note">
              Set a credit limit on this API key in OpenRouter to show remaining
              balance here, or click Credits to view your full account balance.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ProviderEditor({
  task,
  value,
  chatLabel,
  onSaved,
}: {
  task: AiTask;
  value: Provider;
  chatLabel?: string;
  onSaved: (c: AiConfig) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [key, setKey] = useState("");
  const [removeKey, setRemoveKey] = useState(false);
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [balanceVersion, setBalanceVersion] = useState(0);
  const toast = useToast();

  useEffect(() => {
    setDraft(value);
    setKey("");
    setRemoveKey(false);
  }, [
    value.enabled,
    value.kind,
    value.baseUrl,
    value.model,
    value.accountId,
    value.connected,
    value.hasKey,
    value.local,
  ]);

  const isSummary = task === "summary";
  const builtin = draft.kind === "builtin";
  const cli = draft.kind === "codex" || draft.kind === "claude-code";
  const chatgpt = draft.kind === "chatgpt";
  const dirty =
    draft.enabled !== value.enabled ||
    draft.kind !== value.kind ||
    draft.baseUrl !== value.baseUrl ||
    draft.model !== value.model ||
    (draft.accountId ?? "") !== (value.accountId ?? "") ||
    !!key ||
    removeKey;

  const changed = (kind: Provider["kind"]) => {
    setDraft({
      ...draft,
      kind,
      baseUrl:
        kind === "codex" || kind === "claude-code"
          ? ""
          : kind === "chatgpt"
            ? "https://api.openai.com/v1"
            : kind === "openrouter"
              ? "https://openrouter.ai/api/v1"
              : kind === "custom"
                ? draft.kind === "custom"
                  ? draft.baseUrl
                  : "http://127.0.0.1:8000/v1"
                : "http://127.0.0.1:11434/v1",
      model:
        kind === "codex" || kind === "claude-code"
          ? "default"
          : kind === "builtin"
            ? "Qwen3-Embedding-0.6B-Q8_0"
            : "",
      enabled:
        kind === "builtin" ||
        kind === "codex" ||
        kind === "claude-code" ||
        draft.enabled,
      hasKey: false,
      accountId: "",
      connected: false,
    });
    setKey("");
    setRemoveKey(true);
    setModels([]);
    setMessage("");
  };

  const save = async (override?: Provider, keyOverride?: string | null) => {
    const next = override ?? draft;
    const nextKey =
      keyOverride !== undefined ? keyOverride : removeKey ? "" : key || null;
    const c = await api.aiSaveProvider(task, next, nextKey);
    onSaved(c);
    return c;
  };

  const toggleSeparateSummary = async (enabled: boolean) => {
    setDraft((old) => ({ ...old, enabled }));
    setMessage("");
    if (!enabled && value.enabled) {
      setBusy(true);
      try {
        await save({ ...value, enabled: false }, null);
        setMessage("Summaries now use your Chat model.");
      } catch (e) {
        toast.error(e);
      } finally {
        setBusy(false);
      }
    }
  };

  const action = async (what: "save" | "models" | "check") => {
    setBusy(true);
    setMessage("");
    try {
      if (cli && what === "check") {
        const tried = await api.aiTryProvider(task, draft, null);
        if (tried.error) throw new Error(tried.error);
        await save();
        setMessage(tried.message || "Connected");
        return;
      }
      await save();
      if (what === "models") {
        setModels(await api.aiModels(task));
        setMessage("Model list loaded. Choose a model, then save.");
      } else if (what === "check") {
        setMessage((await api.aiCheck(task)).message);
        setBalanceVersion((v) => v + 1);
      } else {
        setMessage("Saved");
        setBalanceVersion((v) => v + 1);
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const taskLabel =
    task === "embedding" ? "embedding" : isSummary ? "summary" : "chat";

  return (
    <div className="provider-editor">
      {isSummary ? (
        <Switch
          checked={draft.enabled}
          disabled={busy}
          onChange={(enabled) => void toggleSeparateSummary(enabled)}
          hint={
            draft.enabled
              ? "Recording summaries (manual and automatic) use this provider instead of Chat."
              : `Using your Chat model (${chatLabel || "not configured yet"}). Turn on to run summaries on a different model or server, such as a local or LAN oMLX server.`
          }
        >
          Use a separate model for summaries
        </Switch>
      ) : (
        <p className="settings-note">
          {task === "embedding"
            ? "Powers Search → By meaning and archive retrieval in Ask Concord. Independent of your chat model."
            : "Answers questions in Ask Concord and suggests note tags. Also used for summaries unless a separate summary model is enabled below."}
        </p>
      )}
      {isSummary && !draft.enabled ? (
        message ? <small role="status">{message}</small> : null
      ) : (
        <>
          <label className="field">
            <span>Provider</span>
            <Select
              label={`${task} provider`}
              value={draft.kind}
              onChange={(v) => changed(v as Provider["kind"])}
              options={[
                ...(task === "embedding"
                  ? [
                      {
                        value: "builtin",
                        label: "Built-in local · Qwen3 Embedding (recommended)",
                      },
                    ]
                  : []),
                ...(task !== "embedding"
                  ? [
                      {
                        value: "codex",
                        label: "Codex CLI · ChatGPT subscription",
                      },
                      {
                        value: "claude-code",
                        label: "Claude Code CLI · Claude subscription",
                      },
                      {
                        value: "chatgpt",
                        label: "ChatGPT · sign in with your account",
                      },
                    ]
                  : []),
                { value: "local", label: "Local server · Ollama / LM Studio" },
                { value: "openrouter", label: "OpenRouter" },
                {
                  value: "custom",
                  label: "Custom / network server · OpenAI-compatible",
                },
              ]}
            />
          </label>
          {builtin ? (
            <Switch
              checked={draft.enabled}
              onChange={(enabled) => setDraft((old) => ({ ...old, enabled }))}
              hint="Uses your GPU automatically when supported; otherwise runs on CPU. No API key needed."
            >
              Enable built-in semantic search
            </Switch>
          ) : (
            <>
              {cli && (
                <p className="settings-note">
                  Uses your installed, signed-in{" "}
                  {draft.kind === "codex" ? "Codex" : "Claude Code"}. Sign in
                  with{" "}
                  <code>
                    {draft.kind === "codex"
                      ? "codex login"
                      : "claude auth login"}
                  </code>
                  , then click Test {taskLabel}. Use <code>default</code> for
                  its default model, or enter any model available to your
                  account. Concord never stores your subscription credentials.
                </p>
              )}
              {chatgpt && (
                <ChatGPTSettings
                  accountId={draft.accountId || ""}
                  onAccount={(id, ready) =>
                    setDraft((old) => ({
                      ...old,
                      accountId: id,
                      model: old.accountId === id ? old.model : "",
                      enabled: ready,
                      connected: ready,
                    }))
                  }
                />
              )}
              {!isSummary && (
                <Switch
                  checked={draft.enabled}
                  onChange={(enabled) =>
                    setDraft((old) => ({ ...old, enabled }))
                  }
                >
                  Enable{" "}
                  {task === "embedding" ? "this embedding provider" : "chat"}
                </Switch>
              )}
              {!chatgpt && !cli && (
                <>
                  <label className="field">
                    <span>API base URL</span>
                    <input
                      aria-label={`${task} API base URL`}
                      value={draft.baseUrl}
                      readOnly={draft.kind === "openrouter"}
                      placeholder={
                        draft.kind === "custom"
                          ? "e.g. http://192.168.1.10:8000/v1"
                          : "http://127.0.0.1:11434/v1"
                      }
                      onChange={(e) =>
                        setDraft((old) => ({ ...old, baseUrl: e.target.value }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>
                      API key{" "}
                      {value.hasKey && draft.kind === value.kind && "· saved"}
                    </span>
                    <input
                      type="password"
                      autoComplete="off"
                      aria-label={`${task} API key`}
                      placeholder={
                        value.hasKey
                          ? "Leave blank to keep saved key"
                          : "Optional for local or network servers"
                      }
                      value={key}
                      onChange={(e) => {
                        setKey(e.target.value);
                        setRemoveKey(false);
                      }}
                    />
                  </label>
                  {value.hasKey && (
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={removeKey}
                        onChange={(e) => {
                          setRemoveKey(e.target.checked);
                          setKey("");
                        }}
                      />{" "}
                      Remove saved key
                    </label>
                  )}
                  {value.hasKey &&
                    draft.kind === value.kind &&
                    isOpenRouterProvider(value) && (
                      <AccountCredits
                        task={task}
                        refreshKey={balanceVersion}
                      />
                    )}
                </>
              )}
              <label className="field">
                <span>Model</span>
                <input
                  aria-label={`${task} model`}
                  list={`${task}-models`}
                  value={draft.model}
                  placeholder={
                    task === "embedding"
                      ? "An embedding model, such as qwen3-embedding:0.6b"
                      : isSummary
                        ? "Choose or enter a summary model ID (e.g. Qwen3.6-35B-A3B-4bit)"
                        : "Choose or enter a chat model ID"
                  }
                  onChange={(e) =>
                    setDraft((old) => ({ ...old, model: e.target.value }))
                  }
                />
                <datalist id={`${task}-models`}>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </datalist>
              </label>
              <p className="settings-note">
                {cli
                  ? "Requests go through the CLI to its provider. Subscription limits apply. Embeddings stay with your separate search provider."
                  : chatgpt
                    ? "Model choices come from the selected ChatGPT account. Requests use that account’s plan or credits."
                    : draft.kind === "local"
                      ? "Requests go to a server on this computer."
                      : task === "embedding"
                        ? "Indexing sends passages to this provider. Semantic searches send the query; the vector index stays on this computer."
                        : isSummary
                          ? "Recording summaries send transcript text to this provider only. Chat and embeddings keep using their own settings."
                          : "Chat sends your messages and selected library excerpts to this provider. Provider usage may incur charges."}
              </p>
            </>
          )}
          <div className="ai-actions">
            <Button
              variant={dirty ? "primary" : "secondary"}
              icon={Save}
              disabled={busy}
              onClick={() => void action("save")}
            >
              Save {taskLabel} settings
            </Button>
            {!builtin && (
              <>
                <Button
                  icon={RefreshCw}
                  disabled={busy}
                  onClick={() => void action("models")}
                >
                  Load models
                </Button>
                <Button
                  icon={Check}
                  disabled={
                    busy ||
                    !draft.enabled ||
                    !draft.model ||
                    (chatgpt && !draft.connected)
                  }
                  onClick={() => void action("check")}
                >
                  Test {taskLabel}
                </Button>
              </>
            )}
            {message && <small role="status">{message}</small>}
          </div>
        </>
      )}
    </div>
  );
}

export function ProviderSettings({ onChanged }: { onChanged?: () => void }) {
  const [config, setConfig] = useState<AiConfig>();
  const toast = useToast();

  useEffect(() => {
    api.aiConfig().then(setConfig).catch(toast.error);
  }, [toast]);

  const saved = (next: AiConfig) => {
    setConfig(next);
    onChanged?.();
  };

  const chatLabel =
    config?.chat.enabled && config.chat.model
      ? `${config.chat.kind} · ${config.chat.model}`
      : "not configured yet";

  return (
    <>
      <section className="settings-section">
        <header>
          <span className="settings-icon">
            <Search size={17} aria-hidden />
          </span>
          <h2>Search &amp; Embeddings</h2>
        </header>
        <div className="settings-body">
          {config ? (
            <ProviderEditor
              task="embedding"
              value={config.embedding}
              onSaved={saved}
            />
          ) : (
            <p className="muted">Loading…</p>
          )}
          <div className="settings-divider-block">
            <IndexControl showClear />
          </div>
        </div>
      </section>

      <section className="settings-section">
        <header>
          <span className="settings-icon">
            <MessageCircle size={17} aria-hidden />
          </span>
          <h2>Chat</h2>
        </header>
        <div className="settings-body">
          {config ? (
            <ProviderEditor task="chat" value={config.chat} onSaved={saved} />
          ) : (
            <p className="muted">Loading…</p>
          )}
          <p className="settings-note">
            API keys are stored in a private file on this computer, outside the
            library database.
          </p>
        </div>
      </section>

      <section className="settings-section">
        <header>
          <span className="settings-icon">
            <FileText size={17} aria-hidden />
          </span>
          <h2>Summaries</h2>
        </header>
        <div className="settings-body">
          {config ? (
            <ProviderEditor
              task="summary"
              value={config.summary}
              chatLabel={chatLabel}
              onSaved={saved}
            />
          ) : (
            <p className="muted">Loading…</p>
          )}
        </div>
      </section>
    </>
  );
}
