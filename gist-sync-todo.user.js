// ==UserScript==
// @name         Claude AI - Gist Sync Todo
// @namespace    https://github.com/gigax2/gist-sync-todo-userscript
// @version      5.8
// @description  Draggable Gist-synced todo list with native CSS auto-sizing for snug single-line textareas.
// @author       Gemini
// @match        https://claude.ai/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_xmlhttpRequest
// @connect      api.github.com
// @connect      gist.githubusercontent.com
// @homepageURL  https://github.com/gigax2/gist-sync-todo-userscript
// @updateURL    https://raw.githubusercontent.com/gigax2/gist-sync-todo-userscript/main/gist-sync-todo.user.js
// @downloadURL  https://raw.githubusercontent.com/gigax2/gist-sync-todo-userscript/main/gist-sync-todo.user.js
// ==/UserScript==

(function() {
    'use strict';

    // Shared with the VS Code extension and the Android app: an array of {text, completed}.
    const FILE_NAME = 'claude_todos.json';
    const REFRESH_MS = 300000;

    // Styles
    const style = document.createElement('style');
    style.textContent = `
        #todo-container {
            position: fixed; top: 12px; right: 250px; z-index: 9999; background: #fff;
            border: 1px solid #000; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            width: 340px; font-family: -apple-system, system-ui, sans-serif; color: #000; overflow: hidden;
        }
        #todo-header {
            height: 32px; padding: 0 12px; background: #000; color: #fff; cursor: move;
            font-weight: 700; display: flex; align-items: center; justify-content: space-between;
            font-size: 12px; box-sizing: border-box; user-select: none;
        }
        .header-actions { display: flex; gap: 8px; align-items: center; height: 100%; }
        #sync-indicator { font-size: 9px; color: #4ade80; display: none; }
        #settings-btn, #export-btn, #todo-toggle { background: transparent; color: #fff; border: none; cursor: pointer; }
        #export-btn { background: #333; padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 600; }
        #todo-toggle { font-size: 10px; padding: 4px; }
        #todo-content { display: block; padding: 8px; }
        #main-view { display: block; }
        #settings-view { display: none; padding: 4px; }
        #todo-list { list-style: none; padding: 0; margin: 0; max-height: 400px; overflow-y: auto; }
        #todo-empty { font-size: 12px; color: #666; margin: 2px 0 8px; display: none; }
        .todo-item, #todo-input-row { display: flex; align-items: center; margin-bottom: 6px; gap: 8px; }
        .todo-item input[type="checkbox"], .fake-bullet { width: 12px; height: 12px; cursor: pointer; flex-shrink: 0; accent-color: #000; }
        .fake-bullet { border: 1px solid #000; border-radius: 2px; background: #000; }
        .todo-edit-area, #todo-input {
            flex-grow: 1; border: 1px solid #999; background: #fff; font-size: 16px; line-height: 1.3;
            color: #000; padding: 2px 6px; resize: none; overflow: hidden; width: 100%;
            box-sizing: border-box; border-radius: 3px; font-family: inherit;
            field-sizing: content;
        }
        .todo-completed { text-decoration: line-through 2px solid #ef4444; opacity: 0.5; }
        .delete-btn { background: transparent; border: none; color: #ccc; cursor: pointer; font-size: 18px; padding: 0 4px; display: flex; align-items: center; justify-content: center; }
        .delete-btn:hover { color: #000; }
        #add-btn { padding: 0 12px; background: #000; color: #fff; border: none; border-radius: 3px; cursor: pointer; font-size: 11px; font-weight: 700; height: 28px; }
        .settings-label { display: block; font-size: 11px; font-weight: 700; margin: 8px 0 4px; color: #333; }
        .settings-input { width: 100%; box-sizing: border-box; padding: 6px; border: 1px solid #999; border-radius: 3px; margin-bottom: 12px; }
        #save-settings-btn { width: 100%; padding: 8px; background: #000; color: #fff; border: none; border-radius: 3px; cursor: pointer; font-weight: 700; }
    `;
    document.head.appendChild(style);

    // DOM Structure
    const container = document.createElement('div');
    container.id = 'todo-container';
    container.innerHTML = `
        <div id="todo-header">
            <span>TASKS</span>
            <div class="header-actions">
                <span id="sync-indicator">SYNCED</span>
                <button id="settings-btn" title="Settings">⚙</button>
                <button id="export-btn" title="Copy as Markdown">Copy</button>
                <button id="todo-toggle" title="Toggle Window">▲</button>
            </div>
        </div>
        <div id="todo-content">
            <div id="main-view">
                <ul id="todo-list"></ul>
                <p id="todo-empty"></p>
                <div id="todo-input-row">
                    <div class="fake-bullet"></div>
                    <textarea id="todo-input" placeholder="new todo" rows="1"></textarea>
                    <button id="add-btn">ADD</button>
                </div>
            </div>
            <div id="settings-view">
                <label class="settings-label">GITHUB TOKEN (gist scope)</label>
                <input type="password" id="gh-token-input" class="settings-input" autocomplete="off">
                <label class="settings-label">GIST ID OR URL</label>
                <input type="text" id="gist-id-input" class="settings-input" placeholder="https://gist.github.com/you/abc123...">
                <button id="save-settings-btn">SAVE & RELOAD</button>
            </div>
        </div>
    `;
    document.body.appendChild(container);

    // Restore Saved Position
    const savedLeft = GM_getValue('todo_pos_left', null);
    const savedTop = GM_getValue('todo_pos_top', null);
    if (savedLeft !== null && savedTop !== null) {
        container.style.right = 'auto';
        container.style.left = savedLeft + 'px';
        container.style.top = savedTop + 'px';
    }

    // Elements & State
    const header = document.getElementById('todo-header');
    const content = document.getElementById('todo-content');
    const mainView = document.getElementById('main-view');
    const settingsView = document.getElementById('settings-view');
    const list = document.getElementById('todo-list');
    const empty = document.getElementById('todo-empty');
    const input = document.getElementById('todo-input');
    const addBtn = document.getElementById('add-btn');
    const exportBtn = document.getElementById('export-btn');
    const settingsBtn = document.getElementById('settings-btn');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const syncIndicator = document.getElementById('sync-indicator');
    const toggleBtn = document.getElementById('todo-toggle');

    let todos = [];
    let initialLoadDone = false;
    let saveChain = Promise.resolve();
    let pendingSaves = 0;
    let statusTimer;

    const getGistId = () => GM_getValue('gist_id', '');
    const getToken = () => GM_getValue('gh_token', '');
    const isConfigured = () => !!(getToken() && getGistId());
    const isEditing = () => document.activeElement && document.activeElement.classList.contains('todo-edit-area');

    // Accepts a bare Gist ID or a full Gist URL and returns the ID.
    const cleanGistId = (raw) => (raw || '').trim().replace(/\/+$/, '').split('/').pop();

    // Dragging Logic
    let isDragging = false, startX, startY, initialLeft, initialTop;

    header.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;

        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;

        const rect = container.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        container.style.right = 'auto';
        container.style.left = initialLeft + 'px';
        container.style.top = initialTop + 'px';

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        e.preventDefault();
    });

    function onMouseMove(e) {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        container.style.left = (initialLeft + dx) + 'px';
        container.style.top = (initialTop + dy) + 'px';
    }

    function onMouseUp() {
        if (!isDragging) return;
        isDragging = false;
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        GM_setValue('todo_pos_left', container.offsetLeft);
        GM_setValue('todo_pos_top', container.offsetTop);
    }

    // "SAVING..." stays up until the save finishes; other states fade after 2.5s.
    function showSyncStatus(text, color = "#4ade80", sticky = false) {
        syncIndicator.innerText = text;
        syncIndicator.style.color = color;
        syncIndicator.style.display = "inline";
        clearTimeout(statusTimer);
        if (!sticky) statusTimer = setTimeout(() => syncIndicator.style.display = "none", 2500);
    }

    // GM_xmlhttpRequest as a promise; resolves with the response, rejects on network failure.
    function request(method, url, body) {
        return new Promise((resolve, reject) => {
            const headers = { "Accept": "application/vnd.github+json" };
            if (url.startsWith('https://api.github.com/')) headers["Authorization"] = `token ${getToken()}`;
            if (body) headers["Content-Type"] = "application/json";
            GM_xmlhttpRequest({
                method, url, headers,
                data: body ? JSON.stringify(body) : undefined,
                timeout: 20000,
                onload: resolve,
                onerror: reject,
                ontimeout: reject
            });
        });
    }

    async function loadData(isBackground = false) {
        if (!isConfigured()) {
            renderTodos();
            if (!isBackground) showSettings();
            return;
        }
        // Don't overwrite an edit in progress or a save that hasn't reached GitHub yet.
        if (isBackground && (isEditing() || pendingSaves > 0)) return;

        let res;
        try {
            res = await request("GET", `https://api.github.com/gists/${getGistId()}`);
        } catch (e) {
            showSyncStatus("NETWORK ERROR", "#ef4444");
            return;
        }

        if (res.status === 200) {
            try {
                const data = JSON.parse(res.responseText);
                const file = data.files && data.files[FILE_NAME];
                let remote = [];
                if (file) {
                    // Large gist files are truncated in the API response.
                    const text = file.truncated ? (await request("GET", file.raw_url)).responseText : file.content;
                    remote = JSON.parse(text || '[]');
                }
                if (!isEditing() && pendingSaves === 0) {
                    todos = Array.isArray(remote) ? remote : [];
                    initialLoadDone = true;
                    renderTodos();
                }
                if (!isBackground) showSyncStatus("SYNCED");
            } catch (e) {
                showSyncStatus("PARSE ERROR", "#ef4444");
            }
        } else if (res.status === 401 || res.status === 404) {
            showSyncStatus("AUTH/GIST ERROR", "#ef4444");
            if (!isBackground) showSettings();
        } else {
            showSyncStatus("API ERROR", "#ef4444");
        }
    }

    // Saves run one after another, so a slow PATCH can't overwrite a newer one.
    function saveTodos() {
        if (!isConfigured()) return;
        const snapshot = JSON.stringify(todos, null, 2);
        pendingSaves++;
        showSyncStatus("SAVING...", "#fbbf24", true);
        saveChain = saveChain.then(async () => {
            try {
                const r = await request("PATCH", `https://api.github.com/gists/${getGistId()}`,
                    { files: { [FILE_NAME]: { content: snapshot } } });
                if (r.status === 200) {
                    if (pendingSaves === 1) showSyncStatus("SAVED");
                } else if (r.status === 401 || r.status === 404) {
                    showSyncStatus("AUTH/GIST ERROR", "#ef4444");
                } else {
                    showSyncStatus(`SAVE ERROR ${r.status}`, "#ef4444");
                }
            } catch (e) {
                showSyncStatus("NETWORK ERROR", "#ef4444");
            } finally {
                pendingSaves--;
            }
        });
    }

    function renderTodos() {
        list.innerHTML = '';
        empty.innerText = !isConfigured() ? 'Add your GitHub token and Gist in Settings (⚙)'
            : initialLoadDone ? 'No todos yet' : 'Loading…';
        empty.style.display = todos.length ? 'none' : 'block';

        todos.forEach((t, i) => {
            const li = document.createElement('li');
            li.className = 'todo-item';

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = !!t.completed;
            cb.onclick = () => {
                todos[i].completed = cb.checked;
                saveTodos();
                renderTodos();
            };

            const ea = document.createElement('textarea');
            ea.className = `todo-edit-area ${t.completed ? 'todo-completed' : ''}`;
            ea.value = t.text || '';
            ea.rows = 1;
            ea.spellcheck = false;
            let original = ea.value;

            ea.oninput = () => {
                todos[i].text = ea.value;
            };

            // Save on blur only when the text changed.
            ea.onblur = () => {
                if (ea.value !== original) {
                    original = ea.value;
                    saveTodos();
                }
            };

            const del = document.createElement('button');
            del.className = 'delete-btn';
            del.title = 'Delete';
            del.innerText = '×';
            del.onclick = () => {
                todos.splice(i, 1);
                saveTodos();
                renderTodos();
            };

            li.append(cb, ea, del);
            list.appendChild(li);
        });
    }

    const showSettings = () => {
        mainView.style.display = 'none';
        settingsView.style.display = 'block';
        document.getElementById('gh-token-input').value = getToken();
        document.getElementById('gist-id-input').value = getGistId();
        content.style.display = 'block';
        toggleBtn.innerText = '▲';
    };

    const showMain = () => {
        settingsView.style.display = 'none';
        mainView.style.display = 'block';
        renderTodos();
    };

    settingsBtn.onclick = (e) => {
        e.stopPropagation();
        settingsView.style.display === 'block' ? showMain() : showSettings();
    };

    saveSettingsBtn.onclick = () => {
        const nt = document.getElementById('gh-token-input').value.trim();
        const ng = cleanGistId(document.getElementById('gist-id-input').value);
        if (nt) GM_setValue('gh_token', nt);
        if (ng) GM_setValue('gist_id', ng);
        initialLoadDone = false;
        showMain();
        loadData(false);
    };

    exportBtn.onclick = (e) => {
        e.stopPropagation();
        const markdownText = todos.map(t => `- [${t.completed ? 'x' : ' '}] ${t.text || ''}`).join('\n');
        navigator.clipboard.writeText(markdownText).then(() => {
            exportBtn.innerText = 'COPIED!';
            setTimeout(() => exportBtn.innerText = 'Copy', 1500);
        });
    };

    toggleBtn.onclick = (e) => {
        e.stopPropagation();
        const hidden = content.style.display === 'none';
        content.style.display = hidden ? 'block' : 'none';
        toggleBtn.innerText = hidden ? '▲' : '▼';
    };

    addBtn.onclick = () => {
        const val = input.value.trim();
        if (!val) return;
        val.split('\n').forEach(line => {
            const clean = line.replace(/^\s*-\s+/, '').trim();
            if (clean) todos.push({ text: clean, completed: false });
        });
        input.value = '';
        saveTodos();
        renderTodos();
    };

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            addBtn.click();
        }
    });

    // Initialize
    loadData(false);
    setInterval(() => loadData(true), REFRESH_MS);
    // Pick up changes made on other devices when you come back to the tab.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') loadData(true);
    });
})();
