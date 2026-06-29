import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

export default function NotificationBanner() {
  const [perm, setPerm] = useState(typeof window !== "undefined" && "Notification" in window ? Notification.permission : "denied");
  const [dismissed, setDismissed] = useState(() => localStorage.getItem("copilot_notif_dismissed") === "1");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) setPerm(Notification.permission);
  }, []);

  if (perm !== "default" || dismissed) return null;

  const request = async () => {
    const p = await Notification.requestPermission();
    setPerm(p);
  };

  return (
    <div className="bg-[#0a0a0a] border border-[#F59E0B]/40 p-4 flex items-center justify-between gap-4" data-testid="notif-banner">
      <div className="flex items-center gap-3">
        <Bell size={16} className="text-[#F59E0B]" />
        <div>
          <div className="text-[10px] text-[#F59E0B] uppercase tracking-widest font-mono mb-1">// Enable breach alerts</div>
          <p className="text-sm text-zinc-300">Get a browser notification when you hit 60 / 80 / 95% of your daily loss limit. Stop the tilt before it ends your challenge.</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button data-testid="notif-enable-button" onClick={request} className="bg-white text-black px-4 py-2 rounded-sm text-xs font-mono uppercase tracking-widest">Enable</button>
        <button data-testid="notif-dismiss-button" onClick={() => { localStorage.setItem("copilot_notif_dismissed","1"); setDismissed(true); }} className="text-zinc-500 hover:text-white p-2"><X size={14} /></button>
      </div>
    </div>
  );
}
