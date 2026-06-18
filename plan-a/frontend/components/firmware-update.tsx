"use client"

import { useState, useEffect } from "react"

interface FirmwareFile {
  name: string
  size: number
  updatedAt: string
}

interface FirmwareData {
  sn: string
  firmware: FirmwareFile[]
  latest: FirmwareFile | null
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${d.getFullYear()}/${m}/${day}`
  } catch { return iso }
}

export function FirmwareUpdate({ sn }: { sn: string }) {
  const [data, setData] = useState<FirmwareData | null>(null)
  const [loading, setLoading] = useState(true)
  const [pushing, setPushing] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const resp = await fetch(`/api/v1/devices/${encodeURIComponent(sn)}/firmware`)
        if (!cancelled) {
          if (resp.ok) setData(await resp.json())
          else setError("加载固件信息失败")
        }
      } catch {
        if (!cancelled) setError("网络错误，请重试")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [sn])

  const handlePush = async () => {
    if (!data?.latest) return
    setPushing(true)
    setError("")
    try {
      const resp = await fetch(
        `/api/v1/devices/${encodeURIComponent(sn)}/firmware/push`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: data.latest.name }),
        }
      )
      if (resp.ok) {
        setDone(true)
        setTimeout(() => { window.location.href = `/?sn=${encodeURIComponent(sn)}` }, 1000)
      }
      else {
        const body = await resp.json().catch(() => ({ error: "推送失败" }))
        setError(body.error || "推送失败")
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setPushing(false)
    }
  }

  return (
    <div className="w-full max-w-[460px] mx-auto">
      {/* Header */}
      <div className="text-center mb-8">
        {/* Pixel chip icon */}
        <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4 text-foreground">
          <rect x="16" y="12" width="32" height="40" fill="none" stroke="currentColor" strokeWidth="2"/>
          <rect x="20" y="16" width="24" height="28" fill="currentColor" opacity="0.1"/>
          <rect x="28" y="24" width="8" height="8" fill="currentColor" opacity="0.3"/>
          <rect x="24" y="36" width="16" height="2" fill="currentColor" opacity="0.2"/>
          <rect x="24" y="40" width="12" height="2" fill="currentColor" opacity="0.2"/>
          <rect x="20" y="8" width="4" height="4" fill="currentColor"/>
          <rect x="28" y="8" width="8" height="4" fill="currentColor"/>
          <rect x="40" y="8" width="4" height="4" fill="currentColor"/>
        </svg>
        <h1 className="text-2xl font-semibold text-foreground tracking-tight mb-2">固件更新</h1>
        <p className="text-sm text-muted-foreground">
          设备 SN <code className="font-mono text-foreground font-medium ml-1">{sn}</code>
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-card border border-border rounded-sm px-10 py-14 text-center">
          <div className="flex gap-1.5 justify-center mb-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="w-2 h-2 bg-muted-foreground/40 animate-pulse"
                style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">加载固件信息…</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="bg-card border border-border rounded-sm px-8 py-10 text-center">
          <p className="text-sm text-destructive mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 text-sm border border-border rounded-sm hover:bg-secondary transition-colors"
          >
            重试
          </button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && data && !data.latest && !done && (
        <div className="bg-card border border-border rounded-sm px-8 py-12 text-center">
          <svg width="40" height="40" viewBox="0 0 64 64" className="mx-auto mb-4 text-muted-foreground/60">
            <rect x="28" y="16" width="8" height="24" fill="currentColor"/>
            <rect x="16" y="36" width="32" height="6" fill="currentColor"/>
            <rect x="20" y="12" width="6" height="8" fill="currentColor"/>
            <rect x="38" y="12" width="6" height="8" fill="currentColor"/>
          </svg>
          <p className="text-sm text-muted-foreground mb-1">暂无可用固件</p>
          <p className="text-xs text-muted-foreground mb-4">请联系设备供应商获取最新固件</p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2 text-xs border border-border rounded-sm hover:bg-secondary transition-colors"
          >
            刷新检查
          </button>
        </div>
      )}

      {/* Done */}
      {done && data?.latest && (
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          <div className="px-8 py-10 text-center">
            <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4" style={{ color: "var(--success)" }}>
              <rect x="16" y="28" width="12" height="12" fill="currentColor"/>
              <rect x="28" y="36" width="20" height="12" fill="currentColor"/>
              <rect x="48" y="24" width="8" height="4" fill="currentColor"/>
            </svg>
            <h2 className="text-xl font-semibold text-foreground mb-2">固件已推送</h2>
            <code className="text-sm text-foreground font-medium">{sn}</code>
          </div>

          <div className="border-t border-border px-7 py-5">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--success)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#e6f0e8", color: "var(--success)" }}>
                ✓ DONE
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground break-all">{data.latest.name}</p>
                <p className="text-xs text-muted-foreground mt-1">已加入同步队列，阅读器蓝牙同步时自动下载更新</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-5">
              <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">大小</p>
                <p className="text-sm font-semibold text-foreground">{formatSize(data.latest.size)}</p>
              </div>
              <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">状态</p>
                <p className="text-sm font-semibold" style={{ color: "var(--success)" }}>已推送</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ready state — the main card */}
      {!loading && !error && data?.latest && !done && (
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          {/* Step 1: Check firmware version (green) */}
          <div className="px-7 py-6">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--success)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#e6f0e8", color: "var(--success)" }}>
                STEP 1
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">检查固件版本</p>
                <p className="text-xs text-muted-foreground mt-1">确认以下固件是否为最新可用版本</p>
              </div>
            </div>

            {/* Firmware file info */}
            <div className="ml-[30px] mt-4">
              <p className="text-base font-bold text-foreground break-all leading-snug">
                📦 {data.latest.name}
              </p>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">大小</p>
                  <p className="text-sm font-semibold text-foreground">{formatSize(data.latest.size)}</p>
                </div>
                <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">日期</p>
                  <p className="text-sm font-semibold text-foreground">{formatDate(data.latest.updatedAt)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-border" />

          {/* Step 2: Push (orange/accent) */}
          <div className="px-7 py-6">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--accent)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#faf0e8", color: "var(--accent)" }}>
                STEP 2
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">推送到设备</p>
                <p className="text-xs text-muted-foreground mt-1">固件将通过蓝牙自动传输到你的阅读器</p>
              </div>
            </div>

            <div className="mt-5">
              <button
                onClick={handlePush}
                disabled={pushing}
                className="w-full py-3.5 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors disabled:opacity-50 pixel-button"
              >
                {pushing ? "推送中…" : "🔄 一键更新固件"}
              </button>
              <p className="text-[11px] text-muted-foreground text-center mt-3 leading-relaxed">
                请确保手机蓝牙已连接阅读器<br />阅读器同步时将自动下载固件
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Skip / back to book transfer */}
      <div className="text-center mt-6">
        <a
          href={`/?sn=${encodeURIComponent(sn)}`}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors underline-offset-2 hover:underline"
        >
          ← 跳过，前往传书
        </a>
      </div>
    </div>
  )
}
