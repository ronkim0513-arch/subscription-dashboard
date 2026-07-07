const STORAGE_KEY = "subscriptions_v1";
const THEME_KEY = "dashboard_theme";

/** @typedef {{id:string, name:string, category:string, price:number, cycle:'monthly'|'yearly'|'weekly', nextDate:string, note:string}} Sub */

const CYCLE_LABEL = { monthly: "매월", yearly: "매년", weekly: "매주" };

const CATEGORIES = [
  { value: "OTT", label: "OTT / 스트리밍" },
  { value: "음악", label: "음악" },
  { value: "클라우드", label: "클라우드 / 저장공간" },
  { value: "통신", label: "통신비" },
  { value: "게임", label: "게임" },
  { value: "뉴스/도서", label: "뉴스 / 도서" },
  { value: "생산성", label: "생산성 / AI 도구" },
  { value: "보험", label: "보험" },
  { value: "기타", label: "기타" },
];

const PRESETS = [
  { name: "넷플릭스", category: "OTT", price: 17000, cycle: "monthly" },
  { name: "유튜브 프리미엄", category: "OTT", price: 14900, cycle: "monthly" },
  { name: "디즈니+", category: "OTT", price: 9900, cycle: "monthly" },
  { name: "티빙", category: "OTT", price: 9500, cycle: "monthly" },
  { name: "쿠팡 와우", category: "기타", price: 7890, cycle: "monthly" },
  { name: "멜론", category: "음악", price: 10900, cycle: "monthly" },
  { name: "스포티파이", category: "음악", price: 10900, cycle: "monthly" },
  { name: "iCloud+", category: "클라우드", price: 3300, cycle: "monthly" },
  { name: "ChatGPT Plus", category: "생산성", price: 29000, cycle: "monthly" },
];

/** @type {Sub[]} */
let subs = loadSubs();
let editingId = null;
let filters = { query: "", category: "all", sort: "monthlyDesc" };

function loadSubs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSubs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(subs));
}

function formatWon(n) {
  return "₩" + Math.round(n).toLocaleString("ko-KR");
}

function monthlyEquivalent(sub) {
  if (sub.cycle === "monthly") return sub.price;
  if (sub.cycle === "yearly") return sub.price / 12;
  if (sub.cycle === "weekly") return (sub.price * 52) / 12;
  return sub.price;
}

function yearlyEquivalent(sub) {
  if (sub.cycle === "monthly") return sub.price * 12;
  if (sub.cycle === "yearly") return sub.price;
  if (sub.cycle === "weekly") return sub.price * 52;
  return sub.price;
}

function startOfDay(d) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function nextOccurrence(sub) {
  const today = startOfDay(new Date());
  let date = startOfDay(new Date(sub.nextDate));
  if (isNaN(date.getTime())) return null;

  const step = () => {
    if (sub.cycle === "monthly") date.setMonth(date.getMonth() + 1);
    else if (sub.cycle === "yearly") date.setFullYear(date.getFullYear() + 1);
    else if (sub.cycle === "weekly") date.setDate(date.getDate() + 7);
  };

  let guard = 0;
  while (date < today && guard < 2000) {
    step();
    guard++;
  }
  return date;
}

function daysUntil(date) {
  const today = startOfDay(new Date());
  return Math.round((date - today) / 86400000);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// --- Rendering ---

function render() {
  renderStats();
  renderCategoryChart();
  renderUpcoming();
  renderInsights();
  renderSubList();
}

function renderStats() {
  const totalMonthly = subs.reduce((sum, s) => sum + monthlyEquivalent(s), 0);
  const totalYearly = subs.reduce((sum, s) => sum + yearlyEquivalent(s), 0);
  const count = subs.length;
  const avg = count ? totalMonthly / count : 0;

  document.getElementById("statMonthly").textContent = formatWon(totalMonthly);
  document.getElementById("statYearly").textContent = formatWon(totalYearly);
  document.getElementById("statCount").textContent = `${count}개`;
  document.getElementById("statAvg").textContent = formatWon(avg);
}

function renderCategoryChart() {
  const el = document.getElementById("categoryChart");
  if (!subs.length) {
    el.innerHTML = `<p class="empty-hint">구독을 추가하면 카테고리별 지출이 표시돼요.</p>`;
    return;
  }

  const byCategory = {};
  for (const s of subs) {
    byCategory[s.category] = (byCategory[s.category] || 0) + monthlyEquivalent(s);
  }
  const entries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const max = entries[0][1];

  el.innerHTML = entries
    .map(([cat, amount]) => {
      const pct = max ? (amount / max) * 100 : 0;
      return `
        <div class="category-row">
          <div class="category-row-top">
            <span class="cat-name">${escapeHtml(cat)}</span>
            <span class="cat-amount">${formatWon(amount)} / 월</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join("");
}

function renderUpcoming() {
  const el = document.getElementById("upcomingList");
  if (!subs.length) {
    el.innerHTML = `<p class="empty-hint">다가오는 결제 예정이 없어요.</p>`;
    return;
  }

  const withDates = subs
    .map((s) => ({ sub: s, date: nextOccurrence(s) }))
    .filter((x) => x.date)
    .sort((a, b) => a.date - b.date)
    .slice(0, 6);

  el.innerHTML = withDates
    .map(({ sub, date }) => {
      const d = daysUntil(date);
      const label = d === 0 ? "D-Day" : d > 0 ? `D-${d}` : `D+${-d}`;
      const urgent = d <= 3 ? "urgent" : "";
      const dateStr = date.toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
      return `
        <div class="upcoming-item">
          <div>
            <div class="upcoming-name">${escapeHtml(sub.name)}</div>
            <div class="upcoming-date">${dateStr} · ${formatWon(sub.price)}</div>
          </div>
          <span class="dday-badge ${urgent}">${label}</span>
        </div>`;
    })
    .join("");
}

function renderInsights() {
  const el = document.getElementById("insightsList");
  if (!subs.length) {
    el.innerHTML = `<p class="empty-hint">구독을 추가하면 요약 인사이트가 표시돼요.</p>`;
    return;
  }

  const totalMonthly = subs.reduce((sum, s) => sum + monthlyEquivalent(s), 0);
  const top = [...subs].sort((a, b) => monthlyEquivalent(b) - monthlyEquivalent(a))[0];
  const topShare = totalMonthly ? Math.round((monthlyEquivalent(top) / totalMonthly) * 100) : 0;

  // Sum every payment that lands within the next 30 days (weekly subs can hit multiple times)
  let next30Total = 0;
  let next30Count = 0;
  for (const s of subs) {
    let date = nextOccurrence(s);
    if (!date) continue;
    let guard = 0;
    while (daysUntil(date) <= 30 && guard < 10) {
      next30Total += s.price;
      next30Count++;
      date = new Date(date);
      if (s.cycle === "monthly") date.setMonth(date.getMonth() + 1);
      else if (s.cycle === "yearly") date.setFullYear(date.getFullYear() + 1);
      else if (s.cycle === "weekly") date.setDate(date.getDate() + 7);
      guard++;
    }
  }

  const countByCat = {};
  for (const s of subs) countByCat[s.category] = (countByCat[s.category] || 0) + 1;
  const [topCat, topCatCount] = Object.entries(countByCat).sort((a, b) => b[1] - a[1])[0];

  el.innerHTML = `
    <div class="insight-item">
      <span class="insight-label">가장 비싼 구독</span>
      <span class="insight-value">${escapeHtml(top.name)} <small>${formatWon(monthlyEquivalent(top))}/월 · 전체의 ${topShare}%</small></span>
    </div>
    <div class="insight-item">
      <span class="insight-label">향후 30일 결제 예정</span>
      <span class="insight-value">${formatWon(next30Total)} <small>${next30Count}건</small></span>
    </div>
    <div class="insight-item">
      <span class="insight-label">최다 카테고리</span>
      <span class="insight-value">${escapeHtml(topCat)} <small>${topCatCount}개</small></span>
    </div>`;
}

function applyFilters(list) {
  let out = [...list];
  const q = filters.query.trim().toLowerCase();
  if (q) {
    out = out.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.note || "").toLowerCase().includes(q)
    );
  }
  if (filters.category !== "all") {
    out = out.filter((s) => s.category === filters.category);
  }
  if (filters.sort === "monthlyDesc") out.sort((a, b) => monthlyEquivalent(b) - monthlyEquivalent(a));
  else if (filters.sort === "monthlyAsc") out.sort((a, b) => monthlyEquivalent(a) - monthlyEquivalent(b));
  else if (filters.sort === "name") out.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  else if (filters.sort === "upcoming")
    out.sort((a, b) => (nextOccurrence(a) || Infinity) - (nextOccurrence(b) || Infinity));
  return out;
}

function renderSubList() {
  const el = document.getElementById("subList");
  if (!subs.length) {
    el.innerHTML = `<p class="empty-hint">아직 등록된 구독이 없어요. 우측 상단의 '+ 구독 추가'로 시작해보세요.</p>`;
    return;
  }

  const visible = applyFilters(subs);
  if (!visible.length) {
    el.innerHTML = `<p class="empty-hint">조건에 맞는 구독이 없어요.</p>`;
    return;
  }

  el.innerHTML = visible
    .map((s) => {
      const monthly = monthlyEquivalent(s);
      const next = nextOccurrence(s);
      const nextStr = next
        ? next.toLocaleDateString("ko-KR", { month: "long", day: "numeric" }) + " 결제"
        : "";
      return `
        <div class="sub-card" data-id="${s.id}">
          <div class="sub-card-left">
            <div class="sub-name">${escapeHtml(s.name)}</div>
            <div class="sub-meta">
              <span class="tag">${escapeHtml(s.category)}</span>
              <span>${CYCLE_LABEL[s.cycle]} ${formatWon(s.price)}</span>
              ${nextStr ? `<span>· ${nextStr}</span>` : ""}
              ${s.note ? `<span>· ${escapeHtml(s.note)}</span>` : ""}
            </div>
          </div>
          <div class="sub-card-right">
            <div class="sub-price">${formatWon(monthly)}<small>월 환산</small></div>
            <button class="icon-btn edit" title="수정">✏️</button>
            <button class="icon-btn delete" title="삭제">🗑️</button>
          </div>
        </div>`;
    })
    .join("");

  el.querySelectorAll(".sub-card").forEach((card) => {
    const id = card.dataset.id;
    card.querySelector(".edit").addEventListener("click", () => openModal(id));
    card.querySelector(".delete").addEventListener("click", () => deleteSub(id));
  });
}

// --- Category selects ---

function populateCategorySelects() {
  const modalSelect = document.getElementById("fieldCategory");
  modalSelect.innerHTML = CATEGORIES.map(
    (c) => `<option value="${c.value}">${c.label}</option>`
  ).join("");

  const filterSelect = document.getElementById("filterCategory");
  filterSelect.innerHTML =
    `<option value="all">전체 카테고리</option>` +
    CATEGORIES.map((c) => `<option value="${c.value}">${c.label}</option>`).join("");
}

// --- Modal handling ---

const overlay = document.getElementById("modalOverlay");
const form = document.getElementById("subForm");
const modalTitle = document.getElementById("modalTitle");
const presetSection = document.getElementById("presetSection");

function renderPresetChips() {
  const el = document.getElementById("presetChips");
  el.innerHTML = PRESETS.map(
    (p, i) => `<button type="button" class="preset-chip" data-preset="${i}">${escapeHtml(p.name)}</button>`
  ).join("");
  el.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const p = PRESETS[Number(chip.dataset.preset)];
      document.getElementById("fieldName").value = p.name;
      document.getElementById("fieldCategory").value = p.category;
      document.getElementById("fieldPrice").value = p.price;
      document.getElementById("fieldCycle").value = p.cycle;
    });
  });
}

function openModal(id = null) {
  editingId = id;
  if (id) {
    const sub = subs.find((s) => s.id === id);
    modalTitle.textContent = "구독 수정";
    presetSection.classList.add("hidden");
    document.getElementById("fieldName").value = sub.name;
    document.getElementById("fieldCategory").value = sub.category;
    document.getElementById("fieldPrice").value = sub.price;
    document.getElementById("fieldCycle").value = sub.cycle;
    document.getElementById("fieldNextDate").value = sub.nextDate;
    document.getElementById("fieldNote").value = sub.note || "";
  } else {
    modalTitle.textContent = "구독 추가";
    presetSection.classList.remove("hidden");
    form.reset();
    document.getElementById("fieldNextDate").value = new Date().toISOString().slice(0, 10);
  }
  overlay.classList.remove("hidden");
  document.getElementById("fieldName").focus();
}

function closeModal() {
  overlay.classList.add("hidden");
  editingId = null;
}

function deleteSub(id) {
  const sub = subs.find((s) => s.id === id);
  if (!confirm(`'${sub.name}' 구독을 삭제할까요?`)) return;
  subs = subs.filter((s) => s.id !== id);
  saveSubs();
  render();
}

// --- Export / Import ---

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function exportJson() {
  if (!subs.length) {
    alert("내보낼 구독이 없어요.");
    return;
  }
  const payload = {
    app: "subscription-dashboard",
    version: 1,
    exportedAt: new Date().toISOString(),
    subs,
  };
  downloadFile(`subscriptions-${todayStamp()}.json`, JSON.stringify(payload, null, 2), "application/json");
}

function exportCsv() {
  if (!subs.length) {
    alert("내보낼 구독이 없어요.");
    return;
  }
  const rows = [["이름", "카테고리", "금액(원)", "결제 주기", "월 환산(원)", "다음 결제일", "메모"]];
  for (const s of subs) {
    rows.push([
      s.name,
      s.category,
      s.price,
      CYCLE_LABEL[s.cycle],
      Math.round(monthlyEquivalent(s)),
      s.nextDate,
      s.note || "",
    ]);
  }
  const csv = rows
    .map((r) => r.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  // BOM so Excel opens Korean text correctly
  downloadFile(`subscriptions-${todayStamp()}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
}

function normalizeImported(item) {
  if (!item || typeof item !== "object") return null;
  const name = String(item.name || "").trim();
  const price = Number(item.price);
  const cycle = ["monthly", "yearly", "weekly"].includes(item.cycle) ? item.cycle : "monthly";
  const nextDate = /^\d{4}-\d{2}-\d{2}$/.test(item.nextDate || "") ? item.nextDate : null;
  if (!name || !isFinite(price) || price < 0 || !nextDate) return null;
  const category = CATEGORIES.some((c) => c.value === item.category) ? item.category : "기타";
  return {
    id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
    name,
    category,
    price,
    cycle,
    nextDate,
    note: String(item.note || ""),
  };
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const list = Array.isArray(parsed) ? parsed : parsed.subs;
      if (!Array.isArray(list)) throw new Error("형식이 올바르지 않아요.");

      const cleaned = list.map(normalizeImported).filter(Boolean);
      if (!cleaned.length) throw new Error("가져올 수 있는 구독이 없어요.");

      if (
        subs.length &&
        !confirm(`백업 파일에서 ${cleaned.length}개 구독을 찾았어요.\n현재 목록(${subs.length}개)과 병합할까요?`)
      )
        return;

      let added = 0;
      let updated = 0;
      for (const item of cleaned) {
        const idx = subs.findIndex((s) => s.id === item.id);
        if (idx >= 0) {
          subs[idx] = item;
          updated++;
        } else {
          subs.push(item);
          added++;
        }
      }
      saveSubs();
      render();
      alert(`복원 완료! 추가 ${added}개, 갱신 ${updated}개`);
    } catch (err) {
      alert("가져오기 실패: " + err.message);
    }
  };
  reader.readAsText(file);
}

// --- Theme ---

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.getElementById("themeBtn").textContent = theme === "dark" ? "🌙" : "☀️";
}

// --- Wiring ---

document.getElementById("addBtn").addEventListener("click", () => openModal());
document.getElementById("cancelBtn").addEventListener("click", closeModal);
overlay.addEventListener("click", (e) => {
  if (e.target === overlay) closeModal();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = {
    name: document.getElementById("fieldName").value.trim(),
    category: document.getElementById("fieldCategory").value,
    price: Number(document.getElementById("fieldPrice").value),
    cycle: document.getElementById("fieldCycle").value,
    nextDate: document.getElementById("fieldNextDate").value,
    note: document.getElementById("fieldNote").value.trim(),
  };

  if (editingId) {
    const idx = subs.findIndex((s) => s.id === editingId);
    subs[idx] = { ...subs[idx], ...data };
  } else {
    subs.push({ id: crypto.randomUUID(), ...data });
  }

  saveSubs();
  closeModal();
  render();
});

document.getElementById("searchInput").addEventListener("input", (e) => {
  filters.query = e.target.value;
  renderSubList();
});
document.getElementById("filterCategory").addEventListener("change", (e) => {
  filters.category = e.target.value;
  renderSubList();
});
document.getElementById("sortBy").addEventListener("change", (e) => {
  filters.sort = e.target.value;
  renderSubList();
});

document.getElementById("exportJsonBtn").addEventListener("click", exportJson);
document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});
document.getElementById("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) importJson(file);
  e.target.value = "";
});

document.getElementById("themeBtn").addEventListener("click", () => {
  const current = document.documentElement.dataset.theme || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
});

// PWA: works when hosted over http(s); silently skipped for file://
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

applyTheme(localStorage.getItem(THEME_KEY) || "dark");
populateCategorySelects();
renderPresetChips();
render();
