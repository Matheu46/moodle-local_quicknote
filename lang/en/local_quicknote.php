<?php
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
 * Plugin strings are defined here.
 *
 * @package     local_quicknote
 * @category    string
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$string['allcourses'] = 'All courses';
$string['bulkdelete_success'] = '{$a} notes deleted successfully.';
$string['bulkdeleteconfirm'] = 'Are you sure you want to delete the {$a} selected notes? This action cannot be undone.';
$string['cachedef_course_settings'] = 'Course and module settings';
$string['closebulkactions'] = 'Close bulk actions';
$string['config:active_course'] = 'Activate QuickNote in this course';
$string['default_enabled'] = 'Enabled by default';
$string['default_enabled_desc'] = 'Defines whether the QuickNote drawer is enabled by default in courses that have not yet been manually configured.';
$string['disabledforcourse'] = 'QuickNote is disabled in this course.';
$string['enable_dashboard'] = 'Enable on Dashboard';
$string['enable_dashboard_desc'] = 'Display the QuickNote drawer on the user Dashboard (/my) as a general/personal notebook.';
$string['enable_frontpage'] = 'Enable on Site home';
$string['enable_frontpage_desc'] = 'Display the QuickNote drawer on the site home page. Notes created here are shared with the Dashboard.';
$string['enable_screenshots'] = 'Enable screenshots';
$string['enable_screenshots_desc'] = 'Allow users to paste screenshots (Ctrl+V) directly into their notes. If disabled, only text can be saved.';
$string['enable_voice_dictation'] = 'Enable voice dictation';
$string['enable_voice_dictation_desc'] = 'Allow users to dictate notes using their browser speech recognition capabilities. When enabled, a microphone button is shown in supported browsers.';
$string['error:contenttoolong'] = 'The note content is too long. The maximum allowed size is {$a} characters.';
$string['error:filenotfound'] = 'Screenshot not found.';
$string['error:invaliddata'] = 'The screenshot data is invalid.';
$string['error:invaliddimensions'] = 'The screenshot dimensions are invalid or too large.';
$string['error:invalidmimetype'] = 'Only PNG, JPEG, WebP and GIF screenshots are supported.';
$string['error:invalidtype'] = 'The uploaded data is not a supported image of the declared type.';
$string['error:maxbytes'] = 'The screenshot you pasted is too large. The maximum size is {$a}.';
$string['error:maxfiles'] = 'You have reached the maximum number of screenshots allowed per note.';
$string['error:quotaexceeded'] = 'You have exceeded your total storage quota of {$a} for note screenshots. Please delete some existing screenshots to free up space.';
$string['exportmd'] = 'Export to Markdown';
$string['exportpdf'] = 'Export to PDF';
$string['filter:scope'] = 'Filter notes by page';
$string['filter:thispage'] = 'This page';
$string['filterbycourse'] = 'Filter by course';
$string['general_notes'] = 'General notes';
$string['max_bytes'] = 'Maximum screenshot size';
$string['max_bytes_desc'] = 'The maximum allowed file size for a single screenshot.';
$string['max_files_per_note'] = 'Maximum screenshots per note';
$string['max_files_per_note_desc'] = 'The maximum number of screenshots a user can attach to a single note.';
$string['module:setting'] = 'QuickNote on this activity';
$string['navbar_toggle'] = 'Toggle QuickNote drawer';
$string['note:add'] = 'New note';
$string['note:delete'] = 'Delete note';
$string['note:delete_confirm'] = 'Delete this note?';
$string['note:empty'] = 'No notes yet in this course.';
$string['note:error'] = 'Could not save this note';
$string['note:location'] = 'Page';
$string['note:placeholder'] = 'Write a private note...';
$string['note:saved'] = 'Saved automatically';
$string['note:saving'] = 'Saving...';
$string['note:updated'] = 'Updated';
$string['note:viewintext'] = 'View in text';
$string['notescenter'] = 'Notes center';
$string['perpage'] = 'Notes per page';
$string['perpage_desc'] = 'Maximum number of notes to display per page in the notes center.';
$string['pluginname'] = 'QuickNote';
$string['position'] = 'Position';
$string['position_both'] = 'Both (top navigation bar and floating button)';
$string['position_desc'] = 'Choose where the QuickNote toggle and drawer will be displayed.';
$string['position_left'] = 'Left';
$string['position_navbar'] = 'Top navigation bar only';
$string['position_right'] = 'Right';
$string['preserve_on_course_delete'] = 'Preserve notes when course is deleted';
$string['preserve_on_course_delete_desc'] = 'If enabled, notes from a deleted course are preserved and converted to general notes instead of being deleted. Links to the removed course pages will be cleared to prevent broken links.';
$string['preserve_on_unenrol'] = 'Preserve notes when unenrolled';
$string['preserve_on_unenrol_desc'] = 'If enabled, users keep access to their personal notes in the notes center even after being unenrolled from a course.';
$string['privacy:metadata:core_files'] = 'Screenshots attached to notes are stored using the Moodle file system.';
$string['privacy:metadata:local_quicknote_notes'] = 'Information about private quick notes created by users in courses.';
$string['privacy:metadata:local_quicknote_notes:content'] = 'The text content of the note.';
$string['privacy:metadata:local_quicknote_notes:courseid'] = 'The course where the note was created.';
$string['privacy:metadata:local_quicknote_notes:pagehash'] = 'A SHA-256 hash of the canonical source page URL.';
$string['privacy:metadata:local_quicknote_notes:pagetitle'] = 'The title of the page where the note was created.';
$string['privacy:metadata:local_quicknote_notes:quote'] = 'The selected text quote that the note refers to.';
$string['privacy:metadata:local_quicknote_notes:quoteurl'] = 'The URL of the specific section quoted.';
$string['privacy:metadata:local_quicknote_notes:timecreated'] = 'The time when the note was created.';
$string['privacy:metadata:local_quicknote_notes:timemodified'] = 'The time when the note was last modified.';
$string['privacy:metadata:local_quicknote_notes:url'] = 'The page URL where the note was created.';
$string['privacy:metadata:local_quicknote_notes:userid'] = 'The user who created the note.';
$string['quicknote:uploadscreenshot'] = 'Upload screenshots to notes';
$string['quicknote:use'] = 'Use QuickNote';
$string['quicknote:viewreport'] = 'View course QuickNote usage report';
$string['quote:less'] = 'Less';
$string['quote:more'] = 'More';
$string['report:chapter'] = 'Chapter {$a}';
$string['report:hasquote'] = 'Has quote';
$string['report:lastactivity'] = 'Last note';
$string['report:nonotes'] = 'No QuickNote activity recorded in this course yet.';
$string['report:noteid'] = 'Note ID';
$string['report:page'] = 'Page';
$string['report:pagetitle'] = 'Page title';
$string['report:privacy_notice'] = 'Shows aggregated, anonymous usage counts per page in this course. Individual note contents remain strictly private.';
$string['report:scope'] = 'Scope';
$string['report:scope_course'] = 'Course';
$string['report:totalnotes'] = 'Total notes';
$string['report:uniqueusers'] = 'Unique users';
$string['report:untitledpage'] = 'Untitled page';
$string['report:url'] = 'Page URL';
$string['report:usage'] = 'QuickNote usage';
$string['retention_heading'] = 'Data retention';
$string['retention_heading_desc'] = 'Configure whether personal notes are preserved or deleted during course and enrolment lifecycle events.';
$string['screenshot:attachment'] = 'Screenshot';
$string['screenshot:delete'] = 'Delete screenshot';
$string['screenshot:disabled'] = 'Screenshot uploads are disabled on this site.';
$string['screenshot:pastehint'] = 'Paste a screenshot here with Ctrl+V.';
$string['screenshot:uploading'] = 'Uploading screenshot...';
$string['search:clear'] = 'Clear search';
$string['search:noresultstext'] = 'No notes found matching your search.';
$string['search:placeholder'] = 'Search my notes...';
$string['search:results'] = 'Search complete. {$a} notes found on this page.';
$string['select:highlightlabel'] = 'Save selection as note';
$string['selectnote'] = 'Select note';
$string['setting:disabled_pagetypes'] = 'Disabled page types';
$string['setting:disabled_pagetypes_desc'] = 'List of page type patterns where QuickNote is disabled by default. One pattern per line. Use * as a wildcard (e.g. mod-quiz-*). Teachers can override this per activity.';
$string['setting:enable_reportbuilder'] = 'Enable Report Builder datasource';
$string['setting:enable_reportbuilder_desc'] = 'Allow site administrators and managers to create custom reports using the QuickNote datasource in Moodle Report Builder. The datasource provides usage and engagement metrics (user, course, page and timestamp), but never exposes private note contents or quotes.';
$string['sidebar:close'] = 'Close notes';
$string['sidebar:title'] = 'My notes';
$string['sidebar:toggle'] = 'Open notes';
$string['skiptobulkactions'] = 'Skip to bulk actions';
$string['user_quota'] = 'User storage quota';
$string['user_quota_desc'] = 'The maximum total storage allowed per user for note screenshots across all courses. Set to Unlimited to disable quota enforcement.';
$string['user_quota_unlimited'] = 'Unlimited';
$string['viewnotescenter'] = 'View notes center';
$string['voice:dictate'] = 'Dictate note';
$string['voice:ended'] = 'Dictation ended.';
$string['voice:listening'] = 'Listening...';
$string['voice:permission_denied'] = 'Microphone access was denied. Please allow microphone permissions in your browser to use voice dictation.';
$string['voice:stop'] = 'Stop dictating';
$string['voice:transcribing'] = 'Transcribing...';
$string['voice_backend'] = 'Voice dictation provider';
$string['voice_backend_auto'] = 'VoiceHub with browser fallback';
$string['voice_backend_browser'] = 'Browser Web Speech API only';
$string['voice_backend_desc'] = 'Choose which speech-to-text engine to use for voice dictation. The VoiceHub options require the optional local_voicehub plugin to be installed and configured. Selecting "VoiceHub only" disables the browser Web Speech API fallback for stricter privacy compliance.';
$string['voice_backend_voicehub'] = 'VoiceHub only (no browser speech API)';
