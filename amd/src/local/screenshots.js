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
 * Screenshot rendering, compression, paste upload, preview, and deletion controller for QuickNote.
 *
 * @module      local_quicknote/local/screenshots
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import Repository from 'local_quicknote/repository';
import Lightbox from 'local_quicknote/lightbox';
import Notification from 'core/notification';
import * as Str from 'core/str';
import {SELECTORS} from 'local_quicknote/local/selectors';

/**
 * Read a File object as a raw base64 string (without data URL prefix).
 *
 * @param {File} file Image file.
 * @return {Promise<string>}
 */
const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
        const result = String(reader.result || '');
        const separator = result.indexOf(',');
        resolve(separator === -1 ? result : result.substring(separator + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
});

/**
 * Downscale and compress a pasted image to WebP (or JPEG fallback) using canvas.
 *
 * @param {File} file Original pasted image file.
 * @return {Promise<{data: string, mimetype: string, name: string}>}
 */
const compressImage = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const maxWidth = 1920;
        const maxHeight = 1080;
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = width * ratio;
            height = height * ratio;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let mimeType = 'image/webp';
        let dataUrl = canvas.toDataURL(mimeType, 0.8);

        if (dataUrl.indexOf('data:image/webp') !== 0) {
            mimeType = 'image/jpeg';
            dataUrl = canvas.toDataURL(mimeType, 0.85);
        }

        const separator = dataUrl.indexOf(',');
        const base64 = separator === -1 ? dataUrl : dataUrl.substring(separator + 1);

        const originalName = file.name || 'screenshot';
        let baseName = originalName.substring(0, originalName.lastIndexOf('.')) || originalName;
        if (!baseName) {
            baseName = originalName;
        }
        const newName = baseName + (mimeType === 'image/webp' ? '.webp' : '.jpg');

        resolve({
            data: base64,
            mimetype: mimeType,
            name: newName,
        });
    };

    img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        fileToBase64(file).then((data) => {
            resolve({
                data,
                mimetype: file.type,
                name: file.name || 'screenshot.png',
            });
            return null;
        }).catch(reject);
    };

    img.src = objectUrl;
});

/**
 * Creates a screenshots controller bound to QuickNote callbacks.
 *
 * @param {Object} options Controller dependencies.
 * @param {Function} options.getConfig Returns {enableScreenshots, maxFiles, maxBytes}.
 * @param {Function} options.getStrings Returns the current strings map.
 * @param {Function} options.getNoteByKey Resolves a note object by clientid.
 * @param {Function} options.getNoteElementByKey Resolves a note DOM element by clientid.
 * @param {Function} options.clearPendingSave Clears any pending autosave timer for a note key.
 * @param {Function} options.ensureSaved Ensures the note is persisted and has a server id.
 * @param {Function} options.setNoteStatus Updates the status text for a note element.
 * @param {Function} options.showNoteError Displays an inline error alert on a note element.
 * @return {Object} Controller API.
 */
export const createScreenshotsController = ({
    getConfig,
    getStrings,
    getNoteByKey,
    getNoteElementByKey,
    clearPendingSave,
    ensureSaved,
    setNoteStatus,
    showNoteError,
}) => {
    const render = (noteEl, note) => {
        const container = noteEl.querySelector(SELECTORS.screenshots);
        if (!container) {
            return;
        }
        const strings = getStrings() || {};
        container.innerHTML = '';
        (note.screenshots || []).forEach((screenshot) => {
            const figure = document.createElement('figure');
            figure.className = 'local-quicknote__screenshot';

            const link = document.createElement('a');
            link.href = screenshot.url;
            link.target = '_blank';
            link.rel = 'noopener';
            const image = document.createElement('img');
            image.src = screenshot.url;
            image.alt = screenshot.filename;
            image.loading = 'lazy';
            link.appendChild(image);

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'btn btn-sm btn-danger local-quicknote__screenshot-delete';
            remove.setAttribute('data-action', 'delete-screenshot');
            remove.setAttribute('data-fileid', screenshot.id);
            remove.setAttribute('title', strings.deleteimagelabel);
            remove.setAttribute('aria-label', strings.deleteimagelabel);
            remove.innerHTML = '&times;';

            figure.appendChild(link);
            figure.appendChild(remove);
            container.appendChild(figure);
        });
    };

    const upload = (note, file) => {
        const noteEl = getNoteElementByKey(note.clientid);
        const strings = getStrings() || {};
        clearPendingSave(note.clientid);

        return ensureSaved(note).then(() => {
            if (noteEl) {
                setNoteStatus(noteEl, strings.uploadingtext, note.timemodified);
            }
            return compressImage(file);
        }).then((compressed) => Repository.uploadScreenshot({
            noteid: note.id,
            filename: compressed.name,
            mimetype: compressed.mimetype,
            data: compressed.data,
        })).then((screenshot) => {
            note.screenshots = note.screenshots || [];
            note.screenshots.push(screenshot);
            if (noteEl) {
                render(noteEl, note);
                setNoteStatus(noteEl, strings.savedtext, note.timemodified);
            }
            return screenshot;
        }).catch((error) => {
            if (noteEl) {
                setNoteStatus(noteEl, strings.errortext, note.timemodified);
                showNoteError(noteEl, error.message);
            } else {
                Notification.exception(error);
            }
        });
    };

    const removeFile = (note, fileid, noteEl) => {
        Repository.deleteScreenshot(note.id, fileid).then((response) => {
            if (response.deleted) {
                note.screenshots = (note.screenshots || []).filter(
                    (screenshot) => Number(screenshot.id) !== Number(fileid)
                );
                render(noteEl, note);
            }
            return response;
        }).catch(Notification.exception);
    };

    const handlePreviewClick = (e, screenshotLink) => {
        e.preventDefault();
        const container = screenshotLink.closest(SELECTORS.screenshots);
        const allLinks = container
            ? Array.prototype.slice.call(container.querySelectorAll('.local-quicknote__screenshot a'))
            : [screenshotLink];
        const gallery = allLinks.map((link) => {
            const img = link.querySelector('img');
            return {src: link.href, alt: img ? img.alt : ''};
        });
        const currentIndex = allLinks.indexOf(screenshotLink);
        Lightbox.show(gallery, Math.max(0, currentIndex));
    };

    const handleDeleteClick = (deleteScreenshotBtn) => {
        const screenshotNoteEl = deleteScreenshotBtn.closest(SELECTORS.note);
        const screenshotNote = screenshotNoteEl
            ? getNoteByKey(screenshotNoteEl.getAttribute('data-note-key'))
            : null;
        const fileId = Number(deleteScreenshotBtn.getAttribute('data-fileid'));

        if (!screenshotNote || !screenshotNote.id || !fileId) {
            return;
        }

        Str.getStrings([
            {key: 'confirm', component: 'core'},
            {key: 'screenshot:delete', component: 'local_quicknote'},
            {key: 'delete', component: 'core'},
            {key: 'cancel', component: 'core'},
        ]).then((strings) => {
            Notification.confirm(
                strings[0],
                strings[1],
                strings[2],
                strings[3],
                () => {
                    removeFile(screenshotNote, fileId, screenshotNoteEl);
                }
            );
            return true;
        }).catch(Notification.exception);
    };

    const handlePaste = (e) => {
        const config = getConfig() || {};
        if (!config.enableScreenshots) {
            return;
        }
        const textarea = e.target.closest(SELECTORS.textarea);
        if (!textarea || !e.clipboardData || !e.clipboardData.items) {
            return;
        }

        const images = [];
        Array.prototype.forEach.call(e.clipboardData.items, (item) => {
            if (item.kind === 'file' && /^image\/(png|jpeg|webp|gif)$/i.test(item.type)) {
                const file = item.getAsFile();
                if (file) {
                    images.push(file);
                }
            }
        });
        if (!images.length) {
            return;
        }

        e.preventDefault();
        const note = getNoteByKey(textarea.getAttribute('data-note-key'));
        if (!note) {
            return;
        }

        const noteEl = getNoteElementByKey(note.clientid);
        const currentFileCount = note.screenshots ? note.screenshots.length : 0;
        if (config.maxFiles > 0 && currentFileCount + images.length > config.maxFiles) {
            Str.getString('error:maxfiles', 'local_quicknote').then((msg) => {
                if (noteEl) {
                    showNoteError(noteEl, msg);
                }
                return null;
            }).catch(Notification.exception);
            return;
        }

        let tooLarge = false;
        if (config.maxBytes > 0) {
            for (let i = 0; i < images.length; i++) {
                if (images[i].size > config.maxBytes) {
                    tooLarge = true;
                    break;
                }
            }
        }

        if (tooLarge) {
            const sizeStr = (config.maxBytes / 1024 / 1024).toFixed(2) + ' MB';
            Str.getString('error:maxbytes', 'local_quicknote', sizeStr).then((msg) => {
                if (noteEl) {
                    showNoteError(noteEl, msg);
                }
                return null;
            }).catch(Notification.exception);
            return;
        }

        images.reduce((chain, file) => chain.then(() => upload(note, file)), Promise.resolve());
    };

    return {
        render,
        handlePreviewClick,
        handleDeleteClick,
        handlePaste,
    };
};
