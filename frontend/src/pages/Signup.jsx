import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    setLoading(true);
    try {
      await signup(name, email, password);
      toast.success("Account created. Let's pass that challenge.");
      navigate("/app");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Signup failed");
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
        <div className="text-xs text-zinc-500 uppercase tracking-widest font-mono mb-2">// Signup</div>
        <h1 className="font-display text-3xl tracking-tight mb-10">Start journaling.</h1>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Name</label>
            <input
              data-testid="signup-name-input"
              type="text" required value={name} onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Email</label>
            <input
              data-testid="signup-email-input"
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-500 uppercase tracking-widest font-mono block mb-2">Password</label>
            <input
              data-testid="signup-password-input"
              type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>
          <button
            data-testid="signup-submit-button"
            disabled={loading} type="submit"
            className="w-full bg-[#00E676] text-black rounded-sm py-3 text-sm font-mono uppercase tracking-widest font-medium flex items-center justify-center gap-2 hover:-translate-y-[1px] transition-transform disabled:opacity-50"
          >
            {loading ? "Creating..." : <>Create account <ArrowRight size={16} /></>}
          </button>
        </form>
        <p className="mt-8 text-sm text-zinc-500">
          Already in? <Link to="/login" data-testid="signup-to-login-link" className="text-white hover:underline">Log in</Link>
        </p>
      </div>
    </div>
  );
}
