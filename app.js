/* =============================================
   BLE 环境控制器 — 应用逻辑
   ============================================= */

/* ---------- State ---------- */
const state = {
  device: null,
  server: null,
  service: null,
  characteristics: {
    temperature: null,
    humidity: null,
    fan: null,
  },
  connected: false,
  scanning: false,

  /* Current values sent / received */
  temperature: null,
  humidity: null,
  fanOn: false,

  /* Configurable UUIDs */
  serviceUUID:   '19B10000-E8F2-537E-4F6C-D104768A1214',
  tempCharUUID:  '19B10001-E8F2-537E-4F6C-D104768A1214',
  humiCharUUID:  '19B10002-E8F2-537E-4F6C-D104768A1214',
  fanCharUUID:   '19B10003-E8F2-537E-4F6C-D104768A1214',
};

/* ---------- DOM references ---------- */
const $ = (id) => document.getElementById(id);
const connectBtn    = $('connectBtn');
const statusDot     = $('statusDot');
const statusLabel   = $('statusLabel');

/* Temperature maximum */
const tempValue     = $('tempValue');
const tempUp        = $('tempUp');
const tempDown      = $('tempDown');

/* Humidity maximum */
const humiValue     = $('humiValue');
const humiUp        = $('humiUp');
const humiDown      = $('humiDown');

/* Fan */
const fanToggle     = $('fanToggle');
const fanToggleLabel = $('fanToggleLabel');
const fanStatusLabel = $('fanStatusLabel');
const fanCard       = $('fanCard');

/* Config */
const configToggle  = $('configToggle');
const configPanel   = $('configPanel');
const configSection = document.querySelector('.config-section');
const applyConfigBtn = $('applyConfigBtn');

/* Log */
const logList       = $('logList');
const logClear      = $('logClear');

/* Toast */
let toastTimeout = null;

/* ---------- Helpers ---------- */
function log(msg, type = 'info') {
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `<span class="log-time">[${time}]</span>${msg}`;
  logList.appendChild(entry);
  logList.scrollTop = logList.scrollHeight;
  // Keep only last 50 entries
  while (logList.children.length > 50) logList.removeChild(logList.firstChild);
}

function showToast(msg) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2000);
}

function setControlsDisabled(disabled) {
  const controls = [tempUp, tempDown, humiUp, humiDown, fanToggle];
  controls.forEach(el => el.disabled = disabled);
  document.querySelectorAll('.preset-btn').forEach(el => el.disabled = disabled);
  document.querySelectorAll('.card').forEach(el => {
    el.classList.toggle('disabled', disabled);
  });
}

/* ---------- Bluetooth ---------- */
function isWebBluetoothSupported() {
  return navigator.bluetooth && typeof navigator.bluetooth.requestDevice === 'function';
}

async function connectDevice() {
  if (state.connected) {
    await disconnectDevice();
    return;
  }

  if (!isWebBluetoothSupported()) {
    showToast('当前浏览器不支持 Bluetooth');
    log('浏览器不支持 Web Bluetooth API', 'error');
    return;
  }

  state.scanning = true;
  updateUI();
  log('正在扫描蓝牙设备…', 'info');

  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [state.serviceUUID] }],
      optionalServices: [],
    });

    state.scanning = false;
    log(`已选择设备: ${device.name || '未知'}`, 'info');

    device.addEventListener('gattserverdisconnected', onDisconnected);

    const server = await device.gatt.connect();
    state.device = device;
    state.server = server;
    log('已连接 GATT 服务器', 'info');

    const service = await server.getPrimaryService(state.serviceUUID);
    state.service = service;
    log(`已获取服务: ${state.serviceUUID}`, 'info');

    /* Discover characteristics */
    const [tempChar, humiChar, fanChar] = await Promise.all([
      service.getCharacteristic(state.tempCharUUID).catch(() => null),
      service.getCharacteristic(state.humiCharUUID).catch(() => null),
      service.getCharacteristic(state.fanCharUUID).catch(() => null),
    ]);

    state.characteristics.temperature = tempChar;
    state.characteristics.humidity = humiChar;
    state.characteristics.fan = fanChar;

    if (tempChar) log('温度最大值特征 (TMAX) 已就绪', 'info');
    else log('未找到温度最大值特征 (TMAX)', 'error');

    if (humiChar) log('湿度最大值特征 (HMAX) 已就绪', 'info');
    else log('未找到湿度最大值特征 (HMAX)', 'error');

    if (fanChar) log('风扇特征已就绪', 'info');
    else log('未找到风扇特征', 'error');

    /* Start notifications for any readable/notifiable characteristics */
    for (const char of [tempChar, humiChar, fanChar]) {
      if (char && char.properties.notify) {
        char.startNotifications().catch(() => {});
        char.addEventListener('characteristicvaluechanged', (event) => {
          handleNotification(char, event.target.value);
        });
      }
    }

    state.connected = true;
    updateUI();
    setControlsDisabled(false);
    showToast('设备已连接');
    log('✅ 设备连接成功', 'received');

  } catch (err) {
    state.scanning = false;
    if (err.name === 'NotFoundError') {
      log('未选择设备', 'info');
    } else {
      log(`连接失败: ${err.message}`, 'error');
      showToast('连接失败');
      console.error(err);
    }
    updateUI();
  }
}

function onDisconnected(event) {
  log('⚠️ 设备已断开连接', 'error');
  showToast('设备已断开');
  resetConnection();
}

function resetConnection() {
  state.connected = false;
  state.device = null;
  state.server = null;
  state.service = null;
  state.characteristics = { temperature: null, humidity: null, fan: null };
  updateUI();
  setControlsDisabled(true);
}

async function disconnectDevice() {
  if (state.device && state.device.gatt) {
    try {
      state.device.gatt.disconnect();
    } catch (_) { /* ignore */ }
  }
  log('已断开连接', 'info');
  resetConnection();
}

/* ---------- Write Commands ---------- */
function encodeText(str) {
  const encoder = new TextEncoder();
  return encoder.encode(str);
}

async function writeChar(char, value, label) {
  if (!char) {
    log(`无法写入 — ${label} 特征不可用`, 'error');
    showToast(`${label} 不可用`);
    return false;
  }
  try {
    const data = typeof value === 'string' ? encodeText(value) : value;
    await char.writeValue(data);
    log(`→ ${label}: ${value}`, 'sent');
    return true;
  } catch (err) {
    log(`写入 ${label} 失败: ${err.message}`, 'error');
    showToast('发送失败');
    return false;
  }
}

async function setTemperature(value) {
  const v = Math.round(value);
  const ok = await writeChar(state.characteristics.temperature, `TMAX:${v}`, '温度最大值 (TMAX)');
  if (ok) {
    state.temperature = v;
    tempValue.textContent = v;
    log(`温度最大值设为 ${v}°C`, 'sent');
  }
}

async function setHumidity(value) {
  const v = Math.round(value);
  const ok = await writeChar(state.characteristics.humidity, `HMAX:${v}`, '湿度最大值 (HMAX)');
  if (ok) {
    state.humidity = v;
    humiValue.textContent = v;
    log(`湿度最大值设为 ${v}%`, 'sent');
  }
}

async function setFan(on) {
  const val = on ? 'FAN:1' : 'FAN:0';
  const ok = await writeChar(state.characteristics.fan, val, '风扇');
  if (ok) {
    state.fanOn = on;
    updateFanUI();
    log(`风扇 ${on ? '开启' : '关闭'}`, 'sent');
  }
}

/* ---------- Notification Handling ---------- */
function handleNotification(char, dataView) {
  let str = '';
  try {
    const decoder = new TextDecoder('utf-8');
    str = decoder.decode(dataView).trim();
  } catch (_) {
    return;
  }

  log(`← ${str}`, 'received');

  if (str.startsWith('TMAX:')) {
    const val = parseInt(str.slice(5), 10);
    if (!isNaN(val)) {
      state.temperature = val;
      tempValue.textContent = val;
    }
  } else if (str.startsWith('HMAX:')) {
    const val = parseInt(str.slice(5), 10);
    if (!isNaN(val)) {
      state.humidity = val;
      humiValue.textContent = val;
    }
  } else if (str.startsWith('FAN:')) {
    const on = str.slice(4) === '1';
    state.fanOn = on;
    updateFanUI();
  }
}

/* ---------- UI Updates ---------- */
function updateUI() {
  if (state.scanning) {
    document.body.classList.add('scanning');
    statusDot.className = 'status-dot';
    statusLabel.textContent = '扫描中…';
    connectBtn.disabled = true;
    connectBtn.innerHTML = '<span class="btn-icon">⌛</span><span class="btn-text">扫描中…</span>';
    return;
  }

  document.body.classList.remove('scanning');

  if (state.connected) {
    statusDot.className = 'status-dot connected';
    statusLabel.textContent = '已连接';
    connectBtn.disabled = false;
    connectBtn.className = 'btn btn-danger';
    connectBtn.innerHTML = '<span class="btn-icon">✕</span><span class="btn-text">断开连接</span>';
    document.querySelectorAll('.card').forEach(el => el.classList.remove('disabled'));
  } else {
    statusDot.className = 'status-dot';
    statusLabel.textContent = '未连接';
    connectBtn.disabled = false;
    connectBtn.className = 'btn btn-primary';
    connectBtn.innerHTML = '<span class="btn-icon">🔗</span><span class="btn-text">连接设备</span>';
  }
}

function updateFanUI() {
  fanToggle.classList.toggle('active', state.fanOn);
  fanToggleLabel.textContent = state.fanOn ? '开启' : '关闭';
  fanStatusLabel.textContent = state.fanOn ? '运行中' : '已关闭';
  fanCard.classList.toggle('fan-on', state.fanOn);
}

/* ---------- Event Handlers ---------- */
// Connect / Disconnect
connectBtn.addEventListener('click', connectDevice);

// Temperature maximum
tempUp.addEventListener('click', () => {
  const cur = state.temperature ?? 22;
  setTemperature(Math.min(cur + 1, 40));
});
tempDown.addEventListener('click', () => {
  const cur = state.temperature ?? 22;
  setTemperature(Math.max(cur - 1, 0));
});

// Humidity maximum
humiUp.addEventListener('click', () => {
  const cur = state.humidity ?? 50;
  setHumidity(Math.min(cur + 5, 100));
});
humiDown.addEventListener('click', () => {
  const cur = state.humidity ?? 50;
  setHumidity(Math.max(cur - 5, 0));
});

// Fan
fanToggle.addEventListener('click', () => {
  setFan(!state.fanOn);
});

// Presets
document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.target;
    const value = parseInt(btn.dataset.value, 10);
    if (target === 'temp') setTemperature(value);
    else if (target === 'humi') setHumidity(value);
  });
});

// Config
configToggle.addEventListener('click', () => {
  configSection.classList.toggle('open');
});

applyConfigBtn.addEventListener('click', () => {
  const su = $('configServiceUUID').value.trim();
  const tu = $('configTempUUID').value.trim();
  const hu = $('configHumiUUID').value.trim();
  const fu = $('configFanUUID').value.trim();
  if (su) state.serviceUUID = su;
  if (tu) state.tempCharUUID = tu;
  if (hu) state.humiCharUUID = hu;
  if (fu) state.fanCharUUID = fu;
  log(`UUID 已更新: service=${su}, temp=${tu}, humi=${hu}, fan=${fu}`, 'info');
  showToast('配置已应用');
});

// Log clear
logClear.addEventListener('click', () => {
  logList.innerHTML = '';
});

/* ---------- Init ---------- */
function init() {
  /* Check BLE support */
  const overlay = $('unsupportedOverlay');
  if (!isWebBluetoothSupported()) {
    overlay.classList.add('visible');
    connectBtn.disabled = true;
    return;
  }
  overlay.classList.remove('visible');

  /* Set initial UI */
  updateUI();
  setControlsDisabled(true);
  log('应用已启动，点击「连接设备」搜索蓝牙', 'info');
}

// Load saved UUIDs from localStorage if available
function loadConfig() {
  try {
    const saved = localStorage.getItem('ble_controller_config');
    if (saved) {
      const cfg = JSON.parse(saved);
      state.serviceUUID = cfg.serviceUUID || state.serviceUUID;
      state.tempCharUUID = cfg.tempCharUUID || state.tempCharUUID;
      state.humiCharUUID = cfg.humiCharUUID || state.humiCharUUID;
      state.fanCharUUID = cfg.fanCharUUID || state.fanCharUUID;

      $('configServiceUUID').value = state.serviceUUID;
      $('configTempUUID').value = state.tempCharUUID;
      $('configHumiUUID').value = state.humiCharUUID;
      $('configFanUUID').value = state.fanCharUUID;
    }
  } catch (_) {}
}

// Save config when applied
const origApply = applyConfigBtn.click.bind(applyConfigBtn);
applyConfigBtn.addEventListener('click', () => {
  try {
    localStorage.setItem('ble_controller_config', JSON.stringify({
      serviceUUID: state.serviceUUID,
      tempCharUUID: state.tempCharUUID,
      humiCharUUID: state.humiCharUUID,
      fanCharUUID: state.fanCharUUID,
    }));
  } catch (_) {}
});

loadConfig();
init();

/* Export for debugging */
window.__state = state;
window.__connect = connectDevice;
window.__disconnect = disconnectDevice;
window.__setTemp = setTemperature;
window.__setHumi = setHumidity;
window.__setFan = setFan;
