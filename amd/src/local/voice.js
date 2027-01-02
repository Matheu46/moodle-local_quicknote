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
 * Voice dictation controller for QuickNote supporting local_voicehub (optional) and Web Speech API.
 *
 * @module      local_quicknote/local/voice
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import Notification from 'core/notification';
import {SELECTORS, VOICE_SILENCE_TIMEOUT} from 'local_quicknote/local/selectors';

let voicehubRecorderPromise = null;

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
 * Checks whether the current browser environment supports the Web Speech API.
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
 * Checks whether the current browser supports MediaRecorder audio capture in a secure context.
 *
 * @return {boolean}
 */
export const isMediaRecorderSupported = () => {
    if (window.isSecureContext === false) {
        return false;
    }
    return Boolean(
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function' &&
        typeof window.MediaRecorder === 'function'
    );
};

/**
 * Lazily load the optional local_voicehub/recorder AMD module via RequireJS.
 *
 * Keeps local_voicehub strictly optional so QuickNote loads cleanly even when VoiceHub is absent.
 *
 * @return {Promise<Object>}
 */
const loadVoiceHubRecorder = () => {
    if (!voicehubRecorderPromise) {
        voicehubRecorderPromise = new Promise((resolve, reject) => {
            if (typeof window.require !== 'function') {
                reject(new Error('RequireJS is not available.'));
                return;
            }
            window.require(['local_voicehub/recorder'], resolve, reject);
        }).catch((err) => {
            voicehubRecorderPromise = null;
            throw err;
        });
    }
    return voicehubRecorderPromise;
};

/**
 * Creates a stateful voice dictation controller bound to QuickNote callbacks.
 *
 * @param {Object} options Controller dependencies.
 * @param {Function} options.getVoiceConfig Returns {enabled, mode, maxDuration, maxBytes, contextid}.
 * @param {Function} options.getStrings Returns the current strings map.
 * @param {Function} options.getNoteElementByKey Resolves a note DOM element by clientid.
 * @param {Function} options.announceStatus Announces a message via the a11y live region.
 * @param {Function} [options.showNoteError] Displays an inline error message on a note element.
 * @return {Object} Controller API.
 */
export const createVoiceController = ({
    getVoiceConfig,
    getStrings,
    getNoteElementByKey,
    announceStatus,
    showNoteError = null,
}) => {
    let activeRecognition = null;
    let activeRecorder = null;
    let activeVoiceNoteKey = null;
    let activeVoiceBaseText = '';
    let activeVoiceState = 'idle'; // 'idle' | 'recording' | 'transcribing'
    let voiceSilenceTimer = null;

    const getMode = () => {
        const cfg = (typeof getVoiceConfig === 'function' && getVoiceConfig()) || {};
        if (!cfg.enabled) {
            return 'none';
        }
        return cfg.mode || 'browser';
    };

    const isSupported = () => {
        const mode = getMode();
        if (mode === 'voicehub') {
            return isMediaRecorderSupported();
        }
        if (mode === 'browser') {
            return isSpeechRecognitionSupported();
        }
        return false;
    };

    const clearSilenceTimer = () => {
        if (voiceSilenceTimer) {
            window.clearTimeout(voiceSilenceTimer);
            voiceSilenceTimer = null;
        }
    };

    const setButtonState = (voiceBtn, buttonState) => {
        if (!voiceBtn) {
            return;
        }
        const strings = getStrings() || {};
        const icon = voiceBtn.querySelector('i');

        voiceBtn.classList.remove('is-recording', 'is-transcribing');
        voiceBtn.disabled = false;

        if (buttonState === 'recording') {
            voiceBtn.classList.add('is-recording');
            const stopLabel = strings.voicestoplabel || 'Stop dictating';
            voiceBtn.setAttribute('title', stopLabel);
            voiceBtn.setAttribute('aria-label', stopLabel);
            voiceBtn.setAttribute('aria-pressed', 'true');
            if (icon) {
                icon.className = 'fa-solid fa-microphone';
            }
        } else if (buttonState === 'transcribing') {
            voiceBtn.classList.add('is-transcribing');
            voiceBtn.disabled = true;
            const transcribingLabel = strings.voicetranscribinglabel || 'Transcribing...';
            voiceBtn.setAttribute('title', transcribingLabel);
            voiceBtn.setAttribute('aria-label', transcribingLabel);
            voiceBtn.setAttribute('aria-pressed', 'false');
            if (icon) {
                icon.className = 'fa-solid fa-spinner fa-spin';
            }
        } else {
            const dictateLabel = strings.voicelabel || 'Dictate note';
            voiceBtn.setAttribute('title', dictateLabel);
            voiceBtn.setAttribute('aria-label', dictateLabel);
            voiceBtn.setAttribute('aria-pressed', 'false');
            if (icon) {
                icon.className = 'fa-solid fa-microphone';
            }
        }
    };

    const resetActiveUi = (announceEnd = true) => {
        if (activeVoiceNoteKey) {
            const noteEl = getNoteElementByKey(activeVoiceNoteKey);
            const voiceBtn = noteEl ? noteEl.querySelector(SELECTORS.voicebutton) : null;
            setButtonState(voiceBtn, 'idle');

            activeVoiceNoteKey = null;
            activeVoiceBaseText = '';
            activeVoiceState = 'idle';
            if (announceEnd) {
                const strings = getStrings() || {};
                announceStatus(strings.voiceendedlabel || 'Dictation ended.');
            }
        } else {
            activeVoiceState = 'idle';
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

        if (activeRecorder) {
            const recorder = activeRecorder;
            activeRecorder = null;
            try {
                recorder.cancel();
            } catch (e) {
                // Ignore.
            }
        }

        resetActiveUi(true);
    };

    const resetSilenceTimer = () => {
        clearSilenceTimer();
        if (activeRecognition) {
            voiceSilenceTimer = window.setTimeout(() => {
                stop();
            }, VOICE_SILENCE_TIMEOUT);
        }
    };

    const startBrowserRecognition = (note, noteEl) => {
        if (!isSpeechRecognitionSupported()) {
            return;
        }

        if (activeRecognition || activeRecorder) {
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
        activeVoiceState = 'recording';

        recognition.onstart = () => {
            if (activeVoiceNoteKey !== note.clientid) {
                return;
            }
            setButtonState(voiceBtn, 'recording');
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
                fullText = fullText ? `${fullText} ${sessionFinal.trim()}` : sessionFinal.trim();
            }
            if (sessionInterim) {
                fullText = fullText ? `${fullText} ${sessionInterim.trim()}` : sessionInterim.trim();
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

    const startVoiceHubRecording = (note, noteEl) => {
        if (!isMediaRecorderSupported()) {
            return;
        }

        if (activeRecognition || activeRecorder) {
            stop();
        }

        const textarea = noteEl ? noteEl.querySelector(SELECTORS.textarea) : null;
        const voiceBtn = noteEl ? noteEl.querySelector(SELECTORS.voicebutton) : null;
        if (!textarea || !voiceBtn) {
            return;
        }

        const cfg = (typeof getVoiceConfig === 'function' && getVoiceConfig()) || {};
        const docLang = (document.documentElement.lang || navigator.language || '').split(/[-_]/)[0].toLowerCase();

        activeVoiceNoteKey = note.clientid;
        activeVoiceState = 'recording';

        loadVoiceHubRecorder().then((RecorderModule) => {
            if (activeVoiceNoteKey !== note.clientid) {
                return false;
            }

            const recorder = RecorderModule.createRecorder({
                maxDuration: cfg.maxDuration || 60,
                maxBytes: cfg.maxBytes || 0,
                language: docLang,
                contextid: cfg.contextid || 0,
                silenceTimeout: VOICE_SILENCE_TIMEOUT,
                onStart: () => {
                    if (activeVoiceNoteKey !== note.clientid) {
                        return;
                    }
                    activeVoiceState = 'recording';
                    setButtonState(voiceBtn, 'recording');
                    const strings = getStrings() || {};
                    announceStatus(strings.voicelisteninglabel || 'Listening...');
                },
                onTranscribing: () => {
                    if (activeVoiceNoteKey !== note.clientid) {
                        return;
                    }
                    activeVoiceState = 'transcribing';
                    setButtonState(voiceBtn, 'transcribing');
                    const strings = getStrings() || {};
                    announceStatus(strings.voicetranscribinglabel || 'Transcribing...');
                },
                onResult: (result) => {
                    if (activeVoiceNoteKey !== note.clientid) {
                        return;
                    }
                    const transcript = String((result && result.text) || '').trim();
                    if (transcript) {
                        const currentEl = getNoteElementByKey(note.clientid) || noteEl;
                        const currentTextarea = currentEl ? currentEl.querySelector(SELECTORS.textarea) : textarea;
                        if (currentTextarea) {
                            const existing = currentTextarea.value.trim();
                            currentTextarea.value = existing ? `${existing} ${transcript}` : transcript;
                            currentTextarea.dispatchEvent(new Event('input', {bubbles: true}));
                        }
                    }
                },
                onError: (err) => {
                    if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
                        const strings = getStrings() || {};
                        const permissionDeniedMsg = strings.voicepermissiondenied
                            || 'Microphone access was denied. Please allow microphone permissions '
                            + 'in your browser to use voice dictation.';
                        Notification.addNotification({
                            message: permissionDeniedMsg,
                            type: 'warning',
                        });
                    } else if (err) {
                        const currentEl = getNoteElementByKey(note.clientid) || noteEl;
                        const errorMessage = err.message || (err.error && err.error.message) || '';
                        if (showNoteError && currentEl && errorMessage) {
                            showNoteError(currentEl, errorMessage);
                        } else {
                            Notification.exception(err);
                        }
                    }
                },
                onEnd: () => {
                    if (activeRecorder === recorder) {
                        activeRecorder = null;
                    }
                    if (activeVoiceNoteKey === note.clientid) {
                        resetActiveUi(true);
                    }
                },
            });

            activeRecorder = recorder;
            return recorder.start();
        }).catch((err) => {
            if (activeVoiceNoteKey === note.clientid) {
                resetActiveUi(false);
            }
            Notification.exception(err);
        });
    };

    const start = (note, noteEl) => {
        const mode = getMode();
        if (mode === 'voicehub') {
            startVoiceHubRecording(note, noteEl);
        } else if (mode === 'browser') {
            startBrowserRecognition(note, noteEl);
        }
    };

    const toggle = (note, noteEl) => {
        if (activeVoiceNoteKey === note.clientid) {
            if (activeVoiceState === 'transcribing') {
                return;
            }
            if (activeRecorder && activeRecorder.getState() === 'recording') {
                // Stop recording and trigger VoiceHub transcription.
                activeRecorder.stop();
                return;
            }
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

        if (isSupported()) {
            voiceBtn.classList.remove('d-none');
        } else {
            voiceBtn.classList.add('d-none');
        }

        const btnState = activeVoiceNoteKey === note.clientid ? activeVoiceState : 'idle';
        setButtonState(voiceBtn, btnState);
    };

    return {
        isSupported,
        start,
        stop,
        stopIfActive,
        toggle,
        updateButton,
    };
};
