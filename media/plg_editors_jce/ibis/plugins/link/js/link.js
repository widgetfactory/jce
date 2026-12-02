/**
 * @package   	JCE
 * @copyright 	Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
 * @license   	GNU General Public License version 2 or later; see LICENSE.txt
 * JCE is free software. This version may have been modified pursuant
 * to the GNU General Public License, and as distributed it includes or
 * is derivative of works licensed under the GNU General Public License or
 * other free or open source software licenses.
 */

/* global Wf, jQuery, ibisPopup, WfLightboxAdapter */

(function ($, ibisPopup) {
    // http://stackoverflow.com/a/46181
    var emailRex = /(([^<>()\[\]\.,;:\s@\"]+(\.[^<>()\[\]\.,;:\s@\"]+)*)|(\".+\"))@(([^<>()[\]\.,;:\s@\"]+\.)+[^<>()[\]\.,;:\s@\"]{2,})/;

    /**
     * From ibis/plugins/link/plugin.js
     *
     * Released under LGPL License.
     * Copyright (c) 1999-2015 Ephox Corp. All rights reserved
     * License: http://www.ibis.com/license
     */
    var toggleTargetRules = function (rel, isUnsafe) {
        var rules = ['noopener'];
        var newRel = rel ? rel.split(/\s+/) : [];

        var toString = function (rel) {
            return rel.sort().join(' ').trim();
        };

        var addTargetRules = function (rel) {
            rel = removeTargetRules(rel);
            return rel.length ? rel.concat(rules) : rules;
        };

        var removeTargetRules = function (rel) {
            return rel.filter(function (val) {
                return $.inArray(val, rules) === -1;
            });
        };

        newRel = isUnsafe ? addTargetRules(newRel) : removeTargetRules(newRel);
        return newRel.length ? toString(newRel) : null;
    };

    var anchorElm, currNode;

    function getAttributes(node) {
        var ed = ibisPopup.editor;

        var i, attrs = node.attributes, attribs = {};

        // map all attributes
        for (i = attrs.length - 1; i >= 0; i--) {
            var name = attrs[i].name, value = ed.dom.getAttrib(node, name);

            // skip internal, eg: _moz_resizing or data-mce-style
            if (ed.dom.isInternalAttribute(name)) {
                continue;
            }

            attribs[name] = value;
        }

        return attribs;
    }

    var LinkDialog = {
        settings: {},
        init: function () {
            var self = this,
                ed = ibisPopup.editor,
                se = ed.selection, el;

            var api = ed.plugins.link;

            var params = ed.getParam('link', {});

            $('button#insert').on('click', function (e) {
                self.insert();
                e.preventDefault();
            });

            if (!this.settings.file_browser) {
                $('#href').removeClass('browser');
            }

            $('.email').on('click', function (e) {
                e.preventDefault();
                LinkDialog.createEmail();
            });

            $('#anchor_container').html(this.getAnchorListHTML('anchor', 'href'));

            // Create Browser Tree
            $('#link-browser').tree({
                collapseTree: true,
                charLength: 50
            }).on('tree:nodeclick', function (e, evt, node) {
                if ($(evt.target).is('button.link-preview')) {
                    e.preventDefault();
                    e.stopImmediatePropagation();

                    var url = $(node).attr('data-id') || $(node).attr('id');
                    var title = $(node).attr('aria-label');

                    if (url.indexOf('index.php') !== -1) {
                        url += '&tmpl=component';
                        url = ed.documentBaseURI.toAbsolute(url, true);
                    }

                    Wf.Modal.iframe(title, url, { width: '100%', height: 480 });

                    return;
                }

                if ($(node).hasClass('folder')) {
                    $(this).trigger('tree:togglenode', [e, node]);
                }

                if (!$(node).hasClass('nolink')) {
                    var url = $('a', node).attr('href'), text = $('a', node).attr('title') || '';

                    if (url == '#') {
                        url = $(node).attr('data-id') || $(node).attr('id');
                    }

                    url = Wf.String.decode(url);

                    text = text.split('/')[0].trim();

                    self.insertLink({ 'url': url, text: text });
                }
            }).on('tree:nodeload', function (e, node) {
                var self = this;

                $(this).trigger('tree:toggleloader', node);

                // get node id
                var id = $(node).attr('data-id') || $(node).attr('id');

                // create query
                var query = Wf.String.query(Wf.String.unescape(id));

                Wf.JSON.request('getLinks', {
                    'json': query
                }, function (o) {
                    if (o) {
                        if (!o.error) {
                            var ul = $('ul:first', node);

                            if (ul) {
                                $(ul).remove();
                            }

                            if (o.folders && o.folders.length) {
                                $(self).trigger('tree:createnode', [o.folders, node, false]);
                            }

                            $(node).find('li.file').not('.anchor').append('<button type="button" aria-label="' + ed.getLang('dlg.preview', 'Preview') + '" class="uk-button uk-button-link link-preview"><i class="uk-icon uk-icon-preview" role="presentation"></i></button>');

                            $(self).trigger('tree:togglenodestate', [node, true]);
                        } else {
                            Wf.Modal.alert(o.error);
                        }
                    }
                    $(self).trigger('tree:toggleloader', node);
                }, self);
            }).trigger('tree:init');

            /* Search */
            $('#search-button').on('click', function (e) {
                self._search();
                e.preventDefault();
            }).button({
                icons: {
                    primary: 'uk-icon-search'
                }
            });

            $('#search-clear').on('click', function (e) {
                if ($(this).hasClass('uk-active')) {
                    $(this).removeClass('uk-active');

                    $('#search-input').val('');
                    $('#search-result').empty().hide();
                }
            });

            $('#search-options-button').on('click', function (e) {
                e.preventDefault();

                if ($(this).hasClass('uk-active')) {
                    $(this).removeClass('uk-active');
                } else {
                    $(this).addClass('uk-active');
                }

                var $p = $('#search-options').parent();

                $('#search-options').height($p.parent().height() - $p.outerHeight() - 32).toggle();

            }).on('close', function () {
                $(this).removeClass('uk-active');
                $('#search-options').hide();
            });

            $(el).on('change keyup', function () {
                if (this.value === "") {
                    $('#search-result').empty().hide();
                    $('#search-clear').removeClass('uk-active');
                }
            });

            // trigger search if input has focus
            $(window).on('keydown', function (e) {
                if (e.keyCode === 13) {
                    if ($('#search-input').is(':focus')) {
                        self._search();
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }
            });

            // setup popups
            WfLightboxAdapter.setup();

            // init dialog
            Wf.init({
                classes: params.custom_classes || []
            });

            // store text value when changed
            $('#text').on('change', function () {
                $(this).data('text', this.value);
            }).data('text', '');

            var state = api.isOnlyTextSelected(ed);

            function setText(state, txt) {
                if (state) {
                    $('#text').val(txt).attr('disabled', false).trigger('change');
                } else {
                    $('#text').val('').attr('disabled', true).trigger('change');
                }
            }

            // store the current node
            currNode = se.getNode();

            // get the anchor element from the selection node
            anchorElm = ed.dom.getParent(currNode, 'a[href]');

            if (api.isAnchor(anchorElm)) {
                // select the anchor node so it is updated correctly
                se.select(anchorElm);

                // allow editing of File Manager text
                if (api.hasFileSpan(anchorElm)) {
                    state = true;
                }

                $('.uk-button-text', '#insert').text(ibisPopup.getLang('update', 'Update', true));

                var href = ed.convertURL(ed.dom.getAttrib(anchorElm, 'href'));

                // Setup form data
                $('#href').val(href);

                // attributes
                $.each(['title', 'id', 'style', 'dir', 'lang', 'tabindex', 'accesskey', 'charset', 'hreflang', 'target'], function (i, k) {
                    $('#' + k).val(ed.dom.getAttrib(anchorElm, k));
                });

                $('#rev').val(ed.dom.getAttrib(anchorElm, 'rev'), true);

                if (href.charAt(0) == '#') {
                    $('#anchor').val(href);
                }

                // Class
                $('#classes').val(function () {
                    var values = ed.dom.getAttrib(anchorElm, 'class');
                    return values.trim();
                }).trigger('change');

                // check for popups
                var data = WfLightboxAdapter.getLightbox(anchorElm) || {};

                // process rel after popups as it is used by MediaBox
                $('#rel').val(function () {
                    var v = data.rel;

                    if (typeof v !== "string") {
                        v = ed.dom.getAttrib(anchorElm, 'rel');
                    }

                    if (!v) {
                        return '';
                    }

                    v = v.trim();

                    v = ed.dom.encode(v);

                    return v;
                }).trigger('change');

                var x = 0, attribs = getAttributes(anchorElm);

                var $repeatable = $('.uk-repeatable', '#custom_attributes');

                // process remaining attributes
                $.each(attribs, function (key, val) {
                    if (key.indexOf('data-mce-on') === 0 || key.indexOf('on') === 0) {
                        return true;
                    }

                    if (document.getElementById(key) || key == 'class') {
                        return true;
                    }

                    try {
                        val = decodeURIComponent(val);
                    } catch (e) {
                        // error
                    }

                    if (x > 0) {
                        $repeatable.eq(0).clone(true).appendTo($repeatable.parent());

                        $repeatable = $('.uk-repeatable', '#custom_attributes');
                    }

                    var elements = $repeatable.eq(x).find('input, select');

                    $(elements).eq(0).val(key);
                    $(elements).eq(1).val(val);

                    x++;
                });

            } else {
                // set defaults
                Wf.setDefaults(this.settings.defaults);
            }

            // get anchor or selected element text
            var txt = api.getAnchorText(se, api.isAnchor(anchorElm) ? anchorElm : null) || '';

            // workaround for icon fonts
            if (currNode && currNode.hasAttribute('data-mce-item')) {
                state = false;
                ed.selection.select(currNode);
            }

            // set text value and state
            setText(state, txt);

            // Enable / disable attributes
            $.each(this.settings.attributes, function (k, v) {
                if (parseInt(v, 10) === 0) {
                    $('#attributes-' + k).hide();
                }
            });

            // hide HTML4 only attributes
            if (ed.settings.schema == 'html5' && ed.settings.validate) {
                $('#rev').parent().parent().hide();
            }

            $('select').datalist().trigger('datalist:update');

            // trigger datalist init/update
            $('.uk-datalist').trigger('datalist:update');

            $('.uk-repeatable').on('repeatable:delete', function (e, ctrl, elm) {
                $(elm).find('input, select').eq(1).val('');
            });

            window.focus();
        },

        getAnchorListHTML: function (id, target) {
            var ed = ibisPopup.editor,
                name;
            var nodes = ed.dom.select('.mce-item-anchor');

            var html = "";

            html += '<select id="' + id + '" class="mceAnchorList" onchange="this.form.' + target + '.value=';
            html += 'this.options[this.selectedIndex].value;">';
            html += '<option value="">---</option>';

            $.each(nodes, function (i, n) {
                if (n.nodeName == 'SPAN') {
                    name = ed.dom.getAttrib(n, 'data-mce-name') || ed.dom.getAttrib(n, 'id');
                } else {
                    if (!n.href) {
                        name = ed.dom.getAttrib(n, 'name') || ed.dom.getAttrib(n, 'id');
                    }
                }

                if (name) {
                    html += '<option value="#' + name + '">' + name + '</option>';
                }
            });

            html += '</select>';

            return html;
        },

        checkPrefix: function (n) {
            var self = this;

            var v = $(n).val();

            if (emailRex.test(v) && !/^\s*mailto:/i.test(v)) {
                Wf.Modal.confirm(ibisPopup.getLang('link_dlg.is_email', 'The URL you entered seems to be an email address, do you want to add the required mailto: prefix?'), function (state) {
                    if (state) {
                        $(n).val('mailto:' + v);
                    }
                    self.insertAndClose();
                });

            } else if (/^\s*www./i.test(v)) {
                Wf.Modal.confirm(ibisPopup.getLang('link_dlg.is_external', 'The URL you entered seems to be an external link, do you want to add the required https:// prefix?'), function (state) {
                    if (state) {
                        $(n).val('https://' + v);
                    }
                    self.insertAndClose();
                });

            } else {
                this.insertAndClose();
            }
        },

        insert: function () {
            var ed = ibisPopup.editor;

            if ($('#href').val() == '') {
                Wf.Modal.alert(ed.getLang('link_dlg.no_href', 'A URL is required. Please select a link or enter a URL'), {
                    "close": function () {
                        $('#href').focus();
                    }
                });

                return false;
            }

            if (ed.selection.isCollapsed() && $('#text').not(':disabled').val() == '') {
                Wf.Modal.alert(ed.getLang('link_dlg.no_text', 'Please enter some text for the link'), {
                    "close": function () {
                        $('#text').focus();
                    }
                });

                return false;
            }

            return this.checkPrefix($('#href'));
        },
        insertAndClose: function () {
            var ed = ibisPopup.editor,
                se = ed.selection,
                node = se.getNode(),
                args = {},
                el;

            var api = ed.plugins.link;

            var attribs = ['href', 'title', 'target', 'id', 'style', 'class', 'rel', 'rev', 'charset', 'hreflang', 'dir', 'lang', 'tabindex', 'accesskey', 'type'];

            ibis.each(attribs, function (k) {
                var v = $('#' + k).val();

                // trim value
                v = ibis.trim(v);

                if (k == 'href') {
                    // prepare URL
                    v = Wf.String.buildURI(v);
                }

                if (k == 'class') {
                    v = $('#classes').val() || '';
                    // trim
                    v = v.trim();
                }

                args[k] = v;
            });

            // get custom attributes
            $('.uk-repeatable', '#custom_attributes').each(function () {
                var elements = $('input, select', this);
                var key = $(elements).eq(0).val(),
                    value = $(elements).eq(1).val();

                if (key && !ed.dom.isInternalAttribute(key)) {
                    args[key] = value;
                }
            });

            if (!ed.settings.allow_unsafe_link_target) {
                args.rel = toggleTargetRules(args.rel, args.target == '_blank' && /:\/\//.test(args.href));
            }

            var txt = $('#text').val();

            // the link being edited, whether or not it is fully selected
            var link = api.isAnchor(node) ? node : ed.dom.getParent(node, 'a[href]');

            // no selection and no link to update
            if (!link && se.isCollapsed()) {
                ed.execCommand('mceInsertContent', false, '<a href="' + args.href + '" id="__mce_tmp">' + txt + '</a>', {
                    skip_undo: 1
                });
                // get link
                el = ed.dom.get('__mce_tmp');

                // set attributes
                ed.dom.setAttribs(el, args);
                // create link on selection or update existing link
            } else {
                // data-mce-style is not set for resizable styles, eg: width or left, so capture it first
                var nodeStyle = ed.dom.getAttrib(node, 'style');

                // update link
                if (link) {
                    ed.dom.setAttribs(link, {
                        'href': args.href,
                        'data-mce-tmp': '1'
                    });
                } else {
                    // insert link on selection
                    ed.execCommand('mceInsertLink', false, {
                        'href': args.href,
                        'data-mce-tmp': '1'
                    }, { skip_undo: 1 });
                }

                // restore styles
                ed.dom.setAttrib(node, 'style', nodeStyle);

                // get link
                var elms = ed.dom.select('a[data-mce-tmp]');

                // set to null to remove
                args['data-mce-tmp'] = null;

                ibis.each(elms, function (elm, i) {
                    // set attributes
                    ed.dom.setAttribs(elm, args);

                    // remove id on multiple links
                    if (i > 0 && args.id) {
                        ed.dom.setAttrib(elm, 'id', '');
                    }

                    // the text cannot be shared across multiple links, so only update a single link
                    if (txt && elms.length === 1) {
                        // update the text on the selected node, not the anchor
                        api.updateTextContent(elm, txt);
                    }
                });

                // get first link item
                if (elms.length) {
                    el = elms[0];
                }
            }

            if (txt) {
                // reset cursor
                ed.selection.select(el);
                ed.selection.collapse(0);
            }

            // get link or element
            el = el || node;

            // Create or remove popup
            WfLightboxAdapter.createLightbox(el);

            ed.undoManager.add();

            ed.nodeChanged();

            // close dialog
            ibisPopup.close();
        },
        setClasses: function (v) {
            Wf.setClasses(v);
        },
        setTargetList: function (v) {
            $('#target').val(v);
        },
        setClassList: function (v) {
            $('#classlist').val(v);
        },
        insertLink: function (args) {
            var url = ibisPopup.editor.documentBaseURI.toRelative(args.url);
            $('#href').val(url);

            if ($('#text').data('text') == '' && !$('#text').prop('disabled')) {
                $('#text').val(args.text);
            }
        },
        createEmail: function () {
            var ed = ibisPopup.editor,
                fields = '<div class="uk-form-horizontal">';

            $.each(['mailto', 'cc', 'bcc', 'subject', 'body'], function (i, name) {
                fields += '<div class="uk-form-row uk-grid uk-grid-collapse">' +
                    '   <label class="uk-form-label uk-width-3-10" for="email_' + name + '">' + ed.getLang('link_dlg.' + name, name) + '</label>' +
                    '   <div class="uk-form-controls uk-width-7-10">' +
                    '       <textarea id="email_' + name + '"></textarea>' +
                    '   </div>' +
                    '</div>';
            });

            fields += '</div>';

            Wf.Modal.open(ed.getLang('link_dlg.email', 'Create E-Mail Address'), {
                width: 300,
                open: function () {
                    var v = $('#href').val();

                    if (!v || !emailRex.test(v)) {
                        return;
                    }

                    // split at first & to create email address and arguments
                    var parts = v.replace(/\?/, '&').replace(/\&amp;/g, '&').split('&');
                    var address = parts.shift();

                    $('#email_mailto').val(address.replace(/^mailto\:/, ''));

                    $.each(parts, function (i, s) {
                        var k = s.split('=');

                        if (k.length === 2) {
                            var val = k[1];

                            try {
                                val = decodeURIComponent(val);
                            } catch (e) {
                                // error
                            }

                            $('#email_' + k[0]).val(val);
                        }
                    });
                },
                buttons: [{
                    text: ed.getLang('link_dlg.create_email', 'Create Email'),
                    click: function () {
                        var args = [],
                            errors = 0;
                        $.each(['mailto', 'cc', 'bcc', 'subject', 'body'], function (i, key) {
                            var val = $('#email_' + key).val();

                            if (val) {
                                val = val.replace(/\n\r/g, '');

                                $.each(val.split(','), function (i, str) {
                                    if (/^(mailto|cc|bcc)$/.test(key)) {
                                        if (!/@/.test(str)) {
                                            var msg = ed.getLang('link_dlg.invalid_email', '%s is not a valid e-mail address!');
                                            Wf.Modal.alert(msg.replace(/%s/, ed.dom.encode(str)));
                                            errors++;
                                        }
                                    }
                                });

                                if (/^(subject|body)$/.test(key)) {
                                    val = encodeURIComponent(val);
                                }

                                args.push((key == 'mailto') ? val : key + '=' + val);
                            }
                        });

                        if (errors === 0) {
                            if (args.length) {
                                $('#href').val('mailto:' + args.join('&').replace(/&/, '?'));
                            }

                            $(this).trigger('modal.close');
                        }
                    },
                    attributes: {
                        'class': 'uk-button-primary'
                    },
                    icon: 'uk-icon-check'
                }, {
                    text: ed.getLang('dlg.cancel', 'Cancel'),
                    icon: 'uk-icon-close',
                    attributes: {
                        'class': 'uk-modal-close'
                    }
                }]
            }, fields);
        },
        openHelp: function () {
            Wf.help('link');
        },

        _search: function () {
            var self = this,
                ed = ibisPopup.editor,
                $p = $('#search-result').parent();

            var query = $('#search-input').val();

            if (!query || $('#search-input').hasClass('placeholder')) {
                return;
            }

            $('#search-clear').removeClass('uk-active');
            $('#search-browser').addClass('loading');

            // clean query
            query = query.replace(/[\///<>#]/g, '').trim();

            var options = {
                'searchphrase': $('input[name="searchphrase"]:checked', '#search-options').val() || 'all',
                'ordering': $('select[name="ordering"]', '#search-options').val() || '',
                'areas': $('input[name="areas[]"]:checked', '#search-options').map(function () {
                    return this.value;
                }).get()
            };

            Wf.JSON.request('doSearch', {
                'json': [query, options]
            }, function (results) {
                if (results && !results.error) {

                    $('#search-result').empty();

                    if (results.length) {
                        $.each(results, function (i, values) {

                            $('<h3 class="uk-margin-top uk-margin-left uk-text-bold">' + values.label + '</h3>').appendTo('#search-result');

                            $.each(values.data, function (i, item) {
                                var $dl = $('<dl class="uk-margin-small" />').appendTo('#search-result');

                                $('<dt class="link uk-margin-small" />').text(item.title).on('click', function () {
                                    var url = item.url, text = item.title;

                                    url = Wf.String.decode(url);

                                    text = text.split('/')[0].trim();

                                    self.insertLink({ 'url': url, text: text });
                                }).prepend('<i class="uk-icon uk-icon-file-text uk-margin-small-right" />').appendTo($dl);

                                $('<dd class="text">' + item.text + '</dd>').appendTo($dl);

                                if (item.anchors) {
                                    $.each(item.anchors, function (i, a) {
                                        $('<dd class="anchor"><i role="presentation" class="uk-icon uk-icon-anchor uk-margin-small-right"></i>#' + a + '</dd>').on('click', function () {
                                            var url = Wf.String.decode(item.url) + '#' + a;

                                            self.insertLink({ 'url': url, text: a });
                                        }).appendTo($dl);
                                    });
                                }
                            });
                        });

                        $('dl:odd', '#search-result').addClass('odd');
                    } else {
                        $('<h3 class="uk-text-bold">' + ed.getLang('link_dlg.search_no_results', 'No results found') + '</h3>').appendTo('#search-result');
                    }

                    $('#search-options-button').trigger('close');
                    $('#search-result').height($p.parent().height() - $p.outerHeight() - 32).show();
                }

                $('#search-browser').removeClass('loading');
                $('#search-clear').addClass('uk-active');
            }, self);
        }
    };
    window.LinkDialog = LinkDialog;
    ibisPopup.onInit.add(LinkDialog.init, LinkDialog);

})(jQuery, ibisPopup);