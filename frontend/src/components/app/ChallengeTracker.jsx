import { useEffect, useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Trophy, AlertTriangle, Plus, Trash2, ShieldAlert } from "lucide-react";

const FIRMS = ["FTMO","FXIFY","The Funded Trader","MyFundedFX","City Traders Imperium","Custom"];

const fmtMoney = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;

const Field = ({ label, children }) => (
  <div>
    <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">{label}</label>
    {children}
  </div>
);

const inputCls = "w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono";

const Bar = ({ pct, danger }) => (
  <div className="h-1.5 bg-white/5">
    <div className={`h-full ${danger ? "bg-[#FF3B30]" : pct >= 80 ? "bg-[#F59E0B]" : "bg-[#00E676]"}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
  </div>
);

export default function ChallengeTracker({ selectedChallengeId = "", onSelect, onChanged }) {
  const [progress, setProgress] = useState(null);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    firm_name: "FTMO",
    account_size: "100000",
    daily_loss_limit_pct: "5",
    max_drawdown_pct: "10",
    profit_target_pct: "8",
    min_trading_days: "4",
    total_days: "30",
    start_date: new Date().toISOString().slice(0,10),
  });

  const refresh = async () => {
    try {
      const progUrl = selectedChallengeId ? `/challenges/${selectedChallengeId}/progress` : "/challenges/active/progress";
      const [p, l] = await Promise.all([api.get(progUrl), api.get("/challenges")]);
      setProgress(p.data);
      setList(l.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { refresh(); }, [selectedChallengeId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const create = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = {
        ...form,
        account_size: parseFloat(form.account_size),
        daily_loss_limit_pct: parseFloat(form.daily_loss_limit_pct),
        max_drawdown_pct: parseFloat(form.max_drawdown_pct),
        profit_target_pct: parseFloat(form.profit_target_pct),
        min_trading_days: parseInt(form.min_trading_days, 10),
        total_days: parseInt(form.total_days, 10),
      };
      await api.post("/challenges", payload);
      toast.success("Challenge active");
      setShowForm(false);
      const { data } = await api.get("/challenges");
      const newest = data.find((c) => c.active);
      if (newest && onSelect) onSelect(newest.id);
      onChanged && onChanged();
      refresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create");
    } finally { setCreating(false); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this challenge?")) return;
    await api.delete(`/challenges/${id}`);
    if (id === selectedChallengeId && onSelect) onSelect("");
    onChanged && onChanged();
    refresh();
  };

  if (loading) return <div className="text-zinc-500 font-mono text-xs uppercase tracking-widest">Loading...</div>;

  const ch = progress?.challenge;
  const m = progress?.metrics;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// Challenge Tracker</div>
          <h2 className="font-display text-3xl tracking-tight">Pass the challenge.</h2>
        </div>
        <button data-testid="challenge-new-button" onClick={() => setShowForm((s) => !s)} className="bg-white text-black rounded-sm px-4 py-2 text-sm font-mono uppercase tracking-widest flex items-center gap-2">
          <Plus size={14} /> {showForm ? "Cancel" : "New challenge"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={create} className="bg-[#0a0a0a] border border-white/10 p-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <Field label="Firm">
            <select data-testid="challenge-firm-select" value={form.firm_name} onChange={(e) => set("firm_name", e.target.value)} className={inputCls}>
              {FIRMS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </Field>
          <Field label="Account Size ($)">
            <input data-testid="challenge-size-input" type="number" value={form.account_size} onChange={(e) => set("account_size", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Daily Loss Limit %">
            <input data-testid="challenge-daily-input" type="number" step="0.1" value={form.daily_loss_limit_pct} onChange={(e) => set("daily_loss_limit_pct", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Max Drawdown %">
            <input data-testid="challenge-maxdd-input" type="number" step="0.1" value={form.max_drawdown_pct} onChange={(e) => set("max_drawdown_pct", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Profit Target %">
            <input data-testid="challenge-target-input" type="number" step="0.1" value={form.profit_target_pct} onChange={(e) => set("profit_target_pct", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Min Trading Days">
            <input data-testid="challenge-mindays-input" type="number" value={form.min_trading_days} onChange={(e) => set("min_trading_days", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Total Days">
            <input data-testid="challenge-totaldays-input" type="number" value={form.total_days} onChange={(e) => set("total_days", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Start Date">
            <input data-testid="challenge-start-input" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} className={inputCls} />
          </Field>
          <div className="col-span-full">
            <button data-testid="challenge-create-button" disabled={creating} type="submit" className="bg-[#00E676] text-black rounded-sm px-5 py-2.5 text-sm font-mono uppercase tracking-widest">
              {creating ? "Creating..." : "Activate challenge"}
            </button>
          </div>
        </form>
      )}

      {!ch && !showForm && (
        <div className="border border-dashed border-white/10 bg-[#0a0a0a] p-12 text-center" data-testid="challenge-empty">
          <Trophy size={24} className="text-zinc-600 mx-auto mb-3" />
          <p className="text-sm text-zinc-400">No active challenge. Create one to track DD limits, target progress, and pass probability.</p>
        </div>
      )}

      {ch && m && (
        <div className="space-y-4" data-testid="challenge-progress-panel">
          {/* Status banner */}
          {(m.breached_daily || m.breached_max_dd) && (
            <div className="border border-[#FF3B30]/40 bg-[#FF3B30]/10 p-4 flex items-center gap-3" data-testid="challenge-failed-banner">
              <ShieldAlert className="text-[#FF3B30]" size={20} />
              <div>
                <div className="font-mono text-sm text-[#FF3B30] uppercase tracking-widest">FAILED — {m.breached_max_dd ? "Max DD breached" : "Daily loss limit breached"}</div>
                <p className="text-xs text-zinc-400 mt-1">The account is technically gone. Use this as a debrief.</p>
              </div>
            </div>
          )}
          {m.status === "passed" && (
            <div className="border border-[#00E676]/40 bg-[#00E676]/10 p-4 flex items-center gap-3">
              <Trophy className="text-[#00E676]" size={20} />
              <div className="font-mono text-sm text-[#00E676] uppercase tracking-widest">PASSED — Profit target met</div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-3">
            <div className="bg-[#0a0a0a] border border-white/10 p-5">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Profit Target</div>
                <div className="font-mono text-xs text-zinc-400">{m.progress_pct}%</div>
              </div>
              <div className="font-mono text-2xl mb-2 {m.cumulative_pnl >= 0 ? 'profit' : 'loss'}">
                <span className={m.cumulative_pnl >= 0 ? "profit" : "loss"}>{fmtMoney(m.cumulative_pnl)}</span>
                <span className="text-zinc-600 text-base"> / {fmtMoney(m.target_usd)}</span>
              </div>
              <Bar pct={m.progress_pct} />
            </div>

            <div className="bg-[#0a0a0a] border border-white/10 p-5">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Pass Probability</div>
                <div className="font-mono text-xs text-zinc-400">{m.status.toUpperCase()}</div>
              </div>
              <div className="font-mono text-2xl mb-2" style={{ color: m.pass_probability >= 65 ? "#00E676" : m.pass_probability >= 35 ? "#F59E0B" : "#FF3B30" }} data-testid="challenge-pass-probability">{m.pass_probability}%</div>
              <Bar pct={m.pass_probability} />
              {m.pace_explanation && <p className="text-xs text-zinc-500 mt-2 font-mono">{m.pace_explanation}</p>}
            </div>

            <div className="bg-[#0a0a0a] border border-white/10 p-5">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Max Drawdown Used</div>
                <div className="font-mono text-xs text-zinc-400">{m.dd_used_pct}%</div>
              </div>
              <div className="font-mono text-2xl mb-2 loss">-{fmtMoney(Math.max(0, m.max_dd_usd * m.dd_used_pct / 100))}<span className="text-zinc-600 text-base"> / {fmtMoney(m.max_dd_usd)}</span></div>
              <Bar pct={m.dd_used_pct} danger={m.dd_used_pct >= 80} />
              {m.dd_used_pct >= 60 && m.dd_used_pct < 100 && (
                <div className="mt-2 text-xs text-[#F59E0B] font-mono flex items-center gap-1"><AlertTriangle size={12} /> {m.dd_used_pct >= 80 ? "DANGER" : "WARNING"} — {Math.round(m.dd_used_pct)}% of max DD used</div>
              )}
            </div>

            <div className="bg-[#0a0a0a] border border-white/10 p-5">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// Today vs Daily Limit</div>
                <div className="font-mono text-xs text-zinc-400">{m.today_used_pct}%</div>
              </div>
              <div className="font-mono text-2xl mb-2"><span className={m.today_pnl >= 0 ? "profit" : "loss"}>{fmtMoney(m.today_pnl)}</span><span className="text-zinc-600 text-base"> / -{fmtMoney(m.daily_limit_usd)}</span></div>
              <Bar pct={m.today_used_pct} danger={m.today_used_pct >= 80} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#0a0a0a] border border-white/10 p-4"><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Days Traded</div><div className="font-mono text-xl">{m.days_traded} / {ch.min_trading_days || 0}</div></div>
            <div className="bg-[#0a0a0a] border border-white/10 p-4"><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Days Elapsed</div><div className="font-mono text-xl">{m.days_elapsed}</div></div>
            <div className="bg-[#0a0a0a] border border-white/10 p-4"><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Days Remaining</div><div className="font-mono text-xl">{m.days_remaining}</div></div>
            <div className="bg-[#0a0a0a] border border-white/10 p-4"><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">Worst Day</div><div className="font-mono text-xl loss">{fmtMoney(m.worst_day_pnl)}</div></div>
          </div>

          <div className="text-xs text-zinc-500 font-mono">
            Tracking: <span className="text-white">{ch.firm_name}</span> · {fmtMoney(ch.account_size)} · {ch.daily_loss_limit_pct}% daily · {ch.max_drawdown_pct}% max DD · {ch.profit_target_pct}% target
          </div>
        </div>
      )}

      {list.length > 0 && (
        <div className="bg-[#0a0a0a] border border-white/10 overflow-hidden" data-testid="challenge-list">
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono p-4 border-b border-white/10">// All Challenges — click to view</div>
          {list.map((c) => (
            <div key={c.id} className={`flex items-center justify-between p-4 border-b border-white/5 text-sm ${c.id === selectedChallengeId ? "bg-[#00E676]/5" : ""}`}>
              <button
                data-testid={`challenge-select-${c.id}`}
                onClick={() => onSelect && onSelect(c.id)}
                className="font-mono text-left hover:text-[#00E676] transition-colors"
              >
                {c.id === selectedChallengeId && <span className="text-[#00E676] mr-2">▸</span>}
                {c.firm_name} · {fmtMoney(c.account_size)} · {c.start_date.slice(0,10)}
              </button>
              <div className="flex items-center gap-3">
                <span className={`text-[10px] font-mono uppercase tracking-widest ${c.status === "passed" ? "text-[#00E676]" : c.status === "failed" ? "text-[#FF3B30]" : "text-zinc-400"}`}>{c.status}{c.active ? " · ACTIVE" : ""}</span>
                <button onClick={() => del(c.id)} className="text-zinc-500 hover:text-[#FF3B30]"><Trash2 size={12} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
