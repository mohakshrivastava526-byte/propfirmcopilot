import { useState, useRef } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Upload, FileText, Check, X, Loader2, Sparkles, Trash2 } from "lucide-react";
import MetaApiSync from "./MetaApiSync";

const SESSIONS = ["London","New York","Asia","Overlap"];
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

export default function JournalUpload({ onImported }) {
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [trades, setTrades] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const inputRef = useRef(null);

  const handleFile = async (f) => {
    if (!f) return;
    setFile(f);
    setTrades([]);
    setExtracting(true);
    const fd = new FormData();
    fd.append("file", f);
    try {
      const { data } = await api.post("/journal/upload", fd);
      const jobId = data.job_id;
      if (!jobId) throw new Error("No job id");
      const result = await pollJob(jobId);
      if (result.status === "error") {
        toast.error(result.error || "Extraction failed");
      } else {
        if (result.count === 0) toast.error("No trades extracted. Try a different file.");
        else toast.success(`Extracted ${result.count} trades. Review below.`);
        setTrades(result.trades || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Extraction failed");
    } finally {
      setExtracting(false);
    }
  };

  const pollJob = (jobId) =>
    new Promise((resolve, reject) => {
      const started = Date.now();
      const tick = async () => {
        try {
          const { data } = await api.get(`/journal/status/${jobId}`);
          if (data.status === "done" || data.status === "error") return resolve(data);
          if (Date.now() - started > 300000) return reject(new Error("Extraction timed out"));
          setTimeout(tick, 2500);
        } catch (e) {
          reject(e);
        }
      };
      tick();
    });

  const updateRow = (i, k, v) => {
    setTrades((arr) => arr.map((t, idx) => idx === i ? { ...t, [k]: v } : t));
  };
  const removeRow = (i) => setTrades((arr) => arr.filter((_, idx) => idx !== i));

  const confirm = async () => {
    if (!trades.length) return;
    setConfirming(true);
    try {
      const payload = {
        trades: trades.map((t) => ({
          ...t,
          entry_price: parseFloat(t.entry_price) || 0,
          exit_price: parseFloat(t.exit_price) || 0,
          lots: parseFloat(t.lots) || 0.1,
          pnl: parseFloat(t.pnl) || 0,
          rr: t.rr === "" || t.rr == null ? null : parseFloat(t.rr),
        })),
      };
      const { data } = await api.post("/journal/confirm", payload);
      toast.success(`Imported ${data.inserted} trades. Building your Trading DNA...`);
      setTrades([]);
      setFile(null);
      onImported && onImported();
    } catch {
      toast.error("Import failed");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-6xl">
      <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// Journal Import</div>
      <h2 className="font-display text-3xl tracking-tight mb-3">Upload your trading journal.</h2>
      <p className="text-sm text-zinc-400 mb-8 max-w-2xl">Drop a PDF, Excel, CSV, MT4/MT5 HTML statement or a screenshot. Claude reads it, extracts every trade, and you confirm. Once imported, the AI builds your Trading DNA profile.</p>

      {!trades.length && (
        <div
          data-testid="upload-dropzone"
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
          onClick={() => !extracting && inputRef.current?.click()}
          className={`border-2 border-dashed ${dragOver ? "border-[#00E676] bg-[#00E676]/5" : "border-white/15 bg-[#0a0a0a]"} cursor-pointer transition-colors p-16 text-center`}
        >
          <input
            ref={inputRef} type="file"
            accept=".pdf,.csv,.xlsx,.xls,.html,.htm,image/*"
            onChange={(e) => handleFile(e.target.files[0])}
            className="hidden"
            data-testid="upload-file-input"
          />
          {extracting ? (
            <>
              <Loader2 size={32} strokeWidth={1.5} className="text-[#00E676] mx-auto mb-4 animate-spin" />
              <p className="font-display text-xl mb-2">Reading your journal...</p>
              <p className="text-sm text-zinc-500 font-mono">Claude is extracting every trade. This takes ~10-30s.</p>
            </>
          ) : (
            <>
              <Upload size={32} strokeWidth={1.5} className="text-zinc-500 mx-auto mb-4" />
              <p className="font-display text-xl mb-2">Drop your journal here</p>
              <p className="text-sm text-zinc-500 font-mono uppercase tracking-widest">or click to browse · PDF · XLSX · CSV · HTML (MT4/MT5) · PNG/JPG</p>
              {file && <p className="mt-4 text-xs text-zinc-400 font-mono">{file.name}</p>}
            </>
          )}
        </div>
      )}

      {trades.length > 0 && (
        <div className="space-y-4" data-testid="upload-preview-panel">
          <div className="flex items-center justify-between">
            <div className="text-sm text-zinc-400">
              <span className="font-mono text-white">{trades.length}</span> trades extracted. Review, edit, then confirm.
            </div>
            <div className="flex gap-2">
              <button data-testid="upload-cancel-button" onClick={() => { setTrades([]); setFile(null); }} className="text-zinc-400 border border-white/15 rounded-sm px-4 py-2 text-sm hover:bg-white/5">
                Cancel
              </button>
              <button
                data-testid="upload-confirm-button"
                onClick={confirm} disabled={confirming}
                className="bg-[#00E676] text-black rounded-sm px-4 py-2 text-sm font-mono uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
              >
                <Check size={14} /> {confirming ? "Importing..." : `Import ${trades.length} trades`}
              </button>
            </div>
          </div>
          <div className="bg-[#0a0a0a] border border-white/10 overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-[10px] text-zinc-500 uppercase tracking-widest border-b border-white/10">
                  {["Date","Day","Session","Pair","Dir","Lots","PnL","RR","Notes",""].map(h => <th key={h} className="text-left p-3 font-normal">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {trades.map((t, i) => (
                  <tr key={i} className="border-b border-white/5">
                    <td className="p-2"><input className="bg-transparent border border-white/10 rounded-sm px-2 py-1 w-28" value={t.traded_at} onChange={(e) => updateRow(i, "traded_at", e.target.value)} /></td>
                    <td className="p-2">
                      <select className="bg-transparent border border-white/10 rounded-sm px-2 py-1" value={t.day} onChange={(e) => updateRow(i, "day", e.target.value)}>
                        <option value="">-</option>
                        {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </td>
                    <td className="p-2">
                      <select className="bg-transparent border border-white/10 rounded-sm px-2 py-1" value={t.session} onChange={(e) => updateRow(i, "session", e.target.value)}>
                        <option value="">-</option>
                        {SESSIONS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="p-2"><input className="bg-transparent border border-white/10 rounded-sm px-2 py-1 w-20" value={t.pair} onChange={(e) => updateRow(i, "pair", e.target.value.toUpperCase())} /></td>
                    <td className="p-2">
                      <select className="bg-transparent border border-white/10 rounded-sm px-2 py-1" value={t.direction} onChange={(e) => updateRow(i, "direction", e.target.value)}>
                        <option value="long">long</option>
                        <option value="short">short</option>
                      </select>
                    </td>
                    <td className="p-2"><input className="bg-transparent border border-white/10 rounded-sm px-2 py-1 w-16" value={t.lots} onChange={(e) => updateRow(i, "lots", e.target.value)} /></td>
                    <td className="p-2"><input className={`bg-transparent border border-white/10 rounded-sm px-2 py-1 w-20 ${parseFloat(t.pnl) >= 0 ? "profit" : "loss"}`} value={t.pnl} onChange={(e) => updateRow(i, "pnl", e.target.value)} /></td>
                    <td className="p-2"><input className="bg-transparent border border-white/10 rounded-sm px-2 py-1 w-14" value={t.rr ?? ""} onChange={(e) => updateRow(i, "rr", e.target.value)} /></td>
                    <td className="p-2"><input className="bg-transparent border border-white/10 rounded-sm px-2 py-1 w-40" value={t.notes} onChange={(e) => updateRow(i, "notes", e.target.value)} /></td>
                    <td className="p-2"><button data-testid={`upload-row-delete-${i}`} onClick={() => removeRow(i)} className="text-zinc-500 hover:text-[#FF3B30]"><Trash2 size={12} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MetaApi sync */}
      {!trades.length && (
        <div className="mt-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-1 h-px bg-white/5" />
            <span className="text-[10px] text-zinc-600 uppercase tracking-widest font-mono">or sync live</span>
            <div className="flex-1 h-px bg-white/5" />
          </div>
          <MetaApiSync onImported={onImported} />
        </div>
      )}
    </div>
  );
}
