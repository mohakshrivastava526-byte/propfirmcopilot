import { useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { toast } from "sonner";
import { ArrowRight, MailCheck } from "lucide-react";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email, reset_base_url: window.location.origin });
      setSent(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not send reset email");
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
        <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-2">// Reset password</div>

        {sent ? (
          <div data-testid="forgot-success" className="mt-2">
            <MailCheck size={28} className="text-[#00E676] mb-4" strokeWidth={1.5} />
            <h1 className="font-display text-2xl tracking-tight mb-3">Check your inbox.</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              If an account exists for <span className="text-white">{email}</span>, a password reset link is on its way. The link expires in 30 minutes.
            </p>
            <Link to="/login" data-testid="forgot-back-to-login" className="inline-flex items-center gap-2 mt-8 text-sm text-white hover:text-[#00E676] transition-colors">
              Back to login <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <>
            <h1 className="font-display text-3xl tracking-tight mb-3">Forgot your password?</h1>
            <p className="text-sm text-zinc-400 mb-8">Enter your email and we'll send you a link to reset it.</p>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Email</label>
                <input
                  data-testid="forgot-email-input"
                  type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>
              <button
                data-testid="forgot-submit-button"
                disabled={loading} type="submit"
                className="w-full bg-white text-black rounded-sm py-3 text-sm font-medium flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
              >
                {loading ? "Sending..." : <>Send reset link <ArrowRight size={16} /></>}
              </button>
            </form>
            <p className="mt-8 text-sm text-zinc-500">
              Remembered it? <Link to="/login" data-testid="forgot-to-login-link" className="text-white hover:underline">Log in</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
