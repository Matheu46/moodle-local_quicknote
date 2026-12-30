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
 * Drawer visibility, backdrop, focus management, and Moodle message-drawer coordination for QuickNote.
 *
 * @module      local_quicknote/local/drawer
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import * as PubSub from 'core/pubsub';
import ModalBackdrop from 'core/modal_backdrop';
import Templates from 'core/templates';
import {SELECTORS} from 'local_quicknote/local/selectors';

/**
 * Detect whether the viewport is below the Bootstrap lg breakpoint (992px).
 *
 * @return {boolean}
 */
export const isSmallScreen = () => {
    let width = window.innerWidth;
    if (document.body) {
        const rect = document.body.getBoundingClientRect();
        if (rect && rect.width) {
            width = rect.x + rect.width;
        }
    }
    return width < 992;
};

/**
 * Creates a drawer controller bound to QuickNote callbacks.
 *
 * @param {Object} options Controller dependencies.
 * @param {Function} options.getRoot Returns the QuickNote root element.
 * @param {Function} options.onOpen Called whenever the drawer opens.
 * @param {Function} options.onClose Called whenever the drawer closes.
 * @param {Function} [options.onResizeOpen] Called on debounced window resize while the drawer is open.
 * @return {Object} Controller API.
 */
export const createDrawerController = ({getRoot, onOpen, onClose, onResizeOpen}) => {
    let backdropPromise = null;
    let resizeTimer = null;

    const isOpen = () => {
        const root = getRoot();
        return Boolean(root && root.classList.contains('is-open'));
    };

    const syncDrawerElements = (openState) => {
        const root = getRoot();
        const panel = root ? root.querySelector(SELECTORS.panel) : null;
        const toggleBtn = root ? root.querySelector(SELECTORS.toggle) : null;
        const navbarToggle = document.querySelector(SELECTORS.navbartoggle);

        if (panel) {
            panel.setAttribute('aria-hidden', openState ? 'false' : 'true');
        }
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-expanded', openState ? 'true' : 'false');
        }
        if (navbarToggle) {
            navbarToggle.setAttribute('aria-expanded', openState ? 'true' : 'false');
            navbarToggle.classList.toggle('active', openState);
        }
    };

    const closeMessageDrawer = () => {
        const messageDrawer = document.querySelector('[data-region="right-hand-drawer"]');
        if (!messageDrawer) {
            return;
        }
        const isMessageDrawerOpen = !messageDrawer.classList.contains('hidden') &&
            messageDrawer.getAttribute('aria-hidden') !== 'true';

        if (isMessageDrawerOpen) {
            // Remove data-origin so Moodle's message drawer does not steal focus back to the message toggle button.
            messageDrawer.removeAttribute('data-origin');
            if (PubSub && PubSub.publish) {
                PubSub.publish('message-drawer-hide');
            }
        }
    };

    const focusDrawerToggle = () => {
        const root = getRoot();
        const toggleBtn = root ? root.querySelector(SELECTORS.toggle) : null;
        if (toggleBtn) {
            toggleBtn.focus();
            return;
        }
        const navbarToggle = document.querySelector(SELECTORS.navbartoggle);
        if (navbarToggle) {
            navbarToggle.focus();
        }
    };

    const getBackdrop = () => {
        if (!backdropPromise) {
            backdropPromise = Templates.render('core/modal_backdrop', {})
                .then((html) => new ModalBackdrop(html))
                .then((modalBackdrop) => {
                    const root = getRoot();
                    const panel = root ? root.querySelector(SELECTORS.panel) : null;
                    let drawerZindex = 1025;
                    if (panel) {
                        const parsedZ = parseInt(window.getComputedStyle(panel).zIndex, 10);
                        if (!isNaN(parsedZ) && parsedZ > 0) {
                            drawerZindex = parsedZ;
                        }
                    }
                    modalBackdrop.setZIndex(drawerZindex - 1);

                    const attachment = modalBackdrop.getAttachmentPoint();
                    if (attachment && attachment.length) {
                        attachment.get(0).addEventListener('click', (e) => {
                            e.preventDefault();
                            setOpenState(false, {focusToggle: false});
                        });
                    }
                    return modalBackdrop;
                })
                .catch(() => null);
        }
        return backdropPromise;
    };

    const showBackdrop = () => {
        if (!isSmallScreen()) {
            return;
        }
        getBackdrop().then((backdrop) => {
            if (backdrop) {
                backdrop.show();
                const pageWrapper = document.getElementById('page');
                if (pageWrapper) {
                    pageWrapper.style.overflow = 'hidden';
                }
            }
            return backdrop;
        }).catch(() => {
            // Ignore.
        });
    };

    const hideBackdrop = () => {
        if (!backdropPromise) {
            return;
        }
        backdropPromise.then((backdrop) => {
            if (backdrop && backdrop.isVisible()) {
                backdrop.hide();
            }
            const pageWrapper = document.getElementById('page');
            if (pageWrapper) {
                pageWrapper.style.overflow = '';
            }
            return backdrop;
        }).catch(() => {
            // Ignore.
        });
    };

    const setOpenState = (openState, options = {}) => {
        const root = getRoot();
        if (!root) {
            return;
        }
        const shouldFocusToggle = options.focusToggle !== undefined ? options.focusToggle : true;

        if (openState) {
            root.classList.add('is-open');
        } else {
            root.classList.remove('is-open');
            if (onClose) {
                onClose();
            }
        }

        syncDrawerElements(openState);

        if (openState) {
            closeMessageDrawer();
            showBackdrop();

            if (onOpen) {
                onOpen();
            }

            const panel = root.querySelector(SELECTORS.panel);
            const closeBtn = panel ? panel.querySelector(SELECTORS.close) : null;
            if (closeBtn) {
                closeBtn.focus();
                window.setTimeout(() => {
                    if (isOpen() && panel && !panel.contains(document.activeElement)) {
                        closeBtn.focus();
                    }
                }, 50);
            }
        } else {
            hideBackdrop();

            if (shouldFocusToggle) {
                focusDrawerToggle();
            }
        }
    };

    const open = (options) => setOpenState(true, options);
    const close = (options) => setOpenState(false, options);
    const toggle = () => setOpenState(!isOpen());

    const bindGlobalEvents = () => {
        const navbarToggle = document.querySelector(SELECTORS.navbartoggle);
        if (navbarToggle) {
            navbarToggle.setAttribute('aria-controls', 'local-quicknote-panel');
        }

        document.addEventListener('keyup', (e) => {
            if (e.key === 'Escape' && isOpen()) {
                setOpenState(false);
            }
        });

        document.addEventListener('click', (e) => {
            const navToggle = e.target.closest(SELECTORS.navbartoggle);
            if (navToggle) {
                e.preventDefault();
                toggle();
                return;
            }

            if (isSmallScreen() && isOpen()) {
                // If the click is outside the QuickNote panel, toggle buttons, lightbox and modals, close it.
                if (!e.target.closest(SELECTORS.panel) &&
                    !e.target.closest(SELECTORS.toggle) &&
                    !e.target.closest('[data-action="add-and-open"]') &&
                    !e.target.closest('.local-quicknote__lightbox') &&
                    !e.target.closest('.modal')) {
                    setOpenState(false, {focusToggle: false});
                }
            }
        });

        // Listen to Moodle messaging drawer events to close QuickNote if messages are opened.
        if (PubSub && PubSub.subscribe) {
            PubSub.subscribe('message-drawer-show', () => {
                if (isOpen()) {
                    setOpenState(false, {focusToggle: false});
                }
            });
            PubSub.subscribe('message-drawer-toggle', () => {
                if (isOpen()) {
                    setOpenState(false, {focusToggle: false});
                }
            });
        }

        window.addEventListener('resize', () => {
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                if (isOpen()) {
                    if (onResizeOpen) {
                        onResizeOpen();
                    }

                    if (isSmallScreen()) {
                        showBackdrop();
                    } else {
                        hideBackdrop();
                    }
                }
            }, 150);
        });
    };

    return {
        isOpen,
        open,
        close,
        toggle,
        setOpenState,
        bindGlobalEvents,
    };
};
