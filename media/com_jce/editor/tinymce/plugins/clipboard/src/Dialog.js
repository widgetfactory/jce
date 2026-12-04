var DOM = tinymce.DOM, each = tinymce.each;

function openWin(ed, cmd) {
    var title = '', ctrl;

    var msg = ed.getLang('clipboard.paste_dlg_title', 'Use %s+V on your keyboard to paste text into the window.');
    msg = msg.replace(/%s/g, tinymce.isMac ? 'CMD' : 'CTRL');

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

export {
    openWin
};