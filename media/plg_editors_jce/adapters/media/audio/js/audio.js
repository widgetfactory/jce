/**
 * @package   	JCE
 * @copyright 	Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
 * @license   	GNU General Public License version 2 or later; see LICENSE.txt
 * JCE is free software. This version may have been modified pursuant
 * to the GNU General Public License, and as distributed it includes or
 * is derivative of works licensed under the GNU General Public License or
 * other free or open source software licenses.
 */

/* global $, WfMediaAdapter */

WfMediaAdapter.add('audio', {
    /**
     * Parameter Object
     */
    params: {},

    props: {
        autoplay: 0,
        loop: 0,
        controls: 1,
        mute: 0
    },

    setup: function () {
        var x = 0;

        $.each(this.params, function (k, v) {
            if (k == 'attributes') {

                $.each(v, function (key, value) {
                    var $repeatable = $('.media_option.audio .uk-repeatable');

                    if (x > 0) {
                        $repeatable.eq(0).clone(true).appendTo($repeatable.parent());

                        // Refresh the $repeatable selection after appending a clone
                        $repeatable = $('.media_option.audio .uk-repeatable');
                    }

                    var $elements = $repeatable.eq(x).find('input, select');

                    $elements.eq(0).val(key);
                    $elements.eq(1).val(value);

                    x++;
                });


            } else {
                $('#audio_' + k).val(v).filter(':checkbox, :radio').prop('checked', !!v);
            }
        });
    },

    getTitle: function () {
        return this.title || this.name;
    },

    /**
     * Get the Media type
     */
    getType: function () {
        return 'audio';
    },

    /**
     * Check whether a media type is supported
     */
    isSupported: function (v) {
        if (!v) {
            return false;
        }

        // remove any query string
        v = v.split('?')[0];

        if (/\.(mp3|ogg|oga|opus|webm|wav|m4a|aac|flac|aiff)$/.test(v)) {
            return 'audio';
        }

        return false;
    },

    getValues: function (data) {
        // get source values for audio
        var sources = [];

        $('input[name="audio_source[]"]').each(function () {
            var val = $(this).val();

            // pass in unique source value only
            if (val !== data.src) {
                sources.push(val);
            }
        });

        if (sources.length) {
            // eslint-disable-next-line dot-notation
            data['audio_source'] = sources;
        }

        delete data.width;
        delete data.height;

        var agent = navigator.userAgent.match(/(Opera|Chrome|Safari|Gecko)/);

        if (agent) {
            data.classes += ' mce-object-agent-' + agent[0].toLowerCase();
        }

        // get custom mediatype values
        $('.uk-repeatable', '#audio_attributes').each(function () {
            var elements = $('input, select', this);

            var key = $(elements).eq(0).val(),
                value = $(elements).eq(1).val();

            if (key && !ibisPopup.editor.dom.isInternalAttribute(key)) {
                data['audio_' + key] = value;
            }
        });

        return data;
    },

    setValues: function (data) {
        var x = 0;
        
        $.each(data, function (key, val) {
            if (key.indexOf('audio_') === -1) {
                return true;
            }

            // remove from data object
            delete data[key];

            // remove audio_ prefix
            key = key.substr(key.indexOf('_') + 1);
            
            var $repeatable = $('.uk-repeatable', '#audio_attributes');

            if (x > 0) {
                $repeatable.eq(0).clone(true).appendTo($repeatable.parent());

                // Refresh the $repeatable selection after appending a clone
                $repeatable = $('.uk-repeatable', '#audio_attributes');
            }

            var $elements = $repeatable.eq(x).find('input, select');

            $elements.eq(0).val(key);
            $elements.eq(1).val(val);

            x++;
        });
        
        return data;
    },

    getAttributes: function (src) {
        return {
            width: '',
            height: ''
        };
    }
});