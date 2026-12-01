const byId = id => document.getElementById(id);
const guestKey = 'check-note-v1';
let key = guestKey;
const emptyData = () => ({ lists: [{ id: 'general', name: '미분류' }], tasks: [] });
let data = emptyData();
let selected = null;
let filter = 'all';
let editing = null;
const listName = list => list.id === 'general' && list.name === '기본 목록' ? '미분류' : list.name;
const editor = byId('editor');

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return year + '-' + month + '-' + String(date.getDate()).padStart(2, '0');
}

function dateFromKey(key) {
  return new Date(key + 'T00:00:00');
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function bounds(key, period) {
  const date = dateFromKey(key);
  if (period === 'week') {
    const monday = addDays(date, -((date.getDay() + 6) % 7));
    return [dateKey(monday), dateKey(addDays(monday, 6))];
  }
  if (period === 'month') {
    return [dateKey(new Date(date.getFullYear(), date.getMonth(), 1)),
      dateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0))];
  }
  return [key, key];
}

const today = () => dateKey(new Date());
let dateSelected = today();
let calendarMonth = dateSelected.slice(0, 7);
let view = 'day';

function inRange(task, start, end) {
  if (task.deadline && task.deadline >= start && task.deadline <= end) return true;
  if (!task.date) return false;
  const [first, last] = bounds(task.date, task.period);
  return first <= end && last >= start;
}

function renderCalendar() {
  const first = dateFromKey(calendarMonth + '-01');
  byId('calendar-month').textContent = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long' }).format(first);
  const cells = ['월', '화', '수', '목', '금', '토', '일'].map(day => element('span', 'weekday', day));
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  for (let index = 0; index < offset; index++) cells.push(element('span'));
  const [start, end] = bounds(dateSelected, view);
  const pending = data.tasks.filter(task => !task.done && (!selected || task.listId === selected));
  for (let day = 1; day <= count; day++) {
    const date = addDays(first, day - 1);
    const key = dateKey(date);
    const button = action(day, 'calendar-day', () => {
      dateSelected = key;
      if ((view === 'undated' || view === 'deadline')) view = 'day';
      render();
      byId('calendar-days').querySelector('[data-date="' + key + '"]').focus();
    });
    button.dataset.date = key;
    button.setAttribute('aria-label', new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(date));
    button.setAttribute('aria-pressed', String(view !== 'undated' && view !== 'deadline' && key === dateSelected));
    if (key === today()) button.setAttribute('aria-current', 'date');
    if (view !== 'undated' && view !== 'deadline' && key >= start && key <= end) button.classList.add('in-range');
    if (pending.some(task => inRange(task, key, key))) button.classList.add('has-tasks');
    cells.push(button);
  }
  byId('calendar-days').replaceChildren(...cells);
}

function changeMonth(direction) {
  const date = dateFromKey(calendarMonth + '-01');
  const target = new Date(date.getFullYear(), date.getMonth() + direction, 1);
  dateSelected = dateKey(target);
  calendarMonth = dateSelected.slice(0, 7);
  if ((view === 'undated' || view === 'deadline')) view = 'day';
  render();
}

try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) data = saved;
} catch {
  byId('save-status').textContent = '저장된 목록을 불러오지 못했습니다.';
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    byId('save-status').textContent = '';
  } catch {
    byId('save-status').textContent = '브라우저에 저장할 수 없습니다. 페이지를 닫으면 변경 사항이 사라질 수 있습니다.';
  }
  render();
  window.dispatchEvent(new Event('checknote-change'));
}

window.checkNote = {
  useAccount(uid) {
    key = uid ? guestKey + ':' + uid : guestKey;
    try { data = JSON.parse(localStorage.getItem(key)) ?? emptyData(); }
    catch { data = emptyData(); }
    if (editor.open) editor.close();
    selected = null;
    filter = 'all';
    render();
  },
  snapshot: () => JSON.stringify(data),
  replace(payload) {
    data = JSON.parse(payload);
    selected = null;
    filter = 'all';
    save();
  }
};

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function action(label, className, handler) {
  const button = element('button', className, label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function selectList(id) {
  selected = id;
  render();
  if (id) byId('lists').querySelector('[aria-pressed=true]')?.focus();
}

function taskRow(task) {
  const row = element('li');

  const check = element('input');
  check.type = 'checkbox';
  check.checked = task.done;
  check.addEventListener('change', () => {
    task.done = check.checked;
    save();
    document.getElementById('task-' + task.id)?.focus();
  });
  check.id = 'task-' + task.id;
  check.setAttribute('aria-label', task.name + ' 완료');
  const detail = action(task.name, 'task-detail', () => openEditor('task', task));
  if (task.done) detail.classList.add('is-done');
  const meta = element('span', 'task-meta');
  const category = data.lists.find(list => list.id === task.listId);
  if (!selected && category && category.id !== 'general') meta.append(element('span', 'task-list', listName(category)));
  if (task.deadline) {
    const late = !task.done && task.deadline < today();
    const text = task.deadline.slice(5).replace('-', '.') + (late ? ' 마감 지남' : ' 마감');
    meta.append(element('span', late ? 'task-deadline overdue' : 'task-deadline', text));
  }
  row.append(check, detail);
  if (meta.childElementCount) row.append(meta);
  return row;
}

function render() {
  byId('all').setAttribute('aria-pressed', String(!selected));
  const active = data.lists.find(list => list.id === selected);
  byId('edit-list').hidden = !active || active.id === 'general';
  byId('lists').replaceChildren(...data.lists.map(list => {
    const button = action(listName(list), 'category-chip', () => selectList(list.id));
    button.setAttribute('aria-pressed', String(selected === list.id));
    return button;
  }));
  renderCalendar();
  for (const button of byId('period-tabs').children) {
    button.setAttribute('aria-pressed', String(button.dataset.period === view));
    if (button.dataset.period === 'undated') {
      const count = data.tasks.filter(task => !task.date && !task.deadline && (!selected || task.listId === selected)).length;
      button.textContent = count ? '날짜 없음 · ' + count : '날짜 없음';
    }
  }
  const [start, end] = bounds(dateSelected, view);
  const items = data.tasks.filter(task => {
    if (selected && task.listId !== selected) return false;
    if (view === 'deadline') return Boolean(task.deadline);
    return view === 'undated' ? !task.date && !task.deadline : inRange(task, start, end);
  });
  if (view === 'deadline') items.sort((a, b) => Number(a.done) - Number(b.done) || a.deadline.localeCompare(b.deadline));
  const done = items.filter(task => task.done).length;
  byId('summary').textContent = items.length ? done + '/' + items.length + ' 완료' : '';
  for (const button of byId('filters').children) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
  const visible = items.filter(task => filter === 'all' || task.done === (filter === 'done'));
  byId('tasks').replaceChildren(...visible.map(taskRow));
  byId('empty').hidden = visible.length > 0;
  byId('empty').textContent = {
    all: { day: '이 날짜에 할 일이 없어요.', deadline: '마감일이 지정된 할 일이 없어요.', undated: '날짜가 없는 할 일이 없어요.' }[view] ?? '이 기간에 할 일이 없어요.',
    open: '미완료 항목이 없어요.',
    done: '완료한 항목이 없어요.'
  }[filter];
}

function openEditor(kind, item = null) {
  const isList = kind === 'list';
  editing = { kind, item };
  byId('dialog-title').textContent = isList
    ? (item ? '카테고리 이름 변경' : '새 카테고리')
    : (item ? '할 일 수정' : '할 일 추가');
  byId('name').value = item?.name ?? '';
  byId('name').placeholder = isList ? '예: 집안일' : '예: 준비물 확인하기';
  byId('name').setCustomValidity('');
  byId('category-field').hidden = isList;
  byId('category').replaceChildren(...data.lists.map(list => new Option(listName(list), list.id)));
  byId('category').value = item?.listId ?? selected ?? data.lists[0].id;
  byId('schedule-fields').hidden = isList;
  byId('delete-task').hidden = isList || !item;
  byId('task-period').value = isList ? '' : (item ? (item.period ?? '') : (view === 'undated' || view === 'deadline' ? '' : view));
  byId('task-date').value = item?.date ?? dateSelected;
  byId('deadline').value = item?.deadline ?? '';
  updateDateField();
  editor.showModal();
  byId('name').focus();
}

function updateDateField() {
  const period = byId('task-period').value;
  byId('task-date-field').hidden = !period;
  byId('task-date').required = Boolean(period) && !byId('schedule-fields').hidden;
  byId('task-date-label').textContent = {
    day: '날짜', week: '해당 주의 날짜 (월~일)', month: '해당 달의 날짜'
  }[period] ?? '날짜';
}

function showTaskPeriod(task) {
  if (view === 'deadline' && task.deadline) return;
  view = task.period || (task.deadline ? 'day' : 'undated');
  if (task.date || task.deadline) {
    dateSelected = task.date || task.deadline;
    calendarMonth = dateSelected.slice(0, 7);
  }
}

byId('task-period').addEventListener('change', updateDateField);
byId('delete-task').addEventListener('click', () => {
  if (!confirm('이 할 일을 삭제할까요?')) return;
  data.tasks = data.tasks.filter(task => task.id !== editing.item.id);
  editor.close();
  save();
  byId('add-task').focus();
});

byId('editor-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = byId('name').value.trim();
  if (!name) {
    byId('name').setCustomValidity('이름을 입력해 주세요.');
    byId('name').reportValidity();
    return;
  }
  if (editing.kind === 'list') {
    if (data.lists.some(list => list !== editing.item && listName(list).toLowerCase() === name.toLowerCase())) {
      byId('name').setCustomValidity('이미 있는 카테고리 이름이에요.');
      byId('name').reportValidity();
      return;
    }
    if (editing.item) {
      editing.item.name = name;
    } else {
      const id = crypto.randomUUID();
      data.lists.push({ id, name });
      selected = id;
    }
  } else {
    const listId = byId('category').value;
    const period = byId('task-period').value;
    const date = period ? byId('task-date').value : '';
    const deadline = byId('deadline').value;
    const fields = { name, listId, period, date, deadline };
    if (editing.item) Object.assign(editing.item, fields);
    else data.tasks.push({ id: crypto.randomUUID(), ...fields, done: false });
    if (selected) selected = listId;
    showTaskPeriod(fields);
  }
  filter = 'all';
  editor.close();
  save();
  byId('add-task').focus();
});
byId('name').addEventListener('input', () => byId('name').setCustomValidity(''));
byId('cancel').addEventListener('click', () => editor.close());
byId('all').addEventListener('click', () => selectList(null));
byId('new-list').addEventListener('click', () => openEditor('list'));
byId('edit-list').addEventListener('click', () => openEditor('list', data.lists.find(list => list.id === selected)));
byId('add-task').addEventListener('click', () => openEditor('task'));
byId('previous-month').addEventListener('click', () => changeMonth(-1));
byId('next-month').addEventListener('click', () => changeMonth(1));
byId('calendar-today').addEventListener('click', () => {
  view = 'day';
  dateSelected = today();
  calendarMonth = dateSelected.slice(0, 7);
  render();
});
byId('period-tabs').addEventListener('click', event => {
  if (!event.target.dataset.period) return;
  view = event.target.dataset.period;
  render();
});
byId('filters').addEventListener('click', event => {
  if (!event.target.dataset.filter) return;
  filter = event.target.dataset.filter;
  render();
});
byId('date').textContent = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
}).format(new Date());
render();
