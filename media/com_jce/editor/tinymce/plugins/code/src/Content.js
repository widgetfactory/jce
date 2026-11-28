const Node = tinymce.html.Node;

// marks code nodes this plugin created, so a data-mce-code arriving from outside is never trusted
const CODE_KEY = Array.prototype.map.call(window.crypto.getRandomValues(new Uint32Array(4)), function (n) {
    return n.toString(36);
}).join('');

/**
 * Remove the key from html that becomes the text of a code node, eg: a code node nested in xml
 * @param {String} html
 */
function removeCodeKey(html) {
    return html.replace(/\sdata-mce-code-key="[^"]*"/g, '');
}

/**
 * Get the data-mce-code attributes for a code node created by this plugin
 * @param {String} type
 */
function codeAttributes(type) {
    return { 'data-mce-code': type, 'data-mce-code-key': CODE_KEY };
}

/**
 * Create a TinyMCE text node
 * @param {String} value
 * @param {Boolean} raw
 */
function createTextNode(value, raw) {
    var text = new Node('#text', 3);
    text.raw = raw !== false ? true : false;
    text.value = value;
    return text;
}

/**
 * Create a shortcode pre/span. This differs from the code pre as it is still contenteditable.
 * @param {String} data
 * @param {String} tag
 */
function createShortcodeHtml(editor, data, tag) {
    // decode data before re-encoding
    data = removeCodeKey(editor.dom.decode(data));

    // replace newlines with linebreaks
    data = data.replace(/[\n\r]/gi, '<br />');

    return editor.dom.createHTML(tag || 'pre', codeAttributes('shortcode'), editor.dom.encode(data));
}

/**
 * Create a code pre. This pre is not contenteditable by the editor, and plaintext-only.
 * @param {String} data
 * @param {String} type
 * @param {String} tag
 */
function createHtml(editor, data, type, tag) {
    type = type || 'script';
    tag = tag || 'pre';

    data = removeCodeKey(data);

    var code_blocks = editor.settings.code_use_blocks !== false;

    // "protect" code if we are not using code blocks
    if (!code_blocks) {
        // convert linebreaks to newlines
        data = data.replace(/<br[^>]*?>/gi, '\n');

        // create placeholder span
        return editor.dom.createHTML('img', tinymce.extend({
            src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            'data-mce-resize': 'false',
            'data-mce-type': 'placeholder',
            'data-mce-value': escape(data)
        }, codeAttributes(type)));
    }

    return editor.dom.createHTML(tag, codeAttributes(type), editor.dom.encode(data));
}

export default { CODE_KEY, codeAttributes, removeCodeKey, createTextNode, createShortcodeHtml, createHtml };
