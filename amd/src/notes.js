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
 * Main QuickNote sidebar orchestrator.
 *
 * @module      local_quicknote/notes
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import Repository from 'local_quicknote/repository';
import {SELECTORS, SAVE_DELAY} from 'local_quicknote/local/selectors';
import {
    escapeHtml,
    normalisePageUrl,
    getCleanLocationUrl,
    formatQuotedNote,
} from 'local_quicknote/local/url';
import {createVoiceController} from 'local_quicknote/local/voice';
import {createScreenshotsController} from 'local_quicknote/local/screenshots';
import {initHighlight, initIframe as initIframeHighlight} from 'local_quicknote/local/highlight';
import {createDrawerController} from 'local_quicknote/local/drawer';
import Notification from 'core/notification';
import * as Str from 'core/str';
import UserDate from 'core/user_date';

let state = null;
let dateFormatPromise = null;
const formattedDateCache = {};

const getRoot = () => document.querySelector(SELECTORS.root);

const getList = () => state.root.querySelector(SELECTORS.list);

const getSearchTerm = () => {
    const searchInput = state.root.querySelector(SELECTORS.search);
    const value = searchInput ? searchInput.value : '';
    return String(value || '').toLowerCase();
};

const getNoteByKey = (key) => state.notes.find((note) => note.clientid === key) || null;

const getNoteElementByKey = (key) => state.root.querySelector(`${SELECTORS.note}[data-note-key="${key}"]`);

const updateSearchVisibility = () => {
    const searchwrapper = state.root.querySelector(SELECTORS.searchwrapper);
    const searchInput = state.root.querySelector(SELECTORS.search);
    if (state.notes.length > 0) {
        if (searchwrapper) {
            searchwrapper.style.display = 'block';
        }
    } else {
        if (searchwrapper) {
            searchwrapper.style.display = 'none';
        }
        if (searchInput) {
            searchInput.value = '';
        }
    }
};

const createDraftNote = () => {
    const now = Math.floor(Date.now() / 1000);

    return {
        id: 0,
        clientid: `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        content: '',
        url: getCleanLocationUrl(),
        pagehash: (state && state.pagehash) || '',
        pagetitle: (state && state.pagetitle) || document.title || '',
        timecreated: now,
        timemodified: now,
        status: '',
    };
};

const normaliseNote = (note) => {
    const quote = note.quote || '';
    return {
        ...note,
        clientid: note.clientid || `note-${note.id}`,
        content: note.content || '',
        quote,
        quoteurl: note.quoteurl || '',
        url: note.url || '',
        pagehash: note.pagehash || '',
        pagetitle: note.pagetitle || '',
        status: note.status || '',
        hasquote: Boolean(quote && quote.trim() !== ''),
        quotetext: quote,
    };
};

const autogrowTextarea = (textarea) => {
    if (!textarea) {
        return;
    }
    const configuredMaxHeight = parseFloat(window.getComputedStyle(textarea).maxHeight);
    const maxHeight = Number.isFinite(configuredMaxHeight) && configuredMaxHeight > 0
        ? configuredMaxHeight
        : Math.floor(window.innerHeight * 0.45); // Fallback to 45% of viewport.

    // Reset height to recalculate scrollHeight properly.
    textarea.style.height = 'auto';

    const borderHeight = Math.max(0, textarea.offsetHeight - textarea.clientHeight);
    const contentHeight = textarea.scrollHeight + borderHeight;

    textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    textarea.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
};

const autogrowAllTextareas = () => {
    if (!state.root) {
        return;
    }
    window.requestAnimationFrame(() => {
        state.root.querySelectorAll(SELECTORS.textarea).forEach((textarea) => {
            autogrowTextarea(textarea);
        });
    });
};

const getDateFormat = () => {
    if (!dateFormatPromise) {
        dateFormatPromise = Str.getString('strftimedatetimeshort', 'langconfig');
    }
    return dateFormatPromise;
};

const applyFormattedDatesToDom = (timestamps) => {
    if (!state || !state.root || !timestamps.length) {
        return;
    }
    const tsSet = new Set(timestamps);

    state.notes.forEach((note) => {
        if (!note.status && note.timemodified && tsSet.has(note.timemodified) && formattedDateCache[note.timemodified]) {
            const noteEl = getNoteElementByKey(note.clientid);
            const statusEl = noteEl ? noteEl.querySelector(SELECTORS.status) : null;
            if (statusEl) {
                statusEl.textContent = `${state.strings.updatedlabel}: ${formattedDateCache[note.timemodified]}`;
            }
        }
    });
};

const preloadNoteDates = (notes) => {
    const missing = [];
    const seen = new Set();

    (notes || []).forEach((note) => {
        const ts = note && note.timemodified;
        if (!note.status && ts && !formattedDateCache[ts] && !seen.has(ts)) {
            seen.add(ts);
            missing.push(ts);
        }
    });

    if (!missing.length) {
        return;
    }

    getDateFormat().then((format) => {
        const requests = missing.map((ts) => ({
            timestamp: ts,
            format,
        }));
        return UserDate.get(requests);
    }).then((dates) => {
        missing.forEach((ts, index) => {
            formattedDateCache[ts] = dates[index];
        });
        applyFormattedDatesToDom(missing);
        return true;
    }).catch(() => {
        missing.forEach((ts) => {
            formattedDateCache[ts] = new Date(ts * 1000).toLocaleString();
        });
        applyFormattedDatesToDom(missing);
    });
};

const setNoteStatus = (noteEl, text, timestamp, skipFetch) => {
    const statusEl = noteEl.querySelector(SELECTORS.status);
    if (!statusEl) {
        return;
    }
    if (text) {
        statusEl.textContent = text;
    } else if (timestamp) {
        if (formattedDateCache[timestamp]) {
            statusEl.textContent = `${state.strings.updatedlabel}: ${formattedDateCache[timestamp]}`;
        } else if (!skipFetch) {
            getDateFormat().then((format) => UserDate.get([{
                timestamp,
                format,
            }])).then((dates) => {
                formattedDateCache[timestamp] = dates[0];
                const noteKey = noteEl.getAttribute('data-note-key');
                const note = getNoteByKey(noteKey);
                // Only update if the note hasn't changed its status while we were fetching the date.
                if (note && !note.status && note.timemodified === timestamp) {
                    statusEl.textContent = `${state.strings.updatedlabel}: ${dates[0]}`;
                }
                return true;
            }).catch(() => {
                formattedDateCache[timestamp] = new Date(timestamp * 1000).toLocaleString();
                statusEl.textContent = `${state.strings.updatedlabel}: ${formattedDateCache[timestamp]}`;
            });
        }
    } else {
        statusEl.textContent = '';
    }
};

const showNoteError = (noteEl, msg) => {
    const existing = noteEl.querySelector('.local-quicknote__error');
    if (existing) {
        existing.remove();
    }

    const alertNode = document.createElement('div');
    alertNode.className = 'alert alert-danger local-quicknote__error mt-2 mb-0 p-2 position-relative';
    alertNode.style.fontSize = '0.8rem';
    alertNode.setAttribute('role', 'alert');

    const msgNode = document.createElement('span');
    msgNode.textContent = msg;
    alertNode.appendChild(msgNode);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'close p-1';
    closeBtn.style.background = 'transparent';
    closeBtn.style.border = 'none';
    closeBtn.style.position = 'absolute';
    closeBtn.style.right = '5px';
    closeBtn.style.top = '5px';
    closeBtn.style.fontSize = '1.2rem';
    closeBtn.style.lineHeight = '1';
    closeBtn.setAttribute('aria-label', state.strings.closelabel || 'Close');
    closeBtn.innerHTML = '<span aria-hidden="true">&times;</span>';
    closeBtn.addEventListener('click', () => {
        alertNode.remove();
    });
    alertNode.appendChild(closeBtn);

    const screenshotsNode = noteEl.querySelector(SELECTORS.screenshots);
    if (screenshotsNode) {
        screenshotsNode.parentElement.insertBefore(alertNode, screenshotsNode);
    } else {
        noteEl.appendChild(alertNode);
    }

    window.setTimeout(() => {
        if (alertNode.parentElement) {
            alertNode.remove();
        }
    }, 6000);
};

const setNoteLocation = (noteEl, url, hasquote, pagetitle) => {
    const locationEl = noteEl.querySelector(SELECTORS.location);
    if (!locationEl) {
        return;
    }

    if (hasquote || !url) {
        locationEl.innerHTML = '';
        return;
    }

    locationEl.textContent = `${state.strings.locationlabel}: `;
    const a = document.createElement('a');
    const safeHref = (url && /^(https?:\/\/|#)/i.test(url)) ? url : '#';
    const label = (pagetitle && String(pagetitle).trim() !== '') ? String(pagetitle).trim() : url;
    a.setAttribute('href', safeHref);
    a.setAttribute('title', label);
    a.textContent = label;
    locationEl.appendChild(a);
};

const updateQuoteCollapse = (wrapper) => {
    const text = wrapper.querySelector(SELECTORS.quote);
    const button = wrapper.querySelector(SELECTORS.quotetoggle);
    if (!text || !button || !text.offsetWidth) {
        return;
    }
    const style = window.getComputedStyle(text);
    const lineHeight = parseFloat(style.lineHeight) || 20;
    const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const isCollapsible = text.scrollHeight > (lineHeight * 3 + padding + 2);

    button.hidden = !isCollapsible;
    wrapper.classList.toggle('local-quicknote__quote-wrapper--collapsible', isCollapsible);
    if (!isCollapsible) {
        wrapper.classList.remove('local-quicknote__quote-wrapper--expanded');
        button.setAttribute('aria-expanded', 'false');
        button.textContent = button.dataset.more;
    }
};

const updateAllQuoteCollapses = () => {
    if (!state.root) {
        return;
    }
    window.requestAnimationFrame(() => {
        state.root.querySelectorAll(SELECTORS.quotewrapper).forEach((wrapper) => {
            if (!wrapper.hasAttribute('hidden')) {
                updateQuoteCollapse(wrapper);
            }
        });
    });
};

const setNoteQuote = (noteEl, note) => {
    const wrapper = noteEl.querySelector(SELECTORS.quotewrapper);
    const quote = noteEl.querySelector(SELECTORS.quote);
    const link = noteEl.querySelector(SELECTORS.quotelink);
    const toggle = noteEl.querySelector(SELECTORS.quotetoggle);

    if (!note.hasquote) {
        if (wrapper) {
            wrapper.setAttribute('hidden', 'hidden');
            wrapper.classList.remove('local-quicknote__quote-wrapper--collapsible');
            wrapper.classList.remove('local-quicknote__quote-wrapper--expanded');
        }
        if (quote) {
            quote.textContent = '';
        }
        if (toggle) {
            toggle.setAttribute('hidden', 'hidden');
            toggle.setAttribute('aria-expanded', 'false');
        }
        if (link) {
            link.setAttribute('href', '#');
            link.setAttribute('hidden', 'hidden');
        }
        return;
    }

    if (quote) {
        quote.textContent = note.quotetext;
    }
    if (link) {
        const safeHref = (note.quoteurl && /^(https?:\/\/|#)/i.test(note.quoteurl)) ? note.quoteurl : '#';
        link.setAttribute('href', safeHref);
        if (note.quoteurl) {
            link.removeAttribute('hidden');
        } else {
            link.setAttribute('hidden', 'hidden');
        }
    }
    if (wrapper) {
        wrapper.removeAttribute('hidden');
        window.requestAnimationFrame(() => {
            updateQuoteCollapse(wrapper);
        });
    }
};

const announceStatus = (message) => {
    const announcer = state && state.root ? state.root.querySelector('#local-quicknote-a11y-announcer') : null;
    if (announcer && message) {
        announcer.textContent = '';
        window.setTimeout(() => {
            announcer.textContent = message;
        }, 50);
    }
};

const setNoteCopyButton = (noteEl, content) => {
    const copyBtn = noteEl ? noteEl.querySelector('[data-action="copy-note"]') : null;
    if (!copyBtn) {
        return;
    }
    copyBtn.style.display = (content && content.trim().length > 0) ? '' : 'none';
};

const saveNote = (note) => {
    const noteEl = getNoteElementByKey(note.clientid);

    if (noteEl) {
        setNoteStatus(noteEl, state.strings.savingtext, note.timemodified);
    }

    const request = Repository.saveNote({
        id: note.id || 0,
        courseid: state.courseid,
        content: note.content,
        url: note.url || getCleanLocationUrl(),
        pagetitle: note.pagetitle || state.pagetitle || document.title || '',
        quote: note.quote || '',
        quoteurl: note.quoteurl || '',
    });

    return request.then((response) => {
        const savednote = normaliseNote(response);
        const currentnoteEl = getNoteElementByKey(note.clientid);

        note.id = savednote.id;
        note.courseid = savednote.courseid;
        note.userid = savednote.userid;
        note.url = savednote.url;
        note.pagehash = savednote.pagehash;
        note.pagetitle = savednote.pagetitle;
        note.quote = savednote.quote;
        note.quoteurl = savednote.quoteurl;
        note.hasquote = savednote.hasquote;
        note.quotetext = savednote.quotetext;
        note.timecreated = savednote.timecreated;
        note.timemodified = savednote.timemodified;
        note.status = state.strings.savedtext;

        if (currentnoteEl) {
            setNoteStatus(currentnoteEl, note.status, note.timemodified);
            setNoteQuote(currentnoteEl, note);
            setNoteLocation(currentnoteEl, note.url, note.hasquote, note.pagetitle);

            window.setTimeout(() => {
                note.status = '';
                setNoteStatus(currentnoteEl, note.status, note.timemodified);
            }, 3000);
        }
        return response;
    }).catch((error) => {
        note.status = state.strings.errortext;

        if (noteEl) {
            setNoteStatus(noteEl, note.status, note.timemodified);
        }

        Notification.exception(error);
    });
};

const scheduleSave = (note) => {
    const existingtimer = state.timers[note.clientid];

    if (existingtimer) {
        window.clearTimeout(existingtimer);
    }

    state.timers[note.clientid] = window.setTimeout(() => {
        delete state.timers[note.clientid];
        saveNote(note);
    }, SAVE_DELAY);
};

const screenshotsController = createScreenshotsController({
    getConfig: () => ({
        enableScreenshots: Boolean(state && state.enableScreenshots),
        maxFiles: state ? state.maxFiles : 0,
        maxBytes: state ? state.maxBytes : 0,
    }),
    getStrings: () => (state && state.strings) || {},
    getNoteByKey,
    getNoteElementByKey,
    clearPendingSave: (noteKey) => {
        if (state && state.timers[noteKey]) {
            window.clearTimeout(state.timers[noteKey]);
            delete state.timers[noteKey];
        }
    },
    ensureSaved: (note) => (note.id ? Promise.resolve() : saveNote(note)),
    setNoteStatus,
    showNoteError,
});

const voiceController = createVoiceController({
    getVoiceConfig: () => ({
        enabled: Boolean(state && state.enableVoiceDictation),
        mode: (state && state.voiceMode) || 'browser',
        maxDuration: (state && state.voiceMaxDuration) || 60,
        maxBytes: (state && state.voiceMaxBytes) || 0,
        contextid: (state && state.contextid) || 0,
    }),
    getStrings: () => (state && state.strings) || {},
    getNoteElementByKey,
    announceStatus,
    showNoteError,
});

const updateNoteElement = (note, noteEl, preservecontent, skipDateFetch) => {
    const textarea = noteEl.querySelector(SELECTORS.textarea);
    const currentcontent = preservecontent && textarea ? textarea.value : note.content;
    const textareaid = `local-quicknote-textarea-${note.clientid}`;

    noteEl.setAttribute('data-note-key', note.clientid);

    if (textarea) {
        textarea.setAttribute('id', textareaid);
        textarea.setAttribute('data-note-key', note.clientid);
        textarea.setAttribute('placeholder', state.strings.placeholder);

        if (textarea.value !== currentcontent) {
            textarea.value = currentcontent;
        }
    }

    const label = noteEl.querySelector('label');
    if (label) {
        label.setAttribute('for', textareaid);
    }

    const deletebutton = noteEl.querySelector(SELECTORS.deletebutton);
    if (deletebutton) {
        deletebutton.setAttribute('data-noteid', note.id || 0);
    }

    setNoteStatus(noteEl, note.status, note.timemodified, skipDateFetch);
    screenshotsController.render(noteEl, note);
    setNoteQuote(noteEl, note);
    setNoteLocation(noteEl, note.url, note.hasquote, note.pagetitle);
    setNoteCopyButton(noteEl, currentcontent);
    voiceController.updateButton(noteEl, note);
};

const createNoteElement = (note, skipDateFetch) => {
    const template = state.root.querySelector(SELECTORS.noteTemplate);
    const element = document.importNode(template.content.firstElementChild, true);

    updateNoteElement(note, element, false, skipDateFetch);

    return element;
};

const renderEmptyState = () => {
    getList().innerHTML = `<p class="local-quicknote__empty">${escapeHtml(state.strings.emptytext)}</p>`;
};

const renderNoResultsState = () => {
    const list = getList();
    if (!list.querySelector(SELECTORS.emptystate)) {
        const emptyEl = document.createElement('p');
        emptyEl.className = 'local-quicknote__empty';
        emptyEl.textContent = state.strings.noresultstext || '';
        list.appendChild(emptyEl);
    }
};

const renderLoadingState = () => {
    const loadingText = state.strings.loadingtext || 'Loading...';
    getList().innerHTML = '<div class="local-quicknote__loading text-center p-3 text-muted">'
        + '<i class="fa fa-circle-o-notch fa-spin fa-fw me-1" aria-hidden="true"></i> '
        + `${escapeHtml(loadingText)}</div>`;
};

const noteBelongsToCurrentPage = (note) => {
    if (!note || !state) {
        return false;
    }
    if (state.pagehash && note.pagehash) {
        return note.pagehash === state.pagehash;
    }
    const currentUrl = state.pageurl || window.location.href;
    return Boolean(note.url && currentUrl && normalisePageUrl(note.url) === normalisePageUrl(currentUrl));
};

const updatePageFilter = () => {
    const filterEl = state.root.querySelector(SELECTORS.pagefilter);
    if (!filterEl) {
        return;
    }

    const totalCount = state.notes.length;
    const pageCount = state.notes.filter(noteBelongsToCurrentPage).length;
    const shouldShow = pageCount > 0 && pageCount < totalCount;

    if (!shouldShow) {
        state.onlyCurrentPage = false;
        filterEl.setAttribute('hidden', 'hidden');
    } else {
        filterEl.removeAttribute('hidden');
    }

    const allCountEl = filterEl.querySelector(SELECTORS.pagefilterallcount);
    const pageCountEl = filterEl.querySelector(SELECTORS.pagefilterpagecount);
    if (allCountEl) {
        allCountEl.textContent = String(totalCount);
    }
    if (pageCountEl) {
        pageCountEl.textContent = String(pageCount);
    }

    filterEl.querySelectorAll(SELECTORS.pagefilterbtn).forEach((btn) => {
        const isPageScope = btn.getAttribute('data-scope') === 'page';
        const isActive = isPageScope ? state.onlyCurrentPage : !state.onlyCurrentPage;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
};

const noteMatchesSearch = (note, term) => {
    if (!term) {
        return true;
    }

    return String(note.content || '').toLowerCase().includes(term)
        || String(note.quote || '').toLowerCase().includes(term)
        || String(note.pagetitle || '').toLowerCase().includes(term);
};

const applyFilter = () => {
    const term = getSearchTerm();
    let visiblecount = 0;
    const newlyVisible = [];
    const list = getList();

    if (!state.notes.length) {
        renderEmptyState();
        return;
    }

    const noteElements = list.querySelectorAll(SELECTORS.note);
    noteElements.forEach((noteEl) => {
        const note = getNoteByKey(noteEl.getAttribute('data-note-key'));
        const matchesScope = !state.onlyCurrentPage || noteBelongsToCurrentPage(note);
        const matches = note && matchesScope && noteMatchesSearch(note, term);

        if (matches) {
            if (noteEl.style.display === 'none') {
                newlyVisible.push(noteEl);
            }
            noteEl.style.display = '';
            visiblecount += 1;
        } else {
            noteEl.style.display = 'none';
        }
    });

    const emptyState = list.querySelector(SELECTORS.emptystate);
    if (visiblecount > 0 && emptyState) {
        emptyState.remove();
    } else if (!visiblecount) {
        renderNoResultsState();
    }

    if (newlyVisible.length) {
        window.requestAnimationFrame(() => {
            newlyVisible.forEach((noteEl) => {
                const textarea = noteEl.querySelector(SELECTORS.textarea);
                if (textarea) {
                    autogrowTextarea(textarea);
                }
                const wrapper = noteEl.querySelector(SELECTORS.quotewrapper);
                if (wrapper && !wrapper.hasAttribute('hidden')) {
                    updateQuoteCollapse(wrapper);
                }
            });
        });
    }
};

const renderNotes = () => {
    const list = getList();

    updateSearchVisibility();
    updatePageFilter();

    if (!state.notes.length) {
        renderEmptyState();
        return;
    }

    list.innerHTML = '';
    state.notes.forEach((note) => {
        list.appendChild(createNoteElement(note, true));
    });

    preloadNoteDates(state.notes);
    applyFilter();
    autogrowAllTextareas();
    updateAllQuoteCollapses();
};

const loadNotes = () => {
    if (state.loaded || state.loading) {
        return;
    }

    state.loading = true;
    renderLoadingState();

    Repository.getNotes(state.courseid).then((response) => {
        state.loaded = true;
        state.loading = false;

        // Preserve any draft notes created locally before fetch completes.
        const draftNotes = state.notes.filter((item) => !item.id);
        const fetchedNotes = response.map((note) => normaliseNote(note));

        state.notes = draftNotes.concat(fetchedNotes);

        // Record focus before tearing down the DOM.
        const activeElement = document.activeElement;
        let activeNoteKey = null;
        if (activeElement && activeElement.classList.contains('local-quicknote__textarea')) {
            activeNoteKey = activeElement.getAttribute('data-note-key');
        }

        renderNotes();

        // Restore focus.
        if (activeNoteKey) {
            const newNoteEl = getNoteElementByKey(activeNoteKey);
            const newTextarea = newNoteEl ? newNoteEl.querySelector(SELECTORS.textarea) : null;
            if (newTextarea) {
                const val = newTextarea.value;
                newTextarea.focus();
                newTextarea.value = '';
                newTextarea.value = val;
            }
        }

        return response;
    }).catch((error) => {
        state.loading = false;
        renderEmptyState();
        Notification.exception(error);
    });
};

const drawerController = createDrawerController({
    getRoot: () => (state ? state.root : null),
    onOpen: () => {
        if (!state.loaded && !state.loading) {
            loadNotes();
        }
        autogrowAllTextareas();
        updateAllQuoteCollapses();
    },
    onClose: () => {
        voiceController.stop();
    },
    onResizeOpen: () => {
        updateAllQuoteCollapses();
    },
});

const prependNote = (note) => {
    state.notes.unshift(note);
    renderNotes();
};

const deleteNote = (note, noteEl) => {
    Repository.deleteNote(note.id).then((response) => {
        if (!response.deleted) {
            return response;
        }

        state.notes = state.notes.filter((item) => item.clientid !== note.clientid);

        if (state.timers[note.clientid]) {
            window.clearTimeout(state.timers[note.clientid]);
            delete state.timers[note.clientid];
        }

        if (noteEl) {
            noteEl.remove();
        }

        if (!state.notes.length) {
            renderEmptyState();
        }
        updateSearchVisibility();
        updatePageFilter();
        if (state.notes.length) {
            applyFilter();
        }

        // Return focus to a logical element to prevent focus loss.
        const addBtn = state.root.querySelector(SELECTORS.add);
        if (addBtn) {
            addBtn.focus();
        }
        return response;
    }).catch((error) => {
        Notification.exception(error);
    });
};

const clearSearch = () => {
    const searchInput = state.root.querySelector(SELECTORS.search);
    if (!searchInput || !searchInput.value) {
        return;
    }
    searchInput.value = '';
    const clearBtn = state.root.querySelector(SELECTORS.clearsearch);
    const searchIcon = state.root.querySelector(SELECTORS.searchicon);
    if (clearBtn) {
        clearBtn.setAttribute('hidden', 'hidden');
    }
    if (searchIcon) {
        searchIcon.style.display = '';
    }
    applyFilter();
};

const createHighlightNote = (text) => {
    if (!state.loaded && !state.loading) {
        loadNotes();
    }

    clearSearch();

    const note = createDraftNote();
    const cleanBaseUrl = getCleanLocationUrl();
    const quoteurl = `${cleanBaseUrl}#:~:text=${encodeURIComponent(text)}`;

    note.content = '';
    note.url = cleanBaseUrl;
    note.quote = formatQuotedNote(text);
    note.quoteurl = quoteurl;
    note.timemodified = Math.floor(Date.now() / 1000);
    note.status = state.strings.savingtext;

    prependNote(note);
    drawerController.open();

    const noteEl = getNoteElementByKey(note.clientid);
    const textarea = noteEl ? noteEl.querySelector(SELECTORS.textarea) : null;
    if (textarea) {
        textarea.focus();
    }

    saveNote(note);
};

const isEmptyDraft = (note) => (
    !note.id
    && !String(note.content || '').trim()
    && !String(note.quote || '').trim()
    && !(note.screenshots && note.screenshots.length)
    && !(state && state.timers[note.clientid])
);

const bindEvents = () => {
    drawerController.bindGlobalEvents();

    const handleAddClick = () => {
        if (!state.loaded && !state.loading) {
            loadNotes();
        }

        clearSearch();

        let note = state.notes.find(isEmptyDraft);
        if (!note) {
            note = createDraftNote();
            prependNote(note);
        }

        const noteEl = getNoteElementByKey(note.clientid);
        const textarea = noteEl ? noteEl.querySelector(SELECTORS.textarea) : null;
        if (textarea) {
            textarea.focus();
        }
        const list = state.root.querySelector(SELECTORS.list);
        if (list) {
            list.scrollTop = 0;
        }
    };

    const handleSearchInput = () => {
        const term = getSearchTerm();
        const clearBtn = state.root.querySelector(SELECTORS.clearsearch);
        const searchIcon = state.root.querySelector(SELECTORS.searchicon);

        if (clearBtn) {
            if (term) {
                clearBtn.removeAttribute('hidden');
            } else {
                clearBtn.setAttribute('hidden', 'hidden');
            }
        }

        if (searchIcon) {
            searchIcon.style.display = term ? 'none' : '';
        }

        if (!state.notes.length) {
            renderEmptyState();
            return;
        }

        applyFilter();
    };

    const handleCopyClick = (e, copyBtn) => {
        e.preventDefault();
        const icon = copyBtn.querySelector('i');
        const noteEl = copyBtn.closest(SELECTORS.note);
        const textarea = noteEl ? noteEl.querySelector(SELECTORS.textarea) : null;
        if (!textarea || !textarea.value) {
            return;
        }

        navigator.clipboard.writeText(textarea.value).then(() => {
            if (icon) {
                icon.classList.remove('fa-regular', 'fa-copy');
                icon.classList.add('fa-solid', 'fa-check');
            }
            copyBtn.style.color = '#28a745';

            window.setTimeout(() => {
                if (icon) {
                    icon.classList.remove('fa-solid', 'fa-check');
                    icon.classList.add('fa-regular', 'fa-copy');
                }
                copyBtn.style.color = '#6c757d';
            }, 2000);

            return true;
        }).catch(() => {
            // Ignore.
        });
    };

    const handleVoiceClick = (e, voiceBtn) => {
        e.preventDefault();
        const noteEl = voiceBtn.closest(SELECTORS.note);
        if (!noteEl) {
            return;
        }

        const noteKey = noteEl.getAttribute('data-note-key');
        const note = getNoteByKey(noteKey);
        if (!note) {
            return;
        }

        voiceController.toggle(note, noteEl);
    };

    const handleDeleteClick = (deleteBtn) => {
        const noteEl = deleteBtn.closest(SELECTORS.note);
        const note = noteEl ? getNoteByKey(noteEl.getAttribute('data-note-key')) : null;

        if (!note) {
            return;
        }

        voiceController.stopIfActive(note.clientid);

        if (!note.id) {
            if (state.timers[note.clientid]) {
                window.clearTimeout(state.timers[note.clientid]);
                delete state.timers[note.clientid];
            }

            state.notes = state.notes.filter((item) => item.clientid !== note.clientid);

            if (noteEl) {
                noteEl.remove();
            }

            if (!state.notes.length) {
                renderEmptyState();
            } else {
                updatePageFilter();
                applyFilter();
            }
            updateSearchVisibility();

            const rootAddBtn = state.root.querySelector(SELECTORS.add);
            if (rootAddBtn) {
                rootAddBtn.focus();
            }
            return;
        }

        Str.getStrings([
            {key: 'confirm', component: 'core'},
            {key: 'delete', component: 'core'},
            {key: 'cancel', component: 'core'},
        ]).then((strings) => {
            Notification.confirm(
                strings[0],
                state.strings.deleteconfirm,
                strings[1],
                strings[2],
                () => {
                    deleteNote(note, noteEl);
                }
            );
            return true;
        }).catch(Notification.exception);
    };

    const handleQuoteClick = (e, quoteLink) => {
        const targetUrl = quoteLink.getAttribute('href');
        const currentNormalised = normalisePageUrl(window.location.href);

        if (targetUrl && !/^(https?:\/\/|#)/i.test(targetUrl)) {
            e.preventDefault();
            return;
        }

        if (targetUrl && (normalisePageUrl(targetUrl) === currentNormalised || targetUrl.startsWith('#'))) {
            e.preventDefault();

            const hashIndex = targetUrl.indexOf('#');
            if (hashIndex === -1) {
                return;
            }

            drawerController.close();

            const noteEl = quoteLink.closest(SELECTORS.note);
            const quoteElement = noteEl ? noteEl.querySelector(SELECTORS.quote) : null;
            const originalText = quoteElement ? quoteElement.textContent : '';
            if (quoteElement) {
                quoteElement.textContent = '';
            }

            window.setTimeout(() => {
                window.location.hash = targetUrl.substring(hashIndex + 1);

                window.setTimeout(() => {
                    if (quoteElement) {
                        quoteElement.textContent = originalText;
                    }
                }, 100);
            }, 10);
        }
    };

    const handleQuoteToggle = (e, quoteToggle) => {
        e.preventDefault();
        const wrapper = quoteToggle.closest(SELECTORS.quotewrapper);
        const expanded = quoteToggle.getAttribute('aria-expanded') !== 'true';
        quoteToggle.setAttribute('aria-expanded', String(expanded));
        if (wrapper) {
            wrapper.classList.toggle('local-quicknote__quote-wrapper--expanded', expanded);
        }
        quoteToggle.textContent = expanded ? quoteToggle.dataset.less : quoteToggle.dataset.more;
    };

    document.addEventListener('keydown', (e) => {
        if (e.target.closest('input, textarea, select, [contenteditable="true"]') || e.target.isContentEditable) {
            return;
        }
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'q') {
            e.preventDefault();
            if (!drawerController.isOpen()) {
                drawerController.open();
            }
            handleAddClick();
        }
    });

    state.root.addEventListener('click', (e) => {
        const screenshotLink = e.target.closest('.local-quicknote__screenshot a');
        if (screenshotLink) {
            screenshotsController.handlePreviewClick(e, screenshotLink);
            return;
        }

        const deleteScreenshotBtn = e.target.closest(SELECTORS.deletescreenshot);
        if (deleteScreenshotBtn) {
            screenshotsController.handleDeleteClick(deleteScreenshotBtn);
            return;
        }

        if (e.target.closest(SELECTORS.toggle)) {
            drawerController.toggle();
            return;
        }

        if (e.target.closest(SELECTORS.close)) {
            drawerController.close();
            return;
        }

        if (e.target.closest('[data-action="add-and-open"]')) {
            if (!drawerController.isOpen()) {
                drawerController.open();
            }
            handleAddClick();
            return;
        }

        if (e.target.closest(SELECTORS.add)) {
            handleAddClick();
            return;
        }

        if (e.target.closest(SELECTORS.clearsearch)) {
            const searchInput = state.root.querySelector(SELECTORS.search);
            if (searchInput) {
                searchInput.value = '';
                handleSearchInput();
                searchInput.focus();
            }
            return;
        }

        const pageFilterBtn = e.target.closest(SELECTORS.pagefilterbtn);
        if (pageFilterBtn) {
            state.onlyCurrentPage = pageFilterBtn.getAttribute('data-scope') === 'page';
            updatePageFilter();
            applyFilter();
            return;
        }

        const copyBtn = e.target.closest('[data-action="copy-note"]');
        if (copyBtn) {
            handleCopyClick(e, copyBtn);
            return;
        }

        const voiceBtn = e.target.closest(SELECTORS.voicebutton);
        if (voiceBtn) {
            handleVoiceClick(e, voiceBtn);
            return;
        }

        const deleteBtn = e.target.closest(SELECTORS.deletebutton);
        if (deleteBtn) {
            handleDeleteClick(deleteBtn);
            return;
        }

        const quoteToggle = e.target.closest(SELECTORS.quotetoggle);
        if (quoteToggle) {
            handleQuoteToggle(e, quoteToggle);
            return;
        }

        const quoteLink = e.target.closest(SELECTORS.quotelink);
        if (quoteLink) {
            handleQuoteClick(e, quoteLink);
        }
    });

    state.root.addEventListener('input', (e) => {
        const textarea = e.target.closest(SELECTORS.textarea);
        if (textarea) {
            autogrowTextarea(textarea);

            const note = getNoteByKey(textarea.getAttribute('data-note-key'));
            if (!note) {
                return;
            }

            note.content = textarea.value;
            if (!note.id) {
                note.url = getCleanLocationUrl();
                note.pagetitle = state.pagetitle || document.title || '';
            } else if (
                !note.pagetitle &&
                ((note.pagehash && state.pagehash && note.pagehash === state.pagehash) ||
                    normalisePageUrl(note.url) === normalisePageUrl(window.location.href))
            ) {
                note.pagetitle = state.pagetitle || document.title || '';
            }
            note.timemodified = Math.floor(Date.now() / 1000);

            const noteEl = textarea.closest(SELECTORS.note);
            setNoteCopyButton(noteEl, note.content);

            scheduleSave(note);
            applyFilter();
            return;
        }

        if (e.target.closest(SELECTORS.search)) {
            handleSearchInput();
        }
    });

    state.root.addEventListener('paste', (e) => {
        screenshotsController.handlePaste(e);
    });
};

/**
 * Initialise QuickNote on a standard course, module, dashboard, or frontpage view.
 *
 * @param {Object} config Initial configuration passed from PHP.
 */
export const init = (config = {}) => {
    const rootEl = getRoot();
    if (!rootEl) {
        return;
    }

    const hasOwn = (key) => Object.prototype.hasOwnProperty.call(config, key);

    const enableVoiceDictation = hasOwn('enable_voice_dictation')
        ? Boolean(config.enable_voice_dictation)
        : (rootEl.getAttribute('data-enablevoicedictation') === '1'
            || rootEl.getAttribute('data-enablevoicedictation') === 'true');
    const voiceMode = hasOwn('voice_mode')
        ? String(config.voice_mode || 'none')
        : (enableVoiceDictation ? 'browser' : 'none');

    state = {
        root: rootEl,
        courseid: Number(config.courseid || rootEl.getAttribute('data-courseid')),
        contextid: Number(config.contextid || 0),
        pageurl: String(config.pageurl || rootEl.getAttribute('data-pageurl') || ''),
        pagehash: String(config.pagehash || rootEl.getAttribute('data-pagehash') || ''),
        pagetitle: String(config.pagetitle || rootEl.getAttribute('data-pagetitle') || document.title || ''),
        enableScreenshots: hasOwn('enable_screenshots') ? Boolean(config.enable_screenshots) : false,
        enableVoiceDictation,
        voiceMode,
        voiceMaxDuration: hasOwn('voice_max_duration') ? Number(config.voice_max_duration) : 60,
        voiceMaxBytes: hasOwn('voice_max_bytes') ? Number(config.voice_max_bytes) : 0,
        maxFiles: hasOwn('max_files_per_note') ? Number(config.max_files_per_note) : 0,
        maxBytes: hasOwn('max_bytes') ? Number(config.max_bytes) : 0,
        loaded: false,
        loading: false,
        onlyCurrentPage: false,
        notes: [],
        timers: {},
        strings: {
            placeholder: rootEl.getAttribute('data-placeholder'),
            emptytext: rootEl.getAttribute('data-emptytext'),
            savingtext: rootEl.getAttribute('data-savingtext'),
            savedtext: rootEl.getAttribute('data-savedtext'),
            errortext: rootEl.getAttribute('data-errortext'),
            updatedlabel: rootEl.getAttribute('data-updatedlabel'),
            locationlabel: rootEl.getAttribute('data-locationlabel'),
            highlightlabel: rootEl.getAttribute('data-highlightlabel'),
            deleteconfirm: rootEl.getAttribute('data-deleteconfirm'),
            noresultstext: rootEl.getAttribute('data-noresultstext'),
            closelabel: rootEl.getAttribute('data-closelabel'),
            deleteimagelabel: rootEl.getAttribute('data-deleteimagelabel'),
            uploadingtext: rootEl.getAttribute('data-uploadingtext'),
            loadingtext: rootEl.getAttribute('data-loadingtext'),
            voicelabel: rootEl.getAttribute('data-voicelabel'),
            voicestoplabel: rootEl.getAttribute('data-voicestoplabel'),
            voicelisteninglabel: rootEl.getAttribute('data-voicelisteninglabel'),
            voiceendedlabel: rootEl.getAttribute('data-voiceendedlabel'),
            voicetranscribinglabel: rootEl.getAttribute('data-voicetranscribinglabel'),
            voicepermissiondenied: rootEl.getAttribute('data-voicepermissiondenied'),
        },
    };

    bindEvents();
    initHighlight({
        highlightLabel: state.strings.highlightlabel,
        getRoot: () => (state ? state.root : null),
        onHighlight: createHighlightNote,
    });
};

/**
 * Initialise QuickNote text highlight forwarding inside embedded iframes.
 */
export const initIframe = initIframeHighlight;
