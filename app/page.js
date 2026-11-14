"use client";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { supabase } from "../lib/supabase";

const SUBJECTS = ["Toán 6","Toán 7","Toán 8","Toán 9","Toán 10","Toán 11","Toán 12","Lý 10","Lý 11","Lý 12","Hoá 10","Hoá 11","Hoá 12","KHTN 6","KHTN 7","KHTN 8","KHTN 9"];
const ROOMS = ["Omega","Delta","Sigma"];
const EXP_CATS = [{value:"rent",label:"Thuê mặt bằng"},{value:"salary",label:"Lương GV"},{value:"utilities",label:"Điện/nước/net"},{value:"marketing",label:"Marketing"},{value:"supplies",label:"Vật tư"},{value:"other",label:"Khác"}];
const fmt = (n) => n?.toLocaleString("vi-VN") ?? "0";
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; // theo giờ máy, không lệch múi giờ
const parseYmd = (str) => { const [y, m, d] = str.split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const monthKey = () => today().slice(0, 7);
const daysIn = (m) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };
const monthLabelOf = (m) => { const [y, mo] = m.split("-"); return `T${parseInt(mo)}/${y}`; };
const shiftMonth = (m, n) => { const [y, mo] = m.split("-").map(Number); return ymd(new Date(y, mo - 1 + n, 1)).slice(0, 7); };
const addDays = (str, n) => { const d = parseYmd(str); d.setDate(d.getDate() + n); return ymd(d); };
const weekStartOf = (str) => addDays(str, -((parseYmd(str).getDay() + 6) % 7)); // thứ Hai của tuần
const dowOf = (str) => ["CN","T2","T3","T4","T5","T6","T7"][parseYmd(str).getDay()];
const dm = (str) => { const [, m, d] = str.split("-"); return `${parseInt(d)}/${parseInt(m)}`; };
// Các tuần (T2–CN) có ngày nằm trong tháng
const weeksOfMonth = (m) => {
  const last = `${m}-${pad(daysIn(m))}`; const out = [];
  for (let w = weekStartOf(`${m}-01`); w <= last; w = addDays(w, 7)) out.push({ start: w, end: addDays(w, 6) });
  return out;
};

// Quy tắc lên lớp: trả về { type, to?/options? }
const promoteNext = (subject) => {
  const m = (subject || "").match(/^(Toán|Lý|Hoá|KHTN)\s+(\d+)$/);
  if (!m) return { type: "manual" };
  const mon = m[1]; const g = parseInt(m[2]);
  if (g === 12) return { type: "graduate" };
  if (mon === "KHTN" && g === 9) return { type: "choice", options: ["Toán 10", "Lý 10", "Hoá 10"] };
  const next = `${mon} ${g + 1}`;
  return SUBJECTS.includes(next) ? { type: "normal", to: next } : { type: "manual" };
};

/* ── UI components ── */
function Badge({ children, color }) {
  const colors = { green:"bg-ok/15 text-ok", red:"bg-bad/15 text-bad", dim:"bg-dim/15 text-dim", orange:"bg-brand/20 text-warn", accent:"bg-accent/10 text-accent" };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${colors[color]||colors.accent}`}>{children}</span>;
}

function Btn({ children, v="primary", s="md", onClick, disabled, className="" }) {
  const base = "inline-flex items-center gap-1 rounded-lg font-medium transition-all whitespace-nowrap";
  const sz = { sm:"px-2.5 py-1 text-[11px]", md:"px-3.5 py-2 text-xs", lg:"px-5 py-2.5 text-sm" };
  const vr = { primary:"bg-accent text-white", ghost:"bg-card text-accent border border-brd", danger:"bg-bad/10 text-bad", success:"bg-ok/15 text-ok", orange:"bg-brand/20 text-warn" };
  return <button onClick={onClick} disabled={disabled} className={`${base} ${sz[s]} ${vr[v]} ${disabled?"opacity-40 cursor-not-allowed":"cursor-pointer"} ${className}`}>{children}</button>;
}

function Inp({ label, ...p }) {
  return <div className="mb-2.5">
    {label && <label className="block text-[11px] text-dim font-medium mb-1">{label}</label>}
    <input className="w-full px-3 py-2.5 bg-inp border border-brd rounded-lg text-ink text-sm outline-none focus:border-accent transition-colors" {...p} />
  </div>;
}

function Sel({ label, options, ...p }) {
  return <div className="mb-2.5">
    {label && <label className="block text-[11px] text-dim font-medium mb-1">{label}</label>}
    <select className="w-full px-3 py-2.5 bg-inp border border-brd rounded-lg text-ink text-sm outline-none" {...p}>
      {options.map(o => <option key={typeof o==="string"?o:o.value} value={typeof o==="string"?o:o.value}>{typeof o==="string"?o:o.label}</option>)}
    </select>
  </div>;
}

function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-[999] flex items-end justify-center fade-in">
    <div className="absolute inset-0 bg-ink/55" onClick={onClose} />
    <div className="relative bg-card rounded-t-2xl p-4 w-full max-w-md max-h-[85vh] overflow-y-auto border border-brd" style={{paddingBottom:"calc(80px + env(safe-area-inset-bottom))"}}>
      <div className="w-9 h-1 rounded bg-brd mx-auto mb-3" />
      <div className="flex justify-between items-center mb-3.5">
        <h3 className="font-brand text-[17px] font-extrabold truncate">{title}</h3>
        <button aria-label="Đóng" onClick={onClose} className="w-8 h-8 shrink-0 text-dim text-lg cursor-pointer">✕</button>
      </div>
      {children}
    </div>
  </div>;
}

function Toast({ msg }) {
  if (!msg) return null;
  return <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-accent text-white px-5 py-2 rounded-full text-xs font-semibold z-[1000] shadow-lg fade-in">{msg}</div>;
}

/* ══════════════════════ MAIN APP ══════════════════════ */
export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("attendance");
  const [month, setMonth] = useState(monthKey());
  const [toast, setToast] = useState("");
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [payments, setPayments] = useState([]);
  const [extTeachers, setExtTeachers] = useState([]);
  const [extRentals, setExtRentals] = useState([]);
  const [extPayments, setExtPayments] = useState([]);
  const [intTeachers, setIntTeachers] = useState([]);
  const [intShiftsAll, setIntShiftsAll] = useState([]);       // ca dạy của mọi tuần chạm vào tháng đang xem
  const [intWeekPayments, setIntWeekPayments] = useState([]);
  const reqRef = useRef(0);
  const [intPayments, setIntPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);

  const dim = daysIn(month);
  const [, selMon] = month.split("-").map(Number);
  const monthLabel = `T${selMon}/${month.split("-")[0]}`;
  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 2000); };

  const loadAll = useCallback(async () => {
    const startDate = `${month}-01`;
    const endDate = `${month}-${String(daysIn(month)).padStart(2, "0")}`;
    const req = ++reqRef.current;
    const wks = weeksOfMonth(month);
    const wkStart = wks[0].start, wkEnd = wks[wks.length - 1].end;
    const [sRes, aRes, pRes, etRes, erRes, epRes, itRes, isRes, ipRes, exRes, iwRes] = await Promise.all([
      supabase.from("students").select("*").order("name"),
      supabase.from("attendance").select("*").gte("date", startDate).lte("date", endDate),
      supabase.from("payments").select("*").eq("month", month),
      supabase.from("ext_teachers").select("*").order("name"),
      supabase.from("ext_rentals").select("*").gte("date", startDate).lte("date", endDate),
      supabase.from("ext_payments").select("*").eq("month", month),
      supabase.from("int_teachers").select("*").order("name"),
      supabase.from("int_shifts").select("*").gte("date", wkStart).lte("date", wkEnd),
      supabase.from("int_payments").select("*").eq("month", month),
      supabase.from("expenses").select("*").eq("month", month),
      supabase.from("int_week_payments").select("*").gte("week_start", wkStart).lte("week_start", wkEnd),
    ]);
    if (req !== reqRef.current) return; // đã chuyển sang tháng khác trong lúc tải
    setStudents(sRes.data || []);
    setAttendance(aRes.data || []);
    setPayments(pRes.data || []);
    setExtTeachers(etRes.data || []);
    setExtRentals(erRes.data || []);
    setExtPayments(epRes.data || []);
    setIntTeachers(itRes.data || []);
    setIntShiftsAll(isRes.data || []);
    setIntWeekPayments(iwRes.data || []);
    setIntPayments(ipRes.data || []);
    setExpenses(exRes.data || []);
    setLoaded(true);
  }, [month]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Ca dạy thuộc đúng tháng đang xem (dùng cho tổng ca, lương tháng, thu chi)
  const intShifts = useMemo(() => intShiftsAll.filter(x => x.date.startsWith(month)), [intShiftsAll, month]);

  // HS đang học (ẩn tốt nghiệp)
  const activeStudents = useMemo(() => students.filter(s => s.status !== "graduated"), [students]);
  const gradStudents = useMemo(() => students.filter(s => s.status === "graduated"), [students]);

  /* ── Attendance ── */
  const getAtt = (sid, date) => attendance.find(a => a.student_id === sid && a.date === date)?.status || null;
  const setAtt = async (sid, date, val) => {
    const existing = attendance.find(a => a.student_id === sid && a.date === date);
    if (val) {
      if (existing) {
        await supabase.from("attendance").update({ status: val }).eq("id", existing.id);
        setAttendance(prev => prev.map(a => a.id === existing.id ? { ...a, status: val } : a));
      } else {
        const { data } = await supabase.from("attendance").insert({ student_id: sid, date, status: val }).select().single();
        if (data) setAttendance(prev => [...prev, data]);
      }
    } else if (existing) {
      await supabase.from("attendance").delete().eq("id", existing.id);
      setAttendance(prev => prev.filter(a => a.id !== existing.id));
    }
  };
  const countSessions = (sid) => attendance.filter(a => a.student_id === sid && a.status === "present").length;

  /* ── Payments: HS ── */
  const isPaid = (sid) => payments.find(p => p.student_id === sid)?.paid || false;
  const togglePaid = async (sid) => {
    const ex = payments.find(p => p.student_id === sid);
    if (ex) {
      await supabase.from("payments").update({ paid: !ex.paid }).eq("id", ex.id);
      setPayments(prev => prev.map(p => p.id === ex.id ? { ...p, paid: !ex.paid } : p));
    } else {
      const { data } = await supabase.from("payments").insert({ student_id: sid, month, paid: true }).select().single();
      if (data) setPayments(prev => [...prev, data]);
    }
  };

  /* ── Payments: GV thuê phòng ── */
  const isExtPaid = (tid) => extPayments.find(p => p.teacher_id === tid)?.paid || false;
  const toggleExtPaid = async (tid) => {
    const ex = extPayments.find(p => p.teacher_id === tid);
    if (ex) {
      await supabase.from("ext_payments").update({ paid: !ex.paid }).eq("id", ex.id);
      setExtPayments(prev => prev.map(p => p.id === ex.id ? { ...p, paid: !ex.paid } : p));
    } else {
      const { data } = await supabase.from("ext_payments").insert({ teacher_id: tid, month, paid: true }).select().single();
      if (data) setExtPayments(prev => [...prev, data]);
    }
  };

  /* ── Payments: GV nội bộ ── */
  const isIntPaid = (tid) => intPayments.find(p => p.teacher_id === tid)?.paid || false;
  const toggleIntPaid = async (tid) => {
    const ex = intPayments.find(p => p.teacher_id === tid);
    if (ex) {
      await supabase.from("int_payments").update({ paid: !ex.paid }).eq("id", ex.id);
      setIntPayments(prev => prev.map(p => p.id === ex.id ? { ...p, paid: !ex.paid } : p));
    } else {
      const { data } = await supabase.from("int_payments").insert({ teacher_id: tid, month, paid: true }).select().single();
      if (data) setIntPayments(prev => [...prev, data]);
    }
  };

  /* ── Payments: GV nội bộ trả theo tuần (weekStart = thứ Hai) ── */
  const isWeekPaid = (tid, ws) => intWeekPayments.find(p => p.teacher_id === tid && p.week_start === ws)?.paid || false;
  const toggleWeekPaid = async (tid, ws) => {
    const ex = intWeekPayments.find(p => p.teacher_id === tid && p.week_start === ws);
    if (ex) {
      const { error } = await supabase.from("int_week_payments").update({ paid: !ex.paid }).eq("id", ex.id);
      if (error) return showToast("Không lưu được, thử lại nhé");
      setIntWeekPayments(prev => prev.map(p => p.id === ex.id ? { ...p, paid: !ex.paid } : p));
      showToast(ex.paid ? "Bỏ đánh dấu" : "Đã trả lương tuần!");
    } else {
      const { data } = await supabase.from("int_week_payments").insert({ teacher_id: tid, week_start: ws, paid: true }).select().single();
      if (!data) return showToast("Không lưu được, thử lại nhé");
      setIntWeekPayments(prev => [...prev, data]);
      showToast("Đã trả lương tuần!");
    }
  };

  /* ── Copy messages ── */
  const copyMsg = (s) => {
    const sessions = countSessions(s.id);
    const total = sessions * s.price;
    const msg = `Cho em gửi học phí tháng ${selMon} của con ${s.name} ạ.\nSố buổi: ${sessions}\nTổng tiền: ${fmt(total)}đ\nPhụ huynh chuyển khoản giúp em theo STK sau: TP Bank - 02317736888 - TRINH XUAN HOANG\nNội dung: chuyen khoan\nVui lòng chụp ảnh màn hình để xác nhận thanh toán.\nEm cám ơn ạ!`;
    navigator.clipboard.writeText(msg).then(() => showToast("Đã copy tin nhắn!")).catch(() => showToast("Không copy được"));
  };

  const copyRentMsg = (t, hours, total) => {
    const msg = `Cho em gửi tiền thuê phòng tháng ${selMon} của anh/chị ạ.\nTổng số tiếng: ${hours}\nTổng tiền: ${fmt(total)}đ\nAnh/chị chuyển khoản giúp em theo STK sau: TP Bank - 02317736888 - TRINH XUAN HOANG\nNội dung: chuyen khoan\nEm cám ơn ạ!`;
    navigator.clipboard.writeText(msg).then(() => showToast("Đã copy tin nhắn!")).catch(() => showToast("Không copy được"));
  };

  /* ── Export CSV ── */
  const exportCSV = () => {
    let csv = "\uFEFF";
    csv += "STT,Họ tên,Môn,Đơn giá,";
    for (let d = 1; d <= dim; d++) csv += `Ngày ${d},`;
    csv += "Tổng buổi,Thành tiền,Thanh toán\n";
    activeStudents.forEach((s, i) => {
      csv += `${i+1},"${s.name}","${s.subject}",${s.price},`;
      for (let d = 1; d <= dim; d++) {
        const st = getAtt(s.id, `${month}-${String(d).padStart(2,"0")}`);
        csv += `"${st==="present"?"✓":st==="absent"?"✗":""}",`;
      }
      const sessions = countSessions(s.id);
      csv += `${sessions},${sessions*s.price},"${isPaid(s.id)?"Đã thu":"Chưa thu"}"\n`;
    });
    const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    csv += "\n\nGV thuê phòng\nTên,Phòng,Đơn giá/tiếng,Tổng tiếng,Thành tiền,Thanh toán,Các ngày thuê\n";
    extTeachers.forEach(t => {
      const rs = extRentals.filter(r => r.teacher_id === t.id).sort(byDate);
      const h = rs.reduce((a, r) => a + Number(r.hours), 0);
      csv += `"${t.name}","${t.room}",${t.price_per_hour},${h},${h*t.price_per_hour},"${isExtPaid(t.id)?"Đã thu":"Chưa thu"}","${rs.map(r => `${dm(r.date)} (${Number(r.hours)}h)`).join("; ")}"\n`;
    });
    csv += "\n\nGV nội bộ\nTên,Môn,Lương/ca,Số ca,Thành tiền,Chu kỳ lương,Thanh toán,Các ngày dạy\n";
    const wks = weeksOfMonth(month);
    intTeachers.forEach(t => {
      const ss = intShifts.filter(x => x.teacher_id === t.id).sort(byDate);
      let pay = isIntPaid(t.id) ? "Đã trả" : "Chưa trả";
      if (t.pay_cycle === "week") {
        const act = wks.filter(w => intShiftsAll.some(x => x.teacher_id === t.id && x.date >= w.start && x.date <= w.end));
        pay = `${act.filter(w => isWeekPaid(t.id, w.start)).length}/${act.length} tuần đã trả`;
      }
      csv += `"${t.name}","${t.subject}",${t.pay_per_shift},${ss.length},${ss.length*t.pay_per_shift},"${t.pay_cycle==="week"?"Tuần":"Tháng"}","${pay}","${ss.map(x => dm(x.date)).join("; ")}"\n`;
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `UpMind_${month}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    showToast("Đã tải file!");
  };

  /* ── Revenue ── */
  const rev = useMemo(() => {
    let tuition = 0; students.forEach(s => { tuition += countSessions(s.id) * s.price; });
    let rental = 0; extRentals.forEach(r => { const t = extTeachers.find(x => x.id === r.teacher_id); rental += Number(r.hours) * (t?.price_per_hour || 0); });
    let teacherPay = 0; intTeachers.forEach(t => { const shifts = intShifts.filter(s => s.teacher_id === t.id).length; teacherPay += shifts * t.pay_per_shift; });
    const totalExp = expenses.reduce((a, e) => a + e.amount, 0) + teacherPay;
    return { tuition, rental, teacherPay, totalExp, totalIncome: tuition + rental, net: tuition + rental - totalExp };
  }, [students, attendance, extRentals, extTeachers, intTeachers, intShifts, expenses]);

  if (!loaded) return <div className="flex items-center justify-center h-screen text-accent text-sm">Đang tải...</div>;

  const props = { students, activeStudents, gradStudents, setStudents, attendance, month, setMonth, dim, monthLabel, selMon, getAtt, setAtt, countSessions, isPaid, togglePaid, isExtPaid, toggleExtPaid, isIntPaid, toggleIntPaid, copyMsg, copyRentMsg, exportCSV, rev, showToast, loadAll, extTeachers, setExtTeachers, extRentals, setExtRentals, intTeachers, setIntTeachers, intShifts, intShiftsAll, setIntShiftsAll, isWeekPaid, toggleWeekPaid, expenses, setExpenses };

  const NAV = [
    { k: "attendance", l: "Điểm danh", d: <><path d="M9 11l3 3 8-8" /><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" /></> },
    { k: "students", l: "Học sinh", d: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></> },
    { k: "teachers", l: "Giáo viên", d: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8" /><path d="M12 16v4" /><path d="M7 9h6" /><path d="M7 12h3" /></> },
    { k: "finance", l: "Thu chi", d: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /><path d="M16 15h2" /></> },
  ];

  return <div className="min-h-screen pb-[72px]">
    <header className="sticky top-0 z-40 bg-accent text-white shadow-sm" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="max-w-lg mx-auto flex items-center justify-between px-3.5 py-2">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="" className="w-9 h-9" />
          <span className="font-brand text-[20px] font-black text-brand tracking-tight">UpMind</span>
        </div>
        <MonthNav month={month} setMonth={setMonth} onDark picker />
      </div>
    </header>
    <Toast msg={toast} />
    {tab === "attendance" && <AttendancePage {...props} />}
    {tab === "students" && <StudentsPage {...props} />}
    {tab === "teachers" && <TeachersPage {...props} />}
    {tab === "finance" && <FinancePage {...props} />}
    <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-brd flex z-50" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      {NAV.map(n => {
        const on = tab === n.k;
        return <button key={n.k} onClick={() => setTab(n.k)} aria-current={on ? "page" : undefined} className={`relative flex-1 pt-2.5 pb-2 flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${on ? "text-accent" : "text-dim"}`}>
          {on && <span className="absolute top-0 h-[3px] w-10 rounded-b bg-brand" />}
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{n.d}</svg>
          <span className={`text-[10px] ${on ? "font-bold" : "font-medium"}`}>{n.l}</span>
        </button>;
      })}
    </nav>
  </div>;
}

/* ══════════════════════ ATTENDANCE ══════════════════════ */
function AttendancePage({ activeStudents, students, attendance, month, setMonth, dim, monthLabel, getAtt, setAtt, countSessions, showToast }) {
  const [sub, setSub] = useState("today");
  const [selDate, setSelDate] = useState(today());
  const [filterSub, setFilterSub] = useState("all");
  const [selSt, setSelSt] = useState("all");

  const allSubs = [...new Set(activeStudents.map(s => s.subject))].sort();
  const filtered = filterSub === "all" ? activeStudents : activeStudents.filter(s => s.subject === filterSub);
  const present = filtered.filter(s => getAtt(s.id, selDate) === "present").length;
  const absent = filtered.filter(s => getAtt(s.id, selDate) === "absent").length;

  const days = []; for (let d = 1; d <= dim; d++) days.push(`${month}-${String(d).padStart(2, "0")}`);
  const histF = selSt === "all" ? students : students.filter(s => s.id === selSt);
  const activeDays = days.filter(date => histF.some(s => attendance.find(a => a.student_id === s.id && a.date === date)));

  return <div className="p-3.5 max-w-lg mx-auto fade-in">
    <div className="flex justify-between items-center mb-3">
      <h2 className="font-brand text-[19px] font-extrabold">Điểm danh</h2>
    </div>
    <div className="flex gap-1 p-0.5 bg-inp rounded-lg mb-3">
      {[{k:"today",l:"Hôm nay"},{k:"history",l:"Lịch sử"}].map(t =>
        <button key={t.k} onClick={() => setSub(t.k)} className={`flex-1 py-1.5 rounded-md text-[11px] font-medium cursor-pointer transition-all ${sub===t.k?"bg-accent text-white font-semibold":"text-dim"}`}>{t.l}</button>
      )}
    </div>

    {sub === "today" ? <>
      <Inp type="date" value={selDate} onChange={e => setSelDate(e.target.value)} label="Ngày" />
      <div className="flex gap-1.5 overflow-x-auto pb-1 mb-2.5">
        <Btn s="sm" v={filterSub==="all"?"primary":"ghost"} onClick={() => setFilterSub("all")}>Tất cả ({activeStudents.length})</Btn>
        {allSubs.map(s => <Btn key={s} s="sm" v={filterSub===s?"primary":"ghost"} onClick={() => setFilterSub(s)}>{s}</Btn>)}
      </div>
      <div className="flex gap-1.5 mb-3">
        <Badge color="green">✓ {present}</Badge>
        <Badge color="red">✗ {absent}</Badge>
        <Badge color="dim">— {filtered.length-present-absent}</Badge>
      </div>
      {filtered.length === 0 ? <div className="text-center py-9 text-dim text-xs">Chưa có học sinh</div> :
        <div className="flex flex-col gap-1.5">
          {filtered.map(s => {
            const st = getAtt(s.id, selDate);
            return <div key={s.id} className="flex items-center justify-between bg-card rounded-xl px-3 py-2.5 border border-brd">
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium truncate">{s.name}</div>
                <div className="text-[10px] text-dim">{s.subject} · {countSessions(s.id)} buổi</div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => setAtt(s.id, selDate, st==="present"?null:"present")} className={`w-[34px] h-[34px] rounded-lg flex items-center justify-center text-[15px] font-bold cursor-pointer transition-all ${st==="present"?"bg-ok text-bg":"bg-inp text-dim"}`}>✓</button>
                <button onClick={() => setAtt(s.id, selDate, st==="absent"?null:"absent")} className={`w-[34px] h-[34px] rounded-lg flex items-center justify-center text-[15px] font-bold cursor-pointer transition-all ${st==="absent"?"bg-bad text-white":"bg-inp text-dim"}`}>✗</button>
              </div>
            </div>;
          })}
        </div>}
      <div className="mt-3 flex gap-2">
        <Btn v="success" s="sm" onClick={async () => { for (const s of filtered) { if (!getAtt(s.id, selDate)) await setAtt(s.id, selDate, "present"); } showToast("Đã điểm danh tất cả!"); }}>✓ Tất cả có mặt</Btn>
      </div>
    </> : <>
      <Sel label="Học sinh" value={selSt} onChange={e => setSelSt(e.target.value)} options={[{value:"all",label:"Tất cả"},...students.map(s => ({value:s.id,label:`${s.name} (${s.subject})`}))]} />
      {activeDays.length === 0 ? <div className="text-center py-9 text-dim text-xs">Chưa có dữ liệu {monthLabel}</div> :
        <div className="flex flex-col gap-1.5">
          {activeDays.map(date => {
            const dn = parseInt(date.split("-")[2]);
            const dow = dowOf(date);
            return <div key={date} className="bg-card rounded-xl p-3 border border-brd">
              <div className="text-xs font-bold mb-1.5 text-accent-soft">{dow}, {dn}/{month.split("-")[1]}</div>
              {histF.map(s => {
                const a = attendance.find(x => x.student_id === s.id && x.date === date);
                if (!a) return null;
                return <div key={s.id} className="flex justify-between py-0.5 text-xs">
                  <span>{s.name} <span className="text-dim text-[10px]">({s.subject})</span></span>
                  <Badge color={a.status==="present"?"green":"red"}>{a.status==="present"?"Có mặt":"Vắng"}</Badge>
                </div>;
              })}
            </div>;
          })}
        </div>}
    </>}
  </div>;
}

/* ══════════════════════ STUDENT DETAIL ══════════════════════ */
function StudentDetail({ student, onClose }) {
  const [m, setM] = useState(monthKey());
  const [att, setAtt] = useState([]);
  const [pays, setPays] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!student) return;
    (async () => {
      setLoading(true);
      const dimm = daysIn(m);
      const [aRes, pRes] = await Promise.all([
        supabase.from("attendance").select("*").eq("student_id", student.id).gte("date", `${m}-01`).lte("date", `${m}-${String(dimm).padStart(2,"0")}`),
        supabase.from("payments").select("*").eq("student_id", student.id).order("month", { ascending: false }),
      ]);
      setAtt(aRes.data || []); setPays(pRes.data || []); setLoading(false);
    })();
  }, [student, m]);

  if (!student) return null;

  const dimm = daysIn(m);
  const [yy, mm] = m.split("-").map(Number);
  const offset = (new Date(yy, mm - 1, 1).getDay() + 6) % 7; // T2 đầu tuần
  const attMap = {}; att.forEach(a => { attMap[a.date] = a.status; });
  const presentDays = att.filter(a => a.status === "present").length;
  const absentDays = att.filter(a => a.status === "absent").length;

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= dimm; d++) cells.push(d);

  return <Modal open={true} onClose={onClose} title={student.name}>
    <div className="text-[11px] text-dim mb-3">{student.subject} · {fmt(student.price)}đ/buổi</div>

    <div className="flex justify-between items-center mb-2">
      <h4 className="text-xs font-bold">Lịch điểm danh</h4>
      <input type="month" value={m} onChange={e => setM(e.target.value)} className="bg-inp border border-brd rounded-lg px-2 py-1 text-ink text-[11px] outline-none" />
    </div>

    {loading ? <div className="text-center py-6 text-dim text-xs">Đang tải...</div> : <>
      <div className="flex gap-1.5 mb-2">
        <Badge color="green">Học: {presentDays}</Badge>
        <Badge color="red">Vắng: {absentDays}</Badge>
        <Badge color="accent">{fmt(presentDays * student.price)}đ</Badge>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {["T2","T3","T4","T5","T6","T7","CN"].map(d => <div key={d} className="text-center text-[9px] text-dim font-semibold py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1 mb-4">
        {cells.map((d, i) => {
          if (d === null) return <div key={`e${i}`} />;
          const date = `${m}-${String(d).padStart(2, "0")}`;
          const st = attMap[date];
          return <div key={date} className={`aspect-square flex items-center justify-center rounded-lg text-[11px] font-medium border ${
            st === "present" ? "bg-ok/20 text-ok border-ok/40" :
            st === "absent" ? "bg-bad/20 text-bad border-bad/40" :
            "bg-inp text-dim border-brd"
          }`}>{d}</div>;
        })}
      </div>

      <h4 className="text-xs font-bold mb-2">Lịch sử học phí</h4>
      {pays.length === 0 ? <div className="text-center py-4 text-dim text-[11px]">Chưa có ghi nhận thanh toán</div> :
        <div className="flex flex-col gap-1">
          {pays.map(p =>
            <div key={p.id} className="flex justify-between items-center px-2.5 py-1.5 bg-inp rounded-lg text-xs">
              <span>{monthLabelOf(p.month)}</span>
              <Badge color={p.paid ? "green" : "red"}>{p.paid ? "Đã thu" : "Chưa thu"}</Badge>
            </div>
          )}
        </div>}
      <p className="text-[9px] text-dim mt-2">* Chỉ hiển thị các tháng đã từng được đánh dấu thu/chưa thu</p>
    </>}
  </Modal>;
}

/* ══════════════════════ PROMOTION (LÊN LỚP) ══════════════════════ */
function PromotionModal({ open, onClose, activeStudents, loadAll, showToast }) {
  const [items, setItems] = useState([]);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!open) return;
    setItems(activeStudents.map(s => {
      const p = promoteNext(s.subject);
      return {
        id: s.id, name: s.name, from: s.subject, type: p.type,
        options: p.options || null,
        to: p.type === "normal" ? p.to : p.type === "choice" ? p.options[0] : p.type === "manual" ? s.subject : null,
        checked: p.type !== "manual",
      };
    }));
  }, [open, activeStudents]);

  if (!open) return null;
  const selected = items.filter(i => i.checked);

  const apply = async () => {
    if (selected.length === 0) return;
    if (!confirm(`Xác nhận lên lớp cho ${selected.length} học sinh? Hành động này áp dụng ngay.`)) return;
    setApplying(true);
    await Promise.all(selected.map(i =>
      i.type === "graduate"
        ? supabase.from("students").update({ status: "graduated" }).eq("id", i.id)
        : supabase.from("students").update({ subject: i.to }).eq("id", i.id)
    ));
    setApplying(false);
    await loadAll();
    showToast(`Đã lên lớp ${selected.length} HS!`);
    onClose();
  };

  const toggleItem = (id) => setItems(prev => prev.map(i => i.id === id ? { ...i, checked: !i.checked } : i));
  const setTo = (id, to) => setItems(prev => prev.map(i => i.id === id ? { ...i, to } : i));

  return <Modal open={open} onClose={onClose} title="🎓 Lên lớp toàn trung tâm">
    <p className="text-[11px] text-dim mb-3">Xem trước và bỏ chọn những bạn không lên lớp (ở lại lớp / nghỉ học). HS lớp 12 sẽ được đánh dấu Tốt nghiệp và ẩn khỏi danh sách (dữ liệu vẫn được giữ).</p>
    <div className="flex gap-1.5 mb-3">
      <Badge color="accent">Đã chọn: {selected.length}/{items.length}</Badge>
      <Badge color="orange">🎓 Tốt nghiệp: {selected.filter(i=>i.type==="graduate").length}</Badge>
    </div>
    <div className="flex flex-col gap-1.5 mb-4">
      {items.map(i =>
        <div key={i.id} className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${i.checked ? "bg-card border-accent/40" : "bg-inp border-brd opacity-60"}`}>
          <input type="checkbox" checked={i.checked} onChange={() => toggleItem(i.id)} className="w-4 h-4 accent-[#2B465C] shrink-0 cursor-pointer" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium truncate">{i.name}</div>
            <div className="text-[10px] text-dim flex items-center gap-1 flex-wrap">
              <span>{i.from}</span><span>→</span>
              {i.type === "graduate" ? <span className="text-warn font-semibold">🎓 Tốt nghiệp</span> :
               i.type === "choice" ?
                <select value={i.to} onChange={e => setTo(i.id, e.target.value)} className="bg-inp border border-brd rounded px-1 py-0.5 text-ink text-[10px] outline-none">
                  {i.options.map(o => <option key={o} value={o}>{o}</option>)}
                </select> :
               i.type === "manual" ?
                <select value={i.to} onChange={e => setTo(i.id, e.target.value)} className="bg-inp border border-brd rounded px-1 py-0.5 text-ink text-[10px] outline-none">
                  {SUBJECTS.map(o => <option key={o} value={o}>{o}</option>)}
                </select> :
                <span className="text-ok font-semibold">{i.to}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
    <Btn onClick={apply} disabled={applying || selected.length === 0} className="w-full justify-center">
      {applying ? "Đang xử lý..." : `Xác nhận lên lớp ${selected.length} HS`}
    </Btn>
  </Modal>;
}

/* ══════════════════════ STUDENTS ══════════════════════ */
function StudentsPage({ activeStudents, gradStudents, setStudents, month, monthLabel, countSessions, isPaid, togglePaid, copyMsg, showToast, loadAll }) {
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name:"", subject:SUBJECTS[0], price:110000 });
  const [editId, setEditId] = useState(null);
  const [bulk, setBulk] = useState("");
  const [search, setSearch] = useState("");
  const [filterSub, setFilterSub] = useState("all");
  const [detailStudent, setDetailStudent] = useState(null);
  const [showGrad, setShowGrad] = useState(false);

  const allSubs = [...new Set(activeStudents.map(s => s.subject))].sort();
  const baseList = showGrad ? gradStudents : activeStudents;
  const filtered = baseList.filter(s => {
    const ms = !search || s.name.toLowerCase().includes(search.toLowerCase());
    const mf = showGrad || filterSub === "all" || s.subject === filterSub;
    return ms && mf;
  });

  const addS = async () => {
    if (!form.name.trim()) return;
    const { data } = await supabase.from("students").insert({ name: form.name.trim(), subject: form.subject, price: form.price }).select().single();
    if (data) { setStudents(prev => [...prev, data].sort((a,b) => a.name.localeCompare(b.name))); showToast("Đã thêm!"); }
    setForm({ name:"", subject:SUBJECTS[0], price:110000 }); setModal(null);
  };

  const updateS = async () => {
    if (!form.name.trim()) return;
    await supabase.from("students").update({ name: form.name.trim(), subject: form.subject, price: form.price }).eq("id", editId);
    setStudents(prev => prev.map(s => s.id===editId ? {...s, name:form.name.trim(), subject:form.subject, price:form.price} : s));
    setModal(null); showToast("Đã cập nhật!");
  };

  const deleteS = async (id) => {
    if (!confirm("Xóa học sinh này? Toàn bộ dữ liệu điểm danh của bạn này cũng sẽ bị xóa.")) return;
    await supabase.from("students").delete().eq("id", id);
    setStudents(prev => prev.filter(s => s.id !== id));
  };

  const restoreS = async (id) => {
    await supabase.from("students").update({ status: "active" }).eq("id", id);
    setStudents(prev => prev.map(s => s.id === id ? { ...s, status: "active" } : s));
    showToast("Đã khôi phục!");
  };

  const bulkAdd = async () => {
    const lines = bulk.split("\n").map(l => l.trim()).filter(Boolean);
    const rows = lines.map(line => {
      const p = line.split(/[,;\t]+/).map(x => x.trim());
      return { name: p[0]||"", subject: p[1]||SUBJECTS[0], price: parseInt(p[2])||110000 };
    }).filter(r => r.name);
    if (!rows.length) return;
    const { data } = await supabase.from("students").insert(rows).select();
    if (data) { setStudents(prev => [...prev, ...data].sort((a,b) => a.name.localeCompare(b.name))); showToast(`Đã thêm ${data.length} HS!`); }
    setBulk(""); setModal(null);
  };

  const paidCount = activeStudents.filter(s => isPaid(s.id)).length;

  return <div className="p-3.5 max-w-lg mx-auto fade-in">
    <div className="flex justify-between items-center mb-3 flex-wrap gap-1.5">
      <div>
        <h2 className="font-brand text-[19px] font-extrabold">Học sinh</h2>
        <p className="text-[10px] text-dim">{activeStudents.length} HS · {monthLabel}</p>
      </div>
      <div className="flex gap-1.5">
        <Btn s="sm" onClick={() => { setForm({name:"",subject:SUBJECTS[0],price:110000}); setModal("add"); }}>+ Thêm</Btn>
        <Btn s="sm" v="ghost" onClick={() => setModal("bulk")}>Nhập DS</Btn>
        <Btn s="sm" v="orange" onClick={() => setModal("promote")}>🎓 Lên lớp</Btn>
      </div>
    </div>

    <div className="flex gap-2 mb-3 flex-wrap">
      <Badge color="green">Đã thu: {paidCount}</Badge>
      <Badge color="red">Chưa thu: {activeStudents.length-paidCount}</Badge>
      {gradStudents.length > 0 &&
        <button onClick={() => setShowGrad(!showGrad)} className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer transition-all ${showGrad ? "bg-warn text-bg" : "bg-warn/20 text-warn"}`}>
          🎓 Tốt nghiệp ({gradStudents.length})
        </button>}
    </div>

    <div className="relative mb-2.5">
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm học sinh..." className="w-full py-2.5 pl-8 pr-3 bg-inp border border-brd rounded-lg text-ink text-sm outline-none" />
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-dim text-sm">🔍</span>
    </div>

    {!showGrad && <div className="flex gap-1.5 overflow-x-auto pb-1 mb-2.5">
      <Btn s="sm" v={filterSub==="all"?"primary":"ghost"} onClick={() => setFilterSub("all")}>Tất cả</Btn>
      {allSubs.map(s => <Btn key={s} s="sm" v={filterSub===s?"primary":"ghost"} onClick={() => setFilterSub(s)}>{s}</Btn>)}
    </div>}

    {showGrad && <p className="text-[10px] text-warn mb-2">Đang xem danh sách HS đã tốt nghiệp. Bấm 🎓 phía trên để quay lại.</p>}

    {filtered.length === 0 ? <div className="text-center py-9 text-dim text-xs">{search?"Không tìm thấy":showGrad?"Chưa có HS tốt nghiệp":"Chưa có HS"}</div> :
      <div className="flex flex-col gap-1.5">
        {filtered.map(s => {
          const sessions = countSessions(s.id);
          const paid = isPaid(s.id);
          return <div key={s.id} className="bg-card rounded-xl px-3 py-2.5 border border-brd">
            <div className="flex justify-between items-start">
              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setDetailStudent(s)}>
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-semibold truncate underline decoration-dotted decoration-dim underline-offset-2">{s.name}</span>
                  {!showGrad && paid && <Badge color="green">Đã thu</Badge>}
                  {showGrad && <Badge color="orange">🎓</Badge>}
                </div>
                <div className="text-[10px] text-dim mt-0.5">{s.subject} · {fmt(s.price)}đ/buổi{!showGrad && ` · ${sessions} buổi = ${fmt(sessions*s.price)}đ`}</div>
              </div>
              <div className="flex gap-1 shrink-0 ml-1.5">
                {showGrad ? <>
                  <Btn s="sm" v="success" onClick={() => restoreS(s.id)}>Khôi phục</Btn>
                  <Btn s="sm" v="danger" onClick={() => deleteS(s.id)}>🗑</Btn>
                </> : <>
                  <Btn s="sm" v={paid?"success":"orange"} onClick={() => { togglePaid(s.id); showToast(paid?"Bỏ đánh dấu":"Đã thu!"); }}>{paid?"💰":"Thu"}</Btn>
                  <Btn s="sm" v="ghost" onClick={() => copyMsg(s)}>📋</Btn>
                  <Btn s="sm" v="ghost" onClick={() => { setEditId(s.id); setForm({name:s.name,subject:s.subject,price:s.price}); setModal("edit"); }}>✏️</Btn>
                  <Btn s="sm" v="danger" onClick={() => deleteS(s.id)}>🗑</Btn>
                </>}
              </div>
            </div>
          </div>;
        })}
      </div>}

    <Modal open={modal==="add"||modal==="edit"} onClose={() => setModal(null)} title={modal==="add"?"Thêm học sinh":"Sửa học sinh"}>
      <Inp label="Họ tên" value={form.name} onChange={e => setForm(p=>({...p,name:e.target.value}))} placeholder="Nguyễn Văn A" />
      <Sel label="Môn học" value={form.subject} onChange={e => setForm(p=>({...p,subject:e.target.value}))} options={SUBJECTS} />
      <Inp label="Đơn giá (đ/buổi)" type="number" value={form.price} onChange={e => setForm(p=>({...p,price:parseInt(e.target.value)||0}))} />
      <Btn onClick={modal==="add"?addS:updateS} className="w-full justify-center mt-1.5">{modal==="add"?"Thêm":"Lưu"}</Btn>
    </Modal>

    <Modal open={modal==="bulk"} onClose={() => setModal(null)} title="Nhập danh sách">
      <p className="text-[11px] text-dim mb-1.5">Mỗi dòng 1 HS: <b>Tên, Môn, Giá</b></p>
      <p className="text-[10px] text-dim mb-2.5">VD: Nguyễn Văn A, Toán 10, 110000</p>
      <textarea value={bulk} onChange={e => setBulk(e.target.value)} rows={6} placeholder={"Nguyễn Văn A, Toán 10, 110000\nTrần Thị B, Lý 11, 110000"} className="w-full p-2.5 bg-inp border border-brd rounded-lg text-ink text-xs outline-none resize-y" />
      <Btn onClick={bulkAdd} className="w-full justify-center mt-1.5">Nhập {bulk.split("\n").filter(l=>l.trim()).length} HS</Btn>
    </Modal>

    <PromotionModal open={modal==="promote"} onClose={() => setModal(null)} activeStudents={activeStudents} loadAll={loadAll} showToast={showToast} />

    {detailStudent && <StudentDetail student={detailStudent} onClose={() => setDetailStudent(null)} />}
  </div>;
}

/* ══════════════════════ LỊCH THÁNG + CHỌN THÁNG (dùng chung) ══════════════════════ */
function MonthNav({ month, setMonth, onDark, picker }) {
  const btn = `w-9 h-9 flex items-center justify-center rounded-lg text-lg font-bold cursor-pointer transition-colors ${onDark ? "text-white/85 active:bg-white/15" : "text-accent bg-inp border border-brd"}`;
  return <div className="flex items-center gap-1">
    <button aria-label="Tháng trước" onClick={() => setMonth(shiftMonth(month, -1))} className={btn}>‹</button>
    <div className={`relative min-w-[74px] text-center text-[13px] font-bold ${onDark ? "text-white" : "text-ink"}`}>
      {monthLabelOf(month)}
      {picker && <input type="month" aria-label="Chọn tháng" value={month}
        onChange={e => e.target.value && setMonth(e.target.value)}
        onClick={e => { try { e.target.showPicker?.(); } catch {} }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />}
    </div>
    <button aria-label="Tháng sau" onClick={() => setMonth(shiftMonth(month, 1))} className={btn}>›</button>
  </div>;
}

function MonthCalendar({ month, marks }) {
  const offset = (parseYmd(`${month}-01`).getDay() + 6) % 7; // T2 đầu tuần
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysIn(month); d++) cells.push(d);
  return <>
    <div className="grid grid-cols-7 gap-1 mb-1">
      {["T2","T3","T4","T5","T6","T7","CN"].map(d => <div key={d} className="text-center text-[9px] text-dim font-semibold py-1">{d}</div>)}
    </div>
    <div className="grid grid-cols-7 gap-1 mb-4">
      {cells.map((d, i) => {
        if (d === null) return <div key={`e${i}`} />;
        const mk = marks[`${month}-${pad(d)}`];
        return <div key={d} className={`aspect-square flex flex-col items-center justify-center rounded-lg text-[11px] font-medium border ${mk ? mk.cls : "bg-inp text-dim border-brd"}`}>
          <span>{d}</span>
          {mk?.label && <span className="text-[8px] leading-none font-bold mt-0.5">{mk.label}</span>}
        </div>;
      })}
    </div>
  </>;
}

/* ══════════════════════ CHI TIẾT GV THUÊ PHÒNG ══════════════════════ */
function ExtDetail({ t, rentals, month, setMonth, paid, onTogglePaid, onCopy, onAdd, onEdit, onDelete, onDelRental, onClose }) {
  const hours = rentals.reduce((a, r) => a + Number(r.hours), 0);
  const total = hours * t.price_per_hour;
  const marks = {};
  rentals.forEach(r => {
    const h = (marks[r.date]?.h || 0) + Number(r.hours);
    marks[r.date] = { h, label: `${h}h`, cls: "bg-brand/20 text-warn border-brand/50" };
  });
  return <Modal open={true} onClose={onClose} title={t.name}>
    <div className="flex justify-between items-center mb-3">
      <div className="text-[11px] text-dim">Phòng {t.room} · {fmt(t.price_per_hour)}đ/tiếng</div>
      <Btn s="sm" v="ghost" onClick={onEdit}>✏️ Sửa</Btn>
    </div>

    <div className="flex justify-between items-center mb-2">
      <h4 className="text-xs font-bold">Các buổi thuê phòng</h4>
      <MonthNav month={month} setMonth={setMonth} />
    </div>
    <div className="flex gap-1.5 mb-2 flex-wrap">
      <Badge color="orange">{rentals.length} buổi · {hours} tiếng</Badge>
      <Badge color="accent">{fmt(total)}đ</Badge>
      <Badge color={paid ? "green" : "red"}>{paid ? "Đã thu" : "Chưa thu"}</Badge>
    </div>

    <MonthCalendar month={month} marks={marks} />

    {rentals.length === 0 ? <div className="text-center py-4 text-dim text-[11px] mb-3">Chưa có buổi thuê nào trong {monthLabelOf(month)}</div> :
      <div className="flex flex-col gap-1 mb-4">
        {rentals.map(r =>
          <div key={r.id} className="flex justify-between items-center px-2.5 py-2 bg-inp rounded-lg text-xs">
            <span className="font-medium">{dowOf(r.date)}, {dm(r.date)}</span>
            <div className="flex items-center gap-2">
              <span className="text-dim">{Number(r.hours)} tiếng</span>
              <span className="font-semibold text-warn">{fmt(Number(r.hours) * t.price_per_hour)}đ</span>
              <button aria-label="Xóa buổi thuê" onClick={() => onDelRental(r)} className="w-7 h-7 rounded-md bg-bad/10 text-bad cursor-pointer">×</button>
            </div>
          </div>
        )}
      </div>}

    <div className="flex gap-1.5 flex-wrap mb-4">
      <Btn onClick={onAdd}>+ Thêm buổi thuê</Btn>
      <Btn v={paid ? "success" : "orange"} onClick={onTogglePaid}>{paid ? "✓ Đã thu tiền" : "Đánh dấu đã thu"}</Btn>
      <Btn v="ghost" onClick={onCopy}>📋 Copy tin nhắn</Btn>
    </div>
    <button onClick={onDelete} className="text-[11px] text-bad underline underline-offset-2 cursor-pointer">Xóa giáo viên này</button>
  </Modal>;
}

/* ══════════════════════ CHI TIẾT GV NỘI BỘ ══════════════════════ */
function IntDetail({ t, shifts, weekRows, month, setMonth, paid, onTogglePaid, onToggleWeek, onAdd, onEdit, onDelete, onDelShift, onClose }) {
  const weekly = t.pay_cycle === "week";
  const marks = {};
  shifts.forEach(s => { marks[s.date] = { cls: "bg-accent/15 text-accent border-accent/40", label: "ca" }; });

  const ShiftRow = ({ s }) =>
    <div className="flex justify-between items-center px-2.5 py-2 bg-inp rounded-lg text-xs">
      <div className="min-w-0">
        <span className="font-medium">{dowOf(s.date)}, {dm(s.date)}</span>
        {s.note && <span className="text-dim"> · {s.note}</span>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-semibold text-accent-soft">{fmt(t.pay_per_shift)}đ</span>
        <button aria-label="Xóa ca dạy" onClick={() => onDelShift(s)} className="w-7 h-7 rounded-md bg-bad/10 text-bad cursor-pointer">×</button>
      </div>
    </div>;

  return <Modal open={true} onClose={onClose} title={t.name}>
    <div className="flex justify-between items-center mb-3 gap-2">
      <div className="text-[11px] text-dim flex items-center gap-1.5 flex-wrap">
        <span>{t.subject} · {fmt(t.pay_per_shift)}đ/ca</span>
        <Badge color={weekly ? "orange" : "accent"}>{weekly ? "Lương tuần" : "Lương tháng"}</Badge>
      </div>
      <Btn s="sm" v="ghost" onClick={onEdit}>✏️ Sửa</Btn>
    </div>

    <div className="flex justify-between items-center mb-2">
      <h4 className="text-xs font-bold">Các ca đã dạy</h4>
      <MonthNav month={month} setMonth={setMonth} />
    </div>
    <div className="flex gap-1.5 mb-2 flex-wrap">
      <Badge color="accent">{shifts.length} ca trong tháng</Badge>
      <Badge color="accent">{fmt(shifts.length * t.pay_per_shift)}đ</Badge>
      {!weekly && <Badge color={paid ? "green" : "red"}>{paid ? "Đã trả lương" : "Chưa trả"}</Badge>}
    </div>

    <MonthCalendar month={month} marks={marks} />

    {weekly ? <>
      <h4 className="text-xs font-bold mb-2">Trả lương theo tuần</h4>
      {weekRows.length === 0 ? <div className="text-center py-4 text-dim text-[11px] mb-3">Chưa có ca dạy nào trong các tuần của {monthLabelOf(month)}</div> :
        <div className="flex flex-col gap-2 mb-4">
          {weekRows.map(w =>
            <div key={w.start} className={`rounded-xl border p-2.5 ${w.paid ? "border-ok/40 bg-ok/5" : "border-brd bg-card"}`}>
              <div className="flex justify-between items-center mb-1.5 gap-2">
                <div>
                  <div className="text-xs font-bold">Tuần {dm(w.start)} – {dm(w.end)}</div>
                  <div className="text-[11px] text-dim">{w.shifts.length} ca · <span className="font-semibold text-ink">{fmt(w.shifts.length * t.pay_per_shift)}đ</span></div>
                </div>
                <Btn s="sm" v={w.paid ? "success" : "orange"} onClick={() => onToggleWeek(w)}>{w.paid ? "✓ Đã trả" : "Trả lương"}</Btn>
              </div>
              <div className="flex flex-col gap-1">{w.shifts.map(s => <ShiftRow key={s.id} s={s} />)}</div>
            </div>
          )}
        </div>}
      <p className="text-[9px] text-dim mb-3">* Tuần tính từ thứ Hai đến Chủ nhật. Tuần vắt qua 2 tháng hiện ở cả 2 tháng và chỉ cần đánh dấu một lần.</p>
    </> : (
      shifts.length === 0 ? <div className="text-center py-4 text-dim text-[11px] mb-3">Chưa có ca dạy nào trong {monthLabelOf(month)}</div> :
        <div className="flex flex-col gap-1 mb-4">{shifts.map(s => <ShiftRow key={s.id} s={s} />)}</div>
    )}

    <div className="flex gap-1.5 flex-wrap mb-4">
      <Btn onClick={onAdd}>+ Chấm ca dạy</Btn>
      {!weekly && <Btn v={paid ? "success" : "orange"} onClick={onTogglePaid}>{paid ? "✓ Đã trả lương" : "Đánh dấu đã trả"}</Btn>}
    </div>
    <button onClick={onDelete} className="text-[11px] text-bad underline underline-offset-2 cursor-pointer">Xóa giáo viên này</button>
  </Modal>;
}

/* ══════════════════════ TEACHERS ══════════════════════ */
function TeachersPage({ extTeachers, setExtTeachers, extRentals, setExtRentals, intTeachers, setIntTeachers, intShifts, intShiftsAll, setIntShiftsAll, month, setMonth, monthLabel, showToast, isExtPaid, toggleExtPaid, isIntPaid, toggleIntPaid, isWeekPaid, toggleWeekPaid, copyRentMsg }) {
  const [sub, setSub] = useState("ext");
  const [modal, setModal] = useState(null);   // extForm | intForm | addRental | addShift
  const [form, setForm] = useState({});
  const [selId, setSelId] = useState(null);
  const [detail, setDetail] = useState(null); // { kind: "ext" | "int", id }
  const [shiftDate, setShiftDate] = useState(today());
  const [rentalHours, setRentalHours] = useState(2);
  const [shiftNote, setShiftNote] = useState("");

  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  const weeks = useMemo(() => weeksOfMonth(month), [month]);
  const rentalsOf = (tid) => extRentals.filter(r => r.teacher_id === tid).sort(byDate);
  const shiftsOf = (tid) => intShifts.filter(s => s.teacher_id === tid).sort(byDate);
  const weekRowsOf = (tid) => weeks.map(w => ({
    ...w,
    shifts: intShiftsAll.filter(s => s.teacher_id === tid && s.date >= w.start && s.date <= w.end).sort(byDate),
    paid: isWeekPaid(tid, w.start),
  })).filter(w => w.shifts.length > 0);
  const dayList = (rows) => [...new Set(rows.map(r => parseInt(r.date.slice(8))))].join(", ");

  /* ── GV thuê phòng ── */
  const saveExt = async () => {
    if (!form.name?.trim()) return;
    const row = { name: form.name.trim(), room: form.room || ROOMS[0], price_per_hour: form.pricePerHour || 0 };
    if (form.id) {
      const { error } = await supabase.from("ext_teachers").update(row).eq("id", form.id);
      if (error) return showToast("Không lưu được, thử lại nhé");
      setExtTeachers(prev => prev.map(t => t.id === form.id ? { ...t, ...row } : t)); showToast("Đã cập nhật!");
    } else {
      const { data } = await supabase.from("ext_teachers").insert(row).select().single();
      if (data) { setExtTeachers(prev => [...prev, data]); showToast("Đã thêm!"); }
    }
    setModal(null);
  };
  const delExt = async (t) => {
    if (!confirm(`Xóa giáo viên "${t.name}"? Toàn bộ buổi thuê phòng của giáo viên này cũng sẽ bị xóa.`)) return;
    const { error } = await supabase.from("ext_teachers").delete().eq("id", t.id);
    if (error) return showToast("Không xóa được, thử lại nhé");
    setExtTeachers(prev => prev.filter(x => x.id !== t.id)); setDetail(null);
  };
  const addRental = async () => {
    if (!(rentalHours > 0)) return showToast("Nhập số tiếng thuê");
    const { data } = await supabase.from("ext_rentals").insert({ teacher_id: selId, date: shiftDate, hours: rentalHours }).select().single();
    if (data) { if (data.date.startsWith(month)) setExtRentals(prev => [...prev, data]); showToast("Đã thêm buổi thuê!"); }
    else showToast("Không lưu được, thử lại nhé");
    setModal(null);
  };
  const delRental = async (r) => {
    if (!confirm(`Xóa buổi thuê ngày ${dm(r.date)} (${Number(r.hours)} tiếng)?`)) return;
    const { error } = await supabase.from("ext_rentals").delete().eq("id", r.id);
    if (error) return showToast("Không xóa được, thử lại nhé");
    setExtRentals(prev => prev.filter(x => x.id !== r.id)); showToast("Đã xóa buổi thuê");
  };

  /* ── GV nội bộ ── */
  const saveInt = async () => {
    if (!form.name?.trim()) return;
    const row = { name: form.name.trim(), subject: form.subject || SUBJECTS[0], pay_per_shift: form.payPerShift || 0, pay_cycle: form.payCycle || "month" };
    if (form.id) {
      const { error } = await supabase.from("int_teachers").update(row).eq("id", form.id);
      if (error) return showToast("Không lưu được, thử lại nhé");
      setIntTeachers(prev => prev.map(t => t.id === form.id ? { ...t, ...row } : t)); showToast("Đã cập nhật!");
    } else {
      const { data } = await supabase.from("int_teachers").insert(row).select().single();
      if (data) { setIntTeachers(prev => [...prev, data]); showToast("Đã thêm!"); }
    }
    setModal(null);
  };
  const delInt = async (t) => {
    if (!confirm(`Xóa giáo viên "${t.name}"? Toàn bộ ca dạy đã chấm của giáo viên này cũng sẽ bị xóa.`)) return;
    const { error } = await supabase.from("int_teachers").delete().eq("id", t.id);
    if (error) return showToast("Không xóa được, thử lại nhé");
    setIntTeachers(prev => prev.filter(x => x.id !== t.id)); setDetail(null);
  };
  const addShift = async () => {
    const { data, error } = await supabase.from("int_shifts").insert({ teacher_id: selId, date: shiftDate, note: shiftNote.trim() || null }).select().single();
    if (error?.code === "23505") return showToast(`Ngày ${dm(shiftDate)} đã chấm ca rồi`);
    if (data) {
      if (data.date >= weeks[0].start && data.date <= weeks[weeks.length - 1].end) setIntShiftsAll(prev => [...prev, data]);
      showToast("Đã chấm ca!");
    } else showToast("Không lưu được, thử lại nhé");
    setShiftNote(""); setModal(null);
  };
  const delShift = async (s) => {
    if (!confirm(`Xóa ca dạy ngày ${dm(s.date)}?`)) return;
    const { error } = await supabase.from("int_shifts").delete().eq("id", s.id);
    if (error) return showToast("Không xóa được, thử lại nhé");
    setIntShiftsAll(prev => prev.filter(x => x.id !== s.id)); showToast("Đã xóa ca dạy");
  };

  const openExtForm = (t) => { setForm(t ? { id: t.id, name: t.name, room: t.room, pricePerHour: t.price_per_hour } : { name: "", room: ROOMS[0], pricePerHour: 0 }); setModal("extForm"); };
  const openIntForm = (t) => { setForm(t ? { id: t.id, name: t.name, subject: t.subject, payPerShift: t.pay_per_shift, payCycle: t.pay_cycle || "month" } : { name: "", subject: SUBJECTS[0], payPerShift: 0, payCycle: "month" }); setModal("intForm"); };
  const openAdd = (kind, id) => { setSelId(id); setShiftDate(today().startsWith(month) ? today() : `${month}-01`); setModal(kind); };

  const dExt = detail?.kind === "ext" ? extTeachers.find(t => t.id === detail.id) : null;
  const dInt = detail?.kind === "int" ? intTeachers.find(t => t.id === detail.id) : null;
  const subjectOptions = form.subject && !SUBJECTS.includes(form.subject) ? [form.subject, ...SUBJECTS] : SUBJECTS;
  const roomOptions = form.room && !ROOMS.includes(form.room) ? [form.room, ...ROOMS] : ROOMS;

  return <div className="p-3.5 max-w-lg mx-auto fade-in">
    <div className="flex justify-between items-center mb-3">
      <h2 className="font-brand text-[19px] font-extrabold">Giáo viên</h2>
      <Btn s="sm" onClick={() => sub === "ext" ? openExtForm(null) : openIntForm(null)}>+ Thêm GV</Btn>
    </div>
    <div className="flex gap-1 p-0.5 bg-card border border-brd rounded-lg mb-3">
      {[{k:"ext",l:`Thuê phòng (${extTeachers.length})`},{k:"int",l:`Nội bộ (${intTeachers.length})`}].map(t =>
        <button key={t.k} onClick={() => setSub(t.k)} className={`flex-1 py-2 rounded-md text-[12px] cursor-pointer transition-all ${sub===t.k?"bg-accent text-white font-semibold":"text-dim"}`}>{t.l}</button>
      )}
    </div>

    {sub === "ext" ? (
      extTeachers.length === 0 ? <div className="text-center py-9 text-dim text-xs">Chưa có giáo viên thuê phòng</div> :
        <div className="flex flex-col gap-2">
          {extTeachers.map(t => {
            const rs = rentalsOf(t.id);
            const h = rs.reduce((a, r) => a + Number(r.hours), 0);
            const m = h * t.price_per_hour;
            const paid = isExtPaid(t.id);
            return <div key={t.id} className="bg-card rounded-xl p-3 border border-brd">
              <div className="flex justify-between items-start gap-2">
                <button className="min-w-0 flex-1 text-left cursor-pointer" onClick={() => setDetail({ kind: "ext", id: t.id })}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-semibold truncate">{t.name}</span>
                    {paid && <Badge color="green">Đã thu</Badge>}
                  </div>
                  <div className="text-[11px] text-dim">Phòng {t.room} · {fmt(t.price_per_hour)}đ/tiếng</div>
                  <div className="text-[12px] text-warn mt-1 font-semibold">{rs.length} buổi · {h} tiếng · {fmt(m)}đ</div>
                  {rs.length > 0 && <div className="text-[11px] text-dim mt-0.5 truncate">Ngày {dayList(rs)}</div>}
                  <div className="text-[11px] text-accent-soft mt-1 font-semibold">Xem các buổi thuê ›</div>
                </button>
                <div className="flex gap-1 shrink-0">
                  <Btn s="sm" v={paid?"success":"orange"} onClick={() => { toggleExtPaid(t.id); showToast(paid?"Bỏ đánh dấu":"Đã thu!"); }}>{paid?"✓ Đã thu":"Thu"}</Btn>
                  <Btn s="sm" v="ghost" onClick={() => copyRentMsg(t, h, m)}>📋</Btn>
                  <Btn s="sm" v="ghost" onClick={() => openAdd("addRental", t.id)}>+ Buổi</Btn>
                </div>
              </div>
            </div>;
          })}
        </div>
    ) : (
      intTeachers.length === 0 ? <div className="text-center py-9 text-dim text-xs">Chưa có giáo viên nội bộ</div> :
        <div className="flex flex-col gap-2">
          {intTeachers.map(t => {
            const ss = shiftsOf(t.id);
            const weekly = t.pay_cycle === "week";
            const wr = weekly ? weekRowsOf(t.id) : [];
            const unpaidWeeks = wr.filter(w => !w.paid).length;
            const paid = isIntPaid(t.id);
            return <div key={t.id} className="bg-card rounded-xl p-3 border border-brd">
              <div className="flex justify-between items-start gap-2">
                <button className="min-w-0 flex-1 text-left cursor-pointer" onClick={() => setDetail({ kind: "int", id: t.id })}>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[14px] font-semibold truncate">{t.name}</span>
                    {weekly && <Badge color="orange">Lương tuần</Badge>}
                    {!weekly && paid && <Badge color="green">Đã trả lương</Badge>}
                    {weekly && wr.length > 0 && (unpaidWeeks === 0 ? <Badge color="green">Đã trả đủ</Badge> : <Badge color="red">{unpaidWeeks} tuần chưa trả</Badge>)}
                  </div>
                  <div className="text-[11px] text-dim">{t.subject} · {fmt(t.pay_per_shift)}đ/ca</div>
                  <div className="text-[12px] text-accent-soft mt-1 font-semibold">{ss.length} ca · {fmt(ss.length * t.pay_per_shift)}đ</div>
                  {ss.length > 0 && <div className="text-[11px] text-dim mt-0.5 truncate">Ngày {dayList(ss)}</div>}
                  <div className="text-[11px] text-accent-soft mt-1 font-semibold">Xem các ca dạy ›</div>
                </button>
                <div className="flex gap-1 shrink-0">
                  {weekly
                    ? <Btn s="sm" v={wr.length > 0 && unpaidWeeks === 0 ? "success" : "orange"} onClick={() => setDetail({ kind: "int", id: t.id })}>Trả theo tuần</Btn>
                    : <Btn s="sm" v={paid?"success":"orange"} onClick={() => { toggleIntPaid(t.id); showToast(paid?"Bỏ đánh dấu":"Đã trả lương!"); }}>{paid?"✓ Đã trả":"Trả"}</Btn>}
                  <Btn s="sm" v="ghost" onClick={() => openAdd("addShift", t.id)}>+ Ca</Btn>
                </div>
              </div>
            </div>;
          })}
        </div>
    )}

    {dExt && <ExtDetail t={dExt} rentals={rentalsOf(dExt.id)} month={month} setMonth={setMonth}
      paid={isExtPaid(dExt.id)} onTogglePaid={() => toggleExtPaid(dExt.id)}
      onCopy={() => { const rs = rentalsOf(dExt.id); const h = rs.reduce((a, r) => a + Number(r.hours), 0); copyRentMsg(dExt, h, h * dExt.price_per_hour); }}
      onAdd={() => openAdd("addRental", dExt.id)} onEdit={() => openExtForm(dExt)} onDelete={() => delExt(dExt)}
      onDelRental={delRental} onClose={() => setDetail(null)} />}

    {dInt && <IntDetail t={dInt} shifts={shiftsOf(dInt.id)} weekRows={weekRowsOf(dInt.id)} month={month} setMonth={setMonth}
      paid={isIntPaid(dInt.id)} onTogglePaid={() => toggleIntPaid(dInt.id)} onToggleWeek={(w) => toggleWeekPaid(dInt.id, w.start)}
      onAdd={() => openAdd("addShift", dInt.id)} onEdit={() => openIntForm(dInt)} onDelete={() => delInt(dInt)}
      onDelShift={delShift} onClose={() => setDetail(null)} />}

    <Modal open={modal==="extForm"} onClose={() => setModal(null)} title={form.id ? "Sửa GV thuê phòng" : "Thêm GV thuê phòng"}>
      <Inp label="Tên" value={form.name||""} onChange={e => setForm(p=>({...p,name:e.target.value}))} />
      <Sel label="Phòng" value={form.room||ROOMS[0]} onChange={e => setForm(p=>({...p,room:e.target.value}))} options={roomOptions} />
      <Inp label="Đơn giá (đ/tiếng)" type="number" inputMode="numeric" value={form.pricePerHour||0} onChange={e => setForm(p=>({...p,pricePerHour:parseInt(e.target.value)||0}))} />
      <Btn onClick={saveExt} className="w-full justify-center">{form.id ? "Lưu" : "Thêm"}</Btn>
    </Modal>
    <Modal open={modal==="addRental"} onClose={() => setModal(null)} title="Thêm buổi thuê phòng">
      <Inp label="Ngày" type="date" value={shiftDate} onChange={e => setShiftDate(e.target.value)} />
      <Inp label="Số tiếng" type="number" inputMode="decimal" step="0.5" value={rentalHours} onChange={e => setRentalHours(parseFloat(e.target.value)||0)} />
      <Btn onClick={addRental} className="w-full justify-center">Lưu</Btn>
    </Modal>
    <Modal open={modal==="intForm"} onClose={() => setModal(null)} title={form.id ? "Sửa GV nội bộ" : "Thêm GV nội bộ"}>
      <Inp label="Tên" value={form.name||""} onChange={e => setForm(p=>({...p,name:e.target.value}))} />
      <Sel label="Môn" value={form.subject||SUBJECTS[0]} onChange={e => setForm(p=>({...p,subject:e.target.value}))} options={subjectOptions} />
      <Inp label="Lương/ca (đ)" type="number" inputMode="numeric" value={form.payPerShift||0} onChange={e => setForm(p=>({...p,payPerShift:parseInt(e.target.value)||0}))} />
      <label className="block text-[11px] text-dim font-medium mb-1">Trả lương theo</label>
      <div className="flex gap-1 p-0.5 bg-inp border border-brd rounded-lg mb-3">
        {[{k:"month",l:"Tháng"},{k:"week",l:"Tuần"}].map(o =>
          <button key={o.k} onClick={() => setForm(p=>({...p,payCycle:o.k}))} className={`flex-1 py-2 rounded-md text-[12px] cursor-pointer transition-all ${(form.payCycle||"month")===o.k?"bg-accent text-white font-semibold":"text-dim"}`}>{o.l}</button>
        )}
      </div>
      <Btn onClick={saveInt} className="w-full justify-center">{form.id ? "Lưu" : "Thêm"}</Btn>
    </Modal>
    <Modal open={modal==="addShift"} onClose={() => setModal(null)} title="Chấm ca dạy">
      <Inp label="Ngày" type="date" value={shiftDate} onChange={e => setShiftDate(e.target.value)} />
      <Inp label="Ghi chú (không bắt buộc)" value={shiftNote} onChange={e => setShiftNote(e.target.value)} placeholder="VD: dạy thay lớp Toán 10" />
      <Btn onClick={addShift} className="w-full justify-center">Lưu</Btn>
    </Modal>
  </div>;
}

/* ══════════════════════ FINANCE ══════════════════════ */
function FinancePage({ students, expenses, setExpenses, month, setMonth, monthLabel, rev, countSessions, isPaid, exportCSV, showToast }) {
  const [modal, setModal] = useState(false);
  const [expForm, setExpForm] = useState({ name:"", amount:0, category:"other" });
  const [filterPay, setFilterPay] = useState("all");

  const addExp = async () => {
    if (!expForm.name.trim()) return;
    const { data } = await supabase.from("expenses").insert({ name:expForm.name.trim(), amount:expForm.amount, category:expForm.category, month, date:today() }).select().single();
    if (data) { setExpenses(prev => [...prev, data]); showToast("Đã thêm!"); }
    setExpForm({ name:"", amount:0, category:"other" }); setModal(false);
  };
  const delExp = async (id) => {
    await supabase.from("expenses").delete().eq("id", id);
    setExpenses(prev => prev.filter(e => e.id !== id));
  };

  const sws = students.map(s => ({...s, sessions:countSessions(s.id), total:countSessions(s.id)*s.price, paid:isPaid(s.id)})).filter(s => s.sessions > 0);
  const fs = filterPay==="all"?sws:filterPay==="paid"?sws.filter(s=>s.paid):sws.filter(s=>!s.paid);

  return <div className="p-3.5 max-w-lg mx-auto fade-in">
    <div className="flex justify-between items-center mb-3">
      <h2 className="font-brand text-[19px] font-extrabold">Thu chi</h2>
      <div className="flex gap-1.5 items-center">
        <Btn s="sm" v="ghost" onClick={exportCSV}>📥 Xuất Excel</Btn>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2 mb-4">
      {[{l:"Học phí",v:`${fmt(rev.tuition/1000)}k`,c:"border-l-ok text-ok"},{l:"Thuê phòng",v:`${fmt(rev.rental/1000)}k`,c:"border-l-warn text-warn"},{l:"Tổng chi",v:`${fmt(rev.totalExp/1000)}k`,c:"border-l-bad text-bad",sub:`Lương GV: ${fmt(rev.teacherPay/1000)}k`},{l:"Lợi nhuận",v:`${fmt(rev.net/1000)}k`,c:`${rev.net>=0?"border-l-ok text-ok":"border-l-bad text-bad"}`}].map((s,i) =>
        <div key={i} className={`bg-card shadow-sm rounded-xl p-3 border-l-[3px] ${s.c}`}>
          <div className="text-[10px] text-dim font-medium uppercase tracking-wider mb-1">{s.l}</div>
          <div className="text-xl font-extrabold">{s.v}</div>
          {s.sub && <div className="text-[10px] text-dim mt-0.5">{s.sub}</div>}
        </div>
      )}
    </div>

    <div className="flex justify-between items-center mb-2">
      <h3 className="text-[13px] font-bold">Học phí</h3>
      <div className="flex gap-1">
        {[{k:"all",l:"Tất cả"},{k:"paid",l:"Đã thu"},{k:"unpaid",l:"Chưa thu"}].map(f =>
          <Btn key={f.k} s="sm" v={filterPay===f.k?(f.k==="paid"?"success":f.k==="unpaid"?"danger":"primary"):"ghost"} onClick={() => setFilterPay(f.k)}>{f.l}</Btn>
        )}
      </div>
    </div>
    {fs.length === 0 ? <div className="py-4 text-center text-dim text-[11px]">Không có dữ liệu</div> :
      <div className="flex flex-col gap-1 mb-4">
        {fs.map(s =>
          <div key={s.id} className="flex justify-between items-center px-2.5 py-1.5 bg-inp rounded-lg text-xs">
            <div className="min-w-0 flex-1"><div className="truncate">{s.name}</div><div className="text-[10px] text-dim">{s.subject}</div></div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-ok text-[11px] font-semibold">{s.sessions}b · {fmt(s.total)}đ</span>
              {s.paid?<Badge color="green">✓</Badge>:<Badge color="red">Chưa</Badge>}
            </div>
          </div>
        )}
      </div>}

    <div className="flex justify-between items-center mb-2">
      <h3 className="text-[13px] font-bold">Chi phí</h3>
      <Btn s="sm" onClick={() => setModal(true)}>+ Thêm</Btn>
    </div>
    {expenses.length === 0 ? <div className="py-4 text-center text-dim text-[11px]">Chưa có</div> :
      <div className="flex flex-col gap-1">
        {expenses.map(e =>
          <div key={e.id} className="flex justify-between items-center px-2.5 py-1.5 bg-inp rounded-lg text-xs">
            <div><div>{e.name}</div><div className="text-[10px] text-dim">{EXP_CATS.find(c=>c.value===e.category)?.label}</div></div>
            <div className="flex items-center gap-1.5">
              <span className="text-bad font-semibold">-{fmt(e.amount)}đ</span>
              <button onClick={() => delExp(e.id)} className="text-bad cursor-pointer">×</button>
            </div>
          </div>
        )}
      </div>}

    <Modal open={modal} onClose={() => setModal(false)} title="Thêm chi phí">
      <Inp label="Tên" value={expForm.name} onChange={e => setExpForm(p=>({...p,name:e.target.value}))} placeholder="Tiền điện T3" />
      <Inp label="Số tiền (đ)" type="number" value={expForm.amount} onChange={e => setExpForm(p=>({...p,amount:parseInt(e.target.value)||0}))} />
      <Sel label="Danh mục" value={expForm.category} onChange={e => setExpForm(p=>({...p,category:e.target.value}))} options={EXP_CATS} />
      <Btn onClick={addExp} className="w-full justify-center">Thêm</Btn>
    </Modal>
  </div>;
}
