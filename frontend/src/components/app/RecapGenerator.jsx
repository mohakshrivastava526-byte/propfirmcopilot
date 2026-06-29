import { useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Sparkles, Copy, Check, Loader2 } from "lucide-react";

const PLATFORMS = [
  { id: "twitter", label: "Twitter / X" },
  { id: "instagram", label: "Instagram" },
  { id: "telegram", label: "Telegram" },
];
const TONES = [
  { id: "honest", label: "Honest" },
  { id: "hype", label: "Hype" },
  { id: "educational", label: "Educational" },
];

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function RecapGenerator() {
  const [start, setStart] = useState(todayISO());
  const [end, setEnd] = useState(todayISO());
  const [platform, setPlatform] = useState("twitter");
  const [tone, setTone] = useState("honest");
  const [loading, setLoading] = useState(false);
  const [out, setOut] = useState(null);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    setLoading(true);
    setOut(null);
    try {
      const { data } = await api.post("/ai/recap", { start_date: start, end_date: end, platform, tone });
      if (!data.text) toast.message(data.message || "No trades in that range");
      setOut(data);
    } catch {
      toast.error("Recap failed");
    } finally { setLoading(false); }
  };

  const copy = () => {
    if (!out?.text) return;
    navigator.clipboard.writeText(out.text);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1800);
  };

  const inputCls = "w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono";
  const Pill = ({ active, onClick, children, testid }) => (
    <button data-testid={testid} onClick={onClick} className={`px-3 py-2 rounded-sm text-xs font-mono uppercase tracking-widest border ${active ? "bg-white text-black border-white" : "border-white/15 text-zinc-400 hover:bg-white/5"}`}>{children}</button>
  );

  return (
    <div className="max-w-5xl">
      <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// AI Recap Generator</div>
      <h2 className="font-display text-3xl tracking-tight mb-3">Post a session recap in 30 seconds.</h2>
      <p className="text-sm text-zinc-400 mb-8 max-w-2xl">Claude turns your real trade data into a ready-to-post Twitter/Instagram/Telegram caption. No invented numbers — just your edge, on brand for @traderskom.</p>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-[#0a0a0a] border border-white/10 p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">From</label>
              <input data-testid="recap-start-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">To</label>
              <input data-testid="recap-end-input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Platform</div>
            <div className="flex gap-2 flex-wrap">{PLATFORMS.map((p) => <Pill key={p.id} testid={`recap-platform-${p.id}`} active={platform === p.id} onClick={() => setPlatform(p.id)}>{p.label}</Pill>)}</div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Tone</div>
            <div className="flex gap-2 flex-wrap">{TONES.map((p) => <Pill key={p.id} testid={`recap-tone-${p.id}`} active={tone === p.id} onClick={() => setTone(p.id)}>{p.label}</Pill>)}</div>
          </div>
          <button
            data-testid="recap-generate-button"
            disabled={loading} onClick={generate}
            className="w-full bg-[#00E676] text-black rounded-sm py-3 text-sm font-mono uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <><Loader2 size={14} className="animate-spin" /> Writing...</> : <><Sparkles size={14} /> Generate recap</>}
          </button>
        </div>

        <div className="bg-[#0a0a0a] border border-white/10 p-5 min-h-[400px] flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Draft</div>
            {out?.text && (
              <button data-testid="recap-copy-button" onClick={copy} className="text-xs text-zinc-400 hover:text-white flex items-center gap-1.5 border border-white/10 rounded-sm px-3 py-1.5">
                {copied ? <><Check size={12} className="text-[#00E676]" /> Copied</> : <><Copy size={12} /> Copy</>}
              </button>
            )}
          </div>
          {!out && !loading && (
            <div className="flex-1 flex items-center justify-center text-center">
              <p className="text-sm text-zinc-500 max-w-xs">Set your range, pick a platform and tone, then generate. The post lands here ready to copy.</p>
            </div>
          )}
          {loading && (
            <div className="flex-1 flex items-center justify-center">
              <div className="font-mono text-xs text-zinc-500 uppercase tracking-widest animate-pulse">Drafting your post...</div>
            </div>
          )}
          {out?.text && (
            <>
              <pre data-testid="recap-output" className="flex-1 whitespace-pre-wrap text-sm text-zinc-100 leading-relaxed font-sans">{out.text}</pre>
              {out.stats && (
                <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-3 gap-3 text-center">
                  <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">Trades</div><div className="font-mono text-sm mt-1">{out.stats.trades}</div></div>
                  <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">Win Rate</div><div className="font-mono text-sm mt-1">{out.stats.win_rate}%</div></div>
                  <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">P&L</div><div className={`font-mono text-sm mt-1 ${out.stats.pnl >= 0 ? "profit" : "loss"}`}>${out.stats.pnl}</div></div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
