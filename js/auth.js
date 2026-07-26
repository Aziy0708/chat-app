// ============================================
// 认证模块 - 注册 / 登录 / 登出 (LeanCloud)
// ============================================

var AVATARS = [
  '😀','😎','🚀','🦊','🐱','🐶','🐰','🐼','🦁','🐯',
  '🦄','🌟','🎮','🎨','🎵','🌺','🌊','🔥','⚡','🌙'
];

// 认证状态监听器
var _authListeners = [];

function onAuthStateChanged(callback) {
  _authListeners.push(callback);
  // 立即调用一次，传入当前用户状态
  callback(AV.User.current());
  // 返回取消监听函数
  return function() {
    _authListeners = _authListeners.filter(function(l) { return l !== callback; });
  };
}

function _notifyAuthListeners() {
  var user = AV.User.current();
  _authListeners.forEach(function(cb) { cb(user); });
}

// ---------- 注册新用户 ----------
async function registerUser(email, password, displayName) {
  var user = new AV.User();
  user.setUsername(email);
  user.setPassword(password);
  user.set('displayName', displayName);
  user.set('avatarId', Math.floor(Math.random() * AVATARS.length));
  await user.signUp();
  _notifyAuthListeners();
  return user;
}

// ---------- 登录 ----------
async function loginUser(email, password) {
  var user = await AV.User.logIn(email, password);
  _notifyAuthListeners();
  return user;
}

// ---------- 登出 ----------
async function logoutUser() {
  AV.User.logOut();
  _notifyAuthListeners();
}

// ---------- 获取当前用户 ----------
function getCurrentUser() {
  return AV.User.current();
}

// ---------- 获取用户资料 ----------
function getUserProfile(uid) {
  // LeanCloud 用户资料直接在 AV.User 对象上
  var user = AV.User.current();
  if (user && user.id === uid) {
    return {
      displayName: user.get('displayName') || user.getUsername(),
      avatarId: user.get('avatarId') || 0,
      email: user.getUsername()
    };
  }
  return null;
}

// ---------- 更新用户资料 ----------
async function updateUserProfile(uid, data) {
  var user = AV.User.current();
  if (!user || user.id !== uid) throw new Error('只能修改自己的资料');
  Object.keys(data).forEach(function(k) { user.set(k, data[k]); });
  await user.save();
}

// ---------- 获取头像 emoji ----------
function getAvatarEmoji(avatarId) {
  return AVATARS[avatarId] || '😀';
}
