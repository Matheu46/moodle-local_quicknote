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

namespace local_quicknote;

/**
 * Hooks tests for local_quicknote.
 *
 * @package    local_quicknote
 * @category   test
 * @copyright  2026 Matheus Mathias
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 * @covers     \local_quicknote\hooks
 */
final class hooks_test extends \advanced_testcase {
    /**
     * Test course_edit_submission persists setting for newly created courses.
     */
    public function test_course_edit_submission_new_course_disabled(): void {
        global $DB;
        $this->resetAfterTest();

        // Site default is enabled (1).
        set_config('default_enabled', 1, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();

        // Simulate core_course\hook\after_form_submission dispatched during course creation.
        // When a new course is created, the HTTP request has no 'id' parameter,
        // but $hook->get_data()->id contains the newly assigned course id.
        $data = (object)[
            'id' => $course->id,
            'local_quicknote_enabled' => 0,
        ];
        $hook = new \core_course\hook\after_form_submission($data, true);
        \local_quicknote\hooks::course_edit_submission($hook);

        // Verify the setting was saved and QuickNote is disabled for this course.
        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertNotEmpty($record);
        $this->assertEquals(0, (int)$record->enabled);
        $this->assertFalse(\local_quicknote\hooks::is_enabled_for_course($course));
    }

    /**
     * Test course_edit_submission persists setting when explicitly enabling a course.
     */
    public function test_course_edit_submission_new_course_enabled(): void {
        global $DB;
        $this->resetAfterTest();

        // Site default is disabled (0).
        set_config('default_enabled', 0, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();

        $data = (object)[
            'id' => $course->id,
            'local_quicknote_enabled' => 1,
        ];
        $hook = new \core_course\hook\after_form_submission($data, true);
        \local_quicknote\hooks::course_edit_submission($hook);

        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertNotEmpty($record);
        $this->assertEquals(1, (int)$record->enabled);
        $this->assertTrue(\local_quicknote\hooks::is_enabled_for_course($course));
    }

    /**
     * Test course_edit_submission updates an existing course setting.
     */
    public function test_course_edit_submission_update_existing(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();

        // First save as enabled.
        $data = (object)[
            'id' => $course->id,
            'local_quicknote_enabled' => 1,
        ];
        $hook = new \core_course\hook\after_form_submission($data, false);
        \local_quicknote\hooks::course_edit_submission($hook);

        $this->assertTrue(\local_quicknote\hooks::is_enabled_for_course($course));

        // Now update to disabled.
        $data->local_quicknote_enabled = 0;
        $hook = new \core_course\hook\after_form_submission($data, false);
        \local_quicknote\hooks::course_edit_submission($hook);

        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertEquals(0, (int)$record->enabled);
        $this->assertFalse(\local_quicknote\hooks::is_enabled_for_course($course));
    }

    /**
     * Test that course_edit_submission ignores submissions without local_quicknote_enabled.
     */
    public function test_course_edit_submission_ignores_unrelated(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();

        $data = (object)[
            'id' => $course->id,
            'fullname' => 'Updated Name',
        ];
        $hook = new \core_course\hook\after_form_submission($data, false);
        \local_quicknote\hooks::course_edit_submission($hook);

        $this->assertFalse($DB->record_exists('local_quicknote_course', ['courseid' => $course->id]));
    }

    /**
     * Test module callbacks save settings on new module creation and edit.
     */
    public function test_coursemodule_edit_post_actions_new_and_update(): void {
        global $DB, $CFG;
        require_once($CFG->dirroot . '/local/quicknote/lib.php');
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $page = $generator->create_module('page', ['course' => $course->id]);

        // 1. Simulate new module creation: coursemodule is set, update is 0.
        $data = (object)[
            'coursemodule' => $page->cmid,
            'update' => 0,
            'local_quicknote_module' => '0',
        ];
        local_quicknote_coursemodule_edit_post_actions($data, $course);

        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertNotEmpty($record);
        $settings = json_decode($record->module_settings, true);
        $this->assertEquals(0, $settings[$page->cmid]);

        // 2. Simulate module update: update is set.
        $data = (object)[
            'coursemodule' => 0,
            'update' => $page->cmid,
            'local_quicknote_module' => '1',
        ];
        local_quicknote_coursemodule_edit_post_actions($data, $course);

        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $settings = json_decode($record->module_settings, true);
        $this->assertEquals(1, $settings[$page->cmid]);

        // 3. Reset to default (empty string) removes the setting.
        $data = (object)[
            'coursemodule' => $page->cmid,
            'update' => $page->cmid,
            'local_quicknote_module' => '',
        ];
        local_quicknote_coursemodule_edit_post_actions($data, $course);

        $record = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $settings = json_decode($record->module_settings, true);
        $this->assertArrayNotHasKey($page->cmid, $settings);
    }

    /**
     * Test is_voice_dictation_enabled returns true by default when not set.
     */
    public function test_is_voice_dictation_enabled_default(): void {
        $this->resetAfterTest();
        unset_config('enable_voice_dictation', 'local_quicknote');

        $this->assertTrue(\local_quicknote\hooks::is_voice_dictation_enabled());
    }

    /**
     * Test is_voice_dictation_enabled respects explicitly configured values.
     */
    public function test_is_voice_dictation_enabled_configured(): void {
        $this->resetAfterTest();

        // When set to 0, voice dictation should be disabled.
        set_config('enable_voice_dictation', 0, 'local_quicknote');
        $this->assertFalse(\local_quicknote\hooks::is_voice_dictation_enabled());

        // When set to 1, voice dictation should be enabled.
        set_config('enable_voice_dictation', 1, 'local_quicknote');
        $this->assertTrue(\local_quicknote\hooks::is_voice_dictation_enabled());
    }

    /**
     * Test get_voice_config respects voice_backend modes and local_voicehub availability.
     */
    public function test_get_voice_config_modes(): void {
        $this->resetAfterTest();

        $user = $this->getDataGenerator()->create_user();
        $this->setUser($user);
        $context = \context_system::instance();

        // 1. Disabled master switch always returns mode 'none'.
        set_config('enable_voice_dictation', 0, 'local_quicknote');
        set_config('voice_backend', 'auto', 'local_quicknote');
        $cfg = \local_quicknote\hooks::get_voice_config($context);
        $this->assertFalse($cfg['enabled']);
        $this->assertEquals('none', $cfg['mode']);

        // Enable master switch; disable VoiceHub STT initially.
        set_config('enable_voice_dictation', 1, 'local_quicknote');
        set_config('stt_enabled', 0, 'local_voicehub');

        // 2. Auto mode falls back to 'browser' when VoiceHub is unavailable.
        set_config('voice_backend', 'auto', 'local_quicknote');
        $cfg = \local_quicknote\hooks::get_voice_config($context);
        $this->assertTrue($cfg['enabled']);
        $this->assertEquals('browser', $cfg['mode']);

        // 3. VoiceHub-only mode disables voice dictation completely when VoiceHub is unavailable.
        set_config('voice_backend', 'voicehub', 'local_quicknote');
        $cfg = \local_quicknote\hooks::get_voice_config($context);
        $this->assertFalse($cfg['enabled']);
        $this->assertEquals('none', $cfg['mode']);

        // 4. Browser-only mode always uses 'browser' even when VoiceHub is configured and available.
        if (class_exists(\local_voicehub\manager::class)) {
            set_config('stt_enabled', 1, 'local_voicehub');
            set_config('stt_endpoint', 'https://example.com/v1/audio/transcriptions', 'local_voicehub');
            set_config('stt_max_duration', 90, 'local_voicehub');
            set_config('stt_max_bytes', 2097152, 'local_voicehub');

            set_config('voice_backend', 'browser', 'local_quicknote');
            $cfg = \local_quicknote\hooks::get_voice_config($context);
            $this->assertTrue($cfg['enabled']);
            $this->assertEquals('browser', $cfg['mode']);
            $this->assertEquals(0, $cfg['maxbytes']);

            // 4b. Unset/default voice_backend also defaults to 'browser' even when VoiceHub is available.
            unset_config('voice_backend', 'local_quicknote');
            $cfg = \local_quicknote\hooks::get_voice_config($context);
            $this->assertTrue($cfg['enabled']);
            $this->assertEquals('browser', $cfg['mode']);
            $this->assertEquals(0, $cfg['maxbytes']);

            // 5. Auto and voicehub modes resolve to 'voicehub' with configured maxduration and maxbytes.
            set_config('voice_backend', 'auto', 'local_quicknote');
            $cfg = \local_quicknote\hooks::get_voice_config($context);
            $this->assertTrue($cfg['enabled']);
            $this->assertEquals('voicehub', $cfg['mode']);
            $this->assertEquals(90, $cfg['maxduration']);
            $this->assertEquals(2097152, $cfg['maxbytes']);

            set_config('voice_backend', 'voicehub', 'local_quicknote');
            $cfg = \local_quicknote\hooks::get_voice_config($context);
            $this->assertTrue($cfg['enabled']);
            $this->assertEquals('voicehub', $cfg['mode']);
            $this->assertEquals(90, $cfg['maxduration']);
            $this->assertEquals(2097152, $cfg['maxbytes']);
        }
    }

    /**
     * Test sidebar template renders voice dictation elements correctly.
     */
    public function test_sidebar_template_voice_dictation_rendering(): void {
        global $OUTPUT;
        $this->resetAfterTest();

        $context = [
            'courseid' => 1,
            'pageurl' => 'https://example.com/test',
            'pagehash' => 'dummyhash',
            'pagetitle' => 'Test Page',
            'positionclass' => 'local-quicknote--right',
            'title' => get_string('sidebar:title', 'local_quicknote'),
            'togglelabel' => get_string('sidebar:toggle', 'local_quicknote'),
            'closelabel' => get_string('sidebar:close', 'local_quicknote'),
            'addlabel' => get_string('note:add', 'local_quicknote'),
            'placeholder' => get_string('note:placeholder', 'local_quicknote'),
            'emptytext' => get_string('note:empty', 'local_quicknote'),
            'savingtext' => get_string('note:saving', 'local_quicknote'),
            'savedtext' => get_string('note:saved', 'local_quicknote'),
            'errortext' => get_string('note:error', 'local_quicknote'),
            'updatedlabel' => get_string('note:updated', 'local_quicknote'),
            'locationlabel' => get_string('note:location', 'local_quicknote'),
            'deleteconfirm' => get_string('note:delete_confirm', 'local_quicknote'),
            'noresultstext' => get_string('search:noresultstext', 'local_quicknote'),
            'highlightlabel' => get_string('select:highlightlabel', 'local_quicknote'),
            'enablescreenshots' => false,
            'enablevoicedictation' => true,
            'voicelabel' => get_string('voice:dictate', 'local_quicknote'),
            'voicestoplabel' => get_string('voice:stop', 'local_quicknote'),
            'voicelisteninglabel' => get_string('voice:listening', 'local_quicknote'),
            'voiceendedlabel' => get_string('voice:ended', 'local_quicknote'),
        ];

        // 1. Render with voice dictation enabled.
        $html = $OUTPUT->render_from_template('local_quicknote/sidebar', $context);

        $this->assertStringContainsString('data-enablevoicedictation="1"', $html);
        $this->assertStringContainsString('data-action="voice-dictate"', $html);
        $this->assertStringContainsString('id="local-quicknote-a11y-announcer"', $html);
        $this->assertStringContainsString('aria-live="polite"', $html);
        $this->assertStringContainsString('aria-pressed="false"', $html);
        $this->assertStringContainsString('local-quicknote__voice-btn', $html);

        // 2. Render with voice dictation disabled.
        $context['enablevoicedictation'] = false;
        $html = $OUTPUT->render_from_template('local_quicknote/sidebar', $context);
        $this->assertStringContainsString('data-enablevoicedictation="0"', $html);
    }

    /**
     * Test local_quicknote_render_navbar_output respects page active status and position settings.
     */
    public function test_render_navbar_output(): void {
        global $PAGE, $CFG;
        require_once($CFG->dirroot . '/local/quicknote/lib.php');
        $this->resetAfterTest();
        $renderer = $PAGE->get_renderer('core');

        // 1. When not active on page, returns empty string regardless of position.
        \local_quicknote\hooks::set_active_on_page(false);
        set_config('position', 'navbar', 'local_quicknote');
        $this->assertEmpty(local_quicknote_render_navbar_output($renderer));

        // 2. When active on page, but position is 'right' (floating only).
        \local_quicknote\hooks::set_active_on_page(true);
        set_config('position', 'right', 'local_quicknote');
        $this->assertEmpty(local_quicknote_render_navbar_output($renderer));

        // 3. When active on page, and position is 'left' (floating only).
        set_config('position', 'left', 'local_quicknote');
        $this->assertEmpty(local_quicknote_render_navbar_output($renderer));

        // 4. When active on page, and position is 'navbar' (top navigation bar only).
        set_config('position', 'navbar', 'local_quicknote');
        $output = local_quicknote_render_navbar_output($renderer);
        $this->assertNotEmpty($output);
        $this->assertStringContainsString('data-action="quicknote-toggle"', $output);
        $this->assertStringContainsString('local-quicknote__navbar-toggle', $output);

        // 5. When active on page, and position is 'both' (navbar + floating).
        set_config('position', 'both', 'local_quicknote');
        $outputboth = local_quicknote_render_navbar_output($renderer);
        $this->assertNotEmpty($outputboth);
        $this->assertStringContainsString('data-action="quicknote-toggle"', $outputboth);

        // Clean up static state.
        \local_quicknote\hooks::set_active_on_page(false);
    }

    /**
     * Test sidebar template conditionally renders floating action button based on showfab.
     */
    public function test_sidebar_fab_visibility(): void {
        global $OUTPUT;
        $this->resetAfterTest();

        $context = [
            'courseid' => 1,
            'pageurl' => 'https://example.com',
            'pagehash' => 'hash123',
            'pagetitle' => 'Test Page',
            'positionclass' => 'local-quicknote--right',
            'showfab' => true,
            'title' => 'Notes',
            'togglelabel' => 'Open',
            'closelabel' => 'Close',
            'addlabel' => 'Add',
            'placeholder' => 'Note...',
            'emptytext' => 'Empty',
            'savingtext' => 'Saving',
            'savedtext' => 'Saved',
            'errortext' => 'Error',
            'updatedlabel' => 'Updated',
            'locationlabel' => 'Location',
            'deleteconfirm' => 'Delete?',
            'noresultstext' => 'No results',
            'highlightlabel' => 'Highlight',
            'enablescreenshots' => false,
            'enablevoicedictation' => false,
        ];

        // 1. When showfab is true, floating action button wrapper is rendered.
        $html = $OUTPUT->render_from_template('local_quicknote/sidebar', $context);
        $this->assertStringContainsString('local-quicknote__fab-wrapper', $html);
        $this->assertStringContainsString('data-action="toggle"', $html);

        // 2. When showfab is false (e.g. position == 'navbar'), floating buttons are omitted.
        $context['showfab'] = false;
        $htmlnofab = $OUTPUT->render_from_template('local_quicknote/sidebar', $context);
        $this->assertStringNotContainsString('local-quicknote__fab-wrapper', $htmlnofab);
        // The drawer panel itself is still rendered.
        $this->assertStringContainsString('id="local-quicknote-panel"', $htmlnofab);
    }

    /**
     * Test plugin_needs_upgrading logic.
     */
    public function test_plugin_needs_upgrading(): void {
        $this->resetAfterTest();

        $plugin = new \stdClass();
        require(__DIR__ . '/../version.php');
        $currentversion = (int) $plugin->version;

        // When installed version matches disk version, no upgrade needed.
        set_config('version', $currentversion, 'local_quicknote');
        $this->assertFalse(\local_quicknote\hooks::plugin_needs_upgrading());

        // When installed version is lower, upgrade is needed.
        set_config('version', $currentversion - 1, 'local_quicknote');
        $this->assertTrue(\local_quicknote\hooks::plugin_needs_upgrading());

        // When installed version is higher (e.g. dev branch), no upgrade needed.
        set_config('version', $currentversion + 1, 'local_quicknote');
        $this->assertFalse(\local_quicknote\hooks::plugin_needs_upgrading());
    }

    /**
     * Test is_pagetype_disabled with default patterns.
     */
    public function test_is_pagetype_disabled_default(): void {
        $this->resetAfterTest();
        unset_config('disabled_pagetypes', 'local_quicknote');

        // By default, mod-quiz-attempt should be disabled.
        $this->assertTrue(\local_quicknote\hooks::is_pagetype_disabled('mod-quiz-attempt'));

        // Other pages should not be disabled.
        $this->assertFalse(\local_quicknote\hooks::is_pagetype_disabled('mod-quiz-view'));
        $this->assertFalse(\local_quicknote\hooks::is_pagetype_disabled('course-view-topics'));
    }

    /**
     * Test is_pagetype_disabled with custom patterns and empty override.
     */
    public function test_is_pagetype_disabled_custom(): void {
        $this->resetAfterTest();

        // Custom wildcard patterns.
        set_config('disabled_pagetypes', "mod-assign-*\nmod-forum-view", 'local_quicknote');
        $this->assertTrue(\local_quicknote\hooks::is_pagetype_disabled('mod-assign-view'));
        $this->assertTrue(\local_quicknote\hooks::is_pagetype_disabled('mod-assign-grading'));
        $this->assertTrue(\local_quicknote\hooks::is_pagetype_disabled('mod-forum-view'));
        $this->assertFalse(\local_quicknote\hooks::is_pagetype_disabled('mod-quiz-attempt'));

        // When admin intentionally clears the setting to empty string, nothing is disabled.
        set_config('disabled_pagetypes', '', 'local_quicknote');
        $this->assertFalse(\local_quicknote\hooks::is_pagetype_disabled('mod-quiz-attempt'));
    }

    /**
     * Test view template escapes strings safely without double escaping.
     */
    public function test_view_template_does_not_double_escape_formatted_strings(): void {
        global $OUTPUT;
        $this->resetAfterTest();

        // Pass unescaped format_string() output so Mustache {{ }} escapes once safely for both text and attributes.
        $formattedcourse = format_string('Math & "Physics"', true, ['escape' => false]);
        $formattedpage = format_string('Atoms & "Molecules"', true, ['escape' => false]);

        $context = [
            'filterbycourse' => 'Filter by course',
            'allcourses' => 'All courses',
            'courses' => [
                [
                    'id' => 10,
                    'fullname' => $formattedcourse,
                    'selected' => false,
                ],
            ],
            'notes' => [
                [
                    'id' => 1,
                    'coursefullname' => $formattedcourse,
                    'pagetitle' => $formattedpage,
                    'content' => 'Sample note with special chars: 1 < 2 & 3 > 0',
                    'timeupdated' => 'Today',
                    'url' => 'https://example.com',
                    'quote' => null,
                ],
            ],
        ];

        $html = $OUTPUT->render_from_template('local_quicknote/view', $context);

        $expectedcourse = 'Math &amp; &quot;Physics&quot;';
        $expectedpage = 'Atoms &amp; &quot;Molecules&quot;';

        // Course filter option should be escaped once and not double-escaped.
        $this->assertStringContainsString('<option value="10" >' . $expectedcourse . '</option>', $html);
        $this->assertStringNotContainsString('&amp;amp;', $html);

        // Course full name and page title on cards should be safely escaped in title attributes and text.
        $this->assertStringContainsString('title="' . $expectedcourse . '">' . $expectedcourse . '</div>', $html);
        $this->assertStringContainsString('title="' . $expectedpage . '">' . $expectedpage . '</div>', $html);

        // User note content MUST be escaped for XSS safety.
        $this->assertStringContainsString('&lt; 2 &amp; 3 &gt;', $html);
    }
}
