import { useState } from "react";

const FEATURES = [
  { icon: "🃏", title: "Flashcards", desc: "Claude extracts teachable concepts → Anki cloze cards" },
  { icon: "📝", title: "Clinical Note", desc: "Paste raw info → AI writes a complete formatted ward note" },
  { icon: "📋", title: "Protocols", desc: "Disease protocols and order sets, always at hand" },
  { icon: "🏥", title: "Rounding", desc: "Patient dashboard with AI-powered text import and ward tools" },
];

export default function LandingPage() {
  const [videoError, setVideoError] = useState(false);

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col lg:flex-row">
      {/* Left — Branding */}
      <div className="lg:w-1/2 flex flex-col justify-between px-10 py-12 bg-gradient-to-br from-gray-950 via-gray-900 to-blue-950/30 border-r border-gray-800">
        <div>
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center font-bold text-sm text-white">Rx</div>
            <span className="text-white font-semibold text-lg">MediAnki</span>
          </div>

          <h1 className="text-4xl lg:text-5xl font-bold text-white leading-tight mb-4">
            The clinical toolkit<br/>
            <span className="text-blue-400">built for residents.</span>
          </h1>
          <p className="text-gray-400 text-base leading-relaxed mb-8">
            Paste a clinical note — get high-yield Anki flashcards, a formatted ward note, instant protocols, and a full patient rounding dashboard. Everything saved to your account.
          </p>

          {/* Intro Video */}
          {!videoError && (
            <div className="relative w-full mb-8 rounded-2xl overflow-hidden border border-gray-700 shadow-2xl shadow-blue-950/40 bg-gray-900">
              <video
                src="/medianki-intro.mp4"
                autoPlay
                muted
                loop
                playsInline
                className="w-full aspect-video object-cover"
                onError={() => setVideoError(true)}
              />
              <div className="absolute bottom-0 left-0 right-0 px-4 py-3 bg-gradient-to-t from-gray-950/90 to-transparent">
                <p className="text-xs text-blue-300 font-semibold tracking-wider uppercase">MediAnki — AI Clinical Toolkit</p>
              </div>
            </div>
          )}

          {/* Features */}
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

      {/* Right — Sign In */}
      <div className="lg:w-1/2 flex flex-col items-center justify-center px-10 py-16">
        <div className="w-full max-w-sm">
          <div className="w-16 h-16 bg-blue-600 rounded-3xl flex items-center justify-center font-bold text-xl text-white mb-8 mx-auto shadow-lg shadow-blue-950">Rx</div>
          <h2 className="text-2xl font-bold text-white text-center mb-2">Welcome to MediAnki</h2>
          <p className="text-gray-500 text-sm text-center mb-10">Sign in to access your flashcards, notes, and protocols — all saved to your account.</p>

          <a
            href="/api/login"
            className="block w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-base text-center rounded-xl transition-all shadow-lg shadow-blue-950/50"
          >
            Sign in to MediAnki
          </a>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-800"/>
            <span className="text-xs text-gray-600">supports</span>
            <div className="flex-1 h-px bg-gray-800"/>
          </div>

          <div className="mt-4 flex justify-center gap-3 flex-wrap">
            {["Google", "GitHub", "Apple", "Email"].map(p => (
              <span key={p} className="px-3 py-1.5 rounded-lg bg-gray-900 border border-gray-800 text-xs text-gray-500">{p}</span>
            ))}
          </div>

          <p className="text-center text-xs text-gray-700 mt-8">Free · No credit card required</p>
        </div>
      </div>
    </div>
  );
}
