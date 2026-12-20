/* Touch controls share remote actions and the existing source verification flow. */
(function () {
    'use strict';
    var root = document.documentElement;
    var remote, pad, toggle, editor;
    var colors = {r:KEY.RED, g:KEY.GREEN, y:KEY.YELLOW, b:KEY.BLUE, OK:KEY.ENTER,
        INFO:KEY.INFO, '↩':KEY.BACK, '◀':KEY.LEFT, '▶':KEY.RIGHT, '▲':KEY.UP};

    function press(code) {
        onKey({keyCode:code, type:'keydown', preventDefault:function () {}});
    }
    function layout() {
        var w = window.innerWidth, h = window.innerHeight;
        var portrait = h >= w;
        var scale = Math.min(w / 1280, h / 720);
        var top = portrait ? 0 : (h - 720 * scale) / 2;
        document.body.style.transform = 'translate(' + ((w - 1280 * scale) / 2) + 'px,' + top + 'px) scale(' + scale + ')';
        remote.style.top = portrait ? Math.floor(720 * scale) + 'px' : 'auto';
        remote.classList.toggle('portrait', portrait);
        if (portrait) remote.classList.remove('expanded');
    }
    function enable() {
        if (remote) return;
        root.classList.add('fox-touch');
        remote = document.createElement('nav');
        remote.id = 'touch-remote';
        remote.dir = 'ltr';
        toggle = document.createElement('button');
        toggle.textContent = '☰';
        toggle.setAttribute('aria-label','Remote / الريموت');
        toggle.onclick = function () { remote.classList.toggle('expanded'); };
        remote.appendChild(toggle);
        pad = document.createElement('div');
        remote.appendChild(pad);
        var keys = [
            ['↩','BACK'],['▲','UP'],['☰','MENU'],
            ['◀','LEFT'],['OK','ENTER'],['▶','RIGHT'],
            ['− CH','CH_DOWN'],['▼','DOWN'],['CH +','CH_UP'],
            ['⏪','RW'],['⏯','PLAYPAUSE'],['⏩','FF'],
            ['●','RED'],['●','GREEN'],['●','YELLOW'],['●','BLUE'],['ⓘ','INFO']
        ];
        keys.forEach(function (key) {
            var button = document.createElement('button');
            button.textContent = key[0];
            button.className = 'touch-' + key[1];
            button.setAttribute('aria-label',key[1]);
            button.onclick = function () { press(KEY[key[1]]); };
            pad.appendChild(button);
        });
        // The remote stays at device resolution outside the scaled TV canvas.
        root.appendChild(remote);
        window.addEventListener('resize', layout);
        document.addEventListener('click', tap, true);
        var gesture;
        document.body.addEventListener('touchstart', function (e) {
            gesture = null;
            if (e.touches.length !== 1 || state.screen !== 'browse' || state.modal || state.quick || state.moving) return;
            var list = e.target.closest('#channel-list, #group-list');
            if (list) gesture = {ctx:state.ctx, list:list, x:e.touches[0].clientX, y:e.touches[0].clientY};
        });
        document.body.addEventListener('touchend', function (e) {
            var start = gesture;
            gesture = null;
            if (!start || state.screen !== 'browse' || start.ctx !== state.ctx || state.ctx.loading || state.modal || state.quick) return;
            var delta = start.y - e.changedTouches[0].clientY;
            e.preventDefault();
            if (Math.abs(delta) < 28) {
                if (Math.abs(delta) < 10 && Math.abs(start.x - e.changedTouches[0].clientX) < 10) tap(e);
                return;
            }
            if (start.list.id === 'group-list') {
                focusGroups();
                press(delta > 0 ? KEY.DOWN : KEY.UP);
            } else {
                if (state.ctx.focus === 'groups') focusItems();
                if (state.ctx.focus === 'items') press(delta > 0 ? KEY.CH_DOWN : KEY.CH_UP);
            }
        });
        document.body.addEventListener('touchcancel', function () { gesture = null; });
        layout();
    }
    function index(el) { return Array.prototype.indexOf.call(el.parentNode.children, el); }

    function edit(input) {
        var field = input.getAttribute('data-key');
        var form = state.form;
        var search = input.id === 'search';
        var box = document.createElement('form');
        box.id = 'touch-editor';
        var label = document.createElement('label');
        label.textContent = search ? t('Search') : input.parentNode.querySelector('label').textContent;
        var text = document.createElement('input');
        text.type = input.type;
        text.value = input.value;
        text.maxLength = search ? 100 : 4096;
        text.autocomplete = 'off';
        text.autocapitalize = 'none';
        text.spellcheck = false;
        text.dir = 'auto';
        label.appendChild(text);
        box.appendChild(label);
        function finish(save) {
            if (!editor) return;
            editor = null;
            box.parentNode.removeChild(box);
            if (!save) return;
            if (search) setQuery(text.value);
            else if (form === state.form) {
                form.values[field] = text.value;
                form.err = null;
                renderForm();
            }
        }
        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = t('Cancel');
        cancel.onclick = function () { finish(false); };
        var ok = document.createElement('button');
        ok.type = 'submit';
        ok.textContent = 'OK';
        box.appendChild(cancel);
        box.appendChild(ok);
        box.onsubmit = function (e) { e.preventDefault(); finish(true); };
        box.onkeydown = function (e) {
            e.stopPropagation();
            if (e.keyCode === 27) finish(false);
        };
        editor = box;
        root.appendChild(box);
        text.focus();
    }
    function tap(e) {
        var el = e.target;
        if (remote.contains(el) || editor || hoSearchPad.isOpen()) return;
        if ($('splash') && !$('splash').classList.contains('out')) {
            e.stopPropagation();
            return;
        }
        var row = el.closest('li, .row, .h');
        var button = el.closest('.btn');
        if (state.qr) {
            if (el === $('qr') || el.closest('#qr-cancel')) closeQr();
            return;
        }
        if (state.acct) { closeAcct(); return; }
        if (state.modal) {
            if (!state.modal.sidebar && button && button.parentNode === $('modal-btns')) {
                state.modal.i = index(button);
                onModalKey(KEY.ENTER);
            }
            return;
        }
        if (state.themePick) {
            var theme = el.closest('#theme-grid > *');
            if (theme) { applySetting('theme', activeThemes()[index(theme)][0]); closeThemes(true); }
            return;
        }
        if (state.quick) {
            if (row && row.parentNode === $('quick-ul')) {
                state.quick.i = index(row);
                onQuickKey(KEY.ENTER);
            }
            return;
        }
        if (row && row.classList.contains('h')) {
            var hints = HINTS[row.parentNode.getAttribute('data-h')] || [];
            var hint = hints[index(row)];
            if (hint && colors[hint[0]]) press(colors[hint[0]]);
            return;
        }
        if (state.screen === 'form' && row && row.parentNode === $('form-rows') && !state.loadingOn) {
            e.preventDefault();
            e.stopPropagation();
            state.fi = index(row);
            var input = row.querySelector('input');
            if (input) { edit(input); return; }
            if (row.classList.contains('actions') && !button) return;
            if (button) state.fa = index(button);
            onFormKey(KEY.ENTER);
        } else if (state.screen === 'browse' && state.ctx && !state.moving) {
            var ctx = state.ctx;
            if (el === $('search')) {
                e.preventDefault();
                e.stopPropagation();
                edit(el);
            } else if (row && !row.classList.contains('empty') && !ctx.loading) {
                if (row.parentNode === $('group-list')) {
                    ctx.focus = 'groups';
                    move(ctx.gws + index(row) - ctx.gi);
                    renderBrowse();
                    focusItems();
                } else if (row.parentNode === $('channel-list')) {
                    ctx.ci = ctx.ws + index(row);
                    if (ctx.focus === 'groups') focusItems();
                    if (ctx.focus === 'items') enterSelected();
                }
            }
        } else if (state.screen === 'player') {
            if (state.chOpen || state.gOpen) {
                if (!row) return;
                var channels = state.chOpen;
                if (row.parentNode !== $(channels ? 'chlist-ul' : 'guide-ul')) return;
                var prop = channels ? 'chIdx' : 'gIdx';
                var list = channels ? chItems() : state.gList;
                if (!list || !list.length) return;
                state[prop] = Math.max(0, Math.min(state[prop] - 4, list.length - 9)) + index(row);
                press(KEY.ENTER);
            } else if (el === $('html-video') || el === $('fox-ce-video')) press(KEY.ENTER);
        }
    }
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) enable();
    else document.addEventListener('touchstart', enable, true);
})();
