'use strict';

const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);

const loginView = $('login-view');
const connectedView = $('connected-view');
const settingsView = $('settings-view');
const settingsBtn = $('settings-btn');
const badge = $('status-badge');

function showConnected(email, devices) {
    loginView.hidden = true;
    settingsView.hidden = true;
    connectedView.hidden = false;
    settingsBtn.hidden = false;
    badge.textContent = 'connected';
    badge.className = 'badge ok';
    $('account-email').textContent = email || '';
    renderDevices(devices);
}

function showLogin(lastLogout) {
    connectedView.hidden = true;
    settingsView.hidden = true;
    settingsBtn.hidden = true;
    loginView.hidden = false;
    badge.textContent = 'signed out';
    badge.className = 'badge off';
    if (lastLogout) {
        $('login-error').textContent = 'Signed out automatically on ' +
            new Date(lastLogout.time).toLocaleString() + ' (' + lastLogout.reason + ').';
        $('login-error').hidden = false;
    }
}

function renderDevices(devices) {
    const list = $('device-list');
    list.innerHTML = '';
    if (!devices || devices.length === 0) {
        const li = document.createElement('li');
        li.className = 'empty';
        li.textContent = 'No devices online.';
        list.appendChild(li);
        return;
    }
    for (const d of devices) {
        const li = document.createElement('li');
        const dot = document.createElement('span');
        dot.className = 'dot';
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = d.name || d.id;
        const type = document.createElement('span');
        type.className = 'type';
        type.textContent = d.type || '';
        li.append(dot, name, type);
        list.appendChild(li);
    }
}

async function refreshDevices() {
    $('device-error').hidden = true;
    const res = await send({ type: 'listDevices' });
    if (res && res.ok) renderDevices(res.devices);
    else if (res && res.needsLogin) showLogin((await send({ type: 'popup:status' })).lastLogout);
    else {
        $('device-error').textContent = 'Could not load devices: ' + ((res && res.error) || 'unknown');
        $('device-error').hidden = false;
    }
}

$('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('login-btn');
    const err = $('login-error');
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Connecting…';
    const emailValue = $('email').value.trim();
    const res = await send({ type: 'popup:login', email: emailValue, password: $('password').value });
    btn.disabled = false;
    btn.textContent = 'Connect';
    if (res && res.ok) {
        send({ type: 'settings:setRememberedEmail', value: $('opt-remember-email').checked ? emailValue : '' });
        showConnected(emailValue, res.devices);
    } else {
        err.textContent = 'Login failed: ' + ((res && res.error) || 'unknown error');
        err.hidden = false;
    }
});

$('logout-btn').addEventListener('click', async () => {
    await send({ type: 'popup:logout' });
    showLogin();
});

$('refresh-btn').addEventListener('click', refreshDevices);

$('settings-btn').addEventListener('click', () => {
    // Toggle: pressing it again while already in settings goes back, same as
    // the back button, so there are two ways in and both ways out.
    const enteringSettings = settingsView.hidden;
    connectedView.hidden = enteringSettings;
    settingsView.hidden = !enteringSettings;
});

$('settings-back-btn').addEventListener('click', () => {
    settingsView.hidden = true;
    connectedView.hidden = false;
});

// Theme control
async function initTheme() {
    const toggle = $('theme-toggle');
    const mark = (value) => {
        for (const b of toggle.querySelectorAll('button')) {
            b.setAttribute('aria-pressed', String(b.dataset.themeValue === value));
        }
    };
    mark(await window.MyJDTheme.loadAndApply());
    toggle.addEventListener('click', async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const value = btn.dataset.themeValue;
        mark(value);
        await window.MyJDTheme.setTheme(value);
    });
}

// Remember-email pre-fill (login form)
async function initRememberEmail() {
    const res = await send({ type: 'settings:get' });
    const remembered = (res && res.settings && res.settings.rememberedEmail) || '';
    if (remembered) {
        $('email').value = remembered;
        $('opt-remember-email').checked = true;
    }
    // Else: leave the checkbox at its HTML default (checked) and the field empty.
}

// Auto-send setting
async function initAutoSendSetting() {
    const checkbox = $('opt-autosend');
    const res = await send({ type: 'settings:get' });
    checkbox.checked = !!(res && res.settings && res.settings.autoSend);
    checkbox.addEventListener('change', () => {
        send({ type: 'settings:setAutoSend', value: checkbox.checked });
    });
}

// Clipboard observer setting
async function initClipboardObserverSetting() {
    const checkbox = $('opt-clipboard');
    const res = await send({ type: 'settings:get' });
    checkbox.checked = !!(res && res.settings && res.settings.clipboardObserver);
    checkbox.addEventListener('change', () => {
        send({ type: 'settings:setClipboardObserver', value: checkbox.checked });
    });
}

// Initial state
(async () => {
    initTheme();
    initRememberEmail();
    initAutoSendSetting();
    initClipboardObserverSetting();
    const status = await send({ type: 'popup:status' });
    if (status && status.connected) {
        showConnected(status.email, null);
        refreshDevices();
    } else {
        showLogin(status && status.lastLogout);
    }
})();
