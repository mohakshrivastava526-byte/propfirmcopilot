import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck, Brain, LineChart, Target, Sparkles } from "lucide-react";

const features = [
  { icon: Brain, title: "AI Pattern Detector", desc: "Claude analyzes your journal and surfaces the exact habits costing you challenges. No fluff, just numbers." },
  { icon: Target, title: "Pre-Trade Advisor", desc: "Before you click buy, ask the copilot. Get a TAKE or SKIP verdict grounded in your historical edge." },
  { icon: LineChart, title: "Performance Cockpit", desc: "Win rate, profit factor, equity curve, edges by session, day, and pair — engineered for prop challengers." },
  { icon: ShieldCheck, title: "Rule Discipline", desc: "Log every trade. The data builds a memory the AI uses to keep you out of revenge-trade spirals." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* Nav */}
      <nav className="glass-nav fixed top-0 inset-x-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" data-testid="nav-logo" className="font-display text-xl font-semibold tracking-tight">
            COPILOT<span className="text-[#00E676]">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/login" data-testid="nav-login" className="text-sm text-zinc-400 hover:text-white transition-colors px-3 py-2">Log in</Link>
            <Link to="/signup" data-testid="nav-signup" className="text-sm bg-white text-black px-4 py-2 rounded-sm font-medium hover:-translate-y-[1px] transition-transform">
              Get started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-40 pb-32 grid-bg overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#050505] pointer-events-none" />
        <div className="max-w-6xl mx-auto px-6 relative">
          <div className="inline-flex items-center gap-2 border border-white/10 rounded-full px-3 py-1 mb-8 text-xs text-zinc-400 font-mono uppercase tracking-widest">
            <Sparkles size={12} className="text-[#00E676]" /> v1 · AI Copilot for Prop Traders
          </div>
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-semibold tracking-tighter max-w-4xl leading-[1.02]">
            Pass your prop firm challenge.<br/>
            <span className="text-zinc-500">Without the emotional blowup.</span>
          </h1>
          <p className="mt-8 text-lg text-zinc-400 max-w-2xl leading-relaxed">
            Journal every trade. The AI studies your patterns and tells you when to take the setup — and when to walk away. Built for serious challengers.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link to="/signup" data-testid="hero-cta-signup" className="group inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-sm font-medium hover:-translate-y-[1px] transition-transform">
              Start journaling free <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link to="/login" data-testid="hero-cta-login" className="inline-flex items-center gap-2 border border-white/15 px-6 py-3 rounded-sm text-sm hover:bg-white/5 transition-colors">
              I already have an account
            </Link>
          </div>

          {/* Stat strip */}
          <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-px bg-white/5 border border-white/10">
            {[
              ["90%", "of challengers fail"],
              ["$2B+", "annual challenge fees"],
              ["50M+", "attempts per year"],
              ["1", "AI copilot for the rest"],
            ].map(([k, v]) => (
              <div key={v} className="bg-[#0a0a0a] p-6">
                <div className="font-mono text-2xl">{k}</div>
                <div className="text-xs text-zinc-500 uppercase tracking-widest mt-2">{v}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-32 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <div className="max-w-2xl mb-16">
            <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-4">// Features</div>
            <h2 className="font-display text-3xl sm:text-4xl tracking-tight font-medium">An institutional-grade trading copilot — for one trader.</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-px bg-white/5 border border-white/10">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="bg-[#0a0a0a] p-8 hover:bg-[#0e0e0e] transition-colors">
                <Icon size={20} strokeWidth={1.5} className="text-[#00E676] mb-6" />
                <h3 className="font-display text-xl mb-3 tracking-tight">{title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-32 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-4">// How it works</div>
          <h2 className="font-display text-3xl sm:text-4xl tracking-tight font-medium mb-16">Three steps. One unfair edge.</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              ["01", "Log your trades", "Every entry, every exit. Session, day, pair, RR. Manual is faster than you think."],
              ["02", "AI finds your patterns", "Claude reads your journal and surfaces the leaks: 'You lose 78% of Friday NY trades.'"],
              ["03", "Ask before you click", "Pre-trade advisor checks your edge in real time. TAKE or SKIP — no second-guessing."],
            ].map(([n, t, d]) => (
              <div key={n} className="border border-white/10 bg-[#0a0a0a] p-8">
                <div className="font-mono text-xs text-[#00E676] tracking-widest mb-6">{n}</div>
                <h3 className="font-display text-lg mb-3 tracking-tight">{t}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-32 border-t border-white/5">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <h2 className="font-display text-4xl sm:text-5xl tracking-tighter font-semibold">Stop trading blind.</h2>
          <p className="mt-6 text-zinc-400">Free to start. No card. Just log your first trade and let the AI do the rest.</p>
          <Link to="/signup" data-testid="cta-bottom-signup" className="mt-10 inline-flex items-center gap-2 bg-[#00E676] text-black px-8 py-4 rounded-sm font-medium font-mono uppercase tracking-widest text-sm hover:-translate-y-[1px] transition-transform">
            Open the copilot <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/5 py-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 font-mono uppercase tracking-widest">
          <div>Copilot · by @traderskom</div>
          <div>v1.0 · {new Date().getFullYear()}</div>
        </div>
      </footer>
    </div>
  );
}
