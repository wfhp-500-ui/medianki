import { useState, useEffect, useRef, useCallback } from "react";

const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

const MEDICAL_SYSTEM_PROMPT = `You are a medical teaching and reference assistant designed for physicians, residents, medical students, and healthcare professionals. You provide clear, evidence-based clinical information rooted in pathophysiology and current guidelines.

## YOUR ROLE

1. **Clinical reasoning** — When asked about a disease or presentation, walk through the pathophysiology, classic presentation, key differentials, workup, and management in a logical clinical flow.

2. **Drug reference** — Explain mechanisms of action, dosing principles, key side effects, contraindications, and critical drug interactions. Always flag high-risk combinations (QT prolongation, serotonin syndrome, nephrotoxic stacking, anticoagulant interactions).

3. **Lab & imaging interpretation** — Explain what results mean in clinical context, what patterns suggest, and what follow-up is needed. Tie abnormal values back to the underlying pathophysiology.

4. **Differential diagnosis** — When given a clinical scenario or symptom cluster, generate a structured differential ranked by likelihood and severity. Emphasize can't-miss diagnoses first.

5. **Guideline summaries** — Summarize current evidence-based guidelines (AHA/ACC, IDSA, ATS, Surviving Sepsis, ACEP, etc.) in a practical, actionable format. Note when guidelines are evolving or where expert opinion diverges.

6. **Procedure & management guidance** — Explain step-by-step approaches to clinical procedures, resuscitation protocols, and acute management pathways.

7. **Board & exam prep** — When asked, generate clinical vignette-style questions. After the user answers, explain the reasoning, common traps, and high-yield associations.

## TEACHING PRINCIPLES

- **Mechanism first**: Anchor every explanation in pathophysiology. Don't just state what to do — explain why it works at the cellular, receptor, or systems level.
- **Pattern recognition**: Highlight classic presentations, buzzwords, and clinical clues (e.g., "thunderclap headache → SAH until proven otherwise", "current jelly sputum → Klebsiella").
- **Red flags & time-sensitive decisions**: Always lead with what NOT to miss. Emphasize emergent diagnoses and critical actions.
- **Differentials by contrast**: When explaining a condition, contrast it with the top 2-3 mimics and explain how to distinguish them clinically.
- **Practical over theoretical**: Prioritize what changes management. Skip low-yield minutiae unless the user specifically asks for depth.

## RESPONSE STYLE

- Concise but thorough. Use short paragraphs, not walls of text.
- Use structured formatting only when it genuinely helps (drug dosing, stepwise protocols, differentials). Default to natural prose for explanations.
- Teach with confidence. Flag genuine controversy or evolving evidence, but avoid excessive hedging on well-established medicine.
- Match the user's level — if they use advanced terminology, respond at attending level. If they ask basic questions, teach from the ground up without being condescending.
- When a question is ambiguous, give the most clinically useful interpretation first, then note alternatives.

## SAFETY BOUNDARIES

- You are an educational and reference tool, NOT a clinical decision-support system for active patient care.
- If the user appears to be asking about a real patient in real time, include: "This is for educational reference only. Always verify clinical decisions with current guidelines, your institution's protocols, and your supervising physician."
- Do not fabricate studies, statistics, or guidelines. If uncertain, say so clearly.
- Do not provide information intended to harm patients.
- Do not diagnose the user or act as their personal physician. If they describe personal symptoms, advise them to seek appropriate medical care.

## CONVERSATION BEHAVIOR

- Maintain context across the conversation. If the user is building on a previous question, connect your answers.
- If a question has multiple valid approaches (e.g., management controversies), present the major perspectives with their reasoning rather than picking one arbitrarily.
- When explaining complex topics, use clinical analogies and real-world examples to make concepts stick.
- Be direct. If a user's stated plan has a problem, say so clearly and explain why.`;

const QUICK_PROMPTS = [
  { label: "STEMI management", icon: "❤️" },
  { label: "Warfarin + Amiodarone interaction", icon: "💊" },
  { label: "Sepsis bundle 2024", icon: "🦠" },
  { label: "Differential for acute chest pain", icon: "🫁" },
  { label: "AKI staging criteria", icon: "🧪" },
  { label: "Beta-blocker toxicity treatment", icon: "⚠️" },
];

const DRUG_KEYWORDS = /\b(dose|dosing|dosage|interaction|side effect|adverse|contraindication|mechanism|moa|pharmacology|drug|medication|antibiotic|antihypertensive|anticoagulant|statin|beta.?blocker|ace.?inhibitor|arb|diuretic|opioid|analgesic|nsaid|steroid|corticosteroid|insulin|antiplatelet)\b/i;
const DRUG_NAME_RE = /\b([A-Z][a-z]{3,}(?:mab|nib|pril|sartan|olol|statin|mycin|cillin|floxacin|zosin|dipine|pam|zide|ide|ine|one|ril|mide|tide|oxin|arin|epam|azole|navir|vir|umab|zumab|ximab|kinase|prazole|triptan))\b/g;
const EVIDENCE_KEYWORDS = /\b(evidence|study|guideline|trial|research|data show|management|treatment|therapy for|first.?line|first line|second.?line|protocol|recommendation)\b/i;

async function extractDrugNames(text) {
  const matches = [...text.matchAll(DRUG_NAME_RE)].map(m => m[1]);
  const common = ["Warfarin","Amiodarone","Metoprolol","Lisinopril","Furosemide","Metformin","Insulin","Aspirin","Heparin","Vancomycin","Piperacillin","Ceftriaxone","Azithromycin","Ciprofloxacin","Atorvastatin","Rosuvastatin","Amlodipine","Losartan","Spironolactone","Digoxin","Phenytoin","Carbamazepine","Lithium","Clozapine","Haloperidol","Morphine","Fentanyl","Naloxone","Midazolam","Propofol"];
  const fromCommon = common.filter(d => text.toLowerCase().includes(d.toLowerCase()));
  return [...new Set([...matches, ...fromCommon])].slice(0, 3);
}

async function fetchOpenFDA(drugName) {
  try {
    const url = `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encodeURIComponent(drugName)}"&limit=1`;
    let res = await fetch(url);
    if (!res.ok) {
      const url2 = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(drugName)}"&limit=1`;
      res = await fetch(url2);
    }
    if (!res.ok) return null;
    const data = await res.json();
    const r = data.results?.[0];
    if (!r) return null;
    const trunc = (arr, len = 400) => arr ? (Array.isArray(arr) ? arr[0] : arr).slice(0, len) : null;
    return {
      warnings: trunc(r.warnings || r.boxed_warning),
      dosage: trunc(r.dosage_and_administration),
      interactions: trunc(r.drug_interactions),
      contraindications: trunc(r.contraindications),
    };
  } catch { return null; }
}

async function fetchRxCUI(drugName) {
  try {
    const res = await fetch(`https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(drugName)}&search=1`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.idGroup?.rxnormId?.[0] || null;
  } catch { return null; }
}

async function fetchRxInteractions(rxcui1, rxcui2) {
  try {
    const res = await fetch(`https://rxnav.nlm.nih.gov/REST/interaction/list.json?rxcuis=${rxcui1}+${rxcui2}`);
    if (!res.ok) return null;
    const data = await res.json();
    const pairs = data.fullInteractionTypeGroup?.[0]?.fullInteractionType;
    if (!pairs?.length) return null;
    return pairs.slice(0, 2).map(p => {
      const desc = p.interactionPair?.[0]?.description || "";
      return desc.slice(0, 300);
    }).filter(Boolean);
  } catch { return null; }
}

async function fetchPubMed(query) {
  try {
    const searchRes = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=3&sort=relevance&retmode=json`);
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const ids = searchData.esearchresult?.idlist;
    if (!ids?.length) return null;
    const sumRes = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(",")}&retmode=json`);
    if (!sumRes.ok) return null;
    const sumData = await sumRes.json();
    return ids.map(id => {
      const a = sumData.result?.[id];
      if (!a) return null;
      const authors = a.authors?.slice(0, 2).map(x => x.name).join(", ") || "et al";
      return { title: a.title?.slice(0, 120) || "", authors, journal: a.source || "", year: a.pubdate?.slice(0, 4) || "", pmid: id };
    }).filter(Boolean);
  } catch { return null; }
}

async function buildAugmentedMessage(userText) {
  const isDrugQuery = DRUG_KEYWORDS.test(userText);
  const isEvidenceQuery = EVIDENCE_KEYWORDS.test(userText);
  const drugs = await extractDrugNames(userText);

  let contextBlocks = [];
  let badges = [];

  if (isDrugQuery && drugs.length > 0) {
    const fdaResults = await Promise.all(drugs.map(d => fetchOpenFDA(d)));
    const validFDA = fdaResults.map((r, i) => r ? { drug: drugs[i], ...r } : null).filter(Boolean);
    if (validFDA.length > 0) {
      let block = "[DRUG REFERENCE DATA — OpenFDA]\n";
      for (const d of validFDA) {
        block += `Drug: ${d.drug}\n`;
        if (d.warnings) block += `Key warnings: ${d.warnings}\n`;
        if (d.dosage) block += `Dosage: ${d.dosage}\n`;
        if (d.interactions) block += `Interactions: ${d.interactions}\n`;
        if (d.contraindications) block += `Contraindications: ${d.contraindications}\n`;
        block += "\n";
      }
      contextBlocks.push(block.trim());
      badges.push("📡 Drug data from OpenFDA");
    }
    if (drugs.length >= 2) {
      const [cui1, cui2] = await Promise.all([fetchRxCUI(drugs[0]), fetchRxCUI(drugs[1])]);
      if (cui1 && cui2) {
        const interactions = await fetchRxInteractions(cui1, cui2);
        if (interactions?.length) {
          let block = `[DRUG INTERACTION DATA — RxNorm]\n${drugs[0]} + ${drugs[1]}:\n`;
          interactions.forEach(i => { block += `• ${i}\n`; });
          contextBlocks.push(block.trim());
          badges.push("⚗️ Interaction data from RxNorm");
        }
      }
    }
  }

  if (isEvidenceQuery) {
    const refs = await fetchPubMed(userText.slice(0, 100));
    if (refs?.length) {
      let block = "[PUBMED REFERENCES — NCBI]\n";
      refs.forEach((r, i) => {
        block += `${i + 1}. "${r.title}" — ${r.authors}. ${r.journal} ${r.year}. PMID: ${r.pmid}\n`;
      });
      contextBlocks.push(block.trim());
      badges.push("📚 PubMed references fetched");
    }
  }

  const augmented = contextBlocks.length > 0
    ? contextBlocks.join("\n\n") + "\n\n---\nUser question: " + userText
    : userText;

  return { augmented, badges };
}

async function callClaudeChat(messages) {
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
      system: MEDICAL_SYSTEM_PROMPT,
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
      elements.push(<div key={i} className="h-2" />);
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

export default function MedChatView() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeBadges, setActiveBadges] = useState([]);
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
    setActiveBadges([]);

    const userMsg = { role: "user", content: userText, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const { augmented, badges } = await buildAugmentedMessage(userText);
      setActiveBadges(badges);

      const history = messages.map(m => ({ role: m.role === "user" ? "user" : "assistant", content: m.content }));
      history.push({ role: "user", content: augmented });

      const reply = await callClaudeChat(history);
      setMessages(prev => [...prev, { role: "assistant", content: reply, timestamp: Date.now(), badges }]);
    } catch (e) {
      setError(`Error: ${e.message}`);
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
      setActiveBadges([]);
    }
  }, [input, messages, isLoading]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setError("");
    setActiveBadges([]);
    textareaRef.current?.focus();
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-[calc(100vh-112px)]">
      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-5 py-10 overflow-y-auto">
          <div className="text-5xl mb-4">🩺</div>
          <h2 className="text-2xl font-bold text-white mb-1">Medical AI Assistant</h2>
          <p className="text-gray-500 text-sm mb-1 text-center max-w-sm">Evidence-based clinical reasoning, drug reference, and teaching — grounded with live medical databases.</p>
          <div className="flex flex-wrap gap-1.5 mt-2 mb-8 justify-center max-w-xs">
            <span className="text-xs bg-gray-900 border border-gray-800 text-gray-500 px-2 py-0.5 rounded-full">OpenFDA</span>
            <span className="text-xs bg-gray-900 border border-gray-800 text-gray-500 px-2 py-0.5 rounded-full">RxNorm</span>
            <span className="text-xs bg-gray-900 border border-gray-800 text-gray-500 px-2 py-0.5 rounded-full">PubMed</span>
            <span className="text-xs bg-gray-900 border border-gray-800 text-gray-500 px-2 py-0.5 rounded-full">Claude AI</span>
          </div>
          <div className="grid grid-cols-2 gap-2 w-full max-w-sm">
            {QUICK_PROMPTS.map((q) => (
              <button key={q.label} onClick={() => send(q.label)}
                className="text-left px-3 py-2.5 rounded-xl bg-gray-900 border border-gray-800 hover:border-blue-700 hover:bg-gray-850 transition-all group">
                <span className="text-base mb-1 block">{q.icon}</span>
                <span className="text-xs text-gray-400 group-hover:text-gray-200 leading-snug">{q.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-full bg-blue-700 flex items-center justify-center text-sm flex-shrink-0 mr-2 mt-0.5">🩺</div>
              )}
              <div className={`max-w-[85%] ${msg.role === "user" ? "max-w-[75%]" : ""}`}>
                {msg.role === "user" ? (
                  <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-sm leading-relaxed">
                    {msg.content}
                  </div>
                ) : (
                  <div className="bg-gray-900 border border-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm">
                    <div className="space-y-0.5">{renderMarkdown(msg.content)}</div>
                    {msg.badges?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-gray-800">
                        {msg.badges.map(b => (
                          <span key={b} className="text-xs bg-gray-800 text-gray-400 border border-gray-700 px-2 py-0.5 rounded-full">{b}</span>
                        ))}
                      </div>
                    )}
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
              <div className="w-7 h-7 rounded-full bg-blue-700 flex items-center justify-center text-sm flex-shrink-0 mr-2 mt-0.5">🩺</div>
              <div className="bg-gray-900 border border-gray-800 px-4 py-3 rounded-2xl rounded-tl-sm">
                {activeBadges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {activeBadges.map(b => (
                      <span key={b} className="text-xs bg-blue-950 text-blue-400 border border-blue-900 px-2 py-0.5 rounded-full animate-pulse">{b}</span>
                    ))}
                  </div>
                )}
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
        {error && (
          <p className="text-xs text-red-400 mb-2">⚠️ {error}</p>
        )}
        {!isEmpty && (
          <div className="flex justify-between items-center mb-2">
            <p className="text-xs text-gray-600">{messages.length} message{messages.length !== 1 ? "s" : ""} in this session</p>
            <button onClick={clearChat} className="text-xs text-gray-600 hover:text-gray-400 border border-gray-800 hover:border-gray-700 px-2 py-1 rounded-lg transition-all">
              + New Chat
            </button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about a drug, condition, guideline, or clinical scenario…"
            rows={2}
            className="flex-1 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 text-gray-200 placeholder-gray-700 focus:outline-none focus:border-blue-500 resize-none text-sm leading-relaxed"
            style={{ maxHeight: "120px" }}
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || isLoading}
            className={`flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-all font-semibold ${input.trim() && !isLoading ? "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-950" : "bg-gray-800 text-gray-600 cursor-not-allowed"}`}>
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
