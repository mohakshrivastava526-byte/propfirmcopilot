import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import { toast } from "sonner";
import { LogOut, LayoutDashboard, ListPlus, History, Brain, Target, Upload, Trophy, Megaphone } from "lucide-react";
import Overview from "@/components/app/Overview";
import TradeLogger from "@/components/app/TradeLogger";
import TradesTable from "@/components/app/TradesTable";
import AIInsights from "@/components/app/AIInsights";
import TradeAdvisor from "@/components/app/TradeAdvisor";
import JournalUpload from "@/components/app/JournalUpload";
import ChallengeTracker from "@/components/app/ChallengeTracker";
import RecapGenerator from "@/components/app/RecapGenerator";
import NotificationBanner from "@/components/app/NotificationBanner";
import useBreachAlert from "@/lib/useBreachAlert";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "challenge", label: "Challenge", icon: Trophy },
  { id: "upload", label: "Upload Journal", icon: Upload },
  { id: "log", label: "Log Trade", icon: ListPlus },
  { id: "trades", label: "Trades", icon: History },
  { id: "insights", label: "AI Insights", icon: Brain },
  { id: "advisor", label: "Trade Advisor", icon: Target },
  { id: "recap", label: "Recap", icon: Megaphone },
];

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("overview");
  const [trades, setTrades] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [challenges, setChallenges] = useState([]);
  const [selectedChallengeId, setSelectedChallengeId] = useState(
    () => localStorage.getItem("copilot_selected_challenge") || ""
  );
  useBreachAlert(true, selectedChallengeId);

  const refresh = useCallback(async () => {
    try {
      const params = selectedChallengeId ? { challenge_id: selectedChallengeId } : {};
      const [t, s, c] = await Promise.all([
        api.get("/trades", { params }),
        api.get("/stats", { params }),
        api.get("/challenges"),
      ]);
      setTrades(t.data);
      setStats(s.data);
      const active = c.data.filter((x) => x.active);
      setChallenges(active);
      // if the selected challenge is gone, clear it
      if (selectedChallengeId && !active.some((x) => x.id === selectedChallengeId)) {
        setSelectedChallengeId("");
        localStorage.removeItem("copilot_selected_challenge");
      }
    } catch (e) {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [selectedChallengeId]);

  useEffect(() => { refresh(); }, [refresh]);

  const onSelectChallenge = (id) => {
    setSelectedChallengeId(id);
    if (id) localStorage.setItem("copilot_selected_challenge", id);
    else localStorage.removeItem("copilot_selected_challenge");
  };

  const onLogout = () => { logout(); navigate("/"); };

  const fmtSize = (n) => `$${(n >= 1000 ? `${Math.round(n / 1000)}k` : n)}`;

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* Top bar */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" data-testid="dash-logo" className="font-display text-lg font-semibold tracking-tight">
            COPILOT<span className="text-[#00E676]">.</span>
          </Link>
          <div className="flex items-center gap-4">
            {challenges.length > 0 && (
              <select
                data-testid="challenge-switcher"
                value={selectedChallengeId}
                onChange={(e) => onSelectChallenge(e.target.value)}
                className="bg-[#0a0a0a] border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-zinc-300 focus:outline-none focus:border-[#00E676] max-w-[220px]"
                title="Active challenge"
              >
                <option value="">All challenges</option>
                {challenges.map((c) => (
                  <option key={c.id} value={c.id}>{c.firm_name} · {fmtSize(c.account_size)}</option>
                ))}
              </select>
            )}
            <div className="text-xs text-zinc-500 font-mono uppercase tracking-widest hidden sm:block">
              {user?.name}
            </div>
            <button
              data-testid="dash-logout-button"
              onClick={onLogout}
              className="text-zinc-500 hover:text-white transition-colors p-2"
              title="Logout"
            >
              <LogOut size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
        {/* Tabs */}
        <div className="border-t border-white/5">
          <div className="max-w-7xl mx-auto px-6 flex overflow-x-auto">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                data-testid={`tab-${id}`}
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 px-4 py-3 text-xs uppercase tracking-widest font-mono transition-colors border-b-2 whitespace-nowrap ${
                  tab === id ? "border-[#00E676] text-white" : "border-transparent text-zinc-500 hover:text-white"
                }`}
              >
                <Icon size={14} strokeWidth={1.5} /> {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        <NotificationBanner />
        {loading ? (
          <div className="text-zinc-500 font-mono text-xs uppercase tracking-widest">Loading...</div>
        ) : (
          <>
            {tab === "overview" && <Overview stats={stats} trades={trades} challengeId={selectedChallengeId} />}
            {tab === "challenge" && <ChallengeTracker selectedChallengeId={selectedChallengeId} onSelect={onSelectChallenge} onChanged={refresh} />}
            {tab === "upload" && <JournalUpload onImported={() => { refresh(); setTab("overview"); }} />}
            {tab === "log" && <TradeLogger challengeId={selectedChallengeId} onCreated={refresh} onDone={() => setTab("trades")} />}
            {tab === "trades" && <TradesTable trades={trades} onChanged={refresh} />}
            {tab === "insights" && <AIInsights trades={trades} />}
            {tab === "advisor" && <TradeAdvisor stats={stats} />}
            {tab === "recap" && <RecapGenerator />}
          </>
        )}
      </main>
    </div>
  );
}
