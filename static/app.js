const POLL_INTERVAL_MS = 2000;

const FSM_DESCRIPTIONS = {
  DISARMED: "Снято с охраны — мониторинг в дежурном режиме",
  EXIT_DELAY: "Задержка выхода — освободите охраняемую зону",
  ARMED: "Объект под охраной — все контуры активны",
  ENTRY_DELAY: "Задержка входа — требуется снятие с охраны",
  FAULT: "Неисправность — проверьте диагностику и шлейф",
  ALARM: "ТРЕВОГА — зафиксировано срабатывание датчиков охраны!",
  UNKNOWN: "Ожидание данных от контроллера…",
};

function byId(id) {
  return document.getElementById(id);
}

function getSelectedEventType() {
  const filterEl = byId("event-type-filter");
  return filterEl ? filterEl.value : "ALL";
}

function buildEventsUrl(eventType) {
  if (eventType && eventType !== "ALL") {
    return `/api/v1/events?type=${encodeURIComponent(eventType)}`;
  }
  return "/api/v1/events";
}

function buildExportUrl(eventType) {
  if (eventType && eventType !== "ALL") {
    return `/api/v1/events/export?type=${encodeURIComponent(eventType)}`;
  }
  return "/api/v1/events/export";
}

function updateExportHref() {
  const btn = byId("export-csv-btn");
  if (btn) {
    btn.setAttribute("href", buildExportUrl(getSelectedEventType()));
  }
}

function eventBadgeClass(type) {
  if (type === "ALARM_TRIGGERED" || type === "PANIC_ALARM") return "t-alarm";
  if (type === "TAMPER_OPEN" || type === "CONNECTION_LOST" || type === "NET_FAULT" || type === "AUTH_LOCKOUT") {
    return "t-warn";
  }
  if (type === "ARMED" || type === "TAMPER_RESTORED" || type === "NET_RESTORED") return "t-ok";
  return "t-info";
}

function renderStatus(status) {
  const state = status.state || "UNKNOWN";
  document.body.dataset.fsm = state;

  const fsmEl = byId("fsm-state");
  if (fsmEl) {
    fsmEl.textContent = state;
    fsmEl.dataset.state = state;
  }

  const fsmDescEl = byId("fsmDesc");
  if (fsmDescEl) {
    fsmDescEl.textContent = FSM_DESCRIPTIONS[state] || FSM_DESCRIPTIONS.UNKNOWN;
  }

  const deviceId = status.device_id || "—";
  const deviceIdEl = byId("deviceIdVal");
  if (deviceIdEl) {
    deviceIdEl.textContent = deviceId;
  }
  const devicePillEl = byId("devicePill");
  if (devicePillEl && status.device_id) {
    devicePillEl.textContent = `◈ ${status.device_id}`;
  }

  const online = Boolean(status.online);
  const connEl = byId("connection-status");
  if (connEl) {
    connEl.textContent = online ? "ONLINE" : "OFFLINE";
    connEl.dataset.online = String(online);
  }
  const linkPillEl = byId("linkPill");
  if (linkPillEl) {
    linkPillEl.className = `status-pill ${online ? "is-ok" : "is-bad"}`;
  }

  const lastSeenEl = byId("last-seen");
  if (lastSeenEl) {
    lastSeenEl.textContent = status.updated_at ? String(status.updated_at) : "—";
  }

  const faults = status.faults || {};
  const netActive = Boolean(faults.net);
  const faultNetEl = byId("fault-net");
  if (faultNetEl) {
    faultNetEl.textContent = netActive ? "FAULT" : "OK";
    faultNetEl.dataset.active = String(netActive);
  }
  const diagNetCard = byId("diagNetCard");
  if (diagNetCard) {
    diagNetCard.classList.toggle("is-fault", netActive);
  }
  const diagNetPill = byId("diagNetPill");
  if (diagNetPill) {
    diagNetPill.className = `status-pill ${netActive ? "is-warn" : "is-ok"}`;
  }

  const tamperActive = Boolean(faults.tamper);
  const faultTamperEl = byId("fault-tamper");
  if (faultTamperEl) {
    faultTamperEl.textContent = tamperActive ? "TAMPER" : "OK";
    faultTamperEl.dataset.active = String(tamperActive);
  }
  const diagTamperCard = byId("diagTamperCard");
  if (diagTamperCard) {
    diagTamperCard.classList.toggle("is-fault", tamperActive);
  }
  const diagTamperPill = byId("diagTamperPill");
  if (diagTamperPill) {
    diagTamperPill.className = `status-pill ${tamperActive ? "is-warn" : "is-ok"}`;
  }

  const bufSize = Number(status.buffer_size ?? 0);
  const bufferEl = byId("buffer-count");
  if (bufferEl) {
    bufferEl.textContent = String(bufSize);
  }
  const bufferBar = byId("bufferBar");
  if (bufferBar) {
    bufferBar.setAttribute("aria-valuenow", String(bufSize));
  }
  const bufferFill = byId("bufferFill");
  if (bufferFill) {
    bufferFill.style.width = `${Math.min(100, Math.max(0, bufSize))}%`;
    bufferFill.classList.toggle("is-warn", bufSize > 0);
  }
  const diagBufferCard = byId("diagBufferCard");
  if (diagBufferCard) {
    diagBufferCard.classList.toggle("is-fault", bufSize >= 10);
  }

  const zones = status.zones || {};
  const zoneMap = [
    ["zone-door", "zone-1", Boolean(zones.door)],
    ["zone-window", "zone-2", Boolean(zones.window)],
    ["zone-pir", "zone-3", Boolean(zones.pir)],
    ["zone-panic", "zone-4", Boolean(zones.panic)],
  ];
  let activeZones = 0;
  for (const [badgeId, cardId, active] of zoneMap) {
    if (active) activeZones++;
    const badgeEl = byId(badgeId);
    if (badgeEl) {
      badgeEl.textContent = active ? "ACTIVE" : "OK";
      badgeEl.dataset.active = String(active);
    }
    const cardEl = byId(cardId);
    if (cardEl) {
      cardEl.classList.toggle("is-active-zone", active);
    }
  }
  const zonesSummaryEl = byId("zonesSummary");
  if (zonesSummaryEl) {
    zonesSummaryEl.textContent = activeZones === 0 ? "4 / 4 OK" : `${activeZones} ACTIVE`;
  }
}

function createTextCell(value, className) {
  const td = document.createElement("td");
  if (className) td.className = className;
  td.textContent = value !== null && value !== undefined && value !== "" ? String(value) : "—";
  return td;
}

function renderEvents(items, total) {
  const tbody = byId("events-tbody");
  if (!tbody) return;

  const countPill = byId("eventsCountPill");
  if (countPill) {
    const countVal = typeof total === "number" ? total : items.length;
    countPill.textContent = `${countVal} ЗАПИСЕЙ`;
  }

  tbody.textContent = "";
  for (const ev of items) {
    const tr = document.createElement("tr");
    tr.dataset.testid = "event-row";

    tr.appendChild(createTextCell(ev.server_ts, "mono-cell"));

    const typeTd = document.createElement("td");
    const typeSpan = document.createElement("span");
    typeSpan.className = `ev-type ${eventBadgeClass(ev.type)}`;
    typeSpan.textContent = ev.type ? String(ev.type) : "—";
    typeTd.appendChild(typeSpan);
    tr.appendChild(typeTd);

    tr.appendChild(createTextCell(ev.zone));
    tr.appendChild(createTextCell(ev.state, "mono-cell"));
    tr.appendChild(createTextCell(ev.actor, "mono-cell"));
    tr.appendChild(createTextCell(ev.details, "col-details"));

    const bufferedTd = document.createElement("td");
    if (ev.buffered === true) {
      const badge = document.createElement("span");
      badge.className = "buf-badge";
      badge.dataset.testid = "buffered-badge";
      badge.textContent = "Из буфера";
      bufferedTd.appendChild(badge);
    } else {
      const none = document.createElement("span");
      none.className = "buf-none";
      none.textContent = "Онлайн";
      bufferedTd.appendChild(none);
    }
    tr.appendChild(bufferedTd);

    tbody.appendChild(tr);
  }
}

async function fetchStatus() {
  try {
    const res = await fetch("/api/v1/status");
    if (!res.ok) return;
    const data = await res.json();
    renderStatus(data);
  } catch (err) {

  }
}

async function fetchEvents() {
  try {
    const url = buildEventsUrl(getSelectedEventType());
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    renderEvents(items, data.total);
  } catch (err) {

  }
}

async function pollAll() {
  await Promise.all([fetchStatus(), fetchEvents()]);
}

function initDashboard() {
  const filterEl = byId("event-type-filter");
  if (filterEl) {
    filterEl.addEventListener("change", () => {
      updateExportHref();
      fetchEvents();
    });
  }

  updateExportHref();
  pollAll();
  setInterval(pollAll, POLL_INTERVAL_MS);
}

document.addEventListener("DOMContentLoaded", initDashboard);
