import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const C = {
  bg: "#F0F2F5", card: "#FFFFFF", accent: "#1A6B5A", accentLight: "#E8F5F0",
  text: "#1A1D21", textMuted: "#6B7280", border: "#E2E5EA",
  danger: "#DC4A4A", dangerLight: "#FEF2F2",
  warning: "#E59500", warningLight: "#FFF8EB",
  success: "#16A34A", successLight: "#F0FDF4",
  purple: "#7C3AED", purpleLight: "#F3EEFF",
};

const S = {
  app: { fontFamily:"'DM Sans','Segoe UI',system-ui,sans-serif", background:C.bg, minHeight:"calc(100vh - 120px)", color:C.text, fontSize:14 },
  header: { background:C.accent, color:"#fff", padding:"16px 20px", display:"flex", alignItems:"center", justifyContent:"space-between", boxShadow:"0 2px 12px rgba(26,107,90,0.25)" },
  body: { padding:"16px 16px 80px" },
  card: { background:C.card, borderRadius:14, padding:"16px 18px", marginBottom:12, border:`1px solid ${C.border}` },
  statCard: { background:C.card, borderRadius:14, padding:"20px 18px", border:`1px solid ${C.border}`, textAlign:"center" },
  label: { fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.06em", color:C.textMuted, marginBottom:6 },
  value: { fontSize:28, fontWeight:800, color:C.accent },
};

function StatCard({ label, value, sub, color }) {
  return (
    <div style={S.statCard}>
      <div style={S.label}>{label}</div>
      <div style={{ ...S.value, color: color || C.accent }}>{value}</div>
      {sub && <div style={{ fontSize:11, color:C.textMuted, marginTop:4 }}>{sub}</div>}
    </div>
  );
}

export default function AdminView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sortField, setSortField] = useState("createdAt");
  const [sortDir, setSortDir] = useState("desc");

  useEffect(() => {
    fetch("/api/admin/analytics", { credentials:"include" })
      .then((r) => {
        if (r.status === 403) { setError("Access denied. Admin only."); setLoading(false); return null; }
        if (!r.ok) { setError("Failed to load analytics."); setLoading(false); return null; }
        return r.json();
      })
      .then((d) => { if (d) { setData(d); setLoading(false); } })
      .catch(() => { setError("Network error."); setLoading(false); });
  }, []);

  const handleSort = (field) => {
    if (sortField === field) { setSortDir((d) => d === "asc" ? "desc" : "asc"); }
    else { setSortField(field); setSortDir("desc"); }
  };

  const sortedUsers = data?.userList ? [...data.userList].sort((a, b) => {
    const av = a[sortField] || "";
    const bv = b[sortField] || "";
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sortDir === "asc" ? cmp : -cmp;
  }) : [];

  if (loading) return (
    <div style={{ ...S.app, display:"flex", alignItems:"center", justifyContent:"center", minHeight:200 }}>
      <div style={{ color:C.textMuted }}>Loading analytics...</div>
    </div>
  );

  if (error) return (
    <div style={S.app}>
      <div style={{ ...S.card, margin:20, color:C.danger, fontWeight:600, textAlign:"center" }}>{error}</div>
    </div>
  );

  const SortIcon = ({ field }) => (
    <span style={{ fontSize:10, marginLeft:4, opacity: sortField===field ? 1 : 0.3 }}>
      {sortField === field ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
    </span>
  );

  return (
    <div style={S.app}>
      <div style={S.header}>
        <div>
          <div style={{ fontSize:18, fontWeight:700, letterSpacing:"-0.02em" }}>Admin Dashboard</div>
          <div style={{ fontSize:11, opacity:0.8, marginTop:2 }}>Site analytics & user management</div>
        </div>
        <div style={{ fontSize:12, opacity:0.8 }}>{new Date().toLocaleDateString("en-US", { weekday:"short", month:"short", day:"numeric" })}</div>
      </div>

      <div style={S.body}>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:16 }}>
          <StatCard label="Total Users" value={data.totalUsers} sub="registered accounts"/>
          <StatCard label="Page Views" value={data.totalPageviews} sub="unique sessions" color={C.purple}/>
          <StatCard label="Sign-ins" value={data.totalSignins} sub="all time" color={C.warning}/>
        </div>

        {data.recentSignins.length > 0 && (
          <div style={S.card}>
            <div style={{ fontSize:13, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:16 }}>Sign-ins — Last 30 Days</div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.recentSignins} margin={{ top:5, right:10, left:-15, bottom:5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                <XAxis dataKey="day" tick={{ fontSize:10 }}/>
                <YAxis tick={{ fontSize:10 }} allowDecimals={false}/>
                <Tooltip contentStyle={{ borderRadius:10, fontSize:12, border:`1px solid ${C.border}` }}/>
                <Bar dataKey="count" fill={C.accent} radius={[4,4,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div style={S.card}>
          <div style={{ fontSize:13, fontWeight:700, color:C.textMuted, textTransform:"uppercase", letterSpacing:"0.05em", marginBottom:12 }}>
            All Users ({data.userList.length})
          </div>
          <div style={{ overflowX:"auto" }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
              <thead>
                <tr style={{ borderBottom:`2px solid ${C.border}` }}>
                  {[["name","Name"],["email","Email"],["createdAt","Joined"],["lastSeen","Last Sign-in"]].map(([field, label]) => (
                    <th key={field} style={{ textAlign:"left", padding:"8px 10px", color:C.textMuted, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }} onClick={() => handleSort(field)}>
                      {label}<SortIcon field={field}/>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedUsers.map((u) => (
                  <tr key={u.id} style={{ borderBottom:`1px solid ${C.border}` }}
                    onMouseEnter={(e) => e.currentTarget.style.background = C.accentLight}
                    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                    <td style={{ padding:"8px 10px", fontWeight:600 }}>
                      {u.firstName || u.lastName ? `${u.firstName||""} ${u.lastName||""}`.trim() : "—"}
                    </td>
                    <td style={{ padding:"8px 10px", color:C.textMuted }}>{u.email || "—"}</td>
                    <td style={{ padding:"8px 10px", color:C.textMuted, whiteSpace:"nowrap" }}>
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" }) : "—"}
                    </td>
                    <td style={{ padding:"8px 10px", color:C.textMuted, whiteSpace:"nowrap" }}>
                      {u.lastSeen ? new Date(u.lastSeen).toLocaleDateString("en-US", { month:"short", day:"numeric", year:"2-digit", hour:"numeric", minute:"2-digit" }) : "Never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
