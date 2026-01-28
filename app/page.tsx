"use client";

import type React from "react";
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import {
  Copy,
  FileText,
  Check,
  RotateCcw,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  Upload,
  X,
  Keyboard,
  History,
  Trash2,
  Moon,
  Sun,
  Maximize2,
  Minimize2,
  WrapText,
  ZoomIn,
  ZoomOut,
  GitCompare,
  Clock,
  FileCode,
  Layers,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type DiffLine = {
  type: "added" | "removed" | "unchanged";
  content: string;
  originalLine?: number;
  modifiedLine?: number;
};

type ViewMode = "unified" | "split";

type HistoryItem = {
  id: string;
  original: string;
  modified: string;
  timestamp: number;
  name: string;
  stats: { added: number; removed: number; unchanged: number };
};

function computeWordDiff(
  oldStr: string,
  newStr: string,
): { old: React.ReactNode; new: React.ReactNode } {
  const oldWords = oldStr.split(/(\s+)/);
  const newWords = newStr.split(/(\s+)/);

  const m = oldWords.length;
  const n = newWords.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldWords[i - 1] === newWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const tempOld: { text: string; removed: boolean }[] = [];
  const tempNew: { text: string; added: boolean }[] = [];
  let i = m,
    j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldWords[i - 1] === newWords[j - 1]) {
      tempOld.push({ text: oldWords[i - 1], removed: false });
      tempNew.push({ text: newWords[j - 1], added: false });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      tempNew.push({ text: newWords[j - 1], added: true });
      j--;
    } else {
      tempOld.push({ text: oldWords[i - 1], removed: true });
      i--;
    }
  }

  const oldResult = tempOld.reverse().map((item, idx) =>
    item.removed ? (
      <span
        key={idx}
        className="bg-red-400/40 dark:bg-red-700/60 rounded px-0.5"
      >
        {item.text}
      </span>
    ) : (
      <span key={idx}>{item.text}</span>
    ),
  );

  const newResult = tempNew.reverse().map((item, idx) =>
    item.added ? (
      <span
        key={idx}
        className="bg-green-400/40 dark:bg-green-700/60 rounded px-0.5"
      >
        {item.text}
      </span>
    ) : (
      <span key={idx}>{item.text}</span>
    ),
  );

  return { old: oldResult, new: newResult };
}

function computeDiff(original: string, modified: string): DiffLine[] {
  const originalLines = original.split("\n");
  const modifiedLines = modified.split("\n");

  const m = originalLines.length;
  const n = modifiedLines.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (originalLines[i - 1] === modifiedLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const tempDiff: DiffLine[] = [];
  let i = m,
    j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && originalLines[i - 1] === modifiedLines[j - 1]) {
      tempDiff.push({
        type: "unchanged",
        content: originalLines[i - 1],
        originalLine: i,
        modifiedLine: j,
      });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      tempDiff.push({
        type: "added",
        content: modifiedLines[j - 1],
        modifiedLine: j,
      });
      j--;
    } else {
      tempDiff.push({
        type: "removed",
        content: originalLines[i - 1],
        originalLine: i,
      });
      i--;
    }
  }

  return tempDiff.reverse();
}

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

export default function DiffViewer() {
  const [originalText, setOriginalText] = useState("");
  const [modifiedText, setModifiedText] = useState("");
  const [copiedButton, setCopiedButton] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(true);
  const [expandedInputs, setExpandedInputs] = useState({
    original: true,
    modified: true,
  });
  const [viewMode, setViewMode] = useState<ViewMode>("unified");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [showSearch, setShowSearch] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isDragging, setIsDragging] = useState<"original" | "modified" | null>(
    null,
  );
  const [currentChangeIndex, setCurrentChangeIndex] = useState(0);

  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [darkMode, setDarkMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wordWrap, setWordWrap] = useState(true);
  const [fontSize, setFontSize] = useState(13);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [contextLines, setContextLines] = useState(3);

  const { toast } = useToast();
  const diffContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedHistory = localStorage.getItem("diffHistory");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Failed to parse history");
      }
    }
    const savedTheme = localStorage.getItem("diffTheme");
    if (savedTheme === "dark") {
      setDarkMode(true);
      document.documentElement.classList.add("dark");
    }
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("diffTheme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("diffTheme", "light");
    }
  }, [darkMode]);

  const processText = useCallback(
    (text: string) => {
      let processed = text;
      if (ignoreWhitespace) {
        processed = processed
          .split("\n")
          .map((line) => line.trim())
          .join("\n");
      }
      if (ignoreCase) {
        processed = processed.toLowerCase();
      }
      return processed;
    },
    [ignoreWhitespace, ignoreCase],
  );

  const diffLines = useMemo(() => {
    if (!originalText && !modifiedText) return [];
    return computeDiff(processText(originalText), processText(modifiedText));
  }, [originalText, modifiedText, processText]);

  const stats = useMemo(
    () => ({
      added: diffLines.filter((l) => l.type === "added").length,
      removed: diffLines.filter((l) => l.type === "removed").length,
      unchanged: diffLines.filter((l) => l.type === "unchanged").length,
    }),
    [diffLines],
  );

  const visibleLines = useMemo(() => {
    if (showUnchanged) return diffLines;

    const result: DiffLine[] = [];
    const indices = new Set<number>();

    diffLines.forEach((line, index) => {
      if (line.type !== "unchanged") {
        for (
          let i = Math.max(0, index - contextLines);
          i <= Math.min(diffLines.length - 1, index + contextLines);
          i++
        ) {
          indices.add(i);
        }
      }
    });

    let lastIndex = -2;
    diffLines.forEach((line, index) => {
      if (indices.has(index)) {
        if (lastIndex !== -2 && index > lastIndex + 1) {
          result.push({
            type: "unchanged",
            content: `... ${index - lastIndex - 1} lines hidden ...`,
            originalLine: -1,
            modifiedLine: -1,
          });
        }
        result.push(line);
        lastIndex = index;
      }
    });

    return result;
  }, [diffLines, showUnchanged, contextLines]);

  const searchMatches = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    return visibleLines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.content.toLowerCase().includes(query));
  }, [visibleLines, searchQuery]);

  useEffect(() => {
    if (searchMatches.length > 0 && searchIndex >= searchMatches.length) {
      setSearchIndex(0);
    }
  }, [searchMatches, searchIndex]);

  useEffect(() => {
    if (searchMatches.length > 0 && diffContainerRef.current) {
      const matchIndex = searchMatches[searchIndex]?.index;
      if (matchIndex !== undefined) {
        const element = diffContainerRef.current.querySelector(
          `[data-line-index="${matchIndex}"]`,
        );
        element?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [searchIndex, searchMatches]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "f" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setShowSearch(true);
        setTimeout(() => searchInputRef.current?.focus(), 100);
      }
      if (e.key === "Escape") {
        setShowSearch(false);
        setSearchQuery("");
        setShowShortcuts(false);
        if (isFullscreen) setIsFullscreen(false);
      }
      if (e.key === "?" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      }
      if (e.key === "h" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setShowHistory((prev) => !prev);
      }
      if (
        e.key === "s" &&
        (e.metaKey || e.ctrlKey) &&
        (originalText || modifiedText)
      ) {
        e.preventDefault();
        saveToHistory();
      }
      if (e.key === "d" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setDarkMode((prev) => !prev);
      }
      if (showSearch && e.key === "Enter") {
        if (e.shiftKey) {
          setSearchIndex(
            (prev) => (prev - 1 + searchMatches.length) % searchMatches.length,
          );
        } else {
          setSearchIndex((prev) => (prev + 1) % searchMatches.length);
        }
      }
      if (e.key === "ArrowUp" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        jumpToChange("prev");
      }
      if (e.key === "ArrowDown" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        jumpToChange("next");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showSearch,
    searchMatches.length,
    isFullscreen,
    originalText,
    modifiedText,
  ]);

  const saveToHistory = useCallback(() => {
    if (!originalText && !modifiedText) return;

    const newItem: HistoryItem = {
      id: Date.now().toString(),
      original: originalText,
      modified: modifiedText,
      timestamp: Date.now(),
      name: `Diff ${new Date().toLocaleTimeString()}`,
      stats,
    };

    const newHistory = [newItem, ...history.slice(0, 49)]; // Keep last 50
    setHistory(newHistory);
    localStorage.setItem("diffHistory", JSON.stringify(newHistory));
    toast({ title: "Saved", description: "Diff saved to history" });
  }, [originalText, modifiedText, stats, history, toast]);

  const loadFromHistory = useCallback(
    (item: HistoryItem) => {
      setOriginalText(item.original);
      setModifiedText(item.modified);
      setShowHistory(false);
      toast({ title: "Loaded", description: "Diff loaded from history" });
    },
    [toast],
  );

  const deleteFromHistory = useCallback(
    (id: string) => {
      const newHistory = history.filter((item) => item.id !== id);
      setHistory(newHistory);
      localStorage.setItem("diffHistory", JSON.stringify(newHistory));
    },
    [history],
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    localStorage.removeItem("diffHistory");
    toast({ title: "Cleared", description: "History cleared" });
  }, [toast]);

  const copyToClipboard = useCallback(
    async (text: string, buttonId: string, description: string) => {
      await navigator.clipboard.writeText(text);
      setCopiedButton(buttonId);
      setTimeout(() => setCopiedButton(null), 2000);
      toast({ title: "Copied", description });
    },
    [toast],
  );

  const copyDiff = () => {
    const diffText = diffLines
      .map((line) => {
        if (line.type === "added") return `+ ${line.content}`;
        if (line.type === "removed") return `- ${line.content}`;
        return `  ${line.content}`;
      })
      .join("\n");
    copyToClipboard(diffText, "all", "Full diff copied");
  };

  const copyOld = () => {
    const oldText = diffLines
      .filter((line) => line.type === "removed")
      .map((line) => line.content)
      .join("\n");
    copyToClipboard(oldText, "old", "Removed lines copied");
  };

  const copyNew = () => {
    const newText = diffLines
      .filter((line) => line.type === "added")
      .map((line) => line.content)
      .join("\n");
    copyToClipboard(newText, "new", "Added lines copied");
  };

  const downloadDiff = (format: "txt" | "html" | "json" = "txt") => {
    let content: string;
    let mimeType: string;
    let extension: string;

    if (format === "json") {
      content = JSON.stringify(
        {
          original: originalText,
          modified: modifiedText,
          diff: diffLines,
          stats,
        },
        null,
        2,
      );
      mimeType = "application/json";
      extension = "json";
    } else if (format === "html") {
      content = `<!DOCTYPE html>
<html><head><title>Diff</title><style>
body{font-family:monospace;padding:20px;background:#1a1a2e;color:#eee}
.added{background:#0a3d0a;color:#6f6}.removed{background:#3d0a0a;color:#f66}
.line{padding:2px 8px;border-left:3px solid transparent}
.added{border-color:#0f0}.removed{border-color:#f00}
</style></head><body>
${diffLines.map((l) => `<div class="line ${l.type}">${l.type === "added" ? "+" : l.type === "removed" ? "-" : " "} ${l.content.replace(/</g, "&lt;")}</div>`).join("")}
</body></html>`;
      mimeType = "text/html";
      extension = "html";
    } else {
      content = diffLines
        .map((line) => {
          if (line.type === "added") return `+ ${line.content}`;
          if (line.type === "removed") return `- ${line.content}`;
          return `  ${line.content}`;
        })
        .join("\n");
      mimeType = "text/plain";
      extension = "txt";
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `diff-${Date.now()}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: "Downloaded",
      description: `Diff saved as ${extension.toUpperCase()}`,
    });
  };

  const swapTexts = () => {
    setOriginalText(modifiedText);
    setModifiedText(originalText);
  };

  const clearAll = () => {
    setOriginalText("");
    setModifiedText("");
  };

  const handleFileDrop = (
    e: React.DragEvent,
    target: "original" | "modified",
  ) => {
    e.preventDefault();
    setIsDragging(null);
    const file = e.dataTransfer.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        if (target === "original") {
          setOriginalText(content);
        } else {
          setModifiedText(content);
        }
      };
      reader.readAsText(file);
    }
  };

  const getPreview = (text: string) => {
    if (!text) return null;
    const lines = text.split("\n").length;
    const chars = text.length;
    return `${lines} line${lines !== 1 ? "s" : ""}, ${chars} char${chars !== 1 ? "s" : ""}`;
  };

  const highlightSearch = (content: string) => {
    if (!searchQuery.trim()) return content;
    const regex = new RegExp(
      `(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "gi",
    );
    const parts = content.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark
          key={i}
          className="bg-yellow-400 dark:bg-yellow-600 text-black dark:text-white rounded px-0.5"
        >
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };

  const hasDiff = diffLines.length > 0;
  const hasChanges = stats.added > 0 || stats.removed > 0;

  const changeIndices = useMemo(() => {
    return visibleLines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.type !== "unchanged")
      .map(({ index }) => index);
  }, [visibleLines]);

  const addedIndices = useMemo(() => {
    return visibleLines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.type === "added")
      .map(({ index }) => index);
  }, [visibleLines]);

  const removedIndices = useMemo(() => {
    return visibleLines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => line.type === "removed")
      .map(({ index }) => index);
  }, [visibleLines]);

  const jumpToChange = (direction: "next" | "prev") => {
    if (changeIndices.length === 0) return;
    let newIndex = currentChangeIndex;
    if (direction === "next") {
      newIndex = (currentChangeIndex + 1) % changeIndices.length;
    } else {
      newIndex =
        (currentChangeIndex - 1 + changeIndices.length) % changeIndices.length;
    }
    setCurrentChangeIndex(newIndex);
    const lineIndex = changeIndices[newIndex];
    const element = diffContainerRef.current?.querySelector(
      `[data-line-index="${lineIndex}"]`,
    );
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const jumpToFirstOfType = (type: "added" | "removed") => {
    const indices = type === "added" ? addedIndices : removedIndices;
    if (indices.length === 0) return;
    const lineIndex = indices[0];
    const element = diffContainerRef.current?.querySelector(
      `[data-line-index="${lineIndex}"]`,
    );
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (element) {
      element.classList.add("ring-2", "ring-primary", "ring-inset");
      setTimeout(() => {
        element.classList.remove("ring-2", "ring-primary", "ring-inset");
      }, 1500);
    }
  };

  const similarity = useMemo(() => {
    if (!hasDiff) return 100;
    const total = stats.added + stats.removed + stats.unchanged;
    if (total === 0) return 100;
    return Math.round((stats.unchanged / total) * 100);
  }, [stats, hasDiff]);

  return (
    <div
      ref={containerRef}
      className={`min-h-screen transition-all duration-300 ${isFullscreen ? "fixed inset-0 z-50" : ""} bg-gradient-to-br from-background via-background to-muted/30`}
    >
      <div
        className={`fixed top-0 left-0 h-full w-80 bg-card border-r border-border shadow-2xl z-50 transform transition-transform duration-300 ${
          showHistory ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">History</h2>
            <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
              {history.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {history.length > 0 && (
              <Button
                onClick={clearHistory}
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
            <Button
              onClick={() => setShowHistory(false)}
              variant="ghost"
              size="icon"
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="overflow-y-auto h-[calc(100%-60px)] p-2">
          {history.length === 0 ? (
            <div className="text-center py-12">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-muted mb-3">
                <Clock className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">No history yet</p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                Press Ctrl+S to save diffs
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="group p-3 rounded-lg border border-border/50 hover:border-border hover:bg-muted/30 transition-all cursor-pointer"
                  onClick={() => loadFromHistory(item)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <FileCode className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        <span className="text-sm font-medium truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="text-green-600 dark:text-green-400">
                          +{item.stats.added}
                        </span>
                        <span className="text-destructive">
                          -{item.stats.removed}
                        </span>
                        <span className="opacity-50">
                          {formatTimeAgo(item.timestamp)}
                        </span>
                      </div>
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteFromHistory(item.id);
                      }}
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Overlay when history is open */}
      {showHistory && (
        <div
          className="fixed inset-0 bg-black/20 z-40"
          onClick={() => setShowHistory(false)}
        />
      )}

      {/* Shortcuts modal */}
      {showShortcuts && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setShowShortcuts(false)}
        >
          <Card
            className="w-full max-w-lg p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Keyboard className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-semibold">Keyboard Shortcuts</h3>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowShortcuts(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid gap-3 text-sm">
              {[
                ["Search in diff", "Ctrl/Cmd + F"],
                ["Next search result", "Enter"],
                ["Previous search result", "Shift + Enter"],
                ["Save to history", "Ctrl/Cmd + S"],
                ["Toggle history", "Ctrl/Cmd + H"],
                ["Toggle dark mode", "Ctrl/Cmd + D"],
                ["Next change", "Ctrl/Cmd + ↓"],
                ["Previous change", "Ctrl/Cmd + ↑"],
                ["Show shortcuts", "Ctrl/Cmd + ?"],
                ["Close modal / Exit fullscreen", "Esc"],
              ].map(([action, key]) => (
                <div
                  key={action}
                  className="flex justify-between items-center py-2 border-b border-border/30 last:border-0"
                >
                  <span className="text-muted-foreground">{action}</span>
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <header className="border-b border-border/50 bg-background/80 backdrop-blur-xl sticky top-0 z-30">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent text-primary border border-primary/20 shadow-lg shadow-primary/5">
                <GitCompare className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-foreground tracking-tight">
                  DiffAnything
                </h1>
                <p className="text-[11px] text-muted-foreground hidden sm:block">
                  Compare, analyze, and track changes
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* History toggle */}
              <Button
                onClick={() => setShowHistory(true)}
                variant="ghost"
                size="icon"
                className="h-9 w-9 relative"
                title="History (Ctrl+H)"
              >
                <History className="h-4 w-4" />
                {history.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary text-primary-foreground text-[10px] rounded-full flex items-center justify-center">
                    {history.length > 9 ? "9+" : history.length}
                  </span>
                )}
              </Button>

              <div className="h-6 w-px bg-border mx-1 hidden sm:block" />

              {/* View options */}
              <div className="hidden sm:flex items-center gap-1">
                <Button
                  onClick={() => setFontSize((s) => Math.max(10, s - 1))}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title="Decrease font size"
                >
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <span className="text-xs text-muted-foreground w-8 text-center">
                  {fontSize}px
                </span>
                <Button
                  onClick={() => setFontSize((s) => Math.min(20, s + 1))}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title="Increase font size"
                >
                  <ZoomIn className="h-4 w-4" />
                </Button>
              </div>

              <Button
                onClick={() => setWordWrap(!wordWrap)}
                variant={wordWrap ? "secondary" : "ghost"}
                size="icon"
                className="h-8 w-8"
                title="Toggle word wrap"
              >
                <WrapText className="h-4 w-4" />
              </Button>

              <Button
                onClick={() => setIsFullscreen(!isFullscreen)}
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>

              <Button
                onClick={() => setDarkMode(!darkMode)}
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title="Toggle theme (Ctrl+D)"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>

              <div className="h-6 w-px bg-border mx-1" />

              <Button
                onClick={swapTexts}
                variant="ghost"
                size="sm"
                disabled={!originalText && !modifiedText}
                className="h-8 gap-1.5"
              >
                <ArrowRightLeft className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Swap</span>
              </Button>
              <Button
                onClick={clearAll}
                variant="ghost"
                size="sm"
                disabled={!originalText && !modifiedText}
                className="h-8 gap-1.5"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Clear</span>
              </Button>
              <Button
                onClick={() => setShowShortcuts(true)}
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title="Keyboard shortcuts (Ctrl+?)"
              >
                <Keyboard className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main
        className={`container mx-auto px-4 py-5 max-w-7xl ${isFullscreen ? "h-[calc(100vh-60px)] overflow-auto" : ""}`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="text-xs font-medium text-muted-foreground">
            Options:
          </span>
          <button
            onClick={() => setIgnoreWhitespace(!ignoreWhitespace)}
            className={`px-2.5 py-1 text-[11px] rounded-md border transition-all ${
              ignoreWhitespace
                ? "bg-primary/10 border-primary/30 text-primary"
                : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            Ignore whitespace
          </button>
          <button
            onClick={() => setIgnoreCase(!ignoreCase)}
            className={`px-2.5 py-1 text-[11px] rounded-md border transition-all ${
              ignoreCase
                ? "bg-primary/10 border-primary/30 text-primary"
                : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border"
            }`}
          >
            Ignore case
          </button>
          <div className="flex items-center gap-1.5 ml-2">
            <span className="text-[11px] text-muted-foreground">Context:</span>
            <select
              value={contextLines}
              onChange={(e) => setContextLines(Number(e.target.value))}
              className="text-[11px] bg-background border border-border/60 rounded px-1.5 py-1 text-foreground"
            >
              <option value={1}>1 line</option>
              <option value={3}>3 lines</option>
              <option value={5}>5 lines</option>
              <option value={10}>10 lines</option>
            </select>
          </div>
          {hasDiff && (
            <>
              <div className="flex-1" />
              <Button
                onClick={saveToHistory}
                variant="outline"
                size="sm"
                className="h-7 text-[11px] gap-1.5 bg-transparent"
              >
                <History className="h-3 w-3" />
                Save
              </Button>
            </>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Original text card */}
          <Card
            className={`overflow-hidden transition-all duration-300 ${
              isDragging === "original"
                ? "border-2 border-destructive ring-4 ring-destructive/20 scale-[1.01]"
                : "border border-border/60 hover:border-destructive/40 hover:shadow-lg hover:shadow-destructive/5"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging("original");
            }}
            onDragLeave={() => setIsDragging(null)}
            onDrop={(e) => handleFileDrop(e, "original")}
          >
            <button
              onClick={() =>
                setExpandedInputs((prev) => ({
                  ...prev,
                  original: !prev.original,
                }))
              }
              className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-destructive/8 to-transparent hover:from-destructive/12 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-destructive/30 bg-gradient-to-br from-destructive/20 to-destructive/5 shadow-inner">
                  <span className="text-[10px] font-bold text-destructive tracking-wider">
                    OLD
                  </span>
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">
                    Original
                  </p>
                  {originalText ? (
                    <p className="text-[11px] text-muted-foreground">
                      {getPreview(originalText)}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground/60 flex items-center gap-1">
                      <Upload className="h-3 w-3" /> Paste or drop file
                    </p>
                  )}
                </div>
              </div>
              {expandedInputs.original ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            <div
              className={`overflow-hidden transition-all duration-300 ${
                expandedInputs.original
                  ? "max-h-[250px] opacity-100"
                  : "max-h-0 opacity-0"
              }`}
            >
              <div className="p-3 pt-0">
                <Textarea
                  value={originalText}
                  onChange={(e) => setOriginalText(e.target.value)}
                  placeholder="Paste your original text here..."
                  className="max-h-[180px] min-h-[100px] font-mono text-sm resize-none border-destructive/20 focus-visible:ring-destructive/30 bg-muted/20"
                  rows={5}
                />
              </div>
            </div>
          </Card>

          {/* Modified text card */}
          <Card
            className={`overflow-hidden transition-all duration-300 ${
              isDragging === "modified"
                ? "border-2 border-green-600 ring-4 ring-green-600/20 scale-[1.01]"
                : "border border-border/60 hover:border-green-600/40 hover:shadow-lg hover:shadow-green-600/5"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging("modified");
            }}
            onDragLeave={() => setIsDragging(null)}
            onDrop={(e) => handleFileDrop(e, "modified")}
          >
            <button
              onClick={() =>
                setExpandedInputs((prev) => ({
                  ...prev,
                  modified: !prev.modified,
                }))
              }
              className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-green-600/8 to-transparent hover:from-green-600/12 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-lg border border-green-600/30 bg-gradient-to-br from-green-600/20 to-green-600/5 shadow-inner">
                  <span className="text-[10px] font-bold text-green-700 dark:text-green-400 tracking-wider">
                    NEW
                  </span>
                </div>
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">
                    Modified
                  </p>
                  {modifiedText ? (
                    <p className="text-[11px] text-muted-foreground">
                      {getPreview(modifiedText)}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground/60 flex items-center gap-1">
                      <Upload className="h-3 w-3" /> Paste or drop file
                    </p>
                  )}
                </div>
              </div>
              {expandedInputs.modified ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            <div
              className={`overflow-hidden transition-all duration-300 ${
                expandedInputs.modified
                  ? "max-h-[250px] opacity-100"
                  : "max-h-0 opacity-0"
              }`}
            >
              <div className="p-3 pt-0">
                <Textarea
                  value={modifiedText}
                  onChange={(e) => setModifiedText(e.target.value)}
                  placeholder="Paste your modified text here..."
                  className="max-h-[180px] min-h-[100px] font-mono text-sm resize-none border-green-600/20 focus-visible:ring-green-600/30 bg-muted/20"
                  rows={5}
                />
              </div>
            </div>
          </Card>
        </div>

        {hasDiff && (
          <Card className="mt-5 border border-border/60 overflow-hidden shadow-xl shadow-black/5">
            <div className="flex flex-col gap-3 p-3 bg-gradient-to-r from-muted/50 via-muted/30 to-transparent border-b border-border/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-sm font-semibold text-foreground">
                      Diff Result
                    </h2>
                  </div>

                  {/* Similarity badge */}
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-20 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all duration-500"
                        style={{ width: `${similarity}%` }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {similarity}% similar
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Stats badges */}
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      onClick={() => jumpToFirstOfType("added")}
                      disabled={stats.added === 0}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-600/15 text-green-700 dark:text-green-400 font-semibold hover:bg-green-600/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Jump to first added line"
                    >
                      +{stats.added}
                    </button>
                    <button
                      onClick={() => jumpToFirstOfType("removed")}
                      disabled={stats.removed === 0}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-destructive/15 text-destructive font-semibold hover:bg-destructive/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Jump to first removed line"
                    >
                      -{stats.removed}
                    </button>
                    <span className="text-muted-foreground px-2">
                      {stats.unchanged} unchanged
                    </span>
                  </div>

                  <div className="h-5 w-px bg-border/60" />

                  {/* View mode toggle */}
                  <div className="flex items-center rounded-lg border border-border/60 bg-background p-0.5">
                    <button
                      onClick={() => setViewMode("unified")}
                      className={`px-3 py-1.5 text-[11px] font-medium rounded-md transition-all ${
                        viewMode === "unified"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Unified
                    </button>
                    <button
                      onClick={() => setViewMode("split")}
                      className={`px-3 py-1.5 text-[11px] font-medium rounded-md transition-all ${
                        viewMode === "split"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Split
                    </button>
                  </div>

                  <button
                    onClick={() => setShowUnchanged(!showUnchanged)}
                    className={`px-3 py-1.5 text-[11px] rounded-md border font-medium transition-all ${
                      showUnchanged
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "border-border/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {showUnchanged ? "Full context" : "Changes only"}
                  </button>
                </div>
              </div>

              {/* Actions row */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={copyDiff}
                  variant="secondary"
                  size="sm"
                  className="h-7 text-[11px] font-medium"
                  disabled={copiedButton !== null}
                >
                  {copiedButton === "all" ? (
                    <Check className="mr-1.5 h-3 w-3" />
                  ) : (
                    <Copy className="mr-1.5 h-3 w-3" />
                  )}
                  Copy All
                </Button>
                <Button
                  onClick={copyOld}
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] font-medium border-destructive/30 text-destructive hover:bg-destructive/10 bg-transparent"
                  disabled={copiedButton !== null || stats.removed === 0}
                >
                  {copiedButton === "old" ? (
                    <Check className="mr-1.5 h-3 w-3" />
                  ) : (
                    <Copy className="mr-1.5 h-3 w-3" />
                  )}
                  Copy Old
                </Button>
                <Button
                  onClick={copyNew}
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] font-medium border-green-600/30 text-green-700 dark:text-green-400 hover:bg-green-600/10 bg-transparent"
                  disabled={copiedButton !== null || stats.added === 0}
                >
                  {copiedButton === "new" ? (
                    <Check className="mr-1.5 h-3 w-3" />
                  ) : (
                    <Copy className="mr-1.5 h-3 w-3" />
                  )}
                  Copy New
                </Button>

                <div className="h-5 w-px bg-border/60 mx-1" />

                {/* Download dropdown */}
                <div className="relative group">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <Download className="mr-1.5 h-3 w-3" />
                    Download
                    <ChevronDown className="ml-1 h-3 w-3" />
                  </Button>
                  <div className="absolute top-full z-1000 w-140pxleft-0 mt-1 bg-popover border border-border rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                    <button
                      onClick={() => downloadDiff("txt")}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors rounded-t-lg"
                    >
                      Plain Text (.txt)
                    </button>
                    <button
                      onClick={() => downloadDiff("html")}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors"
                    >
                      HTML (.html)
                    </button>
                    <button
                      onClick={() => downloadDiff("json")}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors rounded-b-lg"
                    >
                      JSON (.json)
                    </button>
                  </div>
                </div>

                <Button
                  onClick={() => {
                    setShowSearch(true);
                    setTimeout(() => searchInputRef.current?.focus(), 100);
                  }}
                  variant="ghost"
                  size="sm"
                  className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <Search className="mr-1.5 h-3 w-3" />
                  Search
                </Button>

                <div className="flex-1" />

                {/* Navigation */}
                {hasChanges && (
                  <div className="flex items-center gap-1.5 bg-muted/50 rounded-lg px-1">
                    <Button
                      onClick={() => jumpToChange("prev")}
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-[11px] text-muted-foreground min-w-[60px] text-center font-medium">
                      {currentChangeIndex + 1} / {changeIndices.length}
                    </span>
                    <Button
                      onClick={() => jumpToChange("next")}
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Search bar */}
              {showSearch && (
                <div className="flex items-center gap-2 p-2 rounded-lg bg-background border border-border/60 shadow-inner">
                  <Search className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search in diff... (Enter for next, Shift+Enter for prev)"
                    className="h-7 text-sm border-0 bg-transparent focus:outline-none flex-1"
                  />
                  {searchQuery && (
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap font-medium">
                      {searchMatches.length > 0
                        ? `${searchIndex + 1}/${searchMatches.length}`
                        : "No results"}
                    </span>
                  )}
                  <Button
                    onClick={() => {
                      setShowSearch(false);
                      setSearchQuery("");
                    }}
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>

            {/* Diff content */}
            <div
              ref={diffContainerRef}
              className={`overflow-x-auto max-h-[600px] overflow-y-auto bg-card ${!wordWrap ? "whitespace-nowrap" : ""}`}
              style={{ fontSize: `${fontSize}px` }}
            >
              {!hasChanges ? (
                <div className="p-16 text-center">
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-green-600/15 mb-4">
                    <Check className="h-7 w-7 text-green-600" />
                  </div>
                  <p className="text-base font-semibold text-foreground">
                    No differences found
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Both texts are identical
                  </p>
                </div>
              ) : viewMode === "unified" ? (
                <div className="font-mono">
                  {visibleLines.map((line, index) => {
                    const isSearchMatch = searchMatches.some(
                      (m) => m.index === index,
                    );
                    const isCurrentMatch =
                      searchMatches[searchIndex]?.index === index;
                    const isHiddenIndicator = line.originalLine === -1;

                    if (isHiddenIndicator) {
                      return (
                        <div
                          key={index}
                          className="flex items-center justify-center py-1 bg-muted/30 text-muted-foreground text-xs border-y border-border/30"
                        >
                          {line.content}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={index}
                        data-line-index={index}
                        className={`flex items-stretch border-l-[3px] transition-all duration-150 ${
                          line.type === "added"
                            ? "bg-green-600/10 border-green-500 dark:bg-green-950/40"
                            : line.type === "removed"
                              ? "bg-destructive/10 border-destructive dark:bg-red-950/40"
                              : "bg-transparent border-transparent hover:bg-muted/30"
                        } ${isCurrentMatch ? "ring-2 ring-yellow-400 ring-inset" : isSearchMatch ? "bg-yellow-100/50 dark:bg-yellow-900/20" : ""}`}
                      >
                        <span className="select-none w-12 flex-shrink-0 text-right pr-3 py-1 text-muted-foreground/40 border-r border-border/30">
                          {index + 1}
                        </span>
                        <span
                          className={`select-none w-7 flex-shrink-0 text-center py-1 font-bold ${
                            line.type === "added"
                              ? "text-green-600 dark:text-green-400"
                              : line.type === "removed"
                                ? "text-destructive"
                                : "text-transparent"
                          }`}
                        >
                          {line.type === "added"
                            ? "+"
                            : line.type === "removed"
                              ? "−"
                              : " "}
                        </span>
                        <span
                          className={`${wordWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"} flex-1 py-1 pr-4 ${
                            line.type === "added"
                              ? "text-green-900 dark:text-green-200"
                              : line.type === "removed"
                                ? "text-red-900 dark:text-red-200"
                                : "text-foreground/70"
                          }`}
                        >
                          {highlightSearch(line.content) || " "}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                // Split view
                <div className="grid grid-cols-2 font-mono">
                  <div className="border-r border-border/50">
                    <div className="sticky top-0 bg-destructive/15 px-4 py-2 text-[10px] font-bold text-destructive uppercase tracking-wider border-b border-border/50 backdrop-blur-sm z-10">
                      Original
                    </div>
                    {diffLines.map((line, index) => {
                      if (line.type === "added") {
                        return (
                          <div
                            key={index}
                            className="flex items-stretch h-[28px] bg-muted/20"
                          >
                            <span className="select-none w-12 flex-shrink-0 text-right pr-3 py-1 text-muted-foreground/20 border-r border-border/30" />
                            <span className="py-1 px-3 text-muted-foreground/20" />
                          </div>
                        );
                      }
                      const wordDiff =
                        line.type === "removed"
                          ? computeWordDiff(
                              line.content,
                              diffLines.find(
                                (l, i) => i > index && l.type === "added",
                              )?.content || "",
                            )
                          : null;
                      return (
                        <div
                          key={index}
                          data-line-index={index}
                          className={`flex items-stretch ${
                            line.type === "removed"
                              ? "bg-destructive/10 dark:bg-red-950/40"
                              : "hover:bg-muted/30"
                          }`}
                        >
                          <span className="select-none w-12 flex-shrink-0 text-right pr-3 py-1 text-muted-foreground/40 border-r border-border/30">
                            {line.originalLine}
                          </span>
                          <span
                            className={`${wordWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"} flex-1 py-1 px-3 ${
                              line.type === "removed"
                                ? "text-red-900 dark:text-red-200"
                                : ""
                            }`}
                          >
                            {wordDiff
                              ? wordDiff.old
                              : highlightSearch(line.content) || " "}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <div className="sticky top-0 bg-green-600/15 px-4 py-2 text-[10px] font-bold text-green-700 dark:text-green-400 uppercase tracking-wider border-b border-border/50 backdrop-blur-sm z-10">
                      Modified
                    </div>
                    {diffLines.map((line, index) => {
                      if (line.type === "removed") {
                        return (
                          <div
                            key={index}
                            className="flex items-stretch h-[28px] bg-muted/20"
                          >
                            <span className="select-none w-12 flex-shrink-0 text-right pr-3 py-1 text-muted-foreground/20 border-r border-border/30" />
                            <span className="py-1 px-3 text-muted-foreground/20" />
                          </div>
                        );
                      }
                      const wordDiff =
                        line.type === "added"
                          ? computeWordDiff(
                              diffLines.find(
                                (l, i) => i < index && l.type === "removed",
                              )?.content || "",
                              line.content,
                            )
                          : null;
                      return (
                        <div
                          key={index}
                          data-line-index={index}
                          className={`flex items-stretch ${
                            line.type === "added"
                              ? "bg-green-600/10 dark:bg-green-950/40"
                              : "hover:bg-muted/30"
                          }`}
                        >
                          <span className="select-none w-12 flex-shrink-0 text-right pr-3 py-1 text-muted-foreground/40 border-r border-border/30">
                            {line.modifiedLine}
                          </span>
                          <span
                            className={`${wordWrap ? "whitespace-pre-wrap break-all" : "whitespace-pre"} flex-1 py-1 px-3 ${
                              line.type === "added"
                                ? "text-green-900 dark:text-green-200"
                                : ""
                            }`}
                          >
                            {wordDiff
                              ? wordDiff.new
                              : highlightSearch(line.content) || " "}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {!hasDiff && (
          <div className="mt-20 text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-muted/80 to-muted/30 mb-5 shadow-lg">
              <FileText className="h-10 w-10 text-muted-foreground/40" />
            </div>
            <p className="text-base text-muted-foreground font-medium">
              Paste or drop text in both fields to generate diff
            </p>
            <p className="text-sm text-muted-foreground/60 mt-2">
              Supports file drag and drop
            </p>
            <div className="flex items-center justify-center gap-4 mt-6 text-xs text-muted-foreground/50">
              <span>Ctrl+H for history</span>
              <span>Ctrl+D for dark mode</span>
              <span>Ctrl+? for shortcuts</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
