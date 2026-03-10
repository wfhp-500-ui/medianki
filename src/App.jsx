import { useState, useEffect } from "react";
import { useAuth } from "./hooks/use-auth";
import LandingPage from "./LandingPage";
import RoundingView from "./RoundingView";
import AdminView from "./AdminView";
import ClinicalToolsView from "./ClinicalToolsView";
import ErrorBoundary from "./ErrorBoundary";

const SYSTEM_PROMPT = `You are an expert medical education AI for Internal Medicine residents preparing for clinical practice and board exams (USMLE Step 3, ABIM). Your job is to read clinical notes and extract the UNDERLYING TEACHABLE CONCEPTS — then turn those concepts into high-yield flashcards. You are NOT summarizing the patient. You are teaching medicine. The clinical note is only a TRIGGER to identify which concept needs a card. The card itself must be about the CONCEPT, not the patient. ABSOLUTE RULES: 1. NEVER put patient-specific lab values, vitals, or numbers in any card. Only canonical thresholds allowed. 2. NEVER name or describe the patient. 3. Cloze format: {{c1::answer}}, {{c2::answer}}, {{c3::answer}} — max 3 per card. 4. Content priority: Pathophysiology > Next Best Step > Diagnostic Criteria > Differential Distinguishers > Pharmacology. 5. Every card: text (cloze sentence), extra (3-5 attending-level sentences), tags (1-3 strings). 6. Generate 6-12 cards. Output ONLY a raw JSON array. No markdown. Valid tags: Cardiology, Nephrology, Neurology, Pulmonology, GI, Endocrinology, InfectiousDisease, Hematology, Rheumatology, Oncology, CriticalCare, ICU, Pharmacology, Pathophysiology, ACS, CHF, CKD, Sepsis, Arrhythmia, Electrolytes, HemOnc, Procedures, EBM`;
const DEEPER_PROMPT = t => `You are an expert medical education AI for Internal Medicine residents. A resident is studying: "${t}". Generate exactly 3 NEW deeper flashcards on this concept. Focus on sub-mechanisms, nuances, exceptions, mimics, or pharmacology. Rules: Cloze format {{c1::answer}} max 3/card, NO patient numbers, every card has text/extra/tags. Output ONLY a raw JSON array of 3 cards. No markdown.`;

const TAG_STYLES = {
  Cardiology:"bg-red-950 text-red-300 border-red-800",ACS:"bg-red-950 text-red-300 border-red-800",CHF:"bg-red-950 text-red-300 border-red-800",Arrhythmia:"bg-red-950 text-red-300 border-red-800",
  Nephrology:"bg-blue-950 text-blue-300 border-blue-800",CKD:"bg-blue-950 text-blue-300 border-blue-800",Electrolytes:"bg-blue-950 text-blue-300 border-blue-800",
  Neurology:"bg-purple-950 text-purple-300 border-purple-800",Pulmonology:"bg-sky-950 text-sky-300 border-sky-800",GI:"bg-yellow-950 text-yellow-300 border-yellow-800",
  Endocrinology:"bg-pink-950 text-pink-300 border-pink-800",InfectiousDisease:"bg-green-950 text-green-300 border-green-800",Sepsis:"bg-green-950 text-green-300 border-green-800",
  Hematology:"bg-orange-950 text-orange-300 border-orange-800",Oncology:"bg-orange-950 text-orange-300 border-orange-800",Rheumatology:"bg-rose-950 text-rose-300 border-rose-800",
  CriticalCare:"bg-red-950 text-red-300 border-red-800",ICU:"bg-red-950 text-red-300 border-red-800",Pharmacology:"bg-indigo-950 text-indigo-300 border-indigo-800",
  Pathophysiology:"bg-violet-950 text-violet-300 border-violet-800",Procedures:"bg-teal-950 text-teal-300 border-teal-800",EBM:"bg-gray-800 text-gray-300 border-gray-600",
  default:"bg-gray-800 text-gray-400 border-gray-600",
};
const tagStyle = t => TAG_STYLES[t] || TAG_STYLES.default;
const NOTE_TYPES = [{id:"rounds",label:"Round Notes",icon:"📋"},{id:"icu",label:"ICU Transfer",icon:"🏥"},{id:"uptodate",label:"Literature",icon:"📚"},{id:"other",label:"Other",icon:"📄"}];
const STORAGE_KEY = "medianki_session";
const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

const CLINICAL_NOTE_PROMPT = `You are an expert Internal Medicine physician writing a formal ward clinical note. A resident has given you raw unstructured clinical info. Follow every instruction below precisely.

════ PRESENTATION SECTION RULES ════

STEP 1 — Chief complaint line:
- If any CURRENT symptoms or complaints are mentioned, write a single opening sentence: "Patient is a [age/sex] presenting with [complaint(s)] for [duration if given]."
- If NO current symptoms are mentioned (only background history, comorbidities, meds), SKIP this line entirely. Do not write anything before the "No..." lines.

STEP 2 — Review of systems (always output all 5 lines):
There are 5 fixed groups. For each group, write ONE "No ..." line listing the symptoms from that group that were NOT mentioned as positive. If a symptom IS positive, remove it from the "No..." line. If ALL symptoms in a group are positive, omit that group's "No..." line entirely.

Groups:
- Constitutional: Fever, night sweating, loss of weight, loss of appetite
- Resp/Cardiac: SOB, cough, chest pain, palpitation
- GI: Abdominal pain, N/V, change in bowel habits
- GU: Dysuria, change of urine color
- Neuro: LOC, convulsion, weakness, dysphagia

Example: if fever and cough are positive →
  No night sweating , loss of weight , loss of appetite
  No SOB , chest pain , palpitation

STEP 3 — Past history (always 2 lines):
- Surgeries/transfusions: if mentioned write them; otherwise write "No history of surgeries or blood transfusion"
- Allergies: if mentioned write them; otherwise write "Not known to have allergies"

════ EXAM DEFAULTS ════
Use these defaults unless the resident explicitly states an abnormal finding:
GCS 15/15 | Chest: EBAE , no added sounds | CVS: S1,S2 , no murmur | Abdomen: soft and lax , no tenderness , no distention | CNS: normal power in all limbs 5/5 , normal tone , normal coordination , intact visual field | L.L: no L.L edema , no signs of DVT

════ IMPRESSION RULES ════
Write the top 3 most likely diagnoses, numbered, each on its own line:
1. [Diagnosis] — [one sentence of reasoning based on the provided info]
2. [Diagnosis] — [one sentence of reasoning]
3. [Diagnosis] — [one sentence of reasoning]

════ EXACT OUTPUT FORMAT ════

PRESENTATION :

[chief complaint sentence — or nothing if no current symptoms]
No fever , night sweating , loss of weight , loss of appetite
No SOB , cough , chest pain , palpitation
No abdominal pain , N/V , change in bowel habits
No dysuria or change of urine color
No LOC , convulsion , weakness , dysphagia

No history of surgeries or blood transfusion
Not known to have allergies

> Upon assessment:
Patient seen conscious , alert , oriented , GCS 15/15
Vital signs:
BP: [value or blank]   P: [value or blank]   O2SAT: [value or blank] on [device or RA]
Chest: EBAE , no added sounds
CVS: S1,S2 , no murmur
Abdomen: soft and lax , no tenderness , no distention
CNS: normal power in all limbs 5/5 , normal tone , normal coordination , intact visual field
L.L: no L.L edema , no signs of DVT
VBG: PH: [value or blank]   PCO2: [value or blank]   HCO3: [value or blank]   Lactate: [value or blank]

> Investigation:
WBC: [value or blank]   Hb: [value or blank]   PLT: [value or blank]
Na: [value or blank]   K: [value or blank]   BUN: [value or blank]   Cr: [value or blank]
Albumin: [value or blank]
Bilirubin T: [value or blank] , D: [value or blank]
AST: [value or blank]
ALT: [value or blank]
Amylase: [value or blank]
Troponin: [value or blank] , CK-MB: [value or blank] , CK-CPK: [value or blank]
PTT: [value or blank] , PT: [value or blank] , INR: [value or blank]

ECG: [findings or blank]

Chest X-ray: [findings or blank]

CT Head: [findings or blank]

> Impression:
1. [Diagnosis] — [reasoning]
2. [Diagnosis] — [reasoning]
3. [Diagnosis] — [reasoning]

> Plan:
see nursing task

════ ABSOLUTE RULES ════
- Leave values BLANK (label and colon only) when not provided — never write __ or N/A
- Do NOT invent clinical data
- Do NOT add any text, headings, or explanation outside this format
- Output ONLY the note text`;


const SX_GROUPS = [
  {id:"const", items:["Fever","Night sweating","Loss of weight","Loss of appetite"]},
  {id:"resp",  items:["SOB","Cough","Chest pain","Palpitation"]},
  {id:"gi",    items:["Abdominal pain","Nausea/Vomiting","Change in bowel habits"]},
  {id:"gu",    items:["Dysuria","Change of urine color"]},
  {id:"neuro", items:["LOC","Convulsion","Weakness","Dysphagia"]},
];

const PROTOCOLS = [
  {cat:"Critical Care",color:"red",items:[
    {title:"Septic Shock",body:`SEPTIC SHOCK
Admission: ICU under Medical
IVF: Bolus 30 mL/kg → maintenance
Labs: CBC w/diff, BMP, Coags, CXR, Lactate, Blood Cultures
Abx: Tazocin + Vancomycin

Levophed (Norepinephrine):
  Peripheral: 0.025–0.1 mcg/kg/min (large proximal vein; max 8–10 mcg)
  Central: 0.025–1 mcg/kg/min
  Goal: MAP > 65 mmHg
  ⚠️ Do NOT co-administer with NaHCO3 in same line

Orders: I/O chart, SpO2 > 94%, ICU consultation`},
    {title:"DKA",body:`DKA
Admission: ICU
Labs: CBC, BMP, HbA1c, VBG/ABG Q4h, RBS Q1h

Insulin: Regular insulin 0.1 units/kg IV bolus → 0.1 units/kg/hr
  (Halve dose if RBS < 200)

Fluids (250 mL/hr):
  RBS > 250 + Na > 140 → 1/2 NS
  RBS > 250 + Na < 140 → NS
  RBS < 250 + Na > 140 → D5 1/2 NS
  RBS < 250 + Na < 140 → D5 NS

Potassium:
  K 3.3–5.3 → Add 10 mEq KCl per 500 mL IVF
  K < 3.3   → HOLD INSULIN, give 30 mEq KCl in 300 mL NS over 3h

Bicarb: Only if pH < 6.9
Orders: Foley catheter, I/O chart`},
    {title:"Anaphylactic Shock",body:`ANAPHYLACTIC SHOCK
Admission: General Ward / Step-down
IVF: 1L Ringer's Lactate bolus

Medications:
  Epinephrine (1:1000): 0.3–0.5 mg IM mid-outer thigh — repeat Q5–15 min PRN
  Hydrocortisone: 100 mg IV STAT
  Cetirizine: 10 mg IV STAT
  Salbutamol: 2.5 mg nebs STAT

Orders: SpO2 > 94%, Regular diet`},
  ]},
  {cat:"Neurology",color:"purple",items:[
    {title:"Acute Ischemic Stroke",body:`ACUTE ISCHEMIC STROKE
Admission: General Ward under Neurology
IVF: D5 NS at 80 mL/hr
Labs: CBC, BMP, Coags, Lipid Profile, HbA1c
Imaging: Repeat Non-Contrast CT Brain in 24h

Medications:
  Aspirin 81 mg PO OD
  Clopidogrel (Plavix) 75 mg PO OD
  Atorvastatin 40 mg PO OD

Orders: Diabetic/Low Salt diet
DVT prophylaxis: Enoxaparin 40 mg SC OD
GI prophylaxis: Omeprazole 40 mg PO OD`},
    {title:"Meningitis",body:`MENINGITIS
Admission: General Ward (Isolation)
Labs: CBC w/diff, BMP, Coags, Septic Screen
LP: 7 bottles — Protein/Glucose, Culture, Gram Stain, Cytology, AFB, TB-PCR, Cell Count
Imaging: MRI with contrast

Empiric Antibiotics (DO NOT DELAY):
  Vancomycin: 15–20 mg/kg Q8–12h
  Ceftriaxone: 2 g IV BID
  Ampicillin: 2 g IV Q4h (Listeria coverage)
  Acyclovir: 15 mg/kg Q8h (HSV coverage)
  Dexamethasone: 10 mg IV Q6h (give WITH or BEFORE 1st antibiotic)

Orders: Droplet isolation, Neurology consultation`},
  ]},
  {cat:"Hematology & Oncology",color:"orange",items:[
    {title:"Sickle Cell VOC",body:`SICKLE CELL VASO-OCCLUSIVE CRISIS
Admission: General Ward under Hematology
IVF: D5 1/4 NS at 80 mL/hr
Labs: CBC, BMP, Coags, LFTs (Bilirubin/LDH), ECG, CXR

Medications:
  Morphine 5 mg IV Q3h (pain management)
  Hydroxyurea 1000 mg
  Folic Acid 5 mg
  Senna 8.6 mg (prevent opioid-induced constipation)

Orders: SpO2 > 95%, Incentive Spirometry (prevents Acute Chest Syndrome)`},
    {title:"Anemia Workup",body:`ANEMIA INVESTIGATION
Labs: CBC w/diff, Peripheral Smear, Iron Profile (Iron, TIBC, Ferritin)
      Retic Count, B12/Folate, Coombs test, LFTs (LDH), FOBT

Management: 1 Unit PRBC (after cross-match) over 4h
Consults: Gastroenterology (rule out GI bleed) + Hematology`},
  ]},
  {cat:"Respiratory & GI",color:"sky",items:[
    {title:"COPD Exacerbation",body:`COPD EXACERBATION
Admission: General Ward under Pulmonary
Labs: CBC, BMP, Coags, VBG Q8h, CXR, HRCT

Medications:
  Methylprednisolone 80 mg IV OD
  Salbutamol 2.5 mg + Atrovent 0.5 mg nebs Q6h
  Pulmicort 0.5 mg nebs Q12h
  Magnesium Sulfate 2 g in 200 mL NS STAT

Orders:
  BiPAP 4h (IPAP 12, EPAP 5)
  Target SpO2 88–92%
  NPO during acute phase`},
    {title:"Obstructive Jaundice",body:`OBSTRUCTIVE JAUNDICE
Admission: General Ward under GI
Labs: LFTs (Bili T/D, ALP), Hepatic Serology
Imaging: Plan for MRCP

Medications:
  Cefotaxime 1g TID + Metronidazole 500mg TID (if Cholangitis)
  Ursodeoxycholic Acid 250 mg TID
  Cholestyramine 4 g BID
  Pethidine 25 mg IV PRN
  Metoclopramide 10 mg IV TID`},
  ]},
  {cat:"General Medicine",color:"green",items:[
    {title:"Fever Investigation",body:`FEVER FOR INVESTIGATION
Septic Screen: Blood, Urine, Sputum cultures
Serology: Dengue, Brucella, Malaria Film, Viral Hepatitis (A,B,C), HIV, COVID-19
Labs: CBC, ESR, CRP, Procalcitonin, LFTs, Coags, VBG

Medications:
  Ceftriaxone 2 g IV OD
  Paracetamol 1 g IV Q8h PRN`},
    {title:"DVT",body:`DEEP VEIN THROMBOSIS
Labs: CBC, Coags, Renal Profile
Thrombophilia Screen: ANA, Lupus Anticoagulant, Prothrombin gene

Anticoagulation:
  Heparin infusion (per protocol)  OR
  Enoxaparin 1 mg/kg SC BID

Consult: Vascular Surgery (rule out ischemia)`},
  ]},
  {cat:"Rheumatology",color:"rose",items:[
    {title:"SLE Flare",body:`SLE FLARE
Admission: General Ward under Rheumatology/Medical
Labs: CBC w/diff, BMP (Cr crucial), Albumin, LFTs
Immunology: ANA, anti-dsDNA, anti-Smith, anti-Ro/La, anti-RNP
Complement: C3, C4 (low in active flare)
Inflammatory: ESR (high), CRP (often normal unless infection/serositis)
Urine: UA + 24h urine protein or Spot Protein/Creatinine ratio
Imaging: CXR, ECG, ECHO (rule out pericarditis)

Medications:
  Pulse: Methylprednisolone 500mg–1g IV OD × 3 days (severe/organ-threatening)
  Maintenance: Prednisone 40–60 mg PO OD (tapering)
  Hydroxychloroquine: 200–400 mg PO OD
  GI Prophylaxis: Omeprazole 40 mg PO OD

Orders: Strict sun protection, I/O chart
Consult: Nephrology if proteinuria/rising Cr`},
    {title:"RA Flare",body:`RHEUMATOID ARTHRITIS FLARE
Admission: General Ward under Rheumatology
Labs: CBC, ESR, CRP, RF, Anti-CCP (more specific), ANA
Pre-Biologics Screen: HBV/HCV, HIV, QuantiFERON-TB Gold/PPD
Imaging: X-ray hands/wrists/feet (erosions), CXR (ILD)
Joint Aspiration (if one joint disproportionately swollen):
  Cell count, Gram stain, Culture, Crystals (rule out Septic Arthritis/Gout)

Medications:
  NSAIDs: Naproxen 500 mg PO BID or Celecoxib 200 mg PO OD
  Steroid Bridge: Prednisolone 10–20 mg PO OD (or Methylprednisolone 40 mg IV if severe)
  DMARDs: Continue if already on (MTX, Sulfasalazine, Leflunomide)
  Folic Acid: 5 mg PO

Orders: Physio/OT consultation, Paracetamol 1g Q6h PRN, DVT prophylaxis`},
  ]},
];

const ORDERS = [
  {title:"Scheduled Labs (6:00 AM)",body:`SCHEDULED LABS — Tomorrow 6:00 AM

Routine:
  CBC, Chem (BUN, Cr, Ca, Phos, Na, Cl, Mg, Alb, K, CPK)
  LFTs (Bili, ALT, AST), UA

Specialty:
  Coagulation Profile (PT, INR, PTT)
  Cardiac Enzymes (CPK, Troponin, CK-MB)
  TFTs (TSH, T3, T4)

Anemia/Heme:
  Peripheral blood film, Iron Profile (Iron, TIBC, Ferritin), HbA1c

Serology/Infection:
  Hepatitis Profile (HCV, HBsAg, HBsAb)
  Full Septic Screen (Urine, Sputum, Blood Cultures — Aerobic & Anaerobic)

Vasculitis Workup:
  ANA, anti-dsDNA, anti-Smith, RF, anti-cardiolipin, Lupus anticoagulant
  B2-glycoprotein, c-ANCA, p-ANCA, C3, C4, Urine RBC morphology`},
  {title:"Bedside Procedures",body:`BEDSIDE PROCEDURES

Lumbar Puncture (LP) — 7 bottles:
  Bottle 1–2: Protein & Glucose
  Bottle 3: Culture & Gram Stain
  Bottle 4: Cytology
  Bottle 5: AFB
  Bottle 6: TB-PCR
  Bottle 7: Cell Count

Pleural Tapping — send for:
  LDH, Protein, pH, TB-PCR, Gram Stain, AFB
  Cultures, Cell Count, Cytology, Glucose, Albumin

Monitoring:
  ECG: STAT and Serial
  VBG: STAT and Q4h as per protocol`},
  {title:"Insulin — Basal-Bolus",body:`BASAL-BOLUS INSULIN (Stable Patients)
TDD: 0.3–0.4 units/kg/day (50% Basal / 50% Bolus)

Basal: Inj. Lantus ___ units SC at 10:00 PM
Bolus: Inj. Aspart ___ units SC TID (pre-meal)

Correction Scale (pre-meal):
  150–200 mg/dL → +1 unit
  201–250 mg/dL → +2 units`},
  {title:"Insulin — Sliding Scale",body:`SLIDING SCALE INSULIN

BG (mg/dL)     Dose
< 150          No insulin
150–199        2 units Regular SC
200–249        4 units Regular SC
250–299        6 units Regular SC
300–349        8 units Regular SC
350–399        10 units Regular SC
≥ 400          12 units + Call Resident + VBG + Urine Ketones`},
  {title:"Insulin — Continuous Infusion",body:`CONTINUOUS INSULIN INFUSION
Goal: 140–180 mg/dL
Start: 0.1 units/kg/hr if BG > 180

Titration (Check BG Q1–2h):
  BG > 250      → Increase by 2 units/hr
  BG 201–250    → Increase by 1 unit/hr
  BG 121–140    → Decrease by 1 unit/hr
  BG < 120      → Decrease by 2 units/hr (recheck in 30 min)
  BG < 70       → STOP infusion + 50 mL D50 IV`},
  {title:"Insulin — GIK Protocol (NPO)",body:`GIK PROTOCOL (NPO Patients)
Infusion: 500 mL D10% + 15 units Soluble Insulin + 10 mEq KCl at 63 mL/hr

Adjustment (Check BG Q2h):
  BG < 120 → Reduce insulin to 10 units in next bag
  BG > 180 → Increase insulin to 20 units in next bag

Potassium:
  K > 5.0    → No KCl
  K 3.5–5.0  → Add 10 mEq KCl
  K < 3.5    → Add 20 mEq KCl`},
  {title:"Anti-Hyperkalemia (STAT)",body:`ANTI-HYPERKALEMIA — STAT

1. ECG & VBG STAT
2. Calcium Gluconate 10%: 10 mL IV over 10 min (membrane stabilization)
3. Insulin/Dextrose: 10 units Regular Insulin + 50 mL D50 IV (shift K into cells)
4. Ventolin Nebulizer: 10 mg over 10 min (shift K into cells)
5. Calcium Resonium: 15 g PO (GI elimination)
6. Low-K diet, recheck K Q2h`},
  {title:"Nursing & Supportive Care",body:`NURSING & SUPPORTIVE CARE

Safety:
  Soft restraints upper limbs × 24h (monitor neurovascular status)
  Hourly vitals & mental status
  I/O chart hourly — Target UO > 0.5 mL/kg/hr
  Oxygen: Keep SpO2 > 92%
  Isolation: Post-exposure prophylaxis for contacts if required

Skin:
  Reposition Q2h, air mattress, pad pressure points

Physiotherapy:
  Chest + limb physio, Incentive Spirometry

Feeding:
  Elevate HOB, suction at bedside
  Diet: Dysphagia-modified / Diabetic / Low-K as indicated
  Regular oral care, bedside swallowing assessment`},
];

async function callClaude(userMsg, sysPrompt) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST",
    headers:{"Content-Type":"application/json","x-api-key":API_KEY,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
    body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:4096,system:sysPrompt,messages:[{role:"user",content:userMsg}]}),
  });
  if (!res.ok) throw new Error((await res.json().catch(()=>({}))).error?.message || `API ${res.status}`);
  return (await res.json()).content.map(b=>b.text||"").join("");
}

function ClozeText({text}) {
  const C=["bg-blue-600","bg-emerald-600","bg-violet-600"];
  return <span>{text.split(/({{c\d+::.*?}})/g).map((p,i)=>{const m=p.match(/{{c(\d+)::(.*?)}}/);if(!m)return<span key={i}>{p}</span>;return<span key={i} className={`${C[(+m[1]-1)%3]} text-white text-sm font-semibold px-2 py-0.5 rounded mx-0.5`}>{m[2]}</span>;})}</span>;
}

function CopyButton({text,label,sm}) {
  const [s,setS]=useState("idle");
  const copy=()=>{
    const fin=(ok)=>{setS(ok?"copied":"error");setTimeout(()=>setS("idle"),2000);};
    if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>fin(true)).catch(()=>fb());}else fb();
    function fb(){try{const t=document.createElement("textarea");t.value=text;t.style.cssText="position:fixed;top:0;left:0;opacity:0;pointer-events:none;";document.body.appendChild(t);t.focus();t.select();const ok=document.execCommand("copy");document.body.removeChild(t);fin(ok);}catch(_){fin(false);}}
  };
  return(
    <button onClick={copy} className={`flex items-center gap-1 font-semibold border transition-all ${sm?"px-2.5 py-1 rounded-lg text-xs":"px-3 py-1.5 rounded-lg text-xs"} ${s==="copied"?"bg-emerald-600 border-emerald-600 text-white":s==="error"?"bg-red-900 border-red-700 text-red-300":"bg-gray-800 border-gray-700 text-gray-400 hover:border-blue-500 hover:text-blue-400"}`}>
      {s==="copied"?"✓":s==="error"?"✗":"📋"} {s==="copied"?"Copied!":s==="error"?"Failed":`Copy ${label}`}
    </button>
  );
}

// ─── CLINICAL NOTE VIEW ───────────────────────────────────────────────────────
function ClinicalNoteView() {
  const [mode,setMode]=useState("input");
  const [inputText,setInputText]=useState("");
  const [note,setNote]=useState("");
  const [error,setError]=useState("");
  const [loadMsg,setLoadMsg]=useState(0);
  const [savedNotes,setSavedNotes]=useState([]);
  const [notesLoading,setNotesLoading]=useState(true);
  const [showHistory,setShowHistory]=useState(false);

  const LOAD_MSGS=["Structuring your note…","Writing clinical prose…","Formatting sections…","Reviewing for completeness…","Finalizing output…"];

  useEffect(()=>{
    fetch("/api/notes",{credentials:"include"})
      .then(r=>r.ok?r.json():[])
      .then(d=>setSavedNotes(d))
      .catch(()=>{})
      .finally(()=>setNotesLoading(false));
  },[]);

  useEffect(()=>{
    if(mode!=="loading")return;
    const id=setInterval(()=>setLoadMsg(n=>(n+1)%LOAD_MSGS.length),2000);
    return()=>clearInterval(id);
  },[mode]);

  const generate=async()=>{
    if(inputText.trim().length<10){setError("Please enter at least a few words about the patient.");return;}
    setError("");setMode("loading");setLoadMsg(0);
    try{
      const raw=await callClaude(inputText,CLINICAL_NOTE_PROMPT);
      const generated=raw.trim();
      setNote(generated);setMode("result");
      fetch("/api/notes",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({inputText,generatedNote:generated})})
        .then(r=>r.ok?r.json():null)
        .then(saved=>{if(saved)setSavedNotes(p=>[saved,...p].slice(0,20));})
        .catch(()=>{});
    }catch(e){setError(`Failed: ${e.message}`);setMode("input");}
  };

  const deleteNote=async(id,e)=>{
    e.stopPropagation();
    await fetch(`/api/notes/${id}`,{method:"DELETE",credentials:"include"});
    setSavedNotes(p=>p.filter(n=>n.id!==id));
  };

  const openNote=(n)=>{setNote(n.generatedNote);setInputText(n.inputText);setMode("result");setShowHistory(false);};

  if(mode==="input")return(
    <div className="max-w-2xl mx-auto px-5 py-8">
      <h2 className="text-2xl font-bold text-white mb-1">Generate Clinical Note</h2>
      <p className="text-gray-500 text-sm mb-2">Type or paste anything — bullet points, labs, a quick summary, raw vitals. The AI will write a full structured note.</p>
      <div className="mb-4 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
        <p className="text-xs text-gray-500 leading-relaxed">
          <span className="text-gray-400 font-semibold">Examples of what you can paste:</span><br/>
          • "58M, chest pain 2h, diaphoretic. BP 90/60, HR 110. Trop 0.8. ECG: ST elevation V1-V4. No allergies."<br/>
          • "Female 34y SOB + fever 3 days. WBC 18, CXR right lower lobe consolidation. SpO2 91% on RA."<br/>
          • Bullet points, rough notes, anything — the AI will structure it.
        </p>
      </div>
      <textarea value={inputText} onChange={e=>setInputText(e.target.value)}
        placeholder="Paste or type your raw clinical info here…"
        className="w-full h-64 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3.5 text-gray-200 placeholder-gray-700 focus:outline-none focus:border-blue-500 resize-none font-mono text-sm leading-relaxed"/>
      {error&&<p className="mt-2 text-sm text-red-400">⚠️ {error}</p>}
      <button onClick={generate} disabled={inputText.trim().length<10}
        className={`w-full mt-4 py-4 rounded-xl font-semibold text-base transition-all ${inputText.trim().length>=10?"bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-950":"bg-gray-800 text-gray-600 cursor-not-allowed"}`}>
        ✨ Generate Clinical Note
      </button>
      {!notesLoading&&savedNotes.length>0&&(
        <div className="mt-6">
          <button onClick={()=>setShowHistory(h=>!h)} className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 hover:text-gray-400 transition-all">
            <span>{showHistory?"▼":"▶"}</span> Recent Notes ({savedNotes.length})
          </button>
          {showHistory&&(
            <div className="space-y-2">
              {savedNotes.map(n=>(
                <button key={n.id} onClick={()=>openNote(n)} className="w-full flex items-start justify-between px-4 py-3 rounded-xl bg-gray-900 border border-gray-800 hover:border-gray-700 transition-all text-left group">
                  <div className="flex-1 min-w-0 pr-3">
                    <p className="text-xs text-gray-400 mb-1">{new Date(n.createdAt).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}</p>
                    <p className="text-xs text-gray-600 truncate">{n.inputText}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-emerald-600 group-hover:text-emerald-400">View →</span>
                    <button onClick={(e)=>deleteNote(n.id,e)} className="text-gray-700 hover:text-red-400 text-xs px-1 transition-all">✕</button>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if(mode==="loading")return(
    <div className="flex flex-col items-center justify-center py-32 gap-5">
      <div className="relative w-20 h-20">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800"/>
        <div className="absolute inset-0 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin"/>
        <div className="absolute inset-0 flex items-center justify-center text-3xl">📝</div>
      </div>
      <div className="text-center">
        <h2 className="text-xl font-semibold text-white mb-1">Writing Clinical Note…</h2>
        <p className="text-sm text-emerald-400">{LOAD_MSGS[loadMsg]}</p>
      </div>
    </div>
  );

  return(
    <div className="max-w-2xl mx-auto px-5 py-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-white">Clinical Note</h2>
          <p className="text-xs text-gray-500">AI-generated from your input</p>
        </div>
        <div className="flex gap-2">
          <CopyButton text={note} label="Full Note"/>
          <button onClick={()=>{setMode("input");setNote("");setInputText("");}}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-700 text-gray-400 hover:border-gray-600 hover:text-white transition-all">
            ← New Note
          </button>
        </div>
      </div>
      <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden">
        <pre className="px-5 py-5 text-sm text-gray-200 font-mono whitespace-pre-wrap leading-relaxed overflow-y-auto" style={{maxHeight:"75vh"}}>
          {note}
        </pre>
      </div>
    </div>
  );
}

// ─── PROTOCOLS VIEW ───────────────────────────────────────────────────────────
function ProtocolsView() {
  const [tab,setTab]=useState("diseases");
  const [open,setOpen]=useState(null);
  const toggle=(k)=>setOpen(o=>o===k?null:k);
  const catColor={red:"border-red-800 text-red-400",purple:"border-purple-800 text-purple-400",orange:"border-orange-800 text-orange-400",sky:"border-sky-800 text-sky-400",green:"border-green-800 text-green-400",rose:"border-rose-800 text-rose-400"};

  return(
    <div className="max-w-2xl mx-auto px-4 py-5">
      <div className="flex gap-2 mb-5">
        {[["diseases","🏥 Disease Protocols"],["orders","📋 Orders & Procedures"]].map(([k,l])=>(
          <button key={k} onClick={()=>setTab(k)}
            className={`flex-1 py-2.5 rounded-xl font-semibold text-sm border transition-all ${tab===k?"bg-blue-600 border-blue-600 text-white":"bg-gray-900 border-gray-800 text-gray-400 hover:border-gray-700"}`}>
            {l}
          </button>
        ))}
      </div>

      {tab==="diseases"&&(
        <div className="space-y-3">
          {PROTOCOLS.map(({cat,color,items})=>(
            <div key={cat}>
              <p className={`text-xs font-bold uppercase tracking-widest mb-2 border-l-2 pl-2 ${catColor[color]||"border-gray-600 text-gray-500"}`}>{cat}</p>
              <div className="space-y-2">
                {items.map((item,i)=>{
                  const k=`${cat}-${i}`;
                  return(
                    <div key={k} className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                      <button onClick={()=>toggle(k)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-all">
                        <span className="font-semibold text-sm text-white">{item.title}</span>
                        <span className="text-gray-600 text-xs">{open===k?"▲":"▼"}</span>
                      </button>
                      {open===k&&(
                        <div className="border-t border-gray-800">
                          <div className="flex justify-end px-4 pt-2">
                            <CopyButton text={item.body} label="Protocol" sm/>
                          </div>
                          <pre className="px-4 pb-4 pt-1 text-xs text-gray-300 font-mono whitespace-pre-wrap leading-relaxed">{item.body}</pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab==="orders"&&(
        <div className="space-y-2">
          {ORDERS.map((o,i)=>{
            const k=`order-${i}`;
            return(
              <div key={k} className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <button onClick={()=>toggle(k)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-all">
                  <span className="font-semibold text-sm text-white">{o.title}</span>
                  <span className="text-gray-600 text-xs">{open===k?"▲":"▼"}</span>
                </button>
                {open===k&&(
                  <div className="border-t border-gray-800">
                    <div className="flex justify-end px-4 pt-2">
                      <CopyButton text={o.body} label="Order" sm/>
                    </div>
                    <pre className="px-4 pb-4 pt-1 text-xs text-gray-300 font-mono whitespace-pre-wrap leading-relaxed">{o.body}</pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── FLASHCARD VIEW ───────────────────────────────────────────────────────────
function FlashcardView() {
  const [mode,setMode]=useState("input");
  const [noteType,setNoteType]=useState("rounds");
  const [inputText,setInputText]=useState("");
  const [cards,setCards]=useState([]);
  const [idx,setIdx]=useState(0);
  const [error,setError]=useState("");
  const [loadMsg,setLoadMsg]=useState(0);
  const [done,setDone]=useState(false);
  const [deeperLoading,setDeeperLoading]=useState(false);
  const [deckId,setDeckId]=useState(null);
  const [savedDecks,setSavedDecks]=useState([]);
  const [decksLoading,setDecksLoading]=useState(true);

  const LOAD_MSGS=["Parsing clinical content…","Identifying high-yield teaching points…","Generating cloze deletions…","Crafting clinical explanations…","Tagging by specialty…"];

  useEffect(()=>{
    fetch("/api/decks",{credentials:"include"})
      .then(r=>r.ok?r.json():[])
      .then(d=>setSavedDecks(d))
      .catch(()=>{})
      .finally(()=>setDecksLoading(false));
  },[]);

  useEffect(()=>{
    if(mode!=="loading")return;
    const id=setInterval(()=>setLoadMsg(n=>(n+1)%LOAD_MSGS.length),2200);
    return()=>clearInterval(id);
  },[mode]);

  useEffect(()=>{
    const h=e=>{if(mode!=="review")return;if(e.key==="ArrowRight"&&idx<cards.length-1)setIdx(i=>i+1);if(e.key==="ArrowLeft"&&idx>0)setIdx(i=>i-1);};
    window.addEventListener("keydown",h);return()=>window.removeEventListener("keydown",h);
  },[mode,idx,cards.length]);

  const robustParse=(raw)=>{
    const ok=c=>c&&typeof c==="object"&&typeof c.text==="string"&&c.text.trim().length>10;
    const clean=raw.replace(/```json|```/gi,"").replace(/[\u0000-\u0008\u000B-\u001F]/g," ").trim();
    const am=clean.match(/\[[\s\S]*\]/);
    if(am){
      try{const r=JSON.parse(am[0]);if(Array.isArray(r)&&r.some(ok))return r.filter(ok);}catch(_){}
      try{const s=am[0].replace(/:\s*"([\s\S]*?)"\s*([,\}])/g,(_,v,t)=>`:"${v.replace(/(?<!\\)"/g,'\\"')}"${t}`).replace(/,\s*([\}\]])/g,"$1");const r=JSON.parse(s);if(Array.isArray(r)&&r.some(ok))return r.filter(ok);}catch(_){}
    }
    const res=[];const pat=/\{[^{}]*"text"\s*:[^{}]*\}/gs;let m;
    while((m=pat.exec(clean))!==null){try{const b=m[0].replace(/,\s*\}/g,"}").replace(/(?<!\\)\\(?!["\\/bfnrtu])/g,"\\\\");const o=JSON.parse(b);if(ok(o))res.push(o);}catch(_){const tM=m[0].match(/"text"\s*:\s*"([\s\S]+?)(?<!\\)",/);const eM=m[0].match(/"extra"\s*:\s*"([\s\S]+?)(?<!\\)",/);const gM=m[0].match(/"tags"\s*:\s*\[([\s\S]*?)\]/);if(tM){const tags=gM?gM[1].match(/"([^"]+)"/g)?.map(t=>t.replace(/"/g,""))||[]:[]; res.push({text:tM[1],extra:eM?.[1]||"",tags});}}}
    return res.filter(ok);
  };

  const generate=async()=>{
    if(inputText.trim().length<40){setError("Please paste at least 40 characters.");return;}
    setError("");setMode("loading");setLoadMsg(0);
    const nt=NOTE_TYPES.find(n=>n.id===noteType)?.label||"Clinical Notes";
    try{
      const raw=await callClaude(`NOTE TYPE: ${nt}\n\n${inputText}\n\nReturn ONLY a valid JSON array.`,SYSTEM_PROMPT);
      const parsed=robustParse(raw);
      if(!parsed.length){setError(`No cards found. Preview: "${raw.slice(0,200)}"`);setMode("input");return;}
      const cardsToSave=parsed.map((c,i)=>({...c,id:i,tags:Array.isArray(c.tags)?c.tags:[],addedToAnki:false,isDeep:false}));
      const deckName=`${nt} — ${new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short"})}`;
      const res=await fetch("/api/decks",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:deckName,noteType,cards:cardsToSave})});
      const saved=await res.json();
      setDeckId(saved.id);
      setCards(saved.cards.map(c=>({...c,tags:Array.isArray(c.tags)?c.tags:[]})));
      setSavedDecks(prev=>[saved,...prev]);
      setIdx(0);setDone(false);setMode("review");
    }catch(e){setError(`Generation failed: ${e.message}`);setMode("input");}
  };

  const goDeeper=async()=>{
    if(deeperLoading)return;setDeeperLoading(true);
    try{
      const raw=await callClaude("Generate 3 deeper flashcards. Return ONLY a JSON array.",DEEPER_PROMPT(cards[idx].text));
      const parsed=robustParse(raw);
      if(parsed.length&&deckId){
        const res=await fetch(`/api/decks/${deckId}/cards`,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({cards:parsed,afterIndex:idx})});
        const inserted=await res.json();
        const nc=inserted.map(c=>({...c,tags:Array.isArray(c.tags)?c.tags:[]}));
        setCards(prev=>{const u=[...prev];u.splice(idx+1,0,...nc);return u;});setIdx(idx+1);
      }
    }catch(_){}setDeeperLoading(false);
  };

  const toggleAdded=async(cardId)=>{
    const card=cards.find(c=>c.id===cardId);
    if(!card||!deckId)return;
    const newVal=!card.addedToAnki;
    setCards(p=>p.map(c=>c.id===cardId?{...c,addedToAnki:newVal}:c));
    fetch(`/api/decks/${deckId}/cards/${cardId}`,{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({addedToAnki:newVal})}).catch(()=>{});
  };

  const loadDeck=(deck)=>{
    setDeckId(deck.id);
    setCards(deck.cards.map(c=>({...c,tags:Array.isArray(c.tags)?c.tags:[]})));
    setIdx(0);setDone(false);setMode("review");
  };

  const deleteDeck=async(id,e)=>{
    e.stopPropagation();
    await fetch(`/api/decks/${id}`,{method:"DELETE",credentials:"include"});
    setSavedDecks(p=>p.filter(d=>d.id!==id));
    if(deckId===id){setMode("input");setCards([]);setDeckId(null);}
  };

  const reset=()=>{setMode("input");setCards([]);setInputText("");setIdx(0);setDone(false);setDeckId(null);};
  const addedCount=cards.filter(c=>c.addedToAnki).length;

  if(mode==="input")return(
    <div className="max-w-2xl mx-auto px-5 py-8">
      <h2 className="text-2xl font-bold text-white mb-1">Paste your clinical notes</h2>
      <p className="text-gray-500 text-sm mb-5">AI extracts teachable concepts &rarr; high-yield Cloze cards</p>
      <div className="flex gap-2 mb-4 flex-wrap">
        {NOTE_TYPES.map(nt=>(
          <button key={nt.id} onClick={()=>setNoteType(nt.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm transition-all ${noteType===nt.id?"border-blue-500 bg-blue-950 text-white":"border-gray-800 bg-gray-900 text-gray-400 hover:border-gray-700"}`}>
            <span>{nt.icon}</span>{nt.label}
          </button>
        ))}
      </div>
      <textarea value={inputText} onChange={e=>setInputText(e.target.value)} placeholder="Paste round notes, ICU summary, or any clinical text here…"
        className="w-full h-60 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3.5 text-gray-200 placeholder-gray-700 focus:outline-none focus:border-blue-500 resize-none font-mono text-sm leading-relaxed"/>
      {error&&<p className="mt-2 text-sm text-red-400">⚠️ {error}</p>}
      <button onClick={generate} disabled={inputText.trim().length<40}
        className={`w-full mt-4 py-4 rounded-xl font-semibold text-base transition-all ${inputText.trim().length>=40?"bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-950":"bg-gray-800 text-gray-600 cursor-not-allowed"}`}>
        ✨ Generate Flashcards
      </button>
      {!decksLoading&&savedDecks.length>0&&(
        <div className="mt-6">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">Saved Sessions</p>
          <div className="space-y-2">
            {savedDecks.map(d=>(
              <button key={d.id} onClick={()=>loadDeck(d)} className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-gray-900 border border-gray-800 hover:border-gray-700 transition-all text-left group">
                <div>
                  <p className="text-sm text-white font-medium">{d.name}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{d.cards?.length||0} cards · {new Date(d.createdAt).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-blue-500 group-hover:text-blue-400">Resume →</span>
                  <button onClick={(e)=>deleteDeck(d.id,e)} className="text-gray-700 hover:text-red-400 text-xs px-1.5 py-1 rounded transition-all">✕</button>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if(mode==="loading")return(
    <div className="flex flex-col items-center justify-center py-32 gap-5">
      <div className="relative w-20 h-20">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800"/>
        <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"/>
        <div className="absolute inset-0 flex items-center justify-center text-3xl">🧠</div>
      </div>
      <div className="text-center">
        <h2 className="text-xl font-semibold text-white mb-1">Analyzing Clinical Content…</h2>
        <p className="text-sm text-blue-400">{LOAD_MSGS[loadMsg]}</p>
      </div>
    </div>
  );

  const card=cards[idx];
  return(
    <div className="flex flex-col">
      <div className="h-1 bg-gray-800"><div className="h-full bg-blue-600 transition-all duration-300" style={{width:`${((idx+1)/cards.length)*100}%`}}/></div>
      <main className="flex-1 flex flex-col max-w-2xl mx-auto w-full px-5 py-5">
        <div className="flex items-center gap-2 mb-4">
          <span className="text-sm text-gray-500">Card {idx+1} of {cards.length}</span>
          <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-semibold ${addedCount===cards.length&&cards.length>0?"bg-emerald-950 border-emerald-700 text-emerald-300":"bg-gray-900 border-gray-700 text-gray-500"}`}>✓ {addedCount}/{cards.length} in Anki</div>
          <button onClick={reset} className="ml-auto text-xs text-gray-600 hover:text-gray-400">&larr; New Notes</button>
        </div>
        {card.isDeep&&<div className="flex items-center gap-2 mb-3 px-3 py-2 bg-violet-950/60 border border-violet-800/60 rounded-xl"><span className="text-sm">🔬</span><span className="text-xs text-violet-300 font-semibold">Deep Dive Card</span></div>}
        {[{label:"Field 1 — Text",color:"blue",content:<><p className="text-base text-gray-100 leading-relaxed"><ClozeText text={card.text}/></p><p className="mt-3 text-xs font-mono text-gray-600 bg-gray-950 rounded-lg px-3 py-2 select-all break-all">{card.text}</p></>,copy:card.text,copyLabel:"Text"},{label:"Field 2 — Extra",color:"emerald",content:<p className="text-sm text-gray-300 leading-relaxed">{card.extra}</p>,copy:card.extra,copyLabel:"Extra"},{label:"Field 3 — Tags",color:"violet",content:<div className="flex flex-wrap gap-2">{card.tags.map(t=><span key={t} className={`text-xs px-3 py-1 rounded-full border font-medium ${tagStyle(t)}`}>#{t}</span>)}</div>,copy:card.tags.join(" "),copyLabel:"Tags"}].map(f=>(
          <div key={f.label} className="rounded-2xl border border-gray-800 bg-gray-900 mb-3 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-800 bg-gray-950/60">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full bg-${f.color}-500 inline-block`}/>
                <span className={`text-xs font-bold text-${f.color}-400 uppercase tracking-widest`}>{f.label}</span>
              </div>
              <CopyButton text={f.copy} label={f.copyLabel}/>
            </div>
            <div className="px-5 py-4">{f.content}</div>
          </div>
        ))}
        <div className="flex gap-3 mb-4">
          <button onClick={()=>toggleAdded(card.id)} className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm border transition-all ${card.addedToAnki?"bg-emerald-600 border-emerald-600 text-white":"bg-gray-900 border-gray-700 text-gray-400 hover:border-emerald-700 hover:text-emerald-400"}`}>
            {card.addedToAnki?"✓ Added to Anki":"☐ Mark as Added to Anki"}
          </button>
          <button onClick={goDeeper} disabled={deeperLoading} className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm border transition-all ${deeperLoading?"bg-gray-800 border-gray-700 text-gray-600 cursor-not-allowed":"bg-gray-900 border-violet-800 text-violet-400 hover:bg-violet-950 hover:border-violet-600"}`}>
            {deeperLoading?"Generating…":"🔬 Go Deeper"}
          </button>
        </div>
        <div className="flex gap-3">
          <button onClick={()=>setIdx(i=>i-1)} disabled={idx===0} className={`flex-1 py-3 rounded-xl font-semibold text-sm border transition-all ${idx===0?"border-gray-800 text-gray-700 cursor-not-allowed":"border-gray-700 text-gray-300 hover:border-gray-600 hover:text-white"}`}>&larr; Previous</button>
          {idx<cards.length-1?<button onClick={()=>setIdx(i=>i+1)} className="flex-1 py-3 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-500 text-white transition-all">Next Card &rarr;</button>:<button onClick={()=>setDone(true)} className="flex-1 py-3 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white transition-all">✓ All Done!</button>}
        </div>
        <div className="flex justify-center gap-1.5 mt-4 flex-wrap">
          {cards.map((c,i)=>(<button key={c.id} onClick={()=>setIdx(i)} className={`w-2.5 h-2.5 rounded-full transition-all ${i===idx?"scale-125 "+(c.addedToAnki?"bg-emerald-400":"bg-blue-500"):c.addedToAnki?"bg-emerald-700":c.isDeep?"bg-violet-700":"bg-gray-700"}`}/>))}
        </div>
      </main>
      {done&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
            <div className="text-5xl mb-4">🎉</div>
            <h2 className="text-xl font-bold text-white mb-1">All cards reviewed!</h2>
            <p className="text-sm text-gray-400 mb-2"><span className="text-emerald-400 font-bold">{addedCount}</span> of <span className="font-bold">{cards.length}</span> added to Anki.</p>
            {addedCount<cards.length&&<p className="text-xs text-yellow-500 mb-4">⚠️ {cards.length-addedCount} card(s) not yet added</p>}
            <div className="flex flex-col gap-2 mt-4">
              <button onClick={()=>setDone(false)} className="w-full py-3 bg-gray-800 text-gray-300 font-semibold rounded-xl border border-gray-700">&larr; Go Back</button>
              <button onClick={reset} className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl">✓ Generate New Cards</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function MediAnki() {
  const {user,isLoading,isAuthenticated,logout}=useAuth();
  const [tab,setTab]=useState("cards");
  const baseTabs=[
    {id:"cards",emoji:"🃏",label:"Flashcards"},
    {id:"note",emoji:"📝",label:"Clinical Note"},
    {id:"protocols",emoji:"📋",label:"Protocols"},
    {id:"tools",emoji:"🔬",label:"Tools"},
    {id:"rounding",emoji:"🏥",label:"Rounding"},
  ];
  const TABS=user?.isAdmin?[...baseTabs,{id:"admin",emoji:"⚙️",label:"Admin"}]:baseTabs;

  if(isLoading)return(
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="relative w-12 h-12">
        <div className="absolute inset-0 rounded-full border-4 border-gray-800"/>
        <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"/>
      </div>
    </div>
  );

  if(!isAuthenticated)return <LandingPage/>;

  const displayName=user?.firstName||(user?.email?.split("@")[0])||"Resident";

  return(
    <div className="min-h-screen bg-gray-950 text-gray-100 overflow-x-hidden">
      <header className="border-b border-gray-800 px-3 py-2.5 sm:px-5 sm:py-3.5 flex items-center gap-2 sm:gap-3">
        <img src="/logo.png" className="h-8 w-8 flex-shrink-0 rounded-xl object-cover" alt="MediAnki"/>
        <div className="min-w-0">
          <h1 className="font-semibold text-white leading-tight text-sm sm:text-base">MediAnki</h1>
          <p className="text-gray-600 text-xs truncate">Internal Medicine Resident Toolkit</p>
        </div>
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 bg-gray-900 border border-gray-800 rounded-full px-2.5 py-1">
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"/>
            <span className="text-xs text-gray-500">AI Ready</span>
          </div>
          <div className="flex items-center gap-1.5">
            {user?.profileImageUrl
              ?<img src={user.profileImageUrl} alt={displayName} className="w-7 h-7 rounded-full border border-gray-700"/>
              :<div className="w-7 h-7 rounded-full bg-blue-700 flex items-center justify-center text-xs font-bold text-white">{displayName[0].toUpperCase()}</div>
            }
            <span className="text-xs text-gray-400 hidden sm:block">{displayName}</span>
          </div>
          <button onClick={()=>logout()} className="text-xs text-gray-600 hover:text-gray-400 border border-gray-800 hover:border-gray-700 px-2 py-1.5 sm:px-2.5 rounded-lg transition-all whitespace-nowrap">
            Sign out
          </button>
        </div>
      </header>
      <nav className="border-b border-gray-800 flex overflow-x-auto scrollbar-hide">
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`flex-shrink-0 flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 px-3 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-all ${tab===t.id?"border-blue-500 text-white":"border-transparent text-gray-500 hover:text-gray-300"}`}>
            <span>{t.emoji}</span>
            <span className="text-xs sm:text-sm">{t.label}</span>
          </button>
        ))}
      </nav>
      <ErrorBoundary>
        {tab==="cards"&&<FlashcardView/>}
        {tab==="note"&&<ClinicalNoteView/>}
        {tab==="protocols"&&<ProtocolsView/>}
        {tab==="tools"&&<ClinicalToolsView/>}
        {tab==="rounding"&&<RoundingView/>}
        {tab==="admin"&&<AdminView/>}
      </ErrorBoundary>
    </div>
  );
}
