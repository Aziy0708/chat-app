// ============================================
// 房间模块 - 创建 / 加入 / 监听 (LeanCloud)
// ============================================

var ROOM_EXPIRY_MS = 5 * 60 * 1000;

// ---------- 创建房间 ----------
async function createRoom(password) {
  var user = getCurrentUser();
  var Room = AV.Object.extend('Room');
  var room = new Room();
  room.set('password', password);
  room.set('creatorId', user.id);
  room.set('players', [user.id]);
  room.set('playerNames', []);
  room.set('status', 'waiting');
  room.set('createdAtMs', Date.now());
  await room.save();
  return room.id;
}

// ---------- 通过密码查找有效房间 ----------
async function findRoomByPassword(password) {
  var query = new AV.Query('Room');
  query.equalTo('password', password);
  query.equalTo('status', 'waiting');
  query.descending('createdAtMs');
  query.limit(5);
  var results = await query.find();
  if (results.length === 0) return null;
  // 选最新的，检查过期
  var room = results[0];
  var createdAtMs = room.get('createdAtMs');
  if (createdAtMs && (Date.now() - createdAtMs > ROOM_EXPIRY_MS)) {
    room.set('status', 'expired');
    await room.save();
    return null;
  }
  return { id: room.id, data: room.toJSON() };
}

// ---------- 加入房间 ----------
async function joinRoom(roomId) {
  var user = getCurrentUser();
  var profile = getUserProfile(user.id);
  var room = AV.Object.createWithoutData('Room', roomId);
  await room.fetch();
  var players = room.get('players') || [];
  var names = room.get('playerNames') || [];
  if (players.indexOf(user.id) === -1) players.push(user.id);
  if (names.indexOf(profile.displayName) === -1) names.push(profile.displayName);
  room.set('players', players);
  room.set('playerNames', names);
  room.set('status', 'active');
  await room.save();
}

// ---------- 获取单个房间数据（供轮询用）----------
async function getRoomData(roomId) {
  try {
    var room = AV.Object.createWithoutData('Room', roomId);
    await room.fetch();
    return { id: room.id, data: room.toJSON() };
  } catch(e) {
    return null;
  }
}

// ---------- 获取我的房间列表 ----------
async function getMyRooms(userId) {
  // 查我是创建者或玩家的房间
  var q1 = new AV.Query('Room');
  q1.equalTo('creatorId', userId);
  var q2 = new AV.Query('Room');
  q2.equalTo('players', userId);
  var mainQ = AV.Query.or(q1, q2);
  mainQ.descending('createdAtMs');
  mainQ.limit(30);
  var results = await mainQ.find();
  return results.map(function(r) { return { id: r.id, data: r.toJSON() }; });
}

// ---------- 生成6位随机密码 ----------
function generateRoomPassword() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ---------- 检查房间是否过期 ----------
function isRoomExpired(roomData) {
  var ms = roomData.createdAtMs;
  if (!ms) return false;
  return Date.now() - ms > ROOM_EXPIRY_MS;
}
