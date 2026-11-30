// app.js - ระบบตรวจสอบการแลกคาบและให้คาบสอน (ดูเพื่อแลก/ให้สอนแทน)
// โรงเรียนพระโขนงพิทยาลัย ภาคเรียนที่ 2 ปีการศึกษา 2569

const DAYS = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสฯ', 'ศุกร์'];
const PERIOD_TIMES = [
  '08.00-08.30', // คาบ 0 (โฮมรูม)
  '08.30-09.20', // คาบ 1
  '09.20-10.10', // คาบ 2
  '10.10-11.00', // คาบ 3
  '11.00-11.50', // คาบ 4
  '11.50-12.40', // คาบ 5
  '12.40-13.30', // คาบ 6
  '13.30-14.20', // คาบ 7
  '14.20-15.10', // คาบ 8
  '15.10-16.00'  // คาบ 9
];

let teachers = window.TEACHERS_DATA || [];
let activeMode = 'swap'; // 'swap' (แลกคาบ) or 'give' (ให้คาบ)
let selectedTeacherAId = '';
let selectedDayA = '';
let selectedPeriodA = null;
let selectedTeacherBId = '';

// Settings for LINE Chat Template
let chatSenderName = 'ฟลุ๊ค'; 
let chatReceiverTitle = 'พี่'; 
let chatReason = 'ติดราชการ / อบรม'; 

// Helpers
function getTeacherById(id) {
  return teachers.find(t => t.id === id);
}

function isPeriodFree(teacher, day, periodIndex) {
  if (!teacher || !teacher.schedule || !teacher.schedule[day]) return true;
  const val = teacher.schedule[day][periodIndex] || '';
  return val.trim() === '';
}

function getPeriodContent(teacher, day, periodIndex) {
  if (!teacher || !teacher.schedule || !teacher.schedule[day]) return '';
  return teacher.schedule[day][periodIndex] || '';
}

function extractClassroom(cellText) {
  if (!cellText) return null;
  const lines = cellText.split('\n');
  for (const l of lines) {
    const match = l.match(/([1-6]\s*\/\s*[1-9]|[1-6]\s*ห้อง\s*[1-9])/);
    if (match) {
      return match[1].replace(/\s+/g, '');
    }
  }
  return null;
}

// Get teachers who teach in the same classroom
function getTeachersByClassroom(classroom) {
  if (!classroom) return [];
  const result = [];
  teachers.forEach(t => {
    let teachesClass = false;
    const periods = [];
    DAYS.forEach(day => {
      (t.schedule[day] || []).forEach((cell, pIdx) => {
        if (cell && extractClassroom(cell) === classroom) {
          teachesClass = true;
          periods.push({
            day,
            period: pIdx,
            time: PERIOD_TIMES[pIdx],
            content: cell
          });
        }
      });
    });
    if (teachesClass) {
      result.push({ teacher: t, periods });
    }
  });
  return result;
}

// Extract short first name for polite Thai addressing
function getShortName(fullName) {
  if (!fullName) return '';
  return fullName.replace(/^(นาย|นางสาว|นาง|ว่าที่ร้อยตรี|ดร\.)\s*/, '').split(' ')[0];
}

// Extract natural Thai subject name from code/department
function getSubjectName(code, dept = '') {
  if (!code) return '';
  code = code.trim();
  if (code.includes('แนะแนว') || dept.includes('แนะแนว') || code.startsWith('ก')) return 'แนะแนว';
  if (code.startsWith('ท')) return 'ภาษาไทย';
  if (code.startsWith('ค')) return 'คณิตศาสตร์';
  if (code.startsWith('ว')) return 'วิทยาศาสตร์';
  if (code.startsWith('ส')) return 'สังคม';
  if (code.startsWith('พ')) return 'สุขศึกษา/พละ';
  if (code.startsWith('ศ')) return 'ศิลปะ';
  if (code.startsWith('ง')) return 'การงานอาชีพ';
  if (code.startsWith('อ')) return 'ภาษาอังกฤษ';
  if (code.startsWith('จ')) return 'ภาษาจีน';
  if (code.startsWith('I')) return 'IS';
  return code;
}

// Copy to clipboard helper
function copyTextToClipboard(text, buttonElement) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => {
      showCopyFeedback(buttonElement);
    }).catch(() => fallbackCopyText(text, buttonElement));
  } else {
    fallbackCopyText(text, buttonElement);
  }
}

function fallbackCopyText(text, buttonElement) {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-999999px";
  textArea.style.top = "-999999px";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  try {
    document.execCommand('copy');
    showCopyFeedback(buttonElement);
  } catch (err) {
    alert("ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกด้วยตนเอง");
  }
  document.body.removeChild(textArea);
}

function showCopyFeedback(buttonElement) {
  if (!buttonElement) return;
  const originalHTML = buttonElement.innerHTML;
  buttonElement.innerHTML = `
    <svg class="w-4 h-4 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
    </svg>
    <span>คัดลอกเรียบร้อยแล้ว!</span>
  `;
  const prevClass = buttonElement.className;
  buttonElement.classList.add('bg-emerald-600', 'text-white');
  setTimeout(() => {
    buttonElement.innerHTML = originalHTML;
    buttonElement.className = prevClass;
  }, 2000);
}

// Initial Setup
document.addEventListener('DOMContentLoaded', () => {
  initUI();
  populateTeacherADropdown();
  populateTimetableViewers();
});

function initUI() {
  document.querySelectorAll('.mode-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      setMode(mode);
    });
  });

  document.querySelectorAll('.main-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      switchMainTab(tab);
    });
  });

  const teacherASelect = document.getElementById('teacherASelect');
  if (teacherASelect) {
    teacherASelect.addEventListener('change', (e) => {
      selectedTeacherAId = e.target.value;
      selectedTeacherBId = '';

      const teacherA = getTeacherById(selectedTeacherAId);
      if (teacherA) {
        const short = getShortName(teacherA.name);
        const nameInput = document.getElementById('chatSenderNameInput');
        if (nameInput && (!nameInput.value || nameInput.value === 'ฟลุ๊ค')) {
          nameInput.value = short;
          chatSenderName = short;
        }

        // Auto find first teaching period
        autoSelectFirstPeriod(teacherA);
      } else {
        selectedDayA = '';
        selectedPeriodA = null;
      }

      populatePeriodADropdown();
      renderTeacherATimetableInteractive();
      updateMatchingResults();
    });
  }

  const periodASelect = document.getElementById('periodASelect');
  if (periodASelect) {
    periodASelect.addEventListener('change', (e) => {
      if (e.target.value) {
        const [day, pStr] = e.target.value.split('_');
        selectedDayA = day;
        selectedPeriodA = parseInt(pStr);
        selectedTeacherBId = '';
        renderTeacherATimetableInteractive();
        updateMatchingResults();
      }
    });
  }

  const senderInput = document.getElementById('chatSenderNameInput');
  if (senderInput) {
    senderInput.addEventListener('input', (e) => {
      chatSenderName = e.target.value || 'ฟลุ๊ค';
      updateMatchingResults();
    });
  }

  const titleInput = document.getElementById('chatReceiverTitleInput');
  if (titleInput) {
    titleInput.addEventListener('input', (e) => {
      chatReceiverTitle = e.target.value || 'พี่';
      updateMatchingResults();
    });
  }

  const reasonInput = document.getElementById('chatReasonInput');
  if (reasonInput) {
    reasonInput.addEventListener('input', (e) => {
      chatReason = e.target.value || 'ติดราชการ / อบรม';
      updateMatchingResults();
    });
  }
}

// Auto-select the first non-empty teaching period for Teacher A
function autoSelectFirstPeriod(teacherA) {
  if (!teacherA) return;
  for (const day of DAYS) {
    const daySchedule = teacherA.schedule[day] || [];
    for (let p = 1; p < 10; p++) {
      const cell = daySchedule[p];
      if (cell && cell.trim() !== '') {
        selectedDayA = day;
        selectedPeriodA = p;
        return;
      }
    }
  }
}

function populatePeriodADropdown() {
  const select = document.getElementById('periodASelect');
  if (!select) return;

  const teacherA = getTeacherById(selectedTeacherAId);
  if (!teacherA) {
    select.innerHTML = '<option value="">-- กรุณาเลือกครู A ก่อน --</option>';
    select.disabled = true;
    return;
  }

  select.disabled = false;
  select.innerHTML = '';

  DAYS.forEach(day => {
    const daySchedule = teacherA.schedule[day] || [];
    daySchedule.forEach((cell, pIdx) => {
      if (pIdx === 0) return; // Homeroom
      if (cell && cell.trim() !== '') {
        const cls = extractClassroom(cell);
        const sub = cell.split('\n')[0];
        const time = PERIOD_TIMES[pIdx];
        const val = `${day}_${pIdx}`;
        const isSelected = selectedDayA === day && selectedPeriodA === pIdx;
        const label = `วัน${day} คาบที่ ${pIdx} (${time}) : ${sub} ${cls ? `[ห้อง ม.${cls}]` : ''}`;
        select.innerHTML += `<option value="${val}" ${isSelected ? 'selected' : ''}>${label}</option>`;
      }
    });
  });

  if (selectedDayA && selectedPeriodA !== null) {
    select.value = `${selectedDayA}_${selectedPeriodA}`;
  }
}

function setMode(mode) {
  activeMode = mode;
  document.querySelectorAll('.mode-toggle-btn').forEach(btn => {
    if (btn.getAttribute('data-mode') === mode) {
      btn.classList.add('bg-blue-800', 'text-white', 'shadow-sm');
      btn.classList.remove('bg-white', 'text-slate-700', 'hover:bg-slate-100');
    } else {
      btn.classList.remove('bg-blue-800', 'text-white', 'shadow-sm');
      btn.classList.add('bg-white', 'text-slate-700', 'hover:bg-slate-100');
    }
  });

  const modeDesc = document.getElementById('modeDescription');
  if (modeDesc) {
    if (mode === 'swap') {
      modeDesc.innerHTML = `
        <div class="flex items-center gap-2 text-blue-900 bg-blue-50 border border-blue-200 p-3 rounded-xl text-xs sm:text-sm">
          <span class="text-lg">🔄</span>
          <div>
            <strong>แบบที่ 1: แลกคาบ (สลับกันสอนตามตาราง)</strong>
            <p class="text-xs text-blue-700">สลับคาบสอนกับครูที่สอนห้องเดียวกัน เพื่อให้นักเรียนเรียนครบวิชาเดิม และครูทั้ง 2 ท่านคาบไม่ชนกัน</p>
          </div>
        </div>
      `;
    } else {
      modeDesc.innerHTML = `
        <div class="flex items-center gap-2 text-emerald-900 bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs sm:text-sm">
          <span class="text-lg">🙋‍♂️</span>
          <div>
            <strong>แบบที่ 2: ให้คาบ (ให้สอนแทนเลย ไม่แลกคืน)</strong>
            <p class="text-xs text-emerald-700">ค้นหาครูที่ "คาบไม่ชนของตนเอง" (ว่างในคาบนั้น) เพื่อให้ไปช่วยปฏิบัติการสอนแทนในห้องดังกล่าว</p>
          </div>
        </div>
      `;
    }
  }

  updateMatchingResults();
}

function switchMainTab(tab) {
  document.querySelectorAll('.main-tab-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === tab) {
      btn.classList.add('border-b-2', 'border-blue-800', 'text-blue-800', 'font-bold');
      btn.classList.remove('text-slate-500', 'font-medium');
    } else {
      btn.classList.remove('border-b-2', 'border-blue-800', 'text-blue-800', 'font-bold');
      btn.classList.add('text-slate-500', 'font-medium');
    }
  });

  document.querySelectorAll('.main-tab-pane').forEach(pane => {
    pane.classList.add('hidden');
  });

  const activePane = document.getElementById('tab-' + tab);
  if (activePane) activePane.classList.remove('hidden');
}

function populateTeacherADropdown() {
  const select = document.getElementById('teacherASelect');
  if (!select) return;

  select.innerHTML = '<option value="">-- เลือกครู A (ผู้ต้องการแลกคาบ/ให้คาบ) --</option>';

  const depts = [...new Set(teachers.map(t => t.department))].sort();
  depts.forEach(dept => {
    const group = document.createElement('optgroup');
    group.label = dept;
    teachers.filter(t => t.department === dept).forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `[${t.id}] ${t.name} (${t.periods} คาบ)`;
      group.appendChild(opt);
    });
    select.appendChild(group);
  });
}

// Render Teacher A's Weekly Timetable
function renderTeacherATimetableInteractive() {
  const container = document.getElementById('teacherATimetableContainer');
  const teacherA = getTeacherById(selectedTeacherAId);

  if (!container) return;

  if (!teacherA) {
    container.innerHTML = `
      <div class="p-8 text-center text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
        <svg class="w-10 h-10 mx-auto mb-2 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
        </svg>
        <p class="text-sm">กรุณาเลือก <strong>ครู A</strong> ด้านบนเพื่อเปิดดูตารางสอนและเลือกคาบ</p>
      </div>
    `;
    return;
  }

  let html = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      <div class="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-blue-600"></span>
          <span class="text-sm font-bold text-slate-800">[${teacherA.id}] ${teacherA.name}</span>
          <span class="text-xs text-slate-500">(${teacherA.department})</span>
        </div>
        <div class="text-xs text-blue-700 bg-blue-100/70 px-2.5 py-1 rounded-full font-medium">
          💡 คลิกที่คาบสอนในตาราง (หรือเลือกจาก Dropdown ด้านบน) เพื่อตรวจสอบทันที
        </div>
      </div>

      <div class="overflow-x-auto p-2">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-slate-100 text-slate-600 text-center font-semibold">
              <th class="p-2 border border-slate-200 w-16">วัน / คาบ</th>
              ${PERIOD_TIMES.map((time, idx) => `
                <th class="p-1.5 border border-slate-200 min-w-[76px]">
                  <div>คาบ ${idx}</div>
                  <div class="text-[9px] text-slate-400 font-normal">${time}</div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
  `;

  DAYS.forEach(day => {
    html += `
      <tr>
        <td class="p-2 text-center font-bold bg-slate-50 border border-slate-200 text-slate-700">${day}</td>
    `;

    for (let p = 0; p < 10; p++) {
      const cell = teacherA.schedule[day][p] || '';
      const isFree = !cell || cell.trim() === '';
      const isSelected = selectedDayA === day && selectedPeriodA === p;
      const cls = extractClassroom(cell);
      const isHomeroom = p === 0;

      let bgClass = 'bg-white hover:bg-blue-50/50 cursor-pointer';
      if (isSelected) {
        bgClass = 'bg-blue-600 text-white shadow-inner font-bold ring-2 ring-blue-700';
      } else if (isHomeroom) {
        bgClass = 'bg-amber-50/40 text-amber-900 cursor-default';
      } else if (isFree) {
        bgClass = 'bg-slate-50/50 text-slate-300 cursor-not-allowed';
      } else {
        bgClass = 'bg-blue-50/60 hover:bg-blue-100/80 text-blue-950 cursor-pointer border-blue-200';
      }

      const onClick = (!isFree && !isHomeroom) ? `onclick="selectPeriodA('${day}', ${p})"` : '';

      html += `
        <td ${onClick} class="p-1.5 border border-slate-200 text-center align-middle transition ${bgClass}">
          ${isFree ? '<span class="text-[10px] text-slate-300">-</span>' : `
            <div class="leading-tight text-[11px]">
              <div class="font-bold ${isSelected ? 'text-white' : 'text-blue-900'}">${cell.split('\n')[0]}</div>
              ${cls ? `<div class="text-[10px] ${isSelected ? 'text-blue-100 font-bold' : 'text-emerald-700 font-semibold'}">ม.${cls}</div>` : ''}
              ${isSelected ? '<span class="inline-block mt-0.5 text-[9px] bg-white text-blue-800 px-1 rounded font-bold">เลือกอยู่</span>' : ''}
            </div>
          `}
        </td>
      `;
    }
    html += `</tr>`;
  });

  html += `
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.innerHTML = html;
}

function selectPeriodA(day, period) {
  selectedDayA = day;
  selectedPeriodA = period;
  selectedTeacherBId = ''; 
  populatePeriodADropdown();
  renderTeacherATimetableInteractive();
  updateMatchingResults();
}

// MAIN RESULT CALCULATOR
function updateMatchingResults() {
  const container = document.getElementById('matchingResultsContainer');
  if (!container) return;

  const teacherA = getTeacherById(selectedTeacherAId);

  if (!teacherA || !selectedDayA || selectedPeriodA === null) {
    container.innerHTML = `
      <div class="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
        <svg class="w-12 h-12 mx-auto mb-2 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
        </svg>
        <p class="font-medium text-slate-600">กรุณาเลือก ครู A และคาบสอนที่ต้องการ</p>
        <p class="text-xs text-slate-400 mt-1">ระบบจะแสดงผลการตรวจสอบ พร้อมข้อความส่งครูและข้อความแจ้งนักเรียนทันที</p>
      </div>
    `;
    return;
  }

  const contentA = getPeriodContent(teacherA, selectedDayA, selectedPeriodA);
  const classroomA = extractClassroom(contentA);
  const timeA = PERIOD_TIMES[selectedPeriodA];
  const subjectA = contentA.split('\n')[0] || '-';

  if (activeMode === 'swap') {
    renderSwapMode(teacherA, selectedDayA, selectedPeriodA, timeA, subjectA, classroomA, contentA);
  } else {
    renderGiveMode(teacherA, selectedDayA, selectedPeriodA, timeA, subjectA, classroomA, contentA);
  }
}

// ==========================================
// 1. แลกคาบ (สลับกันสอนตามตาราง) + LINE ครู + LINE นักเรียน
// ==========================================
function renderSwapMode(teacherA, dayA, periodA, timeA, subjectA, classroomA, contentA) {
  const container = document.getElementById('matchingResultsContainer');

  if (!classroomA) {
    container.innerHTML = `
      <div class="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-sm space-y-3">
        <div class="flex items-center gap-2">
          <span class="text-xl">⚠️</span>
          <div>
            <h4 class="font-bold">คาบที่เลือกเป็นคาบกิจกรรม / ไม่ได้ระบุห้องเรียนเฉพาะ</h4>
            <p class="text-xs text-amber-800">คาบนี้คือ: <strong>${subjectA}</strong> การสลับคาบแบบสอนห้องเดียวกันต้องมีห้องเรียนประจำ</p>
          </div>
        </div>
        <div class="pt-2 border-t border-amber-200">
          <button type="button" onclick="setMode('give')" class="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm">
            <span>👉 เปลี่ยนเป็นแบบ "ให้คาบ (หาครูว่างมาแทนในคาบนี้)" ทันที</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  const sameClassTeachers = getTeachersByClassroom(classroomA).filter(item => item.teacher.id !== teacherA.id);

  const validMatches = [];
  sameClassTeachers.forEach(item => {
    const tb = item.teacher;
    const isTBFreeInSlotA = isPeriodFree(tb, dayA, periodA);

    const availableSwaps = [];
    item.periods.forEach(slotB => {
      if (slotB.day === dayA && slotB.period === periodA) return;
      const isTAFreeInSlotB = isPeriodFree(teacherA, slotB.day, slotB.period);

      if (isTBFreeInSlotA && isTAFreeInSlotB) {
        availableSwaps.push({
          dayB: slotB.day,
          periodB: slotB.period,
          timeB: slotB.time,
          contentB: slotB.content,
          subjectB: slotB.content.split('\n')[0]
        });
      }
    });

    if (availableSwaps.length > 0) {
      validMatches.push({
        teacherB: tb,
        swaps: availableSwaps
      });
    }
  });

  let bFilterHTML = `
    <div class="flex items-center gap-2 mb-4 text-xs">
      <label class="font-semibold text-slate-700 whitespace-nowrap">กรองดูเฉพาะครู B:</label>
      <select id="teacherBSelect" onchange="selectedTeacherBId = this.value; updateMatchingResults();" 
              class="border border-slate-300 rounded-lg p-2 bg-white text-xs">
        <option value="">-- แสดงครูทุกคนที่สลับคาบได้ (${validMatches.length} ท่าน) --</option>
        ${validMatches.map(m => `
          <option value="${m.teacherB.id}" ${selectedTeacherBId === m.teacherB.id ? 'selected' : ''}>
            [${m.teacherB.id}] ${m.teacherB.name} (${m.teacherB.department})
          </option>
        `).join('')}
      </select>
    </div>
  `;

  let html = `
    <div class="space-y-4">
      <div class="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-xs bg-white/20 text-white px-2.5 py-0.5 rounded-full font-medium">
            คาบของครู A ที่ต้องการแลก
          </span>
          <h3 class="text-lg font-bold mt-1">
            วัน${dayA} คาบที่ ${periodA} (${timeA}) • วิชา ${subjectA}
          </h3>
          <p class="text-xs text-blue-200">
            ครู A: <strong>${teacherA.name}</strong> • ห้องเรียน: <strong>ม.${classroomA}</strong>
          </p>
        </div>
        <div class="text-right">
          <span class="text-xs text-blue-200 block">พบคู่แลกคาบห้องเดียวกัน</span>
          <span class="text-2xl font-bold text-amber-300">${validMatches.length}</span> <span class="text-xs text-blue-200">ท่าน</span>
        </div>
      </div>

      ${bFilterHTML}
  `;

  if (validMatches.length === 0) {
    html += `
      <div class="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-sm space-y-3">
        <div>
          <h4 class="font-bold text-base">ไม่พบคู่แลกคาบในห้อง ม.${classroomA} ที่ว่างตรงกันพอดี</h4>
          <p class="text-xs text-amber-800 mt-1 leading-relaxed">
            ในห้อง ม.${classroomA} มีครูท่านอื่นสอนทั้งหมด ${sameClassTeachers.length} ท่าน แต่ในวัน${dayA} คาบที่ ${periodA} ครูทุกท่านติดสอนห้องอื่น หรือไม่มีคาบสอนห้องนี้ที่ครู A ว่างตรงกัน
          </p>
        </div>
        <div class="pt-3 border-t border-amber-200 flex flex-wrap items-center gap-3">
          <button type="button" onclick="setMode('give')" class="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm">
            <span>👉 ดูรายชื่อครูที่ว่างในคาบนี้ (แบบให้คาบ)</span>
          </button>
        </div>
      </div>
    `;
  } else {
    const displayMatches = selectedTeacherBId 
      ? validMatches.filter(m => m.teacherB.id === selectedTeacherBId)
      : validMatches;

    html += `<div class="space-y-5">`;

    let cardCounter = 0;
    displayMatches.forEach(match => {
      const tb = match.teacherB;
      const bShort = getShortName(tb.name);

      match.swaps.forEach(sw => {
        cardCounter++;
        const targetReceiverName = `${chatReceiverTitle}${bShort}`;

        // Message 1: LINE to Teacher B
        const teacherLineMessage = `สวัสดีครับ/ค่ะ${targetReceiverName}.... ${chatSenderName}จะขอรบกวนขอแลกคาบหน่อยได้ไหมครับ/ค่ะ พอดี${chatSenderName}${chatReason}ในวัน${dayA} รายละเอียดดังนี้ครับ/ค่ะ

วัน${dayA}นี้ คาบที่ ${periodA} (${timeA})
${targetReceiverName} เข้าแทน${chatSenderName} คาบที่ ${periodA} (วิชา ${subjectA} ห้อง ม.${classroomA})

วัน${sw.dayB}นี้ คาบที่ ${sw.periodB} (${sw.timeB})
${chatSenderName} เข้าแทน${targetReceiverName} คาบที่ ${sw.periodB} (วิชา ${sw.subjectB} ห้อง ม.${classroomA})

${targetReceiverName}สะดวกไหมครับ/ค่ะ 🥹🙏🏻`;

        // Room locations extraction (Line 2 in cell)
        const roomA = (contentA.split('\n')[2] || '').trim();
        const roomB = (sw.contentB.split('\n')[2] || '').trim();

        // Subject names
        const subNameA = getSubjectName(subjectA, teacherA.department);
        const subNameB = getSubjectName(sw.subjectB, tb.department);

        // Message 2: LINE Announcement to Students (⭐️ รูปแบบตามที่ผู้ใช้กำหนดเป๊ะๆ)
        const studentLineMessage = `⭐️ แจ้งสลับคาบเรียน ม.${classroomA}

วัน${dayA} คาบที่ ${periodA}
เรียนกับครู${bShort}${roomB ? ' ห้อง ' + roomB : ''}

วัน${sw.dayB} คาบที่ ${sw.periodB}
เรียน${subNameA}กับครู${chatSenderName}${roomA ? ' ที่ห้อง ' + roomA : ''}`;

        html += `
          <div class="bg-white border-2 border-blue-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition">
            
            <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div class="flex items-center gap-2">
                <span class="text-lg">🤝</span>
                <div>
                  <h4 class="font-bold text-slate-800 text-base">
                    คู่สลับคาบ: <span class="text-blue-800">${teacherA.name}</span> ⟷ <span class="text-indigo-800">${tb.name}</span>
                  </h4>
                  <span class="text-xs text-slate-500">${tb.department} • ห้องเรียน <strong>ม.${classroomA}</strong></span>
                </div>
              </div>
              <span class="text-xs bg-emerald-100 text-emerald-800 font-bold px-3 py-1 rounded-full border border-emerald-200">
                ✓ คาบไม่ชนกันทั้ง 2 ฝ่าย
              </span>
            </div>

            <!-- Requirement 1: Who teaches what for whom -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

              <!-- Box 1: ครู B สอนแทนครู A -->
              <div class="bg-blue-50/70 border border-blue-200 rounded-xl p-4">
                <div class="flex items-center gap-2 text-xs font-bold text-blue-900 mb-2">
                  <span class="w-6 h-6 rounded-full bg-blue-700 text-white flex items-center justify-center text-xs">1</span>
                  <span>ครู B (<strong>${tb.name}</strong>) ต้องไปสอนแทน ครู A:</span>
                </div>
                <div class="pl-8 space-y-1 text-xs">
                  <p class="font-bold text-slate-800 text-sm">วัน${dayA} คาบที่ ${periodA} (${timeA})</p>
                  <p class="text-blue-800">วิชา: <strong>${subjectA}</strong></p>
                  <p class="text-slate-600">ห้องเรียน: <strong>ม.${classroomA}</strong> ${roomA ? `(ห้อง ${roomA})` : ''}</p>
                  <p class="text-[11px] text-emerald-700 font-medium pt-1">✓ ตรวจสอบแล้ว: ครู ${tb.name} ว่างในคาบนี้</p>
                </div>
              </div>

              <!-- Box 2: ครู A สอนแทนครู B -->
              <div class="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                <div class="flex items-center gap-2 text-xs font-bold text-indigo-900 mb-2">
                  <span class="w-6 h-6 rounded-full bg-indigo-700 text-white flex items-center justify-center text-xs">2</span>
                  <span>ครู A (<strong>${teacherA.name}</strong>) ต้องไปสอนแทน ครู B:</span>
                </div>
                <div class="pl-8 space-y-1 text-xs">
                  <p class="font-bold text-slate-800 text-sm">วัน${sw.dayB} คาบที่ ${sw.periodB} (${sw.timeB})</p>
                  <p class="text-indigo-800">วิชา: <strong>${sw.subjectB}</strong></p>
                  <p class="text-slate-600">ห้องเรียน: <strong>ม.${classroomA}</strong> ${roomB ? `(ห้อง ${roomB})` : ''}</p>
                  <p class="text-[11px] text-emerald-700 font-medium pt-1">✓ ตรวจสอบแล้ว: ครู ${teacherA.name} ว่างในคาบนี้</p>
                </div>
              </div>

            </div>

            <!-- Two Message Boxes: 1. LINE ครู & 2. LINE นักเรียน -->
            <div class="mt-5 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">

              <!-- Message 1: LINE to Teacher -->
              <div class="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <span class="text-base">💬</span>
                      <span>1. ส่งทักแชทหา${targetReceiverName}:</span>
                    </div>
                    <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)" 
                            data-copy="${encodeURIComponent(teacherLineMessage)}"
                            class="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path>
                      </svg>
                      <span>คัดลอก (ส่งครู)</span>
                    </button>
                  </div>
                  <div class="bg-white p-2.5 rounded-lg border border-emerald-200/80 text-[11px] text-slate-800 font-sans whitespace-pre-wrap leading-relaxed select-all">
${teacherLineMessage}
                  </div>
                </div>
              </div>

              <!-- Message 2: LINE Announcement to Students (⭐️ รูปแบบตามที่กำหนด) -->
              <div class="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between mb-2">
                    <div class="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <span class="text-base">⭐️</span>
                      <span>2. ส่งแจ้ง นร. (กลุ่ม ม.${classroomA}):</span>
                    </div>
                    <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)" 
                            data-copy="${encodeURIComponent(studentLineMessage)}"
                            class="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path>
                      </svg>
                      <span>คัดลอก (แจ้ง นร.)</span>
                    </button>
                  </div>
                  <div class="bg-white p-2.5 rounded-lg border border-amber-200/80 text-[12px] font-medium text-slate-800 font-sans whitespace-pre-wrap leading-relaxed select-all">
${studentLineMessage}
                  </div>
                </div>
              </div>

            </div>

          </div>
        `;
      });
    });

    html += `</div>`;
  }

  html += `</div>`;
  container.innerHTML = html;

  container.querySelectorAll('button[data-copy]').forEach(btn => {
    btn.setAttribute('data-copy', decodeURIComponent(btn.getAttribute('data-copy')));
  });
}

// ==========================================
// 2. ให้คาบ (ให้สอนแทนเลยแต่ครูคนนั้นต้องคาบไม่ชนของตนเอง) + LINE ครู + LINE นักเรียน
// ==========================================
function renderGiveMode(teacherA, dayA, periodA, timeA, subjectA, classroomA, contentA) {
  const container = document.getElementById('matchingResultsContainer');

  const freeTeachers = teachers.filter(t => {
    if (t.id === teacherA.id) return false;
    return isPeriodFree(t, dayA, periodA);
  });

  const sameClassTeachers = [];
  const sameDeptTeachers = [];
  const otherTeachers = [];

  const sameClassMap = {};
  if (classroomA) {
    getTeachersByClassroom(classroomA).forEach(item => {
      sameClassMap[item.teacher.id] = item;
    });
  }

  freeTeachers.forEach(t => {
    if (sameClassMap[t.id]) {
      sameClassTeachers.push({ teacher: t, info: sameClassMap[t.id] });
    } else if (t.department === teacherA.department) {
      sameDeptTeachers.push(t);
    } else {
      otherTeachers.push(t);
    }
  });

  // Room location (safely checking contentA)
  const roomA = (contentA && contentA.split('\n')[2] ? contentA.split('\n')[2] : '').trim();
  const subNameA = getSubjectName(subjectA, teacherA.department);

  // Function to build line give message to teacher
  const buildGiveTeacherMessage = (targetName) => {
    return `สวัสดีครับ/ค่ะ${targetName}.... ${chatSenderName}จะขอรบกวนฝากสอนแทนหน่อยได้ไหมครับ/ค่ะ พอดี${chatSenderName}${chatReason}ในวัน${dayA} รายละเอียดดังนี้ครับ/ค่ะ

วัน${dayA}นี้ คาบที่ ${periodA} (${timeA})
รบกวน${targetName} ช่วยเข้าสอนแทน${chatSenderName} ในวิชา ${subjectA}${classroomA ? ' ห้อง ม.' + classroomA : ''}

${targetName}สะดวกไหมครับ/ค่ะ 🥹🙏🏻`;
  };

  // Function to build line announcement to students
  const buildGiveStudentMessage = (substituteShortName) => {
    return `⭐️ แจ้งคาบสอนแทน ม.${classroomA || 'ทุกคน'}

วัน${dayA} คาบที่ ${periodA}
เรียน${subNameA}กับครู${substituteShortName}${roomA ? ' ห้อง ' + roomA : ''} (เข้าสอนแทน)`;
  };

  let html = `
    <div class="space-y-4">
      <div class="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-xs bg-white/20 text-white px-2.5 py-0.5 rounded-full font-medium">
            คาบที่ต้องการให้สอนแทน
          </span>
          <h3 class="text-lg font-bold mt-1">
            วัน${dayA} คาบที่ ${periodA} (${timeA}) • วิชา ${subjectA}
          </h3>
          <p class="text-xs text-emerald-100">
            ครู A: <strong>${teacherA.name}</strong> • ${classroomA ? `ห้องเรียน: <strong>ม.${classroomA}</strong>` : ''}
          </p>
        </div>
        <div class="text-right">
          <span class="text-xs text-emerald-200 block">ครูที่คาบไม่ชน (ว่างในคาบนี้)</span>
          <span class="text-2xl font-bold text-amber-300">${freeTeachers.length}</span> <span class="text-xs text-emerald-100">ท่าน</span>
        </div>
      </div>

      <div class="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
        💡 <strong>เงื่อนไขการให้คาบ:</strong> ครูที่สอนแทนจะต้อง <strong>"คาบไม่ชนของตนเอง"</strong> (ไม่มีตารางสอนในวัน${dayA} คาบที่ ${periodA}) โดยไม่ต้องมีการสลับคาบคืน
      </div>
  `;

  // Group 1: Same Classroom
  if (sameClassTeachers.length > 0) {
    html += `
      <div class="bg-white border-2 border-indigo-200 rounded-2xl p-4 shadow-sm">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100 mb-3">
          <h4 class="font-bold text-slate-800 text-sm flex items-center gap-1.5">
            <span class="text-indigo-600">⭐</span>
            <span>ครูที่สอนห้อง ม.${classroomA} เหมือนกัน และคาบไม่ชน (${sameClassTeachers.length} ท่าน)</span>
          </h4>
          <span class="text-xs text-indigo-700 font-semibold bg-indigo-50 px-2 py-0.5 rounded-full">แนะนำที่สุด (รู้จักนักเรียน)</span>
        </div>
        <div class="space-y-3">
          ${sameClassTeachers.map(item => {
            const bShort = getShortName(item.teacher.name);
            const targetReceiver = `${chatReceiverTitle}${bShort}`;
            const msgTeacher = buildGiveTeacherMessage(targetReceiver);
            const msgStudent = buildGiveStudentMessage(bShort);
            return `
              <div class="p-4 bg-indigo-50/60 border border-indigo-100 rounded-xl">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <span class="font-bold text-slate-800 text-sm">[${item.teacher.id}] ${item.teacher.name}</span>
                    <span class="text-xs text-slate-500 ml-1">(${item.teacher.department} • สอนห้อง ม.${classroomA} ${item.info.periods.length} คาบ)</span>
                  </div>
                  <span class="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                    ✓ คาบไม่ชน (ว่างวัน${dayA} คาบ ${periodA})
                  </span>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3 pt-2 border-t border-indigo-100">
                  <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                          data-copy="${encodeURIComponent(msgTeacher)}"
                          class="py-2 px-3 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
                    <span>💬 คัดลอกข้อความทักหา${targetReceiver}</span>
                  </button>
                  <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                          data-copy="${encodeURIComponent(msgStudent)}"
                          class="py-2 px-3 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
                    <span>⭐️ คัดลอกข้อความแจ้ง นร. (ม.${classroomA})</span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // Group 2: Same Department
  if (sameDeptTeachers.length > 0) {
    html += `
      <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div class="flex items-center justify-between pb-2 border-b border-slate-100 mb-3">
          <h4 class="font-bold text-slate-800 text-sm flex items-center gap-1.5">
            <span class="text-blue-600">👥</span>
            <span>ครูกลุ่มสาระฯ เดียวกัน (${teacherA.department}) ที่คาบไม่ชน (${sameDeptTeachers.length} ท่าน)</span>
          </h4>
          <span class="text-xs text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded-full">ตรงสายวิชา</span>
        </div>
        <div class="space-y-3 max-h-80 overflow-y-auto pr-1">
          ${sameDeptTeachers.map(t => {
            const bShort = getShortName(t.name);
            const targetReceiver = `${chatReceiverTitle}${bShort}`;
            const msgTeacher = buildGiveTeacherMessage(targetReceiver);
            const msgStudent = buildGiveStudentMessage(bShort);
            return `
              <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <div class="flex items-center justify-between mb-2">
                  <span class="font-bold text-slate-800">[${t.id}] ${t.name}</span>
                  <span class="text-[11px] text-emerald-700 font-medium">✓ คาบไม่ชน</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
                  <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                          data-copy="${encodeURIComponent(msgTeacher)}"
                          class="py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 shadow-sm">
                    <span>💬 คัดลอกข้อความทักหาครู</span>
                  </button>
                  <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                          data-copy="${encodeURIComponent(msgStudent)}"
                          class="py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1 shadow-sm">
                    <span>⭐️ คัดลอกข้อความแจ้ง นร.</span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // Group 3: All other free teachers
  if (otherTeachers.length > 0) {
    html += `
      <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <details class="text-xs">
          <summary class="cursor-pointer font-bold text-slate-700 hover:text-slate-900 py-1 flex items-center justify-between">
            <span>ครูท่านอื่นในโรงเรียนที่คาบไม่ชน (${otherTeachers.length} ท่าน)</span>
            <span class="text-slate-400 font-normal">คลิกเพื่อเปิดดูรายชื่อทั้งหมด</span>
          </summary>
          <div class="space-y-2 mt-3 max-h-72 overflow-y-auto pr-1">
            ${otherTeachers.map(t => {
              const bShort = getShortName(t.name);
              const targetReceiver = `${chatReceiverTitle}${bShort}`;
              const msgTeacher = buildGiveTeacherMessage(targetReceiver);
              const msgStudent = buildGiveStudentMessage(bShort);
              return `
                <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="font-semibold text-slate-800">[${t.id}] ${t.name}</span>
                    <span class="text-[10px] text-slate-500 ml-1">(${t.department})</span>
                    <span class="text-[10px] text-emerald-700 font-medium ml-2">✓ คาบไม่ชน</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                            data-copy="${encodeURIComponent(msgTeacher)}"
                            class="py-1 px-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[11px] font-medium transition">
                      💬 ทักหาครู
                    </button>
                    <button type="button" onclick="copyTextToClipboard(this.getAttribute('data-copy'), this)"
                            data-copy="${encodeURIComponent(msgStudent)}"
                            class="py-1 px-2.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded text-[11px] font-medium transition">
                      ⭐️ แจ้ง นร.
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </details>
      </div>
    `;
  }

  html += `</div>`;
  container.innerHTML = html;

  container.querySelectorAll('button[data-copy]').forEach(btn => {
    btn.setAttribute('data-copy', decodeURIComponent(btn.getAttribute('data-copy')));
  });
}

// ==========================================
// Timetable Viewers (ดูตารางครู & ดูตารางห้อง)
// ==========================================
function populateTimetableViewers() {
  const vDept = document.getElementById('viewDeptSelect');
  const vTeacher = document.getElementById('viewTeacherSelect');
  if (vDept && vTeacher) {
    const depts = [...new Set(teachers.map(t => t.department))].sort();
    vDept.innerHTML = '<option value="ALL">-- ทุกกลุ่มสาระฯ --</option>';
    depts.forEach(d => vDept.innerHTML += `<option value="${d}">${d}</option>`);

    const updateTeacherList = () => {
      const d = vDept.value;
      vTeacher.innerHTML = '';
      teachers.filter(t => d === 'ALL' || t.department === d).forEach(t => {
        vTeacher.innerHTML += `<option value="${t.id}">[${t.id}] ${t.name} (${t.periods} คาบ)</option>`;
      });
      renderSingleTeacherTimetable();
    };

    vDept.addEventListener('change', updateTeacherList);
    vTeacher.addEventListener('change', renderSingleTeacherTimetable);
    updateTeacherList();
  }

  const classSelect = document.getElementById('viewClassroomSelect');
  if (classSelect) {
    const classesSet = new Set();
    teachers.forEach(t => {
      DAYS.forEach(d => {
        (t.schedule[d] || []).forEach(c => {
          const cls = extractClassroom(c);
          if (cls) classesSet.add(cls);
        });
      });
    });
    const sorted = Array.from(classesSet).sort((a, b) => {
      const na = parseInt(a), nb = parseInt(b);
      if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
      return a.localeCompare(b, 'th');
    });

    classSelect.innerHTML = '<option value="">-- เลือกห้องเรียน (เช่น 1/1, 5/2, 6/4) --</option>';
    sorted.forEach(c => classSelect.innerHTML += `<option value="${c}">ชั้นมัธยมศึกษาปีที่ ${c}</option>`);
    classSelect.addEventListener('change', renderSingleClassroomTimetable);
  }
}

function renderSingleTeacherTimetable() {
  const teacherId = document.getElementById('viewTeacherSelect')?.value;
  const container = document.getElementById('teacherTimetableDisplay');
  if (!container) return;

  const teacher = getTeacherById(teacherId);
  if (!teacher) {
    container.innerHTML = '';
    return;
  }

  let html = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      <div class="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 class="font-bold text-slate-800 text-base">[${teacher.id}] ${teacher.name}</h3>
          <p class="text-xs text-slate-500">${teacher.department} • ภาระสอนรวม ${teacher.periods} คาบ/สัปดาห์</p>
        </div>
        <button onclick="setTeacherAFromView('${teacher.id}')" class="px-3 py-1.5 bg-blue-800 hover:bg-blue-900 text-white rounded-lg text-xs font-semibold transition">
          ใช้ครูท่านนี้เป็นครู A เพื่อแลก/ให้คาบ
        </button>
      </div>

      <div class="overflow-x-auto p-2">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-slate-100 text-slate-600 font-semibold text-center">
              <th class="p-2 border border-slate-200 w-16">วัน / คาบ</th>
              ${PERIOD_TIMES.map((time, idx) => `
                <th class="p-2 border border-slate-200 min-w-[85px]">
                  <div>คาบ ${idx}</div>
                  <div class="text-[10px] text-slate-400 font-normal">${time}</div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
  `;

  DAYS.forEach(day => {
    html += `
      <tr>
        <td class="p-2 text-center font-bold bg-slate-50 border border-slate-200 text-slate-700">${day}</td>
    `;
    for (let p = 0; p < 10; p++) {
      const cell = teacher.schedule[day][p] || '';
      const isFree = !cell || cell.trim() === '';
      const isHomeroom = p === 0;

      let cellClass = 'bg-white text-slate-800';
      if (isHomeroom) cellClass = 'bg-amber-50/50 text-amber-900';
      else if (isFree) cellClass = 'bg-slate-50/40 text-slate-300 text-center';
      else cellClass = 'bg-blue-50/60 text-blue-900 font-medium';

      html += `
        <td class="p-2 border border-slate-200 align-top ${cellClass}">
          ${isFree ? '<span class="text-[11px]">-</span>' : `
            <div class="leading-tight text-center">
              ${cell.split('\n').map((line, li) => `
                <div class="${li === 0 ? 'font-bold' : li === 1 ? 'text-[11px] text-emerald-700 font-semibold' : 'text-[10px] text-slate-400'}">${line}</div>
              `).join('')}
            </div>
          `}
        </td>
      `;
    }
    html += `</tr>`;
  });

  html += `
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.innerHTML = html;
}

function setTeacherAFromView(id) {
  switchMainTab('matcher');
  const select = document.getElementById('teacherASelect');
  if (select) {
    select.value = id;
    selectedTeacherAId = id;
    selectedTeacherBId = '';
    const teacherA = getTeacherById(id);
    autoSelectFirstPeriod(teacherA);
    populatePeriodADropdown();
    renderTeacherATimetableInteractive();
    updateMatchingResults();
  }
}

function renderSingleClassroomTimetable() {
  const classroom = document.getElementById('viewClassroomSelect')?.value;
  const container = document.getElementById('classroomTimetableDisplay');
  if (!container) return;

  if (!classroom) {
    container.innerHTML = '<div class="p-8 text-center text-slate-400">กรุณาเลือกห้องเรียนเพื่อดูตาราง</div>';
    return;
  }

  const classSchedule = {};
  DAYS.forEach(d => {
    classSchedule[d] = Array(10).fill(null);
  });

  teachers.forEach(t => {
    DAYS.forEach(d => {
      (t.schedule[d] || []).forEach((cell, pIdx) => {
        if (cell && extractClassroom(cell) === classroom) {
          classSchedule[d][pIdx] = { teacher: t, content: cell };
        }
      });
    });
  });

  let html = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      <div class="p-4 bg-slate-50 border-b border-slate-200">
        <h3 class="font-bold text-slate-800 text-base">ตารางเรียน ชั้นมัธยมศึกษาปีที่ ${classroom}</h3>
        <p class="text-xs text-slate-500">โรงเรียนพระโขนงพิทยาลัย ภาคเรียนที่ 2 ปีการศึกษา 2569</p>
      </div>

      <div class="overflow-x-auto p-2">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-slate-100 text-slate-600 font-semibold text-center">
              <th class="p-2 border border-slate-200 w-16">วัน / คาบ</th>
              ${PERIOD_TIMES.map((time, idx) => `
                <th class="p-2 border border-slate-200 min-w-[85px]">
                  <div>คาบ ${idx}</div>
                  <div class="text-[10px] text-slate-400 font-normal">${time}</div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
  `;

  DAYS.forEach(day => {
    html += `
      <tr>
        <td class="p-2 text-center font-bold bg-slate-50 border border-slate-200 text-slate-700">${day}</td>
    `;
    for (let p = 0; p < 10; p++) {
      const item = classSchedule[day][p];
      if (item) {
        html += `
          <td class="p-2 border border-slate-200 align-top bg-blue-50/70 text-center">
            <div class="font-bold text-blue-900">${item.content.split('\n')[0]}</div>
            <div class="text-[11px] text-slate-600">${item.teacher.name}</div>
            <div class="text-[10px] text-slate-400">${item.content.split('\n')[2] || ''}</div>
          </td>
        `;
      } else {
        html += `
          <td class="p-2 border border-slate-200 align-top text-center text-slate-300">
            ${p === 0 ? 'โฮมรูม' : '-'}
          </td>
        `;
      }
    }
    html += `</tr>`;
  });

  html += `
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.innerHTML = html;
}
