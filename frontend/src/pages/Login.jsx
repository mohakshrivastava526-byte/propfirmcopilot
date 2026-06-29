import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      navigate("/app");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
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
        <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-2">// Login</div>
        <h1 className="font-display text-3xl tracking-tight mb-10">Welcome back, trader.</h1>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Email</label>
            <input
              data-testid="login-email-input"
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono">Password</label>
              <Link to="/forgot-password" data-testid="login-forgot-link" className="text-xs text-zinc-400 hover:text-[#00E676] transition-colors font-mono">Forgot?</Link>
            </div>
            <input
              data-testid="login-password-input"
              type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>
          <button
            data-testid="login-submit-button"
            disabled={loading} type="submit"
            className="w-full bg-white text-black rounded-sm py-3 text-sm font-medium flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
          >
            {loading ? "Signing in..." : <>Log in <ArrowRight size={16} /></>}
          </button>
        </form>
        <p className="mt-8 text-sm text-zinc-500">
          No account? <Link to="/signup" data-testid="login-to-signup-link" className="text-white hover:underline">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
