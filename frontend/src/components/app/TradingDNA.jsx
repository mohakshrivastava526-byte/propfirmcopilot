import { useEffect, useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Dna, RefreshCw, Sparkles, Shield, TrendingUp, AlertTriangle } from "lucide-react";

const Badge = ({ children, color = "white" }) => (
  <span className={`inline-block text-[10px] font-mono uppercase tracking-widest border px-2 py-0.5 ${color === "green" ? "border-[#00E676]/40 text-[#00E676]" : color === "red" ? "border-[#FF3B30]/40 text-[#FF3B30]" : color === "amber" ? "border-[#F59E0B]/40 text-[#F59E0B]" : "border-white/15 text-zinc-300"}`}>
    {children}
  </span>
);

export default function TradingDNA({ tradesCount }) {
  const [profile, setProfile] = useState(null);
  const [building, setBuilding] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/profile");
      setProfile(data.profile);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const rebuild = async () => {
    setBuilding(true);
    try {
      const { data } = await api.post("/profile/build");
      if (data.profile) {
        setProfile(data.profile);
        toast.success("Trading DNA updated");
      } else {
        toast.message(data.message || "Need more trades");
      }
    } catch (e) {
      toast.error(e.response?.data?.detail || "Build failed");
    } finally {
      setBuilding(false);
    }
  };

  if (loading) return null;

  if (!profile) {
    return (
      <div className="bg-[#0a0a0a] border border-white/10 p-6" data-testid="dna-card">
        <div className="flex items-center gap-3 mb-3">
          <Dna size={18} strokeWidth={1.5} className="text-[#00E676]" />
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Your Trading DNA</div>
        </div>
        <p className="text-sm text-zinc-400 mb-4">
          {tradesCount < 3
            ? `Log at least 3 trades (currently ${tradesCount}) and the AI will generate your personalized profile.`
            : "Generate your Trading DNA from your imported journal."}
        </p>
        <button
          data-testid="dna-build-button"
          onClick={rebuild} disabled={building || tradesCount < 3}
          className="bg-white text-black rounded-sm px-4 py-2 text-sm font-mono uppercase tracking-widest flex items-center gap-2 disabled:opacity-30"
        >
          <Sparkles size={14} /> {building ? "Building..." : "Build my Trading DNA"}
        </button>
      </div>
    );
  }

  const riskColor = profile.risk_profile === "high" ? "red" : profile.risk_profile === "low" ? "green" : "amber";

  return (
    <div className="bg-gradient-to-br from-[#0a0a0a] to-[#050505] border border-white/10 p-6" data-testid="dna-card">
      <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
        <div className="flex items-center gap-3">
          <Dna size={18} strokeWidth={1.5} className="text-[#00E676]" />
          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Your Trading DNA</div>
            <h3 className="font-display text-2xl tracking-tight mt-1">{profile.personality_type}</h3>
          </div>
        </div>
        <button data-testid="dna-rebuild-button" onClick={rebuild} disabled={building} className="text-xs text-zinc-400 hover:text-white border border-white/10 rounded-sm px-3 py-1.5 flex items-center gap-2">
          <RefreshCw size={12} className={building ? "animate-spin" : ""} /> Rebuild
        </button>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed mb-6 max-w-3xl">{profile.summary}</p>

      <div className="flex flex-wrap gap-2 mb-6">
        <Badge color={riskColor}>Risk: {profile.risk_profile}</Badge>
        {profile.best_pair && <Badge color="green">Best Pair: {profile.best_pair}</Badge>}
        {profile.worst_pair && <Badge color="red">Worst Pair: {profile.worst_pair}</Badge>}
        {profile.best_session && <Badge color="green">Best Session: {profile.best_session}</Badge>}
        {profile.worst_session && <Badge color="red">Worst Session: {profile.worst_session}</Badge>}
        {profile.best_day && <Badge color="green">Best Day: {profile.best_day}</Badge>}
        {profile.worst_day && <Badge color="red">Worst Day: {profile.worst_day}</Badge>}
        {profile.avg_rr != null && <Badge>Avg RR: {profile.avg_rr}</Badge>}
      </div>

      <div className="grid md:grid-cols-3 gap-3">
        <div className="border border-white/10 p-4 bg-black/40">
          <div className="flex items-center gap-2 mb-3"><TrendingUp size={12} className="text-[#00E676]" /><span className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">Strengths</span></div>
          <ul className="space-y-1.5">
            {(profile.strengths || []).map((s, i) => <li key={i} className="text-xs text-zinc-300 leading-relaxed">› {s}</li>)}
          </ul>
        </div>
        <div className="border border-white/10 p-4 bg-black/40">
          <div className="flex items-center gap-2 mb-3"><AlertTriangle size={12} className="text-[#FF3B30]" /><span className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">Losing Habits</span></div>
          <ul className="space-y-1.5">
            {(profile.losing_habits || []).map((s, i) => <li key={i} className="text-xs text-zinc-300 leading-relaxed">› {s}</li>)}
          </ul>
        </div>
        <div className="border border-white/10 p-4 bg-black/40">
          <div className="flex items-center gap-2 mb-3"><Shield size={12} className="text-[#3B82F6]" /><span className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">Personal Rules</span></div>
          <ul className="space-y-1.5">
            {(profile.personal_rules || []).map((s, i) => <li key={i} className="text-xs text-zinc-300 leading-relaxed">{i+1}. {s}</li>)}
          </ul>
        </div>
      </div>

      {(profile.emotional_patterns || []).length > 0 && (
        <div className="mt-4 border border-[#F59E0B]/20 bg-[#F59E0B]/5 p-4">
          <div className="text-[10px] text-[#F59E0B] uppercase tracking-widest font-mono mb-2">// Emotional Patterns</div>
          <ul className="space-y-1.5">
            {profile.emotional_patterns.map((p, i) => <li key={i} className="text-xs text-zinc-200">› {p}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
