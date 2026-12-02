/**
 * @package   	JCE
 * @copyright 	Copyright (c) 2009-2024 Ryan Demmer. All rights reserved.
 * @license   	GNU/LGPL 2.1 or later - http://www.gnu.org/licenses/old-licenses/lgpl-2.1.html
 * JCE is free software. This version may have been modified pursuant
 * to the GNU General Public License, and as distributed it includes or
 * is derivative of works licensed under the GNU General Public License or
 * other free or open source software licenses.
 */
(function () {
    var DOM = tinymce.DOM;

    var counter = 0;

    /**
      Generates an unique ID.
      @method uid
      @return {String} Virtually unique id.
    */
    function uid() {
        var guid = new Date().getTime().toString(32),
            i;

        for (i = 0; i < 5; i++) {
            guid += Math.floor(Math.random() * 65535).toString(32);
        }

        return 'wf_' + guid + (counter++).toString(32);
    }

    tinymce.PluginManager.add('preview', function (ed, url) {
        var self = this;

        function isEditorActive() {
            return DOM.hasClass(ed.getElement(), 'wf-no-editor') == false;
        }

        ed.onInit.add(function (ed) {
            if (isEditorActive() == false) {
                return;
            }

            // get the stored active tab
            var activeTab = ed.settings.active_tab || '';

            if (activeTab === "wf-editor-preview") {
                // hide editor
                ed.hide();
                // hide textarea
                DOM.hide(ed.getElement());

                self.toggle();
            }
        });

        this.hide = function () {
            DOM.hide(ed.id + '_editor_preview');
        };

        this.isHidden = function () {
            return DOM.isHidden(ed.id + '_editor_preview');
        };

        this.toggle = function () {
            var s = ed.settings;

            var element = ed.getElement();
            var container = element.parentNode;
            // get tabs header
            var header = DOM.getPrev(element, '.wf-editor-header');

            // get editor iframe height
            var ifrHeight = parseInt(DOM.get(ed.id + '_ifr').style.height, 10) || s.height;
            var preview = DOM.get(ed.id + '_editor_preview');
            var iframe = DOM.get(ed.id + '_editor_preview_iframe');

            var o = tinymce.util.Storage.getHash("TinyMCE_" + ed.id + "_size");

            if (o && o.height) {
                ifrHeight = o.height;
            }

            if (!preview) {
                // create the container
                var preview = DOM.add(container, 'div', {
                    role: 'textbox',
                    id: ed.id + '_editor_preview',
                    'class': 'wf-editor-preview'
                });

                // create iframe
                // sandboxed without allow-same-origin, so preview content cannot reach the admin page
                // popups escape the sandbox, as sites that send COOP refuse to load in a sandboxed window
                iframe = DOM.add(preview, 'iframe', {
                    frameborder: 0,
                    sandbox: 'allow-scripts allow-popups allow-popups-to-escape-sandbox',
                    id: ed.id + '_editor_preview_iframe'
                });
            }

            // get height from setting or session data or editor textarea
            var height = ed.settings.container_height || sessionStorage.getItem('wf-editor-container-height') || ifrHeight;

            if (DOM.hasClass(container, 'mce-fullscreen')) {
                var vp = DOM.getViewPort();
                height = vp.h - header.offsetHeight;
            }

            DOM.setStyle(preview, 'height', height);
            DOM.setStyle(preview, 'max-width', '100%');

            var width = ed.settings.container_width || sessionStorage.getItem('wf-editor-container-width');

            if (width && !DOM.hasClass(container, 'mce-fullscreen')) {
                DOM.setStyle(preview, 'max-width', width);
            }

            // show preview
            DOM.show(preview);

            var query = '',
                args = {},
                content = ed.getContent();

            tinymce.extend(args, {
                'data': content,
                'id': uid()
            });

            // create query
            for (var k in args) {
                query += '&' + k + '=' + encodeURIComponent(args[k]);
            }

            function render(text, styles) {
                var html = '<!DOCTYPE html>';
                html += '<head xmlns="http://www.w3.org/1999/xhtml">';
                html += '<base href="' + s.document_base_url + '" />';
                html += '<meta http-equiv="X-UA-Compatible" content="IE=7" />';
                html += '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />';
                html += styles;
                html += '</head><body style="margin:5px;">';
                html += '' + text + '';
                html += '</body></html>';

                iframe.srcdoc = html;

                DOM.removeClass(container, 'mce-loading');
            }

            function update(text) {
                var styles = '';

                // the sandboxed preview has no session, so the packed css is fetched here and inlined
                if (s.compress.css) {
                    tinymce.util.XHR.send({
                        url: s.site_url + 'index.php?option=com_jce&task=editor.pack&type=css&slot=preview&' + s.query,
                        success: function (css) {
                            render(text, '<style type="text/css">' + css + '</style>');
                        },
                        error: function () {
                            render(text, '');
                        }
                    });

                    return;
                }

                tinymce.each(ed.contentCSS, function (url) {
                    styles += '<link href="' + url + '" rel="stylesheet" type="text/css" />';
                });

                render(text, styles);
            }

            // load preview data
            tinymce.util.XHR.send({
                url: s.site_url + 'index.php?option=com_jce&task=plugin.display&plugin=preview&' + tinymce.query,
                data: 'json=' + JSON.stringify({
                    'method': 'showPreview'
                }) + '&' + query,
                content_type: 'application/x-www-form-urlencoded',
                success: function (x) {
                    var o = {};

                    try {
                        o = JSON.parse(x);
                    } catch (e) {
                        o.error = /[{}]/.test(o) ? 'The server returned an invalid JSON response' : x;
                    }

                    var r = o.result;

                    // revert to unprocessed content on error
                    if (!x || o.error) {
                        r = content;
                    }

                    update(r);
                },
                error: function (e, x) {
                    update(content);
                }
            });
        };
    });
})();