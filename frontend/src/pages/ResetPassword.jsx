import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    if (password !== confirm) { toast.error("Passwords don't match"); return; }
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: password });
      setDone(true);
      setTimeout(() => navigate("/login"), 2200);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Link to="/" className="font-display text-2xl font-semibold tracking-tight block mb-12">
          COPILOT<span className="text-[#00E676]">.</span>
        </Link>
        <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-2">// New password</div>

        {!token ? (
          <div data-testid="reset-invalid">
            <h1 className="font-display text-2xl tracking-tight mb-3">Invalid reset link.</h1>
            <p className="text-sm text-zinc-400">This link is missing its token. Request a new one from the login page.</p>
            <Link to="/forgot-password" className="inline-flex items-center gap-2 mt-8 text-sm text-white hover:text-[#00E676]">Request new link <ArrowRight size={15} /></Link>
          </div>
        ) : done ? (
          <div data-testid="reset-success">
            <CheckCircle2 size={28} className="text-[#00E676] mb-4" strokeWidth={1.5} />
            <h1 className="font-display text-2xl tracking-tight mb-3">Password updated.</h1>
            <p className="text-sm text-zinc-400">Redirecting you to login…</p>
          </div>
        ) : (
          <>
            <h1 className="font-display text-3xl tracking-tight mb-8">Set a new password.</h1>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">New password</label>
                <input
                  data-testid="reset-password-input"
                  type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Confirm password</label>
                <input
                  data-testid="reset-confirm-input"
                  type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>
              <button
                data-testid="reset-submit-button"
                disabled={loading} type="submit"
                className="w-full bg-[#00E676] text-black rounded-sm py-3 text-sm font-medium flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
              >
                {loading ? "Updating..." : <>Update password <ArrowRight size={16} /></>}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
