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
 * Text selection highlight button and same-origin H5P iframe integration for QuickNote.
 *
 * @module      local_quicknote/local/highlight
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {
    SELECTORS,
    MIN_SELECTION_LENGTH,
    HIGHLIGHT_BUTTON_CLASS,
    H5P_IFRAME_SELECTOR,
} from 'local_quicknote/local/selectors';
import {normaliseSelectionText} from 'local_quicknote/local/url';

/**
 * Extract a valid text selection outside the QuickNote UI and form controls.
 *
 * @param {Window} [targetWindow] Window context to inspect (defaults to current window).
 * @return {{text: string, rect: DOMRect}|null}
 */
const getValidSelection = (targetWindow) => {
    const win = targetWindow || window;

    try {
        const selection = win.getSelection();
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
            return null;
        }

        const text = normaliseSelectionText(selection.toString());
        if (text.length <= MIN_SELECTION_LENGTH) {
            return null;
        }

        const range = selection.getRangeAt(0);
        let container = range.commonAncestorContainer;

        if (container && container.nodeType === Node.TEXT_NODE) {
            container = container.parentNode;
        }

        if (!container || container.closest(SELECTORS.root)) {
            return null;
        }

        if (container.closest('input, textarea, button')) {
            return null;
        }

        return {
            text,
            rect: range.getBoundingClientRect(),
        };
    } catch (e) {
        return null;
    }
};

/**
 * Create the floating highlight action button and manage its visibility and selection state.
 *
 * @param {string} label Accessible aria-label for the button.
 * @return {Object} Button controller.
 */
const createHighlightButtonController = (label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = HIGHLIGHT_BUTTON_CLASS;
    button.setAttribute('aria-label', label || '+');
    button.textContent = '+';
    button.setAttribute('hidden', 'hidden');
    document.body.appendChild(button);

    let selectionText = '';
    let activeSelectionWindow = null;

    const hide = (clearSelection) => {
        button.setAttribute('hidden', 'hidden');
        selectionText = '';

        if (clearSelection) {
            try {
                window.getSelection().removeAllRanges();
            } catch (e) {
                // Ignore — selection API may not be available.
            }
            if (activeSelectionWindow && activeSelectionWindow !== window) {
                try {
                    activeSelectionWindow.getSelection().removeAllRanges();
                } catch (e) {
                    // Ignore.
                }
            }
        }
        activeSelectionWindow = null;
    };

    const show = (rect, text, offset, win) => {
        const posOffset = offset || {top: 0, left: 0};
        const buttonWidth = 40;
        const buttonHeight = 40;
        const spacing = 10;
        let top = (rect.top + posOffset.top) - buttonHeight - spacing;
        let left = (rect.left + posOffset.left) + (rect.width / 2) - (buttonWidth / 2);
        const maxLeft = Math.max(spacing, window.innerWidth - buttonWidth - spacing);

        if (top < spacing) {
            top = (rect.bottom + posOffset.top) + spacing;
        }

        left = Math.max(spacing, Math.min(left, maxLeft));

        selectionText = text;
        activeSelectionWindow = win || window;
        button.style.top = top + 'px';
        button.style.left = left + 'px';
        button.removeAttribute('hidden');
    };

    const getSelectionText = () => selectionText;

    return {
        button,
        show,
        hide,
        getSelectionText,
    };
};

/**
 * Watch for same-origin H5P iframes and attach text selection listeners to them.
 *
 * @param {Object} buttonController Highlight button controller.
 * @param {Function} getRoot Returns the QuickNote root element.
 */
const watchSameOriginIframes = (buttonController, getRoot) => {
    const processIframe = (iframe) => {
        if (iframe.dataset.quicknoteBound) {
            return;
        }
        iframe.dataset.quicknoteBound = 'true';

        const attachListener = () => {
            try {
                const innerDoc = iframe.contentDocument;
                const innerWin = iframe.contentWindow;

                if (!innerDoc || !innerWin) {
                    return;
                }
                if (innerDoc._quicknoteBound) {
                    return;
                }
                innerDoc._quicknoteBound = true;

                innerDoc.addEventListener('mouseup', (e) => {
                    if (e.target.closest('.' + HIGHLIGHT_BUTTON_CLASS)) {
                        return;
                    }
                    window.setTimeout(() => {
                        const result = getValidSelection(innerWin);
                        if (result && result.rect && result.rect.width) {
                            const iframeRect = iframe.getBoundingClientRect();
                            buttonController.show(result.rect, result.text, {
                                top: iframeRect.top,
                                left: iframeRect.left,
                            }, innerWin);
                        } else {
                            buttonController.hide(false);
                        }
                    }, 10);
                }, true);
            } catch (e) {
                // Cross-origin boundaries may prevent attachment.
            }
        };

        // Attempt to bind immediately if already loaded.
        if (iframe.contentDocument && iframe.contentDocument.readyState === 'complete') {
            attachListener();
        }

        iframe.addEventListener('load', attachListener);

        // Repeated polling for a short duration to ensure attachment after doc.open() / doc.write().
        let attempts = 10;
        const interval = window.setInterval(() => {
            attachListener();
            attempts--;
            if (attempts <= 0) {
                window.clearInterval(interval);
            }
        }, 500);
    };

    const scanNodeForIframes = (node) => {
        if (!node || node.nodeType !== Node.ELEMENT_NODE) {
            return;
        }
        const rootEl = getRoot();
        if (rootEl && (node === rootEl || rootEl.contains(node))) {
            return;
        }
        if (node.matches && node.matches(H5P_IFRAME_SELECTOR)) {
            processIframe(node);
            return;
        }
        if (node.firstElementChild) {
            node.querySelectorAll(H5P_IFRAME_SELECTOR).forEach(processIframe);
        }
    };

    // Initial scan.
    document.querySelectorAll(H5P_IFRAME_SELECTOR).forEach(processIframe);

    // Watch for dynamically added iframes by inspecting only added element nodes.
    const observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
            const addedNodes = mutations[i].addedNodes;
            for (let j = 0; j < addedNodes.length; j++) {
                scanNodeForIframes(addedNodes[j]);
            }
        }
    });

    observer.observe(document.body, {childList: true, subtree: true});
};

/**
 * Initialise text selection highlight handling on the main course/dashboard page.
 *
 * @param {Object} options Highlight options.
 * @param {string} options.highlightLabel Accessible label for the highlight button.
 * @param {Function} options.getRoot Returns the QuickNote root element.
 * @param {Function} options.onHighlight Callback invoked with the selected text.
 */
export const initHighlight = ({highlightLabel, getRoot, onHighlight}) => {
    const buttonController = createHighlightButtonController(highlightLabel);

    buttonController.button.addEventListener('mousedown', (e) => {
        e.preventDefault();
    });

    buttonController.button.addEventListener('click', () => {
        const text = buttonController.getSelectionText();
        buttonController.hide(true);

        if (text) {
            onHighlight(text);
        }
    });

    // Handle text selection highlight on mouseup.
    document.addEventListener('mouseup', (e) => {
        if (e.target.closest('.' + HIGHLIGHT_BUTTON_CLASS)) {
            return;
        }
        const result = getValidSelection();
        if (result && result.rect && result.rect.width) {
            buttonController.show(result.rect, result.text);
        } else {
            buttonController.hide(false);
        }
    });

    // Listen for highlight messages triggered inside iframes.
    window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) {
            return;
        }
        if (event.data && event.data.app === 'quicknote' && event.data.action === 'iframe_highlight') {
            const text = event.data.text;
            if (text && text.length > MIN_SELECTION_LENGTH) {
                onHighlight(text);
            }
        }
    });

    watchSameOriginIframes(buttonController, getRoot);
};

/**
 * Initialise text selection highlight forwarding inside embedded iframes (e.g., H5P Core embed.php).
 *
 * @param {Object} config Iframe configuration ({highlightlabel}).
 */
export const initIframe = (config) => {
    const label = (config && config.highlightlabel) || '+';
    const buttonController = createHighlightButtonController(label);

    const handleMouseUp = (e, win) => {
        if (e.target.closest('.' + HIGHLIGHT_BUTTON_CLASS)) {
            return;
        }

        window.setTimeout(() => {
            const result = getValidSelection(win);

            if (result && result.rect && result.rect.width) {
                buttonController.show(result.rect, result.text);
            } else {
                buttonController.hide(false);
            }
        }, 10);
    };

    // Listen on the current iframe context (e.g., embed.php).
    document.addEventListener('mouseup', (e) => {
        handleMouseUp(e, window);
    }, true);

    // Attempt to locate an inner iframe (e.g., H5P) and attach the listener.
    const attachToInnerIframe = (attempts) => {
        if (attempts <= 0) {
            return;
        }

        const h5pIframe = document.querySelector('.h5p-iframe');
        if (h5pIframe) {
            const bindInner = () => {
                try {
                    const innerWin = h5pIframe.contentWindow;
                    const innerDoc = h5pIframe.contentDocument;

                    if (innerDoc) {
                        innerDoc.addEventListener('mouseup', (e) => {
                            handleMouseUp(e, innerWin);
                        }, true);
                    }
                } catch (err) {
                    // Cross-origin boundaries may prevent attachment.
                }
            };

            if (h5pIframe.contentDocument && h5pIframe.contentDocument.readyState === 'complete') {
                bindInner();
            } else {
                h5pIframe.addEventListener('load', bindInner);
            }
        } else {
            window.setTimeout(() => {
                attachToInnerIframe(attempts - 1);
            }, 500);
        }
    };

    // Retry for up to 5 seconds (10 attempts * 500ms).
    attachToInnerIframe(10);

    buttonController.button.addEventListener('mousedown', (e) => {
        e.preventDefault();
    });
    buttonController.button.addEventListener('click', () => {
        const text = buttonController.getSelectionText();
        buttonController.hide(true);

        if (text) {
            window.parent.postMessage({
                app: 'quicknote',
                action: 'iframe_highlight',
                text,
            }, window.location.origin);
        }
    });
};
