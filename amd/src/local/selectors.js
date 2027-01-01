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
 * Shared DOM selectors and constants for QuickNote.
 *
 * @module      local_quicknote/local/selectors
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

export const SELECTORS = {
    root: '#local-quicknote-root',
    panel: '[data-region="panel"]',
    list: '[data-region="notes-list"]',
    noteTemplate: '[data-region="note-template"]',
    toggle: '[data-action="toggle"]',
    navbartoggle: '[data-action="quicknote-toggle"]',
    close: '[data-action="close"]',
    add: '[data-action="add"]',
    search: '[data-action="search"]',
    searchwrapper: '.local-quicknote__search',
    searchicon: '.local-quicknote__search-icon',
    clearsearch: '[data-action="clear-search"]',
    pagefilter: '[data-region="page-filter"]',
    pagefilterbtn: '[data-action="filter-page"]',
    pagefilterallcount: '[data-region="filter-all-count"]',
    pagefilterpagecount: '[data-region="filter-page-count"]',
    screenshots: '[data-region="screenshots"]',
    deletescreenshot: '[data-action="delete-screenshot"]',
    deletebutton: '[data-action="delete-note"]',
    textarea: '.local-quicknote__textarea',
    note: '.local-quicknote__note',
    emptystate: '.local-quicknote__empty',
    status: '[data-region="note-status"]',
    updated: '[data-region="note-updated"]',
    location: '[data-region="note-location"]',
    quotewrapper: '[data-region="note-quote-wrapper"]',
    quote: '[data-region="note-quote"]',
    quotelink: '[data-region="note-quote-link"]',
    quotetoggle: '[data-action="toggle-quote"]',
    voicebutton: '[data-action="voice-dictate"]',
};

export const SAVE_DELAY = 500;
export const MIN_SELECTION_LENGTH = 5;
export const HIGHLIGHT_BUTTON_CLASS = 'local-quicknote__highlight-action';
export const VOICE_SILENCE_TIMEOUT = 5000;
export const VOLATILE_QUERY_KEYS = ['sesskey', 'local_quicknote_open', 'local_sidenotes_open'];
export const H5P_IFRAME_SELECTOR = '.h5p-iframe, iframe[id^="h5p-iframe-"]';

