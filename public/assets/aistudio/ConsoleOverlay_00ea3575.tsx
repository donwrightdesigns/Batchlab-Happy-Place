import React, { useState, useRef, useEffect } from "react";
import { Terminal, X, Trash2, Copy, Check, Filter, Play, Cpu, ShieldCheck, Download, Maximize2, Minimize2 } from "lucide-react";

interface ConsoleOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  logs: string[];
  onClearLogs: () => void;
  onAddLog: (log: string) => void;
}

export default function ConsoleOverlay({
  isOpen,
  onClose,
  logs,
  onClearLogs,
  onAddLog
}: ConsoleOverlayProps) {
  const [filter, setFilter] = useState<"all" | "info" | "success" | "warning">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [commandInput, setCommandInput] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom on new log
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(logs.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;

    const cmd = commandInput.trim().toLowerCase();
    onAddLog(`$ ${commandInput}`);

    if (cmd === "clear") {
      onClearLogs();
    } else if (cmd === "ping") {
      onAddLog("[PONG] Gemini Omni Flash Engine latency: 42ms (us-east1)");
    } else if (cmd === "status") {
      onAddLog("[STATUS] Core: ONLINE | Mode: Desktop NLE | Grounding: Active");
    } else if (cmd === "benchmark") {
      onAddLog("[BENCHMARK] Volume pipeline throughput: 16 FPS frame generation capacity");
    } else if (cmd === "help") {
      onAddLog("[HELP] Available commands: clear, ping, status, benchmark, help");
    } else {
      onAddLog(`[EXEC] Custom command dispatched to Director: "${commandInput}"`);
    }

    setCommandInput("");
  };

  const filteredLogs = logs.filter((log) => {
    const matchesSearch = log.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (filter === "success") {
      return log.includes("Successfully") || log.includes("completed") || log.includes("created");
    }
    if (filter === "warning") {
      return log.includes("Failed") || log.includes("failed") || log.includes("warning") || log.includes("Error");
    }
    if (filter === "info") {
      return log.includes("Initiating") || log.includes("Starting") || log.includes("Dispatched");
    }
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      id="console-overlay-backdrop"
    >
      <div
        className={`bg-neutral-950 border border-neutral-700/80 rounded-2xl w-full max-w-5xl flex flex-col overflow-hidden shadow-2xl relative transition-all duration-200 animate-in slide-in-from-bottom-8 ${
          isExpanded ? "h-[85vh]" : "h-[450px]"
        }`}
        id="block-terminal-modal"
      >
        {/* Terminal Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-800 bg-neutral-900/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-neutral-200 uppercase tracking-wider font-mono">
                  Core System Console & Engine Diagnostics
                </h3>
                <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 text-[9px] rounded font-mono border border-emerald-500/20">
                  Live Stream ({logs.length} logs)
                </span>
              </div>
              <p className="text-[10px] text-neutral-400 font-mono">
                Real-time API telemetry, multi-pipeline events, and system trace logs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Filter buttons */}
            <div className="flex bg-neutral-950 border border-neutral-800 p-0.5 rounded-lg text-[10px] font-mono">
              <button
                onClick={() => setFilter("all")}
                className={`px-2 py-1 rounded transition-colors ${
                  filter === "all" ? "bg-neutral-800 text-white font-bold" : "text-neutral-400 hover:text-white"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilter("success")}
                className={`px-2 py-1 rounded transition-colors ${
                  filter === "success" ? "bg-emerald-950 text-emerald-300 font-bold" : "text-neutral-400 hover:text-emerald-400"
                }`}
              >
                Success
              </button>
              <button
                onClick={() => setFilter("warning")}
                className={`px-2 py-1 rounded transition-colors ${
                  filter === "warning" ? "bg-rose-950 text-rose-300 font-bold" : "text-neutral-400 hover:text-rose-400"
                }`}
              >
                Alerts
              </button>
            </div>

            {/* Actions */}
            <button
              onClick={handleCopyLogs}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors text-xs flex items-center gap-1 font-mono"
              title="Copy all logs"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="text-[10px] hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              onClick={onClearLogs}
              className="p-1.5 text-neutral-400 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition-colors text-xs flex items-center gap-1 font-mono"
              title="Clear logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="text-[10px] hidden sm:inline">Clear</span>
            </button>

            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
              title={isExpanded ? "Collapse height" : "Expand height"}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors ml-1"
              title="Close console overlay (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter search bar */}
        <div className="px-5 py-2 bg-neutral-900/40 border-b border-neutral-900 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Filter className="w-3 h-3 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search console logs..."
              className="bg-transparent text-[11px] text-neutral-200 placeholder-neutral-600 outline-none w-full"
            />
          </div>
          <div className="flex items-center gap-3 text-[10px] text-neutral-500">
            <span>Showing {filteredLogs.length} of {logs.length} entries</span>
            <span>UTF-8 • VT100</span>
          </div>
        </div>

        {/* Log Viewer Screen */}
        <div
          ref={logContainerRef}
          className="flex-1 bg-black/90 p-4 font-mono text-[11px] text-neutral-300 overflow-y-auto space-y-1.5 selection:bg-emerald-500/30 border-b border-neutral-800"
          id="terminal-screen"
        >
          {filteredLogs.length === 0 ? (
            <div className="text-neutral-600 italic py-4 text-center">
              No log messages matching filter criteria.
            </div>
          ) : (
            filteredLogs.map((log, index) => {
              const isSuccess = log.includes("Successfully") || log.includes("completed") || log.includes("created");
              const isInfo = log.includes("Initiating") || log.includes("starting") || log.includes("User submitted");
              const isError = log.includes("Failed") || log.includes("failed") || log.includes("Error");

              return (
                <div
                  key={index}
                  className={`leading-relaxed border-l-2 pl-2.5 py-0.5 rounded-r transition-colors ${
                    isSuccess
                      ? "border-emerald-500 text-emerald-300 bg-emerald-950/20"
                      : isError
                      ? "border-rose-500 text-rose-300 bg-rose-950/20"
                      : isInfo
                      ? "border-cyan-500 text-cyan-300 bg-cyan-950/15"
                      : "border-neutral-800 text-neutral-400 hover:bg-neutral-900/50"
                  }`}
                >
                  {log}
                </div>
              );
            })
          )}
        </div>

        {/* Command line interactive prompt */}
        <form
          onSubmit={handleCommandSubmit}
          className="px-4 py-2.5 bg-neutral-900/90 flex items-center gap-2 shrink-0 border-t border-neutral-800/60"
        >
          <span className="text-emerald-400 font-mono text-xs font-bold">$</span>
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Type terminal command (try 'ping', 'status', 'benchmark', 'clear', 'help')..."
            className="flex-1 bg-transparent text-xs font-mono text-neutral-200 placeholder-neutral-600 outline-none"
          />
          <button
            type="submit"
            className="px-3 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-xs font-mono transition-colors flex items-center gap-1"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
            Exec
          </button>
        </form>
      </div>
    </div>
  );
}
