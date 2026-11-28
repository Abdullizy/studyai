"use client";
import { useEffect, useRef, useState } from "react";
import { Check, FileText, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB
const EXTENSIONS = [".pdf", ".docx", ".txt"];

type Phase = "uploading" | "reading" | "done";

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function Ring({ phase, progress }: { phase: Phase; progress: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const shown = phase === "done" ? 100 : phase === "reading" ? 30 : progress;
  return (
    <div className="relative h-11 w-11 shrink-0">
      <div className={cn(phase === "reading" && "animate-spin")}>
        <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90" aria-hidden="true">
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="3" className="stroke-border" />
          <circle
            cx="22"
            cy="22"
            r={r}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            className={phase === "done" ? "stroke-success" : "stroke-primary"}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - shown / 100)}
            style={{ transition: "stroke-dashoffset 0.2s" }}
          />
        </svg>
      </div>
      <span className="absolute inset-0 grid place-items-center">
        {phase === "done" ? (
          <Check className="h-5 w-5 text-success" strokeWidth={3} />
        ) : (
          <FileText className="h-4 w-4 text-muted-foreground" />
        )}
      </span>
    </div>
  );
}

export function FileDropzone({
  onText,
  onBusyChange,
  pasted,
  onPastedChange,
}: {
  onText: (text: string) => void;
  onBusyChange: (busy: boolean) => void;
  pasted: string;
  onPastedChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("uploading");
  const [progress, setProgress] = useState(0);
  const [info, setInfo] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => xhrRef.current?.abort(), []);

  function reset() {
    xhrRef.current?.abort();
    xhrRef.current = null;
    setFile(null);
    setProgress(0);
    setInfo("");
    onText("");
    onBusyChange(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function choose(f: File | undefined) {
    if (!f) return;
    const name = f.name.toLowerCase();
    const okType = EXTENSIONS.some((ext) => name.endsWith(ext)) || f.type.startsWith("image/");
    if (!okType) return setError("Use a PDF, Word (.docx) file, text file or photo.");
    if (f.size > MAX_BYTES) return setError(`That file is ${formatSize(f.size)}. The limit is 100 MB.`);

    reset();
    setError(null);
    setFile(f);
    setPhase("uploading");
    onBusyChange(true);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/extract");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.upload.onload = () => {
      setProgress(100);
      setPhase("reading");
    };
    xhr.onload = () => {
      let data: { text?: string; chars?: number; method?: string; truncated?: boolean; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      onBusyChange(false);
      if (xhr.status >= 200 && xhr.status < 300 && data.text) {
        onText(data.text);
        setPhase("done");
        setInfo(
          `Ready · ${(data.chars ?? 0).toLocaleString()} characters read${data.method === "scan" ? " from a scan" : ""}${
            data.truncated ? " (very long, so only the first part is used)" : ""
          }`
        );
      } else {
        setFile(null);
        setError(data.error ?? "That file could not be read. Try another one.");
        if (inputRef.current) inputRef.current.value = "";
      }
    };
    xhr.onerror = () => {
      onBusyChange(false);
      setFile(null);
      setError("The upload failed. Check your connection and try again.");
    };
    const fd = new FormData();
    fd.append("file", f);
    xhr.send(fd);
  }

  const statusText =
    phase === "uploading" ? `Uploading ${progress}%` : phase === "reading" ? "Reading your notes..." : info;

  return (
    <div className="space-y-5">
      <label
        htmlFor="material"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-input bg-background px-4 py-10 text-center transition-colors hover:bg-accent/50 focus-within:ring-2 focus-within:ring-ring",
          dragging && "border-primary bg-accent"
        )}
      >
        <UploadCloud className="h-8 w-8 text-primary" />
        <span className="text-sm text-muted-foreground">Drop a PDF, Word (.docx), text file or photo here. Up to 100 MB.</span>
        <span className="inline-flex h-9 items-center rounded-lg border border-input bg-card px-3.5 text-sm font-semibold text-primary">
          Choose file
        </span>
        <input
          ref={inputRef}
          id="material"
          type="file"
          className="sr-only"
          accept=".pdf,.docx,.txt,image/*"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      {file && (
        <div className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm">
          <Ring phase={phase} progress={progress} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">
              {file.name} <span className="font-normal text-muted-foreground">{formatSize(file.size)}</span>
            </p>
            <p className={cn("text-muted-foreground", phase === "done" && "text-success")} aria-live="polite">
              {statusText}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="h-8 w-8 shrink-0 px-0" aria-label={`Remove ${file.name}`} onClick={reset}>
            <X />
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="paste">Or paste text</Label>
        <Textarea id="paste" placeholder="Paste your notes here" rows={4} value={pasted} onChange={(e) => onPastedChange(e.target.value)} />
      </div>
    </div>
  );
}
