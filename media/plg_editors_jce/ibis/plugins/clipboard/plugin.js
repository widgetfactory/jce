(function () {
    'use strict';

    /* eslint-disable */

    var DOM = ibis.DOM; ibis.each;

    function openWin(ed, cmd) {
        var title = '', ctrl;

        var msg = ed.getLang('clipboard.paste_dlg_title', 'Use %s+V on your keyboard to paste text into the window.');
        msg = msg.replace(/%s/g, ibis.isMac ? 'CMD' : 'CTRL');

        title = ed.getLang('clipboard.paste_text_desc');
        ctrl = '<textarea id="' + ed.id + '_paste_content" dir="ltr" wrap="soft" rows="14"></textarea>';

        var html = '' +
            '<div class="mceModalRow mceModalStack">' +
            '   <label for="' + ed.id + '_paste_content">' + msg + '</label>' +
            '</div>' +
            '<div class="mceModalRow">' +
            '   <div class="mceModalControl">' + ctrl + '</div>' +
            '</div>';

        ed.windowManager.open({
            title: title,
            content: html,
            size: 'mce-modal-portrait-xlarge',
            open: function () {
                var inp = DOM.get(ed.id + '_paste_content');

                window.setTimeout(function () {
                    inp.focus();
                }, 0);
            },
            buttons: [
                {
                    title: ed.getLang('cancel', 'Cancel'),
                    id: 'cancel'
                },
                {
                    title: ed.getLang('insert', 'Insert'),
                    id: 'insert',
                    onsubmit: function (e) {
                        var inp = DOM.get(ed.id + '_paste_content'), data = {};

                        data.text = inp.value;

                        ed.execCommand('mceInsertClipboardContent', false, data);
                    },
                    classes: 'primary'
                }
            ]
        });
    }

    /**
     * @package   	JCE
     * @copyright 	Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
     * @copyright   Copyright (c) 1999-2017 Ephox Corp. All rights reserved
     * @license   	GNU General Public License version 2 or later; see LICENSE.txt
     * JCE is free software. This version may have been modified pursuant
     * to the GNU General Public License, and as distributed it includes or
     * is derivative of works licensed under the GNU General Public License or
     * other free or open source software licenses.
     */

    ibis.PluginManager.add('clipboard', function (ed, url) {
        var pasteText = ed.getParam('clipboard_paste_text', 1);
        var pasteHtml = ed.getParam('clipboard_paste_html', 1);

        // plain text paste mode, forced on if paste html is disabled
        var plainTextMode = ed.settings.paste_plain_text === true;

        function setPlainTextMode(state) {
            // can't switch off if paste html is disabled
            if (!pasteHtml) {
                state = true;
            }

            plainTextMode = !!state;
            ed.settings.paste_plain_text = plainTextMode;

            ed.controlManager.setActive('pastetext', plainTextMode);
        }

        ed.onInit.add(function () {
            setPlainTextMode(plainTextMode);

            if (ed.plugins.contextmenu) {
                ed.plugins.contextmenu.onContextMenu.add(function (th, m, e) {
                    var c = ed.selection.isCollapsed();

                    if (ed.getParam('clipboard_cut', 1)) {
                        m.add({
                            title: 'advanced.cut_desc',
                            /* TODO - Change to clipboard.cut_desc */
                            icon: 'cut',
                            cmd: 'Cut'
                        }).setDisabled(c);
                    }

                    if (ed.getParam('clipboard_copy', 1)) {
                        m.add({
                            title: 'advanced.copy_desc',
                            /* TODO - Change to clipboard.copy_desc */
                            icon: 'copy',
                            cmd: 'Copy'
                        }).setDisabled(c);
                    }

                    if (pasteHtml) {
                        m.add({
                            title: 'clipboard.paste_desc',
                            icon: 'paste',
                            onclick: function () {
                                ed.execCommand('mcePaste', true);
                            }
                        });
                    }
                    if (pasteText) {
                        m.add({
                            title: 'clipboard.paste_text_desc',
                            icon: 'pastetext',
                            onclick: function () {
                                ed.execCommand('mceTogglePlainTextPaste');
                            }
                        }).setSelected(plainTextMode);
                    }
                });

            }
        });

        var FakeClipboard = ibis.clipboard.FakeClipboard;

        // marks content copied from an editor
        var internalMark = /<!--\s*x-ibis\/html\s*-->/;

        function pasteAlert() {
            var msg = ed.getLang('clipboard.paste_no_support', 'The clipboard could not be read. Please use %s+V on your keyboard to paste.');

            msg = msg.replace(/%s/g, ibis.isMac ? 'CMD' : 'CTRL');

            // remind the user that plain text mode is on
            if (plainTextMode) {
                msg += ' ' + ed.getLang('clipboard.paste_text_mode_on', 'Plain text mode is on.');
            }

            ed.windowManager.alert(msg);
        }

        // run the browser paste command, the return value is unreliable so check the command state as TinyMCE does
        function nativePaste() {
            var doc = ed.getDoc();

            ed.focus();

            try {
                doc.execCommand('Paste', false, null);

                return doc.queryCommandSupported('paste') && doc.queryCommandEnabled('paste');
            } catch (e) {
                return false;
            }
        }

        // a clipboard read is waiting for the browser
        var reading = false;

        function getItemText(item, type) {
            if (item.types.indexOf(type) === -1) {
                return Promise.resolve('');
            }

            return item.getType(type).then(function (blob) {
                return blob.text();
            });
        }

        // read html and text with the async Clipboard API
        function readClipboard() {
            var clipboard = navigator.clipboard;

            if (clipboard.read) {
                // unsanitized keeps Word markup for the paste filters (Chrome 122+, ignored elsewhere)
                return clipboard.read({ unsanitized: ['text/html'] }).then(function (items) {
                    var item = items[0];

                    if (!item) {
                        return {};
                    }

                    return Promise.all([getItemText(item, 'text/html'), getItemText(item, 'text/plain')]).then(function (values) {
                        return { html: values[0], text: values[1] };
                    });
                });
            }

            return clipboard.readText().then(function (text) {
                return { text: text };
            });
        }

        function insertClipboardData(data) {
            var html = data.html || '', text = data.text || '';

            if (!html && !text) {
                return false;
            }

            ed.focus();

            if (!html) {
                ed.execCommand('mceInsertClipboardContent', false, { text: text });
                return true;
            }

            var internal = internalMark.test(html), args = {
                content: html.replace(internalMark, ''),
                internal: internal
            };

            // use the clipboard text in plain text mode, as with a keyboard paste
            if (plainTextMode && !internal && text) {
                args.text = text;
            }

            ed.execCommand('mceInsertClipboardContent', false, args);

            return true;
        }

        // Add commands
        ed.addCommand('mcePaste', function (ui) {
            // use fake clipboard if data is available and the paste action is from a button
            if (ui && FakeClipboard.hasData()) {
                ed.execCommand('mcePasteFakeClipboard', false, { isPlainText: plainTextMode });
                return;
            }

            // native paste, eg: Firefox shows a Paste prompt then fires a paste event that the editor handles
            if (nativePaste()) {
                return;
            }

            var clipboard = navigator.clipboard;

            // otherwise use the async Clipboard API, eg: Chrome, with the keyboard as the fallback
            if (clipboard && (clipboard.read || clipboard.readText)) {
                // ignore repeat clicks while the browser is still asking
                if (reading) {
                    return;
                }

                reading = true;

                readClipboard().then(function (data) {
                    reading = false;

                    try {
                        if (!insertClipboardData(data)) {
                            pasteAlert();
                        }
                    } catch (e) {
                        // the content was read, so report the insert error instead of the alert
                        window.console && console.error(e);
                    }
                }, function () {
                    reading = false;
                    pasteAlert();
                });

                return;
            }

            pasteAlert();
        });

        ed.addCommand('mcePasteText', function (ui) {
            // use fake clipboard if data is available and the paste action is from a button
            if (ui && FakeClipboard.hasData()) {
                ed.execCommand('mcePasteFakeClipboard', false, { isPlainText: true });
                return;
            }

            return openWin(ed);
        });

        ed.addCommand('mceTogglePlainTextPaste', function () {
            setPlainTextMode(!plainTextMode);
        });

        ed.addQueryStateHandler('mceTogglePlainTextPaste', function () {
            return plainTextMode;
        });

        // Add buttons
        if (pasteHtml) {
            ed.addButton('paste', {
                title: 'clipboard.paste_desc',
                cmd: 'mcePaste',
                ui: true
            });
        }

        if (pasteText) {
            ed.addButton('pastetext', {
                title: 'clipboard.paste_text_desc',
                onclick: function (e) {
                    // Ctrl / Cmd + click opens the paste text dialog
                    if (e && (e.ctrlKey || e.metaKey)) {
                        ed.execCommand('mcePasteText', true);
                        return;
                    }

                    ed.execCommand('mceTogglePlainTextPaste');
                }
            });
        }

        if (ed.getParam('clipboard_cut', 1)) {
            ed.addButton('cut', {
                title: 'advanced.cut_desc',
                cmd: 'Cut',
                icon: 'cut'
            });
        }

        if (ed.getParam('clipboard_copy', 1)) {
            ed.addButton('copy', {
                title: 'advanced.copy_desc',
                cmd: 'Copy',
                icon: 'copy'
            });
        }
    });

})();
