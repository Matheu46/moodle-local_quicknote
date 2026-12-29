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

namespace local_quicknote\local;

use context_system;
use invalid_parameter_exception;

/**
 * Private screenshot storage for QuickNote notes.
 *
 * @package     local_quicknote
 * @copyright   2026 Andreas Giesen
 * @license     https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
final class screenshot_manager {
    /** @var string File area for note screenshots. */
    public const FILEAREA = 'screenshot';

    /** @var int Default maximum file size in bytes (2 MB). */
    public const DEFAULT_MAX_BYTES = 2097152;

    /** @var int Default maximum number of screenshots allowed per note. */
    public const DEFAULT_MAX_FILES_PER_NOTE = 3;

    /** @var int Default total storage quota per user in bytes (20 MB). */
    public const DEFAULT_USER_QUOTA = 20971520;

    /** @var array<string, string> Supported MIME types and extensions. */
    private const TYPES = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    /**
     * Store an image pasted into a note.
     *
     * @param \stdClass $note Owned note record.
     * @param string $filename Client-side filename.
     * @param string $mimetype Client-side MIME type.
     * @param string $base64 Base64 image payload.
     * @return array External screenshot representation.
     */
    public static function create(\stdClass $note, string $filename, string $mimetype, string $base64): array {
        $mimetype = strtolower(trim($mimetype));
        if (!isset(self::TYPES[$mimetype])) {
            throw new \moodle_exception('error:invalidmimetype', 'local_quicknote');
        }

        $maxbytes = get_config('local_quicknote', 'max_bytes');
        if ($maxbytes === false) {
            $maxbytes = self::DEFAULT_MAX_BYTES;
        }
        $maxbytes = (int) $maxbytes;
        if ($maxbytes > 0) {
            $maxbase64len = (int) ceil($maxbytes * 4 / 3) + 4;
            if (strlen($base64) > $maxbase64len) {
                $mb = round($maxbytes / 1048576, 2) . ' MB';
                throw new \moodle_exception('error:maxbytes', 'local_quicknote', '', $mb);
            }
        }

        $content = base64_decode($base64, true);
        if ($content === false || $content === '') {
            throw new \moodle_exception('error:invaliddata', 'local_quicknote');
        }

        if ($maxbytes > 0 && strlen($content) > $maxbytes) {
            $mb = round($maxbytes / 1048576, 2) . ' MB';
            throw new \moodle_exception('error:maxbytes', 'local_quicknote', '', $mb);
        }

        $imageinfo = @getimagesizefromstring($content);
        $detectedtype = is_array($imageinfo) ? strtolower((string) ($imageinfo['mime'] ?? '')) : '';
        if (!isset(self::TYPES[$detectedtype]) || $detectedtype !== $mimetype) {
            throw new \moodle_exception('error:invalidtype', 'local_quicknote');
        }
        if (
            (int) $imageinfo[0] <= 0 || (int) $imageinfo[1] <= 0
                || ((int) $imageinfo[0] * (int) $imageinfo[1]) > 40000000
        ) {
            throw new \moodle_exception('error:invaliddimensions', 'local_quicknote');
        }

        $fs = get_file_storage();
        $contextid = context_system::instance()->id;
        $lockfactory = \core\lock\lock_config::get_lock_factory('local_quicknote_upload');
        $lock = $lockfactory->get_lock('user_' . (int) $note->userid, 10);
        if (!$lock) {
            throw new \moodle_exception('locktimeout');
        }

        try {
            $files = $fs->get_area_files($contextid, 'local_quicknote', self::FILEAREA, $note->id, 'id', false);

            $maxfiles = get_config('local_quicknote', 'max_files_per_note');
            if ($maxfiles === false) {
                $maxfiles = self::DEFAULT_MAX_FILES_PER_NOTE;
            }
            if (count($files) >= $maxfiles) {
                throw new \moodle_exception('error:maxfiles', 'local_quicknote');
            }

            $userquota = get_config('local_quicknote', 'user_quota');
            if ($userquota === false) {
                $userquota = self::DEFAULT_USER_QUOTA;
            }
            $userquota = (int) $userquota;
            if ($userquota > 0) {
                global $DB;
                $used = (int) $DB->get_field_sql(
                    "SELECT COALESCE(SUM(f.filesize), 0)
                       FROM {files} f
                       JOIN {local_quicknote_notes} qn ON qn.id = f.itemid
                      WHERE f.component = :component
                        AND f.filearea = :filearea
                        AND f.contextid = :contextid
                        AND f.filename <> '.'
                        AND qn.userid = :userid",
                    [
                        'component' => 'local_quicknote',
                        'filearea' => self::FILEAREA,
                        'contextid' => $contextid,
                        'userid' => (int) $note->userid,
                    ]
                );
                if ($used + strlen($content) > $userquota) {
                    $quotamb = round($userquota / 1048576, 2) . ' MB';
                    throw new \moodle_exception('error:quotaexceeded', 'local_quicknote', '', $quotamb);
                }
            }

            $basename = clean_param(pathinfo($filename, PATHINFO_FILENAME), PARAM_FILE);
            if ($basename === '' || $basename === '.') {
                $basename = 'screenshot';
            }
            $storedname = $basename . '-' . gmdate('Ymd-His') . '-' . random_string(6) . '.' . self::TYPES[$mimetype];
            $file = $fs->create_file_from_string([
                'contextid' => $contextid,
                'component' => 'local_quicknote',
                'filearea' => self::FILEAREA,
                'itemid' => (int) $note->id,
                'filepath' => '/',
                'filename' => $storedname,
                'userid' => (int) $note->userid,
                'source' => $filename,
            ], $content);

            return self::export_file($file);
        } finally {
            $lock->release();
        }
    }

    /**
     * List screenshots attached to a note.
     *
     * @param int $noteid Note id.
     * @return array
     */
    public static function get_for_note(int $noteid): array {
        $files = get_file_storage()->get_area_files(
            context_system::instance()->id,
            'local_quicknote',
            self::FILEAREA,
            $noteid,
            'timecreated ASC, id ASC',
            false
        );

        return array_map([self::class, 'export_file'], array_values($files));
    }

    /**
     * List screenshots for multiple notes grouped by note id.
     *
     * @param int[] $noteids Note ids.
     * @return array<int, array> Map of noteid => array of exported screenshots.
     */
    public static function get_for_notes(array $noteids): array {
        global $DB;
        $result = [];
        foreach ($noteids as $id) {
            $result[(int) $id] = [];
        }

        if (empty($noteids)) {
            return $result;
        }

        [$insql, $inparams] = $DB->get_in_or_equal($noteids, SQL_PARAMS_NAMED);

        $params = [
            'contextid' => context_system::instance()->id,
            'component' => 'local_quicknote',
            'filearea' => self::FILEAREA,
        ] + $inparams;

        $sql = "SELECT *
                  FROM {files}
                 WHERE contextid = :contextid
                   AND component = :component
                   AND filearea = :filearea
                   AND itemid $insql
                   AND filename != '.'
              ORDER BY itemid ASC, timecreated ASC, id ASC";

        $filerecords = $DB->get_records_sql($sql, $params);
        $fs = get_file_storage();

        foreach ($filerecords as $record) {
            $file = $fs->get_file_instance($record);
            $itemid = (int) $file->get_itemid();
            $result[$itemid][] = self::export_file($file);
        }

        return $result;
    }

    /**
     * Delete one owned screenshot.
     *
     * @param int $fileid Stored file id.
     * @param int $noteid Owning note id.
     * @return bool
     */
    public static function delete_file(int $fileid, int $noteid): bool {
        $file = get_file_storage()->get_file_by_id($fileid);
        if (
            !$file || (int) $file->get_contextid() !== (int) context_system::instance()->id
                || $file->get_component() !== 'local_quicknote'
                || $file->get_filearea() !== self::FILEAREA
                || (int) $file->get_itemid() !== $noteid
                || $file->is_directory()
        ) {
            throw new \moodle_exception('error:filenotfound', 'local_quicknote');
        }
        return $file->delete();
    }

    /**
     * Delete every screenshot attached to one note.
     *
     * @param int $noteid Note id.
     * @return void
     */
    public static function delete_for_note(int $noteid): void {
        get_file_storage()->delete_area_files(
            context_system::instance()->id,
            'local_quicknote',
            self::FILEAREA,
            $noteid
        );
    }

    /**
     * Delete every screenshot for notes matching a select condition.
     *
     * @param string $select SQL select condition.
     * @param array $params Query parameters.
     * @return void
     */
    public static function delete_for_select(string $select, array $params = []): void {
        global $DB;

        $contextid = context_system::instance()->id;
        $fs = get_file_storage();

        $sql = "SELECT DISTINCT f.itemid
                  FROM {files} f
                 WHERE f.contextid = :qn_contextid
                   AND f.component = :qn_component
                   AND f.filearea = :qn_filearea
                   AND f.itemid IN (
                       SELECT id
                         FROM {local_quicknote_notes}
                        WHERE {$select}
                   )";
        $queryparams = $params + [
            'qn_contextid' => $contextid,
            'qn_component' => 'local_quicknote',
            'qn_filearea' => self::FILEAREA,
        ];

        $rs = $DB->get_recordset_sql($sql, $queryparams);
        foreach ($rs as $record) {
            $fs->delete_area_files($contextid, 'local_quicknote', self::FILEAREA, (int) $record->itemid);
        }
        $rs->close();
    }

    /**
     * Convert a stored file into the AJAX structure.
     *
     * @param \stored_file $file Stored file instance.
     * @return array
     */
    public static function export_file(\stored_file $file): array {
        $url = \moodle_url::make_pluginfile_url(
            $file->get_contextid(),
            $file->get_component(),
            $file->get_filearea(),
            $file->get_itemid(),
            $file->get_filepath(),
            $file->get_filename(),
            false
        );
        return [
            'id' => (int) $file->get_id(),
            'filename' => $file->get_filename(),
            'mimetype' => $file->get_mimetype(),
            'url' => $url->out(false),
        ];
    }

    /**
     * External API structure shared by note and upload responses.
     *
     * @return \core_external\external_single_structure
     */
    public static function external_structure(): \core_external\external_single_structure {
        return new \core_external\external_single_structure([
            'id' => new \core_external\external_value(PARAM_INT, 'Stored file id.'),
            'filename' => new \core_external\external_value(PARAM_FILE, 'Stored filename.'),
            'mimetype' => new \core_external\external_value(PARAM_RAW, 'Image MIME type.'),
            'url' => new \core_external\external_value(PARAM_URL, 'Private pluginfile URL.'),
        ]);
    }
}
