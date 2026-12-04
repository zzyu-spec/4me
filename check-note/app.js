const byId = id => document.getElementById(id);
const guestKey = 'check-note-v1';
const emptyData = () => ({ lists: [{ id: 'general', name: '미분류' }], tasks: [] });
const newId = () => crypto.randomUUID();
let key = guestKey;
let data = emptyData();
let section = 'all';
let listId = null;
let query = '';
let sort = 'manual';
let mobileDetail = false;
let dateFilterOpen = false;
let dateMode = 'day';
let filterDate = '';
let editorSession;
const editor = byId('editor');

const icons = {
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
  star: 'm12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.5l6.3-.9Z',
  archive: 'M5 8h14v12H5zM3 4h18v4H3zM10 12h4',
  folder: 'M3 6h7l2 2h9v11H3z',
  settings: 'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4',
  trash: 'M4 6h16m-14 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6',
  plus: 'M12 5v14M5 12h14',
  search: 'M20 20l-4.4-4.4M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  back: 'm14 6-6 6 6 6',
  pin: 'm9 4 7 0-1 6 3 3v1H6v-1l3-3V4m3 10v6',
  group: 'M3 5h18M3 10h10M3 15h18M3 20h10'
};

function node(tag, className = '', text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.55',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
  })) svg.setAttribute(key, value);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', icons[name]);
  if (name === 'more') path.setAttribute('stroke-width', '2.7');
  svg.append(path);
  return svg;
}

function button(label, handler, iconName, className = '', iconOnly = false) {
  const control = node('button', className);
  control.type = 'button';
  if (iconName) {
    control.classList.add(iconOnly ? 'icon-button' : 'icon-text');
    control.append(icon(iconName));
  }
  if (iconOnly) {
    control.setAttribute('aria-label', label);
    control.title = label;
  } else control.append(document.createTextNode(label));
  control.addEventListener('click', handler);
  return control;
}

function menu(label, controls) {
  const wrapper = node('details', 'menu');
  const trigger = node('summary', 'icon-button');
  trigger.setAttribute('aria-label', label);
  trigger.title = label;
  trigger.append(icon('more'));
  const popup = node('div', 'menu-popover');
  for (const [text, handler, style] of controls) {
    popup.append(button(text, () => {
      wrapper.open = false;
      trigger.focus();
      handler();
    }, null, style));
  }
  wrapper.append(trigger, popup);
  return wrapper;
}

const currentList = () => data.lists.find(list => list.id === listId);
const categories = () => data.categories ?? [];
const groups = list => list.groups ?? [];
const listTasks = list => data.tasks.filter(task => task.listId === list.id);
const listName = list => list.id === 'general' && list.name === '미분류' ? '기본 목록' : list.name;

function load() {
  try { data = JSON.parse(localStorage.getItem(key)) ?? emptyData(); }
  catch {
    data = emptyData();
    byId('save-status').textContent = '저장된 목록을 불러오지 못했어요.';
  }
}

function save(list) {
  if (list) list.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(key, JSON.stringify(data));
    byId('save-status').textContent = '';
  } catch {
    byId('save-status').textContent = '기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.';
  }
  render();
  window.dispatchEvent(new Event('checknote-change'));
}

window.checkNote = {
  useAccount(uid) {
    key = uid ? guestKey + ':' + uid : guestKey;
    byId('save-status').textContent = '';
    load();
    query = '';
    byId('search').value = '';
    listId = null;
    section = 'all';
    mobileDetail = false;
    dateFilterOpen = false;
    if (editor.open) editor.close();
    render();
  },
  snapshot: () => JSON.stringify(data),
  replace(payload) {
    if (editor.open) editor.close();
    data = JSON.parse(payload);
    save();
  }
};

function changeSection(value) {
  section = value;
  listId = null;
  mobileDetail = false;
  dateFilterOpen = false;
  query = '';
  byId('search').value = '';
  render();
  const active = document.querySelector('.sidebar [aria-current=true]');
  active?.focus();
}

function navButton(title, value, symbol) {
  const control = button(title, () => changeSection(value), symbol);
  if (section === value) control.setAttribute('aria-current', 'true');
  return control;
}

function renderNavigation() {
  byId('sidebar-nav').replaceChildren(
    navButton('전체 체크리스트', 'all', 'list'),
    navButton('즐겨찾기', 'favorites', 'star'),
    navButton('보관함', 'archive', 'archive')
  );
  byId('category-nav').replaceChildren(...categories().map(category =>
    navButton(category.name, 'category:' + category.id, 'folder')));
  byId('sidebar-bottom').replaceChildren(
    button('설정', () => byId('settings').showModal(), 'settings'),
    navButton('휴지통', 'trash', 'trash')
  );
}

function sectionLists() {
  const items = data.lists.filter(list => {
    if (section === 'trash') return list.trashed;
    if (list.trashed) return false;
    if (section === 'archive') return list.archived;
    if (list.archived) return false;
    if (section === 'favorites') return list.favorite;
    return section === 'all' || section === 'category:' + list.categoryId;
  });
  return items;
}

function favorite(list) {
  const control = button(list.favorite ? '즐겨찾기 해제' : '즐겨찾기 추가', () => {
    list.favorite = !list.favorite;
    save(list);
  }, 'star', 'favorite', true);
  control.setAttribute('aria-pressed', String(Boolean(list.favorite)));
  return control;
}

function openList(list) {
  if (listId !== list.id) dateFilterOpen = false;
  listId = list.id;
  mobileDetail = true;
  render();
  if (matchMedia('(max-width: 700px)').matches) window.scrollTo(0, 0);
  byId('detail-heading')?.focus();
}

function renderExplorer() {
  const category = categories().find(entry => section === 'category:' + entry.id);
  const title = category?.name ?? { all: '전체 체크리스트', favorites: '즐겨찾기', archive: '보관함', trash: '휴지통' }[section];
  if (!title) {
    section = 'all';
    return renderExplorer();
  }
  const heading = byId('explorer-title');
  heading.replaceChildren(document.createTextNode(title));
  if (category) heading.append(button('카테고리 이름 변경', () => editCategory(category), 'settings', 'category-edit', true));
  const results = sectionLists().filter(list => listName(list).toLocaleLowerCase().includes(query));
  results.sort((a, b) => {
    const pinned = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinned) return pinned;
    if (sort === 'title') return listName(a).localeCompare(listName(b), 'ko');
    if (sort === 'updated') return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    return 0;
  });
  if (!results.some(list => list.id === listId)) {
    listId = results[0]?.id ?? null;
    mobileDetail = false;
    dateFilterOpen = false;
  }
  byId('list-count').textContent = results.length + '개';
  byId('new-list').hidden = section === 'archive' || section === 'trash';
  const entries = results.map(list => {
    const row = node('li', 'list-entry');
    const items = listTasks(list);
    const open = button('', () => openList(list), null, 'list-open');
    open.append(icon(list.pinned ? 'pin' : 'list'), node('strong', '', listName(list)),
      node('small', '', items.filter(task => task.done).length + '/' + items.length + ' 완료'));
    if (list.id === listId) {
      row.classList.add('selected');
      open.setAttribute('aria-current', 'true');
    }
    open.dataset.listId = list.id;
    row.append(open);
    if (!list.trashed) row.append(favorite(list));
    return row;
  });
  byId('lists').replaceChildren(...entries);
  byId('list-empty').hidden = Boolean(results.length);
  byId('list-empty').textContent = query ? '검색 결과가 없어요.' : '아직 리스트가 없어요.';
}

function moveIn(collection, entry, peers, direction) {
  const peer = peers[peers.indexOf(entry) + direction];
  if (!peer) return;
  const from = collection.indexOf(entry);
  const to = collection.indexOf(peer);
  [collection[from], collection[to]] = [collection[to], collection[from]];
}

function duplicate(list) {
  const copy = {
    ...structuredClone(list), id: newId(), name: listName(list) + ' (복제)',
    pinned: false, favorite: false, archived: false, trashed: false
  };
  if (copy.name.length > 100) copy.name = listName(list).slice(0, 95) + ' (복제)';
  const copies = listTasks(list).map(task => ({ ...structuredClone(task), id: newId(), listId: copy.id }));
  data.lists.splice(data.lists.indexOf(list) + 1, 0, copy);
  data.tasks.push(...copies);
  if (snapshotBytes() > 730000 && copies.some(task => task.photo)) {
    data.lists.splice(data.lists.indexOf(copy), 1);
    data.tasks.splice(data.tasks.length - copies.length, copies.length);
    alert('사진이 포함된 복제본을 계정에 저장할 공간이 부족해요. 사진을 정리한 후 다시 시도해 주세요.');
    return;
  }
  section = copy.categoryId ? 'category:' + copy.categoryId : 'all';
  query = '';
  byId('search').value = '';
  save(copy);
  openList(copy);
}

function restoreList(list) {
  if (list.trashed) list.trashed = false;
  else list.archived = false;
  save(list);
}

function listMenu(list, items) {
  if (list.trashed) return menu('리스트 더보기', [
    ['복원', () => restoreList(list)],
    ['영구 삭제', () => {
      if (!confirm('이 리스트와 모든 항목을 영구 삭제할까요?')) return;
      data.lists = data.lists.filter(entry => entry.id !== list.id);
      data.tasks = data.tasks.filter(task => task.listId !== list.id);
      save();
    }, 'danger']
  ]);
  const peers = sectionLists().filter(entry => Boolean(entry.pinned) === Boolean(list.pinned));
  const movement = direction => {
    sort = 'manual';
    byId('sort').value = sort;
    moveIn(data.lists, list, peers, direction);
    save(list);
  };
  const controls = [
    ['리스트 수정', () => editList(list)],
    ['리스트 복제', () => duplicate(list)],
    [list.pinned ? '상단 고정 해제' : '상단 고정', () => { list.pinned = !list.pinned; save(list); }],
    [dateFilterOpen ? '날짜 필터 닫기' : '날짜로 필터', () => {
      dateFilterOpen = !dateFilterOpen;
      if (!filterDate) filterDate = dateKey(new Date());
      renderDetail();
      byId('date-filter-mode')?.focus();
    }]
  ];
  if (peers.indexOf(list) > 0) controls.push(['리스트 위로', () => movement(-1)]);
  if (peers.indexOf(list) < peers.length - 1) controls.push(['리스트 아래로', () => movement(1)]);
  if (items.length) controls.push(
    ['모두 체크', () => { for (const item of items) item.done = true; save(list); }],
    ['체크 초기화', () => { for (const item of items) item.done = false; save(list); }]
  );
  controls.push(
    [list.archived ? '보관함에서 복원' : '보관함으로 이동', () => { list.archived = !list.archived; save(list); }],
    ['휴지통으로 이동', () => { list.trashed = true; save(list); }, 'danger']
  );
  return menu('리스트 더보기', controls);
}

function itemRow(task, list, peers) {
  const row = node('li', task.done ? 'item done' : 'item');
  const check = node('input');
  check.type = 'checkbox';
  check.checked = Boolean(task.done);
  check.disabled = Boolean(list.trashed);
  check.id = 'item-' + task.id;
  check.setAttribute('aria-label', task.name + ' 완료');
  check.addEventListener('change', () => {
    task.done = check.checked;
    save(list);
    (byId(check.id) ?? byId('hide-completed'))?.focus();
  });
  const title = button(task.name, () => editItem(list, task), null, 'item-title');
  row.append(check, title);
  if (!list.trashed) {
    const controls = [['항목 수정', () => editItem(list, task)]];
    const index = peers.indexOf(task);
    if (index > 0 && !(dateFilterOpen && dateMode === 'deadline')) controls.push(['위로 이동', () => { moveIn(data.tasks, task, peers, -1); save(list); }]);
    if (index < peers.length - 1 && !(dateFilterOpen && dateMode === 'deadline')) controls.push(['아래로 이동', () => { moveIn(data.tasks, task, peers, 1); save(list); }]);
    controls.push(['항목 삭제', () => {
      if (!confirm('이 항목을 삭제할까요?')) return;
      data.tasks = data.tasks.filter(entry => entry !== task);
      save(list);
    }, 'danger']);
    row.append(menu(task.name + ' 메뉴', controls));
  }
  return row;
}

function groupRows(list, items, group) {
  const section = node('section', group ? 'group' : '');
  if (group) {
    const heading = node('div', 'group-head');
    heading.append(node('h3', '', group.name));
    if (!list.trashed) heading.append(button(group.name + ' 수정', () => editGroup(list, group), 'settings', '', true));
    section.append(heading);
  }
  const rows = node('ul', 'items');
  const filtered = items.filter(task => !list.hideDone || !task.done);
  rows.append(...filtered.map(task => itemRow(task, list, filtered)));
  section.append(rows);
  return section;
}

function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

function dateRange(key, mode) {
  const date = new Date(key + 'T00:00:00');
  const year = date.getFullYear();
  const month = date.getMonth();
  if (mode === 'month') return [dateKey(new Date(year, month, 1)), dateKey(new Date(year, month + 1, 0))];
  if (mode === 'week') {
    const monday = date.getDate() - (date.getDay() + 6) % 7;
    return [dateKey(new Date(year, month, monday)), dateKey(new Date(year, month, monday + 6))];
  }
  return [key, key];
}

function matchesDate(task) {
  if (dateMode === 'undated') return !task.date && !task.deadline;
  if (dateMode === 'deadline') return Boolean(task.deadline);
  const [start, end] = dateRange(filterDate, dateMode);
  if (task.deadline && task.deadline >= start && task.deadline <= end) return true;
  if (!task.date) return false;
  const [first, last] = dateRange(task.date, task.period);
  return first <= end && last >= start;
}

function dateFilterControls() {
  const row = node('div', 'detail-actions date-filter');
  const mode = select('dateMode', [['day','일별'], ['week','주간'], ['month','월간'],
    ['deadline','마감일 있음'], ['undated','날짜 없음']], dateMode);
  mode.id = 'date-filter-mode';
  mode.setAttribute('aria-label', '날짜 필터 유형');
  mode.addEventListener('change', () => { dateMode = mode.value; renderDetail(); byId(mode.id).focus(); });
  row.append(mode);
  if (['day', 'week', 'month'].includes(dateMode)) {
    const date = input('filterDate', filterDate, 'date');
    date.id = 'date-filter-value';
    date.setAttribute('aria-label', '조회 기준 날짜');
    date.addEventListener('change', () => {
      if (date.value) filterDate = date.value;
      renderDetail();
      byId(date.id)?.focus();
    });
    row.append(date);
  }
  row.append(button('필터 해제', () => { dateFilterOpen = false; renderDetail(); }));
  return row;
}

function renderDetail() {
  const detail = byId('detail');
  const list = currentList();
  byId('workspace').classList.toggle('detail-open', mobileDetail && Boolean(list));
  if (!list) {
    detail.replaceChildren(node('p', 'empty', '리스트를 선택하면 항목을 볼 수 있어요.'));
    return;
  }
  const back = button('리스트 목록', () => {
    mobileDetail = false;
    render();
    document.querySelector('.list-open[aria-current=true]')?.focus();
  }, 'back', 'mobile-back');
  const content = node('div', 'detail-inner');
  const head = node('div', 'detail-head');
  const title = node('h2', '', listName(list));
  title.id = 'detail-heading';
  title.tabIndex = -1;
  const heading = node('div');
  heading.append(title);
  const category = categories().find(entry => entry.id === list.categoryId);
  if (category) heading.append(node('p', 'detail-category', category.name));
  const tools = node('div', 'detail-tools');
  const items = listTasks(list);
  if (!list.trashed) tools.append(favorite(list));
  tools.append(listMenu(list, items));
  head.append(heading, tools);
  const done = items.filter(task => task.done).length;
  const progress = node('progress');
  progress.max = items.length || 1;
  progress.value = done;
  progress.setAttribute('aria-label', '리스트 진행률');
  const progressRow = node('div', 'progress-row');
  progressRow.append(node('span', '', done + '/' + items.length + ' 완료'), progress);
  content.append(back, head, progressRow);
  if (!list.trashed) {
    const actions = node('div', 'detail-actions');
    const hide = button(list.hideDone ? '완료 항목 표시' : '완료 항목 숨기기', () => {
      list.hideDone = !list.hideDone;
      save(list);
      byId('hide-completed')?.focus();
    });
    hide.id = 'hide-completed';
    hide.setAttribute('aria-pressed', String(Boolean(list.hideDone)));
    actions.append(button('항목 추가', () => editItem(list), 'plus', 'primary'),
      button('그룹 추가', () => editGroup(list), 'group'), hide);
    content.append(actions);
  }
  const displayed = dateFilterOpen && !list.trashed ? items.filter(matchesDate) : items;
  if (dateFilterOpen && !list.trashed) content.append(dateFilterControls());
  if (dateFilterOpen && dateMode === 'deadline' && !list.trashed) {
    displayed.sort((a, b) => Number(a.done) - Number(b.done) || a.deadline.localeCompare(b.deadline));
  }
  const listGroups = groups(list);
  const groupIds = new Set(listGroups.map(group => group.id));
  content.append(groupRows(list, displayed.filter(task => !groupIds.has(task.groupId))));
  for (const group of listGroups) content.append(groupRows(list, displayed.filter(task => task.groupId === group.id), group));
  if (!displayed.length || (list.hideDone && displayed.every(task => task.done))) {
    content.append(node('p', 'empty', items.length ? '표시할 미완료 항목이 없어요.' : '아직 항목이 없어요.'));
  }
  detail.replaceChildren(content);
}

function render() {
  renderExplorer();
  renderNavigation();
  renderDetail();
  document.title = '코슈 | coche.';
}

function field(label, control) {
  const wrapper = node('label', '', label);
  control.setAttribute('aria-label', label);
  wrapper.append(control);
  return wrapper;
}

function input(name, value = '', type = 'text') {
  const field = node('input');
  field.name = name;
  field.type = type;
  field.value = value;
  if (type === 'text') field.maxLength = 100;
  return field;
}

function select(name, options, value = '') {
  const field = node('select');
  field.name = name;
  for (const [id, caption] of options) field.add(new Option(caption, id));
  field.value = value;
  return field;
}

function openEditor(title, fields, onSubmit, itemEditor = false) {
  editor.classList.toggle('item-editor', itemEditor);
  editorSession = { onSubmit, key };
  byId('editor-title').textContent = title;
  byId('editor-fields').replaceChildren(...fields);
  byId('editor-error').textContent = '';
  const submit = byId('editor-submit');
  submit.hidden = !onSubmit;
  submit.disabled = false;
  byId('editor-cancel').textContent = onSubmit ? '취소' : '닫기';
  editor.showModal();
}

function cleanName(value) {
  const name = value?.trim();
  if (!name) throw new Error('이름을 입력해 주세요.');
  return name;
}

function editList(list) {
  const name = input('name', list ? listName(list) : '');
  name.required = true;
  const categoryId = list?.categoryId ?? (section.startsWith('category:') ? section.slice(9) : '');
  const category = select('categoryId', [['', '카테고리 없음'], ...categories().map(entry => [entry.id, entry.name])], categoryId);
  openEditor(list ? '리스트 수정' : '새 리스트', [field('리스트 이름', name), field('카테고리', category)], form => {
    const item = list ?? { id: newId() };
    item.name = cleanName(form.get('name'));
    item.categoryId = form.get('categoryId');
    if (!list) {
      data.lists.push(item);
      section = item.categoryId ? 'category:' + item.categoryId : 'all';
    } else if (section.startsWith('category:') && section !== 'category:' + item.categoryId) {
      section = item.categoryId ? 'category:' + item.categoryId : 'all';
    }
    query = '';
    byId('search').value = '';
    save(item);
    if (!list) openList(item);
  });
}

function editCategory(category) {
  const name = input('name', category?.name);
  name.required = true;
  openEditor(category ? '카테고리 수정' : '새 카테고리', [field('카테고리 이름', name)], form => {
    const value = cleanName(form.get('name'));
    if (categories().some(entry => entry !== category && entry.name.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      throw new Error('이미 있는 카테고리 이름이에요.');
    }
    const item = category ?? { id: newId() };
    item.name = value;
    if (!category) (data.categories ??= []).push(item);
    section = 'category:' + item.id;
    query = '';
    byId('search').value = '';
    save();
  });
}

function editGroup(list, group) {
  const name = input('name', group?.name);
  name.required = true;
  openEditor(group ? '그룹 수정' : '새 그룹', [field('그룹 이름', name)], form => {
    const value = cleanName(form.get('name'));
    if (groups(list).some(entry => entry !== group && entry.name.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      throw new Error('이미 있는 그룹 이름이에요.');
    }
    if (group) group.name = value;
    else (list.groups ??= []).push({ id: newId(), name: value });
    save(list);
  });
}

const snapshotBytes = () => new TextEncoder().encode(JSON.stringify(data)).length;

function safeLink(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

async function compressPhoto(file) {
  if (!/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type) || file.size > 15_000_000) {
    throw new Error('15MB 이하의 JPG, PNG, WebP, AVIF 또는 GIF 사진을 선택해 주세요.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = node('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', .72);
  } finally { bitmap.close(); }
}

function editItem(list, task) {
  const readOnly = Boolean(list.trashed);
  const name = input('name', task?.name);
  name.required = true;
  const extra = node('details');
  extra.className = 'item-extra';
  const summary = node('summary', '', '세부 정보');
  summary.append(node('span', 'optional-label', '선택'));
  extra.append(summary);
  extra.addEventListener('invalid', () => { extra.open = true; }, true);
  const availableLists = data.lists.filter(entry => !entry.trashed || entry === list);
  const destination = select('listId', availableLists.map(entry => [entry.id, listName(entry)]), list.id);
  const groupOptions = entry => [['', '그룹 없음'], ...groups(entry).map(group => [group.id, group.name])];
  const group = select('groupId', groupOptions(list), task?.groupId);
  destination.addEventListener('change', () => {
    const target = availableLists.find(entry => entry.id === destination.value);
    group.replaceChildren(...groupOptions(target).map(([id, name]) => new Option(name, id)));
  });
  const note = node('textarea');
  note.name = 'note';
  note.maxLength = 3000;
  note.value = task?.note ?? '';
  const price = input('price', task?.price);
  price.maxLength = 60;
  const link = input('link', task?.link, 'url');
  link.maxLength = 2000;
  const photo = input('photo', '', 'file');
  photo.accept = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
  const period = select('period', [['', '날짜 없음'], ['day', '하루'], ['week', '한 주'], ['month', '한 달']], task?.period);
  const date = input('date', task?.date, 'date');
  const deadline = input('deadline', task?.deadline, 'date');
  if (groups(list).length || (task && availableLists.some(entry => groups(entry).length))) {
    extra.append(field('그룹', group));
  }
  extra.append(field('메모', note), field('가격', price), field('링크', link));
  if (safeLink(task?.link)) {
    const anchor = node('a', 'item-link', '링크 열기');
    anchor.href = safeLink(task.link);
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    extra.append(anchor);
  }
  extra.append(field('사진 첨부', photo));
  if (/^data:image\/(webp|jpeg|png);base64,/.test(task?.photo ?? '')) {
    const preview = node('img', 'photo-preview');
    preview.alt = task.name + ' 첨부 사진';
    preview.src = task.photo;
    const remove = input('removePhoto', 'yes', 'checkbox');
    extra.append(preview, field('사진 삭제', remove));
  }
  const dateField = field('기간 기준 날짜', date);
  function updatePeriod() {
    dateField.hidden = !period.value;
    date.required = !readOnly && Boolean(period.value);
  }
  period.addEventListener('change', updatePeriod);
  updatePeriod();
  extra.append(field('할 일 기간', period), dateField, field('마감일', deadline));
  if (task?.deadline && !task.done && task.deadline < dateKey(new Date())) {
    extra.append(node('p', 'error', '마감일이 지났어요.'));
  }
  if (task && !readOnly && availableLists.length > 1) extra.append(field('리스트 이동', destination));
  name.autocomplete = 'off';
  const fields = [field('항목 이름', name), extra];
  if (readOnly) for (const element of [name, group, ...extra.querySelectorAll('input, select, textarea')]) element.disabled = true;
  openEditor(task ? (readOnly ? '항목 상세' : '항목 수정') : '새 항목', fields, readOnly ? null : async (form, session) => {
    const target = availableLists.find(entry => entry.id === form.get('listId')) ?? list;
    const entry = {
      ...task, id: task?.id ?? newId(), listId: target.id, name: cleanName(form.get('name')),
      done: task?.done ?? false, groupId: form.get('groupId') ?? task?.groupId ?? '', note: form.get('note').trim(),
      price: form.get('price').trim(), period: form.get('period'),
      date: form.get('period') ? form.get('date') : '', deadline: form.get('deadline')
    };
    const linkValue = form.get('link').trim();
    entry.link = safeLink(linkValue);
    if (linkValue && !entry.link) throw new Error('http 또는 https로 시작하는 링크를 입력해 주세요.');
    if (form.get('removePhoto')) delete entry.photo;
    const file = form.get('photo');
    if (file?.size) entry.photo = await compressPhoto(file);
    if (session !== editorSession || session.key !== key || !editor.open) return;
    const index = task ? data.tasks.indexOf(task) : data.tasks.length;
    data.tasks[index] = entry;
    if (file?.size && snapshotBytes() > 730000) {
      if (task) data.tasks[index] = task;
      else data.tasks.pop();
      throw new Error('사진을 저장할 공간이 부족해요. 기존 사진을 정리해 주세요.');
    }
    if (target !== list) target.updatedAt = new Date().toISOString();
    save(list);
  }, true);
}

byId('editor-form').addEventListener('submit', async event => {
  event.preventDefault();
  const session = editorSession;
  const submit = byId('editor-submit');
  if (!session?.onSubmit || submit.disabled) return;
  submit.disabled = true;
  byId('editor-error').textContent = '';
  try {
    await session.onSubmit(new FormData(event.currentTarget), session);
    if (session === editorSession && editor.open) editor.close();
  } catch (error) {
    if (session === editorSession) byId('editor-error').textContent = error.message || '저장하지 못했어요.';
  } finally {
    if (session === editorSession) submit.disabled = false;
  }
});
byId('editor-cancel').addEventListener('click', () => editor.close());
byId('settings-close').addEventListener('click', () => byId('settings').close());
byId('new-category').append(icon('plus'));
byId('new-category').addEventListener('click', () => editCategory());
byId('new-list').classList.add('icon-text');
byId('new-list').append(icon('plus'), document.createTextNode('새 리스트'));
byId('new-list').addEventListener('click', () => editList());
byId('search-icon').append(icon('search'));
byId('search').addEventListener('input', event => {
  query = event.target.value.trim().toLocaleLowerCase();
  render();
});
byId('sort').addEventListener('change', event => {
  sort = event.target.value;
  render();
});
document.addEventListener('click', event => {
  for (const menu of document.querySelectorAll('.menu[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
load();
render();
