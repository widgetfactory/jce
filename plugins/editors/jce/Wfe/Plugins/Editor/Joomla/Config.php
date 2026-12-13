<?php
/**
 * @package     JCE
 * @subpackage  Editor
 *
 * @copyright   Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */
namespace Wfe\Plugins\Editor\Joomla;

\defined('_JEXEC') or die;

use Joomla\CMS\Editor\Editor;
use Joomla\CMS\Factory;
use Joomla\CMS\Uri\Uri;

class Config
{
    public static function getConfig(&$settings, $application = null)
    {
        if (empty($settings['joomla_xtd_buttons'])) {
            $settings['joomla_xtd_buttons'] = array();
        }

        $list = array();

        // skip buttons better implemented by editor
        $excluded = array('readmore', 'pagebreak', 'image');

        $buttons = Editor::getInstance('jce')->getButtons('__jce__', $excluded);

        $wa = null;

        if (method_exists(Factory::getApplication()->getDocument(), 'getWebAssetManager')) {
            $wa = Factory::getApplication()->getDocument()->getWebAssetManager();
        }

        foreach ($buttons as $button) {
            // Joomla 5 buttons use the plugin element as the button name and "editors-xtd_<element>" as the name property
            $name = method_exists($button, 'getButtonName') ? $button->getButtonName() : $button->get('name');

            if (in_array($name, $excluded) || !$button->get('name')) {
                continue;
            }

            $action  = (string) $button->get('action', '');
            $options = method_exists($button, 'getOptions') ? $button->getOptions() : (array) $button->get('options', array());

            // load the button action script, eg: modal-media
            if ($wa) {
                $asset = 'editor-button.' . $name;

                if ($wa->assetExists('style', $asset)) {
                    $wa->useStyle($asset);
                }

                if ($wa->assetExists('script', $asset)) {
                    $wa->useScript($asset);
                }

                if ($action === 'modal' && $wa->assetExists('script', 'joomla.dialog')) {
                    $wa->useScript('joomla.dialog');
                }
            }

            $link = (string) $button->get('link', '');
            $href = '';

            // a button without a link, eg: readmore, has no href
            if ($link !== '' && $link[0] !== '#') {
                $link = strpos($link, '&amp;') !== false ? htmlspecialchars_decode($link) : $link;
                $href = Uri::base(true) . '/' . $link;

                if (!isset($options['src'])) {
                    $options['src'] = $href;
                }
            } else if (isset($options['src'])) {
                $href = $options['src'];
            }

            if ($action === 'modal') {
                $icon = $button->get('icon', $name);

                $options['textHeader'] = isset($options['textHeader']) ? $options['textHeader'] : $button->get('text');
                $options['iconHeader'] = isset($options['iconHeader']) ? $options['iconHeader'] : 'icon-' . $icon;
                $options['popupType']  = isset($options['popupType']) ? $options['popupType'] : 'iframe';
            }

            $list[] = array(
                'name'    => $button->get('text'),
                'id'      => $button->get('name'),
                'title'   => $button->get('text'),
                'icon'    => 'none icon-' . $button->get('icon', $button->get('name')),
                'href'    => $href,
                'onclick' => $button->get('onclick', ''),
                'svg'     => $button->get('iconSVG'),
                'options' => $options,
                'action'  => $action,
            );
        }

        $settings['joomla_xtd_buttons']['__jce__'] = $list;
    }
}
