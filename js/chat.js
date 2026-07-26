// ============================================
// 聊天模块 - 消息发送和显示 (LeanCloud)
// ============================================

// ---------- 发送文本消息 ----------
async function sendTextMessage(roomId, text) {
  var user = getCurrentUser();
  var profile = getUserProfile(user.id);
  var Msg = AV.Object.extend('Message');
  var msg = new Msg();
  msg.set('roomId', roomId);
  msg.set('type', 'text');
  msg.set('senderId', user.id);
  msg.set('senderName', profile ? profile.displayName : '匿名');
  msg.set('senderAvatar', profile ? (profile.avatarId || 0) : 0);
  msg.set('text', text.trim());
  msg.set('createdAtMs', Date.now());
  await msg.save();
}

// ---------- 发送系统消息 ----------
async function sendSystemMessage(roomId, text) {
  var Msg = AV.Object.extend('Message');
  var msg = new Msg();
  msg.set('roomId', roomId);
  msg.set('type', 'system');
  msg.set('senderId', 'system');
  msg.set('senderName', '系统');
  msg.set('text', text);
  msg.set('createdAtMs', Date.now());
  await msg.save();
}

// ---------- 发送游戏消息 ----------
async function sendGameMessage(roomId, gameType, gameData) {
  var user = getCurrentUser();
  var profile = getUserProfile(user.id);
  var gameNames = {
    rps: '石头剪刀布',
    dice: '掷骰子',
    guess: '猜数字',
    tictactoe: '井字棋'
  };
  var Msg = AV.Object.extend('Message');
  var msg = new Msg();
  msg.set('roomId', roomId);
  msg.set('type', 'game');
  msg.set('gameType', gameType);
  msg.set('senderId', user.id);
  msg.set('senderName', profile ? profile.displayName : '匿名');
  msg.set('senderAvatar', profile ? (profile.avatarId || 0) : 0);
  msg.set('text', '发起了一个' + (gameNames[gameType] || '游戏'));
  msg.set('gameData', gameData || {});
  msg.set('createdAtMs', Date.now());
  await msg.save();
}

// ---------- 获取消息列表 ----------
async function fetchMessages(roomId, sinceMs) {
  var query = new AV.Query('Message');
  query.equalTo('roomId', roomId);
  if (sinceMs) query.greaterThan('createdAtMs', sinceMs);
  query.ascending('createdAtMs');
  query.limit(200);
  var results = await query.find();
  return results.map(function(m) { return { id: m.id, data: m.toJSON() }; });
}

// ---------- 格式化时间 ----------
function formatMsgTime(ms) {
  if (!ms) return '';
  var d = new Date(ms);
  var h = d.getHours().toString().padStart(2, '0');
  var m = d.getMinutes().toString().padStart(2, '0');
  return h + ":" + m;
}

// ---------- 渲染消息 ----------
function renderMessages(messages, currentUserId) {
  var container = document.getElementById('chatMessages');
  container.innerHTML = '';
  var gameIcons = { rps: '✂️', dice: '🎲', guess: '🔢', tictactoe: '❌' };

  messages.forEach(function(msg) {
    var data = msg.data;
    var row = document.createElement('div');

    if (data.type === 'system') {
      row.className = 'msg-row system';
      row.innerHTML = '<div class="msg-content"><div class="msg-bubble">' + escHtml(data.text) + '</div></div>';
    } else if (data.type === 'game') {
      var isSelf = data.senderId === currentUserId;
      row.className = 'msg-row ' + (isSelf ? 'self' : 'other');
      var icon = gameIcons[data.gameType] || '🎮';
      row.innerHTML =
        (isSelf ? '' : '<div class="msg-avatar">' + getAvatarEmoji(data.senderAvatar) + '</div>') +
        '<div class="msg-content">' +
          (isSelf ? '' : '<div class="msg-sender">' + escHtml(data.senderName) + '</div>') +
          '<div class="msg-bubble"><div class="msg-game-card">' +
            '<span class="msg-game-icon">' + icon + '</span>' +
            '<span class="msg-game-text">' + escHtml(data.text) + '</span></div></div>' +
          '<div class="msg-time">' + formatMsgTime(data.createdAtMs) + '</div></div>';
    } else {
      var isSelf = data.senderId === currentUserId;
      row.className = 'msg-row ' + (isSelf ? 'self' : 'other');
      row.innerHTML =
        (isSelf ? '' : '<div class="msg-avatar">' + getAvatarEmoji(data.senderAvatar) + '</div>') +
        '<div class="msg-content">' +
          (isSelf ? '' : '<div class="msg-sender">' + escHtml(data.senderName) + '</div>') +
          '<div class="msg-bubble">' + escHtml(data.text) + '</div>' +
          '<div class="msg-time">' + formatMsgTime(data.createdAtMs) + '</div></div>';
    }
    container.appendChild(row);
  });
  container.scrollTop = container.scrollHeight;
}

// ---------- HTML转义 ----------
function escHtml(text) {
  if (!text) return '';
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

// ---------- 发送按钮状态 ----------
function updateSendButton() {
  var input = document.getElementById('chatInput');
  var btn = document.getElementById('sendBtn');
  btn.style.opacity = input.value.trim() ? '1' : '0.4';
}
