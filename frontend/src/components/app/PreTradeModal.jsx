import { useEffect, useState } from "react";
import api from "@/lib/api";
import { ShieldAlert, ArrowLeft, AlertTriangle, Loader2, Check, X } from "lucide-react";

const COLORS = {
  GREEN: { bg: "#00E676", text: "black", label: "GREEN", title: "Take it. Setup aligns with your edge.", icon: Check, ring: "border-[#00E676]" },
  YELLOW: { bg: "#F59E0B", text: "black", label: "YELLOW", title: "Caution. Below-average win rate here.", icon: AlertTriangle, ring: "border-[#F59E0B]" },
  RED: { bg: "#FF3B30", text: "white", label: "RED", title: "Stop. This matches your worst patterns.", icon: ShieldAlert, ring: "border-[#FF3B30]" },
};

export default function PreTradeModal({ open, setup, onSkip, onOverride }) {
  const [loading, setLoading] = useState(true);
  const [verdict, setVerdict] = useState(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setVerdict(null);
    (async () => {
      try {
        const { data } = await api.post("/ai/precheck", setup);
        if (!cancelled) setVerdict(data);
      } catch {
        if (!cancelled) setVerdict({ verdict: "YELLOW", headline: "Could not analyze", reasoning: "AI unavailable — proceed with discipline.", historical_winrate: "n/a", recommendation: "", confidence: 0 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, setup]);

  if (!open) return null;

  const v = verdict ? COLORS[verdict.verdict] || COLORS.YELLOW : null;
  const Icon = v?.icon || Loader2;

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" data-testid="pretrade-modal">
      <div className={`bg-[#050505] border-2 ${v?.ring || "border-white/20"} max-w-xl w-full p-8 relative`}>
        <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-3">// AI Pre-Trade Check</div>

        {loading && (
          <div className="py-12 text-center">
            <Loader2 size={28} className="text-[#00E676] mx-auto mb-4 animate-spin" />
            <p className="text-sm text-zinc-400 font-mono uppercase tracking-widest">Checking your edge...</p>
          </div>
        )}

        {verdict && !loading && (
          <>
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3" style={{ background: v.bg, color: v.text }}>
                <Icon size={28} strokeWidth={2} />
              </div>
              <div>
                <div className="font-display text-5xl font-semibold tracking-tighter" style={{ color: v.bg }} data-testid="pretrade-verdict-text">
                  {v.label}
                </div>
                <p className="text-sm text-zinc-300 mt-1">{verdict.headline}</p>
              </div>
            </div>

            <div className="border border-white/10 bg-black/40 p-4 mb-4">
              <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Reasoning</div>
              <p className="text-sm text-zinc-200 leading-relaxed">{verdict.reasoning}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="border border-white/10 p-3">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">Historical Win Rate</div>
                <div className="font-mono text-lg">{verdict.historical_winrate}</div>
              </div>
              <div className="border border-white/10 p-3">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">Confidence</div>
                <div className="font-mono text-lg">{verdict.confidence}%</div>
              </div>
            </div>

            {verdict.recommendation && (
              <div className="border-l-2 border-[#00E676] pl-3 mb-6">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">Recommendation</div>
                <p className="text-sm text-zinc-200">{verdict.recommendation}</p>
              </div>
            )}

            <div className="flex gap-3">
              <button
                data-testid="pretrade-skip-button"
                onClick={onSkip}
                className="flex-1 bg-white text-black rounded-sm py-3 text-sm font-mono uppercase tracking-widest flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform"
              >
                <ArrowLeft size={14} /> Skip this trade
              </button>
              <button
                data-testid="pretrade-override-button"
                onClick={() => onOverride(verdict.verdict)}
                className="flex-1 border border-white/15 rounded-sm py-3 text-sm font-mono uppercase tracking-widest text-zinc-400 hover:bg-white/5 flex items-center justify-center gap-2"
              >
                Override <X size={14} />
              </button>
            </div>
            <p className="text-[10px] text-zinc-600 text-center mt-3 font-mono uppercase tracking-widest">
              {verdict.verdict === "GREEN" ? "Override means you decided not to take a GREEN setup." : "Overrides are tracked. The AI keeps score."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
