import { useEffect, useRef } from "react";
import api from "@/lib/api";
import { toast } from "sonner";

const THRESHOLDS = [
  { pct: 95, key: "95", title: "STOP TRADING — 95% of daily loss used", urgency: "critical" },
  { pct: 80, key: "80", title: "DANGER — 80% of daily loss limit hit", urgency: "high" },
  { pct: 60, key: "60", title: "WARNING — 60% of daily loss limit", urgency: "medium" },
];

const todayKey = () => new Date().toISOString().slice(0, 10);
const storageKey = (level) => `copilot_alert_${todayKey()}_${level}`;

const fire = (title, body, urgency) => {
  // toast always
  if (urgency === "critical") toast.error(title, { description: body, duration: 30000 });
  else if (urgency === "high") toast.warning(title, { description: body, duration: 20000 });
  else toast.message(title, { description: body });

  // browser notification if permitted
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      const n = new Notification(title, {
        body,
        tag: "copilot-breach",
        requireInteraction: urgency === "critical",
        silent: false,
      });
      setTimeout(() => n.close(), urgency === "critical" ? 60000 : 15000);
    } catch (_e) {
      // noop — some browsers throw on backgrounded tabs
    }
  }
};

export default function useBreachAlert(enabled = true, challengeId = "") {
  const lastFired = useRef({});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const check = async () => {
      try {
        const url = challengeId ? `/challenges/${challengeId}/progress` : "/challenges/active/progress";
        const { data } = await api.get(url);
        if (cancelled || !data?.metrics) return;
        const m = data.metrics;
        const used = m.today_used_pct || 0;
        const ddUsed = m.dd_used_pct || 0;
        const worstUsed = Math.max(used, ddUsed);
        for (const t of THRESHOLDS) {
          if (worstUsed >= t.pct) {
            const k = storageKey(t.key);
            if (lastFired.current[k] || localStorage.getItem(k)) break;
            const body = `Today P&L $${m.today_pnl} / -$${m.daily_limit_usd} · DD used ${m.dd_used_pct}%. ${t.urgency === "critical" ? "Close your terminal NOW." : "Step away. Don't revenge trade."}`;
            fire(t.title, body, t.urgency);
            lastFired.current[k] = true;
            localStorage.setItem(k, "1");
            break;
          }
        }
      } catch (_e) {
        // silent — endpoint may not exist yet
      }
    };
    check();
    const id = setInterval(check, 60000);
    return () => { cancelled = true; clearInterval(id); };
  }, [enabled, challengeId]);
}
