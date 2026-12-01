import {
  CheckCircle2,
  Download,
  Smartphone,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { useRef, useState } from "react";
import type { SourceStatus } from "../types/feed";

interface SettingsViewProps {
  generatedAt?: string;
  sourceStatus: SourceStatus[];
  readCount: number;
  bookmarkedCount: number;
  onClearRead: () => void;
  onExportBookmarks: () => string;
  onImportBookmarks: (json: string) => { ok: boolean; count: number };
}

export function SettingsView({
  generatedAt,
  sourceStatus,
  readCount,
  bookmarkedCount,
  onClearRead,
  onExportBookmarks,
  onImportBookmarks,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleExport = () => {
    const json = onExportBookmarks();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "copilot-studio-bookmarks.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage("ブックマークを書き出しました。");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportBookmarks(text);
      if (res.ok) {
        setStatusMessage(`ブックマークを ${res.count} 件読み込みました。`);
      } else {
        setStatusMessage("JSONの形式が正しくないため読み込めませんでした。");
      }
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-4 px-4 py-4 pb-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">情報源の取得状況</h2>
        {generatedAt && (
          <p className="mt-1 text-xs text-slate-500">
            最終収集:{" "}
            {new Intl.DateTimeFormat("ja-JP", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(generatedAt))}
          </p>
        )}

        <ul className="mt-3 divide-y divide-slate-100">
          {sourceStatus.map((src) => (
            <li
              key={src.id}
              className="flex items-center justify-between gap-2 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2">
                {src.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                )}
                <div>
                  <p className="font-medium text-slate-800">{src.name}</p>
                  {!src.ok && src.error && (
                    <p className="text-[11px] text-rose-600">{src.error}</p>
                  )}
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                {src.count}件
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">
          端末内データ・バックアップ
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          既読 {readCount}件 / 保存済み {bookmarkedCount}件（このスマホ内に保存）
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ブックマークを書き出し</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 active:scale-95"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>ブックマークを読み込み</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              onClearRead();
              setStatusMessage("既読マークをすべてリセットしました。");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 active:scale-95"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>既読をすべてリセット</span>
          </button>
        </div>

        {statusMessage && (
          <p className="mt-2.5 text-xs font-medium text-indigo-600">
            {statusMessage}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">
            ホーム画面に追加（アプリ化）
          </h2>
        </div>
        <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-600">
          <p>
            <strong className="text-slate-800">iPhone (Safari):</strong>{" "}
            画面下の共有ボタン（□↑）→「ホーム画面に追加」をタップ。
          </p>
          <p>
            <strong className="text-slate-800">Android (Chrome):</strong>{" "}
            右上のメニュー（⋮）→「ホーム画面に追加」または「アプリをインストール」をタップ。
          </p>
        </div>
      </section>
    </div>
  );
}
