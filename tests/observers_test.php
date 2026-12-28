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
 * Observers tests for local_quicknote.
 *
 * @package    local_quicknote
 * @category   test
 * @copyright  2026 Matheus Mathias
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 * @covers     \local_quicknote\observers
 */
final class observers_test extends \advanced_testcase {
    public function test_course_deleted(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note in course',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'teste.gif', 'image/gif', $gif);
        $filescount = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescount);

        // Delete course.
        delete_course($course->id, false);

        // Verify notes and screenshots are deleted.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', ['courseid' => $course->id]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertEquals(0, $filescountafter);
    }

    public function test_course_deleted_preserved(): void {
        global $DB;
        $this->resetAfterTest();

        set_config('preserve_on_course_delete', 1, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course(['fullname' => 'Physics 101']);
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Important physics note',
            'quote' => 'Newton laws',
            'quoteurl' => 'http://example.com/course/view.php?id=' . $course->id . '#:~:text=laws',
            'url' => 'http://example.com/course/view.php?id=' . $course->id,
            'pagetitle' => 'Mechanics Section',
            'pagehash' => 'somehash123',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'physics.gif', 'image/gif', $gif);

        // Delete course.
        delete_course($course->id, false);

        // Verify notes in old courseid are gone, but migrated to SITEID.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', ['courseid' => $course->id]));
        $migratednote = $DB->get_record('local_quicknote_notes', ['id' => $record->id]);
        $this->assertNotEmpty($migratednote);
        $this->assertEquals(SITEID, $migratednote->courseid);
        $this->assertEquals('Important physics note', $migratednote->content);
        $this->assertEquals('Newton laws', $migratednote->quote);
        $this->assertEquals('', $migratednote->url);
        $this->assertEquals('', $migratednote->quoteurl);
        $this->assertEquals('', $migratednote->pagehash);
        $this->assertEquals('[Physics 101] Mechanics Section', $migratednote->pagetitle);

        // Screenshots should be preserved.
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescountafter);
    }

    /**
     * Test course deletion with preservation across multiple notes and pagetitle edge cases.
     */
    public function test_course_deleted_preserved_multiple_notes_and_pagetitle_edge_cases(): void {
        global $DB;
        $this->resetAfterTest();

        set_config('preserve_on_course_delete', 1, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course(['fullname' => 'Chemistry 202']);
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $now = time();
        $emptytitle = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note with empty title',
            'quote' => 'Periodic table',
            'quoteurl' => 'http://example.com/course/view.php?id=' . $course->id,
            'url' => 'http://example.com/course/view.php?id=' . $course->id,
            'pagetitle' => '',
            'pagehash' => 'hash1',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $emptytitle->id = $DB->insert_record('local_quicknote_notes', $emptytitle);

        $alreadyprefixed = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note already prefixed',
            'quote' => 'Organic bonds',
            'quoteurl' => 'http://example.com/course/view.php?id=' . $course->id,
            'url' => 'http://example.com/course/view.php?id=' . $course->id,
            'pagetitle' => '[Chemistry 202] Lab Safety',
            'pagehash' => 'hash2',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $alreadyprefixed->id = $DB->insert_record('local_quicknote_notes', $alreadyprefixed);

        $normaltitle = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note with normal title',
            'quote' => null,
            'quoteurl' => null,
            'url' => 'http://example.com/course/view.php?id=' . $course->id,
            'pagetitle' => 'Stoichiometry',
            'pagehash' => 'hash3',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $normaltitle->id = $DB->insert_record('local_quicknote_notes', $normaltitle);

        delete_course($course->id, false);

        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', ['courseid' => $course->id]));

        $migrated1 = $DB->get_record('local_quicknote_notes', ['id' => $emptytitle->id], '*', MUST_EXIST);
        $this->assertEquals(SITEID, $migrated1->courseid);
        $this->assertEquals('[Chemistry 202]', $migrated1->pagetitle);
        $this->assertEquals('Note with empty title', $migrated1->content);
        $this->assertEquals('Periodic table', $migrated1->quote);
        $this->assertEquals('', $migrated1->url);

        $migrated2 = $DB->get_record('local_quicknote_notes', ['id' => $alreadyprefixed->id], '*', MUST_EXIST);
        $this->assertEquals(SITEID, $migrated2->courseid);
        $this->assertEquals('[Chemistry 202] Lab Safety', $migrated2->pagetitle);
        $this->assertEquals('Note already prefixed', $migrated2->content);
        $this->assertEquals('Organic bonds', $migrated2->quote);

        $migrated3 = $DB->get_record('local_quicknote_notes', ['id' => $normaltitle->id], '*', MUST_EXIST);
        $this->assertEquals(SITEID, $migrated3->courseid);
        $this->assertEquals('[Chemistry 202] Stoichiometry', $migrated3->pagetitle);
        $this->assertEquals('Note with normal title', $migrated3->content);
    }

    /**
     * Test bulk screenshot deletion isolates target notes and avoids N+1 queries on notes without screenshots.
     */
    public function test_course_deleted_screenshot_isolation_and_bulk_query_efficiency(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course1 = $generator->create_course();
        $course2 = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course1->id, 'student');
        $generator->enrol_user($user->id, $course2->id, 'student');

        $now = time();
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));

        // Create 15 notes without screenshots in course1 first and verify delete_for_select runs only 1 query.
        for ($i = 0; $i < 15; $i++) {
            $DB->insert_record('local_quicknote_notes', (object) [
                'userid' => $user->id,
                'courseid' => $course1->id,
                'content' => 'Plain note ' . $i,
                'timecreated' => $now,
                'timemodified' => $now,
            ]);
        }

        $queriesbefore = $DB->perf_get_queries();
        \local_quicknote\local\screenshot_manager::delete_for_select(
            'courseid = :courseid',
            ['courseid' => $course1->id]
        );
        $queriesused = $DB->perf_get_queries() - $queriesbefore;

        // With 15 notes and zero screenshots, only the single SELECT DISTINCT recordset should run
        // (1 query on MySQL/MariaDB, 3 cursor statements DECLARE/FETCH/CLOSE on PostgreSQL — no N+1).
        $this->assertLessThanOrEqual(3, $queriesused);

        // Now add 2 notes with screenshots in course1 and 1 in course2 to verify isolation.
        $withshot1 = (object) [
            'userid' => $user->id,
            'courseid' => $course1->id,
            'content' => 'Note with screenshot 1',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $withshot1->id = $DB->insert_record('local_quicknote_notes', $withshot1);
        \local_quicknote\local\screenshot_manager::create($withshot1, 'shot1.gif', 'image/gif', $gif);

        $withshot2 = (object) [
            'userid' => $user->id,
            'courseid' => $course1->id,
            'content' => 'Note with screenshot 2',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $withshot2->id = $DB->insert_record('local_quicknote_notes', $withshot2);
        \local_quicknote\local\screenshot_manager::create($withshot2, 'shot2.gif', 'image/gif', $gif);

        // Create a note with a screenshot in course2 that must remain untouched.
        $othercourse = (object) [
            'userid' => $user->id,
            'courseid' => $course2->id,
            'content' => 'Note in another course',
            'timecreated' => $now,
            'timemodified' => $now,
        ];
        $othercourse->id = $DB->insert_record('local_quicknote_notes', $othercourse);
        \local_quicknote\local\screenshot_manager::create($othercourse, 'keep.gif', 'image/gif', $gif);

        \local_quicknote\local\screenshot_manager::delete_for_select(
            'courseid = :courseid',
            ['courseid' => $course1->id]
        );

        // Course 1 screenshots must be deleted.
        $this->assertEquals(0, $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $withshot1->id,
        ]));
        $this->assertEquals(0, $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $withshot2->id,
        ]));

        // Course 2 note and screenshot must remain completely intact.
        $this->assertTrue($DB->record_exists('local_quicknote_notes', ['id' => $othercourse->id]));
        $this->assertGreaterThan(0, $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $othercourse->id,
        ]));
    }

    public function test_user_deleted(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note by user',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'teste.gif', 'image/gif', $gif);
        $filescount = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescount);

        // Delete user.
        delete_user($user);

        // Verify notes and screenshots are deleted.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', ['userid' => $user->id]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertEquals(0, $filescountafter);
    }

    public function test_user_enrolment_deleted(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note by enrolled user',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'teste.gif', 'image/gif', $gif);
        $filescount = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescount);

        // Unenrol user.
        $enrol = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
        $plugin = enrol_get_plugin('manual');
        $plugin->unenrol_user($enrol, $user->id);

        // Verify notes and screenshots are deleted.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertEquals(0, $filescountafter);
    }

    public function test_user_enrolment_deleted_preserved(): void {
        global $DB;
        $this->resetAfterTest();

        set_config('preserve_on_unenrol', 1, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note by enrolled user to preserve',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'enrol.gif', 'image/gif', $gif);

        // Unenrol user.
        $enrol = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
        $plugin = enrol_get_plugin('manual');
        $plugin->unenrol_user($enrol, $user->id);

        // Verify notes and screenshots are preserved under the courseid.
        $this->assertEquals(1, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescountafter);
    }

    public function test_user_enrolment_deleted_skipped_when_course_deletion_in_progress(): void {
        global $DB;
        $this->resetAfterTest();

        // Enable course delete preservation, but keep unenrol preservation disabled (0).
        set_config('preserve_on_course_delete', 1, 'local_quicknote');
        set_config('preserve_on_unenrol', 0, 'local_quicknote');

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note should survive unenrolment during course deletion',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'survive.gif', 'image/gif', $gif);

        // Mark course deletion in progress (as Moodle does during delete_course()).
        $DB->set_field('course', 'deletioninprogress', 1, ['id' => $course->id]);

        // Unenrol user.
        $enrol = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
        $plugin = enrol_get_plugin('manual');
        $plugin->unenrol_user($enrol, $user->id);

        // Notes and screenshots must still exist because course deletion is in progress.
        $this->assertEquals(1, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescountafter);
    }

    public function test_user_enrolment_deleted_multiple_enrolments(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();

        // Enrol via manual.
        $generator->enrol_user($user->id, $course->id, 'student', 'manual');

        // Enrol via self.
        $selfplugin = enrol_get_plugin('self');
        $selfinstance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'self']);
        if (!$selfinstance) {
            $selfinstanceid = $selfplugin->add_instance($course);
            $selfinstance = $DB->get_record('enrol', ['id' => $selfinstanceid]);
        }
        $selfplugin->enrol_user($selfinstance, $user->id);

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note by doubly enrolled user',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Add screenshot.
        $gif = base64_encode(base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'));
        \local_quicknote\local\screenshot_manager::create($record, 'teste.gif', 'image/gif', $gif);

        // Unenrol from self enrolment only. User is still enrolled via manual.
        $selfplugin->unenrol_user($selfinstance, $user->id);

        // Verify notes and screenshots still exist because user is still enrolled.
        $this->assertEquals(1, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
        $filescount = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertGreaterThan(0, $filescount);

        // Now unenrol from the remaining manual method (last enrolment).
        $manualplugin = enrol_get_plugin('manual');
        $manualinstance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
        $manualplugin->unenrol_user($manualinstance, $user->id);

        // Verify notes and screenshots are now deleted.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
        $filescountafter = $DB->count_records('files', [
            'component' => 'local_quicknote',
            'filearea' => 'screenshot',
            'itemid' => $record->id,
        ]);
        $this->assertEquals(0, $filescountafter);
    }

    public function test_user_enrolment_deleted_fallback_when_lastenrol_missing(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');

        $record = (object) [
            'userid' => $user->id,
            'courseid' => $course->id,
            'content' => 'Note for fallback test',
            'timecreated' => time(),
            'timemodified' => time(),
        ];
        $record->id = $DB->insert_record('local_quicknote_notes', $record);

        // Trigger event without lastenrol while user is still enrolled.
        $event = \core\event\user_enrolment_deleted::create([
            'courseid' => $course->id,
            'context' => \context_course::instance($course->id),
            'relateduserid' => $user->id,
            'objectid' => 1,
            'other' => [
                'enrol' => 'manual',
                'userenrolment' => ['userid' => $user->id],
            ],
        ]);
        \local_quicknote\observers::user_enrolment_deleted($event);

        // Notes should remain because user is still enrolled.
        $this->assertEquals(1, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));

        // Now actually unenrol user.
        $enrol = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual']);
        $plugin = enrol_get_plugin('manual');
        $plugin->unenrol_user($enrol, $user->id);

        // Trigger synthetic event without lastenrol when user is not enrolled.
        \local_quicknote\observers::user_enrolment_deleted($event);

        // Notes should now be deleted.
        $this->assertEquals(0, $DB->count_records('local_quicknote_notes', [
            'userid' => $user->id,
            'courseid' => $course->id,
        ]));
    }

    public function test_course_module_deleted(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $page1 = $generator->create_module('page', ['course' => $course->id]);
        $page2 = $generator->create_module('page', ['course' => $course->id]);

        // Configure module overrides for both pages.
        \local_quicknote\local\course_settings::set_course_enabled($course->id, 1);
        \local_quicknote\local\course_settings::set_module_setting($course->id, $page1->cmid, 0);
        \local_quicknote\local\course_settings::set_module_setting($course->id, $page2->cmid, 1);

        // Delete page1 module using core course_delete_module.
        course_delete_module($page1->cmid);

        // Verify page1 override was removed while page2 override was preserved.
        $updated = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $settings = json_decode($updated->module_settings, true);
        $this->assertArrayNotHasKey($page1->cmid, $settings);
        $this->assertArrayHasKey($page2->cmid, $settings);
        $this->assertEquals(1, $settings[$page2->cmid]);
        $this->assertNull(\local_quicknote\local\course_settings::get_module_setting($course->id, $page1->cmid));
        $this->assertEquals(1, \local_quicknote\local\course_settings::get_module_setting($course->id, $page2->cmid));

        // Delete page2 module (last remaining override).
        course_delete_module($page2->cmid);

        // Verify module_settings is now empty in DB and cache.
        $updated = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertEmpty(json_decode($updated->module_settings, true));
        $this->assertNull(\local_quicknote\local\course_settings::get_module_setting($course->id, $page2->cmid));
    }

    public function test_course_module_deleted_without_module_settings(): void {
        global $DB;
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $page = $generator->create_module('page', ['course' => $course->id]);

        // Create course record with no module settings.
        \local_quicknote\local\course_settings::set_course_enabled($course->id, 1);

        // Delete page module — should run safely without modifying module_settings.
        course_delete_module($page->cmid);

        $updated = $DB->get_record('local_quicknote_course', ['courseid' => $course->id]);
        $this->assertEmpty($updated->module_settings);
    }
}
