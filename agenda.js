const { ref, computed, createApp } = Vue;
const api = document.documentElement.dataset.mode === "api";
const doctors = { Clara: "Dra. Clara Reis", Lucas: "Dr. Lucas Luz" };
const patients = ["Ana", "Bruno"];
const times = ["09:00", "09:30", "10:00", "11:30", "14:00", "15:30"];
const today = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo"}).format(new Date());
const days = Array.from({ length: 5 }, (_, index) => {
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() + index + 1);
  return date.toISOString().slice(0, 10);
});
const dateLabel = day => day.slice(8) + "/" + day.slice(5, 7);
const weekday = day => new Date(day).toLocaleDateString("pt-BR", {weekday:"short", timeZone:"UTC"});

function workspaceId() {
  const key = "fh.agenda.id";
  const id = localStorage.getItem(key) || crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

function sameSlot(a, b) {
  return a.doctor === b.doctor && a.day === b.day && a.slot === b.slot;
}

// The static portfolio stores only fictitious appointments on this device.
function localRequest(method, data) {
  const key = "fh.agenda.rows";
  const rows = JSON.parse(localStorage.getItem(key) || "[]").filter(row => days.includes(row.day));
  if (method === "GET") return rows;
  if (method === "PUT" && rows.some(row => sameSlot(row, data))) return false;
  const next = rows.filter(row => row.patient !== data.patient);
  if (method === "PUT") next.push(data);
  localStorage.setItem(key, JSON.stringify(next));
  return true;
}

async function request(method, data) {
  if (!api) return localRequest(method, data);
  const suffix = method === "DELETE" ? "/" + data.patient : "";
  const response = await fetch("/api/agenda/" + workspaceId() + suffix, {
    method,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: method === "PUT" ? JSON.stringify(data) : undefined
  });
  if (response.status === 409) return false;
  if (!response.ok) throw new Error("Falha na agenda");
  if (method === "GET") return (await response.json()).filter(row => days.includes(row.day));
  return true;
}

createApp({
  setup() {
    const doctor = ref("Clara");
    const day = ref(days[0]);
    const slot = ref("");
    const patient = ref("Ana");
    const rows = ref([]);
    const current = computed(() => rows.value.find(row => row.patient === patient.value));
    const busy = ref(false);
    const notice = ref("");
    const error = ref(false);
    const selection = () => ({doctor: doctor.value, day: day.value, slot: slot.value});
    const occupied = time => rows.value.some(row => sameSlot(row, {...selection(), slot: time}));

    async function update(action) {
      busy.value = true;
      notice.value = "";
      error.value = false;
      try {
        if (action) await action();
        rows.value = await request("GET");
        if (occupied(slot.value)) slot.value = "";
      } catch {
        error.value = true;
        notice.value = "Não consegui atualizar a agenda. Recarregue a página para conferir as reservas.";
      } finally {
        busy.value = false;
      }
    }

    function save(race) {
      const target = selection();
      const names = race ? patients : [patient.value];
      update(async () => {
        const results = await Promise.all(names.map(name => request("PUT", {...target, patient:name})));
        const winner = names[results.indexOf(true)];
        if (!winner) {
          error.value = true;
          notice.value = "Horário ocupado. Escolha outro entre os disponíveis.";
          return;
        }
        const loser = names.find(name => name !== winner);
        notice.value = winner + " reservou " + target.slot + "." +
          (race ? " " + loser + " recebeu um conflito. Escolha outro horário livre." : "");
        if (race) patient.value = loser;
      });
    }

    function cancel(name) {
      update(async () => {
        await request("DELETE", {patient:name});
        notice.value = "Consulta de " + name + " cancelada.";
      });
    }

    update();
    return {api, doctors, patients, times, days, weekday, dateLabel, doctor, day, slot,
      patient, rows, current, busy, notice, error, occupied, save, cancel};
  }
}).use(Vuetify.createVuetify({theme:{defaultTheme:"dark"}})).mount("#app");
