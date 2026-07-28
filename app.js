const STORAGE_KEY = "led-calendar-events";
const monthNames = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const FIXED_YEAR = 2026;
const FIXED_MONTH_INDEX = 8;

const state = {
  events: loadEvents(),
  selectedUseDates: new Set(),
  pickerDate: new Date(FIXED_YEAR, FIXED_MONTH_INDEX, 1),
  calendarDate: new Date(FIXED_YEAR, FIXED_MONTH_INDEX, 1),
};

const elements = {
  form: document.querySelector("#eventForm"),
  eventId: document.querySelector("#eventId"),
  eventName: document.querySelector("#eventName"),
  eventLocation: document.querySelector("#eventLocation"),
  equipment: document.querySelector("#equipment"),
  truckLoadDay: document.querySelector("#truckLoadDay"),
  truckUnloadDay: document.querySelector("#truckUnloadDay"),
  setupDate: document.querySelector("#setupDate"),
  teardownDate: document.querySelector("#teardownDate"),
  useDates: document.querySelector("#useDates"),
  saveButton: document.querySelector("#saveButton"),
  resetButton: document.querySelector("#resetButton"),
  pickerMonth: document.querySelector("#pickerMonth"),
  pickerDays: document.querySelector("#pickerDays"),
  calendarMonth: document.querySelector("#calendarMonth"),
  calendarGrid: document.querySelector("#calendarGrid"),
  eventList: document.querySelector("#eventList"),
  emptyState: document.querySelector("#emptyState"),
  eventCount: document.querySelector("#eventCount"),
  exportHtmlButton: document.querySelector("#exportHtmlButton"),
  exportJsonButton: document.querySelector("#exportJsonButton"),
};

elements.form.addEventListener("submit", saveEvent);
elements.resetButton.addEventListener("click", resetForm);
elements.exportHtmlButton.addEventListener("click", exportInteractiveCalendar);
elements.exportJsonButton.addEventListener("click", exportData);

renderAll();

function saveEvent(event) {
  event.preventDefault();

  const record = {
    id: elements.eventId.value || crypto.randomUUID(),
    name: elements.eventName.value.trim(),
    location: elements.eventLocation.value.trim(),
    equipment: elements.equipment.value,
    truckLoadDate: dateFromSeptemberDay(elements.truckLoadDay.value),
    truckUnloadDate: dateFromSeptemberDay(elements.truckUnloadDay.value),
    setupDate: elements.setupDate.value,
    teardownDate: elements.teardownDate.value,
    useDates: [...state.selectedUseDates].sort(),
  };

  if (
    !record.name ||
    !record.location ||
    !record.equipment ||
    !isSeptemberDay(elements.truckLoadDay.value) ||
    !isSeptemberDay(elements.truckUnloadDay.value) ||
    !record.setupDate ||
    !record.teardownDate ||
    record.useDates.length === 0
  ) {
    alert("Rellena nombre, localizacion, equipo, fechas de camion, montaje, desmontaje y al menos una fecha de uso.");
    return;
  }

  if (record.truckLoadDate > record.truckUnloadDate) {
    alert("La carga de camion no puede ser posterior a la descarga de camion.");
    return;
  }

  if (record.setupDate > record.teardownDate) {
    alert("La fecha de montaje no puede ser posterior a la de desmontaje.");
    return;
  }

  if (!isFixedSeptemberDate(record.setupDate) || !isFixedSeptemberDate(record.teardownDate)) {
    alert("Montaje y desmontaje deben estar dentro de septiembre de 2026.");
    return;
  }

  const existingIndex = state.events.findIndex((item) => item.id === record.id);
  if (existingIndex >= 0) {
    state.events[existingIndex] = record;
  } else {
    state.events.push(record);
  }

  state.events.sort((a, b) => a.setupDate.localeCompare(b.setupDate));
  persistEvents();
  resetForm();
  syncCalendarToFirstEvent();
  renderAll();
}

function resetForm() {
  elements.form.reset();
  elements.eventId.value = "";
  elements.saveButton.textContent = "Añadir bolo";
  state.selectedUseDates.clear();
  updateUseDatesInput();
  renderPicker();
}

function editEvent(id) {
  const record = state.events.find((item) => item.id === id);
  if (!record) return;

  elements.eventId.value = record.id;
  elements.eventName.value = record.name;
  elements.eventLocation.value = record.location;
  elements.equipment.value = record.equipment || "Equipo 1";
  elements.truckLoadDay.value = dayFromDate(record.truckLoadDate || record.setupDate);
  elements.truckUnloadDay.value = dayFromDate(record.truckUnloadDate || record.teardownDate);
  elements.setupDate.value = record.setupDate;
  elements.teardownDate.value = record.teardownDate;
  state.selectedUseDates = new Set(record.useDates);
  state.pickerDate = new Date(FIXED_YEAR, FIXED_MONTH_INDEX, 1);
  elements.saveButton.textContent = "Guardar cambios";
  updateUseDatesInput();
  renderPicker();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteEvent(id) {
  const record = state.events.find((item) => item.id === id);
  if (!record) return;

  const accepted = confirm(`¿Eliminar "${record.name}" del calendario?`);
  if (!accepted) return;

  state.events = state.events.filter((item) => item.id !== id);
  persistEvents();
  renderAll();
}

function toggleUseDate(dateKey) {
  if (state.selectedUseDates.has(dateKey)) {
    state.selectedUseDates.delete(dateKey);
  } else {
    state.selectedUseDates.add(dateKey);
  }
  updateUseDatesInput();
  renderPicker();
}

function renderAll() {
  renderPicker();
  renderCalendar();
  renderEventList();
}

function renderPicker() {
  elements.pickerMonth.textContent = formatMonthTitle(state.pickerDate);
  elements.pickerDays.innerHTML = "";

  getCalendarCells(state.pickerDate).forEach((date) => {
    const dateKey = toDateKey(date);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "picker-day";
    button.textContent = String(date.getDate());
    button.setAttribute("aria-label", formatDate(dateKey));

    if (date.getMonth() !== FIXED_MONTH_INDEX) {
      button.classList.add("is-outside");
      button.disabled = true;
    }
    if (state.selectedUseDates.has(dateKey)) button.classList.add("is-selected");

    button.addEventListener("click", () => toggleUseDate(dateKey));
    elements.pickerDays.append(button);
  });
}

function renderCalendar() {
  elements.calendarMonth.textContent = formatMonthTitle(state.calendarDate);
  elements.calendarGrid.innerHTML = "";

  const eventMap = buildEventMap(state.events);
  getCalendarCells(state.calendarDate).forEach((date) => {
    const dateKey = toDateKey(date);
    const cell = document.createElement("article");
    cell.className = "calendar-day";
    if (date.getMonth() !== state.calendarDate.getMonth()) cell.classList.add("is-outside");

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = String(date.getDate());
    cell.append(number);

    (eventMap.get(dateKey) || []).forEach((entry) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `calendar-chip ${entry.type} ${getTeamClass(entry.event.equipment)}`;
      chip.innerHTML = `<span class="chip-team">${escapeHtml(entry.event.equipment || "Equipo 1")}</span>${escapeHtml(entry.label)}: ${escapeHtml(entry.event.name)}`;
      chip.title = `${entry.event.equipment || "Equipo 1"}\n${entry.event.name}\n${entry.event.location}\n${entry.label}: ${formatDate(dateKey)}`;
      chip.addEventListener("click", () => showEventDetails(entry.event, entry.label, dateKey));
      cell.append(chip);
    });

    elements.calendarGrid.append(cell);
  });
}

function renderEventList() {
  elements.eventList.innerHTML = "";
  elements.emptyState.hidden = state.events.length > 0;
  elements.eventCount.textContent = `${state.events.length} ${state.events.length === 1 ? "bolo" : "bolos"}`;

  state.events.forEach((record) => {
    const item = document.createElement("article");
    item.className = "event-item";
    item.innerHTML = `
      <div>
        <h3>${escapeHtml(record.name)}</h3>
        <div class="event-meta">
          <span>${escapeHtml(record.location)}</span>
          <span class="equipment-pill ${getTeamClass(record.equipment)}">${escapeHtml(record.equipment || "Equipo 1")}</span>
          <span>Carga camion: ${formatDate(record.truckLoadDate || record.setupDate)}</span>
          <span>Montaje: ${formatDate(record.setupDate)}</span>
          <span>Uso: ${record.useDates.map(formatDate).join(", ")}</span>
          <span>Desmontaje: ${formatDate(record.teardownDate)}</span>
          <span>Descarga camion: ${formatDate(record.truckUnloadDate || record.teardownDate)}</span>
        </div>
      </div>
      <div class="event-actions">
        <button type="button" class="secondary-button" data-edit="${record.id}">Editar</button>
        <button type="button" class="danger-button" data-delete="${record.id}">Borrar</button>
      </div>
    `;
    elements.eventList.append(item);
  });

  elements.eventList.querySelectorAll("[data-edit]").forEach((button) => {
    button.addEventListener("click", () => editEvent(button.dataset.edit));
  });
  elements.eventList.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => deleteEvent(button.dataset.delete));
  });
}

function showEventDetails(record, label, dateKey) {
  alert(
    `${record.name}\n\nEquipo: ${record.equipment || "Equipo 1"}\nLocalizacion: ${record.location}\n${label}: ${formatDate(dateKey)}\nCarga camion: ${formatDate(record.truckLoadDate || record.setupDate)}\nMontaje: ${formatDate(record.setupDate)}\nUso: ${record.useDates.map(formatDate).join(", ")}\nDesmontaje: ${formatDate(record.teardownDate)}\nDescarga camion: ${formatDate(record.truckUnloadDate || record.teardownDate)}`
  );
}

function exportInteractiveCalendar() {
  if (state.events.length === 0) {
    alert("Añade al menos un bolo antes de generar el calendario.");
    return;
  }

  const html = buildExportHtml(state.events);
  downloadFile("calendario-pantalla-led.html", html, "text/html;charset=utf-8");
}

function exportData() {
  if (state.events.length === 0) {
    alert("No hay datos para guardar todavia.");
    return;
  }

  downloadFile("datos-calendario-led.json", JSON.stringify(state.events, null, 2), "application/json;charset=utf-8");
}

function updateUseDatesInput() {
  elements.useDates.value = [...state.selectedUseDates].sort().map(formatDate).join(", ");
}

function syncCalendarToFirstEvent() {
  state.calendarDate = new Date(FIXED_YEAR, FIXED_MONTH_INDEX, 1);
}

function buildEventMap(events) {
  const eventMap = new Map();
  events.forEach((event) => {
    addMapEntry(eventMap, event.truckLoadDate || event.setupDate, { type: "truck-load", label: "Carga camion", event });
    addMapEntry(eventMap, event.setupDate, { type: "setup", label: "Montaje", event });
    event.useDates.forEach((date) => addMapEntry(eventMap, date, { type: "use", label: "Uso", event }));
    addMapEntry(eventMap, event.teardownDate, { type: "teardown", label: "Desmontaje", event });
    addMapEntry(eventMap, event.truckUnloadDate || event.teardownDate, { type: "truck-unload", label: "Descarga camion", event });
  });
  return eventMap;
}

function addMapEntry(map, dateKey, entry) {
  if (!map.has(dateKey)) map.set(dateKey, []);
  map.get(dateKey).push(entry);
}

function getCalendarCells(monthDate) {
  const first = startOfMonth(monthDate);
  const mondayIndex = (first.getDay() + 6) % 7;
  const start = addDays(first, -mondayIndex);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function dateFromSeptemberDay(day) {
  if (!isSeptemberDay(day)) return "";
  return `${FIXED_YEAR}-09-${String(Number(day)).padStart(2, "0")}`;
}

function dayFromDate(dateKey) {
  if (!dateKey) return "";
  return String(Number(dateKey.slice(-2)));
}

function isSeptemberDay(day) {
  const value = Number(day);
  return Number.isInteger(value) && value >= 1 && value <= 30;
}

function isFixedSeptemberDate(dateKey) {
  return /^2026-09-(0[1-9]|[12][0-9]|30)$/.test(dateKey);
}

function formatMonthTitle(date) {
  return `${monthNames[date.getMonth()]} ${date.getFullYear()}`;
}

function formatDate(dateKey) {
  const date = parseLocalDate(dateKey);
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function loadEvents() {
  try {
    return normalizeEvents(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
  } catch {
    return [];
  }
}

function normalizeEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.map((event) => ({
    ...event,
    equipment: event.equipment || "Equipo 1",
    truckLoadDate: event.truckLoadDate || event.setupDate,
    truckUnloadDate: event.truckUnloadDate || event.teardownDate,
    useDates: Array.isArray(event.useDates) ? event.useDates : [],
  }));
}

function persistEvents() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.events));
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getTeamClass(equipment) {
  return equipment === "Equipo 2" ? "team-two" : "team-one";
}

function buildExportHtml(events) {
  const safeEvents = JSON.stringify(events).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Calendario pantalla LED</title>
  <style>
    :root{--bg:#f7f5f0;--panel:#fff;--ink:#1e2325;--muted:#62676a;--line:#e2dfd6;--bankinter:#ff7300;--bankinter-dark:#c45400;--truck-load:#39424a;--setup:#087c7a;--use:#ffb000;--teardown:#bd3d22;--truck-unload:#6d5bd0;--team-one:#ff7300;--team-two:#3357d8;--accent:#1e2325}
    *{box-sizing:border-box}body{margin:0;background:linear-gradient(90deg,var(--bankinter) 0 12px,transparent 12px),linear-gradient(180deg,#fff4e8 0,var(--bg) 310px);color:var(--ink);font-family:Arial,Helvetica,sans-serif}.wrap{width:min(1200px,100%);margin:0 auto;padding:22px}
    header{display:flex;justify-content:space-between;gap:16px;align-items:end;margin-bottom:18px}h1,h2,p{margin:0}h1{font-size:30px;line-height:1.1}.muted{color:var(--muted);font-weight:700}.panel{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:18px}
    .panel{border-top:6px solid var(--bankinter)}.toolbar{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:12px}.toolbar strong{text-transform:capitalize;font-size:18px}button{font:inherit;cursor:pointer}
    .legend{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:14px;color:var(--muted);font-size:13px;font-weight:700}.legend span{display:inline-flex;align-items:center;gap:6px}.legend i{width:12px;height:12px;border-radius:3px}.truck-load{background:var(--truck-load)}.setup{background:var(--setup)}.use{background:var(--use)}.teardown{background:var(--teardown)}.truck-unload{background:var(--truck-unload)}
    .weekdays,.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}.weekdays{margin-bottom:8px;color:var(--muted);font-size:12px;font-weight:800;text-align:center}.day{min-height:132px;border:1px solid var(--line);border-radius:8px;background:#fbfcfa;padding:8px;overflow:hidden}.outside{background:#f0f1ee;color:#9aa19e}.num{display:block;margin-bottom:7px;font-size:13px;font-weight:800}
    .team-legend{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.team-key{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:999px;background:#fff;padding:6px 10px;color:var(--muted);font-size:12px;font-weight:900}.team-key i{width:18px;height:5px;border-radius:999px}.team-key .one{background:var(--team-one)}.team-key .two{background:var(--team-two)}
    .chip{display:block;width:100%;border:0;border-left:5px solid transparent;border-radius:5px;margin-top:5px;padding:6px 7px 6px 10px;color:#fff;font-weight:800;font-size:12px;text-align:left;line-height:1.15}.chip.team-one{border-left-color:var(--team-one)}.chip.team-two{border-left-color:var(--team-two)}.chip .chip-team{display:block;margin-bottom:3px;font-size:10px;font-weight:900;text-transform:uppercase;opacity:.95}.chip.use{color:#1d1b15}.details{margin-top:18px;display:grid;gap:10px}.event{border:1px solid var(--line);border-left:5px solid var(--bankinter);border-radius:8px;background:#fff;padding:14px}.event h2{font-size:18px;margin-bottom:6px}.event p{color:var(--muted);font-weight:700;font-size:13px;line-height:1.45}.pill{display:inline-flex;border-radius:999px;padding:3px 8px;background:#fff0df;color:var(--bankinter-dark);font-weight:900}.pill.team-two{background:#eef1ff;color:var(--team-two)}
    dialog{border:0;border-radius:8px;padding:0;box-shadow:0 20px 60px rgba(0,0,0,.25);width:min(520px,calc(100% - 28px))}dialog::backdrop{background:rgba(20,25,25,.45)}.modal{padding:20px}.modal h2{margin-bottom:10px}.modal p{margin-top:7px;line-height:1.4}.close{margin-top:16px;border:0;border-radius:6px;background:var(--accent);color:#fff;padding:10px 14px;font-weight:800}
    @media(max-width:700px){.wrap{padding:12px}header{display:block}.weekdays span{font-size:0;overflow:hidden;white-space:nowrap}.weekdays span::before{font-size:12px}.weekdays span:nth-child(1)::before{content:"L"}.weekdays span:nth-child(2)::before{content:"M"}.weekdays span:nth-child(3)::before{content:"X"}.weekdays span:nth-child(4)::before{content:"J"}.weekdays span:nth-child(5)::before{content:"V"}.weekdays span:nth-child(6)::before{content:"S"}.weekdays span:nth-child(7)::before{content:"D"}.grid{gap:5px}.day{min-height:104px;padding:6px}.chip{font-size:11px;padding:5px}}
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <div>
        <p class="muted">Bankinter LED</p>
        <h1>Calendario de montaje, uso y desmontaje</h1>
      </div>
      <p class="muted">${events.length} ${events.length === 1 ? "bolo" : "bolos"}</p>
    </header>
    <section class="panel">
      <div class="toolbar">
        <strong id="month"></strong>
      </div>
      <div class="legend"><span><i class="truck-load"></i>Carga camion</span><span><i class="setup"></i>Montaje</span><span><i class="use"></i>Uso</span><span><i class="teardown"></i>Desmontaje</span><span><i class="truck-unload"></i>Descarga camion</span></div>
      <div class="team-legend"><span class="team-key"><i class="one"></i>Equipo 1</span><span class="team-key"><i class="two"></i>Equipo 2</span></div>
      <div class="weekdays"><span>Lunes</span><span>Martes</span><span>Miercoles</span><span>Jueves</span><span>Viernes</span><span>Sabado</span><span>Domingo</span></div>
      <div id="grid" class="grid"></div>
    </section>
    <section id="details" class="details"></section>
  </main>
  <dialog id="dialog"><div class="modal"><h2 id="dialogTitle"></h2><div id="dialogBody"></div><button class="close" id="close">Cerrar</button></div></dialog>
  <script>
    const events=${safeEvents};
    const monthNames=${JSON.stringify(monthNames)};
    let current=new Date(2026,8,1);
    const grid=document.querySelector("#grid"),month=document.querySelector("#month"),details=document.querySelector("#details"),dialog=document.querySelector("#dialog");
    document.querySelector("#close").onclick=()=>dialog.close();
    render();renderDetails();
    function render(){month.textContent=monthNames[current.getMonth()]+" "+current.getFullYear();grid.innerHTML="";const map=buildEventMap(events);getCalendarCells(current).forEach(date=>{const key=toDateKey(date);const cell=document.createElement("article");cell.className="day"+(date.getMonth()!==current.getMonth()?" outside":"");cell.innerHTML='<span class="num">'+date.getDate()+"</span>";(map.get(key)||[]).forEach(entry=>{const chip=document.createElement("button");chip.className="chip "+entry.type+" "+getTeamClass(entry.event.equipment);chip.innerHTML='<span class="chip-team">'+escapeHtml(entry.event.equipment||"Equipo 1")+'</span>'+escapeHtml(entry.label)+": "+escapeHtml(entry.event.name);chip.onclick=()=>openDetails(entry.event,entry.label,key);cell.append(chip)});grid.append(cell)})}
    function renderDetails(){details.innerHTML=events.map(event=>'<article class="event"><h2>'+escapeHtml(event.name)+'</h2><p><span class="pill '+getTeamClass(event.equipment)+'">'+escapeHtml(event.equipment||"Equipo 1")+'</span><br>'+escapeHtml(event.location)+'<br>Carga camion: '+formatDate(event.truckLoadDate||event.setupDate)+'<br>Montaje: '+formatDate(event.setupDate)+'<br>Uso: '+event.useDates.map(formatDate).join(", ")+'<br>Desmontaje: '+formatDate(event.teardownDate)+'<br>Descarga camion: '+formatDate(event.truckUnloadDate||event.teardownDate)+'</p></article>').join("")}
    function openDetails(event,label,key){document.querySelector("#dialogTitle").textContent=event.name;document.querySelector("#dialogBody").innerHTML='<p><strong>Equipo:</strong> '+escapeHtml(event.equipment||"Equipo 1")+'</p><p><strong>Localizacion:</strong> '+escapeHtml(event.location)+'</p><p><strong>'+label+':</strong> '+formatDate(key)+'</p><p><strong>Carga camion:</strong> '+formatDate(event.truckLoadDate||event.setupDate)+'</p><p><strong>Montaje:</strong> '+formatDate(event.setupDate)+'</p><p><strong>Uso:</strong> '+event.useDates.map(formatDate).join(", ")+'</p><p><strong>Desmontaje:</strong> '+formatDate(event.teardownDate)+'</p><p><strong>Descarga camion:</strong> '+formatDate(event.truckUnloadDate||event.teardownDate)+'</p>';dialog.showModal()}
    function buildEventMap(items){const map=new Map();items.forEach(event=>{add(map,event.truckLoadDate||event.setupDate,{type:"truck-load",label:"Carga camion",event});add(map,event.setupDate,{type:"setup",label:"Montaje",event});event.useDates.forEach(date=>add(map,date,{type:"use",label:"Uso",event}));add(map,event.teardownDate,{type:"teardown",label:"Desmontaje",event});add(map,event.truckUnloadDate||event.teardownDate,{type:"truck-unload",label:"Descarga camion",event})});return map}
    function add(map,key,entry){if(!map.has(key))map.set(key,[]);map.get(key).push(entry)}
    function getCalendarCells(date){const first=startOfMonth(date);const offset=(first.getDay()+6)%7;const start=addDays(first,-offset);return Array.from({length:42},(_,i)=>addDays(start,i))}
    function parseLocalDate(value){const parts=value.split("-").map(Number);return new Date(parts[0],parts[1]-1,parts[2])}
    function toDateKey(date){return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0")}
    function startOfMonth(date){return new Date(date.getFullYear(),date.getMonth(),1)}
    function addDays(date,days){const next=new Date(date);next.setDate(next.getDate()+days);return next}
    function formatDate(key){return parseLocalDate(key).toLocaleDateString("es-ES",{day:"2-digit",month:"2-digit",year:"numeric"})}
    function escapeHtml(value){return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;")}
    function getTeamClass(equipment){return equipment==="Equipo 2"?"team-two":"team-one"}
  </script>
</body>
</html>`;
}
