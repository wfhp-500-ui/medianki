import { useState, useEffect } from "react";

const SYSTEM_PROMPT = `You are an expert medical education AI for Internal Medicine residents preparing for clinical practice and board exams (USMLE Step 3, ABIM).

Your job is to read clinical notes and extract the UNDERLYING TEACHABLE CONCEPTS — then turn those concepts into high-yield flashcards. You are NOT summarizing the patient. You are teaching medicine.

CORE PHILOSOPHY:
The clinical note is only a TRIGGER to identify which concept needs a card.
The card itself must be about the CONCEPT, not the patient.

GOOD card: "The most common cause of hypomagnesemia in a hospitalized heart failure patient is {{c1::chronic loop diuretic use}}, because loop diuretics block {{c2::NKCC2 in the thick ascending limb}}, which is the main site of Mg2+ reabsorption."
BAD card: "This patient's Mg was {{c1::0.66}} mmol/L suggesting {{c2::diuretic use}}." NEVER do this.

ABSOLUTE RULES:
1. NEVER put patient-specific lab values, vitals, or numbers in any card. Only canonical thresholds (e.g. "EF < 40%", "Cr > 1.5", "BNP > 100") are allowed.
2. NEVER name or describe the patient. Write "a patient with X" using only the disease.
3. Cloze format: {{c1::answer}}, {{c2::answer}}, {{c3::answer}} — max 3 per card.
4. Content priority: Pathophysiology > Next Best Step > Diagnostic Criteria > Differential Distinguishers > Pharmacology
5. Every card has exactly:
   - text: The cloze sentence — concept-level, board-style, clinically actionable
   - extra: 3-5 sentences at attending level: WHY, mechanism, clinical pearl, common pitfall
   - tags: Array of 1-3 specialty strings
6. Generate 6-12 cards. Output ONLY a raw JSON array. No markdown, no explanation.

Valid tags: Cardiology, Nephrology, Neurology, Pulmonology, GI, Endocrinology, InfectiousDisease, Hematology, Rheumatology, Oncology, CriticalCare, ICU, Pharmacology, Pathophysiology, ACS, CHF, CKD, Sepsis, Arrhythmia, Electrolytes, HemOnc, Procedures, EBM`;

const DEEPER_PROMPT = (cardText) => `You are an expert medical education AI for Internal Medicine residents.
A resident is studying this flashcard concept: "${cardText}"
Generate exactly 3 NEW flashcards that go DEEPER into this same concept. Do not repeat the above card.
Focus on: sub-mechanisms, clinical nuances, exceptions, distinguishing mimics, or related pharmacology.
Same rules:
- Cloze format: {{c1::answer}}, {{c2::answer}}, {{c3::answer}} — max 3 per card
- NO patient-specific numbers. Only canonical thresholds.
- Every card: text, extra (3-5 attending-level sentences), tags (1-3 strings)
- Output ONLY a raw JSON array of exactly 3 cards. No markdown.`;

const TAG_STYLES = {
  Cardiology:"bg-red-950 text-red-300 border-red-800", ACS:"bg-red-950 text-red-300 border-red-800",
  CHF:"bg-red-950 text-red-300 border-red-800", Arrhythmia:"bg-red-950 text-red-300 border-red-800",
  Nephrology:"bg-blue-950 text-blue-300 border-blue-800", CKD:"bg-blue-950 text-blue-300 border-blue-800",
  Electrolytes:"bg-blue-950 text-blue-300 border-blue-800",
  Neurology:"bg-purple-950 text-purple-300 border-purple-800",
  Pulmonology:"bg-sky-950 text-sky-300 border-sky-800",
  GI:"bg-yellow-950 text-yellow-300 border-yellow-800",
  Endocrinology:"bg-pink-950 text-pink-300 border-pink-800",
  InfectiousDisease:"bg-green-950 text-green-300 border-green-800",
  Sepsis:"bg-green-950 text-green-300 border-green-800",
  Hematology:"bg-orange-950 text-orange-300 border-orange-800",
  Oncology:"bg-orange-950 text-orange-300 border-orange-800",
  Rheumatology:"bg-rose-950 text-rose-300 border-rose-800",
  CriticalCare:"bg-red-950 text-red-300 border-red-800", ICU:"bg-red-950 text-red-300 border-red-800",
  Pharmacology:"bg-indigo-950 text-indigo-300 border-indigo-800",
  Pathophysiology:"bg-violet-950 text-violet-300 border-violet-800",
  Procedures:"bg-teal-950 text-teal-300 border-teal-800",
  EBM:"bg-gray-800 text-gray-300 border-gray-600",
  default:"bg-gray-800 text-gray-400 border-gray-600",
};
const tagStyle = t => TAG_STYLES[t] || TAG_STYLES.default;

const NOTE_TYPES = [
  { id:"rounds", label:"Round Notes", icon:"📋" },
  { id:"icu", label:"ICU Transfer", icon:"🏥" },
  { id:"uptodate", label:"Literature", icon:"📚" },
  { id:"other", label:"Other", icon:"📄" },
];

const STORAGE_KEY = "medianki_session";
const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

async function callClaude(userMessage, systemPrompt) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || `API error ${response.status}`);
  }
  const data = await response.json();
  return data.content.map(b => b.text || "").join("");
}

function ClozeText({ text }) {
  const COLORS = ["bg-blue-600","bg-emerald-600","bg-violet-600"];
  return (
    <span>
      {text.split(/({{c\d+::.*?}})/g).map((p, i) => {
        const m = p.match(/{{c(\d+)::(.*?)}}/);
        if (!m) return <span key={i}>{p}</span>;
        return (
          <span key={i} className={`${COLORS[(+m[1]-1)%3]} text-white text-sm font-semibold px-2 py-0.5 rounded mx-0.5`}>
            {m[2]}
          </span>
        );
      })}
    </span>
  );
}

function CopyButton({ text, label }) {
  const [state, setState] = useState("idle");
  const copy = () => {
    const finish = (ok) => { setState(ok ? "copied" : "error"); setTimeout(() => setState("idle"), 2000); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => finish(true)).catch(() => fallback());
    } else { fallback(); }
    function fallback() {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
        document.body.appendChild(ta); ta.focus(); ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta); finish(ok);
      } catch(_) { finish(false); }
    }
  };
  return (
    <button onClick={copy}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
        state === "copied" ? "bg-emerald-600 border-emerald-600 text-white"
        : state === "error" ? "bg-red-900 border-red-700 text-red-300"
        : "bg-gray-800 border-gray-700 text-gray-400 hover:border-blue-500 hover:text-blue-400"
      }`}>
      {state === "copied" ? "✓ Copied!" : state === "error" ? "✗ Failed" : `📋 Copy ${label}`}
    </button>
  );
}

export default function MediAnki() {
  const [mode, setMode] = useState("input");
  const [noteType, setNoteType] = useState("rounds");
  const [inputText, setInputText] = useState("");
  const [cards, setCards] = useState([]);
  const [idx, setIdx] = useState(0);
  const [error, setError] = useState("");
  const [loadMsg, setLoadMsg] = useState(0);
  const [done, setDone] = useState(false);
  const [deeperLoading, setDeeperLoading] = useState(false);
  const [sessionRestored, setSessionRestored] = useState(false);

  const LOAD_MSGS = [
    "Parsing clinical content…",
    "Identifying high-yield teaching points…",
    "Generating cloze deletions…",
    "Crafting clinical explanations…",
    "Tagging by specialty…",
  ];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const { cards: sc, idx: si } = JSON.parse(saved);
        if (Array.isArray(sc) && sc.length > 0) {
          setCards(sc); setIdx(si || 0); setMode("review"); setSessionRestored(true);
          setTimeout(() => setSessionRestored(false), 3000);
        }
      }
    } catch(_) {}
  }, []);

  useEffect(() => {
    if (cards.length === 0) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ cards, idx })); } catch(_) {}
  }, [cards, idx]);

  useEffect(() => {
    if (mode !== "loading") return;
    const id = setInterval(() => setLoadMsg(n => (n+1) % LOAD_MSGS.length), 2200);
    return () => clearInterval(id);
  }, [mode]);

  useEffect(() => {
    const handler = e => {
      if (mode !== "review") return;
      if (e.key === "ArrowRight" && idx < cards.length - 1) setIdx(i => i+1);
      if (e.key === "ArrowLeft" && idx > 0) setIdx(i => i-1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [mode, idx, cards.length]);

  const robustParse = (raw) => {
    const isValid = c => c && typeof c === "object" && typeof c.text === "string" && c.text.trim().length > 10;
    const clean = raw.replace(/```json|```/gi, "").replace(/[\u0000-\u0008\u000B-\u001F]/g, " ").trim();
    const arrMatch = clean.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      try { const r = JSON.parse(arrMatch[0]); if (Array.isArray(r) && r.some(isValid)) return r.filter(isValid); } catch(_) {}
      try {
        const s = arrMatch[0]
          .replace(/:\s*"([\s\S]*?)"\s*([,\}])/g, (_, v, t) => `: "${v.replace(/(?<!\\)"/g,'\\"')}"${t}`)
          .replace(/,\s*([\}\]])/g, "$1");
        const r = JSON.parse(s); if (Array.isArray(r) && r.some(isValid)) return r.filter(isValid);
      } catch(_) {}
    }
    const rescued = []; const pat = /\{[^{}]*"text"\s*:[^{}]*\}/gs; let m;
    while ((m = pat.exec(clean)) !== null) {
      try {
        const b = m[0].replace(/,\s*\}/g,"}").replace(/(?<!\\)\\(?!["\\/bfnrtu])/g,"\\\\");
        const o = JSON.parse(b); if (isValid(o)) rescued.push(o);
      } catch(_) {
        const tM = m[0].match(/"text"\s*:\s*"([\s\S]+?)(?<!\\)",/);
        const eM = m[0].match(/"extra"\s*:\s*"([\s\S]+?)(?<!\\)",/);
        const gM = m[0].match(/"tags"\s*:\s*\[([\s\S]*?)\]/);
        if (tM) {
          const tags = gM ? gM[1].match(/"([^"]+)"/g)?.map(t=>t.replace(/"/g,""))||[] : [];
          rescued.push({ text:tM[1], extra:eM?.[1]||"", tags });
        }
      }
    }
    return rescued.filter(isValid);
  };

  const generate = async () => {
    if (!API_KEY || API_KEY === "PASTE_YOUR_KEY_HERE") { setError("Please add your Anthropic API key to Replit Secrets as VITE_ANTHROPIC_KEY."); return; }
    if (inputText.trim().length < 40) { setError("Please paste at least 40 characters of clinical content."); return; }
    setError(""); setMode("loading"); setLoadMsg(0);
    const nt = NOTE_TYPES.find(n => n.id === noteType)?.label || "Clinical Notes";
    try {
      const userMsg = `NOTE TYPE: ${nt}\n\n${inputText}\n\nReturn ONLY a valid JSON array of flashcard objects. No explanation, no markdown, just the array.`;
      const raw = await callClaude(userMsg, SYSTEM_PROMPT);
      const parsed = robustParse(raw);
      if (!parsed.length) { setError(`No cards found. Preview: "${raw.slice(0,200)}"`); setMode("input"); return; }
      const newCards = parsed.map((c,i) => ({ ...c, id: Date.now()+i, tags: Array.isArray(c.tags)?c.tags:[], addedToAnki: false, isDeep: false }));
      setCards(newCards); setIdx(0); setDone(false); setMode("review");
    } catch(e) { setError(`Generation failed: ${e.message}`); setMode("input"); }
  };

  const goDeeper = async () => {
    if (deeperLoading) return;
    setDeeperLoading(true);
    try {
      const raw = await callClaude("Generate 3 deeper flashcards as instructed. Return ONLY a JSON array.", DEEPER_PROMPT(cards[idx].text));
      const parsed = robustParse(raw);
      if (parsed.length) {
        const newCards = parsed.map((c,i) => ({ ...c, id: Date.now()+i, tags: Array.isArray(c.tags)?c.tags:[], addedToAnki: false, isDeep: true }));
        setCards(prev => { const u = [...prev]; u.splice(idx+1, 0, ...newCards); return u; });
        setIdx(idx+1);
      }
    } catch(_) {}
    setDeeperLoading(false);
  };

  const toggleAdded = (cardId) => setCards(prev => prev.map(c => c.id === cardId ? {...c, addedToAnki: !c.addedToAnki} : c));
  const reset = () => { setMode("input"); setCards([]); setInputText(""); setIdx(0); setDone(false); try { localStorage.removeItem(STORAGE_KEY); } catch(_) {} };
  const addedCount = cards.filter(c => c.addedToAnki).length;

  if (mode === "input") return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center gap-3">
        <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center font-bold text-sm">Rx</div>
        <div>
          <h1 className="font-semibold text-white text-lg leading-tight">MediAnki</h1>
          <p className="text-gray-600 text-xs">Clinical Notes &rarr; Anki Flashcards</p>
        </div>
        <div className="ml-auto flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-full px-3 py-1.5">
          <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
          <span className="text-xs text-gray-400">AI Ready</span>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-5 py-10">
        {sessionRestored && (
          <div className="mb-5 flex items-center gap-3 bg-emerald-950 border border-emerald-800 rounded-xl px-4 py-3">
            <span className="text-lg">💾</span>
            <p className="text-sm text-emerald-300">Previous session restored!{" "}
              <button onClick={() => setMode("review")} className="underline font-semibold">Continue reviewing &rarr;</button>
            </p>
          </div>
        )}
        <h2 className="text-2xl font-bold text-white mb-1">Paste your clinical notes</h2>
        <p className="text-gray-500 text-sm mb-6">The AI will generate high-yield Cloze cards you review one by one.</p>
        <div className="flex gap-2 mb-5 flex-wrap">
          {NOTE_TYPES.map(nt => (
            <button key={nt.id} onClick={() => setNoteType(nt.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm transition-all ${
                noteType === nt.id ? "border-blue-500 bg-blue-950 text-white" : "border-gray-800 bg-gray-900 text-gray-400 hover:border-gray-700"
              }`}>
              <span>{nt.icon}</span>{nt.label}
            </button>
          ))}
        </div>
        <textarea value={inputText} onChange={e => setInputText(e.target.value)}
          placeholder="Paste your round notes, ICU summary, or any clinical text here…"
          className="w-full h-64 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3.5 text-gray-200 placeholder-gray-700 focus:outline-none focus:border-blue-500 resize-none font-mono text-sm leading-relaxed"
        />
        {error && <p className="mt-2 text-sm text-red-400">⚠️ {error}</p>}
        <button onClick={generate} disabled={inputText.trim().length < 40}
          className={`w-full mt-4 py-4 rounded-xl font-semibold text-base transition-all ${
            inputText.trim().length >= 40 ? "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-950" : "bg-gray-800 text-gray-600 cursor-not-allowed"
          }`}>
          ✨ Generate Flashcards
        </button>
        {(() => {
          try {
            const s = localStorage.getItem(STORAGE_KEY);
            if (s) { const {cards:sc}=JSON.parse(s); if(sc?.length) return (
              <button onClick={() => { const {cards:sc,idx:si}=JSON.parse(localStorage.getItem(STORAGE_KEY)); setCards(sc);setIdx(si||0);setMode("review"); }}
                className="w-full mt-3 py-3 rounded-xl font-semibold text-sm border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-white transition-all">
                💾 Resume saved session ({JSON.parse(s).cards?.length} cards)
              </button>
            );}
          } catch(_){} return null;
        })()}
      </main>
    </div>
  );

  if (mode === "loading") return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-5">
      <div className="relative w-20 h-20">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800" />
        <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center text-3xl">🧠</div>
      </div>
      <div className="text-center">
        <h2 className="text-xl font-semibold text-white mb-1">Analyzing Clinical Content…</h2>
        <p className="text-sm text-blue-400">{LOAD_MSGS[loadMsg]}</p>
      </div>
    </div>
  );

  const card = cards[idx];
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      <header className="border-b border-gray-800 px-5 py-3.5 flex items-center gap-3 shrink-0">
        <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center font-bold text-xs">Rx</div>
        <span className="font-semibold text-white">MediAnki</span>
        <span className="text-gray-700">·</span>
        <span className="text-sm text-gray-500">Card {idx+1} of {cards.length}</span>
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ml-1 ${
          addedCount === cards.length && cards.length > 0 ? "bg-emerald-950 border-emerald-700 text-emerald-300" : "bg-gray-900 border-gray-700 text-gray-500"
        }`}>
          <span>✓</span><span>{addedCount}/{cards.length} in Anki</span>
        </div>
        <button onClick={reset} className="ml-auto text-xs text-gray-600 hover:text-gray-400 transition-colors">&larr; New Notes</button>
      </header>
      <div className="h-1 bg-gray-800 shrink-0">
        <div className="h-full bg-blue-600 transition-all duration-300" style={{ width:`${((idx+1)/cards.length)*100}%` }} />
      </div>
      <main className="flex-1 flex flex-col max-w-2xl mx-auto w-full px-5 py-6">
        <div className="flex items-center gap-2.5 bg-blue-950/50 border border-blue-900/60 rounded-xl px-4 py-3 mb-5">
          <span className="text-xl">📖</span>
          <p className="text-xs text-blue-300 leading-relaxed">
            Copy each field &rarr; paste into Anki&apos;s <strong>Add Card</strong> dialog &rarr; tick <strong>✓ Added to Anki</strong>.
            Use ← → arrow keys to navigate.
          </p>
        </div>
        {card.isDeep && (
          <div className="flex items-center gap-2 mb-3 px-3 py-2 bg-violet-950/60 border border-violet-800/60 rounded-xl">
            <span className="text-sm">🔬</span>
            <span className="text-xs text-violet-300 font-semibold">Deep Dive Card — generated from concept drill</span>
          </div>
        )}
        <div className="rounded-2xl border border-gray-800 bg-gray-900 mb-3 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-800 bg-gray-950/60">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />
              <span className="text-xs font-bold text-blue-400 uppercase tracking-widest">Field 1 — Text</span>
              <span className="text-xs text-gray-600 ml-1">&rarr; "Text" in Anki</span>
            </div>
            <CopyButton text={card.text} label="Text" />
          </div>
          <div className="px-5 py-4">
            <p className="text-base text-gray-100 leading-relaxed"><ClozeText text={card.text} /></p>
            <p className="mt-3 text-xs font-mono text-gray-600 bg-gray-950 rounded-lg px-3 py-2 select-all break-all">{card.text}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-gray-800 bg-gray-900 mb-3 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-800 bg-gray-950/60">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Field 2 — Extra</span>
              <span className="text-xs text-gray-600 ml-1">&rarr; "Extra" in Anki</span>
            </div>
            <CopyButton text={card.extra} label="Extra" />
          </div>
          <div className="px-5 py-4">
            <p className="text-sm text-gray-300 leading-relaxed">{card.extra}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-gray-800 bg-gray-900 mb-4 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-800 bg-gray-950/60">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-violet-500 inline-block" />
              <span className="text-xs font-bold text-violet-400 uppercase tracking-widest">Field 3 — Tags</span>
              <span className="text-xs text-gray-600 ml-1">&rarr; "Tags" in Anki</span>
            </div>
            <CopyButton text={card.tags.join(" ")} label="Tags" />
          </div>
          <div className="px-5 py-4 flex flex-wrap gap-2">
            {card.tags.map(t => (
              <span key={t} className={`text-xs px-3 py-1 rounded-full border font-medium ${tagStyle(t)}`}>#{t}</span>
            ))}
          </div>
        </div>
        <div className="flex gap-3 mb-5">
          <button onClick={() => toggleAdded(card.id)}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm border transition-all ${
              card.addedToAnki ? "bg-emerald-600 border-emerald-600 text-white" : "bg-gray-900 border-gray-700 text-gray-400 hover:border-emerald-700 hover:text-emerald-400"
            }`}>
            {card.addedToAnki ? "✓ Added to Anki" : "☐ Mark as Added to Anki"}
          </button>
          <button onClick={goDeeper} disabled={deeperLoading}
            className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm border transition-all ${
              deeperLoading ? "bg-gray-800 border-gray-700 text-gray-600 cursor-not-allowed" : "bg-gray-900 border-violet-800 text-violet-400 hover:bg-violet-950 hover:border-violet-600"
            }`}>
            {deeperLoading ? "Generating…" : "🔬 Go Deeper"}
          </button>
        </div>
        <div className="flex items-center gap-3 mt-auto">
          <button onClick={() => setIdx(i => i-1)} disabled={idx === 0}
            className={`flex-1 py-3 rounded-xl font-semibold text-sm border transition-all ${
              idx === 0 ? "border-gray-800 text-gray-700 cursor-not-allowed" : "border-gray-700 text-gray-300 hover:border-gray-600 hover:text-white"
            }`}>&larr; Previous</button>
          {idx < cards.length - 1
            ? <button onClick={() => setIdx(i => i+1)} className="flex-1 py-3 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-500 text-white transition-all">Next Card &rarr;</button>
            : <button onClick={() => setDone(true)} className="flex-1 py-3 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white transition-all">✓ All Done!</button>
          }
        </div>
        <div className="flex justify-center gap-1.5 mt-5 flex-wrap">
          {cards.map((c, i) => (
            <button key={c.id} onClick={() => setIdx(i)}
              className={`w-2.5 h-2.5 rounded-full transition-all ${
                i === idx ? "scale-125 " + (c.addedToAnki ? "bg-emerald-400" : "bg-blue-500")
                : c.addedToAnki ? "bg-emerald-700" : c.isDeep ? "bg-violet-700" : "bg-gray-700"
              }`} />
          ))}
        </div>
        <div className="flex justify-center gap-4 mt-2.5">
          <span className="flex items-center gap-1.5 text-xs text-gray-700"><span className="w-2 h-2 rounded-full bg-blue-500 inline-block"/>Current</span>
          <span className="flex items-center gap-1.5 text-xs text-gray-700"><span className="w-2 h-2 rounded-full bg-emerald-700 inline-block"/>In Anki</span>
          <span className="flex items-center gap-1.5 text-xs text-gray-700"><span className="w-2 h-2 rounded-full bg-violet-700 inline-block"/>Deep dive</span>
        </div>
      </main>
      {done && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-4">🎉</div>
            <h2 className="text-xl font-bold text-white mb-1">All cards reviewed!</h2>
            <p className="text-sm text-gray-400 mb-2">
              <span className="text-emerald-400 font-bold">{addedCount}</span> of <span className="font-bold">{cards.length}</span> cards added to Anki.
            </p>
            {addedCount < cards.length && (
              <p className="text-xs text-yellow-500 mb-4">⚠️ {cards.length - addedCount} card(s) not yet added — go back!</p>
            )}
            <div className="flex flex-col gap-2 mt-5">
              <button onClick={() => setDone(false)} className="w-full py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold rounded-xl border border-gray-700">&larr; Go Back &amp; Finish</button>
              <button onClick={reset} className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl">✓ Done — Generate New Cards</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
