import { api } from "./api.js";

const $ = (id) => document.getElementById(id);
const deptSel = $("dept");
const formSel = $("formation");
const anneeSel = $("annee");
const periodeSel = $("periode");
const msg = $("msg");
const tablesContainer = document.getElementById("tables-container");
const studentIdInput = document.getElementById("student_id");
const loadPersonalBtn = document.getElementById("load_personal");
let lastRows = [];

function ensureArray(x){
  if(!x) return [];
  return Array.isArray(x) ? x : Object.values(x);
}

function normalizeToExamRows(data){
  // Returns a flat array of exam rows with keys expected by CSV/export
  if(!data) return [];
  if(Array.isArray(data)) return data;
  // data is an object of groups
  return Object.values(data).flatMap(group => {
    return (group.exams || []).map(exam => ({
      DateLabel: exam.dateLabel ?? exam.date ?? "",
      Start: exam.start ?? "",
      End: exam.end ?? "",
      Module: exam.module ?? "",
      Room: exam.room ?? "",
      Building: exam.building ?? "",
      FullGroupLabel: group.label ?? ""
    }));
  });
}

function setMsg(text, bad=false){
  msg.textContent = text;
  msg.style.borderColor = bad ? "rgba(239,68,68,.35)" : "rgba(255,255,255,.18)";
  msg.style.background = bad ? "rgba(239,68,68,.12)" : "rgba(255,255,255,.06)";
}

function fillSelect(sel, items, getVal, getLabel){
  sel.innerHTML = "";
  items.forEach(it=>{
    const opt=document.createElement("option");
    opt.value=getVal(it);
    opt.textContent=getLabel(it);
    sel.appendChild(opt);
  });
}

function renderGroupTables(groupsData) {
  tablesContainer.innerHTML = "";

  // groupsData is now an OBJECT, not an array
  Object.values(groupsData).forEach(group => {
    const card = document.createElement("div");
    card.className = "card mb-3";

    card.innerHTML = `
      <div class="card-header small fw-bold">
        Groupe: ${group.label}
        <span class="text-muted small">(${group.exams.length} examens)</span>
      </div>
      <div class="card-body p-0">
        <div class="table-responsive">
          <table class="table table-sm mb-0">
            <thead class="table-light small">
              <tr>
                <th>Date</th>
                <th>Début</th>
                <th>Fin</th>
                <th>Module</th>
                <th>Salle</th>
                <th>Bâtiment</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = card.querySelector("tbody");

    group.exams.forEach(exam => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${exam.dateLabel ?? ""}</td>
        <td>${exam.start ?? ""}</td>
        <td>${exam.end ?? ""}</td>
        <td>${exam.module ?? ""}</td>
        <td>${exam.room ?? ""}</td>
        <td>${exam.building ?? ""}</td>
      `;
      tbody.appendChild(tr);
    });

    tablesContainer.appendChild(card);
  });
}


async function loadDepts(){
  const depts = await api.departements();
  fillSelect(deptSel, ensureArray(depts), d=>d.id_dept, d=>d.nom);
}

async function loadFormations(){
  const dept_id = Number(deptSel.value);
  const forms = await api.formations(dept_id);
  fillSelect(formSel, ensureArray(forms), f=>f.id_formation, f=>f.nom);
}

async function loadAnnees(){
  const formation_id = Number(formSel.value);
  const years = await api.annees(formation_id);
  fillSelect(anneeSel, ensureArray(years), y=>y, y=>y);
}

async function loadPeriodes(){
  const formation_id = Number(formSel.value);
  const annee = anneeSel.value;
  const sessions = await api.sessions(formation_id, annee);
  fillSelect(periodeSel, ensureArray(sessions), s=>s.id_periode, s=>s.label);
}

function toCSV(rows){
  const cols = ["DateLabel","Start","End","Module","Room","Building","FullGroupLabel"];
  const head = cols.join(",");
  const body = rows.map(r => cols.map(c => `"${String(r[c] ?? "").replaceAll('"','""')}"`).join(",")).join("\n");
  return head + "\n" + body;
}

$("load").addEventListener("click", async ()=>{
  try{
    setMsg("Loading schedule…");
    const formation_id = Number(formSel.value);
    const annee = anneeSel.value;
    const periode_id = Number(periodeSel.value);

    const rows = await api.schedule(formation_id, annee, periode_id);
    renderGroupTables(rows);
    const flat = normalizeToExamRows(rows);
    lastRows = flat;
    setMsg(`Loaded ${flat.length} rows ✅`);
  }catch(e){
    lastRows = [];
    renderGroupTables([]);
    setMsg(e.message, true);
  }
});

$("export").addEventListener("click", ()=>{
  if(!lastRows || !lastRows.length) return setMsg("Nothing to export.", true);
  const csv = toCSV(lastRows);
  const blob = new Blob([csv], {type:"text/csv;charset=utf-8"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "student_schedule.csv";
  a.click();
  URL.revokeObjectURL(a.href);
});

async function init(){
  try{
    setMsg("Loading lists…");
    await loadDepts();
    await loadFormations();
    await loadAnnees();
    await loadPeriodes();
    setMsg("Ready ✅");
  }catch(e){
    setMsg(e.message, true);
  }
}

deptSel.addEventListener("change", async ()=>{
  try{
    await loadFormations(); await loadAnnees(); await loadPeriodes();
    setMsg("Ready ✅");
  }catch(e){ setMsg(e.message, true); }
});
formSel.addEventListener("change", async ()=>{
  try{
    await loadAnnees(); await loadPeriodes();
    setMsg("Ready ✅");
  }catch(e){ setMsg(e.message, true); }
});
anneeSel.addEventListener("change", async ()=>{
  try{
    await loadPeriodes();
    setMsg("Ready ✅");
  }catch(e){ setMsg(e.message, true); }
});

loadPersonalBtn.addEventListener('click', async () => {
  const student_id = Number(studentIdInput.value);
  const periode_id = Number(periodeSel.value);
  if (!student_id) return setMsg('Veuillez saisir un ID étudiant', true);
  if (!periode_id) return setMsg('Veuillez sélectionner une session', true);

  try {
    setMsg('Chargement de votre emploi du temps…');
    const rows = await api.studentSchedule(student_id, periode_id);
    renderGroupTables(rows);
    const flat = normalizeToExamRows(rows);
    lastRows = flat;
    setMsg(`Loaded ${flat.length} rows ✅`);
  } catch (e) {
    lastRows = [];
    renderGroupTables([]);
    setMsg(e.message, true);
  }
});

init();
