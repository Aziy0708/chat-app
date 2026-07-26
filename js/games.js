// ============================================
// 游戏模块 - RPS / 骰子 / 猜数字 / 井字棋 (LeanCloud)
// ============================================

var currentGameId = null;
var currentGamePoller = null;

// ---------- 工具：获取或创建游戏 ----------
async function findOrCreateGame(roomId, gameType, initialData) {
  var query = new AV.Query('Game');
  query.equalTo('roomId', roomId);
  query.equalTo('type', gameType);
  query.containedIn('status', ['waiting', 'playing']);
  query.descending('createdAtMs');
  query.limit(1);
  var results = await query.find();

  if (results.length > 0) {
    var game = results[0];
    var p1 = game.get('player1');
    var p2 = game.get('player2');
    var user = getCurrentUser();
    if (!p2 && p1 !== user.id && !game.get('player2')) {
      game.set('player2', user.id);
      await game.save();
    }
    return game;
  }

  // 创建新游戏
  var Game = AV.Object.extend('Game');
  var game = new Game();
  game.set('roomId', roomId);
  game.set('type', gameType);
  game.set('status', 'playing');
  game.set('creatorId', getCurrentUser().id);
  game.set('createdAtMs', Date.now());
  Object.keys(initialData).forEach(function(k) { game.set(k, initialData[k]); });
  await game.save();
  return game;
}

// ---------- 获取游戏数据（轮询用）----------
async function fetchGameData(gameId) {
  if (!gameId) return null;
  try {
    var g = AV.Object.createWithoutData('Game', gameId);
    await g.fetch();
    return { id: g.id, data: g.toJSON() };
  } catch(e) { return null; }
}

// ============================================
// 1. 石头剪刀布
// ============================================
async function startRPS(roomId) {
  closeAllModals();
  modalShow('rpsModal');
  setText('rpsStatus', '加载中...');
  setText('rpsResult', '');
  document.querySelectorAll('.rps-btn').forEach(function(b) { b.classList.remove('selected'); });

  var game = await findOrCreateGame(roomId, 'rps', {
    player1: getCurrentUser().id, choice1: null, choice2: null, player2: null
  });
  currentGameId = game.id;
  startGamePoller(game.id, function(data) { updateRPSUI(data); });
}

function updateRPSUI(data) {
  var user = getCurrentUser();
  var isP1 = data.player1 === user.id;
  var myChoice = isP1 ? data.choice1 : data.choice2;
  var otherChoice = isP1 ? data.choice2 : data.choice1;

  document.querySelectorAll('.rps-btn').forEach(function(b) {
    b.classList.toggle('selected', b.dataset.choice === myChoice);
  });

  if (data.status === 'finished') {
    setText('rpsStatus', '游戏结束');
    var emojis = { rock: '🪨', paper: '📄', scissors: '✂️' };
    var r = document.getElementById('rpsResult');
    r.innerHTML = '<div style="margin-top:8px;font-size:22px;font-weight:700">' +
      (data.result === 'draw' ? '🤝 平局！' :
       (isP1 && data.result === 'player1') || (!isP1 && data.result === 'player2') ? '🎉 你赢了！' : '😅 你输了') + '</div>';
    setTimeout(function() { closeAllModals(); }, 2500);
  } else if (myChoice && otherChoice) {
    setText('rpsStatus', '双方已选择，计算结果...');
  } else if (myChoice) {
    setText('rpsStatus', '已选择，等待对手...');
  } else {
    setText('rpsStatus', '请选择：');
  }
}

async function submitRPS(roomId, choice) {
  if (!currentGameId) return;
  var game = AV.Object.createWithoutData('Game', currentGameId);
  await game.fetch();
  var user = getCurrentUser();
  var isP1 = game.get('player1') === user.id;
  var field = isP1 ? 'choice1' : 'choice2';
  game.set(field, choice);
  await game.save();

  await game.fetch();
  var c1 = game.get('choice1'), c2 = game.get('choice2');
  if (c1 && c2) {
    var result = (c1 === c2) ? 'draw' :
      ((c1 === 'rock' && c2 === 'scissors') || (c1 === 'scissors' && c2 === 'paper') || (c1 === 'paper' && c2 === 'rock'))
      ? 'player1' : 'player2';
    game.set('status', 'finished');
    game.set('result', result);
    await game.save();
    await sendSystemMessage(roomId, '✂️ 石头剪刀布: ' +
      (result === 'draw' ? '平局' : '玩家' + (result === 'player1' ? '1' : '2') + ' 赢了'));
  }
}

// ============================================
// 2. 掷骰子
// ============================================
async function startDice(roomId) {
  closeAllModals();
  modalShow('diceModal');
  setText('diceStatus', '加载中...');
  setText('diceResult', '');
  document.getElementById('diceMyFace').textContent = '🎲';
  document.getElementById('diceOtherFace').textContent = '🎲';
  document.getElementById('diceMyFace').className = 'dice-face';
  document.getElementById('diceOtherFace').className = 'dice-face';
  document.getElementById('diceRollBtn').disabled = false;

  var game = await findOrCreateGame(roomId, 'dice', {
    player1: getCurrentUser().id, value1: null, value2: null, player2: null
  });
  currentGameId = game.id;
  startGamePoller(game.id, function(data) { updateDiceUI(data); });
}

function updateDiceUI(data) {
  var user = getCurrentUser();
  var isP1 = data.player1 === user.id;
  var myVal = isP1 ? data.value1 : data.value2;
  var otherVal = isP1 ? data.value2 : data.value1;
  var diceFaces = ['⚀','⚁','⚂','⚃','⚄','⚅'];

  document.getElementById('diceMyFace').className = 'dice-face';
  document.getElementById('diceOtherFace').className = 'dice-face';

  if (data.status === 'finished') {
    if (myVal) document.getElementById('diceMyFace').textContent = diceFaces[myVal-1];
    if (otherVal) document.getElementById('diceOtherFace').textContent = diceFaces[otherVal-1];
    document.getElementById('diceRollBtn').disabled = true;
    document.getElementById('diceResult').textContent =
      data.result === 'draw' ? '🤝 平局！' :
      ((isP1 && data.result === 'player1') || (!isP1 && data.result === 'player2')) ? '🎉 你赢了！' : '😅 你输了';
    setText('diceStatus', '游戏结束');
    setTimeout(function() { closeAllModals(); }, 2500);
  } else if (myVal) {
    document.getElementById('diceMyFace').textContent = diceFaces[myVal-1];
    setText('diceStatus', '已掷出，等待对手...');
    document.getElementById('diceRollBtn').disabled = true;
  } else if (otherVal) {
    document.getElementById('diceOtherFace').textContent = diceFaces[otherVal-1];
    setText('diceStatus', '对手已掷出，轮到你了！');
    document.getElementById('diceRollBtn').disabled = false;
  } else {
    setText('diceStatus', '点击按钮掷骰子！');
    document.getElementById('diceRollBtn').disabled = false;
  }
}

async function rollDice(roomId) {
  if (!currentGameId) return;
  var game = AV.Object.createWithoutData('Game', currentGameId);
  await game.fetch();
  var user = getCurrentUser();
  var isP1 = game.get('player1') === user.id;
  var field = isP1 ? 'value1' : 'value2';
  var val = Math.floor(Math.random() * 6) + 1;

  document.getElementById('diceMyFace').className = 'dice-face rolling';
  setTimeout(async function() {
    game.set(field, val);
    await game.save();
    await game.fetch();
    var v1 = game.get('value1'), v2 = game.get('value2');
    if (v1 && v2) {
      var result = v1 > v2 ? 'player1' : (v1 < v2 ? 'player2' : 'draw');
      game.set('status', 'finished');
      game.set('result', result);
      await game.save();
      await sendSystemMessage(roomId, '🎲 骰子: ' + v1 + ' vs ' + v2 +
        (result === 'draw' ? ' 平局' : ' 玩家' + (result === 'player1' ? '1' : '2') + ' 赢了'));
    }
  }, 400);
}

// ============================================
// 3. 猜数字
// ============================================
async function startGuess(roomId) {
  closeAllModals();
  modalShow('guessModal');
  setText('guessStatus', '加载中...');
  document.getElementById('guessHistory').innerHTML = '';
  document.getElementById('guessInput').value = '';

  var query = new AV.Query('Game');
  query.equalTo('roomId', roomId);
  query.equalTo('type', 'guess');
  query.containedIn('status', ['waiting', 'playing']);
  query.descending('createdAtMs');
  query.limit(1);
  var results = await query.find();

  if (results.length === 0) {
    // 创建者设数字
    var target = prompt('请设置一个 1-100 之间的数字让对手猜：');
    target = parseInt(target);
    if (isNaN(target) || target < 1 || target > 100) { closeAllModals(); return; }
    var Game = AV.Object.extend('Game');
    var g = new Game();
    g.set('roomId', roomId);
    g.set('type', 'guess');
    g.set('status', 'playing');
    g.set('creatorId', getCurrentUser().id);
    g.set('player1', getCurrentUser().id);
    g.set('targetNumber', target);
    g.set('guesses', []);
    g.set('player2', null);
    g.set('createdAtMs', Date.now());
    await g.save();
    currentGameId = g.id;
    document.getElementById('guessStatus').textContent = '你设置了数字，等待对手猜...';
    document.getElementById('guessInput').style.display = 'none';
    document.getElementById('guessSubmitBtn').style.display = 'none';
  } else {
    var existing = results[0];
    var p1 = existing.get('player1');
    var p2 = existing.get('player2');
    var user = getCurrentUser();
    if (!p2 && p1 !== user.id && !existing.get('player2')) {
      existing.set('player2', user.id);
      await existing.save();
    }
    currentGameId = existing.id;
  }

  startGamePoller(currentGameId, function(data) { updateGuessUI(data); });
}

function updateGuessUI(data) {
  var user = getCurrentUser();
  var isCreator = data.player1 === user.id;
  var historyEl = document.getElementById('guessHistory');
  var input = document.getElementById('guessInput');
  var btn = document.getElementById('guessSubmitBtn');

  historyEl.innerHTML = '';
  if (data.guesses) {
    data.guesses.forEach(function(g) {
      var item = document.createElement('div');
      item.className = 'guess-history-item ' + g.result;
      item.innerHTML = '<span>' + escHtml(g.playerName) + ' 猜 ' + g.number + '</span><span>' +
        (g.result === 'correct' ? '✅ 正确！' : g.result === 'high' ? '⬆️ 大了' : '⬇️ 小了') + '</span>';
      historyEl.appendChild(item);
    });
  }

  if (data.status === 'finished') {
    setText('guessStatus', '🎉 游戏结束！数字是 ' + data.targetNumber);
    input.style.display = 'none';
    btn.style.display = 'none';
    setTimeout(function() { closeAllModals(); }, 3000);
  } else if (isCreator) {
    setText('guessStatus', '你设置了数字，等待对手猜...');
    input.style.display = 'none';
    btn.style.display = 'none';
  } else {
    setText('guessStatus', '猜一个 1-100 之间的数字：');
    input.style.display = 'block';
    btn.style.display = 'block';
    input.disabled = false;
    btn.disabled = false;
  }
}

async function submitGuess(roomId) {
  if (!currentGameId) return;
  var input = document.getElementById('guessInput');
  var guess = parseInt(input.value);
  if (isNaN(guess) || guess < 1 || guess > 100) { showToast('请输入 1-100 的数字'); return; }

  var game = AV.Object.createWithoutData('Game', currentGameId);
  await game.fetch();
  var user = getCurrentUser();
  var profile = getUserProfile(user.id);
  var target = game.get('targetNumber');
  var result = guess === target ? 'correct' : (guess > target ? 'high' : 'low');
  var guesses = game.get('guesses') || [];
  guesses.push({ playerId: user.id, playerName: profile ? profile.displayName : '匿名', number: guess, result: result });
  game.set('guesses', guesses);
  if (result === 'correct') game.set('status', 'finished');
  await game.save();
  input.value = '';
  if (result === 'correct') {
    await sendSystemMessage(roomId, '🔢 猜数字: ' + (profile ? profile.displayName : '匿名') + ' 猜中了数字 ' + target + '！');
  }
}

// ============================================
// 4. 井字棋
// ============================================
async function startTTT(roomId) {
  closeAllModals();
  modalShow('tttModal');
  setText('tttStatus', '加载中...');
  document.querySelectorAll('.ttt-cell').forEach(function(c) {
    c.textContent = ''; c.className = 'ttt-cell'; c.style.pointerEvents = 'auto';
  });

  var game = await findOrCreateGame(roomId, 'tictactoe', {
    player1: getCurrentUser().id, player2: null,
    board: [null,null,null,null,null,null,null,null,null],
    currentTurn: getCurrentUser().id, moveCount: 0
  });
  currentGameId = game.id;
  startGamePoller(game.id, function(data) { updateTTTUI(data); });
}

function updateTTTUI(data) {
  var user = getCurrentUser();
  var cells = document.querySelectorAll('.ttt-cell');
  var board = data.board || [];
  var isMyTurn = data.currentTurn === user.id;

  board.forEach(function(val, i) {
    cells[i].textContent = val === 'x' ? '❌' : val === 'o' ? '⭕' : '';
    cells[i].className = 'ttt-cell' + (val === 'x' ? ' x' : val === 'o' ? ' o' : '');
  });

  if (data.winLine) {
    data.winLine.forEach(function(i) { if (cells[i]) cells[i].classList.add('win'); });
  }

  if (data.status === 'finished') {
    setText('tttStatus', data.winner === 'draw' ? '🤝 平局！' : data.winner === user.id ? '🎉 你赢了！' : '😅 你输了');
    cells.forEach(function(c) { c.style.pointerEvents = 'none'; });
    setTimeout(function() { closeAllModals(); }, 2500);
  } else if (!data.player2) {
    setText('tttStatus', '等待对手加入...');
    cells.forEach(function(c) { c.style.pointerEvents = 'none'; });
  } else if (isMyTurn) {
    setText('tttStatus', '你的回合');
    cells.forEach(function(c, i) { c.style.pointerEvents = board[i] ? 'none' : 'auto'; });
  } else {
    setText('tttStatus', '等待对手...');
    cells.forEach(function(c) { c.style.pointerEvents = 'none'; });
  }
}

async function submitTTT(roomId, index) {
  if (!currentGameId) return;
  var game = AV.Object.createWithoutData('Game', currentGameId);
  await game.fetch();
  var user = getCurrentUser();
  if (game.get('currentTurn') !== user.id) return;
  var board = game.get('board') || [];
  if (board[index]) return;
  var symbol = game.get('player1') === user.id ? 'x' : 'o';
  board[index] = symbol;
  var moveCount = (game.get('moveCount') || 0) + 1;

  var winLines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  var winner = null, winLine = null;
  winLines.forEach(function(line) {
    if (board[line[0]] && board[line[0]] === board[line[1]] && board[line[0]] === board[line[2]]) {
      winner = board[line[0]];
      winLine = line;
    }
  });

  var otherPlayer = game.get('player1') === user.id ? game.get('player2') : game.get('player1');
  game.set('board', board);
  game.set('moveCount', moveCount);

  if (winner) {
    var winnerId = winner === symbol ? user.id : otherPlayer;
    game.set('status', 'finished');
    game.set('winner', winnerId);
    game.set('winLine', winLine);
    await sendSystemMessage(roomId, '❌ 井字棋: ' + (winnerId === user.id ? '你' : '对手') + ' 赢了！');
  } else if (moveCount >= 9) {
    game.set('status', 'finished');
    game.set('winner', 'draw');
    await sendSystemMessage(roomId, '❌ 井字棋: 平局！');
  } else {
    game.set('currentTurn', otherPlayer);
  }
  await game.save();
}

// ============================================
// 通用工具
// ============================================
function setText(id, text) {
  var el = document.getElementById(id);
  if (el) el.textContent = text;
}

function modalShow(id) {
  document.getElementById(id).classList.add('active');
}

function closeAllModals() {
  stopGamePoller();
  document.querySelectorAll('.modal-backdrop').forEach(function(m) { m.classList.remove('active'); });
  currentGameId = null;
}

function startGamePoller(gameId, callback) {
  stopGamePoller();
  currentGamePoller = setInterval(async function() {
    var result = await fetchGameData(gameId);
    if (result) callback(result.data);
  }, 1200);
}

function stopGamePoller() {
  if (currentGamePoller) { clearInterval(currentGamePoller); currentGamePoller = null; }
}

async function startGame(roomId, gameType) {
  if (gameType === 'rps') await startRPS(roomId);
  else if (gameType === 'dice') await startDice(roomId);
  else if (gameType === 'guess') await startGuess(roomId);
  else if (gameType === 'tictactoe') await startTTT(roomId);
}
