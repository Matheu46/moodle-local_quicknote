// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Pure URL normalization and text escaping utilities for QuickNote.
 *
 * @module      local_quicknote/local/url
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {VOLATILE_QUERY_KEYS} from 'local_quicknote/local/selectors';

/**
 * Escape HTML special characters for safe interpolation.
 *
 * @param {string} value Raw text value.
 * @return {string} Escaped HTML string.
 */
export const escapeHtml = (value) => {
    const div = document.createElement('div');
    div.textContent = String(value || '');
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

/**
 * Strip volatile query parameters and deterministically sort the remaining query string.
 *
 * @param {string} rawUrl Raw URL to clean.
 * @return {string} Cleaned URL without fragment.
 */
export const cleanUrlQuery = (rawUrl) => {
    try {
        const parsed = new URL(rawUrl, window.location.origin);
        const keys = [];
        parsed.searchParams.forEach((val, key) => {
            if (!keys.includes(key)) {
                keys.push(key);
            }
        });
        const entries = [];
        keys.forEach((key) => {
            if (VOLATILE_QUERY_KEYS.includes(key) || key.startsWith('_qf__')) {
                return;
            }
            const values = parsed.searchParams.getAll(key);
            values.forEach((val) => {
                entries.push([key, val]);
            });
        });
        entries.sort((a, b) => {
            if (a[0] !== b[0]) {
                return a[0] < b[0] ? -1 : 1;
            }
            if (a[1] < b[1]) {
                return -1;
            }
            if (a[1] > b[1]) {
                return 1;
            }
            return 0;
        });
        const search = new URLSearchParams();
        entries.forEach((pair) => {
            search.append(pair[0], pair[1]);
        });
        const qs = search.toString();
        return parsed.origin + parsed.pathname + (qs ? '?' + qs : '');
    } catch (e) {
        return String(rawUrl || '').split('#')[0];
    }
};

/**
 * Normalise a page URL by removing fragments and sorting query parameters.
 *
 * @param {string} url Raw URL.
 * @return {string} Normalised page URL.
 */
export const normalisePageUrl = (url) => {
    if (!url) {
        return '';
    }
    return cleanUrlQuery(String(url).split('#')[0]);
};

/**
 * Return the current browser location URL cleaned of volatile params and text-fragment directives.
 *
 * @return {string} Cleaned location URL.
 */
export const getCleanLocationUrl = () => {
    const href = String(window.location.href || '');
    const hashIndex = href.indexOf('#');
    const base = hashIndex === -1 ? href : href.substring(0, hashIndex);
    let fragment = hashIndex === -1 ? '' : href.substring(hashIndex + 1);

    if (fragment) {
        const tfIndex = fragment.indexOf(':~:text=');
        if (tfIndex !== -1) {
            fragment = fragment.substring(0, tfIndex).replace(/[#&]+$/, '');
        }
    }

    const cleanBase = cleanUrlQuery(base);
    return fragment ? cleanBase + '#' + fragment : cleanBase;
};

/**
 * Collapse whitespace and trim a selected text string.
 *
 * @param {string} text Raw selection text.
 * @return {string} Normalised selection text.
 */
export const normaliseSelectionText = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/**
 * Wrap a normalised selection text in double quotes.
 *
 * @param {string} text Raw selection text.
 * @return {string} Quoted text.
 */
export const formatQuotedNote = (text) => '"' + normaliseSelectionText(text) + '"';

