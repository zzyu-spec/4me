const byId = id => document.getElementById(id);
const status = message => { byId('cloud-status').textContent = message; };
const accountButton = byId('account-button');
const syncButton = byId('sync-now');
const dialog = byId('login-dialog');
const checklist = window.checkNote;

let account;
let sdk;
let auth;
let db;
let timer;

function hasContent(snapshot) {
  const baseline = snapshot.lists.length === 1 && snapshot.lists[0].id === 'general'
    && ['미분류', '기본 목록'].includes(snapshot.lists[0].name)
    && !snapshot.lists[0].updatedAt;
  return !baseline || Boolean(snapshot.tasks.length || snapshot.categories?.length);
}

function scheduleSync() {
  if (!account || account.applying) return;
  clearTimeout(timer);
  timer = setTimeout(sync, 400);
}

async function sync() {
  const session = account;
  if (!session || session.syncing) return;
  session.syncing = true;
  syncButton.disabled = true;
  status('계정 기록을 확인하고 있어요…');
  const { ref, metaKey } = session;
  const local = checklist.snapshot();
  try {
    const rawMeta = localStorage.getItem(metaKey);
    const base = rawMeta ? JSON.parse(rawMeta) : null;
    const snap = await sdk.getDocFromServer(ref);
    if (session !== account) return;
    const remote = snap.exists() ? snap.data() : null;
    if (!base && !remote && !hasContent(JSON.parse(local))) {
      const guest = JSON.parse(localStorage.getItem('check-note-v1') || 'null');
      if (guest && hasContent(guest)
          && confirm('이 브라우저의 체크리스트를 현재 계정으로 가져올까요?')) {
        checklist.replace(JSON.stringify(guest));
        return;
      }
    }
    if (checklist.snapshot() !== local) return;
    const localChanged = base ? local !== base.payload
      : hasContent(JSON.parse(local));
    const remoteChanged = remote && remote.revision !== base?.revision;
    if (remoteChanged && localChanged && remote.payload !== local) {
      status('이 기기와 계정의 기록이 모두 바뀌었어요. 두 기록을 각각 유지했습니다.');
      return;
    }
    if (remote && (!localChanged || remote.payload === local)) {
      if (remote.payload !== local) {
        session.applying = true;
        try { checklist.replace(remote.payload); }
        finally { session.applying = false; }
      }
      localStorage.setItem(metaKey, JSON.stringify(remote));
    } else if (localChanged) {
      const revision = (remote?.revision ?? 0) + 1;
      const record = { revision, payload: local };
      if (new TextEncoder().encode(local).length > 750000) throw new Error('size');
      await sdk.runTransaction(db, async transaction => {
        const latest = await transaction.get(ref);
        if (session !== account || (latest.data()?.revision ?? 0) !== revision - 1) {
          throw new Error('revision');
        }
        transaction.set(ref, record);
      });
      if (session !== account) return;
      localStorage.setItem(metaKey, JSON.stringify(record));
    }
    status('계정 동기화 완료');
  } catch (error) {
    if (session !== account) return;
    status(error.code === 'permission-denied'
      ? '계정 저장 권한을 확인해 주세요. 이 기기에는 계속 저장돼요.'
      : '동기화하지 못했어요. 이 기기의 기록은 유지돼요.');
  } finally {
    if (session === account) {
      session.syncing = false;
      syncButton.disabled = false;
      if (checklist.snapshot() !== local && !session.applying) scheduleSync();
    }
  }
}

async function start() {
  const response = await fetch('../firebase-config.json');
  if (!response.ok) throw new Error('Firebase 설정을 불러오지 못했습니다.');
  const config = await response.json();
  sdk = await import('../firebase-vendor.js');
  const name = 'harugyeol-' + config.projectId;
  const app = sdk.getApps().find(item => item.name === name) ?? sdk.initializeApp(config, name);
  auth = sdk.getAuth(app);
  await sdk.setPersistence(auth, sdk.browserLocalPersistence);
  db = sdk.initializeFirestore(app, {}, 'arnit');
  auth.onAuthStateChanged(user => {
    clearTimeout(timer);
    const uid = user?.emailVerified ? user.uid : null;
    account = uid ? {
      ref: sdk.doc(db, 'users', uid, 'checkNote', 'current'),
      metaKey: 'check-note-sync-v1:' + uid
    } : null;
    checklist.useAccount(uid);
    accountButton.disabled = false;
    accountButton.textContent = uid ? '로그아웃' : '로그인';
    syncButton.hidden = !uid;
    status(uid ? '' : '로그인하면 같은 계정의 다른 기기에서도 체크리스트를 사용할 수 있어요.');
    if (uid) sync();
  });
}

accountButton.addEventListener('click', async () => {
  if (account) {
    try { await sdk.signOut(auth); }
    catch { status('로그아웃하지 못했어요. 다시 시도해 주세요.'); }
  } else {
    byId('login-error').textContent = '';
    dialog.showModal();
  }
});
byId('login-cancel').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { byId('password').value = ''; });
byId('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const submit = event.currentTarget.querySelector('[type=submit]');
  submit.disabled = true;
  byId('login-error').textContent = '';
  try {
    const result = await sdk.signInWithEmailAndPassword(auth, byId('email').value.trim(), byId('password').value);
    if (!result.user.emailVerified) {
      await sdk.signOut(auth);
      byId('login-error').textContent = '가입 확인 이메일의 링크를 먼저 열어 주세요.';
      return;
    }
    dialog.close();
  } catch {
    byId('login-error').textContent = '로그인하지 못했어요. 이메일과 비밀번호를 확인해 주세요.';
  } finally {
    submit.disabled = false;
  }
});
syncButton.addEventListener('click', sync);
window.addEventListener('checknote-change', scheduleSync);
window.addEventListener('online', sync);
window.addEventListener('focus', sync);
start().catch(() => status('계정 설정을 불러오지 못했어요. 이 기기에서는 계속 사용할 수 있어요.'));
