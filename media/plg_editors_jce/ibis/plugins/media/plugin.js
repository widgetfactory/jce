(function () {
    'use strict';

    /* eslint-disable */

    var each = ibis.each,
        extend = ibis.extend,
        Node = ibis.html.Node,
        VK = ibis.VK,
        Serializer = ibis.html.Serializer,
        DomParser = ibis.html.DomParser;
        ibis.html.SaxParser;
        var DOM = ibis.DOM;

    var htmlSchema = new ibis.html.Schema({ schema: 'mixed' });

    var transparentSrc = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    var alignStylesMap = {
        left: { float: 'left' },
        center: { 'display': 'block', 'margin-left': 'auto', 'margin-right': 'auto' },
        right: { float: 'right' }
    };

    function isNonEditable(ed, node) {
        var nonEditClass = ed.settings.noneditable_noneditable_class || 'mceNonEditable';

        if (node.attr) {
            return node.hasClass(nonEditClass);
        }

        return DOM.hasClass(node, nonEditClass);
    }

    function isPreviewMedia(type) {
        return type == 'iframe' || type == 'video' || type == 'audio';
    }

    function isObjectEmbed(type) {
        return !isPreviewMedia(type);
    }

    function isCenterAligned(style) {
        return style.display == 'block' && style['margin-left'] == 'auto' && style['margin-right'] == 'auto';
    }

    var isAbsoluteUrl = function (url) {
        if (!url) {
            return false;
        }

        if (url.indexOf('//') === 0) {
            return true;
        }

        return url.indexOf('://') > 0;
    };

    var isLocalUrl = function (editor, url) {
        if (isAbsoluteUrl(url)) {
            var relative = editor.documentBaseURI.toRelative(url);

            return isAbsoluteUrl(relative) === false;
        }

        return true;
    };

    function isUrlValue(name) {
        return ibis.inArray(['src', 'data', 'movie', 'url', 'source'], name) !== -1;
    }

    function stripQuery(value) {
        if (value) {
            const match = value.match(/^(.*?\.[a-z0-9]{2,10})(?:[?#&].*|$)/i);

            return match ? match[1] : value;
        }

        return value;
    }

    function normalizeUrl(u) {
        u = (u || '').trim();

        if (u.startsWith('//')) {
            u = 'placeholder:' + u;
        } else if (!/:\/\//i.test(u)) {
            u = 'placeholder://' + u;
        }

        try {
            var p = new URL(u);
            var host = p.hostname.replace(/^www\./i, '');
            var path = p.pathname.replace(/\/+$/, '');

            return (host + path).toLowerCase();
        } catch (e) {
            return u
                .replace(/^https?:\/\//i, '')
                .replace(/^www\./i, '')
                .replace(/\/+$/, '')
                .toLowerCase();
        }
    }

    function escapeRegex(s) {
        return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function cleanClassValue(value) {
        if (value) {
            value = value.replace(/\s?mce-([\w-]+)/g, '').replace(/\s+/g, ' ');
            value = ibis.trim(value);

            value = value.length > 0 ? value : null;
        }

        return value || null;
    }

    function parseHTML(value) {
        var nodes = [];

        // template content is inert, so nothing is fetched and no scripts run
        var template = document.createElement('template');
        template.innerHTML = value;

        // extract the media child nodes, leaving the rest as html
        each(template.content.querySelectorAll('source,param,embed,track'), function (elm) {
            var attribs = {};

            each(elm.attributes, function (attr) {
                attribs[attr.name] = attr.value;
            });

            nodes.push({ 'name': elm.nodeName.toLowerCase(), 'value': attribs });

            elm.remove();
        });

        var settings = {
            invalid_elements: 'source,param,embed,track',
            forced_root_block: false,
            verify_html: true,
            validate: true
        };

        var schema = new ibis.html.Schema(settings);

        var content = new Serializer(settings, schema).serialize(new DomParser(settings, schema).parse(template.innerHTML));

        nodes.push({ 'name': 'html', 'value': content });

        return nodes;
    }

    var sandbox_iframes_exclusions = [
        'youtube.com',
        'youtube-nocookie.com',
        'youtu.be',
        'vimeo.com',
        'player.vimeo.com',
        'dailymotion.com',
        'embed.music.apple.com',
        'open.spotify.com',
        'giphy.com',
        'dai.ly',
        'codepen.io',
        'maps.google.com',
        'google.com/maps',
        'docs.google.com',
        'google.com/docs',
        'sheets.google.com',
        'google.com/sheets',
        'slides.google.com',
        'google.com/slides',
        'forms.google.com',
        'google.com/forms',
        'canva.com',
        'slideshare.net',
        'slides.com',
        'facebook.com',
        'instagram.com',
        'bandcamp.com',
        'calendly.com',
        'tiktok.com',
        'platform.twitter.com',
        'w.soundcloud.com'
    ];

    function extendSandboxExclusions(items) {
        if (items && items.length) {
            Array.prototype.push.apply(sandbox_iframes_exclusions, items);
        }
    }

    var mediaProviders = {
        'youtube': /youtu(\.)?be(.+)?\/(.+)/,
        'vimeo': /vimeo(.+)?\/(.+)/,
        'dailymotion': /dai\.?ly(motion)?(\.com)?/,
        'scribd': /scribd\.com\/(.+)/,
        'slideshare': /slideshare\.net\/(.+)\/(.+)/,
        'soundcloud': /soundcloud\.com\/(.+)/,
        'spotify': /spotify\.com\/(.+)/,
        'ted': /ted\.com\/talks\/(.+)/,
        'twitch': /twitch\.tv\/(.+)/,
        'facebook': /facebook\.com\/(.+)/,
        'instagram': /instagram\.com\/(.+)/,
        'bandcamp': /bandcamp\.com\/(.+)/,
        'calendly': /calendly\.com\/(.+)/,
        'tiktok': /tiktok\.com\/(.+)/,
        'twitter': /\b(twitter|x)\.com\/.+\/status\/\d+/
    };

    // Media types supported by this plugin
    var mediaTypes = {
        "video": {
            type: 'video/mpeg'
        },
        "audio": {
            type: 'audio/mpeg'
        },
        "iframe": {},
        "pdf": {
            type: "application/pdf"
        }
    };

    var lookup = {};
    var mimes = {};

    // Parses the default mime types string into a mimes lookup map
    (function (data) {
        var items = data.split(/,/),
            i, y, ext;

        for (i = 0; i < items.length; i += 2) {
            ext = items[i + 1].split(/ /);

            for (y = 0; y < ext.length; y++) {
                mimes[ext[y]] = items[i];
            }
        }
    })(
        "application/pdf,pdf," +
        "audio/mpeg,mpga mpega mp2 mp3," +
        "audio/ogg,ogg spx oga," +
        "audio/x-wav,wav," +
        "video/mpeg,mpeg mpg mpe," +
        "video/mp4,mp4 m4v," +
        "video/ogg,ogg ogv," +
        "video/webm,webm," +
        "video/x-flv,flv," +
        "video/3gpp,3gp," +
        "video/x-matroska,mkv"
    );

    each(mediaTypes, function (value, key) {
        value.name = key;

        if (value.classid) {
            lookup[value.classid] = value;
        }

        if (value.type) {
            lookup[value.type] = value;
        }

        lookup[key.toLowerCase()] = value;
    });

    function objectRequiresEmbed(type) {
        return type !== 'application/pdf';
    }

    function getMediaProps(ed, data, provider) {
        var value = data.src || '';

        var defaultValues = {
            'youtube': {
                'src': value,
                'width': 560,
                'height': 315,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture",
                'sandbox': false,
                'oembed': true
            },
            'vimeo': {
                'src': value,
                'width': 560,
                'height': 315,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "autoplay; fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'dailymotion': {
                'src': value,
                'width': 640,
                'height': 360,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "autoplay; fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'video': {
                'src': value,
                'controls': true,
                'type': 'video/mpeg'
            },
            'slideshare': {
                'src': '',
                'width': 427,
                'height': 356,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'soundcloud': {
                'src': '',
                'width': '100%',
                'height': 400,
                'frameborder': 0,
                'scrolling': 'no',
                'allow': "autoplay; fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'spotify': {
                'src': value,
                'width': 300,
                'height': 380,
                'frameborder': 0,
                'allowtransparency': true,
                'allow': "encrypted-media",
                'sandbox': false,
                'oembed': true
            },
            'ted': {
                'src': '',
                'width': 560,
                'height': 316,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'twitch': {
                'src': '',
                'width': 500,
                'height': 281,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "autoplay; fullscreen",
                'sandbox': false,
                'oembed': true
            },
            'instagram': {
                'src': '',
                'width': 400,
                'height': 480,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'sandbox': false,
                'oembed': false
            },
            'facebook': {
                'src': '',
                'frameborder': 0,
                'width': 500,
                'height': 280,
                'allowtransparency': 'allowtransparency',
                'allowfullscreen': "allowfullscreen",
                'scrolling': 'no',
                'allow': 'encrypted-media;fullscreen',
                'sandbox': false,
                'oembed': false
            },
            'calendly': {
                'src': '',
                'width': '100%',
                'height': 700,
                'frameborder': 0,
                'style': 'min-width:320px',
                'allowtransparency': true,
                'sandbox': false,
                'oembed': false
            },
            'tiktok': {
                'src': '',
                'width': 325,
                'height': 575,
                'frameborder': 0,
                'allowfullscreen': "allowfullscreen",
                'allow': "encrypted-media; fullscreen; picture-in-picture",
                'sandbox': false,
                'oembed': false
            },
            'twitter': {
                'src': '',
                'width': 550,
                'height': 500,
                'frameborder': 0,
                'scrolling': 'no',
                'allowtransparency': true,
                'sandbox': false,
                'oembed': false
            }
        };

        value = value.replace(/[^a-z0-9-_:&;=%\?\[\]\/\.]/gi, '');

        if (!defaultValues[provider]) {
            defaultValues[provider] = {};
        }

        defaultValues[provider].src = value;

        if (provider === 'youtube') {
            var src = value.replace(/youtu(\.)?be([^\/]+)?\/(.+)/, function (a, b, c, d) {
                d = d.replace(/(watch\?v=|v\/|embed\/|live\/|shorts\/)/, '');

                if (b && !c) {
                    c = '.com';
                }

                id = d.replace(/([^\?&#]+)/, function ($0, $1) {
                    return $1;
                });

                return 'youtube' + c + '/embed/' + id;
            });

            defaultValues[provider].src = src;
        }

        if (provider === 'vimeo') {
            if (value.indexOf('player.vimeo.com/video/') == -1) {
                var id = '', hash = '', matches = /vimeo\.com\/(?:\w+\/){0,3}((?:[0-9]+\b)(?:\/[a-z0-9]+)?)/.exec(value);

                if (matches && ibis.is(matches, 'array')) {
                    var params = matches[1].split('/');

                    var id = params[0];

                    if (params.length == 2) {
                        hash = params[1];
                    }

                    value = 'https://player.vimeo.com/video/' + id + (hash ? '?h=' + hash : '');
                }
            }

            defaultValues[provider].src = value;
        }

        if (provider === 'dailymotion') {
            var id = '', s = /dai\.?ly(motion)?(.+)?\/(swf|video)?\/?([a-z0-9]+)_?/.exec(value);

            if (s && ibis.is(s, 'array')) {
                id = s.pop();
            }

            defaultValues[provider].src = 'https://dailymotion.com/embed/video/' + id;

            if (s.indexOf('player.html?video=') !== -1) {
                defaultValues[provider].src = s;
            }
        }

        if (provider === 'spotify') {
            defaultValues[provider].src = value.replace(/open\.spotify\.com\/track\//, 'open.spotify.com/embed/track/');
        }

        if (provider === 'ted') {
            defaultValues[provider].src = value.replace(/www\.ted.com\/talks\//, 'embed.ted.com/talks/');
        }

        if (provider === 'twitch') {
            defaultValues[provider].src = value.replace(/twitch\.tv\//, 'player.twitch.tv/?channel=');
        }

        // already an embed url, eg: when editing an existing embed
        if (provider === 'instagram' && value.indexOf('/embed') === -1) {
            value = value.replace(/\/\?.+$/gi, '');
            value = value.replace(/\/$/, '');

            defaultValues[provider].src = value + '/embed/captioned';
        }

        if (provider === 'facebook' && value.indexOf('facebook.com/plugins/') === -1) {
            var url = 'https://www.facebook.com/plugins/';

            if (value.indexOf('/videos/') !== -1) {
                url += 'video.php?href=';
            }

            if (value.indexOf('/posts/') !== -1) {
                url += 'post.php?href=';

                defaultValues[provider].height = 247;

                value = value.replace(/\?.+$/, '');
            }

            defaultValues[provider].src = url + encodeURIComponent(value);
        }

        if (provider === 'calendly') {
            value = value.replace(/\?.+$/, '');
            value = value.replace(/\/$/, '');

            defaultValues[provider].src = value;
        }

        if (provider === 'tiktok') {
            var m = /\/(?:video|embed\/v2|player\/v1)\/(\d+)/.exec(value);

            if (m) {
                defaultValues[provider].src = 'https://www.tiktok.com/player/v1/' + m[1];
            }
        }

        if (provider === 'twitter') {
            var m = /\/status\/(\d+)/.exec(value);

            if (m) {
                defaultValues[provider].src = 'https://platform.twitter.com/embed/Tweet.html?id=' + m[1];
            }
        }

        return defaultValues[provider];
    }

    function updateSandbox(editor, node) {
        var src = node.attr('src');

        if (node.attr('sandbox')) {
            return;
        }

        var provider = isSupportedMedia(editor, src, '', node.name), defaultAttributes = getMediaProps(editor, { src: src }, provider);

        if (defaultAttributes.sandbox === false) {
            node.attr('sandbox', null);
        } else {
            node.attr('sandbox', defaultAttributes.sandbox || '');
        }

        if (isLocalUrl(editor, src)) {
            node.attr('sandbox', null);

            return;
        }

        if (editor.getParam('media_iframes_sandbox', true) === false) {
            node.attr('sandbox', null);

            return;
        }

        try {
            var url = new URL(src);

            var host = url.host.toLowerCase();
            var path = url.pathname.toLowerCase();
            var cleanHost = host.indexOf('www.') === 0 ? host.substring(4) : host;

            var site = cleanHost + path;

            var shouldExclude = sandbox_iframes_exclusions.some(function (value) {
                if (!value) {
                    return false;
                }

                var exclusion = String(value).toLowerCase();

                exclusion = exclusion.replace(/^[a-z0-9.+-]+:\/\//, '');

                if (exclusion.indexOf('www.') === 0) {
                    exclusion = exclusion.substring(4);
                }

                exclusion = exclusion.replace(/\/+$/, '');

                if (site.indexOf(exclusion) === 0) {
                    return true;
                }

                if (cleanHost.indexOf(exclusion) === 0) {
                    return true;
                }

                return false;
            });

            if (shouldExclude) {
                node.attr('sandbox', null);
            }
        } catch (e) {
            // ignore
        }
    }

    function isSupportedProvider(editor, url) {
        var providers = editor.settings.media_iframes_supported_media || Object.keys(mediaProviders);
        var supported = false;

        if (typeof providers === 'string') {
            providers = providers.split(',').map(function (s) {
                return s.trim();
            });
        }

        var testUrl = normalizeUrl(url);

        for (var i = 0; i < providers.length; i++) {
            var key = providers[i];

            if (!key) {
                continue;
            }

            var trimmed = key.replace(/\/+$/, '');

            var rx;

            if (mediaProviders[key]) {
                rx = mediaProviders[key];
            } else {
                var base = escapeRegex(normalizeUrl(trimmed));

                rx = new RegExp('^' + base);
            }

            if (rx.test(testUrl)) {
                supported = mediaProviders[key] ? key : 'iframe';
                break;
            }
        }

        return supported;
    }

    function isValidElement(editor, value) {
        var elements = editor.getParam('media_valid_elements', '', 'hash');
        return elements[value] || false;
    }

    function isSupportedUrl(editor, tag, url) {
        if (editor.settings['media_' + tag + '_allow_local']) {
            return isLocalUrl(editor, url);
        }

        return true;
    }

    function isSupportedIframe(editor, url) {
        if (!isValidElement(editor, 'iframe')) {
            return false;
        }

        if (!url) {
            return false;
        }

        if (editor.settings.media_iframes_allow_local) {
            return isLocalUrl(editor, url);
        }

        var value = isSupportedProvider(editor, url);

        if (editor.settings.media_iframes_allow_supported) {
            if (isLocalUrl(editor, url)) {
                return true;
            }

            return value;
        }

        if (value) {
            return value;
        }

        return true;
    }

    function isSupportedMedia(editor, url, type, name) {
        url = url || '';

        url = stripQuery(url);
        var ext = url.split('.').pop().toLowerCase();
        type = (type || '').toLowerCase();
        name = (name || '').toLowerCase();

        var audioExts = ['mp3', 'ogg', 'oga', 'opus', 'webm', 'wav', 'm4a', 'aac', 'flac', 'aiff'];
        var videoExts = ['mp4', 'm4v', 'mov', 'ogv', 'ogg', 'webm', 'mpg', 'mpeg'];
        var objectExts = ['pdf'];
        var objectTypes = ['application/pdf'];

        // an extension valid for both audio and video is decided by the existing element, not the declared mime type
        if ((name === 'audio' || name === 'video') && audioExts.includes(ext) && videoExts.includes(ext)) {
            return isValidElement(editor, name) && isSupportedUrl(editor, name, url) ? name : false;
        }

        // a declared audio or video mime type decides the element, whatever the extension
        if (type.startsWith('audio/')) {
            return isValidElement(editor, 'audio') && isSupportedUrl(editor, 'audio', url) ? 'audio' : false;
        }

        if (type.startsWith('video/')) {
            return isValidElement(editor, 'video') && isSupportedUrl(editor, 'video', url) ? 'video' : false;
        }

        // object types are matched on mime alone, as the url may have no file extension
        if (objectTypes.includes(type) && isValidElement(editor, 'object') && isSupportedUrl(editor, 'object', url)) {
            return 'object';
        }

        if (videoExts.includes(ext) && isValidElement(editor, 'video') && isSupportedUrl(editor, 'video', url)) {
            return 'video';
        }

        if (audioExts.includes(ext) && isValidElement(editor, 'audio') && isSupportedUrl(editor, 'audio', url)) {
            return 'audio';
        }

        if (objectExts.includes(ext) && isValidElement(editor, 'object') && isSupportedUrl(editor, 'object', url)) {
            return 'object';
        }

        var value = isSupportedIframe(editor, url);

        if (value) {
            return 'iframe';
        }

        return false;
    }

    var validateIframe = function (editor, node) {
        var src = node.attr('src');

        if (isNonEditable(editor, node)) {
            return true;
        }

        if (node.attributes.length === 0) {
            return false;
        }

        return isSupportedIframe(editor, src);
    };

    // used to clean the html stored in the data-mce-html attribute
    var sanitizeSettings = {
        schema: 'mixed',
        invalid_elements: 'script,noscript,svg',
        forced_root_block: false,
        verify_html: true,
        validate: true
    };

    var sanitizeSchema = new ibis.html.Schema(sanitizeSettings);

    // walk all descendants, processing each node after its children
    function eachNode(node, callback) {
        each(node.children(), function (child) {
            eachNode(child, callback);

            callback(child);
        });
    }

    // a nested object must be a supported media object, an embed is only kept as the fallback of an object
    function validateNestedObject(editor, node, context) {
        if (isNonEditable(editor, node)) {
            return true;
        }

        if (node.name === 'embed') {
            var parent = node.parent;

            // the parent object is checked on its own, so the embed goes with it if that fails
            return !!parent && (parent.name === 'object' || (context === 'object' && !parent.parent));
        }

        if (!isValidElement(editor, 'object')) {
            return false;
        }

        var src = node.attr('data') || node.attr('src') || '';

        if (!src || !isSupportedUrl(editor, 'object', src)) {
            return false;
        }

        return isSupportedMedia(editor, src, node.attr('type') || '', 'object') === 'object';
    }

    var sanitize = function (editor, html, context) {
        // parse in context so media children, eg: <param />, are not removed as invalid
        var frag = new DomParser(sanitizeSettings, sanitizeSchema).parse(html, { context: context || 'div' });

        eachNode(frag, function (node) {
            // remove bookmark and bogus nodes
            if (node.attr('data-mce-type') === 'bookmark' || node.attr('data-mce-bogus')) {
                node.remove();

                return;
            }

            var style = node.attr('style');

            // normalise style values
            if (style) {
                node.attr('style', editor.dom.serializeStyle(editor.dom.parseStyle(style), node.name) || null);
            }

            if (node.name === 'iframe') {
                // nested iframes must pass the same allowlist as top-level ones
                if (validateIframe(editor, node) === false) {
                    node.remove();

                    return;
                }

                updateSandbox(editor, node);
            }

            if (node.name === 'object' || node.name === 'embed') {
                // nested object and embed elements must pass the same checks as top-level ones
                if (validateNestedObject(editor, node, context) === false) {
                    node.remove();

                    return;
                }
            }
        });

        return new Serializer(sanitizeSettings, sanitizeSchema).serialize(frag);
    };

    function isResponsiveMedia(node) {
        var parent = node.parent;

        if (!parent || parent.name != 'div') {
            return false;
        }

        var valid = true;

        var pStyles = DOM.parseStyle(parent.attr('style')),
            nStyles = DOM.parseStyle(node.attr('style')),
            containerStyles = { 'padding-bottom': '56.25%', position: 'relative' },
            mediaStyles = { position: 'absolute' };

        each(containerStyles, function (val, key) {
            if (!ibis.is(pStyles[key]) || pStyles[key] != val) {
                valid = false;
            }
        });

        each(mediaStyles, function (val, key) {
            if (!ibis.is(nStyles[key]) || nStyles[key] != val) {
                valid = false;
            }
        });

        return valid;
    }

    var isWithinEmbed = function (node) {
        while ((node = node.parent)) {
            if (node.attr('data-mce-object')) {
                return true;
            }
        }

        return false;
    };

    var retainAttributesAndInnerHtml = function (editor, sourceNode, targetNode) {
        var attrName;
        var attrValue;
        var attribs;
        var ai;
        var innerHtml;
        var styles;

        var boolAttrs = editor.schema.getBoolAttrs();

        var src = sourceNode.attr('src');

        if (src) {
            // the element name decides the type, as an existing element may use an extension valid for more than one
            var provider = isSupportedMedia(editor, src, '', sourceNode.name), defaultAttributes = getMediaProps(editor, { src: src }, provider);

            each(defaultAttributes, function (val, name) {
                if (!ibis.is(sourceNode.attr(name)) && !(name in boolAttrs)) {

                    if (name === 'style' && ibis.is(val, 'object')) {
                        val = editor.dom.serializeStyle(val);
                    }

                    sourceNode.attr(name, val);
                }
            });

            updateSandbox(editor, sourceNode);
        }

        var style = editor.dom.parseStyle(sourceNode.attr('style'));

        var width = sourceNode.attr('width') || style.width || '';
        var height = sourceNode.attr('height') || style.height || '';

        var style = editor.dom.parseStyle(sourceNode.attr('style'));

        var legacyAttributes = ['bgcolor', 'align', 'border', 'vspace', 'hspace'];

        each(legacyAttributes, function (na) {
            var v = sourceNode.attr(na);

            if (v) {
                switch (na) {
                    case 'bgcolor':
                        style['background-color'] = v;
                        break;
                    case 'align':
                        if (/^(left|right)$/.test(v)) {
                            style['float'] = v;
                        } else {
                            style['vertical-align'] = v;
                        }
                        break;
                    case 'vspace':
                        style['margin-top'] = v;
                        style['margin-bottom'] = v;
                        break;
                    case 'hspace':
                        style['margin-left'] = v;
                        style['margin-right'] = v;
                        break;
                    default:
                        style[na] = v;
                        break;
                }

                sourceNode.attr(na, null);
            }
        });

        attribs = sourceNode.attributes;
        ai = attribs.length;

        while (ai--) {
            attrName = attribs[ai].name;
            attrValue = attribs[ai].value;

            if (attrName === 'data-mce-html') {
                targetNode.attr(attrName, attrValue);
                continue;
            }

            if (attrName === 'data-mce-clipboard-media') {
                targetNode.attr(attrName, attrValue);
                continue;
            }

            // the cleanup plugin protects event attributes as data-mce-on*, store them as placeholder attributes
            if (attrName.indexOf('data-mce-on') === 0 && editor.settings.allow_event_attributes) {
                targetNode.attr('data-mce-p-' + attrName.substring(9), attrValue);

                continue;
            }

            if (attrName.indexOf('data-mce') !== -1) {
                if (attrName.indexOf('data-mce-p-') === -1) {
                    continue;
                }
            }

            // node uses img placeholder, so store element specific attributes
            if (targetNode.name === 'img') {
                // autoplay has already been handled to prevent autoplay
                if (attrName === 'data-mce-p-autoplay') {
                    targetNode.attr(attrName, attrValue);

                    continue;
                }

                // an attribute already stored for the placeholder must not be prefixed again
                if (attrName.indexOf('data-mce-p-') !== 0 && (!htmlSchema.isValid('img', attrName) || attrName == 'src')) {
                    attrName = 'data-mce-p-' + attrName;
                }
            }

            if (attrName.indexOf('on') === 0 && editor.settings.allow_event_attributes) {
                attrName = 'data-mce-p-' + attrName;
            }

            if (attrName.indexOf('-') !== -1) {
                targetNode.attr(attrName, attrValue);
                continue;
            }

            if (htmlSchema.isValid(targetNode.name, attrName)) {
                targetNode.attr(attrName, attrValue);
            }

            if (ibis.is(boolAttrs[attrName]) && attrValue == "false") {
                targetNode.attr(attrName, null);
            }

            if (attrName == 'sandbox' && attrValue === false) {
                targetNode.attr(attrName, null);
            }
        }

        if (width && !style.width) {
            style.width = /^[0-9.]+$/.test(width) ? (width + 'px') : width;
        }

        if (height && !style.height) {
            style.height = /^[0-9.]+$/.test(height) ? (height + 'px') : height;
        }

        var classes = [];

        if (sourceNode.attr('class')) {
            classes = sourceNode.attr('class').replace(/mce-(\S+)/g, '').replace(/\s+/g, ' ').trim().split(' ');
        }

        var props = lookup[sourceNode.attr('type')] || lookup[sourceNode.attr('classid')] || { name: sourceNode.name };

        classes.push('mce-object mce-object-' + props.name);

        if (sourceNode.name == 'audio') {
            var agent = navigator.userAgent.match(/(Chrome|Safari|Gecko)/);

            if (agent) {
                classes.push('mce-object-agent-' + agent[0].toLowerCase());
            }
        }

        targetNode.attr('class', ibis.trim(classes.join(' ')));

        var styles = editor.dom.serializeStyle(style);

        if (styles) {
            targetNode.attr('style', styles);
        }

        if (!src) {
            var sources = sourceNode.getAll('source');

            if (sources.length) {
                var node = sources[0], name = 'src';

                if (targetNode.name === 'img') {
                    name = 'data-mce-p-' + name;
                }

                targetNode.attr(name, node.attr('src'));
            }
        }

        if (sourceNode.name === 'object') {
            if (!sourceNode.attr('data')) {
                var params = sourceNode.getAll('param');

                each(params, function (param) {
                    if (param.attr('name') === 'src' || param.attr('name') === 'url') {
                        targetNode.attr({
                            'data-mce-p-data': param.attr('value')
                        });

                        return false;
                    }
                });
            }

            targetNode.attr('data-mce-p-type', props.type);
        }

        if (sourceNode.firstChild) {
            innerHtml = new ibis.html.Serializer({ inner: true }).serialize(sourceNode);
        }

        if (innerHtml) {
            targetNode.attr("data-mce-html", escape(sanitize(editor, innerHtml, sourceNode.name)));
            targetNode.empty();
        }
    };

    function processNodeAttributes(editor, tag, node) {
        var attribs = {}, styles = {};

        var boolAttrs = editor.schema.getBoolAttrs();

        for (var key in node.attributes.map) {
            var value = node.attributes.map[key];

            if (key === 'src' && node.name === 'img') {
                continue;
            }

            if (key === 'draggable' || key === 'contenteditable') {
                continue;
            }

            if (key.indexOf('on') === 0) {
                continue;
            }

            if (key.indexOf('data-mce-p-') === 0) {
                key = key.substring(11);
            }

            if (key === 'data-mce-width' || key === 'data-mce-height') {
                key = key.substring(9);
            }

            if (key.indexOf('data-mce-') === 0) {
                continue;
            }

            if (node.name == 'span' && node.attr('data-mce-object')) {
                continue;
            }

            if (!editor.schema.isValid(tag, key) && key.indexOf('-') == -1) {
                continue;
            }

            if (key === 'class') {
                var align = value.match(/mce-object-preview-(left|center|right)/);

                if (align) {
                    styles = extend(styles, alignStylesMap[align[1]]);

                    if (!node.attr('style')) {
                        node.attr('style', editor.dom.serializeStyle(styles));
                    }
                }

                value = cleanClassValue(value);
            }

            if (key === 'style' && value) {
                var styleObject = editor.dom.parseStyle(value);

                // eslint-disable-next-line no-loop-func
                each(['width', 'height'], function (key) {
                    if (tag === 'audio') {
                        return true;
                    }

                    if (!styleObject[key]) {
                        return true;
                    }

                    var attrValue = ibis.is(node.attr(key)) ? node.attr(key) : '';

                    if (attrValue && !/\D/.test(attrValue)) {
                        attrValue += 'px';
                    }

                    if (attrValue && attrValue == styleObject[key]) {
                        delete styleObject[key];
                    }
                });

                styleObject = extend(styleObject, styles);

                value = editor.dom.serializeStyle(styleObject);

                value = value || null;
            }

            if (key === 'src' || key === 'poster' || key === 'data') {
                value = editor.convertURL(value);
            }

            if (boolAttrs[key]) {
                value = key;
            }

            attribs[key] = value;
        }

        if (!node.attr('data')) {
            var params = node.getAll('param');

            if (params.length) {
                var param = params[0];

                var value = param.attr('src') || param.attr('url') || null;

                if (value) {
                    attribs.src = editor.convertURL(value);

                    param.remove();
                }
            }
        }

        return attribs;
    }

    var createPlaceholderNode = function (editor, node) {
        var placeHolder;

        placeHolder = new Node('img', 1);
        placeHolder.shortEnded = true;

        retainAttributesAndInnerHtml(editor, node, placeHolder);

        placeHolder.attr({
            src: transparentSrc,
            "data-mce-object": node.name
        });

        if (isNonEditable(editor, node)) {
            placeHolder.attr('contenteditable', 'false');
            placeHolder.attr('data-mce-resize', 'false');
        }

        return placeHolder;
    };

    function createReplacementNode(editor, node) {
        var html = new ibis.html.Serializer().serialize(node);

        var div = editor.dom.create('div', {}, html);

        return div.firstChild;
    }

    var createPreviewNode = function (editor, node) {
        var previewWrapper;
        var previewNode;
        var shimNode;
        var name = node.name;

        var msg = editor.getLang('media.preview_hint', 'Click to activate, ALT + Click to toggle placeholder');
        msg = msg.replace(/%s/g, 'ALT');

        if (node.attr('autoplay')) {
            node.attr('data-mce-p-autoplay', node.attr('autoplay'));

            node.attr('autoplay', null);
        }

        if (name == 'iframe' && node.attr('src')) {
            var src = node.attr('src');

            node.attr('data-mce-p-src', src);

            node.attr('src', src.replace('autoplay=1', 'autoplay=0'));
        }

        var canResize = function (node) {
            if (node.name === 'video') {
                return 'proportional';
            }

            if (node.name === 'iframe') {
                if (isSupportedMedia(editor, node.attr('src'))) {
                    return 'proportional';
                }

                return 'true';
            }

            return 'false';
        };

        var classes = ['mce-object-preview', 'mce-object-' + name];

        var styles = {}, styleVal = editor.dom.parseStyle(node.attr('style'));

        each(['width', 'height'], function (key) {
            var val = node.attr(key) || styleVal[key] || '';

            if (val && !/(%|[a-z]{1,3})$/.test(val)) {
                val += 'px';
            }

            styles[key] = val;
        });

        each(styleVal, function (value, key) {
            if (/(margin|float|align)/.test(key)) {
                styles[key] = value;
            }
        });

        if (isCenterAligned(styleVal)) {
            classes.push('mce-object-preview-center');

            delete styles['margin-left'];
            delete styles['margin-right'];
        }

        if (styleVal['float']) {
            classes.push('mce-object-preview-' + styleVal['float']);

            delete styles['float'];
        }

        previewWrapper = Node.create('span', {
            'contentEditable': 'false',
            'data-mce-contenteditable': 'true',
            'data-mce-object': name,
            'class': classes.join(' '),
            'aria-details': msg,
            'data-mce-resize': canResize(node),
            'style': editor.dom.serializeStyle(styles)
        });

        previewNode = Node.create(name, {
            src: node.attr('src')
        });

        retainAttributesAndInnerHtml(editor, node, previewNode);

        shimNode = Node.create('span', {
            'class': 'mce-object-shim'
        });

        previewWrapper.append(previewNode);
        previewWrapper.append(shimNode);

        return previewWrapper;
    };

    /**
     * Find the media element within a preview wrapper. It is normally the first child, but may be nested
     * if the wrapper content has been wrapped in another element, eg: an inline format span
     * @param {ibis/html/Node} parent
     * @param {String} tag
     * @returns {ibis/html/Node|null}
     */
    function findMediaNode(parent, tag) {
        if (!parent || !tag) {
            return null;
        }

        tag = tag.toLowerCase();

        if (parent.firstChild && parent.firstChild.name === tag) {
            return parent.firstChild;
        }

        return parent.getAll(tag)[0] || null;
    }

    var previewToPlaceholder = function (editor, node) {
        var obj = new ibis.html.DomParser({}, editor.schema).parse(node.innerHTML);
        var ifr = findMediaNode(obj, node.getAttribute('data-mce-object')) || obj.firstChild;

        if (!ifr) {
            return node;
        }

        var placeholder = createPlaceholderNode(editor, ifr);

        var replacement = createReplacementNode(editor, placeholder);

        editor.dom.replace(replacement, node);

        return replacement;
    };

    var placeholderToPreview = function (editor, node) {
        var name;

        var placeholder = new Node('img', 1);
        placeholder.shortEnded = true;

        var attributes = node.attributes, i = attributes.length;

        while (i--) {
            name = attributes[i].nodeName;
            placeholder.attr(name, '' + node.getAttribute(name));
        }

        var elm = nodeToMedia(editor, placeholder);

        var preview = createPreviewNode(editor, elm);

        var replacement = createReplacementNode(editor, preview);

        editor.dom.replace(replacement, node);

        return replacement;
    };

    function parseAndSanitize(editor, elm) {
        var settings = {
            validate: editor.settings.validate,
            sanitize_html: editor.settings.sanitize_html,
            // the re-parse validates, so it must be told that event attributes are allowed
            allow_event_attributes: !!editor.settings.allow_event_attributes
        };

        var html = new Serializer(settings, editor.schema).serialize(elm);
        return new DomParser(settings, editor.schema).parse(html);
    }

    function nodeToMedia(editor, node) {
        var elm, tag = node.attr('data-mce-object'), attribs = {};

        if (!tag) {
            return null;
        }

        tag = tag.toLowerCase();

        // must be a valid tag
        if (!['object', 'embed', 'video', 'audio', 'iframe'].includes(tag)) {
            return null;
        }

        if (isResponsiveMedia(node)) {
            var parent = node.parent;

            parent.attr('contenteditable', null);
            parent.attr('data-mce-contenteditable', null);
        }

        elm = new Node(tag, 1);

        attribs = processNodeAttributes(editor, tag, node);

        if (/\s*mce-object-preview\s*/.test(node.attr('class'))) {
            var media = findMediaNode(node, tag);

            if (media) {
                node = media;
            }
        }

        attribs = extend(attribs, processNodeAttributes(editor, tag, node));

        elm.attr(attribs);

        var html = node.attr('data-mce-html');

        if (html) {
            var childNodes = parseHTML(unescape(html));

            each(childNodes, function (child) {
                var inner;

                if (child.name === 'html') {
                    var inner = new Node('#text', 3);
                    inner.raw = true;
                    inner.value = sanitize(editor, child.value, tag);
                    elm.append(inner);
                } else {
                    // an embed is only restored as the fallback of an object
                    if (child.name === 'embed' && tag !== 'object') {
                        return;
                    }

                    var inner = new Node(child.name, 1);

                    inner.shortEnded = true;

                    each(child.value, function (val, key) {
                        if (htmlSchema.isValid(inner.name, key)) {
                            inner.attr(key, val);
                        }
                    });

                    elm.append(inner);

                    if (inner.name == 'source' && inner.attr('src') == elm.attr('src')) {
                        elm.attr('src', null);
                    }
                }
            });
        }

        elm.attr('data-mce-html', null);

        if (tag === 'object' && elm.getAll('embed').length === 0 && objectRequiresEmbed(elm.attr('type')) && elm.attributes.length) {
            var embed = new Node('embed', 1);

            embed.shortEnded = true;

            each(attribs, function (value, name) {
                if (name === 'data') {
                    embed.attr('src', value);
                }

                if (htmlSchema.isValid('embed', name)) {
                    embed.attr(name, value);
                }
            });

            elm.append(embed);
        }

        if (tag === 'iframe') {
            updateSandbox(editor, elm);
        }

        // re-parse to validate the content
        var frag = parseAndSanitize(editor, elm);
        var newElement = frag.getAll(tag)[0];

        return newElement || elm;
    }

    var convertPlaceholderToMedia = function (editor, node) {
        var elm = nodeToMedia(editor, node);

        if (!elm) {
            node.remove();

            return null;
        }

        if (!isObjectEmbed(elm.name)) {
            node.empty();
        }

        node.replace(elm);
        node.empty();

        return elm;
    };

    var convertMediaToPlaceholder = function (editor, node) {
        var media_live_embed = editor.settings.media_live_embed;
        var strict_embed = editor.settings.media_strict_embed !== false;

        if (node.parent.attr('data-mce-object')) {
            return false;
        }

        if (node.firstChild && node.firstChild.attr('data-mce-type') == 'bookmark') {
            node.firstChild.remove();
        }

        if (node.name === 'iframe') {
            if (!node.attr('src')) {
                media_live_embed = false;
            } else if (validateIframe(editor, node) === false) {
                node.remove();
                return false;
            }
        }

        if (!isValidElement(editor, node.name) && !isNonEditable(editor, node)) {
            node.remove();
            return false;
        }

        if (node.name !== 'iframe') {
            var src = node.attr('src') || node.attr('data') || '';

            var type = node.attr('type') || node.attr('data-mce-p-type') || '';

            if (!src) {
                if (node.name === 'video' || node.name === 'audio') {
                    var sources = node.getAll('source');

                    for (var j = 0; j < sources.length; j++) {
                        var source = sources[j];

                        if (!source.attr('src')) {
                            continue;
                        }

                        if (!isSupportedUrl(editor, node.name, source.attr('src'))) {
                            source.remove();
                            sources.splice(j, 1);
                        }
                    }

                    if (sources.length) {
                        src = sources[0].attr('src');
                        type = sources[0].attr('type') || type;
                    }
                }

                if (node.name === 'object') {
                    var params = node.getAll('param');

                    if (params.length) {
                        for (var j = 0; j < params.length; j++) {
                            var param = params[j];

                            // <param name="movie" value="url" />
                            if (param.attr('name') === 'movie') {
                                src = param.attr('value');
                            }
                        }
                    }

                    // an embed child can provide the src and the mime type
                    var embed = node.getAll('embed');

                    if (embed.length) {
                        src = src || embed[0].attr('src');
                        type = type || embed[0].attr('type');
                    }
                }
            }

            if (src) {
                if (!isSupportedUrl(editor, node.name, src)) {
                    node.remove();
                    return false;
                }
            } else {
                media_live_embed = false;
                return false;
            }

            if (strict_embed) {
                var newName = isSupportedMedia(editor, src, type, node.name);

                if (!newName) {
                    node.remove();
                    return false;
                }

                if (newName == 'iframe' && !isSupportedProvider(editor, src)) {
                    node.remove();
                    return false;
                }

                if (newName !== node.name) {
                    // eslint-disable-next-line no-loop-func
                    each(node.children(), function (elm) {
                        if (!editor.schema.isValidChild(newName, elm.name)) {
                            elm.remove();
                        }
                    });
                }

                node.name = newName;

                node.attr('src', src);

                if (newName == 'object') {
                    node.attr('data', src);

                    node.attr('src', null);

                    var cleanSrc = stripQuery(src);

                    var ext = cleanSrc.split('.').pop();

                    // fall back to the declared type as the url may have no file extension
                    node.attr('type', mimes[ext] || type || 'application/octet-stream');
                }
            }
        }

        if (media_live_embed && !isObjectEmbed(node.name) && !isResponsiveMedia(node) && !isNonEditable(editor, node)) {
            if (!isWithinEmbed(node)) {
                node.replace(createPreviewNode(editor, node));
            }
        } else {
            if (!isWithinEmbed(node)) {
                if (isResponsiveMedia(node)) {
                    node.parent.attr({
                        'contentEditable': 'false',
                        'data-mce-contenteditable': 'true'
                    });
                }

                node.replace(createPlaceholderNode(editor, node));
            }
        }
    };

    var placeHolderConverter = function (editor) {
        return function (nodes) {
            var i = nodes.length;
            var node;

            while (i--) {
                node = nodes[i];

                if (!node.parent) {
                    continue;
                }

                if (convertMediaToPlaceholder(editor, node) === false) {
                    continue;
                }
            }
        };
    };

    function getMediaHtml(ed, value) {
        if (typeof value == "string") {
            value = { 'src': value };
        }

        var html, nodeName = 'iframe', attribs = {}, innerHTML = '';

        var src = stripQuery(value.src);

        if (/\.(mp4|m4v|ogg|webm|ogv)$/.test(src)) {
            nodeName = 'video';
        } else if (/\.(mp3|m4a|oga)$/.test(src)) {
            nodeName = 'audio';
        }

        nodeName = value.mediatype || nodeName;

        var boolAttrs = ed.schema.getBoolAttrs();

        each(value, function (val, name) {
            if (val == '' && !boolAttrs[name]) {
                return true;
            }

            if (value.innerHTML) {
                innerHTML = value.innerHTML;
            }

            if (ed.schema.isValid(nodeName, name) || name.indexOf('-') !== -1) {
                if (name == 'class') {
                    val = val.replace(/mce-(\S+)/g, '').replace(/\s+/g, ' ').trim();
                }

                attribs[name] = val;
            }
        });

        if (nodeName == 'iframe' && !attribs.sandbox) {
            attribs.sandbox = '';
        }

        html = ed.dom.createHTML(nodeName, attribs, innerHTML);

        return html;
    }

    function isMediaHtml(ed, html) {
        var trimmedString = html.trim();
        var match = trimmedString.match(/^<([a-zA-Z0-9]+)\b/);

        if (match) {
            return isPreviewMedia(match[1].toLowerCase());
        }

        return false;
    }

    function htmlToData(ed, mediatype, html) {
        var data = {
            innerHTML: ''
        };

        try {
            html = unescape(html);
        } catch (e) {
            // error
        }

        var nodes = parseHTML(html);

        each(nodes, function (node, i) {
            if (node.name == "source") {
                if (!data.source) {
                    data.source = [];
                }

                var val = ed.convertURL(node.value.src);

                data.source.push(val);
            }

            if (node.name == "param") {
                if (isUrlValue(node.value.name)) {
                    node.value.value = ed.convertURL(node.value.value);
                }

                data[node.value.name] = node.value.value;
            }

            if (node.name == "track") {
                data.innerHTML += ed.dom.createHTML(node.name, node.value);
            }

            if (node.name == "html") {
                data.innerHTML += node.value;
            }
        });

        return data;
    }

    var getMediaData = function (ed) {
        var data = {}, mediatype;
        var node = ed.dom.getParent(ed.selection.getNode(), '[data-mce-object]');

        var boolAttrs = ed.schema.getBoolAttrs();

        if (!node || node.nodeType != 1) {
            return data;
        }

        if (node.className.indexOf('mce-object-preview') !== -1) {

            var i, attribs = node.attributes;

            for (i = attribs.length - 1; i >= 0; i--) {
                var item = attribs.item(i),
                    name = item.name,
                    value;

                if (name == 'contenteditable') {
                    continue;
                }

                if (name.indexOf('data-mce-') == -1 && name.indexOf('aria-') == -1) {
                    data[name] = ed.dom.getAttrib(node, name);
                }
            }

            node = ed.dom.select('audio,video,iframe', node)[0];
        }

        mediatype = node.getAttribute('data-mce-object') || node.nodeName.toLowerCase();

        var html = ed.dom.getAttrib(node, 'data-mce-html');

        if (html) {
            data = extend(data, htmlToData(ed, mediatype, html));
        }

        data.src = ed.dom.getAttrib(node, 'data-mce-p-src') || ed.dom.getAttrib(node, 'data-mce-p-data') || ed.dom.getAttrib(node, 'src');

        data.src = ed.convertURL(data.src);

        if (data.src == transparentSrc) {
            data.src = '';
        }

        var i, attribs = node.attributes;

        for (i = attribs.length - 1; i >= 0; i--) {
            var item = attribs.item(i),
                name = item.name,
                value;

            value = ed.dom.getAttrib(node, name);

            if (name.indexOf('data-mce-p-') !== -1) {
                name = name.substr(11);
            }

            if (name === "data" || name === "src") {
                continue;
            }

            if (name === "type" || name === "codebase" || name === "classid") {
                continue;
            }

            if (name === "poster") {
                value = ed.convertURL(value);
            }

            if (name === 'flashvars') {
                value = decodeURIComponent(value);
            }

            if (name.indexOf('data-mce-') !== -1) {
                continue;
            }

            if (name == 'class') {
                value = value.replace(/mce-[\w\-]+/g, '').replace(/\s+/g, ' ').trim();
            }

            if (boolAttrs[name]) {
                value = true;
            }

            data[name] = value;
        }

        each(['width', 'height'], function (key) {
            var val = ed.dom.getAttrib(node, key);

            if (val) {
                data[key] = val;
            } else {
                val = ed.dom.getStyle(node, key);

                if (val && val.indexOf('%') === -1 && !isNaN(parseInt(val, 10))) {
                    data[key] = parseInt(val, 10);
                }
            }
        });

        data.mediatype = mediatype;

        return data;
    };

    var updateMedia = function (ed, data, elm) {
        var preview, attribs = {}, node = ed.dom.getParent(elm || ed.selection.getNode(), '[data-mce-object]');
        var boolAttrs = ed.schema.getBoolAttrs();

        boolAttrs.preload = true;

        var nodeName = node.nodeName.toLowerCase();

        each(['block', 'center', 'left', 'right'], function (val) {
            ed.dom.removeClass(node, 'mce-object-preview-' + val);
        });

        if (node.className.indexOf('mce-object-preview') !== -1) {
            preview = node;

            nodeName = node.getAttribute('data-mce-object');

            node = ed.dom.select(nodeName, node)[0];
        }

        if (preview) {
            preview.removeAttribute('style');
        }

        each(data, function (value, name) {
            if (name === 'innerHTML' && value) {
                attribs['data-mce-html'] = escape(value);
                return true;
            }

            if (nodeName !== 'img' && (!htmlSchema.isValid(nodeName, name) && name.indexOf('-') == -1)) {
                return true;
            }

            if (name in boolAttrs && (value == "false" || !value)) {
                value = null;

                if (name == 'autoplay') {
                    attribs['data-mce-p-' + name] = null;
                }
            }

            if (nodeName === 'img' && (!htmlSchema.isValid(nodeName, name) || name === 'src') && value !== null) {
                attribs['data-mce-p-' + name] = value;
                return true;
            }

            if (nodeName == 'iframe' && name == 'src') {
                attribs['data-mce-p-' + name] = value;
                value = value.replace('autoplay=1', 'autoplay=1');
            }

            if (name == 'class' && value) {
                ed.dom.addClass(node, value);
                return true;
            }

            if (name == 'style') {

                if (value) {
                    if (ibis.is(value, 'object')) {
                        value = ed.dom.serializeStyle(value);
                    }

                    ed.dom.setStyles(node, ed.dom.parseStyle(value));

                    return true;
                }

                value = null;
            }

            if (name == 'sandbox' && value === false) {
                value = null;
            }

            attribs[name] = value;
        });

        ed.dom.setAttribs(node, attribs);

        var styleObject = ed.dom.parseStyle(node.getAttribute('style'));

        if (preview) {
            if (isCenterAligned(styleObject)) {
                ed.dom.addClass(preview, 'mce-object-preview-center');
            }

            if (styleObject['float']) {
                ed.dom.addClass(preview, 'mce-object-preview-' + styleObject['float']);
            }
        }

        each(['width', 'height'], function (key) {
            if (attribs[key]) {
                ed.dom.setStyle(node, key, attribs[key]);

                if (preview) {
                    ed.dom.setStyle(preview, key, attribs[key]);
                }
            }
        });
    };

    /**
     * @package   	JCE
     * @copyright 	Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
     * @copyright   Copyright 2009, Moxiecode Systems AB
     * @copyright   Copyright (c) 1999-2015 Ephox Corp. All rights reserved
     * @license   	GNU General Public License version 2 or later; see LICENSE.txt
     * JCE is free software. This version may have been modified pursuant
     * to the GNU General Public License, and as distributed it includes or
     * is derivative of works licensed under the GNU General Public License or
     * other free or open source software licenses.
     */

    ibis.PluginManager.add('media', function (ed, url) {
        var custom_sandbox_iframes_exclusions = ed.getParam('media_iframes_sandbox_exclusions');

        if (custom_sandbox_iframes_exclusions && typeof custom_sandbox_iframes_exclusions === 'string') {
            custom_sandbox_iframes_exclusions = custom_sandbox_iframes_exclusions.split(',').map(function (item) {
                return item.trim();
            });
        }

        extendSandboxExclusions(custom_sandbox_iframes_exclusions);

        function isMediaObject(node) {
            node = node || ed.selection.getNode();
            return ed.dom.getParent(node, '[data-mce-object]');
        }

        function isMediaNode(node) {
            return node && isMediaObject(node);
        }

        function findMediaNode(elm, nodeName) {
            var nodes = ed.dom.select(nodeName, elm);
            return nodes.length ? nodes[0] : null;
        }

        function objectActivate(ed, e) {
            var node = isMediaObject(e.target);

            if (node && !isNonEditable(ed, node)) {
                ed.selection.select(node);

                if (ed.dom.getAttrib(node, 'data-mce-selected')) {
                    node.setAttribute('data-mce-selected', '2');
                }

                if (e.type === 'mousedown' && e.altKey) {
                    if (node.nodeName !== 'IMG') {
                        e.target = previewToPlaceholder(ed, node);
                    }
                }

                e.stopImmediatePropagation();
                e.preventDefault();

                return;
            }
        }

        ed.onMouseDown.add(objectActivate);
        ed.onKeyDown.add(objectActivate);

        ed.onNodeChange.addToTop(function (ed, cm, n, collapsed, o) {
            if (isMediaNode(n) && !isNonEditable(ed, n) && !o.contenteditable) {
                o.contenteditable = true;
            }
        });

        ed.onPreInit.add(function () {
            ed.onUpdateMedia.add(function (ed, o) {
                if (!o.before || !o.after) {
                    return;
                }

                if (!isSupportedMedia(ed, o.before)) {
                    return;
                }

                each(ed.dom.select('video.mce-object, audio.mce-object, iframe.mce-object, img.mce-object'), function (elm) {
                    var src = elm.getAttribute('src');

                    if (elm.nodeName === 'IMG') {
                        src = elm.getAttribute('data-mce-p-src');
                    }

                    if (elm.nodeName === 'VIDEO' || elm.nodeName === 'AUDIO') {
                        var html = elm.getAttribute('data-mce-html');

                        if (html) {
                            // parse in an inert document so nothing in the html loads or runs
                            var tmp = document.implementation.createHTMLDocument('').createElement(elm.nodeName);
                            tmp.innerHTML = unescape(html);

                            each(tmp.childNodes, function (el) {
                                if (el.nodeName == 'SOURCE') {
                                    if (el.getAttribute('src') == o.before) {
                                        el.setAttribute('src', o.after);
                                    }
                                }
                            });

                            elm.setAttribute('data-mce-html', escape(tmp.innerHTML));
                        }

                        var poster = elm.getAttribute('poster');

                        if (poster && poster == o.before) {
                            elm.setAttribute('poster', o.after);
                        }
                    }

                    if (src == o.before) {
                        updateMedia(ed, { src: o.after }, elm);
                    }
                });
            });

            if (ed.settings.schema === "html4") {
                ed.schema.addValidElements('iframe[longdesc|name|src|frameborder|marginwidth|marginheight|scrolling|align|width|height|allowfullscreen|seamless|*]');
                ed.schema.addValidElements('video[src|autobuffer|autoplay|loop|controls|width|height|poster|*],audio[src|autobuffer|autoplay|loop|controls|*],source[src|type|media|*],embed[src|type|width|height|*]');
            }

            ed.parser.addNodeFilter('iframe,video,audio,object,embed',
                placeHolderConverter(ed));

            ed.serializer.addAttributeFilter('data-mce-object', function (nodes, name) {
                var i = nodes.length, node;

                while (i--) {
                    node = nodes[i];

                    if (!node.parent) {
                        continue;
                    }

                    convertPlaceholderToMedia(ed, node);
                }
            });

            ed.dom.bind(ed.getDoc(), 'touchstart', function (e) {
                objectActivate(ed, e);
            });
        });

        ed.onInit.add(function () {
            var settings = ed.settings;

            each(['left', 'right', 'center'], function (align) {
                ed.formatter.register('align' + align, {
                    selector: 'span[data-mce-object]',
                    collapsed: false,
                    ceFalseOverride: true,
                    classes: 'mce-object-preview-' + align,
                    deep: true,
                    onremove: function (elm) {
                        each(['left', 'right', 'center'], function (val) {
                            ed.dom.removeClass(elm, 'mce-object-preview-' + val);
                        });
                    }
                });
            });

            ed.theme.onResolveName.add(function (theme, o) {
                var name, node = ed.dom.getParent(o.node, '[data-mce-object]');

                if (node) {
                    name = node.getAttribute('data-mce-object');

                    if (o.node !== node) {
                        o.name = '';
                        return;
                    }

                    if (node.nodeName !== 'IMG') {
                        node = ed.dom.select('iframe,audio,video', node);

                        var src = ed.dom.getAttrib(node, 'src') || ed.dom.getAttrib(node, 'data-mce-p-src') || '';

                        if (src) {
                            var str = isSupportedMedia(ed, src) || '';

                            if (str) {
                                name = str[0].toUpperCase() + str.slice(1);
                            }
                        }
                    }

                    if (name === 'object') {
                        name = 'media';
                    }

                    o.name = name;
                }
            });

            ed.onObjectResized.add(function (ed, elm, width, height) {
                if (!isMediaNode(elm)) {
                    return;
                }

                if (ed.dom.hasClass(elm, 'mce-object-preview')) {
                    ed.dom.setStyles(elm, { 'width': '', 'height': '' });

                    elm = elm.firstChild;
                }

                ed.dom.setAttrib(elm, 'data-mce-width', width);
                ed.dom.setAttrib(elm, 'data-mce-height', height);

                ed.dom.removeAttrib(elm, 'width');
                ed.dom.removeAttrib(elm, 'height');

                ed.dom.setStyles(elm, { 'width': width, 'height': height });
            });

            ed.dom.bind(ed.getDoc(), 'keyup click', function (e) {
                var node = ed.selection.getNode();

                if (!node.hasAttribute('data-mce-object')) {
                    return;
                }

                each(ed.dom.select('.mce-object-preview video, .mce-object-preview audio'), function (elm) {
                    elm.pause();
                });

                if (node) {
                    if (node.nodeName === "IMG" && node.getAttribute('data-mce-object') !== 'object') {
                        if (isNonEditable(ed, node)) {
                            return;
                        }

                        if (e.type === 'click' && e.altKey) {
                            e.target = placeholderToPreview(ed, node);
                        }
                    }
                }
            });

            ed.onBeforeExecCommand.add(function (ed, cmd, ui, values, o) {
                if (cmd && (cmd == 'ApplyFormat' || cmd == 'RemoveFormat' || cmd == 'ToggleFormat')) {
                    var node = ed.selection.getNode();

                    if (ibis.is(values, 'object') && values.node) {
                        node = values.node;
                    }

                    if (isMediaNode(node) && node.nodeName !== 'IMG') {
                        var mediaNode = findMediaNode(node, node.getAttribute('data-mce-object'));

                        if (mediaNode) {
                            var range = ed.dom.createRng();
                            range.setStart(mediaNode, 0);
                            range.setEnd(mediaNode, 0);

                            var sel = ed.selection.getSel();
                            sel.removeAllRanges();
                            sel.addRange(range);
                        }

                        if (mediaNode && ibis.is(values, 'object')) {
                            values.node = mediaNode;
                        }
                    }
                }
            });

            ed.onBeforeSetContent.add(function (ed, o) {
                if (settings.media_live_embed) {
                    o.content = o.content.replace(/<br data-mce-caret="1"[^>]+>/gi, '');

                    if (/^<(iframe|video|audio)([^>]+)><\/(iframe|video|audio)>$/.test(o.content)) {
                        o.content += '<br data-mce-caret="1" />';
                    }
                }
            });
        });

        ed.onKeyDown.add(function (ed, e) {
            var node = ed.selection.getNode();

            if (e.keyCode === VK.BACKSPACE || e.keyCode === VK.DELETE) {
                if (node) {

                    if (node === ed.getBody()) {
                        node = e.target;
                    }

                    if (isMediaNode(node)) {

                        if (isNonEditable(ed, node)) {
                            e.preventDefault();
                            return;
                        }

                        node = ed.dom.getParent(node, '[data-mce-object]') || node;
                        ed.dom.remove(node);

                        ed.nodeChanged();
                    }
                }
            }
        });

        function setClipboardData(ed, e) {
            var clipboardData = e.clipboardData;

            if (!clipboardData) {
                return;
            }

            var node = isMediaObject();

            if (!node) {
                return;
            }

            if (isNonEditable(ed, node)) {
                clipboardData.clearData();
                return;
            }

            ed.selection.select(node);

            var content = ed.selection.getContent({
                contextual: true
            });

            var data = {
                html: content,
                text: content.toString()
            };

            clipboardData.clearData();
            clipboardData.setData('text/html', data.html);
            clipboardData.setData('text/plain', data.text);
        }

        ed.onCopy.add(setClipboardData);
        ed.onCut.add(setClipboardData);

        function updatePreviewSelection(ed) {
            each(ed.dom.select('.mce-object-preview', ed.getBody()), function (node) {

                if (ed.dom.isBlock(node.parentNode) && !node.previousSibling && !node.nextSibling) {
                    ed.dom.insertAfter(ed.dom.create('br', { 'data-mce-bogus': 1 }), node);
                }
            });
        }

        ed.onSetContent.add(function (ed, o) {
            updatePreviewSelection(ed);
        });

        ed.onWfEditorSave.add(function (ed, o) {
            var body = DOM.create('div', {}, o.content);

            each(DOM.select('audio,video,object,iframe,embed', body), function (tag) {
                var name = tag.nodeName.toLowerCase();

                if (!isValidElement(ed, name) && !isNonEditable(ed, tag)) {
                    DOM.remove(tag);
                }
            });

            o.content = body.innerHTML;
        });

        ibis.util.MediaEmbed = {
            dataToHtml: function (name, data, innerHtml) {
                var html = '';

                if (name === "iframe" || name === "video" || name === "audio") {
                    if (typeof data === "string") {
                        html = data;
                    } else {
                        html = ed.dom.createHTML(name, data, innerHtml);
                    }
                }

                return html;
            }
        };

        ed.addCommand('insertMediaHtml', function (ui, value) {
            var data = {}, name = 'iframe', innerHtml = '';

            if (typeof value === 'string') {
                data = value;
            } else if (value.name && value.data) {
                name = value.name, data = value.data;
                innerHtml = value.innerHtml || '';
            }

            var html = ibis.util.MediaEmbed.dataToHtml(name, data, innerHtml);

            ed.execCommand('mceInsertContent', false, html, {
                skip_undo: 1
            });

            updatePreviewSelection(ed);

            ed.undoManager.add();
        });

        extend(this, {
            getMediaData: function () {
                return getMediaData(ed);
            },

            getMediaProps: function (data, provider) {
                return getMediaProps(ed, data, provider);
            },

            updateMedia: function (data) {
                return updateMedia(ed, data);
            },

            isMediaObject: function (node) {
                return isMediaObject(node);
            },

            isSupportedMedia: function (url) {
                return isSupportedMedia(ed, url);
            },

            getMediaHtml: function (data) {
                return getMediaHtml(ed, data);
            },

            isMediaHtml: function (html) {
                return isMediaHtml(ed, html);
            },

            convertMediaToPlaceholder: function (node) {
                return convertMediaToPlaceholder(ed, node);
            }
        });
    });

})();
