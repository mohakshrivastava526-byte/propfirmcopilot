import { useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Target, AlertTriangle } from "lucide-react";

const PAIRS = ["EURUSD","GBPUSD","USDJPY","AUDUSD","USDCAD","USDCHF","NZDUSD","EURJPY","EURGBP","GBPJPY","EURNZD","GBPCAD","NZDCAD","CADCHF","CADJPY","NZDJPY","AUDCAD","XAUUSD"];
const SESSIONS = ["London","New York","Asia","Overlap"];
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

const todayDay = () => ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date().getDay()];

export default function TradeAdvisor() {
  const [form, setForm] = useState({
    pair: "EURUSD",
    direction: "long",
    session: "London",
    day: todayDay(),
    rr: "2.0",
    setup_notes: "",
  });
  const [loading, setLoading] = useState(false);
  const [verdict, setVerdict] = useState(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const ask = async (e) => {
    e.preventDefault();
    setLoading(true);
    setVerdict(null);
    try {
      const payload = { ...form, rr: parseFloat(form.rr) };
      const { data } = await api.post("/ai/advisor", payload);
      setVerdict(data);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Advisor unavailable. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const isTake = verdict?.verdict === "TAKE";

  return (
    <div className="max-w-5xl">
      <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// Pre-Trade Advisor</div>
      <h2 className="font-display text-3xl tracking-tight mb-3">Should I take this trade?</h2>
      <p className="text-sm text-zinc-400 mb-8 max-w-2xl">Describe the setup. The copilot checks it against your historical edge and gives you a verdict — fast.</p>

      <div className="grid md:grid-cols-5 gap-6">
        {/* Form */}
        <form onSubmit={ask} className="md:col-span-2 bg-[#0a0a0a] border border-white/10 p-5 space-y-4">
          {[
            ["pair", "Pair", PAIRS, "advisor-pair-select"],
            ["direction", "Direction", ["long","short"], "advisor-direction-select"],
            ["session", "Session", SESSIONS, "advisor-session-select"],
            ["day", "Day", DAYS, "advisor-day-select"],
          ].map(([k, label, opts, tid]) => (
            <div key={k}>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">{label}</label>
              <select
                data-testid={tid}
                value={form[k]} onChange={(e) => set(k, e.target.value)}
                className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono"
              >
                {opts.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">Risk:Reward</label>
            <input
              data-testid="advisor-rr-input"
              type="number" step="0.1" min="0.1" value={form.rr} onChange={(e) => set("rr", e.target.value)}
              className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">Setup Notes</label>
            <textarea
              data-testid="advisor-notes-input"
              value={form.setup_notes} onChange={(e) => set("setup_notes", e.target.value)} rows={3}
              placeholder="Confluences, structure, why this setup..."
              className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40"
            />
          </div>
          <button
            data-testid="advisor-ask-button"
            disabled={loading} type="submit"
            className="w-full bg-white text-black rounded-sm py-3 text-sm font-mono uppercase tracking-widest font-medium flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
          >
            <Target size={14} /> {loading ? "Analyzing..." : "Ask the copilot"}
          </button>
        </form>

        {/* Verdict */}
        <div className="md:col-span-3">
          {!verdict && !loading && (
            <div className="border border-dashed border-white/10 bg-[#0a0a0a] h-full min-h-[400px] flex items-center justify-center text-center p-8">
              <div>
                <Target size={24} strokeWidth={1.5} className="text-zinc-600 mx-auto mb-4" />
                <p className="text-sm text-zinc-500 max-w-sm">Fill the setup on the left and the copilot will return a verdict here.</p>
              </div>
            </div>
          )}
          {loading && (
            <div className="border border-white/10 bg-[#0a0a0a] h-full min-h-[400px] flex items-center justify-center">
              <div className="font-mono text-xs text-zinc-500 uppercase tracking-widest animate-pulse">Analyzing your edge...</div>
            </div>
          )}
          {verdict && (
            <div className="border border-white/10 bg-[#0a0a0a] p-8" data-testid="advisor-verdict-panel">
              <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-4">// Verdict</div>
              <div className={`font-display text-7xl sm:text-8xl font-semibold tracking-tighter mb-2 ${isTake ? "profit" : "loss"}`} data-testid="advisor-verdict-text">
                {verdict.verdict}
              </div>
              <div className="flex items-center gap-4 mb-8">
                <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono">Confidence</div>
                <div className="flex-1 h-1 bg-white/5">
                  <div className={`h-full ${isTake ? "bg-[#00E676]" : "bg-[#FF3B30]"}`} style={{ width: `${verdict.confidence}%` }} />
                </div>
                <div className="font-mono text-sm">{verdict.confidence}%</div>
              </div>

              <div className="space-y-5">
                <div>
                  <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Reasoning</div>
                  <p className="text-sm text-zinc-300 leading-relaxed">{verdict.reasoning}</p>
                </div>
                {verdict.key_factors?.length > 0 && (
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Key Factors</div>
                    <ul className="space-y-1.5">
                      {verdict.key_factors.map((f, i) => (
                        <li key={i} className="text-sm text-zinc-300 flex gap-2"><span className="text-[#00E676] font-mono">›</span>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {verdict.warning && (
                  <div className="border border-[#F59E0B]/30 bg-[#F59E0B]/5 p-4 flex gap-3">
                    <AlertTriangle size={16} className="text-[#F59E0B] flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-[#F59E0B]">{verdict.warning}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
