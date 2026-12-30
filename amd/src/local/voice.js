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
 * Web Speech API voice dictation controller for QuickNote.
 *
 * @module      local_quicknote/local/voice
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import Notification from 'core/notification';
import {SELECTORS, VOICE_SILENCE_TIMEOUT} from 'local_quicknote/local/selectors';

/**
 * Returns the SpeechRecognition constructor if available and in a secure context.
 *
 * @return {Function|null}
 */
const getSpeechRecognitionClass = () => {
    if (window.isSecureContext === false) {
        return null;
    }
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

/**
 * Checks whether the current browser environment supports speech recognition.
 *
 * @return {boolean}
 */
export const isSpeechRecognitionSupported = () => {
    try {
        const RecognitionClass = getSpeechRecognitionClass();
        return typeof RecognitionClass === 'function';
    } catch (e) {
        return false;
    }
};

/**
 * Creates a stateful voice dictation controller bound to QuickNote callbacks.
 *
 * @param {Object} options Controller dependencies.
 * @param {Function} options.isEnabled Returns whether voice dictation is enabled in config.
 * @param {Function} options.getStrings Returns the current strings map.
 * @param {Function} options.getNoteElementByKey Resolves a note DOM element by clientid.
 * @param {Function} options.announceStatus Announces a message via the a11y live region.
 * @return {Object} Controller API.
 */
export const createVoiceController = ({isEnabled, getStrings, getNoteElementByKey, announceStatus}) => {
    let activeRecognition = null;
    let activeVoiceNoteKey = null;
    let activeVoiceBaseText = '';
    let voiceSilenceTimer = null;

    const clearSilenceTimer = () => {
        if (voiceSilenceTimer) {
            window.clearTimeout(voiceSilenceTimer);
            voiceSilenceTimer = null;
        }
    };

    const setButtonRecordingState = (voiceBtn, isRecording) => {
        if (!voiceBtn) {
            return;
        }
        const strings = getStrings() || {};
        if (isRecording) {
            voiceBtn.classList.add('is-recording');
            const stopLabel = strings.voicestoplabel || 'Stop dictating';
            voiceBtn.setAttribute('title', stopLabel);
            voiceBtn.setAttribute('aria-label', stopLabel);
            voiceBtn.setAttribute('aria-pressed', 'true');
        } else {
            voiceBtn.classList.remove('is-recording');
            const dictateLabel = strings.voicelabel || 'Dictate note';
            voiceBtn.setAttribute('title', dictateLabel);
            voiceBtn.setAttribute('aria-label', dictateLabel);
            voiceBtn.setAttribute('aria-pressed', 'false');
        }
    };

    const stop = () => {
        clearSilenceTimer();

        if (activeRecognition) {
            try {
                activeRecognition.stop();
            } catch (e) {
                // Ignore.
            }
            activeRecognition = null;
        }

        if (activeVoiceNoteKey) {
            const noteEl = getNoteElementByKey(activeVoiceNoteKey);
            const voiceBtn = noteEl ? noteEl.querySelector(SELECTORS.voicebutton) : null;
            setButtonRecordingState(voiceBtn, false);

            activeVoiceNoteKey = null;
            activeVoiceBaseText = '';
            const strings = getStrings() || {};
            announceStatus(strings.voiceendedlabel || 'Dictation ended.');
        }
    };

    const resetSilenceTimer = () => {
        clearSilenceTimer();
        if (activeRecognition) {
            voiceSilenceTimer = window.setTimeout(() => {
                stop();
            }, VOICE_SILENCE_TIMEOUT);
        }
    };

    const start = (note, noteEl) => {
        if (!isSpeechRecognitionSupported()) {
            return;
        }

        if (activeRecognition) {
            stop();
        }

        const textarea = noteEl ? noteEl.querySelector(SELECTORS.textarea) : null;
        const voiceBtn = noteEl ? noteEl.querySelector(SELECTORS.voicebutton) : null;
        if (!textarea || !voiceBtn) {
            return;
        }

        const RecognitionClass = getSpeechRecognitionClass();
        let recognition = null;
        try {
            recognition = new RecognitionClass();
        } catch (e) {
            return;
        }

        const docLang = (document.documentElement.lang || navigator.language || 'en').replace(/_/g, '-');
        recognition.lang = docLang;
        recognition.continuous = true;
        recognition.interimResults = true;

        activeRecognition = recognition;
        activeVoiceNoteKey = note.clientid;
        activeVoiceBaseText = textarea.value.trim();

        recognition.onstart = () => {
            if (activeVoiceNoteKey !== note.clientid) {
                return;
            }
            setButtonRecordingState(voiceBtn, true);
            resetSilenceTimer();
            const strings = getStrings() || {};
            announceStatus(strings.voicelisteninglabel || 'Listening...');
        };

        recognition.onspeechend = () => {
            if (activeVoiceNoteKey !== note.clientid) {
                return;
            }
            resetSilenceTimer();
        };

        recognition.onresult = (event) => {
            if (activeVoiceNoteKey !== note.clientid) {
                return;
            }

            resetSilenceTimer();

            let sessionFinal = '';
            let sessionInterim = '';

            for (let i = 0; i < event.results.length; i++) {
                const item = event.results[i];
                if (item.isFinal) {
                    sessionFinal += item[0].transcript + ' ';
                } else {
                    sessionInterim += item[0].transcript;
                }
            }

            let fullText = activeVoiceBaseText;
            if (sessionFinal) {
                fullText = fullText ? (fullText + ' ' + sessionFinal.trim()) : sessionFinal.trim();
            }
            if (sessionInterim) {
                fullText = fullText ? (fullText + ' ' + sessionInterim.trim()) : sessionInterim.trim();
            }

            textarea.value = fullText;
            textarea.dispatchEvent(new Event('input', {bubbles: true}));
        };

        recognition.onerror = (event) => {
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
                const strings = getStrings() || {};
                const permissionDeniedMsg = strings.voicepermissiondenied ||
                    'Microphone access was denied. Please allow microphone permissions in your browser to use voice dictation.';
                Notification.addNotification({
                    message: permissionDeniedMsg,
                    type: 'warning',
                });
            }
            stop();
        };

        recognition.onend = () => {
            if (activeRecognition === recognition) {
                stop();
            }
        };

        try {
            recognition.start();
        } catch (e) {
            stop();
        }
    };

    const toggle = (note, noteEl) => {
        if (activeVoiceNoteKey === note.clientid) {
            stop();
        } else {
            start(note, noteEl);
        }
    };

    const stopIfActive = (noteKey) => {
        if (activeVoiceNoteKey && activeVoiceNoteKey === noteKey) {
            stop();
        }
    };

    const updateButton = (noteEl, note) => {
        const voiceBtn = noteEl ? noteEl.querySelector(SELECTORS.voicebutton) : null;
        if (!voiceBtn) {
            return;
        }

        if (isEnabled() && isSpeechRecognitionSupported()) {
            voiceBtn.classList.remove('d-none');
        } else {
            voiceBtn.classList.add('d-none');
        }

        setButtonRecordingState(voiceBtn, activeVoiceNoteKey === note.clientid);
    };

    return {
        isSupported: isSpeechRecognitionSupported,
        start,
        stop,
        stopIfActive,
        toggle,
        updateButton,
    };
};

