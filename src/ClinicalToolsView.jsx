import { useState } from "react";

const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

async function callClaude(userMsg, systemPrompt, maxTokens = 2048) {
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
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: userMsg }],
    }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.content?.[0]?.text || "";
}

const DDX_PROMPT = `You are an expert Internal Medicine clinician. Given the patient presentation, generate a ranked differential diagnosis with teaching content for each entry.

Return ONLY a valid JSON array (no markdown, no explanation) with 6-8 entries, each containing ALL of the following fields:
{
  "rank": 1,
  "diagnosis": "Name",
  "probability": "High/Moderate/Low",
  "supporting": "Key features supporting this diagnosis",
  "against": "Key features arguing against or distinguishing from others",
  "nextStep": "Single best next diagnostic test or action",
  "pathophysiology": "2-3 sentences explaining the disease mechanism at a resident level — anchor in cellular/physiological concepts",
  "classicPresentation": "The textbook presentation including classic symptoms, signs, demographics, and buzzwords",
  "clinicalPearl": "One high-yield, clinically actionable teaching point that changes management or helps distinguish from mimics — not just trivia",
  "complications": "1-2 serious acute complications to monitor for in this patient, with brief context on why they occur"
}

Rules for teaching fields:
- pathophysiology: resident level, not layman. Explain the mechanism, not just the name.
- classicPresentation: include classic buzzwords (e.g., "worst headache of life", "tearing chest pain radiating to back")
- clinicalPearl: must be practical and directly useful at bedside. Prefer pearls that change workup or management.
- complications: focus on acute and life-threatening. Keep to 2 sentences max.
- All teaching fields: 2-4 sentences max each. Concise but substantive.`;

const DRUG_PROMPT = `You are a clinical pharmacist and Internal Medicine specialist. Analyze the given drug list for interactions.

Return ONLY a valid JSON object (no markdown):
{
  "interactions": [
    {
      "drugs": ["Drug A", "Drug B"],
      "severity": "Major|Moderate|Minor",
      "mechanism": "Brief mechanism",
      "effect": "Clinical effect",
      "recommendation": "What to do"
    }
  ],
  "summary": "One-sentence overall safety summary"
}
If no interactions found, return {"interactions":[],"summary":"No significant interactions detected between the listed medications."}`;

const RENAL_PROMPT = `You are a nephrology-trained Internal Medicine specialist. Given a drug and eGFR, provide evidence-based renal dose adjustment.

Return ONLY a valid JSON object (no markdown):
{
  "drug": "Drug name",
  "egfr": number,
  "standardDose": "Standard dose in normal renal function",
  "adjustedDose": "Recommended adjusted dose at this eGFR",
  "interval": "Dosing interval adjustment if needed",
  "monitoring": "Key monitoring parameters",
  "dialysis": "Supplemental dose needed after hemodialysis (if applicable)",
  "avoidBelow": "eGFR threshold to avoid drug entirely (or 'No absolute threshold')",
  "notes": "Any important clinical notes or alternatives"
}`;

const SEVERITY_COLOR = {
  Major: { bg: "bg-red-950", border: "border-red-800", text: "text-red-300", badge: "bg-red-900 text-red-200" },
  Moderate: { bg: "bg-yellow-950", border: "border-yellow-800", text: "text-yellow-300", badge: "bg-yellow-900 text-yellow-200" },
  Minor: { bg: "bg-gray-900", border: "border-gray-700", text: "text-gray-300", badge: "bg-gray-800 text-gray-300" },
};

const RANK_STYLE = [
  "border-l-4 border-green-600",
  "border-l-4 border-blue-600",
  "border-l-4 border-blue-500",
  "border-l-4 border-gray-600",
  "border-l-4 border-gray-600",
  "border-l-4 border-gray-600",
  "border-l-4 border-gray-600",
  "border-l-4 border-gray-600",
];

const PROB_BADGE = {
  High: "bg-green-900 text-green-300",
  Moderate: "bg-blue-900 text-blue-300",
  Low: "bg-gray-800 text-gray-400",
};

function Spinner() {
  return (
    <div className="flex justify-center py-10">
      <div className="relative w-10 h-10">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800" />
        <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
      </div>
    </div>
  );
}

function ErrorBanner({ msg }) {
  if (!msg) return null;
  return (
    <div className="bg-red-950 border border-red-800 text-red-300 rounded-xl px-4 py-3 text-sm mt-4">
      ⚠ {msg}
    </div>
  );
}

function DdxTab() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState({});

  const toggleExpand = (i) => setExpanded(prev => ({ ...prev, [i]: !prev[i] }));

  const run = async () => {
    if (!input.trim()) return;
    setLoading(true); setError(""); setResults(null); setExpanded({});
    try {
      const raw = await callClaude(input, DDX_PROMPT, 3500);
      const json = raw.replace(/```json|```/gi, "").trim();
      const parsed = JSON.parse(json);
      setResults(Array.isArray(parsed) ? parsed : parsed.differentials || []);
    } catch (e) {
      setError("Failed to generate differential. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const hasTeaching = (dx) => dx.pathophysiology || dx.classicPresentation || dx.clinicalPearl || dx.complications;

  return (
    <div>
      <p className="text-gray-400 text-sm mb-4 leading-relaxed">
        Describe the patient — symptoms, duration, exam findings, key labs or vitals. The more detail you provide, the better the differential.
      </p>
      <textarea
        className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 resize-none focus:outline-none focus:border-blue-600 transition-colors"
        rows={6}
        placeholder="e.g. 58M with DM and HTN presents with 3 days of progressive dyspnea, orthopnea, bilateral leg swelling. O2 sat 91% on RA. BNP 1200. Bilateral crackles on exam. CXR shows pulmonary vascular congestion..."
        value={input}
        onChange={e => setInput(e.target.value)}
      />
      <button
        onClick={run}
        disabled={loading || !input.trim()}
        className="mt-3 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors flex items-center gap-2"
      >
        {loading ? (
          <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Generating...</>
        ) : (
          <><svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>Generate Differential</>
        )}
      </button>
      <ErrorBanner msg={error} />
      {loading && <Spinner />}
      {results && results.length > 0 && (
        <div className="mt-6 space-y-3">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Ranked Differential ({results.length})</div>
          {results.map((dx, i) => (
            <div key={i} className={`bg-gray-900 rounded-xl p-4 ${RANK_STYLE[i] || RANK_STYLE[7]}`}>
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <span className="text-lg font-bold text-white">#{dx.rank || i + 1}</span>
                <span className="font-bold text-white text-base">{dx.diagnosis}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${PROB_BADGE[dx.probability] || PROB_BADGE.Low}`}>{dx.probability}</span>
              </div>
              <div className="space-y-1.5 text-sm">
                <div><span className="text-green-400 font-medium">Supporting: </span><span className="text-gray-300">{dx.supporting}</span></div>
                {dx.against && <div><span className="text-yellow-400 font-medium">Distinguishing: </span><span className="text-gray-300">{dx.against}</span></div>}
                <div><span className="text-blue-400 font-medium">Next step: </span><span className="text-gray-300">{dx.nextStep}</span></div>
              </div>

              {hasTeaching(dx) && (
                <button
                  onClick={() => toggleExpand(i)}
                  className="mt-3 flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-medium transition-colors"
                >
                  <span>{expanded[i] ? "▲ Hide" : "▼ Learn More"}</span>
                </button>
              )}

              <div className={`overflow-hidden transition-all duration-300 ease-in-out ${expanded[i] ? "max-h-[700px] opacity-100 mt-3" : "max-h-0 opacity-0"}`}>
                <div className="border-l-2 border-blue-600 pl-3 bg-gray-950 rounded-r-xl py-3 space-y-3">
                  {dx.pathophysiology && (
                    <div>
                      <p className="text-xs font-bold text-blue-400 uppercase tracking-wide mb-1">Pathophysiology</p>
                      <p className="text-sm text-gray-300 leading-relaxed">{dx.pathophysiology}</p>
                    </div>
                  )}
                  {dx.classicPresentation && (
                    <div>
                      <p className="text-xs font-bold text-purple-400 uppercase tracking-wide mb-1">Classic Presentation</p>
                      <p className="text-sm text-gray-300 leading-relaxed">{dx.classicPresentation}</p>
                    </div>
                  )}
                  {dx.clinicalPearl && (
                    <div className="bg-yellow-950/50 border border-yellow-800/50 rounded-lg px-3 py-2.5">
                      <p className="text-xs font-bold text-yellow-400 uppercase tracking-wide mb-1">💡 Clinical Pearl</p>
                      <p className="text-sm text-yellow-100 leading-relaxed">{dx.clinicalPearl}</p>
                    </div>
                  )}
                  {dx.complications && (
                    <div>
                      <p className="text-xs font-bold text-red-400 uppercase tracking-wide mb-1">⚠️ Must-Know Complications</p>
                      <p className="text-sm text-gray-300 leading-relaxed">{dx.complications}</p>
                    </div>
                  )}
                  <div className="pt-2 border-t border-gray-800">
                    <p className="text-xs text-gray-600 mb-2 uppercase tracking-wide font-semibold">References</p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`https://www.uptodate.com/contents/search?search=${encodeURIComponent(dx.diagnosis)}`}
                        target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-green-950 border border-green-800 text-green-300 rounded-lg text-xs font-medium hover:bg-green-900 transition-colors"
                      >
                        🟢 UpToDate
                      </a>
                      <a
                        href={`https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(dx.diagnosis)}`}
                        target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-950 border border-blue-800 text-blue-300 rounded-lg text-xs font-medium hover:bg-blue-900 transition-colors"
                      >
                        🔵 PubMed
                      </a>
                      <a
                        href={`https://wikem.org/wiki/${dx.diagnosis.replace(/ /g, "_")}`}
                        target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-950 border border-orange-800 text-orange-300 rounded-lg text-xs font-medium hover:bg-orange-900 transition-colors"
                      >
                        🟠 WikiEM
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DrugTab() {
  const [drugs, setDrugs] = useState(["", ""]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  const setDrug = (i, v) => setDrugs(prev => prev.map((d, idx) => idx === i ? v : d));
  const addDrug = () => { if (drugs.length < 6) setDrugs(prev => [...prev, ""]); };
  const removeDrug = (i) => setDrugs(prev => prev.filter((_, idx) => idx !== i));

  const activeDrugs = drugs.filter(d => d.trim());

  const run = async () => {
    if (activeDrugs.length < 2) return;
    setLoading(true); setError(""); setResults(null);
    try {
      const raw = await callClaude(`Check interactions between these drugs: ${activeDrugs.join(", ")}`, DRUG_PROMPT);
      const json = raw.replace(/```json|```/gi, "").trim();
      setResults(JSON.parse(json));
    } catch (e) {
      setError("Failed to check interactions. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const grouped = results ? {
    Major: results.interactions.filter(i => i.severity === "Major"),
    Moderate: results.interactions.filter(i => i.severity === "Moderate"),
    Minor: results.interactions.filter(i => i.severity === "Minor"),
  } : null;

  return (
    <div>
      <p className="text-gray-400 text-sm mb-4 leading-relaxed">
        Enter 2–6 drug names. Include dose/route for more accurate results (e.g. "Warfarin 5mg PO").
      </p>
      <div className="space-y-2 mb-3">
        {drugs.map((d, i) => (
          <div key={i} className="flex gap-2">
            <input
              className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
              placeholder={`Drug ${i + 1} (e.g. Warfarin, Amiodarone)`}
              value={d}
              onChange={e => setDrug(i, e.target.value)}
            />
            {drugs.length > 2 && (
              <button onClick={() => removeDrug(i)} className="px-3 py-2 text-gray-500 hover:text-red-400 transition-colors">
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-3">
        {drugs.length < 6 && (
          <button onClick={addDrug} className="text-sm text-blue-400 hover:text-blue-300 flex items-center gap-1.5 transition-colors">
            <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add Drug
          </button>
        )}
        <button
          onClick={run}
          disabled={loading || activeDrugs.length < 2}
          className="ml-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors flex items-center gap-2"
        >
          {loading ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Checking...</>
          ) : (
            <><svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>Check Interactions</>
          )}
        </button>
      </div>
      <ErrorBanner msg={error} />
      {loading && <Spinner />}
      {results && (
        <div className="mt-6">
          {results.interactions.length === 0 ? (
            <div className="bg-green-950 border border-green-800 text-green-300 rounded-xl px-5 py-4 text-sm font-medium flex items-center gap-3">
              <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
              {results.summary}
            </div>
          ) : (
            <>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">{results.interactions.length} interaction{results.interactions.length !== 1 ? "s" : ""} found</div>
              {["Major", "Moderate", "Minor"].map(sev => {
                const items = grouped[sev];
                if (!items.length) return null;
                const c = SEVERITY_COLOR[sev];
                return (
                  <div key={sev} className="mb-4">
                    <div className={`text-xs font-bold uppercase tracking-wider mb-2 ${c.text}`}>{sev}</div>
                    {items.map((item, i) => (
                      <div key={i} className={`${c.bg} border ${c.border} rounded-xl p-4 mb-2`}>
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${c.badge}`}>{sev}</span>
                          <span className="font-semibold text-white text-sm">{item.drugs.join(" + ")}</span>
                        </div>
                        <div className="space-y-1 text-sm">
                          <div><span className={`font-medium ${c.text}`}>Effect: </span><span className="text-gray-300">{item.effect}</span></div>
                          <div><span className={`font-medium ${c.text}`}>Mechanism: </span><span className="text-gray-300">{item.mechanism}</span></div>
                          <div><span className={`font-medium ${c.text}`}>Action: </span><span className="text-gray-300">{item.recommendation}</span></div>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
              {results.summary && (
                <div className="text-xs text-gray-500 mt-2 italic">{results.summary}</div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function RenalTab() {
  const [drug, setDrug] = useState("");
  const [egfr, setEgfr] = useState(45);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    if (!drug.trim()) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const raw = await callClaude(`Drug: ${drug.trim()}\neGFR: ${egfr} mL/min/1.73m²`, RENAL_PROMPT);
      const json = raw.replace(/```json|```/gi, "").trim();
      setResult(JSON.parse(json));
    } catch (e) {
      setError("Failed to calculate dose. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const egfrColor = egfr >= 60 ? "text-green-400" : egfr >= 30 ? "text-yellow-400" : egfr >= 15 ? "text-orange-400" : "text-red-400";
  const egfrLabel = egfr >= 60 ? "Normal / Mildly reduced" : egfr >= 30 ? "Moderately reduced (CKD 3)" : egfr >= 15 ? "Severely reduced (CKD 4)" : "Kidney failure (CKD 5)";

  return (
    <div>
      <p className="text-gray-400 text-sm mb-4 leading-relaxed">
        Enter a drug name and the patient's eGFR to get the renally-adjusted dose per current guidelines.
      </p>
      <div className="space-y-4 mb-4">
        <div>
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Drug Name</label>
          <input
            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-blue-600 transition-colors"
            placeholder="e.g. Vancomycin, Metformin, Enoxaparin"
            value={drug}
            onChange={e => setDrug(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") run(); }}
          />
        </div>
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">eGFR</label>
            <div className="flex items-center gap-2">
              <span className={`text-lg font-bold ${egfrColor}`}>{egfr}</span>
              <span className="text-xs text-gray-500">mL/min/1.73m²</span>
            </div>
          </div>
          <input
            type="range" min="0" max="120" step="1"
            value={egfr}
            onChange={e => setEgfr(parseInt(e.target.value))}
            className="w-full h-2 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between text-xs text-gray-600 mt-1">
            <span>0</span><span>15</span><span>30</span><span>60</span><span>90</span><span>120</span>
          </div>
          <div className={`text-xs font-medium mt-1 ${egfrColor}`}>{egfrLabel}</div>
          <div className="flex gap-2 mt-2">
            <input
              type="number" min="0" max="120"
              value={egfr}
              onChange={e => setEgfr(Math.max(0, Math.min(120, parseInt(e.target.value) || 0)))}
              className="w-24 bg-gray-900 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-600"
            />
            <span className="text-xs text-gray-500 self-center">or type exact value</span>
          </div>
        </div>
      </div>
      <button
        onClick={run}
        disabled={loading || !drug.trim()}
        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors flex items-center gap-2"
      >
        {loading ? (
          <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Calculating...</>
        ) : (
          <><svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 3h6M12 3v7l5 8H7l5-8V3z"/></svg>Calculate Dose</>
        )}
      </button>
      <ErrorBanner msg={error} />
      {loading && <Spinner />}
      {result && (
        <div className="mt-6 bg-gray-900 border border-gray-700 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-gray-800">
            <span className="font-bold text-white text-lg">{result.drug}</span>
            <span className={`text-sm font-bold ${egfrColor}`}>eGFR {result.egfr ?? egfr}</span>
          </div>
          <div className="grid gap-3">
            {[
              { label: "Standard Dose", value: result.standardDose, color: "text-gray-300" },
              { label: "Adjusted Dose", value: result.adjustedDose, color: "text-blue-300", bold: true },
              { label: "Interval Adjustment", value: result.interval, color: "text-gray-300" },
              { label: "Avoid Below eGFR", value: result.avoidBelow, color: "text-orange-300" },
              { label: "Monitoring", value: result.monitoring, color: "text-yellow-300" },
              { label: "After Hemodialysis", value: result.dialysis, color: "text-gray-300" },
              { label: "Clinical Notes", value: result.notes, color: "text-gray-400" },
            ].map(row => row.value ? (
              <div key={row.label} className="flex gap-3">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider w-40 shrink-0 pt-0.5">{row.label}</span>
                <span className={`text-sm ${row.color} ${row.bold ? "font-semibold" : ""} flex-1`}>{row.value}</span>
              </div>
            ) : null)}
          </div>
          <p className="text-xs text-gray-600 mt-4 border-t border-gray-800 pt-3">AI-generated guidance — always verify against current clinical resources and local formulary.</p>
        </div>
      )}
    </div>
  );
}

const TOOL_TABS = [
  { id: "ddx", label: "🩺 Differential Dx", desc: "Ranked differential from symptoms & labs" },
  { id: "drug", label: "💊 Drug Interactions", desc: "Check interactions between multiple drugs" },
  { id: "renal", label: "⚗️ Renal Dose", desc: "Adjust drug dose for eGFR" },
];

export default function ClinicalToolsView() {
  const [tab, setTab] = useState("ddx");

  return (
    <div className="max-w-2xl mx-auto px-5 py-8">
      <h2 className="text-2xl font-bold text-white mb-1">Clinical Tools</h2>
      <p className="text-gray-500 text-sm mb-6">AI-powered decision support for Internal Medicine</p>

      <div className="grid grid-cols-3 gap-2 mb-6">
        {TOOL_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-xl p-3 text-left border transition-all ${
              tab === t.id
                ? "bg-blue-950 border-blue-700 text-white"
                : "bg-gray-900 border-gray-800 text-gray-400 hover:border-gray-700 hover:text-gray-300"
            }`}
          >
            <div className="text-sm font-semibold leading-tight">{t.label}</div>
            <div className="text-xs text-gray-500 mt-1 leading-tight hidden sm:block">{t.desc}</div>
          </button>
        ))}
      </div>

      <div className="bg-gray-950 border border-gray-800 rounded-2xl p-5">
        {tab === "ddx" && <DdxTab />}
        {tab === "drug" && <DrugTab />}
        {tab === "renal" && <RenalTab />}
      </div>
    </div>
  );
}
