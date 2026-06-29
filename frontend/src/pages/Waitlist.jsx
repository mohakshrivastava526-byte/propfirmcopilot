import { useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import {
  ShieldAlert, AlertTriangle, Repeat, Brain, Search, LayoutDashboard,
  Megaphone, Target, Check, Loader2, Twitter,
} from "lucide-react";

const PROBLEMS = [
  { icon: AlertTriangle, title: "Revenge trading after losses", body: "One red trade turns into five. The daily loss limit is gone before lunch and so is the account." },
  { icon: Brain, title: "Forgetting the rules mid-session", body: "Max drawdown, daily limit, news lockouts — impossible to track in your head while live. So you breach without noticing." },
  { icon: Repeat, title: "Repeating the same losing pattern", body: "The same pair, same session, same mistake — every single challenge. Nobody is watching the pattern but you, and you're emotional." },
];

const FEATURES = [
  { icon: ShieldAlert, title: "Rule Guardian", body: "Live tracking of daily loss, max drawdown and trading days against your firm's exact rules." },
  { icon: Search, title: "Pattern Detector", body: "AI reads your history and flags the exact setups that bleed your account dry." },
  { icon: LayoutDashboard, title: "Challenge Dashboard", body: "Pass probability, progress to target and breach alerts — all in one screen." },
  { icon: Megaphone, title: "Recap Generator", body: "Turn your real session data into a ready-to-post recap in 30 seconds." },
  { icon: Target, title: "Pre-Trade Check", body: "Before you click buy, the AI tells you GREEN, YELLOW or RED using your own numbers." },
];

export default function Waitlist() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [fill, setFill] = useState(0);
  const fired = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setFill(73), 400);
    return () => clearTimeout(t);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError("Enter a valid email.");
      return;
    }
    setLoading(true);
    try {
      await api.post("/waitlist", { email: email.trim().toLowerCase() });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.detail || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  if (fill === 73 && !fired.current) fired.current = true;

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-[#00E676] selection:text-black">
      {/* nav */}
      <header className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between">
        <span className="font-display text-lg font-semibold tracking-tight">COPILOT<span className="text-[#00E676]">.</span></span>
        <a href="https://x.com/traderskom" target="_blank" rel="noreferrer" className="text-xs font-mono text-zinc-400 hover:text-white flex items-center gap-1.5">
          <Twitter size={13} /> @traderskom
        </a>
      </header>

      {/* hero */}
      <section className="max-w-5xl mx-auto px-5 pt-10 pb-16 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <div className="text-[10px] text-[#00E676] uppercase tracking-widest font-mono mb-4">// AI Prop Firm Copilot</div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.05]">
            Never blow your<br />challenge again.
          </h1>
          <p className="text-base text-zinc-400 mt-5 max-w-md">
            An AI co-pilot that watches your prop firm rules in real time, catches your losing patterns, and stops you before you breach.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#waitlist" data-testid="hero-cta" className="bg-[#00E676] text-black rounded-sm px-5 py-3 text-sm font-mono uppercase tracking-widest hover:-translate-y-[1px] transition-transform">
              Join the Waitlist
            </a>
            <span className="text-xs text-zinc-500 font-mono self-center">Free early access · no card</span>
          </div>
        </div>

        {/* live breach widget */}
        <div className="bg-[#0a0a0a] border border-white/10 rounded-sm p-6" data-testid="breach-widget">
          <div className="flex items-center justify-between mb-4">
            <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">// FTMO · $100k · Daily Loss</div>
            <div className="font-mono text-xs text-[#FF3B30]">73% USED</div>
          </div>
          <div className="h-2.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF3B30] rounded-full"
              style={{ width: `${fill}%`, transition: "width 1.8s cubic-bezier(0.22,1,0.36,1)" }}
            />
          </div>
          <div className="mt-5 border border-[#FF3B30]/40 bg-[#FF3B30]/10 rounded-sm p-4 flex items-start gap-3 animate-pulse">
            <ShieldAlert size={18} className="text-[#FF3B30] mt-0.5 shrink-0" />
            <div>
              <div className="font-mono text-xs text-[#FF3B30] uppercase tracking-widest">Breach warning</div>
              <p className="text-sm text-zinc-300 mt-1">You've used 73% of your daily loss limit. Stop trading now to protect the account.</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 mt-5 text-center">
            <div><div className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">Today P&L</div><div className="font-mono text-sm loss mt-1 text-[#FF3B30]">-$3,650</div></div>
            <div><div className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">Limit</div><div className="font-mono text-sm mt-1">-$5,000</div></div>
            <div><div className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono">Pass odds</div><div className="font-mono text-sm mt-1 text-[#F59E0B]">41%</div></div>
          </div>
        </div>
      </section>

      {/* problem */}
      <section className="border-t border-white/5">
        <div className="max-w-5xl mx-auto px-5 py-16">
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-3">// Why traders fail</div>
          <h2 className="font-display text-3xl tracking-tight mb-10">90% never pass. Same three reasons every time.</h2>
          <div className="grid md:grid-cols-3 gap-5">
            {PROBLEMS.map((p) => (
              <div key={p.title} className="bg-[#0a0a0a] border border-white/10 rounded-sm p-6">
                <p.icon size={22} className="text-[#FF3B30] mb-4" strokeWidth={1.5} />
                <h3 className="font-display text-lg mb-2">{p.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* features */}
      <section className="border-t border-white/5">
        <div className="max-w-5xl mx-auto px-5 py-16">
          <div className="text-[10px] text-[#00E676] uppercase tracking-widest font-mono mb-3">// The fix</div>
          <h2 className="font-display text-3xl tracking-tight mb-10">Five tools that keep your account alive.</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-[#0a0a0a] border border-white/10 rounded-sm p-6 hover:border-[#00E676]/30 transition-colors">
                <f.icon size={22} className="text-[#00E676] mb-4" strokeWidth={1.5} />
                <h3 className="font-display text-lg mb-2">{f.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* social proof */}
      <section className="border-t border-white/5">
        <div className="max-w-3xl mx-auto px-5 py-16 text-center">
          <div className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono mb-6">// From a funded trader</div>
          <blockquote className="font-display text-2xl sm:text-3xl tracking-tight leading-snug">
            “I'd failed four FTMO challenges to the same Tuesday revenge trades. Copilot flagged the pattern on day one and the breach alert pulled me off the screen. Passed my fifth.”
          </blockquote>
          <div className="mt-6 text-sm text-zinc-400 font-mono">— Marcus T. · $200k FTMO funded</div>
        </div>
      </section>

      {/* email capture */}
      <section id="waitlist" className="border-t border-white/5">
        <div className="max-w-2xl mx-auto px-5 py-20 text-center">
          <h2 className="font-display text-4xl sm:text-5xl tracking-tight leading-tight">Get early access.</h2>
          <p className="text-base text-zinc-400 mt-4">Join the waitlist and lock in <span className="text-[#00E676]">Pro features at Starter price</span> for life.</p>

          {done ? (
            <div className="mt-8 bg-[#00E676]/10 border border-[#00E676]/40 rounded-sm p-6" data-testid="waitlist-success">
              <Check size={24} className="text-[#00E676] mx-auto mb-3" />
              <p className="font-display text-xl">You're on the list.</p>
              <p className="text-sm text-zinc-400 mt-2">
                We'll email you the moment we launch. Follow{" "}
                <a href="https://x.com/traderskom" target="_blank" rel="noreferrer" className="text-[#00E676] hover:underline">@traderskom</a>{" "}
                on X for launch updates and early-access drops.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-8 flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
              <input
                data-testid="waitlist-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="flex-1 bg-[#0a0a0a] border border-white/15 rounded-sm px-4 py-3.5 text-sm focus:outline-none focus:border-[#00E676] font-mono"
              />
              <button
                data-testid="waitlist-submit-button"
                disabled={loading}
                type="submit"
                className="bg-[#00E676] text-black rounded-sm px-6 py-3.5 text-sm font-mono uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 hover:-translate-y-[1px] transition-transform whitespace-nowrap"
              >
                {loading ? <><Loader2 size={14} className="animate-spin" /> Joining...</> : "Join the Waitlist — It's Free"}
              </button>
            </form>
          )}
          {error && <p className="text-xs text-[#FF3B30] mt-3 font-mono" data-testid="waitlist-error">{error}</p>}
        </div>
      </section>

      {/* footer / creator bio */}
      <footer className="border-t border-white/5">
        <div className="max-w-5xl mx-auto px-5 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <a href="https://x.com/traderskom" target="_blank" rel="noreferrer" className="font-mono text-sm text-white hover:text-[#00E676]">@traderskom</a>
            <p className="text-xs text-zinc-500 mt-1">Funded trader building the tools I wish I had when I kept blowing challenges.</p>
          </div>
          <span className="text-[10px] text-zinc-600 font-mono uppercase tracking-widest">COPILOT · {new Date().getFullYear()}</span>
        </div>
      </footer>
    </div>
  );
}
