"use client"

import { useState } from "react"

interface StepInfo {
  step: number
  title: string
  desc: string
  borderColor: string
  badgeBg: string
  badgeColor: string
  screenshots: string[]
  labels?: string[]
}

const steps: StepInfo[] = [
  {
    step: 1,
    title: "开启网络共享",
    desc: "安卓：开启「蓝牙共享网络」；部分机型需开启「个人热点」。iPhone：设置 → 个人热点",
    borderColor: "var(--success)",
    badgeBg: "#e6f0e8",
    badgeColor: "var(--success)",
    screenshots: [
      "/guide/android-bluetooth-network.jpg",
      "/guide/android-hotspot.jpg",
      "/guide/iphone-hotspot.jpg",
    ],
    labels: ["安卓 · 蓝牙共享网络", "安卓 · 个人热点", "iPhone · 个人热点"],
  },
  {
    step: 2,
    title: "蓝牙配对",
    desc: "安卓：蓝牙设置中找到 E6S 并配对。iPhone：开启蓝牙，选择 E6S 完成配对",
    borderColor: "var(--accent)",
    badgeBg: "#faf0e8",
    badgeColor: "var(--accent)",
    screenshots: [
      "/guide/android-bluetooth-pair.jpg",
      "/guide/iphone-bluetooth-pair.jpg",
    ],
    labels: ["安卓 · 蓝牙配对", "iPhone · 蓝牙配对"],
  },
  {
    step: 3,
    title: "推送传书",
    desc: "勾选书籍点击推送，阅读器点同步即可下载",
    borderColor: "var(--primary)",
    badgeBg: "#e8ecf0",
    badgeColor: "var(--primary)",
    screenshots: ["/guide/android-sync-1.jpg"],
  },
]

function FullView({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(0,0,0,0.85)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <img
        src={src}
        alt={alt}
        onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        style={{ maxHeight: "85vh", maxWidth: "94vw", objectFit: "contain" }}
      />
      <button
        onClick={onClose}
        style={{
          position: "absolute", top: 24, right: 24, width: 40, height: 40,
          background: "rgba(255,255,255,0.2)", border: "none", color: "#fff",
          fontSize: 22, cursor: "pointer", borderRadius: "50%",
        }}
      >
        ✕
      </button>
    </div>
  )
}

function PreviewPanel({
  screenshots,
  labels,
  activeIndex,
  onIndexChange,
  borderColor,
}: {
  screenshots: string[]
  labels?: string[]
  activeIndex: number
  onIndexChange: (i: number) => void
  borderColor: string
}) {
  const currentSrc = screenshots[activeIndex] || screenshots[0]
  const hasMultiple = screenshots.length > 1
  const currentLabel = labels?.[activeIndex]

  return (
    <div className="px-8 py-10 sm:px-12 sm:py-12">
      <h3 className="text-sm font-semibold text-foreground mb-8">
        📱 操作示意图
      </h3>

      <div
        className="bg-secondary border border-border rounded-sm overflow-hidden mb-3 cursor-pointer"
        onClick={() => window.open(currentSrc, "_blank")}
      >
        <img
          src={currentSrc}
          alt={currentLabel || "操作示意图"}
          className="w-full h-auto object-contain"
          style={{ maxHeight: "520px" }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        />
      </div>

      {currentLabel && (
        <p className="text-xs text-muted-foreground text-center mb-3">{currentLabel}</p>
      )}

      {hasMultiple && (
        <div className="flex justify-center gap-2 mb-5">
          {screenshots.map((_, i) => (
            <button
              key={i}
              onClick={() => onIndexChange(i)}
              className="w-3 h-3 rounded-full border-none cursor-pointer transition-all"
              style={{
                background: i === activeIndex ? borderColor : "var(--border)",
                transform: i === activeIndex ? "scale(1.3)" : "scale(1)",
              }}
              aria-label={labels?.[i] || `查看第${i + 1}张图`}
            />
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground text-center leading-relaxed">
        点击左侧步骤卡片切换示意图，点击图片放大查看
      </p>
    </div>
  )
}

interface SetupGuideProps {
  sn: string
  onComplete: () => void
}

export function SetupGuide({ sn, onComplete }: SetupGuideProps) {
  const [activeStep, setActiveStep] = useState(1)
  const [previewIndex, setPreviewIndex] = useState(0)
  const [fullView, setFullView] = useState<string | null>(null)

  const currentStep = steps.find((s) => s.step === activeStep) || steps[0]

  const handleStepClick = (step: number) => {
    setActiveStep(step)
    setPreviewIndex(0)
  }

  return (
    <div className="w-full max-w-[1400px]">
      {/* ============ Header ============ */}
      <div className="mb-10 sm:mb-16 text-center">
        <h1 className="text-2xl sm:text-3xl font-semibold text-foreground tracking-tight mb-3">
          传书前准备
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          {sn ? (
            <>
              设备 SN：
              <span className="font-mono text-foreground font-medium">{sn}</span>
            </>
          ) : (
            "设备 SN：未识别"
          )}
        </p>
      </div>

      {/* ============ Desktop: two-column layout ============ */}
      <div className="hidden sm:grid sm:grid-cols-[1fr_1fr] gap-20">
        {/* Left column: step cards */}
        <div className="flex flex-col gap-12">
          {steps.map((s) => {
            const isActive = activeStep === s.step
            return (
              <div
                key={s.step}
                onClick={() => handleStepClick(s.step)}
                className="cursor-pointer transition-all bg-card border border-border rounded-sm"
                style={{
                  borderLeftWidth: 5,
                  borderLeftColor: s.borderColor,
                  padding: "32px 36px",
                  boxShadow: isActive
                    ? "0 3px 24px rgba(0,0,0,0.06)"
                    : "0 1px 4px rgba(0,0,0,0.03)",
                  opacity: isActive ? 1 : 0.7,
                }}
              >
                <div className="flex items-center gap-4 mb-4">
                  <span
                    className="text-xs font-bold px-3 py-1.5 rounded-sm tracking-widest"
                    style={{ background: s.badgeBg, color: s.badgeColor }}
                  >
                    STEP {s.step}
                  </span>
                  <span className="text-xl font-semibold text-foreground">
                    {s.title}
                  </span>
                </div>
                <p className="text-base text-muted-foreground leading-relaxed">
                  {s.desc}
                </p>
              </div>
            )
          })}

          <div className="pt-6">
            <button
              onClick={onComplete}
              className="w-full sm:w-auto px-12 py-4 text-base font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors pixel-button"
            >
              已完成设置，开始传书 →
            </button>
          </div>
        </div>

        {/* Right column: sticky preview */}
        <div className="self-start sticky top-12">
          <div className="bg-card border border-border rounded-sm">
            <PreviewPanel
              screenshots={currentStep.screenshots}
              labels={currentStep.labels}
              activeIndex={previewIndex}
              onIndexChange={setPreviewIndex}
              borderColor={currentStep.borderColor}
            />
          </div>
        </div>
      </div>

      {/* ============ Mobile ============ */}
      <div className="sm:hidden flex flex-col gap-6">
        {steps.map((s) => {
          const isActive = activeStep === s.step
          return (
            <div
              key={s.step}
              onClick={() => handleStepClick(s.step)}
              className="cursor-pointer bg-card border border-border rounded-sm transition-all"
              style={{
                borderLeftWidth: 4,
                borderLeftColor: s.borderColor,
                padding: "16px 18px",
                boxShadow: isActive
                  ? "0 2px 12px rgba(0,0,0,0.06)"
                  : "0 1px 2px rgba(0,0,0,0.03)",
                opacity: isActive ? 1 : 0.7,
              }}
            >
              <div className="flex items-center gap-2.5 mb-2">
                <span
                  className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wide flex-shrink-0"
                  style={{ background: s.badgeBg, color: s.badgeColor }}
                >
                  STEP {s.step}
                </span>
                <span className="text-base font-semibold text-foreground">{s.title}</span>
                {isActive && (
                  <span className="ml-auto text-[10px] text-muted-foreground">← 查看中</span>
                )}
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
            </div>
          )
        })}

        <div>
          <h3 className="text-sm font-semibold text-foreground mb-3">
            📱 STEP {activeStep} 示意图 · 左右滑动查看
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {currentStep.screenshots.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">暂无示意图</p>
            ) : (
              currentStep.screenshots.map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt={`步骤${activeStep} 示意图 ${i + 1}`}
                  onClick={() => setFullView(src)}
                  className="h-36 w-auto object-cover border border-border rounded-sm flex-shrink-0 cursor-pointer active:opacity-70"
                  style={{
                    borderColor: i === previewIndex ? currentStep.borderColor : undefined,
                    borderWidth: i === previewIndex ? 2 : 1,
                  }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
                />
              ))
            )}
          </div>
          {currentStep.screenshots.length > 1 && (
            <div className="flex justify-center gap-2 mt-3">
              {currentStep.screenshots.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setPreviewIndex(i)}
                  className="w-2.5 h-2.5 rounded-full border-none cursor-pointer transition-all"
                  style={{
                    background: i === previewIndex ? currentStep.borderColor : "var(--border)",
                    transform: i === previewIndex ? "scale(1.3)" : "scale(1)",
                  }}
                  aria-label={`查看第${i + 1}张图`}
                />
              ))}
            </div>
          )}
        </div>

        <button
          onClick={onComplete}
          className="w-full py-3.5 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors pixel-button"
        >
          已完成设置，开始传书 →
        </button>
      </div>

      {fullView && (
        <FullView src={fullView} alt="示意图" onClose={() => setFullView(null)} />
      )}
    </div>
  )
}
