import { useState, useEffect, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const C = {
  bg:"#F0F2F5", card:"#FFFFFF", accent:"#1A6B5A", accentLight:"#E8F5F0",
  text:"#1A1D21", textMuted:"#6B7280", border:"#E2E5EA",
  danger:"#DC4A4A", dangerLight:"#FEF2F2",
  warning:"#E59500", warningLight:"#FFF8EB",
  success:"#16A34A", successLight:"#F0FDF4",
  purple:"#7C3AED", purpleLight:"#F3EEFF",
  blue:"#2563EB", blueLight:"#EFF6FF",
};

const TODAY = new Date().toISOString().split("T")[0];

function daysElapsed(startDate) {
  const s = new Date(startDate); s.setHours(0,0,0,0);
  const t = new Date(); t.setHours(0,0,0,0);
  return Math.max(1, Math.floor((t-s)/86400000)+1);
}

function formatDateLabel(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate+"T00:00:00");
  return d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
}

function parseDateLabel(label) {
  if (!label) return new Date(0);
  return new Date(label+" 2026");
}

function calcEGFR(cr, age, gender) {
  if (!cr || !age) return null;
  const k = gender==="F" ? 0.7 : 0.9;
  const a = gender==="F" ? -0.241 : -0.302;
  const ratio = cr/k;
  let egfr = 142 * Math.pow(Math.min(ratio,1),a) * Math.pow(Math.max(ratio,1),-1.200) * Math.pow(0.9938,age);
  if (gender==="F") egfr *= 1.012;
  return Math.round(egfr);
}

function calcCorrCa(ca, albumin) {
  if (ca==null || albumin==null) return null;
  return Math.round((ca + 0.8*(4-albumin))*10)/10;
}

function calcCorrNa(na, glucose) {
  if (na==null || glucose==null || glucose<=100) return null;
  return Math.round((na + 1.6*((glucose-100)/100))*10)/10;
}

const LAB_CATEGORIES = [
  { key:"CBC", label:"CBC", fields:[
    {k:"wbc",l:"WBC"},{k:"hgb",l:"HGB"},{k:"hct",l:"HCT"},{k:"plt",l:"PLT"},{k:"mcv",l:"MCV"},{k:"rdw",l:"RDW"},{k:"neut",l:"NEUT%"},{k:"lymph",l:"LYMPH%"},
  ]},
  { key:"Renal", label:"Renal / Electrolytes", fields:[
    {k:"cr",l:"Creatinine"},{k:"bun",l:"BUN"},{k:"na",l:"Sodium"},{k:"k",l:"Potassium"},{k:"cl",l:"Chloride"},{k:"co2",l:"CO2"},{k:"phos",l:"Phosphorus"},{k:"mg",l:"Magnesium"},
  ]},
  { key:"Chem", label:"Chemistry", fields:[
    {k:"glucose",l:"Glucose"},{k:"ca",l:"Calcium"},{k:"albumin",l:"Albumin"},{k:"uric_acid",l:"Uric Acid"},
  ]},
  { key:"LFT", label:"Liver Function (LFT)", fields:[
    {k:"alt",l:"ALT"},{k:"ast",l:"AST"},{k:"alp",l:"ALP"},{k:"ggt",l:"GGT"},{k:"t_bili",l:"T.Bili"},{k:"d_bili",l:"D.Bili"},
  ]},
  { key:"Lipid", label:"Lipid Panel", fields:[
    {k:"chol",l:"Total Chol"},{k:"ldl",l:"LDL"},{k:"hdl",l:"HDL"},{k:"tg",l:"Triglycerides"},
  ]},
  { key:"Other", label:"Other", fields:[
    {k:"lactate",l:"Lactate"},{k:"lipase",l:"Lipase"},{k:"trop",l:"Troponin"},{k:"bnp",l:"BNP"},{k:"inr",l:"INR"},{k:"ptt",l:"PTT"},
  ]},
];

const ALL_LAB_KEYS = LAB_CATEGORIES.flatMap(c=>c.fields.map(f=>f.k));

const LAB_GROUPS_CHART = {
  CBC:{keys:["wbc","hgb","plt"],colors:["#DC4A4A","#1A6B5A","#7C3AED"],units:{wbc:"K/uL",hgb:"g/dL",plt:"K/uL"}},
  BMP:{keys:["na","k","cr","bun","glucose"],colors:["#E59500","#1A6B5A","#DC4A4A","#7C3AED","#3B82F6"],units:{na:"mEq/L",k:"mEq/L",cr:"mg/dL",bun:"mg/dL",glucose:"mg/dL"}},
  Other:{keys:["lactate","lipase","trop"],colors:["#DC4A4A","#E59500","#7C3AED"],units:{lactate:"mmol/L",lipase:"U/L",trop:"ng/mL"}},
};

const QUICK_TASKS = ["Order AM labs","Call family","Remove foley","Follow-up cultures","Repeat CXR","Check I/Os","Ambulate patient","Wound care","Nutrition consult","PT/OT consult"];
const FREQ_OPTIONS = ["Daily","BID","TID","QID","Q8H","Q12H","PRN","Stat","Once","Weekly","Other"];
const ROUTE_OPTIONS = ["PO","IV","SQ","IM","Inhaled","Topical","SL"];
const CODE_OPTIONS = ["Full Code","DNR","DNI","DNR/DNI","Comfort Care"];
const ISOLATION_OPTIONS = ["none","Contact","Droplet","Airborne","Strict"];

const SAMPLE_PATIENTS = [
  {
    id:1, name:"Ahmed Al-Rashid", age:62, gender:"M", room:"4-201A", mrn:"MRN-10042",
    admitDate:"2026-03-05", dx:"Community-Acquired Pneumonia", specialty:"Internal Medicine", consultant:"Dr. Khalid",
    pmh:["HTN","DM Type 2","CKD Stage 3"], allergies:["Penicillin"], code:"Full Code", isolation:"none",
    hpi:"62-year-old male with HTN, DM2, and CKD stage 3 presenting with 3 days of productive cough, fever to 38.9°C, and pleuritic right-sided chest pain. Started on empiric ceftriaxone. Creatinine trending down. Clinically improving.",
    labs:[
      {date:"Mar 5",wbc:18.2,hgb:11.1,plt:220,na:138,k:4.1,cr:1.8,bun:32,glucose:210,lactate:2.8},
      {date:"Mar 6",wbc:15.4,hgb:10.8,plt:215,na:139,k:3.9,cr:1.7,bun:29,glucose:185,lactate:2.1},
      {date:"Mar 7",wbc:12.1,hgb:10.9,plt:225,na:140,k:4.0,cr:1.6,bun:26,glucose:162,lactate:1.5},
      {date:"Mar 8",wbc:9.8,hgb:11.0,plt:230,na:141,k:4.2,cr:1.5,bun:24,glucose:148,lactate:1.1},
      {date:"Mar 9",wbc:8.2,hgb:11.2,plt:235,na:140,k:4.0,cr:1.4,bun:22,glucose:135,lactate:0.9},
    ],
    cultures:[{date:"Mar 5",type:"Blood Cx",result:"Strep pneumoniae – sensitive to ceftriaxone"}],
    assessments:[
      {id:1,problem:"CAP",plan:"Ceftriaxone 1g IV q24h – Day 5. De-escalate to PO amoxicillin if afebrile x 48h.",status:"active",linkedLabs:["wbc","lactate"]},
      {id:2,problem:"AKI on CKD",plan:"Cr trending down. Continue gentle IVF. Renally dose all meds.",status:"active",linkedLabs:["cr","bun"]},
      {id:3,problem:"DM Type 2",plan:"Insulin sliding scale + basal 16u qHS. Glucose improving.",status:"active",linkedLabs:["glucose"]},
    ],
    imaging:[
      {id:101,date:"Mar 5",type:"CXR",conclusion:"Right lower lobe consolidation consistent with pneumonia. No effusion."},
      {id:102,date:"Mar 7",type:"CXR",conclusion:"Interval improvement of RLL consolidation."},
    ],
    consults:[{id:201,date:"Mar 6",specialty:"Nephrology",note:"AKI likely pre-renal on CKD. Agrees with IVF. No HD needed. Will follow."}],
    antibiotics:[{id:1,name:"Ceftriaxone 1g IV q24h",startDate:"2026-03-05",targetDays:7}],
    medications:[
      {id:1,name:"Metformin",dose:"500mg",freq:"BID",route:"PO",startDate:"2026-03-01"},
      {id:2,name:"Lisinopril",dose:"10mg",freq:"Daily",route:"PO",startDate:"2026-03-01"},
    ],
    tasks:[
      {id:1,text:"Order AM labs",done:false},
      {id:2,text:"Check blood cultures",done:true},
      {id:3,text:"Nephrology follow-up",done:false},
      {id:4,text:"Glucose log review",done:false},
    ],
    discharged:false,
  },
  {
    id:2, name:"Sara Malik", age:45, gender:"F", room:"4-215B", mrn:"MRN-20781",
    admitDate:"2026-03-07", dx:"Acute Pancreatitis", specialty:"Internal Medicine", consultant:"Dr. Fatima",
    pmh:["Cholelithiasis","Obesity","GERD"], allergies:["Sulfa"], code:"Full Code", isolation:"none",
    labs:[
      {date:"Mar 7",wbc:14.5,hgb:13.2,plt:195,na:136,k:3.7,cr:0.9,bun:18,glucose:125,lipase:1850},
      {date:"Mar 8",wbc:12.8,hgb:13.0,plt:190,na:137,k:3.8,cr:0.9,bun:16,glucose:118,lipase:980},
      {date:"Mar 9",wbc:10.2,hgb:13.1,plt:198,na:138,k:3.9,cr:0.8,bun:15,glucose:110,lipase:420},
    ],
    cultures:[],
    assessments:[
      {id:1,problem:"Acute Pancreatitis",plan:"LR at 150 mL/hr. NPO → advance diet as tolerated. Pain control with IV Dilaudid PRN.",status:"active",linkedLabs:["lipase","wbc"]},
      {id:2,problem:"Cholelithiasis",plan:"Surgery consulted for cholecystectomy once pancreatitis resolves.",status:"pending",linkedLabs:[]},
    ],
    hpi:"45-year-old female with known cholelithiasis presenting with acute-onset epigastric pain radiating to the back, nausea, and vomiting. Lipase markedly elevated at 1850. CT confirmed pancreatitis without necrosis. Started on aggressive IV fluids and bowel rest.",
    imaging:[{id:103,date:"Mar 7",type:"CT Abdomen",conclusion:"Peripancreatic fat stranding consistent with acute pancreatitis. No necrosis. Cholelithiasis without cholecystitis."}],
    consults:[{id:202,date:"Mar 7",specialty:"General Surgery",note:"Will plan cholecystectomy once lipase normalizes and tolerating diet."}],
    antibiotics:[],
    medications:[],
    tasks:[
      {id:1,text:"Check lipase trend",done:false},
      {id:2,text:"Advance diet if tolerated",done:false},
      {id:3,text:"Surgery follow-up",done:false},
    ],
    discharged:false,
  },
];

const Icons = {
  back:(<svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M15 19l-7-7 7-7"/></svg>),
  plus:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>),
  check:(<svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>),
  clipboard:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/></svg>),
  lab:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 3h6M12 3v7l5 8H7l5-8V3z"/></svg>),
  image:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>),
  users:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>),
  note:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>),
  trash:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>),
  edit:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>),
  copy:(<svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>),
  task:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="5" width="4" height="4" rx="1"/><path d="M10 7h11M3 12h4M10 12h11M3 19h4M10 19h11"/><rect x="3" y="17" width="4" height="4" rx="1"/></svg>),
  pill:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M10.5 20H4a2 2 0 01-2-2V6a2 2 0 012-2h6.5M13.5 4H20a2 2 0 012 2v12a2 2 0 01-2 2h-6.5M12 4v16"/></svg>),
  link:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>),
  discharge:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>),
  restore:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>),
  meds:(<svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0016.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>),
  chevron:(<svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7"/></svg>),
};

const S = {
  app:{fontFamily:"'DM Sans','Segoe UI',system-ui,sans-serif",background:C.bg,minHeight:"calc(100vh - 120px)",color:C.text,fontSize:14,lineHeight:1.5,position:"relative"},
  header:{background:C.accent,color:"#fff",padding:"16px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",boxShadow:"0 2px 12px rgba(26,107,90,0.25)"},
  headerTitle:{fontSize:18,fontWeight:700,letterSpacing:"-0.02em"},
  headerSub:{fontSize:11,opacity:0.8,marginTop:2},
  body:{padding:"12px 16px 100px"},
  patientCard:{background:C.card,borderRadius:14,padding:"16px 18px",marginBottom:10,border:`1px solid ${C.border}`,cursor:"pointer",transition:"all 0.15s ease",boxShadow:"0 1px 3px rgba(0,0,0,0.04)"},
  patientName:{fontSize:16,fontWeight:700,color:C.text},
  badge:(bg,color)=>({display:"inline-block",padding:"2px 8px",borderRadius:6,fontSize:11,fontWeight:600,background:bg,color,marginRight:6,marginTop:4}),
  tabBar:{display:"flex",gap:4,padding:"8px 16px",background:C.card,borderBottom:`1px solid ${C.border}`,overflowX:"auto"},
  tab:(active)=>({padding:"8px 14px",borderRadius:10,fontSize:12,fontWeight:600,background:active?C.accent:"transparent",color:active?"#fff":C.textMuted,border:"none",cursor:"pointer",whiteSpace:"nowrap",transition:"all 0.15s",display:"flex",alignItems:"center",gap:5}),
  section:{background:C.card,borderRadius:14,padding:"16px 18px",marginBottom:12,border:`1px solid ${C.border}`},
  sectionTitle:{fontSize:13,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.05em",color:C.textMuted,marginBottom:12,display:"flex",alignItems:"center",gap:8},
  input:{width:"100%",padding:"10px 12px",borderRadius:10,border:`1px solid ${C.border}`,fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box",transition:"border 0.15s"},
  textarea:{width:"100%",padding:"10px 12px",borderRadius:10,border:`1px solid ${C.border}`,fontSize:13,fontFamily:"inherit",outline:"none",resize:"vertical",minHeight:70,boxSizing:"border-box"},
  btn:(variant="primary")=>({
    padding:"10px 18px",borderRadius:10,fontSize:13,fontWeight:600,fontFamily:"inherit",border:"none",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6,transition:"all 0.15s",
    ...(variant==="primary"&&{background:C.accent,color:"#fff"}),
    ...(variant==="secondary"&&{background:C.accentLight,color:C.accent}),
    ...(variant==="danger"&&{background:C.dangerLight,color:C.danger}),
    ...(variant==="ghost"&&{background:"transparent",color:C.textMuted,padding:"6px 10px"}),
  }),
  statusDot:(status)=>({width:8,height:8,borderRadius:"50%",background:status==="active"?C.success:status==="pending"?C.warning:C.textMuted,flexShrink:0}),
  fab:{position:"fixed",bottom:24,right:24,width:56,height:56,borderRadius:"50%",background:C.accent,color:"#fff",border:"none",boxShadow:"0 4px 16px rgba(26,107,90,0.35)",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",zIndex:200,transition:"transform 0.15s"},
  modal:{position:"fixed",inset:0,zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center"},
  modalOverlay:{position:"absolute",inset:0,background:"rgba(0,0,0,0.4)"},
  modalContent:{position:"relative",background:C.card,borderRadius:"20px 20px 0 0",padding:"24px 20px 32px",width:"100%",maxWidth:600,maxHeight:"85vh",overflowY:"auto"},
  noteBox:{background:"#F8FAFC",border:`1px solid ${C.border}`,borderRadius:12,padding:16,fontSize:13,lineHeight:1.7,whiteSpace:"pre-wrap",fontFamily:"'DM Mono','Courier New',monospace",maxHeight:400,overflowY:"auto"},
};

function Modal({show,onClose,title,children}){
  if(!show)return null;
  return(
    <div style={S.modal}>
      <div style={S.modalOverlay} onClick={onClose}/>
      <div style={S.modalContent}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <h3 style={{margin:0,fontSize:17,fontWeight:700}}>{title}</h3>
          <button onClick={onClose} style={{...S.btn("ghost"),fontSize:20,padding:4}}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LabTrendsChart({labs,group}){
  const cfg=LAB_GROUPS_CHART[group];
  if(!cfg)return null;
  const availableKeys=cfg.keys.filter(k=>labs.some(l=>l[k]!=null));
  if(availableKeys.length===0)return<p style={{color:C.textMuted,fontSize:12}}>No data for {group}</p>;
  return(
    <div style={{marginBottom:16}}>
      <div style={{fontSize:12,fontWeight:700,color:C.textMuted,marginBottom:8}}>{group}</div>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={labs} margin={{top:5,right:10,left:-15,bottom:5}}>
          <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
          <XAxis dataKey="date" tick={{fontSize:10}}/>
          <YAxis tick={{fontSize:10}}/>
          <Tooltip contentStyle={{borderRadius:10,fontSize:12,border:`1px solid ${C.border}`}} formatter={(val,name)=>[`${val} ${cfg.units[name]||""}`,name.toUpperCase()]}/>
          <Legend iconSize={8} wrapperStyle={{fontSize:10}}/>
          {availableKeys.map(key=>(
            <Line key={key} type="monotone" dataKey={key} name={key.toUpperCase()} stroke={cfg.colors[cfg.keys.indexOf(key)]} strokeWidth={2} dot={{r:3,fill:cfg.colors[cfg.keys.indexOf(key)]}} connectNulls/>
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function LabTable({labs,patient}){
  if(!labs.length)return null;
  const latest=labs[labs.length-1];
  const prev=labs.length>1?labs[labs.length-2]:null;
  const allKeys=[...new Set(labs.flatMap(l=>Object.keys(l).filter(k=>k!=="date")))];
  const egfr=patient&&latest.cr?calcEGFR(latest.cr,patient.age,patient.gender):null;
  const corrCa=latest.ca!=null&&latest.albumin!=null?calcCorrCa(latest.ca,latest.albumin):null;
  const corrNa=latest.na!=null&&latest.glucose!=null?calcCorrNa(latest.na,latest.glucose):null;
  return(
    <div style={{overflowX:"auto",marginBottom:16}}>
      <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
        <thead>
          <tr style={{borderBottom:`2px solid ${C.border}`}}>
            <th style={{textAlign:"left",padding:"6px 8px",color:C.textMuted,fontWeight:600}}>Lab</th>
            <th style={{textAlign:"right",padding:"6px 8px",color:C.textMuted,fontWeight:600}}>Latest</th>
            <th style={{textAlign:"right",padding:"6px 8px",color:C.textMuted,fontWeight:600}}>Prev</th>
            <th style={{textAlign:"center",padding:"6px 8px",color:C.textMuted,fontWeight:600}}>Δ</th>
          </tr>
        </thead>
        <tbody>
          {allKeys.map(key=>{
            const curr=latest[key];const p=prev?prev[key]:null;
            const diff=curr!=null&&p!=null?curr-p:null;
            return(
              <tr key={key} style={{borderBottom:`1px solid ${C.border}`}}>
                <td style={{padding:"6px 8px",fontWeight:600}}>{key.toUpperCase()}</td>
                <td style={{padding:"6px 8px",textAlign:"right",fontWeight:700}}>{curr??"—"}</td>
                <td style={{padding:"6px 8px",textAlign:"right",color:C.textMuted}}>{p??"—"}</td>
                <td style={{padding:"6px 8px",textAlign:"center",fontWeight:600,color:diff>0?C.danger:diff<0?C.success:C.textMuted}}>
                  {diff!=null?`${diff>0?"↑":diff<0?"↓":"→"}${Math.abs(diff).toFixed(1)}`:"—"}
                </td>
              </tr>
            );
          })}
          {egfr!=null&&<tr style={{borderBottom:`1px solid ${C.border}`,background:"#F8F9FF"}}>
            <td style={{padding:"6px 8px",fontWeight:600,color:C.purple,fontStyle:"italic"}}>⚙ eGFR (calc)</td>
            <td style={{padding:"6px 8px",textAlign:"right",fontWeight:700,color:C.purple}}>{egfr}</td>
            <td colSpan={2} style={{padding:"6px 8px",textAlign:"right",color:C.textMuted,fontSize:11}}>mL/min/1.73m²</td>
          </tr>}
          {corrCa!=null&&<tr style={{borderBottom:`1px solid ${C.border}`,background:"#F8F9FF"}}>
            <td style={{padding:"6px 8px",fontWeight:600,color:C.purple,fontStyle:"italic"}}>⚙ CorrCa (calc)</td>
            <td style={{padding:"6px 8px",textAlign:"right",fontWeight:700,color:C.purple}}>{corrCa}</td>
            <td colSpan={2} style={{padding:"6px 8px",textAlign:"right",color:C.textMuted,fontSize:11}}>mg/dL</td>
          </tr>}
          {corrNa!=null&&<tr style={{borderBottom:`1px solid ${C.border}`,background:"#F8F9FF"}}>
            <td style={{padding:"6px 8px",fontWeight:600,color:C.purple,fontStyle:"italic"}}>⚙ CorrNa (calc)</td>
            <td style={{padding:"6px 8px",textAlign:"right",fontWeight:700,color:C.purple}}>{corrNa}</td>
            <td colSpan={2} style={{padding:"6px 8px",textAlign:"right",color:C.textMuted,fontSize:11}}>mEq/L</td>
          </tr>}
        </tbody>
      </table>
    </div>
  );
}

function sanitizePatient(p){
  if(!p)return p;
  const toArr=(v)=>Array.isArray(v)?v:[];
  const toStrArr=(v)=>Array.isArray(v)?v:(typeof v==="string"?v.split(",").map(s=>s.trim()).filter(Boolean):[]);
  return{
    ...p,
    labs:toArr(p.labs),
    cultures:toArr(p.cultures),
    assessments:toArr(p.assessments).map(a=>({...a,linkedLabs:Array.isArray(a.linkedLabs)?a.linkedLabs:[]})),
    imaging:toArr(p.imaging),
    consults:toArr(p.consults),
    antibiotics:toArr(p.antibiotics),
    medications:toArr(p.medications),
    tasks:toArr(p.tasks),
    pmh:toStrArr(p.pmh),
    allergies:toStrArr(p.allergies),
  };
}

function generateNote(patient,options){
  const{showTrends,showLatestLabs,showImaging,showConsults,showCultures}=options;
  const labs=Array.isArray(patient.labs)?patient.labs:[];
  const latest=labs[labs.length-1];
  const dayNum=labs.length;
  const pmh=Array.isArray(patient.pmh)?patient.pmh:(typeof patient.pmh==="string"?patient.pmh.split(",").map(s=>s.trim()).filter(Boolean):[]);
  const allergies=Array.isArray(patient.allergies)?patient.allergies:(typeof patient.allergies==="string"?patient.allergies.split(",").map(s=>s.trim()).filter(Boolean):[]);
  const cultures=Array.isArray(patient.cultures)?patient.cultures:[];
  const assessments=Array.isArray(patient.assessments)?patient.assessments:[];
  const imaging=Array.isArray(patient.imaging)?patient.imaging:[];
  const consults=Array.isArray(patient.consults)?patient.consults:[];
  const medications=Array.isArray(patient.medications)?patient.medications:[];
  const antibiotics=Array.isArray(patient.antibiotics)?patient.antibiotics:[];
  let note="";
  const sp=patient.specialty||"Internal Medicine";
  const con=patient.consultant?`with ${patient.consultant}`:"";
  note+=`${sp} morning round ${con}\n`;
  note+=`══════════════════════════════════\n`;
  note+=`  ${patient.name} | ${patient.age}${patient.gender}`;
  if(patient.mrn)note+=` | ${patient.mrn}`;
  note+=` | Rm ${patient.room}\n`;
  note+=`  Admit: ${patient.admitDate} | ${patient.dx}\n`;
  if(patient.code&&patient.code!=="Full Code")note+=`  Code: ${patient.code}\n`;
  if(patient.isolation&&patient.isolation!=="none")note+=`  Isolation: ${patient.isolation}\n`;
  note+=`══════════════════════════════════\n\n`;
  note+=`PMH: ${pmh.join(", ")}\n`;
  note+=`Allergies: ${allergies.join(", ")}\n`;
  note+=`Code Status: ${patient.code}\n\n`;
  if(patient.hpi){note+=`── HPI ──\n  ${patient.hpi}\n\n`;}
  const allLinkedLabs=assessments.flatMap(a=>a.linkedLabs||[]);
  if(showLatestLabs&&latest){
    const unlinkedKeys=Object.keys(latest).filter(k=>k!=="date"&&!allLinkedLabs.includes(k));
    if(unlinkedKeys.length>0){
      note+=`── LABS (Day ${dayNum}) ──\n`;
      unlinkedKeys.forEach(k=>{
        const v=latest[k];const prev2=labs.length>1?labs[labs.length-2][k]:null;
        const arrow=prev2!=null?(v>prev2?" ↑":v<prev2?" ↓":" →"):"";
        note+=`  ${k.toUpperCase()}: ${v}${arrow}\n`;
      });
      const egfr=calcEGFR(latest.cr,patient.age,patient.gender);
      if(egfr!=null)note+=`  eGFR (calc): ${egfr} mL/min/1.73m²\n`;
      note+="\n";
    }
  }
  if(showTrends&&labs.length>1){
    note+=`── LAB TRENDS (${labs.length} days) ──\n`;
    const keys=[...new Set(labs.flatMap(l=>Object.keys(l).filter(k=>k!=="date")))];
    keys.forEach(k=>{const vals=labs.map(l=>l[k]).filter(v=>v!=null);if(vals.length>1)note+=`  ${k.toUpperCase()}: ${vals.join(" → ")}\n`;});
    note+="\n";
  }
  if(showCultures&&cultures.length>0){
    note+=`── CULTURES ──\n`;
    cultures.forEach(c=>{note+=`  [${c.date}] ${c.type}: ${c.result}\n`;});
    note+="\n";
  }
  if(medications.length>0){
    note+=`── MEDICATIONS ──\n`;
    medications.forEach(m=>{note+=`  ${m.name} ${m.dose} ${m.freq} ${m.route} (since ${m.startDate})\n`;});
    note+="\n";
  }
  if(antibiotics.length>0){
    note+=`── ANTIBIOTICS ──\n`;
    antibiotics.forEach(abx=>{
      const day=daysElapsed(abx.startDate);
      const egfr=calcEGFR(latest?.cr,patient.age,patient.gender);
      note+=`  ${abx.name} — Day ${day} of ${abx.targetDays}`;
      if(egfr!=null)note+=` | eGFR: ${egfr}`;
      note+="\n";
    });
    note+="\n";
  }
  if(assessments.length>0){
    note+=`── ASSESSMENT & PLAN ──\n`;
    assessments.forEach((a,i)=>{
      const icon=a.status==="active"?"●":a.status==="pending"?"◐":"○";
      note+=`\n  ${i+1}. ${a.problem} [${icon} ${a.status}]\n     ${a.plan}\n`;
      if(latest&&a.linkedLabs&&a.linkedLabs.length>0){
        note+=`     Labs: `;
        const labParts=a.linkedLabs.map(k=>{
          const v=latest[k];if(v==null)return null;
          const pv=labs.length>1?labs[labs.length-2][k]:null;
          const arrow=pv!=null?(v>pv?"↑":v<pv?"↓":"→"):"";
          return`${k.toUpperCase()} ${v}${arrow}`;
        }).filter(Boolean);
        note+=labParts.join("  |  ")+"\n";
      }
    });
    note+="\n";
  }
  if(showImaging&&imaging.length>0){
    note+=`── IMAGING ──\n`;
    imaging.forEach(img=>{note+=`  [${img.date}] ${img.type}: ${img.conclusion}\n`;});
    note+="\n";
  }
  if(showConsults&&consults.length>0){
    note+=`── CONSULTATIONS ──\n`;
    consults.forEach(c=>{note+=`  [${c.date}] ${c.specialty}: ${c.note}\n`;});
    note+="\n";
  }
  note+=`══════════════════════════════════\n`;
  note+=`  Generated: ${new Date().toLocaleString()}\n`;
  note+=`══════════════════════════════════`;
  return note;
}

const API_KEY = import.meta.env.VITE_ANTHROPIC_KEY;

async function callClaude(userMsg, systemPrompt) {
  if (!API_KEY) throw new Error("Anthropic API key not configured. Add ANTHROPIC_API_KEY to your Replit Secrets.");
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
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: "user", content: userMsg }],
    }),
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.content?.[0]?.text || "";
}

const IMPORT_SYSTEM_PROMPT = `You are a clinical data extraction assistant. The user will paste raw text from a hospital system — it may be an admission note, patient summary, ward sheet, or any clinical document in any language.

Extract all patient information you can find and return ONLY a valid JSON object (no explanation, no markdown fences, just the raw JSON).

Use this exact schema:
{
  "name": null,
  "age": null,
  "gender": null,
  "room": null,
  "mrn": null,
  "admitDate": null,
  "dx": null,
  "specialty": null,
  "consultant": null,
  "code": null,
  "isolation": null,
  "hpi": null,
  "pmh": [],
  "allergies": [],
  "labs": [],
  "medications": [],
  "antibiotics": [],
  "assessments": [],
  "imaging": [],
  "consults": []
}

Rules:
- Return null for any field not clearly mentioned in the text
- For hpi: extract the narrative history of present illness as a single paragraph string, or null if not found
- For gender: use "M" or "F" only
- For admitDate: use YYYY-MM-DD format; infer the year from context or use the current year
- For code: map to exactly one of: "Full Code", "DNR", "DNI", "DNR/DNI", "Comfort Care", or null
- For isolation: map to exactly one of: "none", "Contact", "Droplet", "Airborne", "Strict", or null
- For pmh: extract as array of short strings e.g. ["HTN", "DM Type 2", "CKD Stage 3"]
- For allergies: extract as array e.g. ["Penicillin", "Sulfa"]
- For labs: each entry is an object with "date" field in "MMM D" format (e.g. "Mar 5") plus numeric values using ONLY these keys: wbc, hgb, hct, plt, mcv, rdw, neut, lymph, cr, bun, na, k, cl, co2, phos, mg, glucose, ca, albumin, uric_acid, alt, ast, alp, ggt, t_bili, d_bili, chol, ldl, hdl, tg, lactate, lipase, trop, bnp, inr, ptt
- For medications: use route values from: PO, IV, SQ, IM, Inhaled, Topical, SL; startDate in YYYY-MM-DD
- For antibiotics: only include antibiotic drugs; startDate in YYYY-MM-DD, targetDays as integer
- For assessments: each has "problem" (short name) and "plan" (management details)
- For imaging: date in "MMM D" format, type is the modality (e.g. "CXR", "CT Abdomen")
- For consults: date in "MMM D" format, specialty is the consulting service name, note is their recommendation
- Do NOT hallucinate — only extract what is explicitly present in the text`;

const BLANK_PATIENT_FORM = {name:"",age:"",gender:"M",room:"",mrn:"",dx:"",admitDate:TODAY,specialty:"Internal Medicine",consultant:"",code:"Full Code",isolation:"none",pmh:"",allergies:"",hpi:""};

export default function RoundingView(){
  const[patients,setPatients]=useState([]);
  const[isLoading,setIsLoading]=useState(true);
  const[isAuthenticated,setIsAuthenticated]=useState(true);
  const[selectedId,setSelectedId]=useState(null);
  const[activeTab,setActiveTab]=useState("overview");
  const[confirmDischargeId,setConfirmDischargeId]=useState(null);
  const[showDischarged,setShowDischarged]=useState(false);
  const[confirmPermDeleteId,setConfirmPermDeleteId]=useState(null);

  const[showAddLab,setShowAddLab]=useState(false);
  const[showAddAssessment,setShowAddAssessment]=useState(false);
  const[showAddImaging,setShowAddImaging]=useState(false);
  const[showAddConsult,setShowAddConsult]=useState(false);
  const[showAddPatient,setShowAddPatient]=useState(false);
  const[showEditPatient,setShowEditPatient]=useState(false);
  const[showAddTask,setShowAddTask]=useState(false);
  const[showAddAbx,setShowAddAbx]=useState(false);
  const[showAddMed,setShowAddMed]=useState(false);
  const[showQuickTasks,setShowQuickTasks]=useState(false);
  const[openLabCats,setOpenLabCats]=useState(()=>Object.fromEntries(LAB_CATEGORIES.map(c=>[c.key,true])));
  const[showImportModal,setShowImportModal]=useState(false);
  const[importText,setImportText]=useState("");
  const[importLoading,setImportLoading]=useState(false);
  const[importError,setImportError]=useState("");
  const[extractedExtras,setExtractedExtras]=useState(null);
  const[extractedFieldCount,setExtractedFieldCount]=useState(0);

  const[generatedNote,setGeneratedNote]=useState("");
  const[copied,setCopied]=useState(false);
  const[noteOptions,setNoteOptions]=useState({showTrends:true,showLatestLabs:true,showImaging:true,showConsults:true,showCultures:true});
  const[linkLabsForAssess,setLinkLabsForAssess]=useState(null);

  const[newLab,setNewLab]=useState({});
  const[newLabDate,setNewLabDate]=useState(TODAY);
  const[newAssessment,setNewAssessment]=useState({problem:"",plan:""});
  const[newImaging,setNewImaging]=useState({type:"",conclusion:"",date:TODAY});
  const[newConsult,setNewConsult]=useState({specialty:"",note:"",date:TODAY});
  const[newPatient,setNewPatient]=useState(BLANK_PATIENT_FORM);
  const[editPatient,setEditPatient]=useState(null);
  const[newTaskText,setNewTaskText]=useState("");
  const[newAbx,setNewAbx]=useState({name:"",startDate:TODAY,targetDays:""});
  const[newMed,setNewMed]=useState({name:"",dose:"",freq:"Daily",route:"PO",startDate:TODAY});

  const[editingAssessment,setEditingAssessment]=useState(null);
  const[editingImaging,setEditingImaging]=useState(null);
  const[editingConsult,setEditingConsult]=useState(null);
  const[editingAbx,setEditingAbx]=useState(null);
  const[editingMed,setEditingMed]=useState(null);

  useEffect(()=>{
    fetch("/api/patients",{credentials:"include"})
      .then(r=>{if(r.status===401){setIsAuthenticated(false);setPatients(SAMPLE_PATIENTS);setIsLoading(false);return null;}return r.json();})
      .then(data=>{if(data){setPatients(data.map(sanitizePatient));setIsLoading(false);}})
      .catch(()=>{setPatients(SAMPLE_PATIENTS);setIsLoading(false);});
  },[]);

  const savePatientToDb=useCallback((updatedPatient)=>{
    if(!isAuthenticated)return;
    const{_dbId,...patientData}=updatedPatient;
    if(_dbId)fetch(`/api/patients/${_dbId}`,{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({patientData})}).catch(()=>{});
  },[isAuthenticated]);

  const patient=patients.find(p=>p.id===selectedId);

  const updatePatient=useCallback((id,fn)=>{
    setPatients(prev=>{
      const next=prev.map(p=>p.id===id?fn({...p}):p);
      const updated=next.find(p=>p.id===id);
      if(updated)savePatientToDb(updated);
      return next;
    });
  },[savePatientToDb]);

  const handleDischarge=(id)=>{
    updatePatient(id,p=>({...p,discharged:true}));
    setConfirmDischargeId(null);
    if(selectedId===id)setSelectedId(null);
  };

  const handleRestore=(id)=>{
    updatePatient(id,p=>({...p,discharged:false}));
  };

  const handlePermDelete=(id)=>{
    const p=patients.find(pt=>pt.id===id);
    if(p?._dbId&&isAuthenticated)fetch(`/api/patients/${p._dbId}`,{method:"DELETE",credentials:"include"}).catch(()=>{});
    setPatients(prev=>prev.filter(pt=>pt.id!==id));
    setConfirmPermDeleteId(null);
  };

  const handleAddLab=()=>{
    const dateLabel=formatDateLabel(newLabDate);
    const entry={date:dateLabel};
    Object.entries(newLab).forEach(([k,v])=>{if(v!=="")entry[k]=parseFloat(v);});
    if(Object.keys(entry).length<=1)return;
    updatePatient(selectedId,p=>{
      const sorted=[...p.labs,entry].sort((a,b)=>parseDateLabel(a.date)-parseDateLabel(b.date));
      return{...p,labs:sorted};
    });
    setNewLab({});setNewLabDate(TODAY);setShowAddLab(false);
  };

  const handleAddAssessment=()=>{
    updatePatient(selectedId,p=>({...p,assessments:[...p.assessments,{...newAssessment,id:Date.now(),status:"active",linkedLabs:[]}]}));
    setNewAssessment({problem:"",plan:""});setShowAddAssessment(false);
  };

  const handleAddImaging=()=>{
    const dateLabel=formatDateLabel(newImaging.date);
    updatePatient(selectedId,p=>({...p,imaging:[...p.imaging,{id:Date.now(),type:newImaging.type,conclusion:newImaging.conclusion,date:dateLabel}]}));
    setNewImaging({type:"",conclusion:"",date:TODAY});setShowAddImaging(false);
  };

  const handleAddConsult=()=>{
    const dateLabel=formatDateLabel(newConsult.date);
    updatePatient(selectedId,p=>({...p,consults:[...p.consults,{id:Date.now(),specialty:newConsult.specialty,note:newConsult.note,date:dateLabel}]}));
    setNewConsult({specialty:"",note:"",date:TODAY});setShowAddConsult(false);
  };

  const handleEditAssessment=()=>{
    if(!editingAssessment)return;
    updatePatient(selectedId,p=>({...p,assessments:p.assessments.map(a=>a.id===editingAssessment.id?{...a,problem:editingAssessment.problem,plan:editingAssessment.plan}:a)}));
    setEditingAssessment(null);
  };

  const handleEditImaging=()=>{
    if(!editingImaging)return;
    updatePatient(selectedId,p=>({...p,imaging:p.imaging.map(img=>img.id===editingImaging.id?{...img,date:formatDateLabel(editingImaging.date),type:editingImaging.type,conclusion:editingImaging.conclusion}:img)}));
    setEditingImaging(null);
  };

  const handleEditConsult=()=>{
    if(!editingConsult)return;
    updatePatient(selectedId,p=>({...p,consults:p.consults.map(c=>c.id===editingConsult.id?{...c,date:formatDateLabel(editingConsult.date),specialty:editingConsult.specialty,note:editingConsult.note}:c)}));
    setEditingConsult(null);
  };

  const handleEditAbx=()=>{
    if(!editingAbx)return;
    updatePatient(selectedId,p=>({...p,antibiotics:p.antibiotics.map(a=>a.id===editingAbx.id?{...a,name:editingAbx.name,startDate:editingAbx.startDate,targetDays:parseInt(editingAbx.targetDays)||7}:a)}));
    setEditingAbx(null);
  };

  const handleEditMed=()=>{
    if(!editingMed)return;
    updatePatient(selectedId,p=>({...p,medications:p.medications.map(m=>m.id===editingMed.id?{...m,name:editingMed.name,dose:editingMed.dose,freq:editingMed.freq,route:editingMed.route,startDate:editingMed.startDate}:m)}));
    setEditingMed(null);
  };

  const deleteImaging=(imgId)=>{
    updatePatient(selectedId,p=>({...p,imaging:p.imaging.filter(img=>img.id!==imgId)}));
  };

  const deleteConsult=(cId)=>{
    updatePatient(selectedId,p=>({...p,consults:p.consults.filter(c=>c.id!==cId)}));
  };

  const handleImport=async()=>{
    if(!importText.trim())return;
    setImportLoading(true);setImportError("");
    try{
      const raw=await callClaude(importText,IMPORT_SYSTEM_PROMPT);
      let json=raw.trim();
      const fence=json.match(/```(?:json)?\s*([\s\S]*?)```/);
      if(fence)json=fence[1].trim();
      const parsed=JSON.parse(json);
      const formValues={
        name:parsed.name||"",
        age:parsed.age!=null?String(parsed.age):"",
        gender:parsed.gender==="F"?"F":"M",
        room:parsed.room||"",
        mrn:parsed.mrn||"",
        admitDate:parsed.admitDate||TODAY,
        dx:parsed.dx||"",
        specialty:parsed.specialty||"Internal Medicine",
        consultant:parsed.consultant||"",
        code:CODE_OPTIONS.includes(parsed.code)?parsed.code:"Full Code",
        isolation:ISOLATION_OPTIONS.includes(parsed.isolation)?parsed.isolation:"none",
        pmh:Array.isArray(parsed.pmh)?parsed.pmh.join(", "):"",
        allergies:Array.isArray(parsed.allergies)?parsed.allergies.join(", "):"",
        hpi:parsed.hpi||"",
      };
      const extras={
        labs:Array.isArray(parsed.labs)?parsed.labs:[],
        assessments:(Array.isArray(parsed.assessments)?parsed.assessments:[]).map(a=>({...a,id:Date.now()+Math.random(),status:"active",linkedLabs:[]})),
        imaging:(Array.isArray(parsed.imaging)?parsed.imaging:[]).map(img=>({...img,id:Date.now()+Math.random()})),
        consults:(Array.isArray(parsed.consults)?parsed.consults:[]).map(c=>({...c,id:Date.now()+Math.random()})),
        medications:(Array.isArray(parsed.medications)?parsed.medications:[]).map(m=>({...m,id:Date.now()+Math.random()})),
        antibiotics:(Array.isArray(parsed.antibiotics)?parsed.antibiotics:[]).map(a=>({...a,id:Date.now()+Math.random(),targetDays:parseInt(a.targetDays)||7})),
      };
      const count=[
        formValues.name,formValues.age,formValues.room,formValues.mrn,formValues.dx,
        formValues.consultant,formValues.pmh,formValues.allergies,
      ].filter(Boolean).length
        + (parsed.code?1:0)+(parsed.isolation&&parsed.isolation!=="none"?1:0)
        + extras.labs.length+extras.assessments.length+extras.imaging.length
        + extras.consults.length+extras.medications.length+extras.antibiotics.length;
      setNewPatient(formValues);
      setExtractedExtras(extras);
      setExtractedFieldCount(count);
      setShowImportModal(false);
      setImportText("");
      setShowAddPatient(true);
    }catch(err){
      setImportError(err.message||"Could not parse patient data. Check the text and try again.");
    }finally{
      setImportLoading(false);
    }
  };

  const handleAddPatient=async()=>{
    const np={
      id:Date.now(),name:newPatient.name,age:parseInt(newPatient.age)||0,gender:newPatient.gender,
      room:newPatient.room,mrn:newPatient.mrn,admitDate:newPatient.admitDate||TODAY,dx:newPatient.dx,
      specialty:newPatient.specialty,consultant:newPatient.consultant,code:newPatient.code,isolation:newPatient.isolation,
      pmh:newPatient.pmh.split(",").map(s=>s.trim()).filter(Boolean),
      allergies:newPatient.allergies.split(",").map(s=>s.trim()).filter(Boolean),
      hpi:newPatient.hpi||"",
      labs:extractedExtras?.labs||[],
      cultures:[],
      assessments:extractedExtras?.assessments||[],
      imaging:extractedExtras?.imaging||[],
      consults:extractedExtras?.consults||[],
      antibiotics:extractedExtras?.antibiotics||[],
      medications:extractedExtras?.medications||[],
      tasks:[],discharged:false,
    };
    if(isAuthenticated){
      try{const r=await fetch("/api/patients",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({patientData:np})});const saved=await r.json();setPatients(prev=>[...prev,sanitizePatient(saved)]);}
      catch{setPatients(prev=>[...prev,sanitizePatient(np)]);}
    }else{setPatients(prev=>[...prev,sanitizePatient(np)]);}
    setNewPatient(BLANK_PATIENT_FORM);setExtractedExtras(null);setExtractedFieldCount(0);setShowAddPatient(false);
  };

  const handleEditPatient=()=>{
    if(!editPatient)return;
    updatePatient(selectedId,p=>({
      ...p,
      name:editPatient.name,age:parseInt(editPatient.age)||p.age,gender:editPatient.gender,
      room:editPatient.room,mrn:editPatient.mrn,admitDate:editPatient.admitDate,dx:editPatient.dx,
      specialty:editPatient.specialty,consultant:editPatient.consultant,code:editPatient.code,isolation:editPatient.isolation,
      pmh:editPatient.pmh.split(",").map(s=>s.trim()).filter(Boolean),
      allergies:editPatient.allergies.split(",").map(s=>s.trim()).filter(Boolean),
      hpi:editPatient.hpi||"",
    }));
    setShowEditPatient(false);setEditPatient(null);
  };

  const openEditModal=()=>{
    setEditPatient({
      name:patient.name,age:String(patient.age),gender:patient.gender,room:patient.room,mrn:patient.mrn||"",
      admitDate:patient.admitDate,dx:patient.dx,specialty:patient.specialty||"",consultant:patient.consultant||"",
      code:patient.code,isolation:patient.isolation||"none",
      pmh:(patient.pmh||[]).join(", "),allergies:(patient.allergies||[]).join(", "),
      hpi:patient.hpi||"",
    });
    setShowEditPatient(true);
  };

  const handleAddTask=(text)=>{
    if(!text.trim())return;
    updatePatient(selectedId,p=>({...p,tasks:[...(p.tasks||[]),{id:Date.now(),text:text.trim(),done:false}]}));
    setNewTaskText("");setShowAddTask(false);setShowQuickTasks(false);
  };
  const toggleTask=(taskId)=>updatePatient(selectedId,p=>({...p,tasks:p.tasks.map(t=>t.id===taskId?{...t,done:!t.done}:t)}));
  const deleteTask=(taskId)=>updatePatient(selectedId,p=>({...p,tasks:p.tasks.filter(t=>t.id!==taskId)}));
  const resetTasks=()=>updatePatient(selectedId,p=>({...p,tasks:p.tasks.map(t=>({...t,done:false}))}));

  const handleAddAbx=()=>{
    if(!newAbx.name||!newAbx.targetDays)return;
    updatePatient(selectedId,p=>({...p,antibiotics:[...(p.antibiotics||[]),{id:Date.now(),...newAbx,targetDays:parseInt(newAbx.targetDays)}]}));
    setNewAbx({name:"",startDate:TODAY,targetDays:""});setShowAddAbx(false);
  };
  const deleteAbx=(abxId)=>updatePatient(selectedId,p=>({...p,antibiotics:p.antibiotics.filter(a=>a.id!==abxId)}));

  const handleAddMed=()=>{
    if(!newMed.name)return;
    updatePatient(selectedId,p=>({...p,medications:[...(p.medications||[]),{id:Date.now(),...newMed}]}));
    setNewMed({name:"",dose:"",freq:"Daily",route:"PO",startDate:TODAY});setShowAddMed(false);
  };
  const deleteMed=(medId)=>updatePatient(selectedId,p=>({...p,medications:(p.medications||[]).filter(m=>m.id!==medId)}));

  const toggleLabLink=(assessId,labKey)=>{
    updatePatient(selectedId,p=>({...p,assessments:p.assessments.map(a=>{
      if(a.id!==assessId)return a;
      const linked=a.linkedLabs||[];
      return{...a,linkedLabs:linked.includes(labKey)?linked.filter(k=>k!==labKey):[...linked,labKey]};
    })}));
  };
  const toggleAssessmentStatus=(assessId)=>{
    updatePatient(selectedId,p=>({...p,assessments:p.assessments.map(a=>a.id===assessId?{...a,status:a.status==="active"?"completed":a.status==="completed"?"pending":"active"}:a)}));
  };
  const deleteAssessment=(assessId)=>updatePatient(selectedId,p=>({...p,assessments:p.assessments.filter(a=>a.id!==assessId)}));

  const handleGenerateNote=()=>setGeneratedNote(generateNote(patient,noteOptions));
  const handleCopyNote=async()=>{
    try{await navigator.clipboard.writeText(generatedNote);}
    catch{const ta=document.createElement("textarea");ta.value=generatedNote;document.body.appendChild(ta);ta.select();document.execCommand("copy");document.body.removeChild(ta);}
    setCopied(true);setTimeout(()=>setCopied(false),2000);
  };

  if(isLoading)return(
    <div style={{...S.app,display:"flex",alignItems:"center",justifyContent:"center",minHeight:200}}>
      <div style={{color:C.textMuted,fontSize:14}}>Loading patients...</div>
    </div>
  );

  /* ── Patient List View ── */
  if(!selectedId){
    const active=patients.filter(p=>!p.discharged);
    const discharged=patients.filter(p=>p.discharged);
    return(
      <div style={S.app}>
        <div style={S.header}>
          <div>
            <div style={S.headerTitle}>Rounding</div>
            <div style={S.headerSub}>Internal Medicine · {new Date().toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"})}</div>
          </div>
          <div style={{...S.badge(C.accentLight,C.accent),fontSize:13,fontWeight:700}}>{active.length} pts</div>
        </div>
        <div style={S.body}>
          {!isAuthenticated&&(
            <div style={{background:C.warningLight,border:`1px solid ${C.warning}`,borderRadius:10,padding:"10px 14px",marginBottom:12,fontSize:12,color:C.warning,fontWeight:600,display:"flex",alignItems:"center",gap:8}}>
              <span>⚠️</span> Sign in to save your patients across sessions. Currently showing demo data.
            </div>
          )}
          <div style={{fontSize:12,fontWeight:600,color:C.textMuted,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:10}}>My Patients</div>

          {active.map(p=>(
            <div key={p.id} style={S.patientCard}
              onClick={()=>{setSelectedId(p.id);setActiveTab("overview");}}
              onMouseEnter={e=>{e.currentTarget.style.borderColor=C.accent;e.currentTarget.style.transform="translateY(-1px)";}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor=C.border;e.currentTarget.style.transform="none";}}
            >
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <div>
                  <div style={S.patientName}>{p.name}</div>
                  <div style={{fontSize:12,color:C.textMuted,marginTop:2}}>
                    {p.age}{p.gender}{p.mrn?` · ${p.mrn}`:""} · Rm {p.room} · Admit {p.admitDate}
                  </div>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{...S.badge(C.accentLight,C.accent)}}>{p.code}</div>
                  {confirmDischargeId===p.id?(
                    <div style={{display:"flex",gap:4}} onClick={e=>e.stopPropagation()}>
                      <button style={{...S.btn("danger"),padding:"4px 10px",fontSize:11}} onClick={()=>handleDischarge(p.id)}>Confirm DC</button>
                      <button style={{...S.btn("ghost"),padding:"4px 8px",fontSize:11}} onClick={()=>setConfirmDischargeId(null)}>Cancel</button>
                    </div>
                  ):(
                    <button style={{...S.btn("ghost"),color:C.danger,padding:"4px 8px",fontSize:11,display:"flex",alignItems:"center",gap:4}} onClick={e=>{e.stopPropagation();setConfirmDischargeId(p.id);}} title="Discharge">
                      {Icons.discharge} DC
                    </button>
                  )}
                </div>
              </div>
              <div style={{marginTop:8}}>
                <span style={S.badge(C.warningLight,C.warning)}>{p.dx}</span>
                {p.isolation&&p.isolation!=="none"&&<span style={S.badge(C.dangerLight,C.danger)}>🔒 {p.isolation}</span>}
                {p.assessments.filter(a=>a.status==="active").length>0&&<span style={S.badge(C.successLight,C.success)}>{p.assessments.filter(a=>a.status==="active").length} active problems</span>}
                {(p.tasks||[]).filter(t=>!t.done).length>0&&<span style={S.badge(C.purpleLight,C.purple)}>{p.tasks.filter(t=>!t.done).length} tasks pending</span>}
              </div>
            </div>
          ))}

          {discharged.length>0&&(
            <div style={{marginTop:16}}>
              <button style={{...S.btn("ghost"),fontSize:12,color:C.textMuted,display:"flex",alignItems:"center",gap:6,marginBottom:8}} onClick={()=>setShowDischarged(!showDischarged)}>
                <span style={{transform:showDischarged?"rotate(0)":"rotate(-90deg)",display:"inline-block",transition:"transform 0.2s"}}>{Icons.chevron}</span>
                Discharged Patients ({discharged.length})
              </button>
              {showDischarged&&discharged.map(p=>(
                <div key={p.id} style={{...S.patientCard,opacity:0.65,background:"#F5F5F5",cursor:"default"}} onClick={e=>e.stopPropagation()}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div>
                      <div style={{...S.patientName,color:C.textMuted}}>{p.name}</div>
                      <div style={{fontSize:12,color:C.textMuted,marginTop:2}}>{p.age}{p.gender} · Rm {p.room} · {p.dx}</div>
                    </div>
                    <div style={{display:"flex",gap:6}}>
                      <button style={{...S.btn("secondary"),padding:"4px 10px",fontSize:11,display:"flex",alignItems:"center",gap:4}} onClick={()=>handleRestore(p.id)}>{Icons.restore} Restore</button>
                      {confirmPermDeleteId===p.id?(
                        <div style={{display:"flex",gap:4}}>
                          <button style={{...S.btn("danger"),padding:"4px 10px",fontSize:11}} onClick={()=>handlePermDelete(p.id)}>Delete Forever</button>
                          <button style={{...S.btn("ghost"),padding:"4px 8px",fontSize:11}} onClick={()=>setConfirmPermDeleteId(null)}>Cancel</button>
                        </div>
                      ):(
                        <button style={{...S.btn("ghost"),color:C.danger,padding:"4px 8px",fontSize:11}} onClick={()=>setConfirmPermDeleteId(p.id)}>{Icons.trash}</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{position:"fixed",bottom:24,right:24,display:"flex",flexDirection:"column",alignItems:"flex-end",gap:12,zIndex:200}}>
          <button
            style={{background:C.card,color:C.accent,border:`2px solid ${C.accent}`,borderRadius:24,padding:"10px 18px",fontFamily:"inherit",fontSize:13,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",gap:7,boxShadow:"0 2px 12px rgba(26,107,90,0.15)"}}
            onClick={()=>{setImportError("");setShowImportModal(true);}}
            title="Import from text"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path d="M12 2a10 10 0 100 20A10 10 0 0012 2z"/><path d="M12 8v8M8 12l4 4 4-4"/></svg>
            Import from Text
          </button>
          <button style={S.fab} onClick={()=>{setExtractedExtras(null);setExtractedFieldCount(0);setNewPatient(BLANK_PATIENT_FORM);setShowAddPatient(true);}} title="Add Patient">
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>

        <Modal show={showImportModal} onClose={()=>setShowImportModal(false)} title="Import Patient from Text">
          <p style={{fontSize:13,color:C.textMuted,margin:"0 0 12px",lineHeight:1.6}}>
            Paste any patient text — admission note, ward summary, hospital printout. AI will extract and fill in all fields it can find.
          </p>
          <textarea
            style={{...S.textarea,minHeight:220,fontFamily:"inherit",fontSize:13}}
            placeholder={"Patient Name: Ahmed Al-Rashid\nAge: 62, Male, Room 4-201A\nAdmit Date: March 5, 2026\nDiagnosis: Community-Acquired Pneumonia\nPMH: HTN, DM Type 2, CKD Stage 3\nAllergies: Penicillin\n\nLabs (Mar 5): WBC 18.2, Hgb 11.1, Cr 1.8, Na 138..."}
            value={importText}
            onChange={e=>setImportText(e.target.value)}
          />
          {importError&&(
            <div style={{background:C.dangerLight,border:`1px solid ${C.danger}`,borderRadius:8,padding:"10px 14px",fontSize:12,color:C.danger,marginTop:10,fontWeight:600}}>
              ⚠ {importError}
            </div>
          )}
          <button
            style={{...S.btn("primary"),width:"100%",justifyContent:"center",marginTop:14,opacity:importLoading||!importText.trim()?0.6:1}}
            onClick={handleImport}
            disabled={importLoading||!importText.trim()}
          >
            {importLoading?(
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{animation:"spin 1s linear infinite"}}>
                  <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeOpacity="0.25"/><path d="M21 12a9 9 0 00-9-9"/>
                </svg>
                Extracting...
              </>
            ):(
              <>
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M12 2a10 10 0 100 20A10 10 0 0012 2z"/><path d="M9 12l2 2 4-4"/></svg>
                Extract with AI
              </>
            )}
          </button>
          <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
        </Modal>

        <Modal show={showAddPatient} onClose={()=>{setShowAddPatient(false);setExtractedExtras(null);setExtractedFieldCount(0);setNewPatient(BLANK_PATIENT_FORM);}} title="New Patient">
          {extractedExtras&&extractedFieldCount>0&&(
            <div style={{background:C.successLight,border:`1px solid ${C.success}`,borderRadius:10,padding:"10px 14px",fontSize:12,fontWeight:700,color:C.success,marginBottom:14,display:"flex",alignItems:"center",gap:8}}>
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
              AI extracted {extractedFieldCount} items from your text — review and correct below, then save.
            </div>
          )}
          <PatientForm values={newPatient} onChange={setNewPatient}/>
          {extractedExtras&&(extractedExtras.labs.length>0||extractedExtras.assessments.length>0||extractedExtras.medications.length>0||extractedExtras.antibiotics.length>0||extractedExtras.imaging.length>0||extractedExtras.consults.length>0)&&(
            <div style={{background:C.accentLight,border:`1px solid ${C.accent}`,borderRadius:10,padding:"12px 14px",marginTop:12,fontSize:12}}>
              <div style={{fontWeight:700,color:C.accent,marginBottom:6}}>Also importing:</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                {extractedExtras.labs.length>0&&<span style={S.badge(C.successLight,C.success)}>{extractedExtras.labs.length} lab entries</span>}
                {extractedExtras.assessments.length>0&&<span style={S.badge(C.warningLight,C.warning)}>{extractedExtras.assessments.length} problems</span>}
                {extractedExtras.medications.length>0&&<span style={S.badge(C.purpleLight,C.purple)}>{extractedExtras.medications.length} medications</span>}
                {extractedExtras.antibiotics.length>0&&<span style={S.badge(C.dangerLight,C.danger)}>{extractedExtras.antibiotics.length} antibiotics</span>}
                {extractedExtras.imaging.length>0&&<span style={S.badge(C.blueLight,C.blue)}>{extractedExtras.imaging.length} imaging</span>}
                {extractedExtras.consults.length>0&&<span style={S.badge(C.accentLight,C.accent)}>{extractedExtras.consults.length} consults</span>}
              </div>
            </div>
          )}
          <button style={{...S.btn("primary"),width:"100%",justifyContent:"center",marginTop:12}} onClick={handleAddPatient} disabled={!newPatient.name}>{Icons.plus} Add Patient</button>
        </Modal>
      </div>
    );
  }

  /* ── Patient Detail View ── */
  const safeLabs=Array.isArray(patient.labs)?patient.labs:[];
  const patientLabKeys=safeLabs.length>0?[...new Set(safeLabs.flatMap(l=>Object.keys(l).filter(k=>k!=="date")))]:[];
  const latestLab=safeLabs.length>0?safeLabs[safeLabs.length-1]:null;
  const currentEgfr=latestLab?.cr?calcEGFR(latestLab.cr,patient.age,patient.gender):null;

  const tabs=[
    {key:"overview",label:"Overview",icon:Icons.clipboard},
    {key:"tasks",label:"Tasks",icon:Icons.task},
    {key:"labs",label:"Labs",icon:Icons.lab},
    {key:"plan",label:"A/P",icon:Icons.edit},
    {key:"meds",label:"Meds",icon:Icons.meds},
    {key:"abx",label:"Abx",icon:Icons.pill},
    {key:"imaging",label:"Imaging",icon:Icons.image},
    {key:"consults",label:"Consults",icon:Icons.users},
    {key:"note",label:"Note",icon:Icons.note},
  ];

  return(
    <div style={S.app}>
      <div style={S.header}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <button onClick={()=>setSelectedId(null)} style={{background:"none",border:"none",color:"#fff",cursor:"pointer",padding:4,display:"flex"}}>{Icons.back}</button>
          <div>
            <div style={{...S.headerTitle,display:"flex",alignItems:"center",gap:8}}>
              {patient.name}
              <button onClick={openEditModal} style={{background:"rgba(255,255,255,0.15)",border:"none",color:"#fff",borderRadius:6,padding:"3px 6px",cursor:"pointer",display:"flex",alignItems:"center"}} title="Edit patient info">
                {Icons.edit}
              </button>
            </div>
            <div style={S.headerSub}>
              {patient.age}{patient.gender}{patient.mrn?` · ${patient.mrn}`:""} · Rm {patient.room} · Day {safeLabs.length}
              {patient.isolation&&patient.isolation!=="none"&&<span style={{marginLeft:6,background:"rgba(255,255,255,0.15)",padding:"1px 6px",borderRadius:4}}>🔒 {patient.isolation}</span>}
            </div>
          </div>
        </div>
        <div style={S.badge(C.accentLight,C.accent)}>{patient.code}</div>
      </div>

      <div style={S.tabBar}>
        {tabs.map(t=>(<button key={t.key} style={S.tab(activeTab===t.key)} onClick={()=>setActiveTab(t.key)}>{t.icon} {t.label}</button>))}
      </div>

      <div style={S.body}>

        {/* ── Overview ── */}
        {activeTab==="overview"&&(
          <>
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.clipboard} Patient Summary</div>
              <div style={{display:"grid",gap:8}}>
                <div><span style={{fontWeight:600,color:C.textMuted}}>Dx:</span> {patient.dx}</div>
                {patient.mrn&&<div><span style={{fontWeight:600,color:C.textMuted}}>MRN:</span> {patient.mrn}</div>}
                <div><span style={{fontWeight:600,color:C.textMuted}}>Admit:</span> {patient.admitDate}</div>
                {patient.specialty&&<div><span style={{fontWeight:600,color:C.textMuted}}>Specialty:</span> {patient.specialty}</div>}
                {patient.consultant&&<div><span style={{fontWeight:600,color:C.textMuted}}>Consultant:</span> {patient.consultant}</div>}
                <div><span style={{fontWeight:600,color:C.textMuted}}>Code:</span> {patient.code}</div>
                {patient.isolation&&patient.isolation!=="none"&&<div><span style={{fontWeight:600,color:C.textMuted}}>Isolation:</span> <span style={{color:C.danger,fontWeight:600}}>🔒 {patient.isolation}</span></div>}
                <div><span style={{fontWeight:600,color:C.textMuted}}>PMH:</span> {(Array.isArray(patient.pmh)?patient.pmh:[]).join(", ")}</div>
                <div><span style={{fontWeight:600,color:C.textMuted}}>Allergies:</span>{" "}{(Array.isArray(patient.allergies)?patient.allergies:[]).map(a=><span key={a} style={S.badge(C.dangerLight,C.danger)}>{a}</span>)}</div>
                {patient.hpi&&(
                  <div style={{marginTop:8,paddingTop:8,borderTop:`1px solid ${C.border}`}}>
                    <div style={{fontWeight:600,color:C.textMuted,marginBottom:4}}>HPI:</div>
                    <div style={{fontSize:13,lineHeight:1.7,color:C.text}}>{patient.hpi}</div>
                  </div>
                )}
              </div>
            </div>
            {safeLabs.length>0&&(
              <div style={S.section}>
                <div style={S.sectionTitle}>{Icons.lab} Latest Labs</div>
                <LabTable labs={safeLabs} patient={patient}/>
              </div>
            )}
            {(patient.antibiotics||[]).length>0&&(
              <div style={S.section}>
                <div style={S.sectionTitle}>{Icons.pill} Antibiotics</div>
                {currentEgfr!=null&&(
                  <div style={{background:currentEgfr<60?C.warningLight:C.successLight,border:`1px solid ${currentEgfr<60?C.warning:C.success}`,borderRadius:8,padding:"6px 12px",fontSize:12,fontWeight:700,color:currentEgfr<60?C.warning:C.success,marginBottom:10}}>
                    Latest eGFR: {currentEgfr} mL/min/1.73m²
                  </div>
                )}
                {(patient.antibiotics||[]).map(abx=>{
                  const day=daysElapsed(abx.startDate);const pct=Math.min(100,(day/abx.targetDays)*100);const barColor=pct<50?C.success:pct<85?C.warning:C.danger;
                  return(<div key={abx.id} style={{marginBottom:12}}>
                    <div style={{display:"flex",justifyContent:"space-between",fontSize:13,fontWeight:600,marginBottom:4}}><span>{abx.name}</span><span style={{color:barColor}}>Day {day} of {abx.targetDays}</span></div>
                    <div style={{height:8,background:C.border,borderRadius:4,overflow:"hidden"}}><div style={{width:`${pct}%`,height:"100%",background:barColor,borderRadius:4,transition:"width 0.3s"}}/></div>
                  </div>);
                })}
              </div>
            )}
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.edit} Active Problems ({(patient.assessments||[]).filter(a=>a.status==="active").length})</div>
              {(patient.assessments||[]).filter(a=>a.status==="active").map(a=>(
                <div key={a.id} style={{padding:"8px 0",borderBottom:`1px solid ${C.border}`}}>
                  <div style={{fontWeight:700,fontSize:13}}>{a.problem}</div>
                  <div style={{fontSize:12,color:C.textMuted,marginTop:2}}>{a.plan}</div>
                </div>
              ))}
              {(patient.assessments||[]).filter(a=>a.status==="active").length===0&&<div style={{color:C.textMuted,fontSize:13}}>No active problems</div>}
            </div>
            {(patient.imaging||[]).length>0&&(
              <div style={S.section}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                  <div style={S.sectionTitle}>{Icons.image} Recent Imaging</div>
                  <button style={{...S.btn("ghost"),fontSize:12}} onClick={()=>setActiveTab("imaging")}>See all →</button>
                </div>
                {[...(patient.imaging||[])].reverse().slice(0,2).map((img,i)=>(
                  <div key={i} style={{padding:"8px 0",borderBottom:i<1?`1px solid ${C.border}`:"none"}}>
                    <div style={{fontWeight:600,fontSize:12,color:C.textMuted}}>[{img.date}] {img.type}</div>
                    <div style={{fontSize:12,marginTop:2}}>{(img.conclusion||"").length>80?(img.conclusion||"").slice(0,80)+"…":(img.conclusion||"")}</div>
                  </div>
                ))}
              </div>
            )}
            {(patient.consults||[]).length>0&&(
              <div style={S.section}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                  <div style={S.sectionTitle}>{Icons.users} Consultations</div>
                  <button style={{...S.btn("ghost"),fontSize:12}} onClick={()=>setActiveTab("consults")}>See all →</button>
                </div>
                {(patient.consults||[]).map((c,i)=>(
                  <div key={i} style={{padding:"8px 0",borderBottom:i<(patient.consults||[]).length-1?`1px solid ${C.border}`:"none"}}>
                    <div style={{fontWeight:700,fontSize:13}}>{c.specialty} <span style={{fontWeight:400,color:C.textMuted,fontSize:12}}>[{c.date}]</span></div>
                    <div style={{fontSize:12,color:C.textMuted,marginTop:2}}>{(c.note||"").length>60?(c.note||"").slice(0,60)+"…":(c.note||"")}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Tasks ── */}
        {activeTab==="tasks"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>{(patient.tasks||[]).filter(t=>!t.done).length} PENDING · {(patient.tasks||[]).filter(t=>t.done).length} DONE</div>
              <div style={{display:"flex",gap:6}}>
                <button style={{...S.btn("ghost"),fontSize:11,padding:"4px 8px",color:C.textMuted}} onClick={resetTasks}>Reset All</button>
                <button style={S.btn("secondary")} onClick={()=>setShowQuickTasks(!showQuickTasks)}>{Icons.plus} Quick Add</button>
                <button style={S.btn("secondary")} onClick={()=>setShowAddTask(true)}>{Icons.plus} Custom</button>
              </div>
            </div>
            {showQuickTasks&&(
              <div style={{...S.section,marginBottom:12}}>
                <div style={{fontSize:12,fontWeight:700,color:C.textMuted,marginBottom:8}}>COMMON TASKS</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                  {QUICK_TASKS.map(t=>(<button key={t} style={{...S.btn("secondary"),padding:"5px 10px",fontSize:11}} onClick={()=>handleAddTask(t)}>{t}</button>))}
                </div>
              </div>
            )}
            {(patient.tasks||[]).length===0&&<div style={{...S.section,color:C.textMuted,textAlign:"center"}}>No tasks yet — use Quick Add to get started</div>}
            {(patient.tasks||[]).map(t=>(
              <div key={t.id} style={{...S.section,padding:"12px 16px",display:"flex",alignItems:"center",gap:12,opacity:t.done?0.6:1,borderLeft:`4px solid ${t.done?C.textMuted:C.purple}`}}>
                <input type="checkbox" checked={t.done} onChange={()=>toggleTask(t.id)} style={{width:18,height:18,accentColor:C.accent,cursor:"pointer",flexShrink:0}}/>
                <span style={{flex:1,fontSize:13,fontWeight:500,textDecoration:t.done?"line-through":"none",color:t.done?C.textMuted:C.text}}>{t.text}</span>
                <button style={{...S.btn("ghost"),color:C.danger,padding:"4px 6px"}} onClick={()=>deleteTask(t.id)}>{Icons.trash}</button>
              </div>
            ))}
          </>
        )}

        {/* ── Labs ── */}
        {activeTab==="labs"&&(
          <>
            <div style={S.section}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                <div style={S.sectionTitle}>{Icons.lab} Lab Trends</div>
                <button style={S.btn("secondary")} onClick={()=>setShowAddLab(true)}>{Icons.plus} Add Labs</button>
              </div>
              {Object.keys(LAB_GROUPS_CHART).map(group=><LabTrendsChart key={group} labs={safeLabs} group={group}/>)}
            </div>
            <div style={S.section}>
              <div style={S.sectionTitle}>Latest Values</div>
              <LabTable labs={safeLabs} patient={patient}/>
            </div>
            {(patient.cultures||[]).length>0&&(
              <div style={S.section}>
                <div style={S.sectionTitle}>Cultures</div>
                {(patient.cultures||[]).map((c,i)=>(
                  <div key={i} style={{padding:"8px 0",borderBottom:i<(patient.cultures||[]).length-1?`1px solid ${C.border}`:"none"}}>
                    <div style={{fontWeight:600,fontSize:12}}>[{c.date}] {c.type}</div>
                    <div style={{fontSize:12,color:C.textMuted}}>{c.result}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── A/P ── */}
        {activeTab==="plan"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>{(patient.assessments||[]).length} PROBLEM{(patient.assessments||[]).length!==1?"S":""}</div>
              <button style={S.btn("secondary")} onClick={()=>setShowAddAssessment(true)}>{Icons.plus} Add Problem</button>
            </div>
            {(patient.assessments||[]).map(a=>(
              <div key={a.id} style={{...S.section,borderLeft:`4px solid ${a.status==="active"?C.success:a.status==="pending"?C.warning:C.textMuted}`}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                      <div style={S.statusDot(a.status)}/>
                      <span style={{fontWeight:700,fontSize:14}}>{a.problem}</span>
                      <span style={S.badge(a.status==="active"?C.successLight:a.status==="pending"?C.warningLight:C.bg,a.status==="active"?C.success:a.status==="pending"?C.warning:C.textMuted)}>{a.status}</span>
                      <button style={{...S.btn("ghost"),padding:"2px 8px",fontSize:11,display:"flex",alignItems:"center",gap:4,background:linkLabsForAssess===a.id?C.purpleLight:"transparent",color:linkLabsForAssess===a.id?C.purple:C.textMuted}}
                        onClick={()=>setLinkLabsForAssess(linkLabsForAssess===a.id?null:a.id)}>
                        {Icons.link} {(a.linkedLabs||[]).length>0?`${a.linkedLabs.length} labs`:"Link labs"}
                      </button>
                    </div>
                    <div style={{fontSize:13,color:C.textMuted,marginTop:6,lineHeight:1.6}}>{a.plan}</div>
                    {linkLabsForAssess===a.id&&patientLabKeys.length>0&&(
                      <div style={{marginTop:10,padding:10,background:C.purpleLight,borderRadius:10,display:"flex",flexWrap:"wrap",gap:8}}>
                        <div style={{width:"100%",fontSize:11,fontWeight:700,color:C.purple,marginBottom:4}}>SELECT LABS TO LINK TO THIS PROBLEM</div>
                        {patientLabKeys.map(k=>(
                          <label key={k} style={{display:"flex",alignItems:"center",gap:5,fontSize:12,cursor:"pointer",fontWeight:600}}>
                            <input type="checkbox" checked={(a.linkedLabs||[]).includes(k)} onChange={()=>toggleLabLink(a.id,k)} style={{accentColor:C.purple}}/>
                            {k.toUpperCase()}
                          </label>
                        ))}
                      </div>
                    )}
                    {linkLabsForAssess!==a.id&&(a.linkedLabs||[]).length>0&&safeLabs.length>0&&(
                      <div style={{marginTop:8,display:"flex",flexWrap:"wrap",gap:6}}>
                        {(a.linkedLabs||[]).map(k=>{
                          const v=safeLabs[safeLabs.length-1][k];const prev=safeLabs.length>1?safeLabs[safeLabs.length-2][k]:null;
                          const arrow=prev!=null?(v>prev?"↑":v<prev?"↓":"→"):"";
                          return v!=null?<span key={k} style={{...S.badge(C.purpleLight,C.purple),fontSize:12}}>{k.toUpperCase()} {v}{arrow}</span>:null;
                        })}
                      </div>
                    )}
                  </div>
                  <div style={{display:"flex",gap:4,marginLeft:8}}>
                    <button style={S.btn("ghost")} onClick={()=>setEditingAssessment({id:a.id,problem:a.problem,plan:a.plan})} title="Edit">{Icons.edit}</button>
                    <button style={S.btn("ghost")} onClick={()=>toggleAssessmentStatus(a.id)} title="Toggle status">{Icons.check}</button>
                    <button style={{...S.btn("ghost"),color:C.danger}} onClick={()=>deleteAssessment(a.id)} title="Delete">{Icons.trash}</button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {/* ── Meds ── */}
        {activeTab==="meds"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>MEDICATIONS ({(patient.medications||[]).length})</div>
              <button style={S.btn("secondary")} onClick={()=>setShowAddMed(true)}>{Icons.plus} Add Med</button>
            </div>
            {(patient.medications||[]).length===0&&<div style={{...S.section,color:C.textMuted,textAlign:"center"}}>No medications logged yet</div>}
            {(patient.medications||[]).map(m=>(
              <div key={m.id} style={{...S.section,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div>
                  <div style={{fontWeight:700,fontSize:14,marginBottom:2}}>{m.name}</div>
                  <div style={{fontSize:12,color:C.textMuted}}>{m.dose} · {m.freq} · {m.route}</div>
                  <div style={{fontSize:11,color:C.textMuted,marginTop:2}}>Since {m.startDate}</div>
                </div>
                <div style={{display:"flex",gap:4}}>
                  <button style={S.btn("ghost")} onClick={()=>setEditingMed({id:m.id,name:m.name,dose:m.dose,freq:m.freq,route:m.route,startDate:m.startDate})} title="Edit">{Icons.edit}</button>
                  <button style={{...S.btn("ghost"),color:C.danger}} onClick={()=>deleteMed(m.id)} title="Delete">{Icons.trash}</button>
                </div>
              </div>
            ))}
          </>
        )}

        {/* ── Abx ── */}
        {activeTab==="abx"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>ANTIBIOTIC TRACKER</div>
              <button style={S.btn("secondary")} onClick={()=>setShowAddAbx(true)}>{Icons.plus} Add Antibiotic</button>
            </div>
            {currentEgfr!=null&&(
              <div style={{background:currentEgfr<60?C.warningLight:C.successLight,border:`1px solid ${currentEgfr<60?C.warning:C.success}`,borderRadius:10,padding:"10px 14px",fontSize:13,fontWeight:700,color:currentEgfr<60?C.warning:C.success,marginBottom:12,display:"flex",alignItems:"center",gap:8}}>
                <span>⚗️</span> Latest eGFR: {currentEgfr} mL/min/1.73m² {currentEgfr<60?"— Dose adjust required":"— Normal range"}
              </div>
            )}
            {(patient.antibiotics||[]).length===0&&<div style={{...S.section,color:C.textMuted,textAlign:"center"}}>No antibiotics logged yet</div>}
            {(patient.antibiotics||[]).map(abx=>{
              const day=daysElapsed(abx.startDate);const pct=Math.min(100,(day/abx.targetDays)*100);const barColor=pct<50?C.success:pct<85?C.warning:C.danger;const remaining=abx.targetDays-day;
              return(
                <div key={abx.id} style={S.section}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:700,fontSize:15,marginBottom:4}}>{abx.name}</div>
                      <div style={{fontSize:12,color:C.textMuted,marginBottom:10}}>Started {abx.startDate} · Target {abx.targetDays} days</div>
                      <div style={{display:"flex",justifyContent:"space-between",fontSize:12,fontWeight:700,marginBottom:6}}>
                        <span style={{color:barColor}}>Day {day} of {abx.targetDays}</span>
                        <span style={{color:remaining>=0?C.textMuted:C.danger}}>{remaining>0?`${remaining} days remaining`:remaining===0?"Last day":`${Math.abs(remaining)} days over`}</span>
                      </div>
                      <div style={{height:12,background:C.border,borderRadius:6,overflow:"hidden"}}>
                        <div style={{width:`${pct}%`,height:"100%",background:barColor,borderRadius:6,transition:"width 0.3s",display:"flex",alignItems:"center",justifyContent:"center"}}>
                          {pct>20&&<span style={{fontSize:9,color:"#fff",fontWeight:700}}>{Math.round(pct)}%</span>}
                        </div>
                      </div>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:4,marginLeft:12}}>
                      <button style={S.btn("ghost")} onClick={()=>setEditingAbx({id:abx.id,name:abx.name,startDate:abx.startDate,targetDays:String(abx.targetDays)})} title="Edit">{Icons.edit}</button>
                      <button style={{...S.btn("ghost"),color:C.danger}} onClick={()=>deleteAbx(abx.id)} title="Delete">{Icons.trash}</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {/* ── Imaging ── */}
        {activeTab==="imaging"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>IMAGING</div>
              <button style={S.btn("secondary")} onClick={()=>setShowAddImaging(true)}>{Icons.plus} Add Imaging</button>
            </div>
            {(patient.imaging||[]).length===0&&<div style={{...S.section,color:C.textMuted,textAlign:"center"}}>No imaging logged yet</div>}
            {[...(patient.imaging||[])].reverse().map((img)=>(
              <div key={img.id||img.date+img.type} style={S.section}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:600,fontSize:12,color:C.textMuted,marginBottom:4}}>[{img.date}] {img.type}</div>
                    <div style={{fontSize:13}}>{img.conclusion}</div>
                  </div>
                  <div style={{display:"flex",gap:4,marginLeft:10,flexShrink:0}}>
                    <button style={S.btn("ghost")} onClick={()=>setEditingImaging({id:img.id,date:img.date,type:img.type,conclusion:img.conclusion})} title="Edit">{Icons.edit}</button>
                    <button style={{...S.btn("ghost"),color:C.danger}} onClick={()=>deleteImaging(img.id)} title="Delete">{Icons.trash}</button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {/* ── Consults ── */}
        {activeTab==="consults"&&(
          <>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:13,fontWeight:700,color:C.textMuted}}>CONSULTATIONS</div>
              <button style={S.btn("secondary")} onClick={()=>setShowAddConsult(true)}>{Icons.plus} Add Consult</button>
            </div>
            {(patient.consults||[]).length===0&&<div style={{...S.section,color:C.textMuted,textAlign:"center"}}>No consults logged yet</div>}
            {(patient.consults||[]).map((c)=>(
              <div key={c.id||c.date+c.specialty} style={S.section}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:13,marginBottom:4}}>{c.specialty}</div>
                    <div style={{fontSize:12,color:C.textMuted,marginBottom:4}}>{c.date}</div>
                    <div style={{fontSize:13}}>{c.note}</div>
                  </div>
                  <div style={{display:"flex",gap:4,marginLeft:10,flexShrink:0}}>
                    <button style={S.btn("ghost")} onClick={()=>setEditingConsult({id:c.id,date:c.date,specialty:c.specialty,note:c.note})} title="Edit">{Icons.edit}</button>
                    <button style={{...S.btn("ghost"),color:C.danger}} onClick={()=>deleteConsult(c.id)} title="Delete">{Icons.trash}</button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {/* ── Note ── */}
        {activeTab==="note"&&(
          <>
            <div style={S.section}>
              <div style={S.sectionTitle}>{Icons.note} Note Options</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:16}}>
                {Object.entries(noteOptions).map(([key,val])=>(
                  <label key={key} style={{display:"flex",alignItems:"center",gap:6,fontSize:12,cursor:"pointer"}}>
                    <input type="checkbox" checked={val} onChange={()=>setNoteOptions(o=>({...o,[key]:!o[key]}))}/>
                    {key.replace("show","").replace(/([A-Z])/g," $1").trim()}
                  </label>
                ))}
              </div>
              <button style={{...S.btn("primary"),width:"100%",justifyContent:"center"}} onClick={handleGenerateNote}>{Icons.note} Generate Note</button>
            </div>
            {generatedNote&&(
              <div style={S.section}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                  <div style={S.sectionTitle}>Generated Note</div>
                  <button style={S.btn("secondary")} onClick={handleCopyNote}>{Icons.copy} {copied?"Copied!":"Copy"}</button>
                </div>
                <div style={S.noteBox}>{generatedNote}</div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit Patient Modal */}
      <Modal show={showEditPatient} onClose={()=>setShowEditPatient(false)} title="Edit Patient Info">
        {editPatient&&<PatientForm values={editPatient} onChange={setEditPatient}/>}
        <button style={{...S.btn("primary"),width:"100%",justifyContent:"center",marginTop:12}} onClick={handleEditPatient}>{Icons.check} Save Changes</button>
      </Modal>

      {/* Add Labs Modal */}
      <Modal show={showAddLab} onClose={()=>setShowAddLab(false)} title="Add Lab Values">
        <div style={{marginBottom:12}}>
          <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>LAB DATE</label>
          <input style={S.input} type="date" value={newLabDate} onChange={e=>setNewLabDate(e.target.value)}/>
        </div>
        {LAB_CATEGORIES.map(cat=>(
          <div key={cat.key} style={{marginBottom:8,border:`1px solid ${C.border}`,borderRadius:10,overflow:"hidden"}}>
            <button style={{width:"100%",background:openLabCats[cat.key]?C.accentLight:C.bg,border:"none",padding:"10px 14px",textAlign:"left",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:12,fontWeight:700,color:C.accent}}
              onClick={()=>setOpenLabCats(prev=>({...prev,[cat.key]:!prev[cat.key]}))}>
              {cat.label}
              <span style={{transform:openLabCats[cat.key]?"rotate(0)":"rotate(-90deg)",transition:"transform 0.2s",display:"inline-flex"}}>{Icons.chevron}</span>
            </button>
            {openLabCats[cat.key]&&(
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,padding:12}}>
                {cat.fields.map(f=>(
                  <div key={f.k}>
                    <label style={{fontSize:10,fontWeight:600,color:C.textMuted,textTransform:"uppercase",display:"block",marginBottom:2}}>{f.l}</label>
                    <input style={S.input} type="number" step="any" placeholder="—" value={newLab[f.k]||""} onChange={e=>setNewLab({...newLab,[f.k]:e.target.value})}/>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <button style={{...S.btn("primary"),width:"100%",justifyContent:"center",marginTop:14}} onClick={handleAddLab}>{Icons.plus} Save Labs</button>
      </Modal>

      {/* Add Assessment Modal */}
      <Modal show={showAddAssessment} onClose={()=>setShowAddAssessment(false)} title="Add Problem">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <input style={S.input} placeholder="Problem (e.g. AKI, Sepsis)" value={newAssessment.problem} onChange={e=>setNewAssessment({...newAssessment,problem:e.target.value})}/>
          <textarea style={S.textarea} placeholder="Plan / treatment details" value={newAssessment.plan} onChange={e=>setNewAssessment({...newAssessment,plan:e.target.value})}/>
          <button style={S.btn("primary")} onClick={handleAddAssessment} disabled={!newAssessment.problem}>{Icons.plus} Add Problem</button>
        </div>
      </Modal>

      {/* Add Imaging Modal */}
      <Modal show={showAddImaging} onClose={()=>setShowAddImaging(false)} title="Add Imaging">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DATE</label>
            <input style={S.input} type="date" value={newImaging.date} onChange={e=>setNewImaging({...newImaging,date:e.target.value})}/>
          </div>
          <select style={S.input} value={newImaging.type} onChange={e=>setNewImaging({...newImaging,type:e.target.value})}>
            <option value="">Select Type</option>
            {["CXR","CT Chest","CT Abdomen","CT Head","MRI Brain","MRI Spine","US Abdomen","US Doppler","Echo","Other"].map(t=><option key={t}>{t}</option>)}
          </select>
          <textarea style={S.textarea} placeholder="Conclusion / key findings" value={newImaging.conclusion} onChange={e=>setNewImaging({...newImaging,conclusion:e.target.value})}/>
          <button style={S.btn("primary")} onClick={handleAddImaging} disabled={!newImaging.type}>{Icons.plus} Add Imaging</button>
        </div>
      </Modal>

      {/* Add Consult Modal */}
      <Modal show={showAddConsult} onClose={()=>setShowAddConsult(false)} title="Add Consultation">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DATE</label>
            <input style={S.input} type="date" value={newConsult.date} onChange={e=>setNewConsult({...newConsult,date:e.target.value})}/>
          </div>
          <input style={S.input} placeholder="Specialty (e.g. Cardiology)" value={newConsult.specialty} onChange={e=>setNewConsult({...newConsult,specialty:e.target.value})}/>
          <textarea style={S.textarea} placeholder="Consultant recommendations / notes" value={newConsult.note} onChange={e=>setNewConsult({...newConsult,note:e.target.value})}/>
          <button style={S.btn("primary")} onClick={handleAddConsult} disabled={!newConsult.specialty}>{Icons.plus} Add Consultation</button>
        </div>
      </Modal>

      {/* Add Task Modal */}
      <Modal show={showAddTask} onClose={()=>setShowAddTask(false)} title="Add Custom Task">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <input style={S.input} placeholder="e.g. Remove foley, Call family" value={newTaskText} onChange={e=>setNewTaskText(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter")handleAddTask(newTaskText);}}/>
          <button style={S.btn("primary")} onClick={()=>handleAddTask(newTaskText)} disabled={!newTaskText.trim()}>{Icons.plus} Add Task</button>
        </div>
      </Modal>

      {/* Add Antibiotic Modal */}
      <Modal show={showAddAbx} onClose={()=>setShowAddAbx(false)} title="Add Antibiotic">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <input style={S.input} placeholder="e.g. Vancomycin 1g IV q12h" value={newAbx.name} onChange={e=>setNewAbx({...newAbx,name:e.target.value})}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>START DATE</label>
              <input style={S.input} type="date" value={newAbx.startDate} onChange={e=>setNewAbx({...newAbx,startDate:e.target.value})}/>
            </div>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>TARGET DAYS</label>
              <input style={S.input} type="number" min="1" placeholder="7" value={newAbx.targetDays} onChange={e=>setNewAbx({...newAbx,targetDays:e.target.value})}/>
            </div>
          </div>
          <button style={S.btn("primary")} onClick={handleAddAbx} disabled={!newAbx.name||!newAbx.targetDays}>{Icons.plus} Add Antibiotic</button>
        </div>
      </Modal>

      {/* Add Medication Modal */}
      <Modal show={showAddMed} onClose={()=>setShowAddMed(false)} title="Add Medication">
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <input style={S.input} placeholder="Medication name (e.g. Vancomycin)" value={newMed.name} onChange={e=>setNewMed({...newMed,name:e.target.value})}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DOSE</label>
              <input style={S.input} placeholder="e.g. 500mg" value={newMed.dose} onChange={e=>setNewMed({...newMed,dose:e.target.value})}/>
            </div>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>ROUTE</label>
              <select style={S.input} value={newMed.route} onChange={e=>setNewMed({...newMed,route:e.target.value})}>
                {ROUTE_OPTIONS.map(r=><option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>FREQUENCY</label>
              <select style={S.input} value={newMed.freq} onChange={e=>setNewMed({...newMed,freq:e.target.value})}>
                {FREQ_OPTIONS.map(f=><option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>START DATE</label>
              <input style={S.input} type="date" value={newMed.startDate} onChange={e=>setNewMed({...newMed,startDate:e.target.value})}/>
            </div>
          </div>
          <button style={S.btn("primary")} onClick={handleAddMed} disabled={!newMed.name}>{Icons.plus} Add Medication</button>
        </div>
      </Modal>

      {/* Edit Assessment Modal */}
      <Modal show={!!editingAssessment} onClose={()=>setEditingAssessment(null)} title="Edit Problem">
        {editingAssessment&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <input style={S.input} placeholder="Problem name" value={editingAssessment.problem} onChange={e=>setEditingAssessment({...editingAssessment,problem:e.target.value})}/>
            <textarea style={S.textarea} placeholder="Plan / treatment details" value={editingAssessment.plan} onChange={e=>setEditingAssessment({...editingAssessment,plan:e.target.value})}/>
            <button style={S.btn("primary")} onClick={handleEditAssessment} disabled={!editingAssessment.problem}>{Icons.check} Save Changes</button>
          </div>
        )}
      </Modal>

      {/* Edit Imaging Modal */}
      <Modal show={!!editingImaging} onClose={()=>setEditingImaging(null)} title="Edit Imaging">
        {editingImaging&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DATE</label>
              <input style={S.input} type="date" value={editingImaging.date?.includes("-")&&editingImaging.date.length===10?editingImaging.date:TODAY} onChange={e=>setEditingImaging({...editingImaging,date:e.target.value})}/>
            </div>
            <select style={S.input} value={editingImaging.type} onChange={e=>setEditingImaging({...editingImaging,type:e.target.value})}>
              <option value="">Select Type</option>
              {["CXR","CT Chest","CT Abdomen","CT Head","MRI Brain","MRI Spine","US Abdomen","US Doppler","Echo","Other"].map(t=><option key={t}>{t}</option>)}
            </select>
            <textarea style={S.textarea} placeholder="Conclusion / key findings" value={editingImaging.conclusion} onChange={e=>setEditingImaging({...editingImaging,conclusion:e.target.value})}/>
            <button style={S.btn("primary")} onClick={handleEditImaging} disabled={!editingImaging.type}>{Icons.check} Save Changes</button>
          </div>
        )}
      </Modal>

      {/* Edit Consult Modal */}
      <Modal show={!!editingConsult} onClose={()=>setEditingConsult(null)} title="Edit Consultation">
        {editingConsult&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <div>
              <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DATE</label>
              <input style={S.input} type="date" value={editingConsult.date?.includes("-")&&editingConsult.date.length===10?editingConsult.date:TODAY} onChange={e=>setEditingConsult({...editingConsult,date:e.target.value})}/>
            </div>
            <input style={S.input} placeholder="Specialty (e.g. Cardiology)" value={editingConsult.specialty} onChange={e=>setEditingConsult({...editingConsult,specialty:e.target.value})}/>
            <textarea style={S.textarea} placeholder="Consultant recommendations / notes" value={editingConsult.note} onChange={e=>setEditingConsult({...editingConsult,note:e.target.value})}/>
            <button style={S.btn("primary")} onClick={handleEditConsult} disabled={!editingConsult.specialty}>{Icons.check} Save Changes</button>
          </div>
        )}
      </Modal>

      {/* Edit Antibiotic Modal */}
      <Modal show={!!editingAbx} onClose={()=>setEditingAbx(null)} title="Edit Antibiotic">
        {editingAbx&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <input style={S.input} placeholder="e.g. Vancomycin 1g IV q12h" value={editingAbx.name} onChange={e=>setEditingAbx({...editingAbx,name:e.target.value})}/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>START DATE</label>
                <input style={S.input} type="date" value={editingAbx.startDate} onChange={e=>setEditingAbx({...editingAbx,startDate:e.target.value})}/>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>TARGET DAYS</label>
                <input style={S.input} type="number" min="1" value={editingAbx.targetDays} onChange={e=>setEditingAbx({...editingAbx,targetDays:e.target.value})}/>
              </div>
            </div>
            <button style={S.btn("primary")} onClick={handleEditAbx} disabled={!editingAbx.name||!editingAbx.targetDays}>{Icons.check} Save Changes</button>
          </div>
        )}
      </Modal>

      {/* Edit Medication Modal */}
      <Modal show={!!editingMed} onClose={()=>setEditingMed(null)} title="Edit Medication">
        {editingMed&&(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <input style={S.input} placeholder="Medication name" value={editingMed.name} onChange={e=>setEditingMed({...editingMed,name:e.target.value})}/>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>DOSE</label>
                <input style={S.input} placeholder="e.g. 500mg" value={editingMed.dose} onChange={e=>setEditingMed({...editingMed,dose:e.target.value})}/>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>ROUTE</label>
                <select style={S.input} value={editingMed.route} onChange={e=>setEditingMed({...editingMed,route:e.target.value})}>
                  {ROUTE_OPTIONS.map(r=><option key={r}>{r}</option>)}
                </select>
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>FREQUENCY</label>
                <select style={S.input} value={editingMed.freq} onChange={e=>setEditingMed({...editingMed,freq:e.target.value})}>
                  {FREQ_OPTIONS.map(f=><option key={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.textMuted,display:"block",marginBottom:4}}>START DATE</label>
                <input style={S.input} type="date" value={editingMed.startDate} onChange={e=>setEditingMed({...editingMed,startDate:e.target.value})}/>
              </div>
            </div>
            <button style={S.btn("primary")} onClick={handleEditMed} disabled={!editingMed.name}>{Icons.check} Save Changes</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function PatientForm({values,onChange}){
  const set=(k,v)=>onChange(prev=>({...prev,[k]:v}));
  return(
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>FULL NAME *</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="Full Name" value={values.name} onChange={e=>set("name",e.target.value)}/>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>MRN / FILE #</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="e.g. MRN-10042" value={values.mrn||""} onChange={e=>set("mrn",e.target.value)}/>
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>AGE</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} type="number" placeholder="Age" value={values.age} onChange={e=>set("age",e.target.value)}/>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>GENDER</label>
          <select style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} value={values.gender} onChange={e=>set("gender",e.target.value)}>
            <option value="M">Male</option><option value="F">Female</option>
          </select>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>ROOM</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="e.g. 4-201A" value={values.room} onChange={e=>set("room",e.target.value)}/>
        </div>
      </div>
      <div>
        <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>ADMIT DATE</label>
        <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} type="date" value={values.admitDate||TODAY} onChange={e=>set("admitDate",e.target.value)}/>
      </div>
      <div>
        <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>ADMITTING DIAGNOSIS</label>
        <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="Primary diagnosis" value={values.dx} onChange={e=>set("dx",e.target.value)}/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>SPECIALTY</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="e.g. Internal Medicine" value={values.specialty||""} onChange={e=>set("specialty",e.target.value)}/>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>CONSULTANT</label>
          <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="e.g. Dr. Khalid" value={values.consultant||""} onChange={e=>set("consultant",e.target.value)}/>
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>CODE STATUS</label>
          <select style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} value={values.code} onChange={e=>set("code",e.target.value)}>
            {CODE_OPTIONS.map(c=><option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>ISOLATION</label>
          <select style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} value={values.isolation||"none"} onChange={e=>set("isolation",e.target.value)}>
            {ISOLATION_OPTIONS.map(i=><option key={i} value={i}>{i==="none"?"None":i}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>PMH (comma separated)</label>
        <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="HTN, DM, CKD..." value={values.pmh} onChange={e=>set("pmh",e.target.value)}/>
      </div>
      <div>
        <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>ALLERGIES (comma separated)</label>
        <input style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",boxSizing:"border-box"}} placeholder="Penicillin, Sulfa..." value={values.allergies} onChange={e=>set("allergies",e.target.value)}/>
      </div>
      <div>
        <label style={{fontSize:11,fontWeight:600,color:"#6B7280",display:"block",marginBottom:4}}>HISTORY OF PRESENT ILLNESS (HPI)</label>
        <textarea style={{width:"100%",padding:"10px 12px",borderRadius:10,border:"1px solid #E2E5EA",fontSize:13,fontFamily:"inherit",outline:"none",resize:"vertical",minHeight:80,boxSizing:"border-box"}} placeholder="Brief narrative of the presenting illness..." value={values.hpi||""} onChange={e=>set("hpi",e.target.value)}/>
      </div>
    </div>
  );
}
