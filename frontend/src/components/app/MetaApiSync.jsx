import { useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Plug, Loader2, ExternalLink } from "lucide-react";

const REGIONS = ["new-york","london","singapore"];

export default function MetaApiSync({ onImported }) {
  const [token, setToken] = useState("");
  const [accountId, setAccountId] = useState("");
  const [region, setRegion] = useState("new-york");
  const [days, setDays] = useState("180");
  const [loading, setLoading] = useState(false);

  const sync = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post("/metaapi/sync", {
        token, account_id: accountId, region, days: parseInt(days, 10),
      });
      toast.success(`Imported ${data.imported} trades from ${data.total_deals} deals`);
      onImported && onImported();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Sync failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="bg-[#0a0a0a] border border-white/10 p-6 max-w-3xl">
      <div className="flex items-center gap-3 mb-3">
        <Plug size={16} className="text-[#00E676]" />
        <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// MT4 / MT5 Auto-Sync (MetaApi)</div>
      </div>
      <h3 className="font-display text-xl tracking-tight mb-3">Connect your MT4/MT5 account</h3>
      <p className="text-sm text-zinc-400 mb-5 leading-relaxed">
        Sign up at <a href="https://app.metaapi.cloud" target="_blank" rel="noreferrer" className="text-white underline inline-flex items-center gap-1">metaapi.cloud <ExternalLink size={11} /></a>, add your broker account using the <span className="text-white">investor (read-only) password</span>, then paste your auth token + account ID below. We pull deal history and auto-import as trades.
      </p>
      <form onSubmit={sync} className="grid md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">MetaApi Auth Token</label>
          <input
            data-testid="metaapi-token-input"
            type="password" required value={token} onChange={(e) => setToken(e.target.value)}
            placeholder="eyJhbGciOi..."
            className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-white/40"
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">Account ID</label>
          <input
            data-testid="metaapi-account-input"
            required value={accountId} onChange={(e) => setAccountId(e.target.value)}
            placeholder="e.g. abc123-..." className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-white/40"
          />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">Region</label>
          <select data-testid="metaapi-region-select" value={region} onChange={(e) => setRegion(e.target.value)} className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-white/40">
            {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">History (days back)</label>
          <input
            data-testid="metaapi-days-input"
            type="number" min="1" max="730" value={days} onChange={(e) => setDays(e.target.value)}
            className="w-full bg-[#050505] border border-white/10 rounded-sm px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-white/40"
          />
        </div>
        <div className="md:col-span-2">
          <button
            data-testid="metaapi-sync-button"
            disabled={loading} type="submit"
            className="bg-white text-black rounded-sm px-5 py-2.5 text-sm font-mono uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <><Loader2 size={14} className="animate-spin" /> Syncing...</> : <><Plug size={14} /> Sync trades</>}
          </button>
          <p className="text-[10px] text-zinc-600 font-mono mt-3 uppercase tracking-widest">Token is sent once per sync and not stored. Use the investor password — never the master.</p>
        </div>
      </form>
    </div>
  );
}
