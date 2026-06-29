import { useState, useMemo } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

const fmtMoney = (n) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;

export default function TradesTable({ trades, onChanged }) {
  const [filter, setFilter] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const filtered = useMemo(() => {
    if (!filter) return trades;
    const f = filter.toLowerCase();
    return trades.filter((t) =>
      t.pair.toLowerCase().includes(f) ||
      t.session.toLowerCase().includes(f) ||
      t.day.toLowerCase().includes(f) ||
      t.direction.toLowerCase().includes(f)
    );
  }, [trades, filter]);

  const onDelete = async (id) => {
    if (!window.confirm("Delete this trade? This cannot be undone.")) return;
    setDeletingId(id);
    try {
      await api.delete(`/trades/${id}`);
      toast.success("Trade deleted");
      onChanged && (await onChanged());
    } catch {
      toast.error("Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// Trades</div>
          <h2 className="font-display text-3xl tracking-tight">{trades.length} entries</h2>
        </div>
        <input
          data-testid="trades-filter-input"
          value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter pair, session, day..."
          className="bg-[#0a0a0a] border border-white/10 rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-white/40 font-mono w-64"
        />
      </div>

      <div className="bg-[#0a0a0a] border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono border-b border-white/10">
              <th className="text-left p-4 font-normal">Date</th>
              <th className="text-left p-4 font-normal">Pair</th>
              <th className="text-left p-4 font-normal">Dir</th>
              <th className="text-left p-4 font-normal">Session</th>
              <th className="text-left p-4 font-normal">Day</th>
              <th className="text-right p-4 font-normal">Lots</th>
              <th className="text-right p-4 font-normal">Entry</th>
              <th className="text-right p-4 font-normal">Exit</th>
              <th className="text-right p-4 font-normal">P&L</th>
              <th className="p-4 font-normal"></th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {filtered.length === 0 && (
              <tr><td colSpan={10} className="p-8 text-center text-zinc-500 text-sm">No trades match.</td></tr>
            )}
            {filtered.map((t) => (
              <tr key={t.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors" data-testid={`trade-row-${t.id}`}>
                <td className="p-4 text-zinc-400">{t.traded_at.slice(0, 10)}</td>
                <td className="p-4">{t.pair}</td>
                <td className="p-4 uppercase text-xs tracking-widest">{t.direction}</td>
                <td className="p-4 text-zinc-400">{t.session}</td>
                <td className="p-4 text-zinc-400">{t.day}</td>
                <td className="p-4 text-right">{t.lots}</td>
                <td className="p-4 text-right text-zinc-400">{t.entry_price}</td>
                <td className="p-4 text-right text-zinc-400">{t.exit_price}</td>
                <td className={`p-4 text-right ${t.pnl >= 0 ? "profit" : "loss"}`}>{fmtMoney(t.pnl)}</td>
                <td className="p-4 text-right">
                  <button
                    data-testid={`trade-delete-${t.id}`}
                    onClick={() => onDelete(t.id)} disabled={deletingId === t.id}
                    className="text-zinc-500 hover:text-[#FF3B30] transition-colors disabled:opacity-30"
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
