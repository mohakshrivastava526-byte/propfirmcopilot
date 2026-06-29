import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, BarChart, Bar, Cell } from "recharts";
import { useEffect, useState } from "react";
import api from "@/lib/api";
import TradingDNA from "./TradingDNA";

const StatCard = ({ label, value, mono = true, accent }) => (
  <div className="bg-[#0a0a0a] border border-white/10 p-5">
    <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-3">{label}</div>
    <div className={`${mono ? "font-mono" : "font-display"} text-2xl ${accent || ""}`}>{value}</div>
  </div>
);

const fmtMoney = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;

const TooltipBox = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#0a0a0a] border border-white/15 p-3 text-xs font-mono">
      {payload.map((p, i) => (
        <div key={i} className="flex gap-3">
          <span className="text-zinc-500 uppercase tracking-widest">{p.name}</span>
          <span>{typeof p.value === "number" ? p.value.toFixed(2) : p.value}</span>
        </div>
      ))}
    </div>
  );
};

export default function Overview({ stats, trades, challengeId }) {
  const [overrideStats, setOverrideStats] = useState(null);
  const [progress, setProgress] = useState(null);
  useEffect(() => {
    api.get("/overrides/stats").then((r) => setOverrideStats(r.data)).catch(() => {});
  }, [trades.length]);
  useEffect(() => {
    const url = challengeId ? `/challenges/${challengeId}/progress` : "/challenges/active/progress";
    api.get(url).then((r) => setProgress(r.data)).catch(() => setProgress(null));
  }, [challengeId, trades.length]);

  if (!stats || stats.total_trades === 0) {
    return (
      <div className="space-y-6">
        <div className="border border-dashed border-white/10 bg-[#0a0a0a] p-16 text-center">
          <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-3">// No trades yet</div>
          <h2 className="font-display text-2xl mb-3">Log your first trade — or upload your journal.</h2>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">The AI needs data to find your edge. Use <span className="text-white">Upload Journal</span> to import your existing history in seconds.</p>
        </div>
      </div>
    );
  }

  const pnlClass = (v) => (v >= 0 ? "profit" : "loss");

  const pm = progress?.metrics;
  const ppColor = (p) => (p >= 65 ? "#00E676" : p >= 35 ? "#F59E0B" : "#FF3B30");

  return (
    <div className="space-y-6">
      {/* Prominent Pass Probability */}
      {progress?.challenge && pm && (
        <div className="bg-[#0a0a0a] border border-white/10 p-6 flex flex-col md:flex-row md:items-center gap-6" data-testid="pass-probability-card">
          <div className="flex items-center gap-5">
            <div
              className="relative w-28 h-28 rounded-full flex items-center justify-center shrink-0"
              style={{ background: `conic-gradient(${ppColor(pm.pass_probability)} ${pm.pass_probability * 3.6}deg, rgba(255,255,255,0.06) 0deg)` }}
            >
              <div className="absolute inset-[6px] rounded-full bg-[#0a0a0a] flex flex-col items-center justify-center">
                <span data-testid="pass-probability-value" className="font-mono text-3xl" style={{ color: ppColor(pm.pass_probability) }}>{Math.round(pm.pass_probability)}%</span>
                <span className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">pass odds</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">// Pass Probability</div>
              <div className="font-display text-xl tracking-tight">{progress.challenge.firm_name} · {progress.challenge.profit_target_pct}% target</div>
              <p className="text-sm text-zinc-400 mt-2 max-w-md" data-testid="pass-probability-pace">{pm.pace_explanation}</p>
            </div>
          </div>
          <div className="md:ml-auto grid grid-cols-3 gap-4 text-center">
            <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">Progress</div><div className="font-mono text-lg">{pm.progress_pct}%</div></div>
            <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">DD Used</div><div className="font-mono text-lg">{pm.dd_used_pct}%</div></div>
            <div><div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-1">Days Left</div><div className="font-mono text-lg">{pm.days_remaining}</div></div>
          </div>
        </div>
      )}

      {/* Trading DNA */}
      <TradingDNA tradesCount={stats.total_trades} />

      {/* Override stat */}
      {overrideStats && overrideStats.total_overrides > 0 && (
        <div className="bg-[#0a0a0a] border border-white/10 p-5 flex items-center justify-between flex-wrap gap-3" data-testid="override-stat">
          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// AI Override Scorecard</div>
            <p className="text-sm text-zinc-300">
              You ignored the AI <span className="font-mono text-white">{overrideStats.total_overrides}</span> times.
              {overrideStats.matched > 0 && <> It was right <span className="font-mono text-[#FF3B30]">{overrideStats.ai_was_right}</span> of {overrideStats.matched} measured.</>}
            </p>
          </div>
          <div className="font-mono text-2xl">
            {overrideStats.matched > 0 ? `${Math.round(100 * overrideStats.ai_was_right / overrideStats.matched)}%` : "—"}
          </div>
        </div>
      )}

      {/* Stat row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Net P&L" value={fmtMoney(stats.total_pnl)} accent={pnlClass(stats.total_pnl)} />
        <StatCard label="Win Rate" value={`${stats.win_rate}%`} />
        <StatCard label="Profit Factor" value={stats.profit_factor} />
        <StatCard label="Total Trades" value={stats.total_trades} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Wins" value={stats.wins} accent="profit" />
        <StatCard label="Losses" value={stats.losses} accent="loss" />
        <StatCard label="Best Trade" value={fmtMoney(stats.best_trade)} accent="profit" />
        <StatCard label="Worst Trade" value={fmtMoney(stats.worst_trade)} accent="loss" />
      </div>

      {/* Equity curve */}
      <div className="bg-[#0a0a0a] border border-white/10 p-6">
        <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-4">// Equity Curve</div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={stats.equity_curve} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <XAxis dataKey="date" stroke="#71717a" tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" tickLine={false} axisLine={false} width={50} />
              <Tooltip content={<TooltipBox />} />
              <Line type="monotone" dataKey="equity" stroke="#00E676" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Breakdown bars */}
      <div className="grid md:grid-cols-3 gap-3">
        {[
          { key: "by_pair", title: "P&L by Pair" },
          { key: "by_session", title: "P&L by Session" },
          { key: "by_day", title: "P&L by Day" },
        ].map(({ key, title }) => (
          <div key={key} className="bg-[#0a0a0a] border border-white/10 p-5">
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-4">// {title}</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats[key]} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="name" stroke="#71717a" tickLine={false} axisLine={false} interval={0} angle={-30} textAnchor="end" height={50} />
                  <YAxis stroke="#71717a" tickLine={false} axisLine={false} width={40} />
                  <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                  <Bar dataKey="pnl" radius={[2,2,0,0]}>
                    {stats[key].map((entry, i) => (
                      <Cell key={i} fill={entry.pnl >= 0 ? "#00E676" : "#FF3B30"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* Recent trades preview */}
      <div className="bg-[#0a0a0a] border border-white/10 p-6">
        <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-4">// Recent Trades</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">
                <th className="text-left py-2 font-normal">Date</th>
                <th className="text-left py-2 font-normal">Pair</th>
                <th className="text-left py-2 font-normal">Dir</th>
                <th className="text-left py-2 font-normal">Session</th>
                <th className="text-right py-2 font-normal">Lots</th>
                <th className="text-right py-2 font-normal">P&L</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {trades.slice(0, 8).map((t) => (
                <tr key={t.id} className="border-t border-white/5">
                  <td className="py-3 text-zinc-400">{t.traded_at.slice(0, 10)}</td>
                  <td className="py-3">{t.pair}</td>
                  <td className="py-3 uppercase text-xs tracking-widest">{t.direction}</td>
                  <td className="py-3 text-zinc-400">{t.session}</td>
                  <td className="py-3 text-right">{t.lots}</td>
                  <td className={`py-3 text-right ${pnlClass(t.pnl)}`}>{fmtMoney(t.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
