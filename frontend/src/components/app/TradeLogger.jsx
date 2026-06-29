import { useState } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Save } from "lucide-react";
import PreTradeModal from "./PreTradeModal";

const PAIRS = ["EURUSD","GBPUSD","USDJPY","AUDUSD","USDCAD","USDCHF","NZDUSD","EURJPY","EURGBP","GBPJPY","EURNZD","GBPCAD","NZDCAD","CADCHF","CADJPY","NZDJPY","AUDCAD","XAUUSD"];
const SESSIONS = ["London","New York","Asia","Overlap"];
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

const SelectField = ({ label, value, onChange, options, testid }) => (
  <div>
    <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">{label}</label>
    <select
      data-testid={testid}
      value={value} onChange={(e) => onChange(e.target.value)}
      className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono"
    >
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);

const InputField = ({ label, value, onChange, type = "text", testid, step, placeholder }) => (
  <div>
    <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">{label}</label>
    <input
      data-testid={testid}
      type={type} step={step} placeholder={placeholder}
      value={value} onChange={(e) => onChange(e.target.value)}
      className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40 font-mono"
    />
  </div>
);

const todayISO = () => new Date().toISOString().slice(0, 10);
const dayFromDate = (iso) => {
  const d = new Date(iso + "T00:00:00Z");
  return ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getUTCDay()];
};

export default function TradeLogger({ onCreated, onDone, challengeId }) {
  const [form, setForm] = useState({
    traded_at: todayISO(),
    pair: "EURUSD",
    direction: "long",
    entry_price: "",
    exit_price: "",
    lots: "0.10",
    session: "London",
    day: dayFromDate(todayISO()),
    rr: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState(null);

  const set = (k, v) => setForm((f) => {
    const next = { ...f, [k]: v };
    if (k === "traded_at") next.day = dayFromDate(v);
    return next;
  });

  const actuallySave = async (payload) => {
    setSubmitting(true);
    try {
      await api.post("/trades", payload);
      toast.success("Trade logged");
      onCreated && (await onCreated());
      onDone && onDone();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to save trade");
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      entry_price: parseFloat(form.entry_price),
      exit_price: parseFloat(form.exit_price),
      lots: parseFloat(form.lots),
      rr: form.rr ? parseFloat(form.rr) : null,
      traded_at: new Date(form.traded_at).toISOString(),
      challenge_id: challengeId || null,
    };
    setPendingPayload(payload);
    setModalOpen(true);
  };

  const onSkip = () => {
    setModalOpen(false);
    setPendingPayload(null);
    toast.message("Skipped. Discipline > FOMO.");
  };

  const onOverride = async (verdict) => {
    setModalOpen(false);
    if (pendingPayload && verdict !== "GREEN") {
      try {
        await api.post("/overrides", {
          verdict, pair: pendingPayload.pair, session: pendingPayload.session, day: pendingPayload.day,
        });
      } catch (_e) {
        // override logging is best-effort
      }
    }
    if (pendingPayload) await actuallySave(pendingPayload);
    setPendingPayload(null);
  };

  return (
    <div className="max-w-3xl">
      <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-2">// New Entry</div>
      <h2 className="font-display text-3xl tracking-tight mb-8">Log a trade</h2>
      <form onSubmit={submit} className="bg-[#0a0a0a] border border-white/10 p-6 space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <InputField label="Date" type="date" value={form.traded_at} onChange={(v) => set("traded_at", v)} testid="trade-date-input" />
          <SelectField label="Pair" value={form.pair} onChange={(v) => set("pair", v)} options={PAIRS} testid="trade-pair-select" />
          <SelectField label="Direction" value={form.direction} onChange={(v) => set("direction", v)} options={["long","short"]} testid="trade-direction-select" />
          <SelectField label="Session" value={form.session} onChange={(v) => set("session", v)} options={SESSIONS} testid="trade-session-select" />
          <SelectField label="Day" value={form.day} onChange={(v) => set("day", v)} options={DAYS} testid="trade-day-select" />
          <InputField label="Lots" type="number" step="0.01" value={form.lots} onChange={(v) => set("lots", v)} testid="trade-lots-input" />
          <InputField label="Entry Price" type="number" step="0.00001" value={form.entry_price} onChange={(v) => set("entry_price", v)} testid="trade-entry-input" placeholder="1.08500" />
          <InputField label="Exit Price" type="number" step="0.00001" value={form.exit_price} onChange={(v) => set("exit_price", v)} testid="trade-exit-input" placeholder="1.09000" />
          <InputField label="RR (Optional)" type="number" step="0.1" value={form.rr} onChange={(v) => set("rr", v)} testid="trade-rr-input" placeholder="2.0" />
        </div>
        <div>
          <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono block mb-2">Notes</label>
          <textarea
            data-testid="trade-notes-input"
            value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3}
            placeholder="Setup, confluences, emotions, screenshots ref..."
            className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-3 py-2.5 text-sm focus:outline-none focus:border-white/40"
          />
        </div>
        <div className="flex items-center gap-3 pt-2">
          <button
            data-testid="trade-submit-button"
            disabled={submitting} type="submit"
            className="bg-white text-black rounded-sm px-6 py-2.5 text-sm font-medium flex items-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
          >
            <Save size={14} /> {submitting ? "Saving..." : "Check & save"}
          </button>
          <span className="text-xs text-zinc-500 font-mono">AI will check your edge before saving.</span>
        </div>
      </form>
      <PreTradeModal
        open={modalOpen}
        setup={pendingPayload ? {
          pair: pendingPayload.pair, direction: pendingPayload.direction,
          session: pendingPayload.session, day: pendingPayload.day,
          rr: pendingPayload.rr || 1.5, setup_notes: pendingPayload.notes || "",
        } : null}
        onSkip={onSkip}
        onOverride={onOverride}
      />
    </div>
  );
}
