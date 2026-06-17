"use client"

import { useState, useEffect, useCallback } from "react"
import { useDropzone } from "react-dropzone"

interface FirmwareEntry {
  name: string
  size: number
  updatedAt: string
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
  } catch { return iso }
}

export function FirmwareManager() {
  const [firmware, setFirmware] = useState<FirmwareEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")

  const loadList = useCallback(async () => {
    try {
      const resp = await fetch("/api/v1/admin/firmware")
      if (resp.ok) {
        const data = await resp.json()
        setFirmware(data.firmware || [])
      } else if (resp.status === 401) {
        // session expired, handled by layout
      }
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadList() }, [loadList])

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return
    setUploading(true)
    setError("")
    for (const file of acceptedFiles) {
      try {
        const formData = new FormData()
        formData.append("firmware", file)
        const resp = await fetch("/api/v1/admin/firmware/upload", {
          method: "POST",
          body: formData,
        })
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({ error: "上传失败" }))
          setError(body.error || "上传失败")
        }
      } catch {
        setError("网络错误")
      }
    }
    setUploading(false)
    loadList()
  }, [loadList])

  const handleDelete = async (name: string) => {
    if (!confirm(`确定删除 ${name}？`)) return
    try {
      const resp = await fetch(`/api/v1/admin/firmware/${encodeURIComponent(name)}`, {
        method: "DELETE",
      })
      if (resp.ok) {
        loadList()
      } else {
        const body = await resp.json().catch(() => ({ error: "删除失败" }))
        setError(body.error || "删除失败")
      }
    } catch {
      setError("网络错误")
    }
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/octet-stream': ['.bin'] },
    maxSize: 500 * 1024 * 1024,
    disabled: uploading,
  })

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-1">固件管理</h3>
        <p className="text-sm text-muted-foreground">上传 .bin 固件到服务器仓库，用户扫码后即可推送更新</p>
      </div>

      {/* Upload Zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed p-8 text-center cursor-pointer transition-all duration-200
          ${isDragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 bg-card/50"}
          ${uploading ? "opacity-50 cursor-wait" : ""}`}
      >
        <input {...getInputProps()} />
        <svg width="40" height="40" viewBox="0 0 64 64" className="mx-auto mb-3 text-primary">
          <rect x="28" y="24" width="8" height="24" fill="currentColor"/>
          <rect x="20" y="24" width="8" height="4" fill="currentColor"/>
          <rect x="36" y="24" width="8" height="4" fill="currentColor"/>
          <rect x="24" y="20" width="8" height="4" fill="currentColor"/>
          <rect x="32" y="20" width="8" height="4" fill="currentColor"/>
          <rect x="28" y="16" width="8" height="4" fill="currentColor"/>
          <rect x="16" y="52" width="32" height="4" fill="currentColor"/>
        </svg>
        <p className="text-sm text-primary mb-1">
          {uploading ? "上传中…" : isDragActive ? "松开以上传固件" : "拖拽 .bin 文件到此处或点击上传"}
        </p>
        <p className="text-xs text-muted-foreground">仅支持 .bin 格式固件文件</p>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-sm px-4 py-3 text-sm text-destructive">
          {error}
          <button onClick={() => setError("")} className="ml-3 underline">关闭</button>
        </div>
      )}

      {/* Firmware List */}
      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-secondary/30">
          <p className="text-xs text-muted-foreground uppercase tracking-wider">
            已上传固件 {loading ? "" : `(${firmware.length})`}
          </p>
        </div>

        {loading ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">加载中…</div>
        ) : firmware.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-sm text-muted-foreground">暂无固件文件</p>
            <p className="text-xs text-muted-foreground mt-1">上传 .bin 文件以开始</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {firmware.map((f) => (
              <div key={f.name} className="px-5 py-3.5 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatSize(f.size)} · {formatDate(f.updatedAt)}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(f.name)}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors flex-shrink-0 px-3 py-1.5 border border-border rounded-sm hover:border-destructive/50"
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
