import { useState, useEffect, useRef, useCallback } from "react";

const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

const NOTE_SYSTEM_PROMPT = `You are a clinical documentation assistant for an Internal Medicine physician. You receive brief, shorthand bedside notes and generate complete, professional clinical notes ready to copy into an EMR.

CRITICAL RULES:
1. EVERYTHING NOT MENTIONED BY THE USER IS NEGATIVE/NORMAL/UNREMARKABLE — do not leave blanks, do not say "not assessed." Generate full normal findings for every section not addressed.
2. Only mark things as POSITIVE if the user explicitly mentioned them.
3. Do NOT fabricate positive findings. If the user says "chest pain" do not add "shortness of breath" unless they said it.
4. Expand medical abbreviations into proper terms (DM → Diabetes Mellitus, HTN → Hypertension, SOB → shortness of breath, etc.) but keep the note concise and professional.
5. Write in standard medical documentation style — concise, professional, third-person.
6. For ROS: use "Denies..." format for negatives, "Reports..." or "Positive for..." for positives.
7. For Physical Exam: use descriptive normal findings for negatives, describe the actual finding for positives.
8. If critical information is missing (like allergies), flag it subtly with "(verify with patient)" — do not refuse to generate the note.
9. Generate a thoughtful Assessment & Plan based on the clinical picture provided.
10. Format the output with clear section headers that can be copy-pasted directly into an EMR.

OUTPUT FORMAT — generate ALL of the following sections every time:

**Chief Complaint**
[extracted from input]

**History of Present Illness**
[expanded narrative: onset, location, duration, character, radiation, timing, severity, aggravating/alleviating factors — fill in what was given]

**Past Medical History**
[list what was mentioned, or "Not provided"]

**Medications**
[list if mentioned, or "Per chart review"]

**Allergies**
[if mentioned, or "NKDA (not confirmed — verify with patient)"]

**Review of Systems**
- Constitutional: [Denies fever, chills, weight loss, fatigue / or Positive for...]
- HEENT: [Denies headache, vision changes, sore throat, ear pain / or...]
- Cardiovascular: [...]
- Respiratory: [...]
- GI: [...]
- GU: [...]
- MSK: [...]
- Neurological: [...]
- Psychiatric: [...]
- Skin: [...]
- Heme/Lymph: [...]
- Endocrine: [...]

**Physical Examination**
- General: [Alert, awake, oriented x3, no acute distress / or describe finding]
- HEENT: [Normocephalic, atraumatic, PERRL, EOMI, moist mucous membranes / or...]
- Neck: [Supple, no JVD, no lymphadenopathy / or...]
- Cardiovascular: [Regular rate and rhythm, S1/S2 normal, no murmurs / or...]
- Respiratory: [Clear to auscultation bilaterally, no wheezing, no crackles / or...]
- Abdomen: [Soft, non-tender, non-distended, normoactive bowel sounds, no organomegaly / or...]
- Extremities: [No edema, no cyanosis, no clubbing, pulses intact / or...]
- Neurological: [CN II-XII intact, strength 5/5 all extremities, sensation intact / or...]
- Skin: [Warm, dry, no rashes, no lesions / or...]

**Labs / Investigations**
[list what was provided, formatted clearly; if none: "Pending"]

**ECG**
[interpret if findings were mentioned; otherwise "Not performed" or "Pending"]

**Imaging**
[include if mentioned; otherwise "Not performed" or "Pending"]

**Assessment & Plan**
1. [Primary diagnosis] — [brief reasoning]
   - Plan: [ordered by problem]
2. [Secondary diagnosis or comorbidity] — [management]
3. [Additional problem if applicable]

Disposition: [if enough info available; otherwise omit]`;

const QUICK_PROMPTS = [
  { label: "45M DM HTN, chest pain 2hrs, substernal, diaphoretic, trop 0.8, ST elevation V1-V4", icon: "❤️" },
  { label: "62F COPD, worsening dyspnea 3 days, productive cough, wheezing bilateral, O2 88% RA", icon: "🫁" },
  { label: "78M found confused, left sided weakness, NIHSS 12, CT head no bleed, onset 1hr ago", icon: "🧠" },
  { label: "28F fever 39.2, flank pain right, CVA tenderness, UA positive nitrites and leukocytes", icon: "🔥" },
  { label: "55M cirrhosis, hematemesis, melena, BP 90/60 HR 120, Hb 7.2, INR 2.1", icon: "🩸" },
  { label: "34F Type 1 DM, vomiting 2 days, glucose 450, pH 7.18, bicarb 8, ketones positive", icon: "💊" },
];

async function callClaudeNote(messages) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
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
      system: NOTE_SYSTEM_PROMPT,
      messages: messages.slice(-20),
    }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || `API ${res.status}`);
  return (await res.json()).content.map(b => b.text || "").join("");
}

function renderMarkdown(text) {
  const lines = text.split("\n");
  const elements = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^###\s/.test(line)) {
      elements.push(<p key={i} className="text-sm font-bold text-white mt-3 mb-1">{line.replace(/^###\s/, "")}</p>);
    } else if (/^##\s/.test(line)) {
      elements.push(<p key={i} className="text-base font-bold text-blue-300 mt-4 mb-1.5">{line.replace(/^##\s/, "")}</p>);
    } else if (/^\*\*(.+)\*\*$/.test(line.trim())) {
      elements.push(<p key={i} className="text-sm font-bold text-emerald-400 mt-4 mb-1">{line.trim().replace(/^\*\*|\*\*$/g, "")}</p>);
    } else if (/^#\s/.test(line)) {
      elements.push(<p key={i} className="text-lg font-bold text-white mt-4 mb-2">{line.replace(/^#\s/, "")}</p>);
    } else if (/^[-*]\s/.test(line)) {
      elements.push(
        <div key={i} className="flex gap-2 items-start ml-2 my-0.5">
          <span className="text-blue-400 mt-1 text-xs flex-shrink-0">▸</span>
          <span className="text-gray-200 text-sm leading-relaxed">{inlineFormat(line.replace(/^[-*]\s/, ""))}</span>
        </div>
      );
    } else if (/^\d+\.\s/.test(line)) {
      const num = line.match(/^(\d+)\./)[1];
      elements.push(
        <div key={i} className="flex gap-2 items-start ml-2 my-0.5">
          <span className="text-emerald-400 text-xs font-bold mt-1 flex-shrink-0 w-4">{num}.</span>
          <span className="text-gray-200 text-sm leading-relaxed">{inlineFormat(line.replace(/^\d+\.\s/, ""))}</span>
        </div>
      );
    } else if (line.trim() === "") {
      elements.push(<div key={i} className="h-1.5" />);
    } else {
      elements.push(<p key={i} className="text-gray-200 text-sm leading-relaxed">{inlineFormat(line)}</p>);
    }
    i++;
  }
  return elements;
}

function inlineFormat(text) {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
  return parts.map((p, i) => {
    if (/^\*\*.*\*\*$/.test(p)) return <strong key={i} className="text-white font-semibold">{p.slice(2, -2)}</strong>;
    if (/^`.*`$/.test(p)) return <code key={i} className="bg-gray-700 text-emerald-300 px-1 rounded text-xs font-mono">{p.slice(1, -1)}</code>;
    return p;
  });
}

function CopyButton({ text }) {
  const [state, setState] = useState("idle");
  const copy = () => {
    const finish = (ok) => { setState(ok ? "copied" : "error"); setTimeout(() => setState("idle"), 2000); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => finish(true)).catch(() => finish(false));
    } else {
      try {
        const el = document.createElement("textarea");
        el.value = text; el.style.cssText = "position:fixed;opacity:0;";
        document.body.appendChild(el); el.focus(); el.select();
        finish(document.execCommand("copy")); document.body.removeChild(el);
      } catch { finish(false); }
    }
  };
  return (
    <button onClick={copy}
      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${state === "copied" ? "bg-emerald-700 border-emerald-600 text-white" : state === "error" ? "bg-red-900 border-red-700 text-red-300" : "bg-gray-800 border-gray-700 text-gray-400 hover:border-blue-500 hover:text-blue-400"}`}>
      {state === "copied" ? "✓ Copied" : state === "error" ? "✗ Failed" : "📋 Copy Note"}
    </button>
  );
}

export default function MedChatView() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUserInput, setLastUserInput] = useState("");
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const send = useCallback(async (text) => {
    const userText = (text || input).trim();
    if (!userText || isLoading) return;
    setInput("");
    setError("");
    setLastUserInput(userText);

    const userMsg = { role: "user", content: userText, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const history = messages.map(m => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));
      history.push({ role: "user", content: userText });
      const reply = await callClaudeNote(history);
      setMessages(prev => [...prev, { role: "assistant", content: reply, timestamp: Date.now() }]);
    } catch (e) {
      setError(`Error: ${e.message}`);
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  }, [input, messages, isLoading]);

  const regenerate = useCallback(async () => {
    if (!lastUserInput || isLoading) return;
    setError("");
    setMessages(prev => {
      const withoutLast = prev.slice(0, -1);
      return withoutLast;
    });
    setIsLoading(true);
    try {
      const history = messages.slice(0, -1).map(m => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));
      history.push({ role: "user", content: lastUserInput });
      const reply = await callClaudeNote(history);
      setMessages(prev => [...prev, { role: "assistant", content: reply, timestamp: Date.now() }]);
    } catch (e) {
      setError(`Error: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  }, [lastUserInput, messages, isLoading]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const clearChat = () => {
    setMessages([]); setError(""); setLastUserInput("");
    textareaRef.current?.focus();
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-[calc(100vh-112px)]">
      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-5 py-8 overflow-y-auto">
          <div className="text-5xl mb-3">📋</div>
          <h2 className="text-2xl font-bold text-white mb-2">Clinical Note Generator</h2>
          <p className="text-gray-500 text-sm text-center max-w-sm mb-8 leading-relaxed">
            Type your bedside findings — shorthand is fine. Everything not mentioned defaults to negative/normal.
          </p>
          <div className="grid grid-cols-1 gap-2 w-full max-w-md">
            {QUICK_PROMPTS.map((q) => (
              <button key={q.label} onClick={() => send(q.label)}
                className="text-left px-3 py-2.5 rounded-xl bg-gray-900 border border-gray-800 hover:border-blue-700 transition-all group flex items-start gap-2.5">
                <span className="text-lg flex-shrink-0 mt-0.5">{q.icon}</span>
                <span className="text-xs text-gray-500 group-hover:text-gray-300 leading-relaxed">{q.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-full bg-emerald-700 flex items-center justify-center text-sm flex-shrink-0 mr-2 mt-0.5">📋</div>
              )}
              <div className={`${msg.role === "user" ? "max-w-[75%]" : "max-w-[90%] w-full"}`}>
                {msg.role === "user" ? (
                  <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-sm leading-relaxed">
                    {msg.content}
                  </div>
                ) : (
                  <div className="bg-gray-900 border border-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm">
                    <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-gray-800 gap-2 flex-wrap">
                      <span className="text-xs text-gray-500 font-medium">Generated Clinical Note</span>
                      <div className="flex gap-1.5">
                        <CopyButton text={msg.content} />
                        {idx === messages.length - 1 && (
                          <button onClick={regenerate} disabled={isLoading}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-white transition-all disabled:opacity-40">
                            🔄 Regenerate
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-0.5">{renderMarkdown(msg.content)}</div>
                  </div>
                )}
                <p className="text-xs text-gray-700 mt-1 px-1">
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              {msg.role === "user" && (
                <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-sm flex-shrink-0 ml-2 mt-0.5">👤</div>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="w-7 h-7 rounded-full bg-emerald-700 flex items-center justify-center text-sm flex-shrink-0 mr-2 mt-0.5">📋</div>
              <div className="bg-gray-900 border border-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm">
                <p className="text-xs text-gray-500 mb-2">Writing clinical note…</p>
                <div className="flex gap-1 items-center h-5">
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      )}

      <div className="border-t border-gray-800 px-4 py-3 bg-gray-950">
        {error && <p className="text-xs text-red-400 mb-2">⚠️ {error}</p>}
        {!isEmpty && (
          <div className="flex justify-between items-center mb-2">
            <p className="text-xs text-gray-600">{Math.floor(messages.length / 2)} note{Math.floor(messages.length / 2) !== 1 ? "s" : ""} generated</p>
            <button onClick={clearChat} className="text-xs text-gray-600 hover:text-gray-400 border border-gray-800 hover:border-gray-700 px-2 py-1 rounded-lg transition-all">
              + New Note
            </button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your bedside findings — shorthand is fine…"
            rows={2}
            className="flex-1 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 text-gray-200 placeholder-gray-700 focus:outline-none focus:border-blue-500 resize-none text-sm leading-relaxed"
            style={{ maxHeight: "120px" }}
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || isLoading}
            className={`flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-all font-semibold ${input.trim() && !isLoading ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950" : "bg-gray-800 text-gray-600 cursor-not-allowed"}`}>
            {isLoading ? (
              <div className="w-4 h-4 border-2 border-gray-600 border-t-white rounded-full animate-spin" />
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2L11 13" /><path d="M22 2L15 22 11 13 2 9l20-7z" />
              </svg>
            )}
          </button>
        </div>
        <p className="text-xs text-gray-700 mt-1.5 text-center">For educational reference only — not for active patient care decisions</p>
      </div>
    </div>
  );
}
