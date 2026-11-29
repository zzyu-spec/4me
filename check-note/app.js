const byId = id => document.getElementById(id);
const guestKey = 'check-note-v1';
let key = guestKey;
const emptyData = () => ({ lists: [{ id: 'general', name: '기본 목록' }], tasks: [] });
let data = emptyData();
let selected = null;
let filter = 'all';
let editing = null;
const editor = byId('editor');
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
  filter = 'all';
  render();
  if (id) document.querySelector('[aria-current=true]')?.focus();
}

function taskRow(task) {
  const row = element('li');
  const label = element('label');
  const check = element('input');
  check.type = 'checkbox';
  check.checked = task.done;
  check.addEventListener('change', () => {
    task.done = check.checked;
    save();
    document.getElementById('task-' + task.id)?.focus();
  });
  check.id = 'task-' + task.id;
  label.append(check, element('span', '', task.name));
  row.append(label);
  if (!selected) row.append(element('span', 'task-list', data.lists.find(list => list.id === task.listId)?.name ?? ''));
  const edit = action('수정', 'row-action', () => openEditor('task', task));
  const remove = action('삭제', 'row-action', () => {
    if (!confirm('이 항목을 삭제할까요?')) return;
    data.tasks = data.tasks.filter(item => item.id !== task.id);
    save();
    byId('add-task').focus();
  });
  edit.setAttribute('aria-label', task.name + ' 수정');
  remove.setAttribute('aria-label', task.name + ' 삭제');
  row.append(edit, remove);
  return row;
}

function render() {
  byId('all').setAttribute('aria-current', String(!selected));
  byId('total').textContent = data.tasks.length;
  byId('lists').replaceChildren(...data.lists.map(list => {
    const button = action('', 'nav-button', () => selectList(list.id));
    const dot = element('span', 'dot');
    dot.setAttribute('aria-hidden', 'true');
    button.append(dot, element('span', '', list.name), element('b', '', data.tasks.filter(task => task.listId === list.id).length));
    button.setAttribute('aria-current', String(selected === list.id));
    return button;
  }));
  const items = data.tasks.filter(task => !selected || task.listId === selected);
  const done = items.filter(task => task.done).length;
  const percent = items.length ? Math.round(done / items.length * 100) : 0;
  byId('heading').textContent = data.lists.find(list => list.id === selected)?.name ?? '전체 항목';
  byId('summary').textContent = '전체 ' + items.length + '개 중 ' + done + '개 완료';
  byId('percent').textContent = percent + '%';
  byId('progress').value = percent;
  for (const button of byId('filters').children) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  }
  const visible = items.filter(task => filter === 'all' || task.done === (filter === 'done'));
  byId('tasks').replaceChildren(...visible.map(taskRow));
  byId('empty').hidden = visible.length > 0;
  byId('empty').textContent = {
    all: '아직 항목이 없어요. 할 일을 하나 추가해 보세요.',
    open: '미완료 항목이 없어요.',
    done: '완료한 항목이 없어요.'
  }[filter];
}

function openEditor(kind, task = null) {
  editing = { kind, task };
  byId('dialog-title').textContent = kind === 'list' ? '새 목록' : task ? '항목 수정' : '항목 추가';
  byId('name').value = task?.name ?? '';
  byId('name').placeholder = kind === 'list' ? '예: 여행 준비' : '예: 준비물 확인하기';
  byId('name').setCustomValidity('');
  byId('category-field').hidden = kind === 'list';
  byId('category').replaceChildren(...data.lists.map(list => new Option(list.name, list.id)));
  byId('category').value = task?.listId ?? selected ?? data.lists[0].id;
  editor.showModal();
  byId('name').focus();
}

byId('editor-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = byId('name').value.trim();
  if (!name) {
    byId('name').setCustomValidity('이름을 입력해 주세요.');
    byId('name').reportValidity();
    return;
  }
  if (editing.kind === 'list') {
    const id = crypto.randomUUID();
    data.lists.push({ id, name });
    selected = id;
  } else {
    const listId = byId('category').value;
    if (editing.task) Object.assign(editing.task, { name, listId });
    else data.tasks.push({ id: crypto.randomUUID(), name, listId, done: false });
    if (selected) selected = listId;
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
byId('add-task').addEventListener('click', () => openEditor('task'));
byId('filters').addEventListener('click', event => {
  if (!event.target.dataset.filter) return;
  filter = event.target.dataset.filter;
  render();
});
byId('date').textContent = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
}).format(new Date());
render();
