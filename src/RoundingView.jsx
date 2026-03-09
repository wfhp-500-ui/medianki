import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const C = {
  bg: "#F0F2F5",
  card: "#FFFFFF",
  accent: "#1A6B5A",
  accentLight: "#E8F5F0",
  accentDark: "#0F4A3E",
  text: "#1A1D21",
  textMuted: "#6B7280",
  border: "#E2E5EA",
  danger: "#DC4A4A",
  dangerLight: "#FEF2F2",
  warning: "#E59500",
  warningLight: "#FFF8EB",
  success: "#16A34A",
  successLight: "#F0FDF4",
  purple: "#7C3AED",
  purpleLight: "#F3EEFF",
};

const SAMPLE_PATIENTS = [
  {
    id: 1,
    name: "Ahmed Al-Rashid",
    age: 62,
    gender: "M",
    room: "4-201A",
    admitDate: "2026-03-05",
    dx: "Community-Acquired Pneumonia",
    pmh: ["HTN", "DM Type 2", "CKD Stage 3"],
    allergies: ["Penicillin"],
    code: "Full Code",
    labs: [
      { date: "Mar 5", wbc: 18.2, hgb: 11.1, plt: 220, na: 138, k: 4.1, cr: 1.8, bun: 32, glucose: 210, lactate: 2.8 },
      { date: "Mar 6", wbc: 15.4, hgb: 10.8, plt: 215, na: 139, k: 3.9, cr: 1.7, bun: 29, glucose: 185, lactate: 2.1 },
      { date: "Mar 7", wbc: 12.1, hgb: 10.9, plt: 225, na: 140, k: 4.0, cr: 1.6, bun: 26, glucose: 162, lactate: 1.5 },
      { date: "Mar 8", wbc: 9.8, hgb: 11.0, plt: 230, na: 141, k: 4.2, cr: 1.5, bun: 24, glucose: 148, lactate: 1.1 },
      { date: "Mar 9", wbc: 8.2, hgb: 11.2, plt: 235, na: 140, k: 4.0, cr: 1.4, bun: 22, glucose: 135, lactate: 0.9 },
    ],
    cultures: [{ date: "Mar 5", type: "Blood Cx", result: "Strep pneumoniae – sensitive to ceftriaxone" }],
    assessments: [
      { id: 1, problem: "CAP", plan: "Ceftriaxone 1g IV q24h – Day 5. De-escalate to PO amoxicillin if afebrile x 48h.", status: "active" },
      { id: 2, problem: "AKI on CKD", plan: "Cr trending down. Continue gentle IVF. Renally dose all meds.", status: "active" },
      { id: 3, problem: "DM Type 2", plan: "Insulin sliding scale + basal 16u qHS. Glucose improving.", status: "active" },
    ],
    imaging: [
      { date: "Mar 5", type: "CXR", conclusion: "Right lower lobe consolidation consistent with pneumonia. No effusion." },
      { date: "Mar 7", type: "CXR", conclusion: "Interval improvement of RLL consolidation." },
    ],
    consults: [
      { date: "Mar 6", specialty: "Nephrology", note: "AKI likely pre-renal on CKD. Agrees with IVF. No HD needed. Will follow." },
    ],
  },
  {
    id: 2,
    name: "Sara Malik",
    age: 45,
    gender: "F",
    room: "4-215B",
    admitDate: "2026-03-07",
    dx: "Acute Pancreatitis",
    pmh: ["Cholelithiasis", "Obesity", "GERD"],
    allergies: ["Sulfa"],
    code: "Full Code",
    labs: [
      { date: "Mar 7", wbc: 14.5, hgb: 13.2, plt: 195, na: 136, k: 3.7, cr: 0.9, bun: 18, glucose: 125, lipase: 1850 },
      { date: "Mar 8", wbc: 12.8, hgb: 13.0, plt: 190, na: 137, k: 3.8, cr: 0.9, bun: 16, glucose: 118, lipase: 980 },
      { date: "Mar 9", wbc: 10.2, hgb: 13.1, plt: 198, na: 138, k: 3.9, cr: 0.8, bun: 15, glucose: 110, lipase: 420 },
    ],
    cultures: [],
    assessments: [
      { id: 1, problem: "Acute Pancreatitis", plan: "LR at 150 mL/hr. NPO → advance diet as tolerated. Pain control with IV Dilaudid PRN.", status: "active" },
      { id: 2, problem: "Cholelithiasis", plan: "Surgery consulted for cholecystectomy once pancreatitis resolves.", status: "pending" },
    ],
    imaging: [
      { date: "Mar 7", type: "CT Abdomen", conclusion: "Peripancreatic fat stranding consistent with acute pancreatitis. No necrosis. Cholelithiasis without cholecystitis." },
    ],
    consults: [
      { date: "Mar 7", specialty: "General Surgery", note: "Will plan cholecystectomy once lipase normalizes and tolerating diet. No urgent surgical intervention needed." },
    ],
  },
];

const LAB_GROUPS = {
  CBC: { keys: ["wbc", "hgb", "plt"], colors: ["#DC4A4A", "#1A6B5A", "#7C3AED"], units: { wbc: "K/uL", hgb: "g/dL", plt: "K/uL" } },
  BMP: { keys: ["na", "k", "cr", "bun", "glucose"], colors: ["#E59500", "#1A6B5A", "#DC4A4A", "#7C3AED", "#3B82F6"], units: { na: "mEq/L", k: "mEq/L", cr: "mg/dL", bun: "mg/dL", glucose: "mg/dL" } },
  Other: { keys: ["lactate", "lipase"], colors: ["#DC4A4A", "#E59500"], units: { lactate: "mmol/L", lipase: "U/L" } },
};

const Icons = {
  back: (<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M15 19l-7-7 7-7"/></svg>),
  plus: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>),
  check: (<svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>),
  clipboard: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/></svg>),
  lab: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 3h6M12 3v7l5 8H7l5-8V3z"/></svg>),
  image: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>),
  users: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>),
  note: (<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>),
  trash: (<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>),
  edit: (<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>),
  copy: (<svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>),
};

const S = {
  app: {
    fontFamily: "'DM Sans', 'Segoe UI', system-ui, sans-serif",
    background: C.bg,
    minHeight: "calc(100vh - 120px)",
    color: C.text,
    fontSize: 14,
    lineHeight: 1.5,
    position: "relative",
  },
  header: {
    background: C.accent,
    color: "#fff",
    padding: "16px 20px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    boxShadow: "0 2px 12px rgba(26,107,90,0.25)",
  },
  headerTitle: { fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" },
  headerSub: { fontSize: 11, opacity: 0.8, marginTop: 2 },
  body: { padding: "12px 16px 100px" },
  patientCard: {
    background: C.card,
    borderRadius: 14,
    padding: "16px 18px",
    marginBottom: 10,
    border: `1px solid ${C.border}`,
    cursor: "pointer",
    transition: "all 0.15s ease",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
  },
  patientName: { fontSize: 16, fontWeight: 700, color: C.text },
  badge: (bg, color) => ({
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 600,
    background: bg,
    color: color,
    marginRight: 6,
    marginTop: 4,
  }),
  tabBar: {
    display: "flex",
    gap: 4,
    padding: "8px 16px",
    background: C.card,
    borderBottom: `1px solid ${C.border}`,
    overflowX: "auto",
  },
  tab: (active) => ({
    padding: "8px 14px",
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 600,
    background: active ? C.accent : "transparent",
    color: active ? "#fff" : C.textMuted,
    border: "none",
    cursor: "pointer",
    whiteSpace: "nowrap",
    transition: "all 0.15s",
    display: "flex",
    alignItems: "center",
    gap: 5,
  }),
  section: {
    background: C.card,
    borderRadius: 14,
    padding: "16px 18px",
    marginBottom: 12,
    border: `1px solid ${C.border}`,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: C.textMuted,
    marginBottom: 12,
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: `1px solid ${C.border}`,
    fontSize: 13,
    fontFamily: "inherit",
    outline: "none",
    boxSizing: "border-box",
    transition: "border 0.15s",
  },
  textarea: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: `1px solid ${C.border}`,
    fontSize: 13,
    fontFamily: "inherit",
    outline: "none",
    resize: "vertical",
    minHeight: 70,
    boxSizing: "border-box",
  },
  btn: (variant = "primary") => ({
    padding: "10px 18px",
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 600,
    fontFamily: "inherit",
    border: "none",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    transition: "all 0.15s",
    ...(variant === "primary" && { background: C.accent, color: "#fff" }),
    ...(variant === "secondary" && { background: C.accentLight, color: C.accent }),
    ...(variant === "danger" && { background: C.dangerLight, color: C.danger }),
    ...(variant === "ghost" && { background: "transparent", color: C.textMuted, padding: "6px 10px" }),
  }),
  statusDot: (status) => ({
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: status === "active" ? C.success : status === "pending" ? C.warning : C.textMuted,
    flexShrink: 0,
  }),
  fab: {
    position: "fixed",
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: "50%",
    background: C.accent,
    color: "#fff",
    border: "none",
    boxShadow: "0 4px 16px rgba(26,107,90,0.35)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 200,
    transition: "transform 0.15s",
  },
  modal: {
    position: "fixed",
    inset: 0,
    zIndex: 300,
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  modalOverlay: {
    position: "absolute",
    inset: 0,
    background: "rgba(0,0,0,0.4)",
  },
  modalContent: {
    position: "relative",
    background: C.card,
    borderRadius: "20px 20px 0 0",
    padding: "24px 20px 32px",
    width: "100%",
    maxWidth: 600,
    maxHeight: "85vh",
    overflowY: "auto",
  },
  noteBox: {
    background: "#F8FAFC",
    border: `1px solid ${C.border}`,
    borderRadius: 12,
    padding: 16,
    fontSize: 13,
    lineHeight: 1.7,
    whiteSpace: "pre-wrap",
    fontFamily: "'DM Mono', 'Courier New', monospace",
    maxHeight: 400,
    overflowY: "auto",
  },
};

function Modal({ show, onClose, title, children }) {
  if (!show) return null;
  return (
    <div style={S.modal}>
      <div style={S.modalOverlay} onClick={onClose} />
      <div style={S.modalContent}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{title}</h3>
          <button onClick={onClose} style={{ ...S.btn("ghost"), fontSize: 20, padding: 4 }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LabTrendsChart({ labs, group }) {
  const cfg = LAB_GROUPS[group];
  if (!cfg) return null;
  const availableKeys = cfg.keys.filter((k) => labs.some((l) => l[k] != null));
  if (availableKeys.length === 0) return <p style={{ color: C.textMuted, fontSize: 12 }}>No data for {group}</p>;

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.textMuted, marginBottom: 8 }}>{group}</div>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={labs} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{ borderRadius: 10, fontSize: 12, border: `1px solid ${C.border}` }}
            formatter={(val, name) => [`${val} ${cfg.units[name] || ""}`, name.toUpperCase()]}
          />
          <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
          {availableKeys.map((key, i) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              name={key.toUpperCase()}
              stroke={cfg.colors[cfg.keys.indexOf(key)]}
              strokeWidth={2}
              dot={{ r: 3, fill: cfg.colors[cfg.keys.indexOf(key)] }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function LabTable({ labs }) {
  if (!labs.length) return null;
  const latest = labs[labs.length - 1];
  const prev = labs.length > 1 ? labs[labs.length - 2] : null;
  const allKeys = [...new Set(labs.flatMap((l) => Object.keys(l).filter((k) => k !== "date")))];

  return (
    <div style={{ overflowX: "auto", marginBottom: 16 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr style={{ borderBottom: `2px solid ${C.border}` }}>
            <th style={{ textAlign: "left", padding: "6px 8px", color: C.textMuted, fontWeight: 600 }}>Lab</th>
            <th style={{ textAlign: "right", padding: "6px 8px", color: C.textMuted, fontWeight: 600 }}>Latest</th>
            <th style={{ textAlign: "right", padding: "6px 8px", color: C.textMuted, fontWeight: 600 }}>Prev</th>
            <th style={{ textAlign: "center", padding: "6px 8px", color: C.textMuted, fontWeight: 600 }}>Δ</th>
          </tr>
        </thead>
        <tbody>
          {allKeys.map((key) => {
            const curr = latest[key];
            const p = prev ? prev[key] : null;
            const diff = curr != null && p != null ? curr - p : null;
            return (
              <tr key={key} style={{ borderBottom: `1px solid ${C.border}` }}>
                <td style={{ padding: "6px 8px", fontWeight: 600 }}>{key.toUpperCase()}</td>
                <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{curr ?? "—"}</td>
                <td style={{ padding: "6px 8px", textAlign: "right", color: C.textMuted }}>{p ?? "—"}</td>
                <td style={{ padding: "6px 8px", textAlign: "center", fontWeight: 600, color: diff > 0 ? C.danger : diff < 0 ? C.success : C.textMuted }}>
                  {diff != null ? `${diff > 0 ? "↑" : diff < 0 ? "↓" : "→"}${Math.abs(diff).toFixed(1)}` : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function generateNote(patient, options) {
  const { showTrends, showLatestLabs, showImaging, showConsults, showCultures } = options;
  const latest = patient.labs[patient.labs.length - 1];
  const dayNum = patient.labs.length;
  let note = "";

  note += `══════════════════════════════════\n`;
  note += `  ${patient.name} | ${patient.age}${patient.gender} | Rm ${patient.room}\n`;
  note += `  Admit: ${patient.admitDate} | ${patient.dx}\n`;
  note += `══════════════════════════════════\n\n`;

  note += `PMH: ${patient.pmh.join(", ")}\n`;
  note += `Allergies: ${patient.allergies.join(", ")}\n`;
  note += `Code Status: ${patient.code}\n\n`;

  if (showLatestLabs && latest) {
    note += `── LABS (Day ${dayNum}) ──\n`;
    Object.entries(latest)
      .filter(([k]) => k !== "date")
      .forEach(([k, v]) => {
        const prev = patient.labs.length > 1 ? patient.labs[patient.labs.length - 2][k] : null;
        const arrow = prev != null ? (v > prev ? " ↑" : v < prev ? " ↓" : " →") : "";
        note += `  ${k.toUpperCase()}: ${v}${arrow}\n`;
      });
    note += "\n";
  }

  if (showTrends && patient.labs.length > 1) {
    note += `── LAB TRENDS (${patient.labs.length} days) ──\n`;
    const keys = [...new Set(patient.labs.flatMap((l) => Object.keys(l).filter((k) => k !== "date")))];
    keys.forEach((k) => {
      const vals = patient.labs.map((l) => l[k]).filter((v) => v != null);
      if (vals.length > 1) note += `  ${k.toUpperCase()}: ${vals.join(" → ")}\n`;
    });
    note += "\n";
  }

  if (showCultures && patient.cultures.length > 0) {
    note += `── CULTURES ──\n`;
    patient.cultures.forEach((c) => {
      note += `  [${c.date}] ${c.type}: ${c.result}\n`;
    });
    note += "\n";
  }

  if (patient.assessments.length > 0) {
    note += `── ASSESSMENT & PLAN ──\n`;
    patient.assessments.forEach((a, i) => {
      const icon = a.status === "active" ? "●" : a.status === "pending" ? "◐" : "○";
      note += `\n  ${i + 1}. ${a.problem} [${icon} ${a.status}]\n     ${a.plan}\n`;
    });
    note += "\n";
  }

  if (showImaging && patient.imaging.length > 0) {
    note += `── IMAGING ──\n`;
    patient.imaging.forEach((img) => {
      note += `  [${img.date}] ${img.type}: ${img.conclusion}\n`;
    });
    note += "\n";
  }

  if (showConsults && patient.consults.length > 0) {
    note += `── CONSULTATIONS ──\n`;
    patient.consults.forEach((c) => {
      note += `  [${c.date}] ${c.specialty}: ${c.note}\n`;
    });
    note += "\n";
  }

  note += `══════════════════════════════════\n`;
  note += `  Generated: ${new Date().toLocaleString()}\n`;
  note += `══════════════════════════════════`;
  return note;
}

export default function RoundingView() {
  const [patients, setPatients] = useState(SAMPLE_PATIENTS);
  const [selectedId, setSelectedId] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [showAddLab, setShowAddLab] = useState(false);
  const [showAddAssessment, setShowAddAssessment] = useState(false);
  const [showAddImaging, setShowAddImaging] = useState(false);
  const [showAddConsult, setShowAddConsult] = useState(false);
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [showNoteGen, setShowNoteGen] = useState(false);
  const [generatedNote, setGeneratedNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [noteOptions, setNoteOptions] = useState({
    showTrends: true, showLatestLabs: true, showImaging: true, showConsults: true, showCultures: true,
  });

  const [newLab, setNewLab] = useState({});
  const [newAssessment, setNewAssessment] = useState({ problem: "", plan: "" });
  const [newImaging, setNewImaging] = useState({ type: "", conclusion: "" });
  const [newConsult, setNewConsult] = useState({ specialty: "", note: "" });
  const [newPatient, setNewPatient] = useState({ name: "", age: "", gender: "M", room: "", dx: "", pmh: "", allergies: "" });

  const patient = patients.find((p) => p.id === selectedId);

  const updatePatient = (id, fn) => {
    setPatients((prev) => prev.map((p) => (p.id === id ? fn({ ...p }) : p)));
  };

  const handleAddLab = () => {
    const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const labEntry = { date: today };
    Object.entries(newLab).forEach(([k, v]) => {
      if (v !== "") labEntry[k] = parseFloat(v);
    });
    updatePatient(selectedId, (p) => ({ ...p, labs: [...p.labs, labEntry] }));
    setNewLab({});
    setShowAddLab(false);
  };

  const handleAddAssessment = () => {
    const id = Date.now();
    updatePatient(selectedId, (p) => ({
      ...p,
      assessments: [...p.assessments, { ...newAssessment, id, status: "active" }],
    }));
    setNewAssessment({ problem: "", plan: "" });
    setShowAddAssessment(false);
  };

  const handleAddImaging = () => {
    const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    updatePatient(selectedId, (p) => ({
      ...p,
      imaging: [...p.imaging, { ...newImaging, date: today }],
    }));
    setNewImaging({ type: "", conclusion: "" });
    setShowAddImaging(false);
  };

  const handleAddConsult = () => {
    const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    updatePatient(selectedId, (p) => ({
      ...p,
      consults: [...p.consults, { ...newConsult, date: today }],
    }));
    setNewConsult({ specialty: "", note: "" });
    setShowAddConsult(false);
  };

  const handleAddPatient = () => {
    const today = new Date().toISOString().split("T")[0];
    const np = {
      id: Date.now(),
      name: newPatient.name,
      age: parseInt(newPatient.age) || 0,
      gender: newPatient.gender,
      room: newPatient.room,
      admitDate: today,
      dx: newPatient.dx,
      pmh: newPatient.pmh.split(",").map((s) => s.trim()).filter(Boolean),
      allergies: newPatient.allergies.split(",").map((s) => s.trim()).filter(Boolean),
      code: "Full Code",
      labs: [],
      cultures: [],
      assessments: [],
      imaging: [],
      consults: [],
    };
    setPatients((prev) => [...prev, np]);
    setNewPatient({ name: "", age: "", gender: "M", room: "", dx: "", pmh: "", allergies: "" });
    setShowAddPatient(false);
  };

  const toggleAssessmentStatus = (assessId) => {
    updatePatient(selectedId, (p) => ({
      ...p,
      assessments: p.assessments.map((a) =>
        a.id === assessId
          ? { ...a, status: a.status === "active" ? "completed" : a.status === "completed" ? "pending" : "active" }
          : a
      ),
    }));
  };

  const deleteAssessment = (assessId) => {
    updatePatient(selectedId, (p) => ({
      ...p,
      assessments: p.assessments.filter((a) => a.id !== assessId),
    }));
  };

  const handleGenerateNote = () => {
    const note = generateNote(patient, noteOptions);
    setGeneratedNote(note);
  };

  const handleCopyNote = async () => {
    try {
      await navigator.clipboard.writeText(generatedNote);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = generatedNote;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  /* ── Patient List View ── */
  if (!selectedId) {
    return (
      <div style={S.app}>
        <div style={S.header}>
          <div>
            <div style={S.headerTitle}>Rounding</div>
            <div style={S.headerSub}>Internal Medicine · {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</div>
          </div>
          <div style={{ ...S.badge(C.accentLight, C.accent), fontSize: 13, fontWeight: 700 }}>{patients.length} pts</div>
        </div>

        <div style={S.body}>
          <div style={{ fontSize: 12, fontWeight: 600, color: C.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
            My Patients
          </div>

          {patients.map((p) => (
            <div
              key={p.id}
              style={S.patientCard}
              onClick={() => { setSelectedId(p.id); setActiveTab("overview"); }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = C.accent; e.currentTarget.style.transform = "translateY(-1px)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.transform = "none"; }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={S.patientName}>{p.name}</div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>
                    {p.age}{p.gender} · Rm {p.room} · Admit {p.admitDate}
                  </div>
                </div>
                <div style={{ ...S.badge(C.accentLight, C.accent) }}>{p.code}</div>
              </div>
              <div style={{ marginTop: 8 }}>
                <span style={S.badge(C.warningLight, C.warning)}>{p.dx}</span>
                {p.assessments.filter((a) => a.status === "active").length > 0 && (
                  <span style={S.badge(C.successLight, C.success)}>
                    {p.assessments.filter((a) => a.status === "active").length} active problems
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <button style={S.fab} onClick={() => setShowAddPatient(true)} title="Add Patient">
          <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>

        <Modal show={showAddPatient} onClose={() => setShowAddPatient(false)} title="New Patient">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input style={S.input} placeholder="Full Name" value={newPatient.name} onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })} />
            <div style={{ display: "flex", gap: 10 }}>
              <input style={{ ...S.input, flex: 1 }} placeholder="Age" type="number" value={newPatient.age} onChange={(e) => setNewPatient({ ...newPatient, age: e.target.value })} />
              <select style={{ ...S.input, flex: 1 }} value={newPatient.gender} onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })}>
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
              <input style={{ ...S.input, flex: 1 }} placeholder="Room" value={newPatient.room} onChange={(e) => setNewPatient({ ...newPatient, room: e.target.value })} />
            </div>
            <input style={S.input} placeholder="Admitting Diagnosis" value={newPatient.dx} onChange={(e) => setNewPatient({ ...newPatient, dx: e.target.value })} />
            <input style={S.input} placeholder="PMH (comma separated)" value={newPatient.pmh} onChange={(e) => setNewPatient({ ...newPatient, pmh: e.target.value })} />
            <input style={S.input} placeholder="Allergies (comma separated)" value={newPatient.allergies} onChange={(e) => setNewPatient({ ...newPatient, allergies: e.target.value })} />
            <button style={S.btn("primary")} onClick={handleAddPatient} disabled={!newPatient.name}>
              {Icons.plus} Add Patient
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  /* ── Patient Detail View ── */
  const tabs = [
    { key: "overview", label: "Overview", icon: Icons.clipboard },
    { key: "labs", label: "Labs", icon: Icons.lab },
    { key: "plan", label: "A/P", icon: Icons.edit },
    { key: "imaging", label: "Imaging", icon: Icons.image },
    { key: "consults", label: "Consults", icon: Icons.users },
    { key: "note", label: "Note", icon: Icons.note },
  ];

  return (
    <div style={S.app}>
      <div style={S.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            onClick={() => setSelectedId(null)}
            style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", padding: 4, display: "flex" }}
          >
            {Icons.back}
          </button>
          <div>
            <div style={S.headerTitle}>{patient.name}</div>
            <div style={S.headerSub}>{patient.age}{patient.gender} · Rm {patient.room} · Day {patient.labs.length}</div>
          </div>
        </div>
        <div style={S.badge(C.accentLight, C.accent)}>{patient.code}</div>
      </div>

      <div style={S.tabBar}>
        {tabs.map((t) => (
          <button key={t.key} style={S.tab(activeTab === t.key)} onClick={() => setActiveTab(t.key)}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div style={S.body}>
        {activeTab === "overview" && (
          <>
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.clipboard} Patient Summary</div>
              <div style={{ display: "grid", gap: 8 }}>
                <div><span style={{ fontWeight: 600, color: C.textMuted }}>Dx:</span> {patient.dx}</div>
                <div><span style={{ fontWeight: 600, color: C.textMuted }}>Admit:</span> {patient.admitDate}</div>
                <div><span style={{ fontWeight: 600, color: C.textMuted }}>PMH:</span> {patient.pmh.join(", ")}</div>
                <div><span style={{ fontWeight: 600, color: C.textMuted }}>Allergies:</span>{" "}
                  {patient.allergies.map((a) => (
                    <span key={a} style={S.badge(C.dangerLight, C.danger)}>{a}</span>
                  ))}
                </div>
              </div>
            </div>
            {patient.labs.length > 0 && (
              <div style={S.section}>
                <div style={S.sectionTitle}>{Icons.lab} Latest Labs</div>
                <LabTable labs={patient.labs} />
              </div>
            )}
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.edit} Active Problems ({patient.assessments.filter(a => a.status === "active").length})</div>
              {patient.assessments.filter(a => a.status === "active").map((a) => (
                <div key={a.id} style={{ padding: "8px 0", borderBottom: `1px solid ${C.border}` }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{a.problem}</div>
                  <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{a.plan}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === "labs" && (
          <>
            <div style={S.section}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={S.sectionTitle}>{Icons.lab} Lab Trends</div>
                <button style={S.btn("secondary")} onClick={() => setShowAddLab(true)}>{Icons.plus} Add Labs</button>
              </div>
              {Object.keys(LAB_GROUPS).map((group) => (
                <LabTrendsChart key={group} labs={patient.labs} group={group} />
              ))}
            </div>
            <div style={S.section}>
              <div style={S.sectionTitle}>Latest Values</div>
              <LabTable labs={patient.labs} />
            </div>
            {patient.cultures.length > 0 && (
              <div style={S.section}>
                <div style={S.sectionTitle}>Cultures</div>
                {patient.cultures.map((c, i) => (
                  <div key={i} style={{ padding: "8px 0", borderBottom: i < patient.cultures.length - 1 ? `1px solid ${C.border}` : "none" }}>
                    <div style={{ fontWeight: 600, fontSize: 12 }}>[{c.date}] {c.type}</div>
                    <div style={{ fontSize: 12, color: C.textMuted }}>{c.result}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === "plan" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.textMuted }}>
                {patient.assessments.length} PROBLEM{patient.assessments.length !== 1 ? "S" : ""}
              </div>
              <button style={S.btn("secondary")} onClick={() => setShowAddAssessment(true)}>{Icons.plus} Add Problem</button>
            </div>
            {patient.assessments.map((a) => (
              <div key={a.id} style={{ ...S.section, borderLeft: `4px solid ${a.status === "active" ? C.success : a.status === "pending" ? C.warning : C.textMuted}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={S.statusDot(a.status)} />
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{a.problem}</span>
                      <span style={S.badge(
                        a.status === "active" ? C.successLight : a.status === "pending" ? C.warningLight : C.bg,
                        a.status === "active" ? C.success : a.status === "pending" ? C.warning : C.textMuted
                      )}>{a.status}</span>
                    </div>
                    <div style={{ fontSize: 13, color: C.textMuted, marginTop: 6, lineHeight: 1.6 }}>{a.plan}</div>
                  </div>
                  <div style={{ display: "flex", gap: 4, marginLeft: 8 }}>
                    <button style={S.btn("ghost")} onClick={() => toggleAssessmentStatus(a.id)} title="Toggle status">{Icons.check}</button>
                    <button style={{ ...S.btn("ghost"), color: C.danger }} onClick={() => deleteAssessment(a.id)} title="Delete">{Icons.trash}</button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {activeTab === "imaging" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.textMuted }}>IMAGING</div>
              <button style={S.btn("secondary")} onClick={() => setShowAddImaging(true)}>{Icons.plus} Add Imaging</button>
            </div>
            {patient.imaging.length === 0 && <div style={{ ...S.section, color: C.textMuted, textAlign: "center" }}>No imaging logged yet</div>}
            {patient.imaging.map((img, i) => (
              <div key={i} style={S.section}>
                <div style={{ fontWeight: 600, fontSize: 12, color: C.textMuted, marginBottom: 4 }}>[{img.date}] {img.type}</div>
                <div style={{ fontSize: 13 }}>{img.conclusion}</div>
              </div>
            ))}
          </>
        )}

        {activeTab === "consults" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.textMuted }}>CONSULTATIONS</div>
              <button style={S.btn("secondary")} onClick={() => setShowAddConsult(true)}>{Icons.plus} Add Consult</button>
            </div>
            {patient.consults.length === 0 && <div style={{ ...S.section, color: C.textMuted, textAlign: "center" }}>No consults logged yet</div>}
            {patient.consults.map((c, i) => (
              <div key={i} style={S.section}>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{c.specialty}</div>
                <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>{c.date}</div>
                <div style={{ fontSize: 13 }}>{c.note}</div>
              </div>
            ))}
          </>
        )}

        {activeTab === "note" && (
          <>
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.note} Note Options</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                {Object.entries(noteOptions).map(([key, val]) => (
                  <label key={key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={val}
                      onChange={() => setNoteOptions((o) => ({ ...o, [key]: !o[key] }))}
                    />
                    {key.replace("show", "").replace(/([A-Z])/g, " $1").trim()}
                  </label>
                ))}
              </div>
              <button style={{ ...S.btn("primary"), width: "100%", justifyContent: "center" }} onClick={handleGenerateNote}>
                {Icons.note} Generate Note
              </button>
            </div>

            {generatedNote && (
              <div style={S.section}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={S.sectionTitle}>Generated Note</div>
                  <button style={S.btn("secondary")} onClick={handleCopyNote}>
                    {Icons.copy} {copied ? "Copied!" : "Copy"}
                  </button>
                </div>
                <div style={S.noteBox}>{generatedNote}</div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add Labs Modal */}
      <Modal show={showAddLab} onClose={() => setShowAddLab(false)} title="Add Lab Values">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {["wbc", "hgb", "plt", "na", "k", "cr", "bun", "glucose", "lactate", "lipase"].map((key) => (
            <div key={key}>
              <label style={{ fontSize: 11, fontWeight: 600, color: C.textMuted, textTransform: "uppercase" }}>{key}</label>
              <input
                style={S.input}
                type="number"
                step="any"
                placeholder="—"
                value={newLab[key] || ""}
                onChange={(e) => setNewLab({ ...newLab, [key]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <button style={{ ...S.btn("primary"), width: "100%", justifyContent: "center", marginTop: 14 }} onClick={handleAddLab}>
          {Icons.plus} Save Labs
        </button>
      </Modal>

      {/* Add Assessment Modal */}
      <Modal show={showAddAssessment} onClose={() => setShowAddAssessment(false)} title="Add Problem">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input style={S.input} placeholder="Problem (e.g. AKI, Sepsis)" value={newAssessment.problem} onChange={(e) => setNewAssessment({ ...newAssessment, problem: e.target.value })} />
          <textarea style={S.textarea} placeholder="Plan / treatment details" value={newAssessment.plan} onChange={(e) => setNewAssessment({ ...newAssessment, plan: e.target.value })} />
          <button style={S.btn("primary")} onClick={handleAddAssessment} disabled={!newAssessment.problem}>
            {Icons.plus} Add Problem
          </button>
        </div>
      </Modal>

      {/* Add Imaging Modal */}
      <Modal show={showAddImaging} onClose={() => setShowAddImaging(false)} title="Add Imaging">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <select style={S.input} value={newImaging.type} onChange={(e) => setNewImaging({ ...newImaging, type: e.target.value })}>
            <option value="">Select Type</option>
            <option>CXR</option>
            <option>CT Chest</option>
            <option>CT Abdomen</option>
            <option>CT Head</option>
            <option>MRI Brain</option>
            <option>MRI Spine</option>
            <option>US Abdomen</option>
            <option>US Doppler</option>
            <option>Echo</option>
            <option>Other</option>
          </select>
          <textarea style={S.textarea} placeholder="Conclusion / key findings" value={newImaging.conclusion} onChange={(e) => setNewImaging({ ...newImaging, conclusion: e.target.value })} />
          <button style={S.btn("primary")} onClick={handleAddImaging} disabled={!newImaging.type}>
            {Icons.plus} Add Imaging
          </button>
        </div>
      </Modal>

      {/* Add Consult Modal */}
      <Modal show={showAddConsult} onClose={() => setShowAddConsult(false)} title="Add Consultation">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input style={S.input} placeholder="Specialty (e.g. Cardiology)" value={newConsult.specialty} onChange={(e) => setNewConsult({ ...newConsult, specialty: e.target.value })} />
          <textarea style={S.textarea} placeholder="Consultant recommendations / notes" value={newConsult.note} onChange={(e) => setNewConsult({ ...newConsult, note: e.target.value })} />
          <button style={S.btn("primary")} onClick={handleAddConsult} disabled={!newConsult.specialty}>
            {Icons.plus} Add Consultation
          </button>
        </div>
      </Modal>
    </div>
  );
}
