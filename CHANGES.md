# Moodle plugin: local_quicknote

## v0.15.2 (2026-12-28)

- **Performance Optimizations**:
  - Eliminated N+1 screenshot queries in the Notes Center (`view.php`) by filtering out empty notes and batch-loading attachments via `screenshot_manager::get_for_notes()`.
  - Improved sidebar search and rendering in `amd/src/notes.js`:
    - Stopped tearing down and recreating the entire note list DOM on each keystroke by switching `handleSearchInput()` to `applyFilter()` and keeping note elements hidden during empty search results.
    - Removed the duplicate `keyup` listener on the search input.
    - Batched and cached timestamp formatting (`UserDate.get()`) via `preloadNoteDates()` and `formattedDateCache` instead of issuing one call per note.
    - Scoped the iframe `MutationObserver` (`watchSameOriginIframes()`) to inspect only newly added element nodes outside `#local-quicknote-root`, avoiding repeated full-document `querySelectorAll()` scans.
  - Optimized user screenshot quota calculation in `screenshot_manager::create()` to join `{local_quicknote_notes}` and filter by `component`, `filearea`, `contextid`, and `filename <> '.'`, leveraging the composite `{files}` index.
  - Reduced per-page hook overhead in `classes/hooks.php` by reusing `$PAGE->course`, caching the disk version from `version.php` in a static property, and deferring `plugin_needs_upgrading()` until after page context eligibility checks.
  - Optimized bulk screenshot deletion and course deletion migration:
    - Refactored `screenshot_manager::delete_for_select()` to query only `DISTINCT itemid` records that actually have stored files before calling `delete_area_files()`, avoiding N+1 calls on notes without screenshots.
    - Updated `observers::course_deleted()` (when `preserve_on_course_delete` is enabled) to stream only `id` and `pagetitle` via `get_recordset()`.
- **Tests**:
  - Expanded `tests/observers_test.php` to verify preservation of `content`/`quote`, multiple notes and `pagetitle` edge cases (empty and already-prefixed titles), screenshot isolation across courses, and absence of N+1 queries in `delete_for_select()`.
- **Packaging & Documentation**:
  - Added `composer.json` for Moodle plugin metadata/tooling.
  - Updated `README.md` with Moodle compatibility details and refined feature descriptions.
  - Improved tag ref validation and bumped `camp-tools` to `v0.2.103` in `.github/workflows/camp-release.yml`.

## v0.15.1 (2026-11-26)

- **Language & Terminology Standardization**:
  - Unified duplicate "QuickNote usage" strings (report:courseusage and report:notesusage) into a single report:usage language string used across both the course usage report and the Report Builder datasource.
  - Standardized UI terminology on drawer (replacing legacy panel and notes icon references in settings and toggle labels).
  - Aligned English language strings with Moodle sentence case and UI conventions (Enable on Dashboard, Enable on Site home, General notes, notes center, Use QuickNote, Search my notes...).

## v0.15.0 (2026-11-23)

- **Voice Dictation (Speech-to-Text)**:
  - Added native speech recognition support allowing learners to dictate notes hands-free using their browser's Web Speech API.
  - Added microphone toggle button inside the note textarea with animated recording indicators.
  - Added accessible live screen reader announcements (`aria-live`) for dictation status (listening, ended, error/permission denied).
  - Added administrative setting `enable_voice_dictation` to toggle voice dictation site-wide.
- **Report Builder & Teacher Usage Reports**:
  - Implemented custom Moodle Report Builder datasource (`local_quicknote\reportbuilder\datasource\notes`) with `note` entity columns (note ID, scope, page title, URL, boolean quotation indicator `hasquote`, author identity, timestamps, and screenshot counters), filters, and conditions.
  - Protected student privacy by design: private note content and quotation text are never exposed in reports.
  - Added course usage report (`course_usage.php`) accessible by instructors from the course secondary navigation menu, displaying aggregated note metrics and canonical page locations securely resolved against core course activities (supporting modules, forum topics, book chapters, lesson pages, and wiki pages).
  - Added capability `local/quicknote:viewreport` for teachers and managers.
  - Added composite database indexes on `{local_quicknote_notes}` (`userid, courseid` and `courseid, timecreated`) for fast query execution on large datasets.
  - Added administrative setting `enable_reportbuilder` to control Report Builder datasource availability via `is_available()`.
- **Course & Module Settings Management with Caching**:
  - Implemented dedicated settings service (`local_quicknote\local\course_settings`) with Moodle Universal Cache (MUC) application cache (`local_quicknote/course_settings`), eliminating redundant database queries on page loads.
  - Updated module settings options to use standard core language strings (`enabled`, `disabled`, `default`), clarifying that disabling QuickNote applies to all users in that activity.
  - Tied cache invalidation to course and module settings form submissions, course restores, and deletions.
- **Navigation & Navbar Integration**:
  - Added administrative option (`position` setting) to display the QuickNote toggle button directly in Moodle's top navigation bar (`navbar_toggle.mustache`) as an alternative to the floating action button (FAB).
  - Added responsive modal backdrop for the sidebar drawer on small screens, automatically closing the panel on outside clicks or when Moodle's messaging drawer opens.
  - Improved panel z-index handling and focus management on mobile devices.
- **Data Retention & Lifelong Note Preservation**:
  - Added administrative retention settings (`keep_notes_on_unenroll` and `keep_notes_on_course_delete`) allowing institutions to preserve student notes when a user is unenrolled or when a course is deleted.
  - Automatically migrates preserved notes and screenshots to General Notes (`courseid = SITEID`) and clears course-specific URLs, ensuring learners retain access to their study materials throughout their academic journey.
- **Security, Performance & MDL Shield Audit Hardening**:
  - *Performance:* Replaced expensive full-site `moodle_needs_upgrading()` check on page renders with a lightweight cached version check.
  - *Orphaned Notes Access:* Ensured users can always view and delete their own notes and screenshots from the Notes Center, even if unenrolled or if QuickNote has been disabled in the course.
  - *Storage Quotas & Content Limits:* Introduced user screenshot storage quota (`local_quicknote/user_storage_quota`, default 50 MB) and enforced 20,000-character note content limits to mitigate resource exhaustion and denial of service.
  - *Assessment Integrity:* Automatically excluded the QuickNote drawer from secure exam window layouts (`secure` layout) and quiz attempts (`mod-quiz-attempt`) via a new configurable page type pattern setting (`disabled_pagetypes`).
  - *Template Escaping:* Fixed double-escaping (`&amp;amp;`) for `format_string()` outputs in Notes Center filter dropdown and card headers by rendering safe strings with triple mustache tags `{{{ }}}`.
  - *Privacy API Compliance:* Cleaned up dead branches and unsupported `courseid = 0` queries in `provider.php`, fully aligning General Notes with the front page course context (`SITEID`) and adding unit tests.
  - *External Services Cleanliness:* Removed unused `$services` definition in `db/services.php`, keeping the admin web services interface clean and free of false scanner warnings.

## v0.14.1 (2026-11-11)

- **Security & Authorization Hardening**:
  - Fixed authorization gap where site-level notes (`courseid == SITEID`, such as on the Dashboard or Front page) bypassed role capabilities and allowed unauthenticated guests to store and read notes/screenshots anonymously.
  - Added strict `isguestuser()` rejection in `util::validate_note_access()`, `view.php`, and `pluginfile.php`.
  - Added the `user => CAP_ALLOW` archetype to `local/quicknote:use` and `local/quicknote:uploadscreenshot` in `db/access.php` with `CONTEXT_SYSTEM` level, ensuring authenticated users retain dashboard note access while allowing administrators to restrict access via role permissions.
  - Enforced `require_capability('local/quicknote:use')` and `require_capability('local/quicknote:uploadscreenshot')` checks on site-level notes in `util::validate_note_access()`, `hooks.php`, and `view.php`.
  - Added an upgrade step to refresh plugin capabilities via `update_capabilities('local_quicknote')` on existing installations.
- **Data Integrity in Enrolment Observer**:
  - Fixed premature deletion of course notes and screenshots in `observers::user_enrolment_deleted()`: the observer now checks `$event->other['userenrolment']['lastenrol']` (with defensive fallback to `is_enrolled()`) before deleting records, preventing irreversible deletion of notes when a student has multiple enrolment methods in a course (e.g., manual + self or cohort sync) and only one method is removed.
- **Backup & Restore Course Setting Preservation**:
  - Fixed functional regression where duplicating, importing, or restoring a course that had no explicit QuickNote setting silently disabled the plugin in the restored course.
  - Updated `backup_local_quicknote_plugin` to export `null` (restored as `$@NULL@$`) instead of an empty string `''` when no course setting is defined.
  - Updated `restore_local_quicknote_plugin` to initialize `enabled = null` and ignore empty strings, preventing the database driver from converting `''` into `0` and preserving the three-state model (inheriting the site-level `default_enabled`).
  - Fixed restore behavior when only module settings exist, ensuring course-level `enabled` remains `null` rather than hardcoding `enabled = 1`.
- **Course & Module Settings Persistence in Hooks**:
  - Fixed issue where QuickNote settings chosen during course creation were silently dropped: `hooks::course_edit_submission()` now reads `$data->id` and `$data->local_quicknote_enabled` directly from `\core_course\hook\after_form_submission::get_data()` rather than relying on raw request parameters (`optional_param('id')`, which is `0` when creating a new course).
  - Updated `hooks::course_edit_form()` to retrieve the course ID via `$hook->formwrapper->get_course()`.
  - Updated `local_quicknote_coursemodule_standard_elements()` and `local_quicknote_coursemodule_edit_post_actions()` to use `$formwrapper->get_coursemodule()` and handle `$data->coursemodule`, enabling settings to be persisted on newly created modules as well as existing ones.
- **Privacy API Compliance**:
  - Corrected language string key for `core_files` subsystem metadata in `lang/en/local_quicknote.php`: renamed `privacy:metadata:local_quicknote_notes:core_files` to `privacy:metadata:core_files` to match `provider::get_metadata()`, resolving missing-string placeholder in Moodle's Plugin Privacy Registry and data-export requests.
- **Export Formatting & URL Encoding Hardening**:
  - Fixed HTML artifacts in Markdown export (`exporter::export_to_md()`): raw text is now exported directly without running through `format_text(..., FORMAT_PLAIN)`, eliminating unwanted `<br />`, `&amp;`, `&lt;`, and `&nbsp;` entities in downloaded `.md` files.
  - Fixed duplicated line breaks in PDF export (`exporter::export_to_pdf()`): removed redundant `nl2br()` on content that had already been processed by `format_text()`.
  - Fixed export links encoding in Notes Center (`view.php` and `view.mustache`): export URLs are now constructed with `moodle_url::out(false)`, properly URL-encoding search terms with special characters (such as `&`, `#`, `+`) and preventing query string corruption.
- **Mobile App Architecture & String Escaping**:
  - Fixed JavaScript syntax breakage in Moodle Mobile App: replaced raw string interpolation (`str_replace` of `%%DELETE_CONFIRM%%`) with structured data in `otherdata` (`deleteconfirm`), preventing syntax errors in language packs with apostrophes (such as French, Italian, or Portuguese) and eliminating script injection risks.
  - Registered `note:delete_confirm` in `db/mobile.php` language strings.
- **Accessibility & Internationalization (a11y/i18n)**:
  - Eliminated hardcoded `'Close'` label on dynamic error alert close button in `amd/src/notes.js`: the close button now consumes the localized `closelabel` from `state.strings` passed via `data-closelabel` on `#local-quicknote-root`.
  - Mapped missing `closelabel`, `deleteimagelabel`, and `uploadingtext` attributes into `state.strings`.
  - Recompiled AMD modules with Moodle Grunt.
- **Upgrade Self-Containment & Codebase Cleanliness**:
  - Isolated the historical `pagehash` backfill hashing logic in `db/upgradelib.php` (`local_quicknote_upgrade_calculate_page_hash()`) instead of calling the live class `\local_quicknote\util::calculate_page_hash()` during upgrade step `2026101801`, ensuring long-term upgrade stability and preventing regressions if runtime plugin classes change in future releases.
  - Removed unused boilerplate scaffold function `local_quicknote_helper_function()` from `db/upgradelib.php`.
  - Removed obsolete empty scaffold file `db/install.php`.

## v0.14.0 (2026-10-23)

- **Accessibility & RTL Language Support (Fixes #43)**:
  - Fixed keyboard navigation accessibility hazard: closed sidebar panel now uses `visibility: hidden` (with delayed transition), ensuring that hidden drawer elements (such as note deletion buttons) cannot receive keyboard focus via `Tab` or trigger unexpected actions when the drawer is closed.
  - Fixed RTL layout bug: added explicit RTL rules (`[dir="rtl"]` / `.dir-rtl`) for Moodle RTLCSS compatibility, ensuring the drawer slides offscreen to the left instead of appearing stuck in the middle of the screen on Arabic, Hebrew, or other right-to-left languages.
- **UI/UX & Quotations**:
  - Implemented collapsible long quotations ("More" / "Less" toggle) in both the sidebar drawer and Notes Center, preventing oversized quotes from dominating the screen.
  - Standardized the "View in text" link presentation in Notes Center across notes with and without quotations, using consistent icon indicator (`fa-external-link`), `rem`-based typography, and removing Bootstrap's blockquote em-dash prefix.
  - Added source page title (`pagetitle`) persistence and normalization: displays the page title as a subtitle in Notes Center cards, uses it as the clickable location label in the sidebar (with fallback to URL for legacy notes), and includes it in search filters.
- **URL Normalization & Domain Migration Resilience (`pagehash`)**:
  - Canonicalized saved note and quote URLs by stripping volatile session parameters (`sesskey`, `_qf__*`, drawer flags) and sorting query parameters deterministically.
  - Added `pagehash` (`SHA-256` of the installation-independent canonical path + query) with a composite database index (`userid, pagehash`) and automatic upgrade backfilling for existing notes.
  - Automatically rebased stored note and quote URLs to the current `$CFG->wwwroot` on save and render/export so links remain unbroken after Moodle domain, protocol, or subdirectory migrations.

## v0.13.0 (2026-10-13)

- **Bulk Actions & Selection**:
  - Implemented `Shift + Click` range selection in the Notes Center, allowing users to rapidly select or deselect multiple contiguous note cards.
- **Data Safety & Consistency**:
  - Added a confirmation modal when deleting screenshots from within the sidebar (`notes.js`), aligning the UX with the Notes Center and preventing irreversible accidental deletions.
- **UI/UX & Fast Note Creation**:
  - Introduced a bookmark-style "Speed Dial" tab above the main floating button (visible on hover) to create notes with a single click.
  - Relocated the "Add note" primary action in the sidebar to the bottom footer, reducing cursor travel distance (Fitts's Law) and preventing accidental clicks.
  - Added a global keyboard shortcut (`Alt + Q` or `Alt + Shift + Q`) to instantly open the sidebar and focus on a new note, explicitly ignoring inputs to avoid conflicts.
  - Added tooltip hints and accessibility attributes (`aria-keyshortcuts`) communicating the shortcut to users.

## v0.12.0 (2026-09-28)

- **Bulk Actions in Notes Center**:
  - Added multi-select capabilities with individual card checkboxes and "Select all" / "Deselect all" controls.
  - Implemented an atomic bulk deletion external API (`delete_notes`) with a confirmation modal and automatic screenshot cleanup.
  - Added support for bulk exporting selected notes to PDF and Markdown.
  - Maintained selection state across AJAX pagination and searches using a JavaScript `Set`.
  - Added a responsive bulk actions toolbar with selected items count and mobile-optimized layout.
- **General Notes (Dashboard & Front Page)**:
  - Added support for creating and viewing general notes on the Dashboard (`/my/`) and Front Page (`courseid = 0`).
  - Added an administrative setting (`enable_dashboard` and `enable_frontpage`) to control QuickNote availability on the Dashboard and Front page.
  - Refactored note access validation (`util::validate_note_access`) to handle system context and courses consistently.
  - Added "General notes" option in Notes Center filters and export routines.
- **UI/UX & Theming**:
  - Dynamically adjusted the floating toggle button's vertical position when Moodle's sticky footer is active (`.hasstickyfooter`), preventing it from overlapping bottom action bars.
  - Modernized sidebar and note component styles with standard Bootstrap 5 CSS variables (`--bs-body-bg`, `--bs-border-color`, `--bs-tertiary-bg`, etc.) for consistent theming and dark mode support.
- **Performance & Lazy Loading**:
  - Implemented lazy loading for the sidebar: user notes are now fetched via AJAX only when the drawer is first opened, speeding up initial page loads.
  - Added loading indicator state with draft preservation and auto-focus restoration upon fetch completion.
- **Text Highlighting in Same-Origin Iframes (H5P)**:
  - Added support for detecting text selections and triggering highlight notes inside same-origin iframes, particularly for `mod_hvp` (H5P) activities.
  - Implemented a `MutationObserver` to watch and attach listeners dynamically to newly injected iframes.
  - Added smart button offset positioning relative to the iframe window and viewport.
- **Security & URL Validation**:
  - Introduced `util::clean_url()` to strictly sanitize and validate note URLs, blocking dangerous URI schemes (e.g. `javascript:`, `data:`).
  - Improved handling for complex URLs with multiple hash fragments (common in interactive modules and SPAs).
  - Applied URL sanitization across note saving (`save_note`), PDF/Markdown exports (`exporter`), and Notes Center rendering.
- **Moodle 5.x Modernization & Code Cleanup**:
  - Removed legacy callback `local_quicknote_before_standard_top_of_body_html` in favor of the Moodle 4.4+ / 5.x Hooks API (`before_standard_top_of_body_html_generation`).
  - Removed deprecated `\core\event\course_updated` observer and simplified form hooks to use direct `$hook->mform` property access.
  - Replaced legacy Bootstrap 4 accessibility class `sr-only` with Bootstrap 5 `visually-hidden`.
  - Updated theme styles to use native `--bs-primary` CSS variables, removing obsolete Bootstrap 4 fallbacks.

## 0.11.0 (2026-09-12)
*Screenshot functionality co-authored and ported with contributions by Andreas Giesen (@108design).*

- **Screenshots & Lightbox Gallery**:
  - Added support for pasting screenshots directly into notes from the clipboard (`Ctrl+V` / `Cmd+V`).
  - Implemented client-side automatic image compression (`compressImage`) to optimize file dimensions (up to 1920x1080) and convert to WebP (with JPEG fallback) prior to upload.
  - Built an accessible Lightbox gallery module with previous/next navigation, keyboard arrow controls, image download, and mobile-friendly touch targets.
  - Created external APIs (`upload_screenshot`, `delete_screenshot`) with private pluginfile serving and automatic file cleanup on note deletion.
  - Added administrative settings to enable/disable screenshot attachments globally, configure maximum allowed upload size (`max_bytes`), and limit maximum screenshots per note (`max_files_per_note`).
  - Added the `local/quicknote:uploadscreenshot` capability (`CONTEXT_COURSE`) for granular role-based access control.
- **UI/UX & Accessibility**:
  - Replaced custom sidebar close button with Bootstrap's native `btn-close` and added padding (`p-2`) to expand the touch and click target area for improved WCAG accessibility.
  - Added a search icon inside the sidebar search input that dynamically toggles with the clear search button when typing.
  - Simplified search button markup in the Notes Center (`view.mustache`), removing the legacy `input-group-append` wrapper and converting it to a concise icon-only button.
- **Style & Modernization**:
  - Replaced deprecated Bootstrap 4 utility classes in the Notes Center template (`view.mustache`) with standard Bootstrap 5 classes (`form-select`, `fw-bold`, `text-end`, `me-*`, `border-start`, `ps-*`, `fst-italic`).

## 0.10.0 (2026-08-30)
*Major contributions and features in this release were ported from a downstream fork by Andreas Giesen (@108design).*

- **Permissions & Security**:
  - Implemented the `local/quicknote:use` system capability for granular access control, replacing hardcoded enrollment checks.
- **UI/UX & Accessibility**:
  - Implemented SPA-like asynchronous live search with debounce in the Notes Center for a faster, smoother experience.
  - Added auto-growing textareas in the sidebar that dynamically adjust their height based on content.
  - Redesigned Notes Center cards by replacing title badges with Bootstrap card headers and footers for clearer visual separation.
  - Enabled direct note deletion from within the Notes Center.
  - Significantly improved screen reader accessibility (A11y) with reliable `aria-live` announcements for live search results and native CSS visibility handling for the sidebar drawer.
- **Core & Architecture**:
  - Extracted AJAX operations into a dedicated `repository.js` pattern for improved JS maintainability.
  - Refactored PDF and Markdown export functionality into a dedicated `exporter` class with improved memory efficiency using `get_recordset_sql`.
  - Added comprehensive unit tests for the new exporter class.

## 0.9.2 (2026-08-15)
- **UI/UX**:
  - Implemented a "clear search" button in the search input (Sidebar and Notes Center).

## 0.9.1 (2026-08-11)
- **Core & Architecture**:
  - Refactored course settings storage to use a dedicated database table for improved data management.
  - Implemented access checks in external API methods (`get_notes`, `save_note`, `delete_note`) to ensure QuickNote is not only disable in the UI.
  - Removed the default value for the `url` field in `install.xml` to enforce strict required input.
  - Improved data cleanup by removing associated notes of non-enrolled users.
- **Bug Fixes**:
  - Fixed class existence check for the `course_updated` event to use the correct namespace.
- **Testing & CI**:
  - Added unit tests for external library API, privacy provider, and disabled course scenarios.
  - Expanded CI matrix to support PHP 8.1/8.3, updated PostgreSQL and MariaDB versions, and added new Moodle branch targets.
- **Documentation**:
  - Updated README to clarify data access, UI visibility, and provide backup/restore information.

## 0.9.0 (2026-08-05)
- **Security & Vulnerability Fixes**:
  - Fixed HTML escaping in the sidebar to prevent Cross-Site Scripting (XSS) vulnerabilities.
  - Added strict origin checks for cross-window iframe highlight messages.
  - Sanitized URLs and fixed HTML output during PDF and Markdown note exports.
  - Limited the maximum length of note content and quotes to prevent excessive data storage (DoS prevention).
  - Enhanced URL handling across notes functionality.
- **Modernization & Compatibility**:
  - Dropped support for Moodle 4.1 and older. The plugin now requires Moodle 4.2+.
  - Refactored external API classes to use the modern `core_external` namespace structure.
  - Added compatibility checks for Moodle 4.4+ Hooks API in the `course_updated` event handler.
- **Stability & Cleanup**:
  - Added `course_deleted` event handler to properly clean up orphaned notes when a course is removed.
  - Ensured complete data cleanup upon plugin uninstallation.
  - Improved error handling during note deletion.
- **UI/UX**:
  - Replaced the sidebar toggle icon (the previous one clashed with Moodle's native edit action icon).

## 0.8.4 (2026-07-29)
- **Refactoring & Performance**:
  - Removed jQuery dependency from `view.js` and `notes.js` modules, replacing it with native standard JavaScript methods.
  - Extracted click handlers for note actions (toggle, close, add, copy, delete, quote) into separate functions for improved maintainability.
- **UI/UX & Styling Sidebar**:
  - Integrated the `core/user_date` module for proper localized date formatting of note timestamps.
  - Added new CSS styles for note actions to enhance layout and spacing.
  - Improved note status updates to effectively reflect the latest modifications.
- **Accessibility Improvements (A11y)**:
  - Fix the search input label to use the correct one.

## 0.8.3 (2026-07-13)
- **Backward Compatibility (Moodle < 4.4)**:
  - Re-introduced the legacy callback `before_standard_top_of_body_html` in `lib.php` to render the QuickNote toggle/sidebar on older Moodle versions that do not support the Hooks API.
  - Replaced `cloneNode` with `document.importNode` in `notes.js` when cloning template content, preventing a jQuery 3.6.x TypeError (`Cannot read properties of null (reading 'contains')`) on older Moodle versions.

## 0.8.2 (2026-07-07)
- **Style Fix**: Updated primary color CSS variables to use `--bs-primary` with a fallback to `--primary` for compatibility with Moodle 5.x, where `--primary` is no longer supported.

## 0.8.1 (2026-07-01)
- **Accessibility Improvements (A11y)**: 
  - Added support to close the sidebar using the `Esc` key.
  - Implemented logical focus management in the sidebar (focus moves into the panel when opened, and returns to the toggle button or action elements when closed/deleted).
  - Fixed an issue in the Notes Center where the course filter dropdown would automatically submit for keyboard users navigating with arrow keys.
- **UX & Architecture Enhancements**: 
  - The course filter dropdown in the Notes Center now lists only courses where the user has created at least one note, rather than all enrolled courses.

## 0.8.0 (2026-06-28)
- **Copy Note to Clipboard**: Added a copy button inside the note's textarea in the sidebar, visible only when the note has content.
- **Visual Feedback**: Implemented visual feedback that changes the copy icon to a checkmark and colors it green for 2 seconds when clicked.

## 0.7.0 (2026-06-21)
- **Mobile Support**: Implemented visualization and management of notes in the official Moodle mobile app.
- **Export to Markdown**: Added a new option in the Notes Center to export notes to `.md` format with proper text block formatting and decoded HTML entities.
- **UI Improvements**: 
  - Preserved whitespace and line breaks in both the quoted text and the note content within the Notes Center.
  - Added a "View in text" link to notes even when they do not have a specific text quote attached.

## 0.6.0 (2026-06-15)
- **Pagination**: Implemented pagination in the Notes Center to limit the number of notes fetched and displayed at once.
- **Admin Configuration**: Added a new global setting (`perpage`) to customize the number of notes displayed per page (options: 12, 24, 48, or no pagination).
- **Sorting**: Changed the default sorting in the Notes Center to order strictly by the last modified date (newest first).

## 0.5.0 (2026-06-07)
- **New Feature**: Added an administration setting allowing administrators to choose whether the QuickNote toggle icon and sidebar is displayed on the left or right side of the screen.
- **UI/UX**: Adjusted the `z-index` logic to dynamically increase only when the sidebar is open, preventing it from being hidden behind its own sidebar while still remaining below the Moodle message drawer when closed.

## 0.4.0 (2026-06-04)
- Replaced some hardcoded CSS colors with Moodle's native Bootstrap variables. The QuickNote toggle button now have the same color of your Moodle theme's primary color.
- Lowered the `z-index` of the QuickNote toggle button to 120, ensuring it remains below the Moodle message drawer (z-index 121) to prevent interaction conflicts.
- **Fix H5P**: Resolved the issue where the QuickNote toggle button was incorrectly rendered inside `mod_h5pactivity` iframes, preventing duplicate icons.
- Enabled QuickNote highlight capture support for native Moodle H5P activities (`mod_h5pactivity`) through cross-window communication.

## 0.3.1 (2026-05-30)
- Fix backup and restore.
- Restrict quicknote rendering to course and module contexts.

## 0.3.0 (2026-05-28)
- **Core Improvements**:
    - Implement Notes Center page (`view.php`).
    - Added **PDF Export** functionality (`view.php?export=pdf`).
    - **Search & Filters**:
        - **Global Search**: Search across all notes from all courses.
        - **Course Filter**: Filter notes by specific course.
        - **Empty State**: Clean UI when no notes are found.
- **UI/UX**:
    - Animated toggle icon transition in the quicknote sidebar.

## 0.2.0 (2026-05-25)
*Contributions by @mattgig:*

- Added backup functionality.
- Added administration settings to exclude specific pages (e.g., mod-quiz-*).
- Added teacher-level settings for Quicknotes visibility per page.
- Added automatic deletion of quicknotes upon user unenrollment.
- Fixed a bug breaking message functionality in Moodle 5.0.

*Maintainer updates:*

- Hide search bar in sidebar when the user has no quicknotes.

## 0.1.1 (2026-05-22)
- Fixed a dmlreadexception caused by a mismatch between the database table name in install.xml and the classes.

## 0.1.0 (2026-05-19)
- Initial release.
