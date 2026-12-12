<?php

/**
 * @package     JCE
 * @subpackage  Editor
 *
 * @copyright   Copyright (C) 2005 - 2020 Open Source Matters, Inc. All rights reserved.
 * @copyright   Copyright (c) 2009-2026 Ryan Demmer. All rights reserved
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

\defined('_JEXEC') or die;

/* Set internal character encoding to UTF-8 */
if (function_exists('mb_internal_encoding')) {
    mb_internal_encoding("UTF-8");
}

use Joomla\CMS\Uri\Uri;

abstract class WFUtility
{
    /**
     * Multi-byte-safe strpos replacement.
     *
     * @param string  $string The input string.
     * @param string  $needle The substring to search for.
     * @param integer $offset The search offset.
     * @return int|false The position of the first occurrence of the substring, or false if not found.
     */
    public static function safe_strpos($string, $needle, $offset = 0)
    {
        if (function_exists('mb_strpos')) {
            return mb_strpos($string, $needle, $offset);
        } else {
            return strpos($string, $needle, $offset);
        }
    }

    /**
     * Multi-byte-safe substr replacement.
     *
     * @param string  $string The input string.
     * @param int     $start  The starting position.
     * @param int|null $length The length of the substring.
     * @return string The extracted substring.
     */
    public static function safe_substr($string, $start, $length = null)
    {
        if (function_exists('mb_substr')) {
            return mb_substr($string, $start, $length);
        } else {
            return substr($string, $start, $length);
        }
    }

    /**
     * Multi-byte-safe strlen replacement.
     *
     * @param string $string The input string.
     * @return int The length of the string.
     */
    public static function safe_strlen($string)
    {
        if (function_exists('mb_strlen')) {
            return mb_strlen($string);
        } else {
            return strlen($string);
        }
    }

    /**
     * Multi-byte-safe pathinfo replacement.
     * Drop-in replacement for pathinfo(), but multibyte- and cross-platform-safe.
     *
     * From PHPMailer - https://github.com/PHPMailer/PHPMailer/blob/v6.1.4/src/PHPMailer.php#L4256-L4302
     *
     * @see http://www.php.net/manual/en/function.pathinfo.php#107461
     *
     * @param string     $path    A filename or path, does not need to exist as a file
     * @param int|string $options Either a PATHINFO_* constant,
     *                            or a string name to return only the specified piece
     *
     * @return string|array
     */
    public static function mb_pathinfo($path, $options = null)
    {
        // check if multibyte string, use pathname() if not
        if (function_exists('mb_strlen')) {
            if (mb_strlen($path) === strlen($path)) {
                return pathinfo($path, $options);
            }
        }

        $ret = array('dirname' => '', 'basename' => '', 'extension' => '', 'filename' => '');

        $pathinfo = array();

        if (preg_match('#^(.*?)[\\\\/]*(([^/\\\\]*?)(\.([^.\\\\/]+?)|))[\\\\/.]*$#m', $path, $pathinfo)) {
            if (array_key_exists(1, $pathinfo)) {
                $ret['dirname'] = $pathinfo[1];
            }
            if (array_key_exists(2, $pathinfo)) {
                $ret['basename'] = $pathinfo[2];
            }
            if (array_key_exists(5, $pathinfo)) {
                $ret['extension'] = $pathinfo[5];
            }
            if (array_key_exists(3, $pathinfo)) {
                $ret['filename'] = $pathinfo[3];
            }
        }

        switch ($options) {
            case PATHINFO_DIRNAME:
            case 'dirname':
                return $ret['dirname'];
            case PATHINFO_BASENAME:
            case 'basename':
                return $ret['basename'];
            case PATHINFO_EXTENSION:
            case 'extension':
                return $ret['extension'];
            case PATHINFO_FILENAME:
            case 'filename':
                return $ret['filename'];
            default:
                return $ret;
        }
    }

    /**
     * Get the file extension from a path
     *
     * From libraries/vendor/joomla/filesystem/src/File.php
     * @copyright  Copyright (C) 2005 - 2021 Open Source Matters, Inc. All rights reserved.
     *
     * @param  string $file The file path
     * @param  bool   $lowercase Convert the extension to lowercase
     * @return string The file extension
     */
    public static function getExtension($file, $lowercase = false)
    {
        // String manipulation should be faster than pathinfo() on newer PHP versions.
        $dot = strrpos($file, '.');

        // If no dot is found or it's at the start, return an empty string (no extension)
        if ($dot === false || $dot === 0) {
            return '';
        }

        $ext = substr($file, $dot + 1);

        // Ensure the extension does not contain any slashes or directory separators
        if (strpos($ext, '/') !== false || strpos($ext, DIRECTORY_SEPARATOR) !== false) {
            return '';
        }

        if ($lowercase) {
            $ext = strtolower($ext);
        }

        return $ext;
    }

    /**
     * Remove the extension from a file name or path
     *
     * @param  string $path The file path
     * @return string The file path without the extension
     */
    public static function stripExtension($path)
    {
        return preg_replace('#\.[^.]*$#', '', $path);
    }

    /**
     * Truncate a file name so the name and its extension fit within a maximum byte length
     *
     * @param  string $name The file name without the extension
     * @param  string $ext The file extension
     * @param  int $limit The maximum length in bytes of the complete file name
     * @return string The truncated file name without the extension
     */
    public static function truncateName($name, $ext = '', $limit = 255)
    {
        // the space available for the name, allowing for the extension and separator
        $available = $limit - strlen($ext) - ($ext === '' ? 0 : 1);

        if ($available < 1 || strlen($name) <= $available) {
            return $name;
        }

        // cut on a character boundary so multibyte characters are not split
        if (function_exists('mb_strcut')) {
            $name = mb_strcut($name, 0, $available, 'UTF-8');
        } else {
            $name = substr($name, 0, $available);
        }

        // remove any separator left at the end of the truncated name
        $trimmed = rtrim($name, '._- ');

        return $trimmed === '' ? $name : $trimmed;
    }

    /**
     * Get the file name
     *
     * @param  string $path The file path
     * @return string The file name without the path or extension
     */
    public static function getFilename($path)
    {
        // check if multibyte string, use basename() if not
        if (function_exists('mb_strlen')) {
            if (mb_strlen($path) === strlen($path)) {
                return pathinfo($path, PATHINFO_FILENAME);
            }
        }

        // get basename
        $path = self::mb_basename($path);

        // remove name without extension
        return self::stripExtension($path);
    }

    /**
     * Clean a file path by normalizing directory separators and adding a prefix if needed.
     *
     * @param string $path   The file path to clean.
     * @param string $ds     The directory separator to normalize to (default '/').
     * @param string $prefix Optional prefix to prepend to the result.
     * @return string The cleaned path.
     */
    public static function cleanPath($path, $ds = '/', $prefix = '')
    {
        $path = trim(rawurldecode($path));

        // check for UNC path on IIS and set prefix
        if ($ds == '\\' && strlen($path) > 1) {
            if ($path[0] == '\\' && $path[1] == '\\') {
                $prefix = '\\';
            }
        }

        /// Normalize slashes to forward slashes
        $path = preg_replace('#[/\\\\]+#', $ds, $path);

        // return path with prefix if any
        return $prefix . $path;
    }

    /**
     * Convert a site-root-relative URI to an absolute filesystem path.
     *
     * @param string $url The site-root-relative URL to convert.
     * @return string The absolute filesystem path, or the original URL if it does not start with the site root.
     */
    public static function uriToAbsolutePath($url)
    {
        // Get the relative root URL
        $root = Uri::root(true);

        // Make sure JPATH_SITE has a trailing slash
        $base = rtrim(JPATH_SITE, '/');

        // If $url starts with the root URL, replace it with JPATH_SITE
        $path = self::safe_substr($url, 0, self::safe_strlen($root));

        if ($path === $root) {
            $relativePath = self::safe_substr($url, self::safe_strlen($root));

            return self::makePath($base, $relativePath);
        }

        // If no match, return the original URL as it is (or handle accordingly)
        return $url;
    }

    /**
     * Append a DIRECTORY_SEPARATOR to the path if required.
     *
     * @param string $path the path
     *
     * @return string path with trailing DIRECTORY_SEPARATOR
     */
    public static function fixPath($path)
    {
        return self::cleanPath($path . '/');
    }

    /**
     * Validates a string for use as a file or folder name or path, ensuring it contains only safe characters.
     *
     * Uses a deny-list rather than a narrow allow-list so that legitimately named files - created via
     * FTP, migrations or other tools and containing characters such as ' $ & + , ; = @ # - can still be
     * listed and operated on. This is safe because names/paths are always URL- and HTML-encoded on output
     * and are never passed to a shell.
     *
     * Rejects:
     * - Null bytes and control characters (0x00–0x1F, 0x7F).
     * - Invalid UTF-8 (guards against malformed/overlong sequences that could disguise a "/" or ".." and
     *   slip past the traversal check in checkPath()).
     * - Characters reserved or unsafe across filesystems, URLs and markup: \ < > " | ? * %
     *   ("%" is the percent-encoding escape - a literal one breaks URL encode/decode round-trips.)
     *
     * Everything else - all Unicode letters, marks, numbers and the remaining printable punctuation,
     * plus ":" and "/" - is permitted.
     *
     * @param string $string The input string to validate.
     *
     * @return bool True if the string contains only valid characters, false otherwise.
     */

    private static function checkCharValue($string)
    {
        // Disallow null byte
        if (strpos($string, "\x00") !== false) {
            return false;
        }

        // Require valid UTF-8. Malformed or overlong byte sequences are rejected so they cannot be used
        // to disguise a "/" or ".." and bypass the traversal check that runs against this string.
        $isUtf8 = function_exists('mb_check_encoding')
            ? mb_check_encoding($string, 'UTF-8')
            : (bool) preg_match('//u', $string); // minimal UTF-8 validity test

        if (!$isUtf8) {
            return false;
        }

        // Reject control characters and the reserved/unsafe set: \ < > " | ? * %
        // "%" is the URL percent-encoding escape; a literal one breaks client encode/decode
        // round-trips (see checkName). This runs after checkPath() urldecodes, so legitimate
        // "%20"-style encoding is already resolved and only a literal "%" reaches here.
        // (byte-wise: valid UTF-8 multibyte characters are bytes >= 0x80 and never match this range).
        if (preg_match('#[\x00-\x1F\x7F\\\\<>"|?*%]#', $string)) {
            return false;
        }

        return true;
    }

    /**
     * Validates a relative file or folder path for safe usage.
     *
     * - Decodes the path using urldecode().
     * - Rejects paths containing directory traversal sequences (../).
     * - Delegates character validation to checkCharValue(), ensuring only safe characters are used.
     * - Throws an InvalidArgumentException on failure.
     *
     * Intended for validating UTF-8-safe relative paths, including multibyte directory and file names.
     *
     * @param string $path The relative path to validate (e.g. 'images/ειδήσεις/photo.jpg').
     *
     * @return bool True if the path is valid.
     *
     * @throws InvalidArgumentException If the path contains invalid characters or traversal attempts.
     */

    public static function checkPath($path)
    {
        $path = urldecode($path);

        // "." and ".." segments, including after a "prefix:"
        if (preg_match('#(^|[/:])\.{1,2}(/|$)#', $path)) {
            throw new InvalidArgumentException('Invalid path traversal');
        }

        if (self::checkCharValue($path) === false) {
            throw new InvalidArgumentException('Invalid path');
        }

        return true;
    }

    /**
     * Validate a folder name supplied by the user.
     *
     * @param string $name The name to validate.
     *
     * @return bool True if the value is a single name.
     *
     * @throws InvalidArgumentException If the value is a path, or fails checkPath().
     */
    public static function checkFolderName($name)
    {
        self::checkPath($name);

        // fold compatibility characters first, so the checks cannot be evaded by encoding,
        // eg: a fullwidth full stop U+FF0E in place of "."
        if (class_exists('Normalizer')) {
            $normalized = \Normalizer::normalize($name, \Normalizer::FORM_KC);

            if ($normalized !== false) {
                $name = $normalized;
            }
        } else {
            $name = self::foldFullwidthAscii($name);
        }

        // ":" is valid in a path as the store prefix separator, but never in a name.
        // consecutive dots are stripped by makeSafe, so reject them rather than reduce the name
        if (self::mb_basename($name) !== $name || strpos($name, ':') !== false || strpos($name, '..') !== false) {
            throw new InvalidArgumentException('Invalid folder name');
        }

        return true;
    }

    /**
     * Validates a file or folder name for safe listing/display.
     *
     * Unlike checkPath(), this does NOT restrict the character set, so that legitimate
     * files containing characters such as &, +, ',' or non-Latin scripts remain visible
     * in the file browser (matching Joomla's own media listing behaviour). Output safety
     * (XSS) is handled by HTML-encoding names at the point of rendering on the client.
     *
     * It still rejects the genuinely dangerous constructs:
     * - Null bytes.
     * - Directory traversal sequences (../).
     * - Backslashes (Windows path separator / escape character).
     *
     * Intended for filtering items returned by the filesystem during listing, where the
     * name is only used as data and never to build a filesystem path without a further
     * checkPath()/checkPathAccess() guard at the point of use.
     *
     * @param string $name The file or folder name to validate.
     *
     * @return bool True if the name is safe to list.
     *
     * @throws InvalidArgumentException If the name contains a null byte, traversal or backslash.
     */

    public static function checkName($name)
    {
        // Reject the URL percent-encoding escape character before decoding. A literal "%" in a
        // filename is ambiguous with an encoded sequence and breaks client-side encode/decode
        // round-trips: decodeURIComponent() throws "URI malformed" (and the server 400s) on an
        // invalid sequence such as "100% off.jpg". makeSafe strips "%", so JCE never creates such
        // names - they only arrive via FTP/migration.
        if (strpos($name, '%') !== false) {
            throw new InvalidArgumentException('Invalid name');
        }

        $name = urldecode($name);

        // Disallow null byte
        if (strpos($name, "\x00") !== false) {
            throw new InvalidArgumentException('Invalid name');
        }

        // Reject directory traversal
        if (preg_match('#(^|/)\.\.(/|$)#', $name)) {
            throw new InvalidArgumentException('Invalid path traversal');
        }

        // Reject backslashes (Windows path separator / escape character)
        if (strpos($name, '\\') !== false) {
            throw new InvalidArgumentException('Invalid name');
        }

        // Reject characters that cannot be used as a URL value in HTML without breaking out of the
        // attribute/tag context (XSS). Names ultimately become src/href values. urldecode above also
        // covers the encoded forms (eg. %22, %3C). Note: "&", "+", "$" and "'" are allowed
        // Only "<", ">" and '"' are blocked as a server-side backstop - these never occur in valid filenames.
        if (preg_match('#[<>"]#', $name)) {
            throw new InvalidArgumentException('Invalid name');
        }

        return true;
    }

    /**
     * Concat two paths together. Basically $a + $b.
     *
     * @param string $a  path one
     * @param string $b  path two
     * @param string $ds optional directory seperator
     *
     * @return string $a DIRECTORY_SEPARATOR $b
     */
    public static function makePath($a, $b, $ds = '/')
    {
        return self::cleanPath($a . $ds . $b, $ds);
    }

    /**
     * Converts UTF-8 encoded Latin-based characters with diacritics to their closest ASCII equivalents.
     *
     * - Uses `transliterator_transliterate()` (from the intl extension) if available for broad Unicode support.
     * - Falls back to a static map of pre-defined Latin characters to ASCII equivalents if transliterator is not available.
     * - Handles both single strings and arrays of strings recursively.
     * - Only converts Latin-based accented characters; non-Latin scripts (e.g. Greek, Cyrillic) are not affected unless transliterator is used.
     *
     * Example:
     *   "Crème brûlée" => "Creme brulee"
     *   "Jürgen" => "Jurgen"
     *
     * @param string|array $subject The input string or array of strings to convert.
     *
     * @return string|array The ASCII-transliterated version of the input.
     */
    private static function utf8_latin_to_ascii($subject)
    {
        static $CHARS = null;

        if (is_null($CHARS)) {
            $CHARS = array(
                'À' => 'A',
                'Á' => 'A',
                'Â' => 'A',
                'Ã' => 'A',
                'Ä' => 'A',
                'Å' => 'A',
                'Æ' => 'AE',
                'Ç' => 'C',
                'È' => 'E',
                'É' => 'E',
                'Ê' => 'E',
                'Ë' => 'E',
                'Ì' => 'I',
                'Í' => 'I',
                'Î' => 'I',
                'Ï' => 'I',
                'Ð' => 'D',
                'Ñ' => 'N',
                'Ò' => 'O',
                'Ó' => 'O',
                'Ô' => 'O',
                'Õ' => 'O',
                'Ö' => 'O',
                'Ø' => 'O',
                'Ù' => 'U',
                'Ú' => 'U',
                'Û' => 'U',
                'Ü' => 'U',
                'Ý' => 'Y',
                'ß' => 's',
                'à' => 'a',
                'á' => 'a',
                'â' => 'a',
                'ã' => 'a',
                'ä' => 'a',
                'å' => 'a',
                'æ' => 'ae',
                'ç' => 'c',
                'è' => 'e',
                'é' => 'e',
                'ê' => 'e',
                'ë' => 'e',
                'ì' => 'i',
                'í' => 'i',
                'î' => 'i',
                'ï' => 'i',
                'ñ' => 'n',
                'ò' => 'o',
                'ó' => 'o',
                'ô' => 'o',
                'õ' => 'o',
                'ö' => 'o',
                'ø' => 'o',
                'ù' => 'u',
                'ú' => 'u',
                'û' => 'u',
                'ü' => 'u',
                'ý' => 'y',
                'ÿ' => 'y',
                'Ā' => 'A',
                'ā' => 'a',
                'Ă' => 'A',
                'ă' => 'a',
                'Ą' => 'A',
                'ą' => 'a',
                'Ć' => 'C',
                'ć' => 'c',
                'Ĉ' => 'C',
                'ĉ' => 'c',
                'Ċ' => 'C',
                'ċ' => 'c',
                'Č' => 'C',
                'č' => 'c',
                'Ď' => 'D',
                'ď' => 'd',
                'Đ' => 'D',
                'đ' => 'd',
                'Ē' => 'E',
                'ē' => 'e',
                'Ĕ' => 'E',
                'ĕ' => 'e',
                'Ė' => 'E',
                'ė' => 'e',
                'Ę' => 'E',
                'ę' => 'e',
                'Ě' => 'E',
                'ě' => 'e',
                'Ĝ' => 'G',
                'ĝ' => 'g',
                'Ğ' => 'G',
                'ğ' => 'g',
                'Ġ' => 'G',
                'ġ' => 'g',
                'Ģ' => 'G',
                'ģ' => 'g',
                'Ĥ' => 'H',
                'ĥ' => 'h',
                'Ħ' => 'H',
                'ħ' => 'h',
                'Ĩ' => 'I',
                'ĩ' => 'i',
                'Ī' => 'I',
                'ī' => 'i',
                'Ĭ' => 'I',
                'ĭ' => 'i',
                'Į' => 'I',
                'į' => 'i',
                'İ' => 'I',
                'ı' => 'i',
                'Ĳ' => 'IJ',
                'ĳ' => 'ij',
                'Ĵ' => 'J',
                'ĵ' => 'j',
                'Ķ' => 'K',
                'ķ' => 'k',
                'Ĺ' => 'L',
                'ĺ' => 'l',
                'Ļ' => 'L',
                'ļ' => 'l',
                'Ľ' => 'L',
                'ľ' => 'l',
                'Ŀ' => 'L',
                'ŀ' => 'l',
                'Ł' => 'l',
                'ł' => 'l',
                'Ń' => 'N',
                'ń' => 'n',
                'Ņ' => 'N',
                'ņ' => 'n',
                'Ň' => 'N',
                'ň' => 'n',
                'ŉ' => 'n',
                'Ō' => 'O',
                'ō' => 'o',
                'Ŏ' => 'O',
                'ŏ' => 'o',
                'Ő' => 'O',
                'ő' => 'o',
                'Œ' => 'OE',
                'œ' => 'oe',
                'Ŕ' => 'R',
                'ŕ' => 'r',
                'Ŗ' => 'R',
                'ŗ' => 'r',
                'Ř' => 'R',
                'ř' => 'r',
                'Ś' => 'S',
                'ś' => 's',
                'Ŝ' => 'S',
                'ŝ' => 's',
                'Ş' => 'S',
                'ş' => 's',
                'Š' => 'S',
                'š' => 's',
                'Ţ' => 'T',
                'ţ' => 't',
                'Ť' => 'T',
                'ť' => 't',
                'Ŧ' => 'T',
                'ŧ' => 't',
                'Ũ' => 'U',
                'ũ' => 'u',
                'Ū' => 'U',
                'ū' => 'u',
                'Ŭ' => 'U',
                'ŭ' => 'u',
                'Ů' => 'U',
                'ů' => 'u',
                'Ű' => 'U',
                'ű' => 'u',
                'Ų' => 'U',
                'ų' => 'u',
                'Ŵ' => 'W',
                'ŵ' => 'w',
                'Ŷ' => 'Y',
                'ŷ' => 'y',
                'Ÿ' => 'Y',
                'Ź' => 'Z',
                'ź' => 'z',
                'Ż' => 'Z',
                'ż' => 'z',
                'Ž' => 'Z',
                'ž' => 'z',
                'ſ' => 's',
                'ƒ' => 'f',
                'Ơ' => 'O',
                'ơ' => 'o',
                'Ư' => 'U',
                'ư' => 'u',
                'Ǎ' => 'A',
                'ǎ' => 'a',
                'Ǐ' => 'I',
                'ǐ' => 'i',
                'Ǒ' => 'O',
                'ǒ' => 'o',
                'Ǔ' => 'U',
                'ǔ' => 'u',
                'Ǖ' => 'U',
                'ǖ' => 'u',
                'Ǘ' => 'U',
                'ǘ' => 'u',
                'Ǚ' => 'U',
                'ǚ' => 'u',
                'Ǜ' => 'U',
                'ǜ' => 'u',
                'Ǻ' => 'A',
                'ǻ' => 'a',
                'Ǽ' => 'AE',
                'ǽ' => 'ae',
                'Ǿ' => 'O',
                'ǿ' => 'o',
            );
        }

        if (is_array($subject)) {
            foreach ($subject as $i => $string) {
                $subject[$i] = self::utf8_latin_to_ascii($string);
            }

            return $subject;
        }

        if (!is_string($subject)) {
            return $subject;
        }

        if (function_exists('transliterator_transliterate')) {
            $transformed = transliterator_transliterate('Any-Latin; Latin-ASCII;', $subject);

            if ($transformed !== false) {
                return $transformed;
            }
        }

        return strtr($subject, $CHARS);
    }

    /**
     * Changes the case of a string or an array of strings using multibyte-safe functions.
     *
     * Supports 'lowercase' and 'uppercase' case transformations for UTF-8 encoded text.
     * If the input is an array, the transformation is applied recursively to each element.
     * Falls back to returning the original value if mbstring functions are not available.
     *
     * @param string|array $string The input string or array of strings to transform.
     * @param string $case The case to apply: 'lowercase' or 'uppercase'.
     *
     * @return string|array The transformed string or array, or the original input if unsupported.
     */

    protected static function changeCase($string, $case)
    {
        if (!function_exists('mb_strtolower') || !function_exists('mb_strtoupper')) {
            return $string;
        }

        $encoding = 'UTF-8';

        if (is_array($string)) {
            $result = [];

            foreach ($string as $key => $value) {
                $result[$key] = self::changeCase($value, $case);
            }

            return $result;
        }

        switch ($case) {
            case 'lowercase':
                return mb_strtolower($string, $encoding);

            case 'uppercase':
                return mb_strtoupper($string, $encoding);

            default:
                return $string;
        }
    }

    /**
     * Cleans a UTF-8 string by removing disallowed characters.
     *
     * - Strips common punctuation, symbols, brackets, and currency characters.
     * - Preserves Unicode letters (\p{L}), numbers (\p{N}), Unicode other-symbols (\p{So} — ©, ®, ™),
     *   space, dot (.), dash (-), and underscore (_).
     * - Returns a cleaned string suitable for filenames or sanitized text fields.
     *
     * @param string $string The UTF-8 encoded input string to clean.
     * @return string The sanitized UTF-8 string with disallowed characters removed.
     */
    private static function cleanUTF8($string)
    {
        // Remove disallowed ASCII characters (punctuation, symbols)
        // This also removes brackets, currency, etc.
        $string = preg_replace('#[\\\+/\?\#%&<>"\'=\[\]\{\},;@\^\(\)£€$~]#u', '', $string);

        $result = '';
        $length = mb_strlen($string, 'UTF-8');

        for ($i = 0; $i < $length; $i++) {
            $char = mb_substr($string, $i, 1, 'UTF-8');

            // Keep: Unicode letters, numbers, other-symbols (©, ®, ™), space, dash, underscore, dot
            if (preg_match('#[\p{L}\p{N}\p{So}\s\.\-_]#u', $char)) {
                $result .= $char;
            }

            // Everything else is skipped
        }

        return $result;
    }

    /**
     * Makes file name safe to use.
     *
     * @param mixed $subject The name of the file (not full path)
     * @param string $mode The encoding mode: 'utf-8' or 'ascii'
     * @param string $spaces The character to replace spaces with
     * @param string $case The case transformation: 'lowercase' or 'uppercase'
     *
     * @return mixed The sanitised string or array
     */
    public static function makeSafe($subject, $mode = 'utf-8', $spaces = '_', $case = '')
    {
        $search = array();

        // set default mode if none is passed in
        if (empty($mode)) {
            $mode = 'utf-8';
        }

        if (!function_exists('mb_internal_encoding')) {
            $mode = 'ascii';
        }

        // trim
        if (is_array($subject)) {
            $subject = array_map('trim', $subject);
        } else {
            $subject = trim($subject);
        }

        // replace spaces with specified character or space
        if (is_string($spaces)) {
            $subject = preg_replace('#[\s ]+#', $spaces, $subject);
        }

        if ($mode === 'utf-8') {
            $search[] = '#[^\pL\pM\pN_\.\-\s ]#u';
        } else {
            $subject = self::utf8_latin_to_ascii($subject);
            $search[] = '#[^a-zA-Z0-9_\.\-\s ]#';
        }

        // remove multiple . characters
        $search[] = '#(\.){2,}#';

        // strip leading period
        $search[] = '#^\.#';

        // strip trailing period
        $search[] = '#\.$#';

        // strip whitespace
        $search[] = '#^\s*|\s*$#';

        // only for utf-8 to avoid PCRE errors - PCRE must be at least version 5
        if ($mode == 'utf-8') {
            try {
                // perform pcre replacement
                $result = preg_replace($search, '', $subject);
            } catch (Exception $e) {
                // try ascii
                return self::makeSafe($subject, 'ascii');
            }

            // try ascii
            if (is_null($result) || $result === false) {
                return self::makeSafe($subject, 'ascii');
            }

            if ($case) {
                // change case
                $result = self::changeCase($result, $case);
            }

            return $result;
        }

        $result = preg_replace($search, '', $subject);

        if ($case) {
            // change case
            $result = self::changeCase($result, $case);
        }

        return $result;
    }

    /**
     * Formats a raw file size (in bytes) as a human-readable string, limited to MB.
     *
     * - Bytes (< 1 KB): formatted as "123 bytes"
     * - Kilobytes (< 1 MB): formatted as "12.34 KB"
     * - Megabytes (≥ 1 MB): formatted as "1.23 MB"
     *
     * @param int $size The file size in bytes.
     * @return string The formatted file size string.
     */
    public static function formatSize($size)
    {
        if ($size < 1024) {
            return $size . ' ' . WFText::_('WF_LABEL_BYTES');
        }

        if ($size < 1048576) { // 1024 * 1024
            return sprintf('%.2f', $size / 1024) . ' ' . WFText::_('WF_LABEL_KB');
        }

        return sprintf('%.2f', $size / 1048576) . ' ' . WFText::_('WF_LABEL_MB');
    }

    /**
     * Convert strftime format to DateTime format.
     *
     * @param string $format The strftime format string.
     *
     * @return string The DateTime format string.
     */
    private static function convertStrftimeToDateTimeFormat($format)
    {
        $replacements = [
            '%d' => 'd', // Day of the month, 2 digits with leading zeros
            '%m' => 'm', // Numeric representation of a month, with leading zeros
            '%Y' => 'Y', // A full numeric representation of a year, 4 digits
            '%y' => 'y', // A two digit representation of a year
            '%H' => 'H', // 24-hour format of an hour with leading zeros
            '%I' => 'h', // 12-hour format of an hour with leading zeros
            '%M' => 'i', // Minutes with leading zeros
            '%S' => 's', // Seconds, with leading zeros
            '%p' => 'A', // UPPER-CASE 'AM' or 'PM' based on the given time
            '%P' => 'a', // lower-case 'am' or 'pm' based on the given time
        ];

        return strtr($format, $replacements);
    }

    /**
     * Format the date.
     *
     * @param int $timestamp the unix timestamp
     * @param string $format the format of the date (default: 'd/m/Y, H:i')
     *
     * @return string formatted date
     */
    public static function formatDate($timestamp = null, $format = 'd/m/Y, H:i')
    {
        $formatDateTime = self::convertStrftimeToDateTimeFormat($format);

        $dateTime = new DateTime();

        if ($timestamp !== null) {
            $dateTime->setTimestamp($timestamp);
        }

        return $dateTime->format($formatDateTime);
    }

    /**
     * Get the modified date of a file.
     *
     * @return string Formatted modified date
     *
     * @param string $file Absolute path to file
     * @return string Formatted modified date
     */
    public static function getDate($file)
    {
        return self::formatDate(@filemtime($file));
    }

    /**
     * Get the size of a file.
     *
     * @return string Formatted filesize value
     *
     * @param string $file Absolute path to file
     */
    public static function getSize($file)
    {
        return self::formatSize(@filesize($file));
    }

    /**
     * Multi-byte-safe dirname replacement.
     * https://gist.github.com/tcyrus/257a1ed93c5e115b7b33426d029b5c5f
     *
     * @param string $path A Path
     * @return string The path of a parent directory.
     */
    public static function mb_dirname($path)
    {
        // Normalize the path
        $path = self::cleanPath($path, '/');

        // Get last slash position
        $slash = strrpos($path, '/');

        // If there's no slash in the path, return ''
        if ($slash === false) {
            return "";
        }

        // Return directory part
        $dir = substr($path, 0, $slash);

        // If it's an empty string after substr, then it was a root path
        if ($dir === ".") {
            return "";
        }

        return $dir;
    }
    
    /**
     * Get the basename of a file path, optionally stripping a given extension.
     *
     * @param string $path The file path.
     * @param string $ext  The extension to strip, including leading dot (e.g. '.jpg').
     * @return string The basename of the file.
     */
    public static function mb_basename($path, $ext = '')
    {
        // clean
        $path = self::cleanPath($path, '/');

        // split path
        $parts = explode('/', $path);

        // return basename
        $path = end($parts);

        if ($ext === '.' . self::getExtension($path)) {
            $path = self::stripExtension($path);
        }

        return $path;
    }

    /**
     * Converts a string to UTF-8 encoding if it's not already UTF-8.
     *
     * - Uses mb_detect_encoding() if available.
     * - Falls back to regex-based UTF-8 detection and utf8_encode() for Latin-1 strings if mbstring is unavailable.
     * - If encoding cannot be determined, returns a sanitized ASCII-only version.
     *
     * @param string $string The input string to normalize.
     * @return string UTF-8 encoded or sanitized string.
     */
    public static function convertEncoding($string)
    {
        if (!function_exists('mb_detect_encoding') || !function_exists('mb_convert_encoding')) {
            // Regex-based UTF-8 detection (W3C)
            $isUTF8 = preg_match('%^(?:
              [\x09\x0A\x0D\x20-\x7E]              # ASCII
            | [\xC2-\xDF][\x80-\xBF]               # non-overlong 2-byte
            |  \xE0[\xA0-\xBF][\x80-\xBF]          # excluding overlongs
            | [\xE1-\xEC\xEE\xEF][\x80-\xBF]{2}    # straight 3-byte
            |  \xED[\x80-\x9F][\x80-\xBF]          # excluding surrogates
            |  \xF0[\x90-\xBF][\x80-\xBF]{2}       # planes 1-3
            | [\xF1-\xF3][\x80-\xBF]{3}            # planes 4-15
            |  \xF4[\x80-\x8F][\x80-\xBF]{2}       # plane 16
        )*$%xs', $string);

            return $isUTF8 ? $string : utf8_encode($string);
        }

        // valid UTF-8 is returned as-is - mb_detect_encoding's heuristic (PHP 8.1+) misreads combining marks (NFD) as ISO-8859-1
        if (mb_check_encoding($string, 'UTF-8')) {
            return $string;
        }

        // Try to detect the encoding
        $encoding = mb_detect_encoding($string, ['UTF-8', 'ISO-8859-1', 'Windows-1252', 'ASCII'], true);

        // Return unchanged if already UTF-8
        if ($encoding === 'UTF-8') {
            return $string;
        }

        // If unknown encoding, fallback to stripped ASCII
        if ($encoding === false) {
            return preg_replace('#[^a-zA-Z0-9_\.\-\s ]#u', '', $string);
        }

        // Convert from detected encoding to UTF-8
        return mb_convert_encoding($string, 'UTF-8', $encoding);
    }

    /**
     * Checks whether a string is valid UTF-8.
     *
     * Uses mb_detect_encoding() if available; otherwise falls back to a strict UTF-8 pattern check.
     * Designed for safe operation even in environments without mbstring.
     *
     * @param string $string The input string to validate.
     * @return bool True if the string is valid UTF-8, false otherwise.
     */
    public static function isUtf8($string)
    {
        if (!function_exists('mb_detect_encoding')) {
            return (bool) preg_match(
                '%^(?:
                [\x09\x0A\x0D\x20-\x7E]              # ASCII
              | [\xC2-\xDF][\x80-\xBF]               # non-overlong 2-byte
              |  \xE0[\xA0-\xBF][\x80-\xBF]          # excluding overlongs
              | [\xE1-\xEC\xEE\xEF][\x80-\xBF]{2}    # straight 3-byte
              |  \xED[\x80-\x9F][\x80-\xBF]          # excluding surrogates
              |  \xF0[\x90-\xBF][\x80-\xBF]{2}       # planes 1-3
              | [\xF1-\xF3][\x80-\xBF]{3}            # planes 4-15
              |  \xF4[\x80-\x8F][\x80-\xBF]{2}       # plane 16
            )*$%xs',
                $string
            );
        }

        return mb_detect_encoding($string, 'UTF-8', true);
    }

    /**
     * Converts a human-readable size value (e.g., "2M", "512k", "1G") to bytes.
     *
     * Supports the following unit suffixes (case-insensitive):
     * - K (kilobytes)
     * - M (megabytes)
     * - G (gigabytes)
     *
     * If no unit is specified, the value is assumed to be in bytes.
     *
     * @param string|int $value The size value to convert (e.g., "2M", "1024").
     * @return int Size in bytes.
     */
    public static function convertSize($value)
    {
        $value = trim((string) $value);
        $unit = '';

        if (preg_match('#([\d\.]+)\s*([a-z]*)#i', $value, $matches)) {
            $value = floatval($matches[1]);
            $unit = strtolower(substr($matches[2], 0, 1));
        }

        switch ($unit) {
            case 'g':
                $value *= 1073741824; // 1024^3
                break;
            case 'm':
                $value *= 1048576; // 1024^2
                break;
            case 'k':
                $value *= 1024; // 1024^1
                break;
        }

        return (int) $value;
    }

    /**
     * Text-based file types that are scanned for PHP content.
     *
     * @var array
     */
    private static $textExtensions = array('svg', 'html', 'htm', 'xml', 'xhtml', 'txt');

    /**
     * Get the options for the Joomla safe file scan run by File::upload, limiting its
     * PHP content checks to the same file types as isSafeFile.
     *
     * @param string $name The file name or path.
     * @return array Options for Joomla\Filesystem\File::isSafeFile.
     */
    public static function getSafeFileOptions($name)
    {
        $extension = self::getExtension($name, true);

        $options = array(
            // archives are never extracted, and their compressed bytes can match an executable extension
            'fobidden_ext_in_content' => false,
        );

        // binary files can contain <?php or __HALT_COMPILER() as coincidental byte sequences
        if (!in_array($extension, self::$textExtensions, true)) {
            $options['php_tag_in_content'] = false;
            $options['phar_stub_in_content'] = false;
        }

        return $options;
    }

    /**
     * Defence-in-depth upload guard. The primary control is the extension allow-list;
     * this function adds secondary checks for known-dangerous content patterns and image validity.
     *
     * @param array $file              The uploaded file array ($_FILES entry).
     * @param array $allowedExtensions Extensions explicitly permitted by the profile.
     * @return bool True if the file passes all checks.
     * @throws InvalidArgumentException If the file is unsafe or cannot be read for inspection.
     */
    public static function isSafeFile($file, $allowedExtensions = [])
    {
        // null byte check
        if (strstr($file['name'], "\x00")) {
            @unlink($file['tmp_name']);
            throw new InvalidArgumentException('Invalid file: The file name contains a null byte.');
        }

        // check name for invalid extensions
        if (self::validateFileName($file['name'], $allowedExtensions) === false) {
            @unlink($file['tmp_name']);
            throw new InvalidArgumentException('Invalid file: The file name contains an invalid extension.');
        }

        // Get the file extension
        $extension = self::getExtension($file['name'], true);

        // PHP content scan applies to text-based formats only. Binary formats (images, pdf, office
        // documents etc.) can contain <?php or __HALT_COMPILER() as coincidental byte sequences.
        if (in_array($extension, self::$textExtensions, true)) {
            $fp = @fopen($file['tmp_name'], 'r');

            if ($fp === false) {
                @unlink($file['tmp_name']);
                throw new InvalidArgumentException('Invalid file: The file could not be read for inspection.');
            }

            $data = '';

            while (!feof($fp)) {
                $data .= @fread($fp, 131072);

                // <?php requires a whitespace token to open; <?= is the short echo tag.
                // short <? alone is skipped: it conflicts with <?xml and <?xpacket processing instructions.
                if (preg_match('#<\?php(?:\s|$)|<\?=#i', $data)) {
                    @unlink($file['tmp_name']);
                    fclose($fp);
                    throw new InvalidArgumentException('Invalid file: The file contains PHP code.');
                }

                // __HALT_COMPILER() is the phar stub header (17 chars; carryover covers it)
                if (stripos($data, '__HALT_COMPILER()') !== false) {
                    @unlink($file['tmp_name']);
                    fclose($fp);
                    throw new InvalidArgumentException('Invalid file: The file contains PHP code.');
                }

                // carry over enough bytes to catch tokens that span a chunk boundary
                $data = substr($data, -32);
            }

            fclose($fp);
        }

        if ($extension === 'svg') {
            self::validateSvg($file['tmp_name']);
        }

        // getimagesize validates raster images structurally. xcf and odg are not supported
        // by getimagesize and rely on the extension allow-list alone.
        $isImage = in_array($extension, ['jpeg', 'jpg', 'jpe', 'png', 'apng', 'gif', 'bmp', 'tiff', 'tif', 'webp', 'psd', 'ico'], true);

        if ($isImage && @getimagesize($file['tmp_name']) === false) {
            @unlink($file['tmp_name']);
            throw new InvalidArgumentException('Invalid file: The file is not a valid image.');
        }

        return true;
    }

    /**
     * Check an SVG file for XSS vectors. Uses enshrined\svgSanitize\Sanitizer when available,
     * falls back to a DOMDocument-based check. Deletes the temp file and throws on failure.
     *
     * @param  string $tmpPath Absolute path to the uploaded temp file.
     * @return void
     * @throws InvalidArgumentException If the SVG contains unsafe content.
     */
    private static function validateSvg($tmpPath)
    {
        $svgContent = @file_get_contents($tmpPath);

        if ($svgContent === false) {
            @unlink($tmpPath);
            throw new InvalidArgumentException('Invalid file: The SVG file could not be read for inspection.');
        }

        if (class_exists('enshrined\\svgSanitize\\Sanitizer')) {
            $sanitizer = new \enshrined\svgSanitize\Sanitizer();
            $result    = $sanitizer->sanitize($svgContent);
            $errors    = $sanitizer->getXmlIssues();

            // Filter known false positives (mirrors Joomla's MediaHelper::isValidSvg)
            foreach ($errors as $i => $error) {
                if (
                    ($error['message'] === 'Suspicious node \'#comment\'')
                    || ($error['message'] === 'Suspicious attribute \'space\'')
                    || ($error['message'] === 'Suspicious attribute \'enable-background\'')
                    || ($error['message'] === 'Suspicious node \'svg\'')
                ) {
                    unset($errors[$i]);
                }
            }

            if ($result === false || !empty($errors)) {
                @unlink($tmpPath);
                throw new InvalidArgumentException('Invalid file: The SVG file contains unsafe content.');
            }
        } else {
            // DOMDocument fallback for environments without enshrined/svg-sanitize
            $dom = new \DOMDocument();
            libxml_use_internal_errors(true);
            $loaded = $dom->loadXML($svgContent, LIBXML_NONET);
            libxml_clear_errors();
            libxml_use_internal_errors(false);

            if (!$loaded) {
                @unlink($tmpPath);
                throw new InvalidArgumentException('Invalid file: The SVG file could not be parsed.');
            }

            $dangerousTags  = ['script', 'foreignobject'];
            $dangerousAttrs = ['href', 'src', 'action', 'formaction', 'data', 'to', 'from'];

            foreach ($dom->getElementsByTagName('*') as $element) {
                $tag = strtolower($element->localName);

                if (in_array($tag, $dangerousTags, true)) {
                    @unlink($tmpPath);
                    throw new InvalidArgumentException('Invalid file: The SVG file contains an unsafe element.');
                }

                if ($tag === 'style') {
                    $text = strtolower($element->textContent);
                    if (strpos($text, 'javascript:') !== false || strpos($text, '@import') !== false) {
                        @unlink($tmpPath);
                        throw new InvalidArgumentException('Invalid file: The SVG file contains unsafe CSS.');
                    }
                }

                if ($element->hasAttributes()) {
                    foreach ($element->attributes as $attr) {
                        $attrName = strtolower($attr->localName);

                        if (strncmp($attrName, 'on', 2) === 0) {
                            @unlink($tmpPath);
                            throw new InvalidArgumentException('Invalid file: The SVG file contains event handler attributes.');
                        }

                        if (in_array($attrName, $dangerousAttrs, true)) {
                            $value = strtolower(trim($attr->value));
                            if (strpos($value, 'javascript:') === 0 || strpos($value, 'data:') === 0) {
                                @unlink($tmpPath);
                                throw new InvalidArgumentException('Invalid file: The SVG file contains unsafe URL references.');
                            }
                        }
                    }
                }
            }
        }
    }

    /**
     * Fold the fullwidth ASCII block (U+FF01-U+FF5E) to plain ASCII.
     *
     * A minimal fallback for the NFKC normalisation in validateFileName() when the intl extension
     * (Normalizer) is unavailable.
     *
     * @param string $string The string to fold.
     *
     * @return string The folded string.
     */
    private static function foldFullwidthAscii($string)
    {
        // U+FF01-U+FF5E encode as EF BC 81 .. EF BD 9E; skip the work when none are present
        if (strpos($string, "\xEF\xBC") === false && strpos($string, "\xEF\xBD") === false) {
            return $string;
        }

        $folded = preg_replace_callback('/[\x{FF01}-\x{FF5E}]/u', function ($m) {
            // decode the 3 utf-8 bytes inline - mbstring may be absent on the same builds as intl
            $bytes = $m[0];
            $code = ((ord($bytes[0]) & 0x0F) << 12) | ((ord($bytes[1]) & 0x3F) << 6) | (ord($bytes[2]) & 0x3F);

            // fullwidth codepoint - 0xFEE0 gives the ASCII codepoint (0x21-0x7E)
            return chr($code - 0xFEE0);
        }, $string);

        return $folded !== null ? $folded : $string;
    }

    /**
     * Check file name for extensions.
     *
     * @param string $name               The file name to validate.
     * @param array  $allowedExtensions  Extensions explicitly allowed by the profile (may lift the SVG block on the final extension).
     *
     * @return bool True if the file name is valid, false otherwise.
     */
    public static function validateFileName($name, $allowedExtensions = [])
    {
        if (empty($name) && (string) $name !== "0") {
            return false;
        }

        // fold unicode compatibility characters to their ascii form for the checks below
        if (class_exists('Normalizer')) {
            $normalized = \Normalizer::normalize($name, \Normalizer::FORM_KC);

            if ($normalized !== false) {
                $name = $normalized;
            }
        } else {
            // intl unavailable - fold the fullwidth ascii block as a minimal fallback
            $name = self::foldFullwidthAscii($name);
        }

        // fold latin accents to ascii.
        $name = self::utf8_latin_to_ascii($name);

        // first character is a dot
        if ($name[0] === '.') {
            return false;
        }

        // lowercase it
        $name = strtolower($name);

        // remove multiple . characters
        $name = preg_replace('#(\.){2,}#', '.', $name);

        // Extensions that must never appear in an uploaded file name, in any position.
        // None of these have a legitimate function in a CMS media library. Grouped by
        // category for readability; the checks below treat the list as flat.
        $executable = array(
            // PHP, covering every handler mapping seen in the wild
            'php', 'php3', 'php4', 'php5', 'php6', 'php7', 'php8', 'php9', 'pht', 'phtm', 'phtml', 'phps', 'phpt', 'phar', 'pgif',
            // other server-side languages and script hosts
            'asp', 'aspx', 'asa', 'asax', 'cer', 'jsp', 'jspx', 'cgi', 'fcgi', 'pl', 'perl', 'py', 'java', 'jar', 'go', 'js', 'jse',
            'vb', 'vbe', 'vbs', 'wsc', 'wsf', 'wsh', 'sct', 'inc',
            // server-parsed pages / SSI
            'shtml', 'shtm', 'sht', 'stm',
            // native executables and libraries
            'exe', 'dll', 'com', 'bat', 'cmd', 'scr', 'pif', 'cpl', 'msc', 'msi', 'msp', 'mst', 'hta', 'chm', 'sys', 'vxd',
            'lib', 'shb', 'ade', 'adp', 'ins', 'isp', 'mde',
            // server configuration
            'htaccess', 'htpasswd', 'ini',
            // blocked by default, but allowed as the final extension if the profile permits it
            'svg', 'html', 'htm',
        );

        // get file parts, eg: ['image', 'php', 'jpg']
        $parts = explode('.', $name);

        // normalise each part before comparison
        $normalise = static function ($part) {
            return trim($part, " \t\n\r\0\x0B.:;");
        };

        // check and remove the final extension
        $finalExt = $normalise(array_pop($parts));

        // svg, html, and htm are blocked by default but have legitimate CMS uses;
        // allow them as the final extension only if the profile has explicitly permitted them
        $profileBlockedButAllowable = ['svg', 'html', 'htm'];
        $profileAllowed = in_array($finalExt, $profileBlockedButAllowable, true) && !empty($allowedExtensions) && in_array($finalExt, $allowedExtensions, true);

        if ((!$profileAllowed && in_array($finalExt, $executable)) || preg_match('/^php\d+$/i', $finalExt)) {
            return false;
        }

        // remove name
        array_shift($parts);

        // normalise each part the same way as the final extension
        $parts = array_map($normalise, $parts);

        // no intermediate extensions in file name
        if (empty($parts)) {
            return true;
        }

        // check for executable extension embedded in file name, eg: image.php.jpg
        foreach ($executable as $extension) {
            if (in_array($extension, $parts)) {
                return false;
            }
        }

        // catch any phpN variant not in the explicit list (php9, php10, etc.)
        foreach ($parts as $part) {
            if (preg_match('/^php\d+$/i', $part)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Method to determine if an array is an associative array.
     *
     * @param array $array An array to test
     *
     * @return bool True if the array is an associative array
     *
     * @link    https://www.php.net/manual/en/function.is-array.php#84488
     */
    public static function is_associative_array($array)
    {
        if (!is_array($array)) {
            return false;
        }

        $i = count($array);

        while ($i > 0) {
            if (!array_key_exists(--$i, $array)) {
                return true;
            }
        }

        return false;
    }
    
    /**
     * Method to determine if a value is a valid JSON string.
     *
     * @param mixed $value The value to check
     * @return boolean True if the value is a valid JSON string, false otherwise
     */
    public static function isJson($value)
    {
        // value must be a string
        if (!$value || !is_string($value)) {
            return false;
        }

        // trim
        $value = trim($value);

        if (!$value) {
            return false;
        }

        // quick syntax check
        if ($value[0] !== '{' && $value[0] !== '[') {
            return false;
        }

        // full check using json_decode
        json_decode($value);
        return json_last_error() == JSON_ERROR_NONE;
    }

    /**
     * array_merge_recursive does indeed merge arrays, but it converts values with duplicate
     * keys to arrays rather than overwriting the value in the first array with the duplicate
     * value in the second array, as array_merge does. I.e., with array_merge_recursive,
     * this happens (documented behavior):.
     *
     * array_merge_recursive(array('key' => 'org value'), array('key' => 'new value'));
     *     => array('key' => array('org value', 'new value'));
     *
     * array_merge_recursive_distinct does not change the datatypes of the values in the arrays.
     * Matching keys' values in the second array overwrite those in the first array, as is the
     * case with array_merge, i.e.:
     *
     * array_merge_recursive_distinct(array('key' => 'org value'), array('key' => 'new value'));
     *     => array('key' => array('new value'));
     *
     * Parameters are passed by reference, though only for performance reasons. They're not
     * altered by this function.
     *
     * @param array $array1
     * @param array $array2
     * @param boolean $ignore_empty_string
     *
     * @return array
     *
     * @author Daniel <daniel (at) danielsmedegaardbuus (dot) dk>
     * @author Gabriel Sobrinho <gabriel (dot) sobrinho (at) gmail (dot) com>
     */
    public static function array_merge_recursive_distinct(array $array1, array $array2, $ignore_empty_string = false)
    {
        $merged = $array1;

        foreach ($array2 as $key => $value) {
            if (self::is_associative_array($value) && array_key_exists($key, $merged) && self::is_associative_array($merged[$key])) {
                $merged[$key] = self::array_merge_recursive_distinct($merged[$key], $value, $ignore_empty_string);
            } else {
                if (is_null($value)) {
                    continue;
                }

                if (array_key_exists($key, $merged) && $ignore_empty_string && $value === "") {
                    continue;
                }

                $merged[$key] = $value;
            }
        }

        return $merged;
    }

    /**
     * Return a list of allowed file extensions in a specific format.
     *
     * @param string $format The desired format of the output ('map', 'array', 'list', 'json').
     * @param string $list String of file types to format.
     * @return mixed Formatted extension list.
     */
    public static function formatFileTypesList($format = 'map', $list = '')
    {
        $data = array();

        // Split the list into groups separated by ';'
        foreach (explode(';', $list) as $group) {
            // Exclude group if it starts with '-'
            if (strpos($group, '=') !== false && strpos($group, '-') === 0) {
                continue;
            }

            // Split the group into type and items parts
            $parts = explode('=', $group);
            // Get the extensions, e.g., "jpg,gif,png"
            $items = array_pop($parts);
            // Get the type if available, e.g., "images"
            $type = array_pop($parts);

            // Filter and map items, excluding any that start with '-'
            $items = array_filter(explode(',', $items), function ($item) {
                return substr(trim($item), 0, 1) !== '-';
            });

            // If no type is specified, handle as a flat list
            if (empty($type)) {
                $data = array_merge($data, $items);
            } else {
                // Create flattened array if format is 'array' or 'list'
                if ($format === 'array' || $format === 'list') {
                    $data = array_merge($data, array_map('strtolower', $items));
                } else {
                    // Create associative array, e.g., ["images" => ["jpg", "jpeg", "gif", "png"]]
                    if (!isset($data[$type])) {
                        $data[$type] = array();
                    }
                    $data[$type] = array_merge($data[$type], array_map('strtolower', $items));
                }
            }
        }

        // Return flattened list of extensions, e.g., "jpg,jpeg,png,gif"
        if ($format === 'list') {
            return implode(',', array_unique($data));
        }

        // Return JSON encoded list, e.g., {"images": ["jpg", "jpeg", "gif", "png"]}
        if ($format === 'json') {
            return json_encode($data);
        }

        // Return array, ensure uniqueness and maintain structure for 'map' format
        if ($format === 'array') {
            return array_unique($data);
        }

        // Default return associative array ('map' format)
        foreach ($data as $key => $value) {
            $data[$key] = array_unique($value);
        }

        return $data;
    }
}
