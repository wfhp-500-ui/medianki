import { useState } from "react";
import { useAuth } from "./hooks/use-auth";

const FEATURES = [
  { icon: "🃏", title: "Flashcards", desc: "Claude extracts teachable concepts → Anki cloze cards" },
  { icon: "📝", title: "Clinical Notes", desc: "Type shorthand bedside findings → get a full formatted clinical note" },
  { icon: "📋", title: "Protocols", desc: "Disease protocols and order sets, always at hand" },
  { icon: "🔬", title: "Clinical Tools", desc: "DDx assistant, drug interaction checker, and renal dose calculator" },
  { icon: "🏥", title: "Rounding", desc: "Patient dashboard with AI-powered text import and ward tools" },
];

export default function LandingPage() {
  const [videoError, setVideoError] = useState(false);
  const [authTab, setAuthTab] = useState("login");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [regFirstName, setRegFirstName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const { login, loginLoading, loginError, register, registerLoading, registerError } = useAuth();

  const handleLogin = (e) => {
    e.preventDefault();
    login({ email: loginEmail, password: loginPassword });
  };

  const handleRegister = (e) => {
    e.preventDefault();
    register({ email: regEmail, password: regPassword, firstName: regFirstName });
  };

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col lg:flex-row">
      {/* Left — Branding */}
      <div className="lg:w-1/2 flex flex-col justify-between px-10 py-12 bg-gradient-to-br from-gray-950 via-gray-900 to-blue-950/30 border-r border-gray-800">
        <div>
          <div className="flex items-center gap-3 mb-10">
            <img src="/logo.png" className="w-10 h-10 rounded-2xl object-cover" alt="MediAnki"/>
            <span className="text-white font-semibold text-lg">MediAnki</span>
          </div>

          <h1 className="text-4xl lg:text-5xl font-bold text-white leading-tight mb-4">
            The clinical toolkit<br/>
            <span className="text-blue-400">built for residents.</span>
          </h1>
          <p className="text-gray-400 text-base leading-relaxed mb-8">
            AI flashcards, instant clinical note generation, protocols, clinical decision tools, and a full rounding dashboard. Everything saved to your account.
          </p>

          {!videoError && (
            <div className="relative w-full mb-8 rounded-2xl overflow-hidden border border-gray-700 shadow-2xl shadow-blue-950/40 bg-gray-900">
              <video
                src="/medianki-intro.mp4"
                autoPlay muted loop playsInline
                className="w-full aspect-video object-cover"
                onError={() => setVideoError(true)}
              />
              <div className="absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-gray-950/90 to-transparent">
                <p className="text-xs text-blue-300 font-semibold tracking-wider uppercase">MediAnki — AI Clinical Toolkit</p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-4">What can MediAnki do?</p>
            {FEATURES.map(f => (
              <div key={f.title} className="flex items-start gap-4 p-4 rounded-xl bg-gray-900/50 border border-gray-800">
                <span className="text-2xl">{f.icon}</span>
                <div>
                  <p className="text-white font-semibold text-sm">{f.title}</p>
                  <p className="text-gray-500 text-xs mt-0.5">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-gray-700 text-xs mt-12">© 2026 MediAnki · Built for Internal Medicine Residents</p>
      </div>

      {/* Right — Auth */}
      <div className="lg:w-1/2 flex flex-col items-center justify-center px-10 py-16">
        <div className="w-full max-w-sm">
          <img src="/logo.png" className="w-16 h-16 rounded-3xl object-cover mb-8 mx-auto shadow-lg shadow-blue-950" alt="MediAnki"/>
          <h2 className="text-2xl font-bold text-white text-center mb-2">Welcome to MediAnki</h2>
          <p className="text-gray-500 text-sm text-center mb-8">Your clinical toolkit, always with you.</p>

          {/* Auth tabs */}
          <div className="flex bg-gray-900 border border-gray-800 rounded-xl p-1 mb-6">
            <button
              onClick={() => setAuthTab("login")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${authTab === "login" ? "bg-blue-600 text-white" : "text-gray-500 hover:text-gray-300"}`}
            >
              Sign In
            </button>
            <button
              onClick={() => setAuthTab("register")}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${authTab === "register" ? "bg-blue-600 text-white" : "text-gray-500 hover:text-gray-300"}`}
            >
              Create Account
            </button>
          </div>

          {authTab === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Email</label>
                <input
                  type="email" required autoComplete="email"
                  value={loginEmail} onChange={e => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Password</label>
                <input
                  type="password" required autoComplete="current-password"
                  value={loginPassword} onChange={e => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
                />
              </div>
              {loginError && (
                <div className="bg-red-950 border border-red-800 text-red-300 rounded-xl px-4 py-3 text-sm">
                  {loginError}
                </div>
              )}
              <button
                type="submit" disabled={loginLoading}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all flex items-center justify-center gap-2"
              >
                {loginLoading ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/>Signing in...</>
                ) : "Sign In"}
              </button>
              <p className="text-center text-xs text-gray-600">
                No account?{" "}
                <button type="button" onClick={() => setAuthTab("register")} className="text-blue-500 hover:text-blue-400 font-medium">Create one free</button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">First Name</label>
                <input
                  type="text" autoComplete="given-name"
                  value={regFirstName} onChange={e => setRegFirstName(e.target.value)}
                  placeholder="e.g. Ahmed"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Email</label>
                <input
                  type="email" required autoComplete="email"
                  value={regEmail} onChange={e => setRegEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5">Password</label>
                <input
                  type="password" required autoComplete="new-password"
                  value={regPassword} onChange={e => setRegPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
                />
              </div>
              {registerError && (
                <div className="bg-red-950 border border-red-800 text-red-300 rounded-xl px-4 py-3 text-sm">
                  {registerError}
                </div>
              )}
              <button
                type="submit" disabled={registerLoading}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all flex items-center justify-center gap-2"
              >
                {registerLoading ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/>Creating account...</>
                ) : "Create Account"}
              </button>
              <p className="text-center text-xs text-gray-600">
                Already have an account?{" "}
                <button type="button" onClick={() => setAuthTab("login")} className="text-blue-500 hover:text-blue-400 font-medium">Sign in</button>
              </p>
            </form>
          )}

          <p className="text-center text-xs text-gray-700 mt-8">Free · No credit card required</p>
        </div>
      </div>
    </div>
  );
}
