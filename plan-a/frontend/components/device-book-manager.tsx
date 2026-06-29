"use client"

import { useState, useEffect } from "react"

interface BookEntry {
  book_id: string
  sn: string
  title: string
  author: string
  file_size: number
  format: string
  created_at: string
  deleted_at: string | null
}

interface SNStats {
  sn: string
  total: number
  active: number
  deleted: number
  total_size: number
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function DeviceBookManager() {
  const [stats, setStats] = useState<SNStats[]>([])
  const [books, setBooks] = useState<BookEntry[]>([])
  const [selectedSN, setSelectedSN] = useState("")
  const [showDeleted, setShowDeleted] = useState(false)
  const [loading, setLoading] = useState(true)

  // Load per-SN stats
  useEffect(() => {
    fetch("/api/v1/admin/books/stats")
      .then(r => r.json())
      .then(d => setStats(d.stats || []))
      .catch(() => {})
  }, [])

  // Load books for selected SN
  useEffect(() => {
    if (!selectedSN) { setBooks([]); return }
    setLoading(true)
    const url = `/api/v1/admin/books?sn=${encodeURIComponent(selectedSN)}${showDeleted ? '&deleted=1' : ''}`
    fetch(url)
      .then(r => r.json())
      .then(d => setBooks(d.books || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [selectedSN, showDeleted])

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-1">设备书单管理</h3>
        <p className="text-sm text-muted-foreground">查看每个 SN 的上传记录，包括已删除的书</p>
      </div>

      {/* SN Stats Table */}
      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-secondary/30">
          <p className="text-xs text-muted-foreground uppercase tracking-wider">
            设备列表 ({stats.length})
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-secondary/20">
                <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">SN</th>
                <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground">活跃</th>
                <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground">已删</th>
                <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground">总占用</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {stats.map(s => (
                <tr
                  key={s.sn}
                  onClick={() => setSelectedSN(s.sn)}
                  className={`cursor-pointer hover:bg-secondary/50 transition-colors ${selectedSN === s.sn ? 'bg-accent/10' : ''}`}
                >
                  <td className="px-4 py-2.5 font-mono text-xs">{s.sn}</td>
                  <td className="px-4 py-2.5 text-right">{s.active}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">{s.deleted || '-'}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">{formatSize(s.total_size)}</td>
                </tr>
              ))}
              {stats.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground text-xs">暂无设备数据</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Book detail for selected SN */}
      {selectedSN && (
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-border bg-secondary/30 flex items-center justify-between">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">
              {selectedSN} — {showDeleted ? '已删除' : '活跃'} ({books.length})
            </p>
            <button
              onClick={() => setShowDeleted(!showDeleted)}
              className={`text-xs px-3 py-1 rounded-sm border transition-colors ${showDeleted ? 'border-destructive/40 text-destructive' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              {showDeleted ? '显示活跃' : '显示已删除'}
            </button>
          </div>

          {loading ? (
            <div className="px-5 py-8 text-center text-xs text-muted-foreground">加载中…</div>
          ) : books.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-muted-foreground">
              {showDeleted ? '没有已删除的书' : '该设备暂无书籍'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/20">
                    <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">书名</th>
                    <th className="text-right px-3 py-2.5 text-xs font-medium text-muted-foreground">格式</th>
                    <th className="text-right px-3 py-2.5 text-xs font-medium text-muted-foreground">大小</th>
                    <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground">上传</th>
                    {showDeleted && (
                      <th className="text-right px-4 py-2.5 text-xs font-medium text-muted-foreground">删除</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {books.map(b => (
                    <tr key={b.book_id} className={b.deleted_at ? 'opacity-60' : ''}>
                      <td className="px-4 py-2.5 max-w-[300px] truncate" title={b.title}>
                        {b.title || 'Unknown'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary/50">{b.format.toUpperCase()}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-muted-foreground text-xs">{formatSize(b.file_size)}</td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground text-xs whitespace-nowrap">
                        {b.created_at?.replace('T', ' ').slice(0, 16) || '-'}
                      </td>
                      {showDeleted && (
                        <td className="px-4 py-2.5 text-right text-muted-foreground text-xs whitespace-nowrap">
                          {b.deleted_at?.replace('T', ' ').slice(0, 16) || '-'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
