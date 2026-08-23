import { useState, useMemo } from "react";
import {
  UserCheck,
  Bot,
  Search,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  FileEdit,
  ShieldCheck,
  Ban,
  RotateCcw,
  Trash2,
  Layers,
  Sparkles,
} from "lucide-react";
import type { ProductionLogItem, ActionType } from "../lib/api";
import { ACTION_TYPE_CONFIG } from "../lib/constants";

interface ProductionLogTimelineProps {
  logs: ProductionLogItem[];
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

function getActionIcon(action: string) {
  switch (action) {
    case "ORDER_CREATED_READY_FOR_REVIEW":
    case "ORDER_CREATED_NEEDS_INPUT":
      return <Sparkles className="h-3.5 w-3.5 text-blue-600" />;
    case "ORDER_EDITED":
      return <FileEdit className="h-3.5 w-3.5 text-indigo-600" />;
    case "MANAGER_APPROVED":
      return <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />;
    case "MANAGER_REJECTED":
      return <Ban className="h-3.5 w-3.5 text-red-600" />;
    case "FEASIBILITY_OVERRIDDEN":
      return <AlertTriangle className="h-3.5 w-3.5 text-purple-600" />;
    case "STAGE_TRANSITION":
      return <Layers className="h-3.5 w-3.5 text-terracotta-600" />;
    case "QC_PASSED":
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />;
    case "QC_FAILED_CRITICAL":
      return <AlertOctagon className="h-3.5 w-3.5 text-red-600" />;
    case "REWORK_INITIATED":
      return <RotateCcw className="h-3.5 w-3.5 text-amber-600" />;
    case "SCRAP_RECORDED":
      return <Trash2 className="h-3.5 w-3.5 text-rose-600" />;
    default:
      return <UserCheck className="h-3.5 w-3.5 text-clay-600" />;
  }
}

type FilterCategory = "all" | "review" | "stage" | "qc" | "rework";

export default function ProductionLogTimeline({ logs }: ProductionLogTimelineProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<FilterCategory>("all");

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const config = ACTION_TYPE_CONFIG[log.action as ActionType];
      const matchCategory =
        category === "all" ||
        (config && config.category === category) ||
        (category === "review" && (config?.category === "creation" || config?.category === "review"));

      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        log.actor.toLowerCase().includes(q) ||
        (log.note && log.note.toLowerCase().includes(q)) ||
        (config?.label && config.label.toLowerCase().includes(q));

      return matchCategory && matchSearch;
    });
  }, [logs, search, category]);

  return (
    <div className="space-y-4">
      {/* Search & Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-clay-100 pb-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`rounded-lg px-2.5 py-1 transition ${
              category === "all"
                ? "bg-terracotta-500 text-white shadow-xs"
                : "bg-clay-100 text-clay-600 hover:bg-clay-200"
            }`}
          >
            Tất cả ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setCategory("review")}
            className={`rounded-lg px-2.5 py-1 transition ${
              category === "review"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-clay-100 text-clay-600 hover:bg-clay-200"
            }`}
          >
            Kiểm duyệt & Sửa
          </button>
          <button
            type="button"
            onClick={() => setCategory("stage")}
            className={`rounded-lg px-2.5 py-1 transition ${
              category === "stage"
                ? "bg-terracotta-600 text-white shadow-xs"
                : "bg-clay-100 text-clay-600 hover:bg-clay-200"
            }`}
          >
            Công đoạn
          </button>
          <button
            type="button"
            onClick={() => setCategory("qc")}
            className={`rounded-lg px-2.5 py-1 transition ${
              category === "qc"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-clay-100 text-clay-600 hover:bg-clay-200"
            }`}
          >
            QC
          </button>
          <button
            type="button"
            onClick={() => setCategory("rework")}
            className={`rounded-lg px-2.5 py-1 transition ${
              category === "rework"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-clay-100 text-clay-600 hover:bg-clay-200"
            }`}
          >
            Làm lại / Hủy
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-clay-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Lọc nhật ký..."
            className="w-36 rounded-lg border border-clay-200 bg-clay-50 py-1 pl-7 pr-2 text-xs focus:border-terracotta-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Timeline entries */}
      {filteredLogs.length === 0 ? (
        <p className="text-center py-6 text-xs text-clay-400">Không có nhật ký phù hợp bộ lọc.</p>
      ) : (
        <div className="relative border-l-2 border-clay-200 ml-3 pl-6 space-y-4">
          {filteredLogs.map((log) => {
            const config = ACTION_TYPE_CONFIG[log.action as ActionType];
            const actorLower = log.actor.toLowerCase();
            const isHuman =
              actorLower.includes("quản lý") ||
              actorLower.includes("thợ") ||
              actorLower.includes("kcs") ||
              actorLower.includes("kiểm định") ||
              actorLower.includes("nhân viên") ||
              log.actorType === "USER";
            const isSystem = !isHuman;

            return (
              <div key={log.id} className="relative group">
                {/* Dot perfectly centered on left border line */}
                <div className="absolute -left-[37px] top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white border-2 border-clay-300 group-hover:border-terracotta-500 shadow-xs transition z-10">
                  {getActionIcon(log.action)}
                </div>

                <div className="rounded-xl border border-clay-200/70 bg-clay-50/50 p-3.5 text-xs transition hover:bg-white hover:shadow-xs">
                  {/* Top line: Action badge + Actor + Time */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                          config?.bg ?? "bg-clay-100"
                        } ${config?.text ?? "text-clay-800"} ${config?.border ?? "border-clay-200"}`}
                      >
                        {config?.label ?? log.action}
                      </span>

                      <span className="font-bold text-clay-800">{log.actor}</span>

                      {isSystem ? (
                        <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-700">
                          <Bot className="h-2.5 w-2.5" />
                          Hệ thống AI
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                          <UserCheck className="h-2.5 w-2.5" />
                          Thợ / Quản lý
                        </span>
                      )}
                    </div>

                    <span
                      className="text-[10px] text-clay-400 font-normal shrink-0"
                      title={new Date(log.createdAt).toLocaleString("vi-VN")}
                    >
                      {timeAgo(log.createdAt)}
                    </span>
                  </div>

                  {/* Note text */}
                  {log.note && (
                    <p className="mt-2 text-clay-700 leading-relaxed font-normal bg-white p-2.5 rounded-lg border border-clay-100 break-words">
                      {log.note}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
