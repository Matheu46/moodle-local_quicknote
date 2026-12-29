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

use advanced_testcase;
use local_quicknote\output\mobile;

/**
 * Mobile output tests for local_quicknote.
 *
 * @package    local_quicknote
 * @category   test
 * @copyright  2026 Matheus Mathias
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 * @covers     \local_quicknote\output\mobile
 */
final class mobile_test extends advanced_testcase {
    /**
     * Test mobile_course_view structure and string escaping in otherdata.
     */
    public function test_mobile_course_view_structure(): void {
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');
        $this->setUser($user);

        $result = mobile::mobile_course_view(['courseid' => $course->id]);

        $this->assertIsArray($result);
        $this->assertArrayHasKey('templates', $result);
        $this->assertArrayHasKey('javascript', $result);
        $this->assertArrayHasKey('otherdata', $result);

        // Verify otherdata contains courseid and deleteconfirm.
        $this->assertEquals((int) $course->id, $result['otherdata']['courseid']);
        $this->assertArrayHasKey('deleteconfirm', $result['otherdata']);
        $this->assertEquals(
            get_string('note:delete_confirm', 'local_quicknote'),
            $result['otherdata']['deleteconfirm']
        );

        // Verify the raw JS template does NOT contain raw %%DELETE_CONFIRM%% placeholder.
        $this->assertStringNotContainsString('%%DELETE_CONFIRM%%', $result['javascript']);
        $this->assertStringContainsString('deleteconfirm', $result['javascript']);
    }

    /**
     * Test mobile_course_view rejects missing or invalid courseid.
     */
    public function test_mobile_course_view_invalid_courseid(): void {
        $this->resetAfterTest();

        $user = $this->getDataGenerator()->create_user();
        $this->setUser($user);

        $this->expectException(\invalid_parameter_exception::class);
        mobile::mobile_course_view([]);
    }

    /**
     * Test mobile_course_view rejects guest users.
     */
    public function test_mobile_course_view_guest_rejected(): void {
        $this->resetAfterTest();

        $course = $this->getDataGenerator()->create_course();
        $this->setGuestUser();

        $this->expectException(\require_login_exception::class);
        mobile::mobile_course_view(['courseid' => $course->id]);
    }

    /**
     * Test mobile_course_view rejects courses where QuickNote is disabled.
     */
    public function test_mobile_course_view_disabled_course(): void {
        $this->resetAfterTest();

        $generator = $this->getDataGenerator();
        $course = $generator->create_course();
        $user = $generator->create_user();
        $generator->enrol_user($user->id, $course->id, 'student');
        $this->setUser($user);

        \local_quicknote\local\course_settings::set_course_enabled($course->id, 0);

        $this->expectException(\moodle_exception::class);
        mobile::mobile_course_view(['courseid' => $course->id]);
    }
}
