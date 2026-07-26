// ============================================
// 主应用 - 导航 / 事件绑定 / 轮询 / 设置
// ============================================

var currentRoomId = null;
var currentUserId = null;
var currentProfile = null;

// ---------- 轮询管理器 ----------
var _pollers = {};
function startPoller(key, interval, fn) {
  stopPoller(key);
  fn(); // 立即执行一次
  _pollers[key] = setInterval(fn, interval);
}
function stopPoller(key) { if (_pollers[key]) { clearInterval(_pollers[key]); delete _pollers[key]; } }
function stopAllPollers() { Object.keys(_pollers).forEach(stopPoller); }

// ---------- 导航 ----------
function showView(viewId) {
  document.querySelectorAll('.view').forEach(function(v) { v.classList.remove('active'); });
  document.getElementById(viewId).classList.add('active');
}

// ============================================
// 初始化
// ============================================
function init() {
  var currentUser = AV.User.current();
  if (currentUser) {
    currentUserId = currentUser.id;
    currentProfile = getUserProfile(currentUser.id);
    showView('lobbyView');
    refreshLobby();
  } else {
    showView('authView');
  }

  // 监听认证状态
  onAuthStateChanged(function(user) {
    if (user) {
      currentUserId = user.id;
      currentProfile = getUserProfile(user.id);
      showView('lobbyView');
      refreshLobby();
    } else {
      currentUserId = null;
      currentProfile = null;
      stopAllPollers();
      showView('authView');
    }
  });

  bindAuthEvents();
  bindLobbyEvents();
  bindRoomEvents();
  bindSettingsEvents();
  bindModalCloses();
  bindGameEvents();
  bindThemeEvents();
}

// ============================================
// 认证事件
// ============================================
function bindAuthEvents() {
  document.querySelectorAll('.auth-tab').forEach(function(tab) {
    tab.addEventListener('click', function() {
      document.querySelectorAll('.auth-tab').forEach(function(t) { t.classList.remove('active'); });
      this.classList.add('active');
      var target = this.dataset.tab;
      document.querySelectorAll('.auth-fields').forEach(function(f) { f.classList.remove('active'); });
      document.getElementById(target + 'Fields').classList.add('active');
      document.getElementById('authError').textContent = '';
    });
  });

  document.getElementById('authForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    var activeTab = document.querySelector('.auth-tab.active').dataset.tab;
    var errorEl = document.getElementById('authError');
    var btn = this.querySelector('.btn-auth');
    errorEl.textContent = '';
    btn.disabled = true;
    btn.textContent = '处理中...';
    try {
      if (activeTab === 'login') {
        await loginUser(document.getElementById('loginEmail').value, document.getElementById('loginPassword').value);
      } else {
        var name = document.getElementById('regName').value.trim();
        if (!name) { errorEl.textContent = '请输入昵称'; btn.disabled = false; btn.textContent = '注册'; return; }
        await registerUser(document.getElementById('regEmail').value, document.getElementById('regPassword').value, name);
        showToast('🎉 注册成功！');
      }
    } catch (err) {
      errorEl.textContent = err.message || (activeTab === 'login' ? '登录失败，检查邮箱和密码' : '注册失败');
    } finally {
      btn.disabled = false;
      btn.textContent = activeTab === 'login' ? '登录' : '注册';
    }
  });
}

// ============================================
// 大厅 - 房间列表轮询
// ============================================
function refreshLobby() {
  if (!currentUserId) return;
  updateUserUI();
  startPoller('roomList', 2000, async function() {
    try {
      var rooms = await getMyRooms(currentUserId);
      renderRoomList(rooms);
    } catch(e) { /* 静默 */ }
  });
}

function renderRoomList(rooms) {
  var container = document.getElementById('roomList');
  if (!rooms || rooms.length === 0) {
    container.innerHTML = '<div class="empty-state">暂无房间，创建或加入一个吧</div>';
    return;
  }
  var html = '';
  rooms.forEach(function(r) {
    var d = r.data;
    var statusClass = d.status === 'active' ? 'active' : 'waiting';
    var statusText = d.status === 'active' ? '聊天中' : '等待中';
    var count = d.players ? d.players.length : 1;
    html += '<div class="room-item" data-room-id="' + r.id + '">' +
      '<div class="room-item-icon">💬</div>' +
      '<div class="room-item-info"><div class="room-item-name">房间 ' + d.password + '</div>' +
      '<div class="room-item-desc">' + count + '/2 人 · ' + fmtTime(d.createdAtMs) + '</div></div>' +
      '<div class="room-item-status ' + statusClass + '">' + statusText + '</div></div>';
  });
  container.innerHTML = html;
  container.querySelectorAll('.room-item').forEach(function(item) {
    item.addEventListener('click', function() { enterRoom(this.dataset.roomId); });
  });
}

function updateUserUI() {
  var p = currentProfile;
  if (!p) return;
  var av = document.getElementById('lobbyAvatar');
  if (av) av.textContent = getAvatarEmoji(p.avatarId);
  var nm = document.getElementById('lobbyName');
  if (nm) nm.textContent = p.displayName || '用户';
  var em = document.getElementById('lobbyEmail');
  if (em) em.textContent = p.email || '';
}

function bindLobbyEvents() {
  document.getElementById('createRoomBtn').addEventListener('click', function() {
    document.getElementById('roomPassword').value = generateRoomPassword();
    document.getElementById('createRoomError').textContent = '';
    document.getElementById('createRoomModal').classList.add('active');
    setTimeout(function() { document.getElementById('roomPassword').focus(); }, 300);
  });
  document.getElementById('joinRoomBtn').addEventListener('click', function() {
    document.getElementById('joinPassword').value = '';
    document.getElementById('joinRoomError').textContent = '';
    document.getElementById('joinRoomModal').classList.add('active');
    setTimeout(function() { document.getElementById('joinPassword').focus(); }, 300);
  });
}

// ============================================
// 房间
// ============================================
async function enterRoom(roomId) {
  currentRoomId = roomId;
  stopAllPollers();
  showView('roomView');
  document.getElementById('chatMessages').innerHTML = '';
  document.getElementById('chatInput').focus();

  // 加载房间信息
  try {
    var roomData = await getRoomData(roomId);
    if (roomData) updateRoomHeader(roomData.data);
  } catch(e) {}

  // 消息轮询（首次加载 + 后续更新）
  var lastFetchMs = 0;
  startPoller('messages', 1200, async function() {
    try {
      var msgs = await fetchMessages(roomId, lastFetchMs);
      if (msgs.length > 0) {
        lastFetchMs = msgs[msgs.length - 1].data.createdAtMs;
        var all = await fetchMessages(roomId, 0);
        renderMessages(all, currentUserId);
      }
    } catch(e) {}
  });

  // 房间状态轮询
  startPoller('roomStatus', 2000, async function() {
    try {
      var r = await getRoomData(roomId);
      if (r) updateRoomHeader(r.data);
    } catch(e) {}
  });
}

function updateRoomHeader(data) {
  setText('roomTitle', '房间 ' + (data.password || ''));
  var s = document.getElementById('roomStatus');
  if (data.status === 'waiting') s.textContent = '⏳ 等待中 (5分钟内有效)';
  else if (data.status === 'active') s.textContent = '💬 聊天中';
  else s.textContent = '已结束';

  var ip = document.getElementById('infoPassword');
  var is = document.getElementById('infoStatus');
  var im = document.getElementById('infoMembers');
  var it = document.getElementById('infoTime');
  if (ip) ip.textContent = data.password || '------';
  if (is) is.textContent = data.status === 'active' ? '聊天中' : '等待中';
  if (im) im.textContent = (data.players ? data.players.length : 1) + '/2';
  if (it) it.textContent = data.createdAtMs ? fmtTime(data.createdAtMs) : '--';

  if (data.status === 'waiting' && isRoomExpired(data)) s.textContent = '⏰ 已过期';
}

function bindRoomEvents() {
  document.getElementById('backBtn').addEventListener('click', function() {
    stopAllPollers();
    currentRoomId = null;
    showView('lobbyView');
    refreshLobby();
  });

  document.getElementById('sendBtn').addEventListener('click', sendChatMessage);
  document.getElementById('chatInput').addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  });

  document.getElementById('gameBtn').addEventListener('click', function() {
    if (currentRoomId) document.getElementById('gameChooserModal').classList.add('active');
  });
  document.getElementById('roomInfoBtn').addEventListener('click', function() {
    document.getElementById('roomInfoModal').classList.add('active');
  });
}

async function sendChatMessage() {
  var input = document.getElementById('chatInput');
  var text = input.value.trim();
  if (!text || !currentRoomId) return;
  input.value = '';
  updateSendButton();
  try { await sendTextMessage(currentRoomId, text); } catch(e) { showToast('发送失败'); input.value = text; }
}

function setText(id, text) {
  var el = document.getElementById(id);
  if (el) el.textContent = text;
}

function fmtTime(ms) {
  if (!ms) return '';
  var d = new Date(ms);
  return (d.getMonth()+1).toString().padStart(2,'0') + '-' +
    d.getDate().toString().padStart(2,'0') + ' ' +
    d.getHours().toString().padStart(2,'0') + ':' +
    d.getMinutes().toString().padStart(2,'0');
}

// ============================================
// 模态框 - 创建/加入房间
// ============================================
function bindModalCloses() {
  document.getElementById('confirmCreateRoom').addEventListener('click', async function() {
    var pw = document.getElementById('roomPassword').value.trim();
    if (pw.length !== 6 || !/^\d+$/.test(pw)) { document.getElementById('createRoomError').textContent = '请输入6位数字密码'; return; }
    this.disabled = true; this.textContent = '创建中...';
    try {
      var id = await createRoom(pw);
      document.getElementById('createRoomModal').classList.remove('active');
      enterRoom(id);
    } catch(e) { document.getElementById('createRoomError').textContent = '创建失败'; }
    finally { this.disabled = false; this.textContent = '创建房间'; }
  });

  document.getElementById('confirmJoinRoom').addEventListener('click', async function() {
    var pw = document.getElementById('joinPassword').value.trim();
    if (pw.length !== 6 || !/^\d+$/.test(pw)) { document.getElementById('joinRoomError').textContent = '请输入6位数字密码'; return; }
    this.disabled = true; this.textContent = '查找中...';
    try {
      var room = await findRoomByPassword(pw);
      if (!room) { document.getElementById('joinRoomError').textContent = '未找到有效房间'; this.disabled = false; this.textContent = '加入房间'; return; }
      await joinRoom(room.id);
      document.getElementById('joinRoomModal').classList.remove('active');
      enterRoom(room.id);
    } catch(e) { document.getElementById('joinRoomError').textContent = '加入失败'; }
    finally { this.disabled = false; this.textContent = '加入房间'; }
  });

  document.getElementById('roomPassword').addEventListener('input', function() { this.value = this.value.replace(/\D/g, ''); });
  document.getElementById('joinPassword').addEventListener('input', function() { this.value = this.value.replace(/\D/g, ''); });

  // 点击背景关闭
  document.querySelectorAll('.modal-backdrop').forEach(function(m) {
    m.addEventListener('click', function(e) { if (e.target === this) { this.classList.remove('active'); stopGamePoller(); } });
  });
  document.querySelectorAll('.modal-close').forEach(function(b) {
    b.addEventListener('click', function() { this.closest('.modal-backdrop').classList.remove('active'); stopGamePoller(); });
  });
}

// ============================================
// 设置
// ============================================
function bindSettingsEvents() {
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('settingsClose').addEventListener('click', closeSettings);
  document.getElementById('logoutBtn').addEventListener('click', async function() {
    if (confirm('确定退出登录？')) { stopAllPollers(); await logoutUser(); }
  });

  document.getElementById('saveNameBtn').addEventListener('click', async function() {
    var name = document.getElementById('settingsName').value.trim();
    if (!name) { showToast('昵称不能为空'); return; }
    try { await updateUserProfile(currentUserId, { displayName: name }); showToast('✅ 昵称已更新'); currentProfile = getUserProfile(currentUserId); updateUserUI(); }
    catch(e) { showToast('保存失败'); }
  });
}

function openSettings() {
  if (!currentProfile) return;
  document.getElementById('settingsName').value = currentProfile.displayName || '';

  var grid = document.getElementById('avatarGrid');
  grid.innerHTML = '';
  AVATARS.forEach(function(emoji, i) {
    var btn = document.createElement('button');
    btn.className = 'avatar-option' + (i === currentProfile.avatarId ? ' active' : '');
    btn.textContent = emoji;
    btn.addEventListener('click', async function() {
      grid.querySelectorAll('.avatar-option').forEach(function(a) { a.classList.remove('active'); });
      this.classList.add('active');
      try {
        await updateUserProfile(currentUserId, { avatarId: i });
        currentProfile = getUserProfile(currentUserId);
        updateUserUI();
        showToast('✅ 头像已更新');
      } catch(e) { showToast('保存失败'); }
    });
    grid.appendChild(btn);
  });

  var curTheme = document.documentElement.dataset.theme || 'light';
  document.querySelectorAll('.theme-option').forEach(function(t) { t.classList.toggle('active', t.dataset.theme === curTheme); });
  document.getElementById('settingsModal').classList.add('active');
}

function closeSettings() { document.getElementById('settingsModal').classList.remove('active'); }

// ============================================
// 游戏事件
// ============================================
function bindGameEvents() {
  document.getElementById('gameList').addEventListener('click', function(e) {
    var card = e.target.closest('.game-card');
    if (!card) return;
    document.getElementById('gameChooserModal').classList.remove('active');
    if (currentRoomId) { sendGameMessage(currentRoomId, card.dataset.game, {}); startGame(currentRoomId, card.dataset.game); }
  });

  document.getElementById('rpsChoices').addEventListener('click', function(e) {
    var btn = e.target.closest('.rps-btn');
    if (!btn || btn.classList.contains('selected')) return;
    submitRPS(currentRoomId, btn.dataset.choice);
  });

  document.getElementById('diceRollBtn').addEventListener('click', function() { rollDice(currentRoomId); });
  document.getElementById('guessSubmitBtn').addEventListener('click', function() { submitGuess(currentRoomId); });
  document.getElementById('guessInput').addEventListener('keydown', function(e) { if (e.key === 'Enter') submitGuess(currentRoomId); });
  document.getElementById('tttBoard').addEventListener('click', function(e) {
    var cell = e.target.closest('.ttt-cell');
    if (cell) submitTTT(currentRoomId, parseInt(cell.dataset.index));
  });
}

// ============================================
// 主题
// ============================================
function bindThemeEvents() {
  document.getElementById('themeToggle').addEventListener('click', function() {
    var cur = document.documentElement.dataset.theme;
    setTheme(cur === 'dark' ? 'light' : 'dark');
  });
  document.querySelectorAll('.theme-option').forEach(function(t) {
    t.addEventListener('click', function() { setTheme(this.dataset.theme); document.querySelectorAll('.theme-option').forEach(function(o) { o.classList.remove('active'); }); this.classList.add('active'); });
  });
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('chat-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
  meta.content = theme === 'dark' ? '#1C1C1E' : '#FFFFFF';
}

// ============================================
// Toast
// ============================================
var toastTimer = null;
function showToast(msg) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function() { el.classList.remove('show'); }, 2000);
}

// ============================================
// 启动
// ============================================
document.addEventListener('DOMContentLoaded', function() {
  var savedTheme = localStorage.getItem('chat-theme') || 'light';
  setTheme(savedTheme);
  init();
});

