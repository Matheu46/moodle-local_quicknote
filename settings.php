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
 * Plugin version and other meta-data are defined here.
 *
 * @package     local_quicknote
 * @copyright   2026 Matheus Mathias
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

if ($hassiteconfig) {
    $settings = new admin_settingpage('local_quicknote', get_string('pluginname', 'local_quicknote'));

    // Adds global configuration checkbox.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/default_enabled',
        get_string('default_enabled', 'local_quicknote'),
        get_string('default_enabled_desc', 'local_quicknote'),
        1
    ));

    // Enable in Dashboard.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/enable_dashboard',
        get_string('enable_dashboard', 'local_quicknote'),
        get_string('enable_dashboard_desc', 'local_quicknote'),
        1
    ));

    // Enable in Frontpage.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/enable_frontpage',
        get_string('enable_frontpage', 'local_quicknote'),
        get_string('enable_frontpage_desc', 'local_quicknote'),
        0
    ));

    // Enable/disable screenshots functionality.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/enable_screenshots',
        get_string('enable_screenshots', 'local_quicknote'),
        get_string('enable_screenshots_desc', 'local_quicknote'),
        0
    ));

    // Enable/disable voice dictation.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/enable_voice_dictation',
        get_string('enable_voice_dictation', 'local_quicknote'),
        get_string('enable_voice_dictation_desc', 'local_quicknote'),
        1
    ));

    // Voice dictation provider/backend mode.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/voice_backend',
        get_string('voice_backend', 'local_quicknote'),
        get_string('voice_backend_desc', 'local_quicknote'),
        'browser',
        [
            'browser' => get_string('voice_backend_browser', 'local_quicknote'),
            'auto' => get_string('voice_backend_auto', 'local_quicknote'),
            'voicehub' => get_string('voice_backend_voicehub', 'local_quicknote'),
        ]
    ));

    // Maximum screenshot file size.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/max_bytes',
        get_string('max_bytes', 'local_quicknote'),
        get_string('max_bytes_desc', 'local_quicknote'),
        2097152, // 2MB default
        [
            524288  => '512 KB',
            1048576 => '1 MB',
            2097152 => '2 MB',
            5242880 => '5 MB',
        ]
    ));

    // Maximum screenshots per note.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/max_files_per_note',
        get_string('max_files_per_note', 'local_quicknote'),
        get_string('max_files_per_note_desc', 'local_quicknote'),
        3,
        [
            1 => '1',
            2 => '2',
            3 => '3',
            4 => '4',
            5 => '5',
        ]
    ));

    // Maximum total screenshot storage per user.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/user_quota',
        get_string('user_quota', 'local_quicknote'),
        get_string('user_quota_desc', 'local_quicknote'),
        20971520, // 20 MB default.
        [
            10485760  => '10 MB',
            20971520  => '20 MB',
            52428800  => '50 MB',
            104857600 => '100 MB',
            209715200 => '200 MB',
            0         => get_string('user_quota_unlimited', 'local_quicknote'),
        ]
    ));

    // Adds position option.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/position',
        get_string('position', 'local_quicknote'),
        get_string('position_desc', 'local_quicknote'),
        'right',
        [
            'right'  => get_string('position_right', 'local_quicknote'),
            'left'   => get_string('position_left', 'local_quicknote'),
            'navbar' => get_string('position_navbar', 'local_quicknote'),
            'both'   => get_string('position_both', 'local_quicknote'),
        ]
    ));

    // Adds site-wide disabled page type patterns.
    $settings->add(new admin_setting_configtextarea(
        'local_quicknote/disabled_pagetypes',
        get_string('setting:disabled_pagetypes', 'local_quicknote'),
        get_string('setting:disabled_pagetypes_desc', 'local_quicknote'),
        "mod-quiz-attempt\n"
    ));

    // Adds notes per page option.
    $settings->add(new admin_setting_configselect(
        'local_quicknote/perpage',
        get_string('perpage', 'local_quicknote'),
        get_string('perpage_desc', 'local_quicknote'),
        12,
        [
            12 => '12',
            24 => '24',
            48 => '48',
            0  => get_string('all', 'core'),
        ]
    ));

    // Enable/disable Report Builder datasource.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/enable_reportbuilder',
        get_string('setting:enable_reportbuilder', 'local_quicknote'),
        get_string('setting:enable_reportbuilder_desc', 'local_quicknote'),
        1
    ));

    // Retention settings.
    $settings->add(new admin_setting_heading(
        'local_quicknote/retention_heading',
        get_string('retention_heading', 'local_quicknote'),
        get_string('retention_heading_desc', 'local_quicknote')
    ));

    // Preserve notes when course is deleted.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/preserve_on_course_delete',
        get_string('preserve_on_course_delete', 'local_quicknote'),
        get_string('preserve_on_course_delete_desc', 'local_quicknote'),
        0
    ));

    // Preserve notes when user is unenrolled.
    $settings->add(new admin_setting_configcheckbox(
        'local_quicknote/preserve_on_unenrol',
        get_string('preserve_on_unenrol', 'local_quicknote'),
        get_string('preserve_on_unenrol_desc', 'local_quicknote'),
        0
    ));

    $ADMIN->add('localplugins', $settings);
}
