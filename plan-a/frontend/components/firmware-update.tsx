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
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  } catch {
    return iso
  }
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
          if (resp.ok) {
            setData(await resp.json())
          } else {
            setError("加载固件信息失败")
          }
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
      } else {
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
    <div className="w-full max-w-sm mx-auto">
      <div className="text-center mb-8">
        <div className="text-4xl mb-3">📡</div>
        <h1 className="text-xl font-semibold text-foreground mb-1">固件更新</h1>
        <p className="text-sm text-muted-foreground">
          设备 <span className="font-mono text-foreground">{sn}</span>
        </p>
      </div>

      {loading && (
        <div className="bg-card border border-border rounded-sm p-8 text-center">
          <p className="text-sm text-muted-foreground">加载中…</p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-sm p-6 text-center">
          <p className="text-sm text-destructive mb-3">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm bg-card border border-border rounded-sm hover:bg-secondary transition-colors"
          >
            重试
          </button>
        </div>
      )}

      {!loading && !error && data && !done && (
        <>
          {data.latest ? (
            <div className="bg-card border border-border rounded-sm overflow-hidden">
              <div className="px-6 py-5 border-b border-border">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">可用固件</p>
                <p className="text-base font-semibold text-foreground break-all">{data.latest.name}</p>
              </div>
              <div className="px-6 py-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">大小</span>
                  <span className="text-foreground">{formatSize(data.latest.size)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">更新日期</span>
                  <span className="text-foreground">{formatDate(data.latest.updatedAt)}</span>
                </div>
              </div>
              <div className="px-6 py-5 border-t border-border">
                <button
                  onClick={handlePush}
                  disabled={pushing}
                  className="w-full py-3 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors disabled:opacity-50 pixel-button"
                >
                  {pushing ? "推送中…" : "🔄 一键更新固件"}
                </button>
                <p className="text-[11px] text-muted-foreground text-center mt-3 leading-relaxed">
                  请确保手机蓝牙已连接阅读器，<br />固件将通过蓝牙自动传输到设备。
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-sm p-8 text-center">
              <p className="text-lg mb-2">📭</p>
              <p className="text-sm text-muted-foreground">暂无可用固件</p>
              <p className="text-xs text-muted-foreground mt-1">请联系设备供应商获取固件文件</p>
            </div>
          )}
        </>
      )}

      {done && (
        <div className="bg-card border border-success/30 rounded-sm p-8 text-center">
          <div className="text-4xl mb-3">✅</div>
          <h2 className="text-lg font-semibold text-foreground mb-2">固件已推送</h2>
          <p className="text-sm text-muted-foreground mb-4">
            固件已加入设备同步队列，<br />阅读器将在蓝牙同步时自动下载更新。
          </p>
          <p className="text-xs text-muted-foreground">
            设备 <span className="font-mono">{sn}</span>
          </p>
        </div>
      )}
    </div>
  )
}
