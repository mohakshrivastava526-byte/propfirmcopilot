import { useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Brain, Sparkles, AlertTriangle, TrendingUp } from "lucide-react";

export default function AIInsights({ trades }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const analyze = async () => {
    setLoading(true);
    try {
      const { data } = await api.post("/ai/patterns");
      setResult(data);
      if (data.patterns?.length === 0) toast.message(data.summary || "Need more data");
    } catch (e) {
      toast.error(e.response?.data?.detail || "AI analysis failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="flex items-start justify-between mb-8 flex-wrap gap-4">
        <div>
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// AI Pattern Detector</div>
          <h2 className="font-display text-3xl tracking-tight">Find your edges. Kill your leaks.</h2>
          <p className="text-sm text-zinc-400 mt-3 max-w-xl">Claude reads your full journal and surfaces specific patterns — strengths to double down on and weaknesses to cut.</p>
        </div>
        <button
          data-testid="ai-analyze-button"
          onClick={analyze} disabled={loading || trades.length < 3}
          className="bg-[#00E676] text-black rounded-sm px-5 py-2.5 text-sm font-mono uppercase tracking-widest font-medium flex items-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-30"
        >
          <Sparkles size={14} /> {loading ? "Analyzing..." : "Run AI analysis"}
        </button>
      </div>

      {trades.length < 3 && (
        <div className="border border-white/10 bg-[#0a0a0a] p-8 text-center">
          <Brain size={24} strokeWidth={1.5} className="text-zinc-600 mx-auto mb-4" />
          <p className="text-sm text-zinc-400">Log at least <span className="text-white font-mono">3 trades</span> to unlock AI pattern analysis.</p>
        </div>
      )}

      {result && (
        <div className="space-y-6" data-testid="ai-result-panel">
          <div className="border border-white/10 bg-[#0a0a0a] p-6">
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-3">// Honest Assessment</div>
            <p className="text-sm text-zinc-300 leading-relaxed">{result.summary}</p>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {(result.patterns || []).map((p, i) => {
              const isStrength = p.type === "strength";
              return (
                <div key={i} className="bg-[#0a0a0a] border border-white/10 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    {isStrength ? <TrendingUp size={14} className="text-[#00E676]" /> : <AlertTriangle size={14} className="text-[#FF3B30]" />}
                    <span className={`text-[10px] uppercase tracking-widest font-mono ${isStrength ? "text-[#00E676]" : "text-[#FF3B30]"}`}>
                      {isStrength ? "Strength" : "Leak"}
                    </span>
                  </div>
                  <h3 className="font-display text-lg mb-2 tracking-tight">{p.title}</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{p.insight}</p>
                  {p.metric && <div className="mt-3 inline-block bg-white/5 border border-white/10 px-3 py-1 text-xs font-mono">{p.metric}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
